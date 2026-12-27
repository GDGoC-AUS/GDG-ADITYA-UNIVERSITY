import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException
} from '@nestjs/common';
import { EventStatus, RegistrationStatus } from '@gdg/types';
import { IsEmail, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { ConfigService } from '@nestjs/config';
import { PostgresService } from '../database/postgres.service';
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
    private readonly db: PostgresService,
    private readonly emailService: EmailService,
    private readonly auditService: AuditService,
    private readonly configService: ConfigService
  ) {}

  async register(dto: PublicRegistrationDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const rawCancelToken = generateOpaqueToken(24);
    const cancellationTokenHash = hashOpaqueToken(rawCancelToken);

    const committed = await this.db.withTransaction(async (tx) => {
      const lockedRows = await tx<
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
        SELECT id, title, slug, mode, status, capacity, waitlist_enabled,
               registration_open_at, registration_close_at, start_date, venue_text, archived_at
        FROM events
        WHERE id = ${dto.eventId}
        FOR UPDATE
      `;

      const event = lockedRows[0] as
        | {
            id: string;
            title: string;
            slug: string;
            mode?: string | null;
            status: EventStatus;
            capacity: number | null;
            waitlist_enabled: boolean;
            registration_open_at: Date | null;
            registration_close_at: Date | null;
            start_date: Date | null;
            venue_text: string | null;
            archived_at: Date | null;
          }
        | undefined;
      if (!event || event.archived_at) {
        throw new NotFoundException('Event not found');
      }

      if (event.status === EventStatus.CANCELLED) {
        throw new BadRequestException(
          'This event has been cancelled and cannot accept registrations.'
        );
      }

      if (
        event.status !== EventStatus.REGISTRATION_OPEN &&
        event.status !== EventStatus.PUBLISHED
      ) {
        throw new BadRequestException('Registration is not currently open for this event.');
      }

      const now = new Date();
      if (event.registration_open_at && new Date(event.registration_open_at) > now) {
        throw new BadRequestException('Registration has not opened yet.');
      }
      if (event.registration_close_at && new Date(event.registration_close_at) < now) {
        throw new BadRequestException('The registration deadline for this event has passed.');
      }

      const duplicate = await tx<Array<{ id: string }>>`
        SELECT id FROM registrations
        WHERE event_id = ${event.id}
          AND normalized_email = ${normalizedEmail}
          AND status::text <> ${RegistrationStatus.CANCELLED}
        LIMIT 1
      `;

      if (duplicate.length > 0) {
        throw new ConflictException('This email address is already registered for this event.');
      }

      let targetStatus: RegistrationStatus = RegistrationStatus.CONFIRMED;
      if (event.capacity !== null && event.capacity > 0) {
        const countRows = await tx<Array<{ count: number }>>`
          SELECT COUNT(*)::int AS count FROM registrations
          WHERE event_id = ${event.id}
            AND status::text = ANY(${[RegistrationStatus.CONFIRMED, RegistrationStatus.PENDING]})
        `;
        if ((countRows[0]?.count ?? 0) >= event.capacity) {
          if (event.waitlist_enabled) {
            targetStatus = RegistrationStatus.WAITLISTED;
          } else {
            throw new ConflictException('This event has reached full capacity.');
          }
        }
      }

      const prefix =
        (event.slug || 'GDG')
          .replace(/[^a-zA-Z0-9]/g, '')
          .slice(0, 6)
          .toUpperCase() || 'GDG';
      const suffix = generateOpaqueToken(4)
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, 6)
        .toUpperCase();
      const registrationNumber = `${prefix}-${suffix}`;

      const [created] = await tx<
        Array<{
          id: string;
          registrationNumber: string;
          status: string;
          fullName: string;
          email: string;
          department: string;
          academicYear: string;
          createdAt: Date;
        }>
      >`
        INSERT INTO registrations (
          id, event_id, full_name, email, normalized_email, department, academic_year,
          notes, status, registration_number, cancellation_token_hash, confirmed_at,
          created_at, updated_at
        )
        VALUES (
          gen_random_uuid(),
          ${event.id},
          ${dto.fullName.trim()},
          ${dto.email.trim()},
          ${normalizedEmail},
          ${dto.department.trim()},
          ${dto.academicYear.trim()},
          ${dto.notes?.trim() || null},
          ${targetStatus},
          ${registrationNumber},
          ${cancellationTokenHash},
          ${targetStatus === RegistrationStatus.CONFIRMED ? now : null},
          NOW(),
          NOW()
        )
        RETURNING
          id, registration_number AS "registrationNumber", status,
          full_name AS "fullName", email, department, academic_year AS "academicYear",
          created_at AS "createdAt"
      `;

      const siteUrl = this.configService.get<string>('siteUrl', 'http://localhost:3000');
      const cancellationUrl = `${siteUrl}/events/${event.slug}?cancel=${encodeURIComponent(
        created.registrationNumber || ''
      )}&token=${encodeURIComponent(rawCancelToken)}`;

      if (typeof this.emailService.enqueue === 'function') {
        await this.emailService.enqueue(
          this.emailService.buildRegistrationEmailOptions({
            to: dto.email.trim(),
            name: dto.fullName.trim(),
            eventTitle: event.title,
            registrationNumber: created.registrationNumber || '',
            status: created.status,
            eventDate: event.start_date,
            venue: event.venue_text || undefined,
            eventMode: event.mode || undefined,
            eventSlug: event.slug,
            cancellationUrl,
            registrationId: created.id
          }),
          tx
        );

        await this.emailService.enqueue(
          this.emailService.buildAdminRegistrationOptions({
            eventTitle: event.title,
            attendeeName: dto.fullName.trim(),
            attendeeEmail: dto.email.trim(),
            registrationNumber: created.registrationNumber || '',
            status: created.status,
            department: dto.department.trim(),
            academicYear: dto.academicYear.trim(),
            registrationId: created.id
          }),
          tx
        );
      }

      return { registration: created, event };
    });

    if (typeof this.emailService.triggerOutboxFlush === 'function') {
      this.emailService.triggerOutboxFlush();
    }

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

  async cancelPublic(dto: CancelPublicRegistrationDto) {
    const tokenHash = hashOpaqueToken(dto.token);
    const regNum = dto.registrationNumber.trim().toUpperCase();

    const result = await this.db.withTransaction(async (tx) => {
      const rows = await tx<
        Array<{
          id: string;
          eventId: string;
          registrationNumber: string;
          status: string;
          attendeeName: string | null;
          attendeeEmail: string | null;
          eventTitle: string;
          eventSlug: string | null;
          eventMode: string | null;
          eventStartDate: Date | null;
          eventVenueText: string | null;
          eventStatus: string;
        }>
      >`
        SELECT
          r.id,
          r.event_id AS "eventId",
          r.registration_number AS "registrationNumber",
          r.status,
          COALESCE(r.full_name, u.name, 'Attendee') AS "attendeeName",
          COALESCE(r.email, u.email) AS "attendeeEmail",
          e.title AS "eventTitle",
          e.slug AS "eventSlug",
          e.mode AS "eventMode",
          e.start_date AS "eventStartDate",
          e.venue_text AS "eventVenueText",
          e.status AS "eventStatus"
        FROM registrations r
        JOIN events e ON e.id = r.event_id
        LEFT JOIN users u ON u.id = r.user_id
        WHERE r.registration_number = ${regNum}
          AND r.cancellation_token_hash = ${tokenHash}
        LIMIT 1
        FOR UPDATE OF r
      `;
      const reg = rows[0];

      if (!reg) {
        throw new NotFoundException('Registration not found or invalid cancellation token.');
      }
      if (reg.status === RegistrationStatus.CANCELLED) {
        throw new BadRequestException('This registration is already cancelled.');
      }
      if (reg.eventStatus === EventStatus.COMPLETED) {
        throw new BadRequestException('Cannot cancel registration for a completed event.');
      }

      const wasConfirmed = reg.status === RegistrationStatus.CONFIRMED;
      await tx`
        UPDATE registrations
        SET status = ${RegistrationStatus.CANCELLED}, cancelled_at = NOW(), updated_at = NOW()
        WHERE id = ${reg.id}
      `;

      let promoted: {
        id: string;
        registrationNumber: string | null;
        name: string;
        email: string | null;
      } | null = null;
      if (wasConfirmed) {
        const nextWaitlisted = await tx<
          Array<{
            id: string;
            registrationNumber: string | null;
            name: string | null;
            email: string | null;
          }>
        >`
          SELECT
            r.id,
            r.registration_number AS "registrationNumber",
            COALESCE(r.full_name, u.name, 'Attendee') AS name,
            COALESCE(r.email, u.email) AS email
          FROM registrations r
          LEFT JOIN users u ON u.id = r.user_id
          WHERE r.event_id = ${reg.eventId}
            AND r.status::text = ${RegistrationStatus.WAITLISTED}
          ORDER BY r.created_at ASC
          LIMIT 1
          FOR UPDATE OF r
        `;
        if (nextWaitlisted[0]) {
          await tx`
            UPDATE registrations
            SET status = ${RegistrationStatus.CONFIRMED}, confirmed_at = NOW(), updated_at = NOW()
            WHERE id = ${nextWaitlisted[0].id}
          `;
          promoted = {
            id: nextWaitlisted[0].id,
            registrationNumber: nextWaitlisted[0].registrationNumber,
            name: nextWaitlisted[0].name || 'Attendee',
            email: nextWaitlisted[0].email
          };
        }
      }

      if (typeof this.emailService.enqueue === 'function') {
        if (reg.attendeeEmail) {
          await this.emailService.enqueue(
            this.emailService.buildCancellationConfirmationOptions({
              to: reg.attendeeEmail,
              name: reg.attendeeName || 'Attendee',
              eventTitle: reg.eventTitle,
              registrationNumber: reg.registrationNumber,
              eventSlug: reg.eventSlug,
              registrationId: reg.id
            }),
            tx
          );
          await this.emailService.enqueue(
            this.emailService.buildAdminCancellationOptions({
              eventTitle: reg.eventTitle,
              attendeeName: reg.attendeeName || 'Attendee',
              attendeeEmail: reg.attendeeEmail,
              registrationNumber: reg.registrationNumber,
              promotedWaitlisted: Boolean(promoted),
              cancelledBy: 'Attendee (self-service)',
              registrationId: reg.id
            }),
            tx
          );
        }

        if (promoted?.email) {
          await this.emailService.enqueue(
            this.emailService.buildWaitlistPromotionOptions({
              to: promoted.email,
              name: promoted.name,
              eventTitle: reg.eventTitle,
              registrationNumber: promoted.registrationNumber || '',
              eventDate: reg.eventStartDate,
              venue: reg.eventVenueText,
              eventMode: reg.eventMode,
              eventSlug: reg.eventSlug,
              registrationId: promoted.id
            }),
            tx
          );
        }
      }

      return {
        success: true,
        registrationNumber: reg.registrationNumber,
        eventTitle: reg.eventTitle,
        promotedWaitlisted: Boolean(promoted)
      };
    });

    if (typeof this.emailService.triggerOutboxFlush === 'function') {
      this.emailService.triggerOutboxFlush();
    }

    return result;
  }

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
    const eventId = params.eventId || null;
    const status = params.status || null;
    const pattern = params.search?.trim() ? `%${params.search.trim()}%` : null;

    const [rows, countRows] = await Promise.all([
      this.db.sql<Record<string, unknown>[]>`
        SELECT
          r.id, r.registration_number AS "registrationNumber",
          r.full_name AS "fullName", r.email, r.department,
          r.academic_year AS "academicYear", r.status, r.notes,
          r.checked_in_at AS "checkedInAt", r.created_at AS "createdAt",
          e.id AS "event__id", e.title AS "event__title", e.slug AS "event__slug",
          u.name AS "user__name", u.email AS "user__email"
        FROM registrations r
        LEFT JOIN events e ON e.id = r.event_id
        LEFT JOIN users u ON u.id = r.user_id
        WHERE (${eventId}::text IS NULL OR r.event_id = ${eventId}::text)
          AND (${status}::text IS NULL OR r.status::text = ${status})
          AND (
            ${pattern}::text IS NULL
            OR r.full_name ILIKE ${pattern}
            OR r.email ILIKE ${pattern}
            OR r.department ILIKE ${pattern}
            OR r.registration_number ILIKE ${pattern}
            OR u.name ILIKE ${pattern}
            OR u.email ILIKE ${pattern}
          )
        ORDER BY r.created_at DESC
        OFFSET ${skip}
        LIMIT ${limit}
      `,
      this.db.sql<Array<{ count: number }>>`
        SELECT COUNT(*)::int AS count
        FROM registrations r
        LEFT JOIN users u ON u.id = r.user_id
        WHERE (${eventId}::text IS NULL OR r.event_id = ${eventId}::text)
          AND (${status}::text IS NULL OR r.status::text = ${status})
          AND (
            ${pattern}::text IS NULL
            OR r.full_name ILIKE ${pattern}
            OR r.email ILIKE ${pattern}
            OR r.department ILIKE ${pattern}
            OR r.registration_number ILIKE ${pattern}
            OR u.name ILIKE ${pattern}
            OR u.email ILIKE ${pattern}
          )
      `
    ]);

    const total = countRows[0]?.count ?? 0;
    return {
      items: rows.map((r) => ({
        id: r.id,
        registrationNumber: r.registrationNumber,
        fullName: r.fullName || r.user__name || 'Attendee',
        email: r.email || r.user__email || '',
        department: r.department,
        academicYear: r.academicYear,
        status: r.status,
        notes: r.notes,
        checkedInAt: r.checkedInAt,
        createdAt: r.createdAt,
        event: r.event__id ? { id: r.event__id, title: r.event__title, slug: r.event__slug } : null
      })),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 }
    };
  }

  async toggleCheckIn(id: string, checkedIn: boolean, actorId: string) {
    const existing = await this.db.sql`SELECT id FROM registrations WHERE id = ${id} LIMIT 1`;
    if (existing.length === 0) throw new NotFoundException('Registration not found');

    const [updated] = await this.db.sql`
      UPDATE registrations
      SET checked_in_at = ${checkedIn ? new Date() : null}, updated_at = NOW()
      WHERE id = ${id}
      RETURNING id, registration_number AS "registrationNumber", status, checked_in_at AS "checkedInAt", updated_at AS "updatedAt"
    `;

    await this.auditService.log({
      userId: actorId,
      action: checkedIn ? 'REGISTRATION_CHECKED_IN' : 'REGISTRATION_CHECKIN_REVERTED',
      entityType: 'Registration',
      entityId: id
    });

    return updated;
  }

  async exportAdminCsv(eventId?: string): Promise<string> {
    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        r.registration_number AS "registrationNumber",
        e.title AS "eventTitle",
        r.full_name AS "fullName",
        r.email,
        r.department,
        r.academic_year AS "academicYear",
        r.status,
        r.checked_in_at AS "checkedInAt",
        r.created_at AS "createdAt",
        u.name AS "userName",
        u.email AS "userEmail"
      FROM registrations r
      JOIN events e ON e.id = r.event_id
      LEFT JOIN users u ON u.id = r.user_id
      WHERE (${eventId ?? null}::text IS NULL OR r.event_id = ${eventId ?? null}::text)
      ORDER BY r.created_at DESC
    `;

    const escape = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;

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
        escape(r.eventTitle),
        escape(r.fullName || r.userName),
        escape(r.email || r.userEmail),
        escape(r.department),
        escape(r.academicYear),
        escape(r.status),
        escape(r.checkedInAt ? new Date(r.checkedInAt as string).toISOString() : ''),
        escape(r.createdAt ? new Date(r.createdAt as string).toISOString() : '')
      ].join(',')
    );

    return [header, ...lines].join('\n');
  }
}
