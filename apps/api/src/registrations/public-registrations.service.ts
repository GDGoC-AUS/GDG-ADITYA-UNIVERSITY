import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException
} from '@nestjs/common';
import { EventStatus, RegistrationStatus } from '@prisma/client';
import { IsEmail, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../auth/email.service';
import { AuditService } from '../audit/audit.service';
import { generateOpaqueToken, hashOpaqueToken } from '../auth/password.util';

export class PublicRegistrationDto {
  @IsUUID()
  eventId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  department!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(40)
  academicYear!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class CancelPublicRegistrationDto {
  @IsString()
  registrationNumber!: string;

  @IsString()
  token!: string;
}

@Injectable()
export class PublicRegistrationsService {
  private readonly logger = new Logger(PublicRegistrationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
    private readonly auditService: AuditService,
    private readonly configService: ConfigService
  ) {}

  /**
   * Free student event registration without requiring an account.
   * Enforces:
   * - Event exists and is open for registration (not DRAFT/CANCELLED/COMPLETED)
   * - Registration deadline has not passed (and open time has arrived)
   * - Duplicate registration prevented per (eventId, normalizedEmail)
   * - Capacity enforced atomically via row-level FOR UPDATE lock inside a transaction
   * - Supports waitlist when enabled
   * - Commits DB record BEFORE attempting Resend confirmation email
   */
  async register(dto: PublicRegistrationDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const rawCancelToken = generateOpaqueToken(24);
    const cancellationTokenHash = hashOpaqueToken(rawCancelToken);

    const committed = await this.prisma.$transaction(async (tx) => {
      // Lock the event row to serialize concurrent capacity checks cleanly
      const lockedRows = await tx.$queryRaw<
        Array<{
          id: string;
          title: string;
          slug: string;
          status: EventStatus;
          capacity: number | null;
          waitlist_enabled: boolean;
          registration_open_at: Date | null;
          registration_close_at: Date | null;
          start_date: Date | null;
          venue_text: string | null;
          archived_at: Date | null;
        }>
      >`
        SELECT id, title, slug, status, capacity, waitlist_enabled,
               registration_open_at, registration_close_at, start_date, venue_text, archived_at
        FROM events
        WHERE id = ${dto.eventId}
        FOR UPDATE
      `;

      const event = lockedRows[0];
      if (!event || event.archived_at) {
        throw new NotFoundException('Event not found');
      }

      if (event.status === EventStatus.CANCELLED) {
        throw new BadRequestException('This event has been cancelled and cannot accept registrations.');
      }

      if (
        event.status !== EventStatus.REGISTRATION_OPEN &&
        event.status !== EventStatus.PUBLISHED
      ) {
        throw new BadRequestException('Registration is not currently open for this event.');
      }

      const now = new Date();
      if (event.registration_open_at && event.registration_open_at > now) {
        throw new BadRequestException('Registration has not opened yet.');
      }
      if (event.registration_close_at && event.registration_close_at < now) {
        throw new BadRequestException('The registration deadline for this event has passed.');
      }

      // Check duplicate registration for this event + normalized email
      const duplicate = await tx.registration.findFirst({
        where: {
          eventId: event.id,
          normalizedEmail,
          status: { not: RegistrationStatus.CANCELLED }
        },
        select: { id: true, status: true, registrationNumber: true }
      });

      if (duplicate) {
        throw new ConflictException(
          'This email address is already registered for this event.'
        );
      }

      // Capacity check (count active CONFIRMED + PENDING seats)
      let targetStatus: RegistrationStatus = RegistrationStatus.CONFIRMED;
      if (event.capacity !== null && event.capacity > 0) {
        const occupied = await tx.registration.count({
          where: {
            eventId: event.id,
            status: { in: [RegistrationStatus.CONFIRMED, RegistrationStatus.PENDING] }
          }
        });

        if (occupied >= event.capacity) {
          if (event.waitlist_enabled) {
            targetStatus = RegistrationStatus.WAITLISTED;
          } else {
            throw new ConflictException('This event has reached full capacity.');
          }
        }
      }

      // Generate human-friendly unique registration number
      const prefix = (event.slug || 'GDG').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase() || 'GDG';
      const suffix = generateOpaqueToken(4).replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase();
      const registrationNumber = `${prefix}-${suffix}`;

      const created = await tx.registration.create({
        data: {
          eventId: event.id,
          fullName: dto.fullName.trim(),
          email: dto.email.trim(),
          normalizedEmail,
          department: dto.department.trim(),
          academicYear: dto.academicYear.trim(),
          notes: dto.notes?.trim() || null,
          status: targetStatus,
          registrationNumber,
          cancellationTokenHash,
          confirmedAt: targetStatus === RegistrationStatus.CONFIRMED ? now : null
        }
      });

      return { registration: created, event };
    });

    // Send email AFTER commit so email outages never fail a valid registration
    const siteUrl = this.configService.get<string>('siteUrl', 'http://localhost:3000');
    const cancellationUrl = `${siteUrl}/events/${committed.event.slug}?cancel=${encodeURIComponent(
      committed.registration.registrationNumber || ''
    )}&token=${encodeURIComponent(rawCancelToken)}`;

    void this.emailService
      .sendRegistrationConfirmation(
        dto.email.trim(),
        dto.fullName.trim(),
        committed.event.title,
        committed.registration.registrationNumber || '',
        {
          status: committed.registration.status,
          eventDate: committed.event.start_date
            ? new Date(committed.event.start_date).toLocaleString('en-IN', {
                dateStyle: 'medium',
                timeStyle: 'short'
              })
            : undefined,
          venue: committed.event.venue_text || undefined,
          cancellationUrl,
          registrationId: committed.registration.id
        }
      )
      .catch((err) => {
        this.logger.warn(`Confirmation email dispatch failed (saved safely): ${String(err)}`);
      });

    return {
      id: committed.registration.id,
      registrationNumber: committed.registration.registrationNumber,
      status: committed.registration.status,
      eventTitle: committed.event.title,
      eventSlug: committed.event.slug,
      fullName: committed.registration.fullName,
      email: committed.registration.email,
      department: committed.registration.department,
      academicYear: committed.registration.academicYear,
      cancellationToken: rawCancelToken,
      createdAt: committed.registration.createdAt
    };
  }

  /**
   * Self-service cancellation using the hashed cancellation token.
   * Atomically promotes the oldest WAITLISTED attendee if a confirmed seat opens.
   */
  async cancelPublic(dto: CancelPublicRegistrationDto) {
    const tokenHash = hashOpaqueToken(dto.token);

    return this.prisma.$transaction(async (tx) => {
      const reg = await tx.registration.findFirst({
        where: {
          registrationNumber: dto.registrationNumber.trim().toUpperCase(),
          cancellationTokenHash: tokenHash
        },
        include: {
          event: { select: { id: true, title: true, status: true, startDate: true } }
        }
      });

      if (!reg) {
        throw new NotFoundException('Registration not found or invalid cancellation token.');
      }

      if (reg.status === RegistrationStatus.CANCELLED) {
        throw new BadRequestException('This registration is already cancelled.');
      }

      if (reg.event.status === EventStatus.COMPLETED) {
        throw new BadRequestException('Cannot cancel registration for a completed event.');
      }

      const wasConfirmed = reg.status === RegistrationStatus.CONFIRMED;
      await tx.registration.update({
        where: { id: reg.id },
        data: { status: RegistrationStatus.CANCELLED, cancelledAt: new Date() }
      });

      let promotedId: string | undefined;
      if (wasConfirmed) {
        const nextWaitlisted = await tx.registration.findFirst({
          where: { eventId: reg.eventId, status: RegistrationStatus.WAITLISTED },
          orderBy: { createdAt: 'asc' }
        });
        if (nextWaitlisted) {
          await tx.registration.update({
            where: { id: nextWaitlisted.id },
            data: { status: RegistrationStatus.CONFIRMED, confirmedAt: new Date() }
          });
          promotedId = nextWaitlisted.id;
        }
      }

      return {
        success: true,
        registrationNumber: reg.registrationNumber,
        eventTitle: reg.event.title,
        promotedWaitlisted: Boolean(promotedId)
      };
    });
  }

  /**
   * Admin cross-event registration list with search, event, and status filters.
   */
  async findAllAdmin(params: {
    eventId?: string;
    search?: string;
    status?: RegistrationStatus;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(params.page || 1, 1);
    const limit = Math.min(Math.max(params.limit || 25, 1), 100);
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};
    if (params.eventId) where.eventId = params.eventId;
    if (params.status) where.status = params.status;
    if (params.search?.trim()) {
      const q = params.search.trim();
      where.OR = [
        { fullName: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { department: { contains: q, mode: 'insensitive' } },
        { registrationNumber: { contains: q, mode: 'insensitive' } },
        { user: { name: { contains: q, mode: 'insensitive' } } },
        { user: { email: { contains: q, mode: 'insensitive' } } }
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.registration.findMany({
        where: where as never,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        select: {
          id: true,
          registrationNumber: true,
          fullName: true,
          email: true,
          department: true,
          academicYear: true,
          status: true,
          notes: true,
          checkedInAt: true,
          createdAt: true,
          event: { select: { id: true, title: true, slug: true } },
          user: { select: { id: true, name: true, email: true } }
        }
      }),
      this.prisma.registration.count({ where: where as never })
    ]);

    return {
      items: items.map((r) => ({
        id: r.id,
        registrationNumber: r.registrationNumber,
        fullName: r.fullName || r.user?.name || 'Attendee',
        email: r.email || r.user?.email || '',
        department: r.department,
        academicYear: r.academicYear,
        status: r.status,
        notes: r.notes,
        checkedInAt: r.checkedInAt,
        createdAt: r.createdAt,
        event: r.event
      })),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 }
    };
  }

  async toggleCheckIn(id: string, checkedIn: boolean, actorId: string) {
    const existing = await this.prisma.registration.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Registration not found');

    const updated = await this.prisma.registration.update({
      where: { id },
      data: { checkedInAt: checkedIn ? new Date() : null }
    });

    await this.auditService.log({
      userId: actorId,
      action: checkedIn ? 'REGISTRATION_CHECKED_IN' : 'REGISTRATION_CHECKIN_REVERTED',
      entityType: 'Registration',
      entityId: id
    });

    return updated;
  }

  async exportAdminCsv(eventId?: string): Promise<string> {
    const rows = await this.prisma.registration.findMany({
      where: eventId ? { eventId } : {},
      orderBy: { createdAt: 'desc' },
      include: {
        event: { select: { title: true } },
        user: { select: { name: true, email: true } }
      }
    });

    const escape = (val: unknown) => {
      const s = String(val ?? '').replace(/"/g, '""');
      return `"${s}"`;
    };

    const header = [
      'Registration Number',
      'Event',
      'Full Name',
      'Email',
      'Department',
      'Academic Year',
      'Status',
      'Checked In At',
      'Registered At'
    ].join(',');

    const lines = rows.map((r) =>
      [
        escape(r.registrationNumber),
        escape(r.event.title),
        escape(r.fullName || r.user?.name),
        escape(r.email || r.user?.email),
        escape(r.department),
        escape(r.academicYear),
        escape(r.status),
        escape(r.checkedInAt ? r.checkedInAt.toISOString() : ''),
        escape(r.createdAt.toISOString())
      ].join(',')
    );

    return [header, ...lines].join('\n');
  }
}
