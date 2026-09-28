import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEventDto, CreateEventLinkDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { EventMode, EventStatus, UserRole } from '@gdg/types';
import { StorageService } from '../storage/storage.service';

@Injectable()
export class EventsService {
  constructor(private prisma: PrismaService) {}

  /**
   * Generate URL-safe slug from title
   */
  private generateSlug(title: string): string {
    return title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .substring(0, 100);
  }

  /**
   * Ensure unique slug
   */
  private async ensureUniqueSlug(baseSlug: string, excludeId?: string): Promise<string> {
    let slug = baseSlug;
    let counter = 1;

    while (true) {
      const existing = await this.prisma.event.findUnique({
        where: { slug },
        select: { id: true }
      });

      if (!existing || existing.id === excludeId) {
        return slug;
      }

      slug = `${baseSlug}-${counter}`;
      counter++;
    }
  }

  /**
   * Validate event mode-specific fields
   */
  private validateModeFields(
    mode: string,
    venueId: string | undefined,
    links: CreateEventLinkDto[]
  ): void {
    if (mode === 'ONLINE' || mode === 'HYBRID') {
      const hasOnlineLink = links.some((link) => link.type === 'meeting' || link.type === 'stream');
      if (!hasOnlineLink && mode === 'ONLINE') {
        throw new BadRequestException('Online events require at least one meeting or stream link');
      }
    }

    if (mode === 'OFFLINE' && !venueId) {
      throw new BadRequestException('Offline events require a venue');
    }
  }

  /**
   * Validate team size configuration
   */
  private validateTeamSize(minTeamSize?: number, maxTeamSize?: number): void {
    if (minTeamSize && maxTeamSize && minTeamSize > maxTeamSize) {
      throw new BadRequestException('Minimum team size cannot exceed maximum team size');
    }
  }

  async assertCanManage(id: string, userId: string, userRole: UserRole): Promise<void> {
    const event = await this.prisma.event.findUnique({
      where: { id },
      select: { organizerId: true }
    });
    if (!event) throw new NotFoundException('Event not found');
    if (userRole !== UserRole.ADMIN && event.organizerId !== userId)
      throw new ForbiddenException('You do not have permission to manage this event');
  }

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

