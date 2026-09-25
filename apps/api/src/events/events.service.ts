import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateEventDto, CreateEventLinkDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { EventMode, EventStatus, UserRole } from '@gdg/types';
import { StorageService } from '../storage/storage.service';

// Safe sortable fields for management list
const MANAGEMENT_SORT_FIELDS = [
  'title',
  'createdAt',
  'updatedAt',
  'status',
  'eventType',
  'registrationOpenAt',
  'registrationCloseAt'
] as const;

type ManagementSortField = (typeof MANAGEMENT_SORT_FIELDS)[number];

export interface ManagementListParams {
  search?: string;
  status?: string;
  eventType?: string;
  mode?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortDir?: string;
}

@Injectable()
export class EventsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService
  ) {}

  // ─── Private helpers ──────────────────────────────────────────────────────

  private generateSlug(title: string): string {
    return title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .substring(0, 100);
  }

  private async ensureUniqueSlug(baseSlug: string, excludeId?: string): Promise<string> {
    let slug = baseSlug;
    let counter = 1;
    while (true) {
      const existing = await this.prisma.event.findUnique({
        where: { slug },
        select: { id: true }
      });
      if (!existing || existing.id === excludeId) return slug;
      slug = `${baseSlug}-${counter}`;
      counter++;
    }
  }

  private validateModeFields(
    mode: string,
    venueId: string | undefined,
    links: CreateEventLinkDto[]
  ): void {
    if (mode === 'ONLINE' && !links.some((l) => l.type === 'meeting' || l.type === 'stream')) {
      throw new BadRequestException('Online events require at least one meeting or stream link');
    }
    if (mode === 'OFFLINE' && !venueId) {
      throw new BadRequestException('Offline events require a venue');
    }
  }

  private validateTeamSize(minTeamSize?: number, maxTeamSize?: number): void {
    if (minTeamSize && maxTeamSize && minTeamSize > maxTeamSize) {
      throw new BadRequestException('Minimum team size cannot exceed maximum team size');
    }
  }

  /**
   * Valid status transition map — server-side enforcement.
   * Frontend reflects same rules for UX, but this is the security boundary.
   */
  private readonly VALID_TRANSITIONS: Record<EventStatus, EventStatus[]> = {
    DRAFT: [EventStatus.PUBLISHED, EventStatus.CANCELLED],
    PUBLISHED: [EventStatus.REGISTRATION_OPEN, EventStatus.CANCELLED, EventStatus.DRAFT],
    REGISTRATION_OPEN: [
      EventStatus.REGISTRATION_CLOSED,
      EventStatus.ONGOING,
      EventStatus.CANCELLED
    ],
    REGISTRATION_CLOSED: [EventStatus.ONGOING, EventStatus.CANCELLED],
    ONGOING: [EventStatus.COMPLETED, EventStatus.CANCELLED],
    COMPLETED: [],
    CANCELLED: [EventStatus.DRAFT]
  };

  private validateStatusTransition(currentStatus: EventStatus, newStatus: EventStatus): void {
    if (!this.VALID_TRANSITIONS[currentStatus]?.includes(newStatus)) {
      throw new BadRequestException(
        `Invalid status transition from ${currentStatus} to ${newStatus}`
      );
    }
  }

  // ─── Authorization ─────────────────────────────────────────────────────────

  async assertCanManage(id: string, userId: string, userRole: UserRole): Promise<void> {
    const event = await this.prisma.event.findUnique({
      where: { id },
      select: { organizerId: true }
    });
    if (!event) throw new NotFoundException('Event not found');
    if (userRole !== UserRole.ADMIN && event.organizerId !== userId)
      throw new ForbiddenException('You do not have permission to manage this event');
  }

  // ─── Cover image ──────────────────────────────────────────────────────────

  async setCoverImage(
    id: string,
    storagePath: string,
    userId: string,
    userRole: UserRole,
    storage: StorageService
  ): Promise<any> {
    await this.assertCanManage(id, userId, userRole);
    const storedFilename = storagePath.startsWith(`events/${id}/`)
      ? storagePath.slice(`events/${id}/`.length)
      : '';
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}(?:\.[a-z0-9]{1,10})?$/i.test(
        storedFilename
      )
    )
      throw new BadRequestException('Invalid event image path');
    return this.prisma.event.update({
      where: { id },
      data: { coverImage: storage.publicUrl('event-images', storagePath) }
    });
  }

  // ─── CRUD ─────────────────────────────────────────────────────────────────

  async create(dto: CreateEventDto, organizerId: string): Promise<any> {
    this.validateTeamSize(dto.minTeamSize, dto.maxTeamSize);
    const baseSlug = dto.slug || this.generateSlug(dto.title);
    const slug = await this.ensureUniqueSlug(baseSlug);
    this.validateModeFields(dto.mode, dto.venueId, dto.links || []);

    const event = await this.prisma.$transaction(async (tx: any) => {
      const created = await tx.event.create({
        data: {
          title: dto.title,
          slug,
          shortDescription: dto.shortDescription,
          description: dto.description,
          eventType: dto.eventType,
          mode: dto.mode,
          status: EventStatus.DRAFT,
          registrationOpenAt: dto.registrationOpenAt,
          registrationCloseAt: dto.registrationCloseAt,
          capacity: dto.capacity,
          capacityType: dto.capacityType || 'PARTICIPANTS',
          fee: dto.fee ? (dto.fee as unknown as never) : null,
          currency: dto.currency || 'INR',
          isFeatured: dto.isFeatured || false,
          coverImage: dto.coverImage,
          bannerImage: dto.bannerImage,
          minTeamSize: dto.minTeamSize,
          maxTeamSize: dto.maxTeamSize,
          organizerId,
          venueId: dto.venueId
        },
        include: {
          organizer: { select: { id: true, name: true, email: true, role: true } },
          venue: true
        }
      });

      if (dto.links && dto.links.length > 0) {
        await tx.eventLink.createMany({
          data: dto.links.map((link, index) => ({
            eventId: created.id,
            label: link.label,
            url: link.url,
            type: link.type,
            sortOrder: index
          }))
        });
      }
      return created;
    });

    await this.audit.log({
      userId: organizerId,
      action: 'EVENT_CREATED',
      entityType: 'Event',
      entityId: event.id,
      metadata: { title: event.title, status: EventStatus.DRAFT }
    });

    return event;
  }

  async update(id: string, dto: UpdateEventDto, userId: string, userRole: UserRole): Promise<any> {
    const existing = await this.prisma.event.findUnique({
      where: { id },
      select: { id: true, organizerId: true, status: true }
    });
    if (!existing) throw new NotFoundException('Event not found');
    if (userRole !== UserRole.ADMIN && existing.organizerId !== userId)
      throw new ForbiddenException('You do not have permission to edit this event');

    if (dto.minTeamSize !== undefined || dto.maxTeamSize !== undefined) {
      this.validateTeamSize(dto.minTeamSize, dto.maxTeamSize);
    }

    let slug: string | undefined;
    if (dto.title || dto.slug) {
      const baseSlug = dto.slug || (dto.title ? this.generateSlug(dto.title) : undefined);
      if (baseSlug) slug = await this.ensureUniqueSlug(baseSlug, id);
    }

    const event = await this.prisma.event.update({
      where: { id },
      data: {
        ...(dto.title && { title: dto.title }),
        ...(slug && { slug }),
        ...(dto.shortDescription !== undefined && { shortDescription: dto.shortDescription }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.eventType && { eventType: dto.eventType }),
        ...(dto.mode && { mode: dto.mode }),
        ...(dto.registrationOpenAt !== undefined && { registrationOpenAt: dto.registrationOpenAt }),
        ...(dto.registrationCloseAt !== undefined && {
          registrationCloseAt: dto.registrationCloseAt
        }),
        ...(dto.capacity !== undefined && { capacity: dto.capacity }),
        ...(dto.capacityType && { capacityType: dto.capacityType }),
        ...(dto.fee !== undefined && { fee: dto.fee ? (dto.fee as unknown as never) : null }),
        ...(dto.currency && { currency: dto.currency }),
        ...(dto.isFeatured !== undefined && { isFeatured: dto.isFeatured }),
        ...(dto.coverImage !== undefined && { coverImage: dto.coverImage }),
        ...(dto.bannerImage !== undefined && { bannerImage: dto.bannerImage }),
        ...(dto.minTeamSize !== undefined && { minTeamSize: dto.minTeamSize }),
        ...(dto.maxTeamSize !== undefined && { maxTeamSize: dto.maxTeamSize }),
        ...(dto.venueId !== undefined && { venueId: dto.venueId })
      },
      include: {
        organizer: { select: { id: true, name: true, email: true, role: true } },
        venue: true,
        links: true
      }
    });

    await this.audit.log({
      userId,
      action: 'EVENT_UPDATED',
      entityType: 'Event',
      entityId: id,
      metadata: { fields: Object.keys(dto) }
    });

    return event;
  }

  async remove(id: string, userId: string, userRole: UserRole): Promise<void> {
    const event = await this.prisma.event.findUnique({
      where: { id },
      select: { id: true, organizerId: true }
    });
    if (!event) throw new NotFoundException('Event not found');
    if (userRole !== UserRole.ADMIN && event.organizerId !== userId)
      throw new ForbiddenException('You do not have permission to delete this event');

    await this.prisma.event.update({
      where: { id },
      data: { archivedAt: new Date() }
    });

    await this.audit.log({
      userId,
      action: 'EVENT_ARCHIVED',
      entityType: 'Event',
      entityId: id
    });
  }

  // ─── Status management ────────────────────────────────────────────────────

  async updateStatus(
    id: string,
    newStatus: EventStatus,
    userId: string,
    userRole: UserRole
  ): Promise<any> {
    const event = await this.prisma.event.findUnique({
      where: { id },
      select: { id: true, organizerId: true, status: true }
    });
    if (!event) throw new NotFoundException('Event not found');
    if (userRole !== UserRole.ADMIN && event.organizerId !== userId)
      throw new ForbiddenException('You do not have permission to modify this event');

    this.validateStatusTransition(event.status, newStatus);

    const updateData: any = { status: newStatus };
    if (newStatus === EventStatus.PUBLISHED && event.status !== EventStatus.PUBLISHED) {
      updateData.publishedAt = new Date();
    }

    const updated = await this.prisma.event.update({ where: { id }, data: updateData });

    await this.audit.log({
      userId,
      action: `EVENT_STATUS_${newStatus}`,
      entityType: 'Event',
      entityId: id,
      metadata: { from: event.status, to: newStatus }
    });

    return updated;
  }

  // ─── Queries ──────────────────────────────────────────────────────────────

  /**
   * Public search/filter for event listing (no auth required)
   */
  async search(params: {
    search?: string;
    eventType?: string;
    mode?: string;
    status?: string;
    upcoming?: boolean;
    page?: number;
    limit?: number;
  }): Promise<any> {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(50, Math.max(1, params.limit || 20));
    const skip = (page - 1) * limit;

    const where: any = { archivedAt: null };

    if (params.search) {
      where.OR = [
        { title: { contains: params.search, mode: 'insensitive' } },
        { description: { contains: params.search, mode: 'insensitive' } }
      ];
    }
    if (params.eventType) where.eventType = params.eventType;
    if (params.mode) {
      if (!Object.values(EventMode).includes(params.mode as EventMode))
        throw new BadRequestException('Invalid event mode');
      where.mode = params.mode as EventMode;
    }
    if (params.status) {
      if (!Object.values(EventStatus).includes(params.status as EventStatus))
        throw new BadRequestException('Invalid event status');
      where.status = params.status as EventStatus;
    } else {
      where.status = { in: ['PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'ONGOING'] };
    }
    if (params.upcoming) where.registrationOpenAt = { gte: new Date() };

    const [events, total] = await Promise.all([
      this.prisma.event.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
        select: {
          id: true,
          title: true,
          slug: true,
          shortDescription: true,
          eventType: true,
          status: true,
          mode: true,
          registrationOpenAt: true,
          registrationCloseAt: true,
          capacity: true,
          capacityType: true,
          isFeatured: true,
          coverImage: true,
          createdAt: true,
          _count: {
            select: {
              registrations: { where: { status: { in: ['CONFIRMED', 'PENDING'] } } }
            }
          }
        }
      }),
      this.prisma.event.count({ where })
    ]);

    return { events, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
  }

  /**
   * Management event list with server-side search, filter, sort, pagination.
   * Organizers see only their events; admins see all.
   */
  async findForManagement(
    userId: string,
    userRole: UserRole,
    params: ManagementListParams = {}
  ): Promise<any> {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(100, Math.max(1, params.limit || 20));
    const skip = (page - 1) * limit;

    // Validate sort field — never interpolate raw client input into orderBy
    const sortField: ManagementSortField = MANAGEMENT_SORT_FIELDS.includes(
      params.sortBy as ManagementSortField
    )
      ? (params.sortBy as ManagementSortField)
      : 'createdAt';
    const sortDir = params.sortDir === 'asc' ? 'asc' : 'desc';

    const where: any =
      userRole === UserRole.ADMIN
        ? { archivedAt: null }
        : { organizerId: userId, archivedAt: null };

    if (params.search) {
      where.OR = [
        { title: { contains: params.search, mode: 'insensitive' } },
        { shortDescription: { contains: params.search, mode: 'insensitive' } }
      ];
    }
    if (params.status) {
      if (!Object.values(EventStatus).includes(params.status as EventStatus))
        throw new BadRequestException('Invalid event status filter');
      where.status = params.status as EventStatus;
    }
    if (params.eventType) where.eventType = params.eventType;
    if (params.mode) {
      if (!Object.values(EventMode).includes(params.mode as EventMode))
        throw new BadRequestException('Invalid event mode filter');
      where.mode = params.mode as EventMode;
    }

    const [events, total] = await Promise.all([
      this.prisma.event.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortField]: sortDir },
        include: {
          organizer: { select: { id: true, name: true, email: true } },
          venue: { select: { id: true, name: true, address: true } },
          _count: {
            select: {
              registrations: { where: { status: { in: ['CONFIRMED', 'PENDING'] } } },
              teams: true
            }
          }
        }
      }),
      this.prisma.event.count({ where })
    ]);

    return { events, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
  }

  /**
   * Get a single event for management (organizer/admin).
   * Includes operational summary counts.
   */
  async findOneForManagement(id: string, userId: string, userRole: UserRole): Promise<any> {
    const event = await this.prisma.event.findUnique({
      where: { id },
      include: {
        organizer: { select: { id: true, name: true, email: true } },
        venue: true,
        links: { orderBy: { sortOrder: 'asc' } },
        schedules: { orderBy: { startTime: 'asc' } },
        registrationForm: {
          include: { fields: { orderBy: { sortOrder: 'asc' } } }
        },
        _count: {
          select: {
            registrations: true,
            teams: true
          }
        }
      }
    });

    if (!event) throw new NotFoundException('Event not found');
    if (userRole !== UserRole.ADMIN && event.organizerId !== userId)
      throw new ForbiddenException('You do not have permission to access this event');

    // Operational counts — registration status breakdown (avoid N+1 with groupBy)
    const regStatusCounts = await this.prisma.registration.groupBy({
      by: ['status'],
      where: { eventId: id },
      _count: { status: true }
    });

    const registrationSummary: Record<string, number> = {};
    for (const row of regStatusCounts) {
      registrationSummary[row.status] = row._count.status;
    }

    const confirmedCount =
      (registrationSummary['CONFIRMED'] || 0) + (registrationSummary['PENDING'] || 0);
    const availableCapacity =
      event.capacity != null ? Math.max(0, event.capacity - confirmedCount) : null;
    const registrationPct =
      event.capacity != null && event.capacity > 0
        ? Math.round((confirmedCount / event.capacity) * 100)
        : null;

    return {
      ...event,
      operationalSummary: {
        confirmedRegistrations: confirmedCount,
        totalRegistrations: event._count.registrations,
        availableCapacity,
        registrationPct,
        teamCount: event._count.teams,
        registrationsByStatus: registrationSummary,
        validNextStatuses: this.VALID_TRANSITIONS[event.status as EventStatus] ?? []
      }
    };
  }

  /**
   * Operational summary (lightweight) for dashboard widgets.
   */
  async getOperationalSummary(id: string, userId: string, userRole: UserRole): Promise<any> {
    // Delegate to findOneForManagement which already computes summary
    const event = await this.findOneForManagement(id, userId, userRole);
    return event.operationalSummary;
  }

  /**
   * Public event by slug
   */
  async findBySlug(slug: string): Promise<any> {
    const event = await this.prisma.event.findUnique({
      where: { slug },
      include: {
        organizer: { select: { id: true, name: true } },
        venue: true,
        links: { orderBy: { sortOrder: 'asc' } },
        schedules: { orderBy: { startTime: 'asc' } },
        eventSpeakers: {
          include: { speaker: true },
          orderBy: { sortOrder: 'asc' }
        },
        eventMentors: {
          include: { mentor: true },
          orderBy: { sortOrder: 'asc' }
        },
        _count: {
          select: {
            registrations: { where: { status: { in: ['CONFIRMED', 'PENDING'] } } }
          }
        }
      }
    });

    if (
      !event ||
      event.archivedAt ||
      !(<EventStatus[]>[
        EventStatus.PUBLISHED,
        EventStatus.REGISTRATION_OPEN,
        EventStatus.REGISTRATION_CLOSED,
        EventStatus.ONGOING,
        EventStatus.COMPLETED
      ]).includes(event.status)
    ) {
      throw new NotFoundException('Event not found');
    }

    return event;
  }
}
