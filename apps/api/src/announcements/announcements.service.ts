import { Injectable, NotFoundException, ForbiddenException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  AnnouncementStatus,
  NotificationCategory,
  RegistrationStatus,
  UserRole
} from '@prisma/client';
import {
  CreateAnnouncementDto,
  UpdateAnnouncementDto
} from '../notifications/dto/notifications.dto';

@Injectable()
export class AnnouncementsService {
  private readonly logger = new Logger(AnnouncementsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService
  ) {}

  /**
   * Helper to verify event ownership or admin privileges
   */
  private async checkEventAuthorization(eventId: string, userId: string, userRole: UserRole) {
    if (userRole === UserRole.SUPER_ADMIN) {
      return;
    }
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: { organizerId: true }
    });
    if (!event) {
      throw new NotFoundException('Event not found');
    }
    if (event.organizerId !== userId) {
      throw new ForbiddenException(
        'Only the event organizer or an admin can manage announcements for this event'
      );
    }
  }

  /**
   * Create an announcement for an event (starts in DRAFT status)
   */
  async createAnnouncement(
    eventId: string,
    userId: string,
    userRole: UserRole,
    dto: CreateAnnouncementDto,
    reqMeta?: { ip?: string; userAgent?: string }
  ) {
    await this.checkEventAuthorization(eventId, userId, userRole);

    const announcement = await this.prisma.announcement.create({
      data: {
        eventId,
        authorId: userId,
        title: dto.title,
        content: dto.content,
        isPinned: dto.isPinned ?? false,
        status: AnnouncementStatus.DRAFT
      }
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'ANNOUNCEMENT_CREATED',
        entityType: 'Announcement',
        entityId: announcement.id,
        userId,
        metadata: { eventId, title: announcement.title },
        ipAddress: reqMeta?.ip,
        userAgent: reqMeta?.userAgent
      }
    });

    return announcement;
  }

  /**
   * Get all announcements for an event (organizers see all, public sees only published)
   */
  async getEventAnnouncements(eventId: string, userId?: string, userRole?: UserRole) {
    const isAuthorized =
      userRole === UserRole.SUPER_ADMIN || (userId && (await this.isEventOrganizer(eventId, userId)));

    const where: any = { eventId };
    if (!isAuthorized) {
      where.status = AnnouncementStatus.PUBLISHED;
    }

    return this.prisma.announcement.findMany({
      where,
      orderBy: [{ isPinned: 'desc' }, { publishedAt: 'desc' }, { createdAt: 'desc' }],
      include: {
        author: {
          select: { id: true, name: true, profilePhoto: true }
        }
      }
    });
  }

  /**
   * Update announcement
   */
  async updateAnnouncement(
    eventId: string,
    announcementId: string,
    userId: string,
    userRole: UserRole,
    dto: UpdateAnnouncementDto,
    reqMeta?: { ip?: string; userAgent?: string }
  ) {
    await this.checkEventAuthorization(eventId, userId, userRole);

    const announcement = await this.prisma.announcement.findFirst({
      where: { id: announcementId, eventId }
    });
    if (!announcement) {
      throw new NotFoundException('Announcement not found for this event');
    }

    const updated = await this.prisma.announcement.update({
      where: { id: announcementId },
      data: {
        ...(dto.title !== undefined && { title: dto.title }),
        ...(dto.content !== undefined && { content: dto.content }),
        ...(dto.isPinned !== undefined && { isPinned: dto.isPinned }),
        ...(dto.status !== undefined && { status: dto.status })
      }
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'ANNOUNCEMENT_UPDATED',
        entityType: 'Announcement',
        entityId: announcementId,
        userId,
        metadata: { eventId, updates: JSON.parse(JSON.stringify(dto)) },
        ipAddress: reqMeta?.ip,
        userAgent: reqMeta?.userAgent
      }
    });

    return updated;
  }

  /**
   * Delete announcement
   */
  async deleteAnnouncement(
    eventId: string,
    announcementId: string,
    userId: string,
    userRole: UserRole,
    reqMeta?: { ip?: string; userAgent?: string }
  ) {
    await this.checkEventAuthorization(eventId, userId, userRole);

    const announcement = await this.prisma.announcement.findFirst({
      where: { id: announcementId, eventId }
    });
    if (!announcement) {
      throw new NotFoundException('Announcement not found for this event');
    }

    await this.prisma.announcement.delete({
      where: { id: announcementId }
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'ANNOUNCEMENT_DELETED',
        entityType: 'Announcement',
        entityId: announcementId,
        userId,
        metadata: { eventId },
        ipAddress: reqMeta?.ip,
        userAgent: reqMeta?.userAgent
      }
    });

    return { success: true };
  }

  /**
   * Publish announcement and trigger fan-out notifications to eligible event participants
   */
  async publishAnnouncement(
    eventId: string,
    announcementId: string,
    userId: string,
    userRole: UserRole,
    reqMeta?: { ip?: string; userAgent?: string }
  ) {
    await this.checkEventAuthorization(eventId, userId, userRole);

    const announcement = await this.prisma.announcement.findFirst({
      where: { id: announcementId, eventId }
    });
    if (!announcement) {
      throw new NotFoundException('Announcement not found for this event');
    }

    const isAlreadyPublished = announcement.status === AnnouncementStatus.PUBLISHED;

    const published = await this.prisma.announcement.update({
      where: { id: announcementId },
      data: {
        status: AnnouncementStatus.PUBLISHED,
        publishedAt: announcement.publishedAt || new Date()
      }
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'ANNOUNCEMENT_PUBLISHED',
        entityType: 'Announcement',
        entityId: announcementId,
        userId,
        metadata: { eventId, title: published.title },
        ipAddress: reqMeta?.ip,
        userAgent: reqMeta?.userAgent
      }
    });

    // Fan-out notifications to eligible registered participants (only if not already published to prevent duplicates)
    if (!isAlreadyPublished) {
      await this.fanOutAnnouncementNotifications(eventId, published);
    }

    return published;
  }

  /**
   * Get public announcements (across events or global)
   */
  async getPublicAnnouncements() {
    return this.prisma.announcement.findMany({
      where: { status: AnnouncementStatus.PUBLISHED },
      orderBy: [{ isPinned: 'desc' }, { publishedAt: 'desc' }],
      take: 50,
      include: {
        author: {
          select: { id: true, name: true }
        },
        event: {
          select: { id: true, title: true, slug: true }
        }
      }
    });
  }

  /**
   * Private fan-out notification logic
   */
  private async fanOutAnnouncementNotifications(
    eventId: string,
    announcement: { id: string; title: string; content: string }
  ) {
    // Eligible registrations: CONFIRMED, PENDING, WAITLISTED (exclude CANCELLED and REJECTED)
    const registrations = await this.prisma.registration.findMany({
      where: {
        eventId,
        status: {
          in: [
            RegistrationStatus.CONFIRMED,
            RegistrationStatus.PENDING,
            RegistrationStatus.WAITLISTED
          ]
        }
      },
      select: { userId: true }
    });

    const uniqueUserIds = Array.from(
      new Set(registrations.map((r) => r.userId).filter((id): id is string => Boolean(id)))
    );

    for (const targetUserId of uniqueUserIds) {
      try {
        await this.notificationsService.send({
          userId: targetUserId,
          title: `Announcement: ${announcement.title}`,
          message:
            announcement.content.length > 200
              ? announcement.content.substring(0, 197) + '...'
              : announcement.content,
          category: NotificationCategory.ANNOUNCEMENTS,
          eventId,
          actionUrl: `/events/${eventId}/announcements/${announcement.id}`,
          sendEmail: true
        });
      } catch (error) {
        this.logger.warn(
          `Failed to send announcement notification to user ${targetUserId}: ${error}`
        );
      }
    }
  }

  private async isEventOrganizer(eventId: string, userId: string): Promise<boolean> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: { organizerId: true }
    });
    return event?.organizerId === userId;
  }
}