  /**
   * Create a new event
   */
  async create(dto: CreateEventDto, organizerId: string): Promise<any> {
    // Validate team sizes
    this.validateTeamSize(dto.minTeamSize, dto.maxTeamSize);

    // Generate slug
    const baseSlug = dto.slug || this.generateSlug(dto.title);
    const slug = await this.ensureUniqueSlug(baseSlug);

    // Validate mode-specific fields
    this.validateModeFields(dto.mode, dto.venueId, dto.links || []);

    // Create event in transaction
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
          organizer: {
            select: { id: true, name: true, email: true, role: true }
          },
          venue: true
        }
      });

      // Create links if provided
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

    return event;
  }

  /**
   * Update an event
   */
  async update(id: string, dto: UpdateEventDto, userId: string, userRole: UserRole): Promise<any> {
    const existing = await this.prisma.event.findUnique({
      where: { id },
      select: { id: true, organizerId: true, status: true }
    });

    if (!existing) {
      throw new NotFoundException('Event not found');
    }

    // Authorization check
    if (userRole !== UserRole.ADMIN && existing.organizerId !== userId) {
      throw new ForbiddenException('You do not have permission to edit this event');
    }

    // Validate team sizes
    if (dto.minTeamSize !== undefined || dto.maxTeamSize !== undefined) {
      this.validateTeamSize(dto.minTeamSize, dto.maxTeamSize);
    }

    // Handle slug if title changed
    let slug: string | undefined;
    if (dto.title || dto.slug) {
      const baseSlug = dto.slug || (dto.title ? this.generateSlug(dto.title) : undefined);
      if (baseSlug) {
        slug = await this.ensureUniqueSlug(baseSlug, id);
      }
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
        organizer: {
          select: { id: true, name: true, email: true, role: true }
        },
        venue: true,
        links: true
      }
    });

    return event;
  }

  /**
   * Get event by slug (public)
   */
  async findBySlug(slug: string): Promise<any> {
    const event = await this.prisma.event.findUnique({
      where: { slug },
      include: {
        organizer: {
          select: { id: true, name: true }
        },
        venue: true,
        links: {
          orderBy: { sortOrder: 'asc' }
        },
        schedules: {
          orderBy: { startTime: 'asc' }
        },
        eventSpeakers: {
          include: {
            speaker: true
          },
          orderBy: { sortOrder: 'asc' }
        },
        eventMentors: {
          include: {
            mentor: true
          },
          orderBy: { sortOrder: 'asc' }
        },
        _count: {
          select: {
            registrations: {
              where: {
                status: { in: ['CONFIRMED', 'PENDING'] }
              }
            }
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

  /**
   * Search and filter events (public)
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

    const where: any = {
      archivedAt: null
    };

    // Search by title/description
    if (params.search) {
      where.OR = [
        { title: { contains: params.search, mode: 'insensitive' } },
        { description: { contains: params.search, mode: 'insensitive' } }
      ];
    }

    // Filter by event type
    if (params.eventType) {
      where.eventType = params.eventType;
    }

    // Filter by mode
    if (params.mode) {
      if (!Object.values(EventMode).includes(params.mode as EventMode)) {
        throw new BadRequestException('Invalid event mode');
      }
      where.mode = params.mode as EventMode;
    }

    // Filter by status
    if (params.status) {
      if (!Object.values(EventStatus).includes(params.status as EventStatus)) {
        throw new BadRequestException('Invalid event status');
      }
      where.status = params.status as EventStatus;
    } else {
      // Default: show published events
      where.status = { in: ['PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'ONGOING'] };
    }

    // Upcoming events
    if (params.upcoming) {
      where.registrationOpenAt = { gte: new Date() };
    }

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
              registrations: {
                where: {
                  status: { in: ['CONFIRMED', 'PENDING'] }
                }
              }
            }
          }
        }
      }),
      this.prisma.event.count({ where })
    ]);

    return {
      events,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    };
  }

  /**
   * Get events for management (organizer/admin)
   */
  async findForManagement(userId: string, userRole: UserRole): Promise<any[]> {
    const where: any =
      userRole === UserRole.ADMIN
        ? { archivedAt: null }
        : { organizerId: userId, archivedAt: null };

    return this.prisma.event.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        venue: true,
        _count: {
          select: {
            registrations: {
              where: {
                status: { in: ['CONFIRMED', 'PENDING'] }
              }
            },
            teams: true
          }
        }
      }
    });
  }

  /**
   * Get event by ID for management
   */
  async findOneForManagement(id: string, userId: string, userRole: UserRole): Promise<any> {
    const event = await this.prisma.event.findUnique({
      where: { id },
      include: {
        organizer: {
          select: { id: true, name: true, email: true }
        },
        venue: true,
        links: {
          orderBy: { sortOrder: 'asc' }
        },
        registrationForm: {
          include: {
            fields: {
              orderBy: { sortOrder: 'asc' }
            }
          }
        },
        _count: {
          select: {
            registrations: true,
            teams: true
          }
        }
      }
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    // Authorization
    if (userRole !== UserRole.ADMIN && event.organizerId !== userId) {
      throw new ForbiddenException('You do not have permission to access this event');
    }

    return event;
  }

  /**
   * Update event status (lifecycle management)
   */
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

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    // Authorization
    if (userRole !== UserRole.ADMIN && event.organizerId !== userId) {
      throw new ForbiddenException('You do not have permission to modify this event');
    }

    // Validate status transition
    this.validateStatusTransition(event.status, newStatus);

    const updateData: any = {
      status: newStatus
    };

    if (newStatus === EventStatus.PUBLISHED && event.status !== EventStatus.PUBLISHED) {
      updateData.publishedAt = new Date();
    }

    return this.prisma.event.update({
      where: { id },
      data: updateData
    });
  }

  /**
   * Validate status transitions
   */
  private validateStatusTransition(currentStatus: EventStatus, newStatus: EventStatus): void {
    const validTransitions: Record<EventStatus, EventStatus[]> = {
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

    if (!validTransitions[currentStatus]?.includes(newStatus)) {
      throw new BadRequestException(
        `Invalid status transition from ${currentStatus} to ${newStatus}`
      );
    }
  }

  /**
   * Delete/archive event
   */
  async remove(id: string, userId: string, userRole: UserRole): Promise<void> {
    const event = await this.prisma.event.findUnique({
      where: { id },
      select: { id: true, organizerId: true }
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    // Authorization
    if (userRole !== UserRole.ADMIN && event.organizerId !== userId) {
      throw new ForbiddenException('You do not have permission to delete this event');
    }

    // Soft delete
    await this.prisma.event.update({
      where: { id },
      data: { archivedAt: new Date() }
    });
  }

  /**
   * Get public event gallery images
   */
  async getGalleryImages(): Promise<any[]> {
    const galleries = await this.prisma.eventGallery.findMany({
      include: {
        images: {
          orderBy: { sortOrder: 'asc' }
        },
        event: {
          select: {
            id: true,
            title: true,
            slug: true,
            coverImage: true,
            eventType: true,
            createdAt: true
          }
        }
      },
      orderBy: { sortOrder: 'asc' }
    });

    const flatImages: Array<{
      id: string;
      imageUrl: string;
      thumbnailUrl?: string | null;
      title: string;
      eventTitle: string;
      eventSlug: string;
      eventType: string;
      caption?: string | null;
      date?: Date;
    }> = [];

    for (const gallery of galleries) {
      for (const img of gallery.images) {
        flatImages.push({
          id: img.id,
          imageUrl: img.imageUrl,
          thumbnailUrl: img.thumbnailUrl,
          title: gallery.title || gallery.event.title,
          eventTitle: gallery.event.title,
          eventSlug: gallery.event.slug,
          eventType: gallery.event.eventType,
          caption: img.caption || img.altText,
          date: img.createdAt
        });
      }
    }

    if (flatImages.length === 0) {
      const eventsWithCover = await this.prisma.event.findMany({
        where: {
          coverImage: { not: null },
          archivedAt: null
        },
        select: {
          id: true,
          title: true,
          slug: true,
          coverImage: true,
          eventType: true,
          shortDescription: true,
          createdAt: true
        },
        orderBy: { createdAt: 'desc' },
        take: 30
      });

      for (const ev of eventsWithCover) {
        if (ev.coverImage) {
          flatImages.push({
            id: ev.id,
            imageUrl: ev.coverImage,
            thumbnailUrl: ev.coverImage,
            title: ev.title,
            eventTitle: ev.title,
            eventSlug: ev.slug,
            eventType: ev.eventType,
            caption: ev.shortDescription,
            date: ev.createdAt
          });
        }
      }
    }

    return flatImages;
  }
}
