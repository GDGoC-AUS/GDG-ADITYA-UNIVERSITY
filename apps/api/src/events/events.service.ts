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
    venueText: string | undefined,
    links: CreateEventLinkDto[]
  ): void {
    if (mode === 'ONLINE' && links.length === 0) {
      // Allow creating draft online events even before meeting link is finalized
    }
    if (mode === 'OFFLINE' && !venueId && !venueText?.trim()) {
      // Allow flexible campus venues configured as venueText or linked Venue record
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
    if (userRole !== UserRole.SUPER_ADMIN && event.organizerId !== userId)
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
    this.validateModeFields(dto.mode, dto.venueId, dto.venueText, dto.links || []);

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
          startDate: dto.startDate,
          endDate: dto.endDate,
          venueText: dto.venueText?.trim() || null,
          categoryId: dto.categoryId || null,
          waitlistEnabled: dto.waitlistEnabled || false,
          registrationOpenAt: dto.registrationOpenAt,
          registrationCloseAt: dto.registrationCloseAt,
          capacity: dto.capacity,
          capacityType: dto.capacityType || 'PARTICIPANTS',
          isFeatured: dto.isFeatured || false,
          coverImage: dto.coverImage,
          bannerImage: dto.bannerImage,
          minTeamSize: dto.minTeamSize,
          maxTeamSize: dto.maxTeamSize,
          organizerId,
          venueId: dto.venueId || null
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
    if (userRole !== UserRole.SUPER_ADMIN && existing.organizerId !== userId) {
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
        ...(dto.startDate !== undefined && { startDate: dto.startDate }),
        ...(dto.endDate !== undefined && { endDate: dto.endDate }),
        ...(dto.venueText !== undefined && { venueText: dto.venueText?.trim() || null }),
        ...(dto.categoryId !== undefined && { categoryId: dto.categoryId || null }),
        ...(dto.waitlistEnabled !== undefined && { waitlistEnabled: dto.waitlistEnabled }),
        ...(dto.registrationOpenAt !== undefined && { registrationOpenAt: dto.registrationOpenAt }),
        ...(dto.registrationCloseAt !== undefined && {
          registrationCloseAt: dto.registrationCloseAt
        }),
        ...(dto.capacity !== undefined && { capacity: dto.capacity }),
        ...(dto.capacityType && { capacityType: dto.capacityType }),
        ...(dto.isFeatured !== undefined && { isFeatured: dto.isFeatured }),
        ...(dto.coverImage !== undefined && { coverImage: dto.coverImage?.trim() || null }),
        ...(dto.bannerImage !== undefined && { bannerImage: dto.bannerImage?.trim() || null }),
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
        category: true,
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
        galleries: {
          orderBy: { sortOrder: 'asc' },
          include: {
            images: {
              orderBy: { sortOrder: 'asc' }
            }
          }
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
        orderBy: [{ isFeatured: 'desc' }, { startDate: 'asc' }, { createdAt: 'desc' }],
        select: {
          id: true,
          title: true,
          slug: true,
          shortDescription: true,
          eventType: true,
          status: true,
          mode: true,
          startDate: true,
          endDate: true,
          venueText: true,
          waitlistEnabled: true,
          registrationOpenAt: true,
          registrationCloseAt: true,
          capacity: true,
          capacityType: true,
          isFeatured: true,
          coverImage: true,
          createdAt: true,
          category: { select: { id: true, name: true, slug: true, color: true } },
          venue: { select: { name: true, address: true } },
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
      userRole === UserRole.SUPER_ADMIN
        ? { archivedAt: null }
        : { organizerId: userId, archivedAt: null };

    return this.prisma.event.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        venue: true,
        category: true,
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
        galleries: {
          orderBy: { sortOrder: 'asc' },
          include: {
            images: {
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
    if (userRole !== UserRole.SUPER_ADMIN && event.organizerId !== userId) {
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
    if (userRole !== UserRole.SUPER_ADMIN && event.organizerId !== userId) {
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
    if (userRole !== UserRole.SUPER_ADMIN && event.organizerId !== userId) {
      throw new ForbiddenException('You do not have permission to delete this event');
    }

    // Soft delete
    await this.prisma.event.update({
      where: { id },
      data: { archivedAt: new Date() }
    });
  }

  /**
   * Add an uploaded ImageKit image to an event's gallery (uses existing EventGallery/GalleryImage tables).
   */
  async addGalleryImage(
    eventId: string,
    payload: { imageUrl: string; altText?: string; caption?: string },
    userId: string,
    userRole: UserRole
  ) {
    await this.assertCanManage(eventId, userId, userRole);
    const trimmedUrl = (payload.imageUrl || '').trim();
    if (!trimmedUrl || !/^https?:\/\//i.test(trimmedUrl)) {
      throw new BadRequestException('A valid uploaded image URL is required');
    }

    let gallery = await this.prisma.eventGallery.findFirst({
      where: { eventId },
      orderBy: { sortOrder: 'asc' }
    });
    if (!gallery) {
      gallery = await this.prisma.eventGallery.create({
        data: { eventId, title: 'Event Gallery', sortOrder: 0 }
      });
    }

    const count = await this.prisma.galleryImage.count({ where: { galleryId: gallery.id } });
    return this.prisma.galleryImage.create({
      data: {
        galleryId: gallery.id,
        imageUrl: trimmedUrl,
        altText: payload.altText?.trim() || null,
        caption: payload.caption?.trim() || null,
        sortOrder: count
      }
    });
  }

  async removeGalleryImage(
    eventId: string,
    imageId: string,
    userId: string,
    userRole: UserRole
  ) {
    await this.assertCanManage(eventId, userId, userRole);
    const image = await this.prisma.galleryImage.findFirst({
      where: { id: imageId, gallery: { eventId } }
    });
    if (!image) throw new NotFoundException('Gallery image not found');
    await this.prisma.galleryImage.delete({ where: { id: imageId } });
    return { deleted: true, id: imageId };
  }
}
