import { Injectable, NotFoundException, ForbiddenException, Logger } from '@nestjs/common';
import { AnnouncementStatus, NotificationCategory, RegistrationStatus, UserRole } from '@gdg/types';
import { PostgresService } from '../database/postgres.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  CreateAnnouncementDto,
  UpdateAnnouncementDto
} from '../notifications/dto/notifications.dto';

@Injectable()
export class AnnouncementsService {
  private readonly logger = new Logger(AnnouncementsService.name);

  constructor(
    private readonly db: PostgresService,
    private readonly notificationsService: NotificationsService
  ) {}

  private async checkEventAuthorization(eventId: string, userId: string, userRole: UserRole) {
    if (userRole === UserRole.SUPER_ADMIN) {
      return;
    }
    const rows = await this.db.sql<Array<{ organizerId: string }>>`
      SELECT organizer_id AS "organizerId" FROM events WHERE id = ${eventId} LIMIT 1
    `;
    if (!rows[0]) {
      throw new NotFoundException('Event not found');
    }
    if (rows[0].organizerId !== userId) {
      throw new ForbiddenException(
        'Only the event organizer or an admin can manage announcements for this event'
      );
    }
  }

  async createAnnouncement(
    eventId: string,
    userId: string,
    userRole: UserRole,
    dto: CreateAnnouncementDto,
    reqMeta?: { ip?: string; userAgent?: string }
  ) {
    await this.checkEventAuthorization(eventId, userId, userRole);

    const [announcement] = await this.db.sql<Record<string, unknown>[]>`
      INSERT INTO announcements (
        id, event_id, author_id, title, content, is_pinned, status, created_at, updated_at
      )
      VALUES (
        gen_random_uuid(),
        ${eventId},
        ${userId},
        ${dto.title},
        ${dto.content},
        ${dto.isPinned ?? false},
        ${AnnouncementStatus.DRAFT},
        NOW(),
        NOW()
      )
      RETURNING
        id, event_id AS "eventId", author_id AS "authorId", title, content,
        is_pinned AS "isPinned", status, published_at AS "publishedAt",
        created_at AS "createdAt", updated_at AS "updatedAt"
    `;

    await this.db.sql`
      INSERT INTO audit_logs (id, action, entity_type, entity_id, user_id, metadata, ip_address, user_agent, occurred_at)
      VALUES (
        gen_random_uuid(),
        'ANNOUNCEMENT_CREATED',
        'Announcement',
        ${String(announcement.id)},
        ${userId},
        ${this.db.json({ eventId, title: announcement.title })},
        ${reqMeta?.ip ?? null},
        ${reqMeta?.userAgent ?? null},
        NOW()
      )
    `;

    return announcement;
  }

  async getEventAnnouncements(eventId: string, userId?: string, userRole?: UserRole) {
    const isAuthorized =
      userRole === UserRole.SUPER_ADMIN ||
      (userId && (await this.isEventOrganizer(eventId, userId)));

    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        a.id, a.event_id AS "eventId", a.author_id AS "authorId",
        a.title, a.content, a.is_pinned AS "isPinned", a.status,
        a.published_at AS "publishedAt", a.created_at AS "createdAt", a.updated_at AS "updatedAt",
        u.id AS "author__id", u.name AS "author__name", u.profile_photo AS "author__profilePhoto"
      FROM announcements a
      LEFT JOIN users u ON u.id = a.author_id
      WHERE a.event_id = ${eventId}
        AND (${Boolean(isAuthorized)} = true OR a.status::text = ${AnnouncementStatus.PUBLISHED})
      ORDER BY a.is_pinned DESC, a.published_at DESC NULLS LAST, a.created_at DESC
    `;

    return rows.map(({ author__id, author__name, author__profilePhoto, ...rest }) => ({
      ...rest,
      author: author__id
        ? { id: author__id, name: author__name, profilePhoto: author__profilePhoto }
        : null
    }));
  }

  async updateAnnouncement(
    eventId: string,
    announcementId: string,
    userId: string,
    userRole: UserRole,
    dto: UpdateAnnouncementDto,
    reqMeta?: { ip?: string; userAgent?: string }
  ) {
    await this.checkEventAuthorization(eventId, userId, userRole);

    const existing = await this.db.sql`
      SELECT id FROM announcements WHERE id = ${announcementId} AND event_id = ${eventId} LIMIT 1
    `;
    if (existing.length === 0) {
      throw new NotFoundException('Announcement not found for this event');
    }

    const [updated] = await this.db.sql<Record<string, unknown>[]>`
      UPDATE announcements
      SET
        title = ${dto.title !== undefined ? dto.title : this.db.sql`title`},
        content = ${dto.content !== undefined ? dto.content : this.db.sql`content`},
        is_pinned = ${dto.isPinned !== undefined ? dto.isPinned : this.db.sql`is_pinned`},
        status = ${dto.status !== undefined ? dto.status : this.db.sql`status`},
        updated_at = NOW()
      WHERE id = ${announcementId}
      RETURNING
        id, event_id AS "eventId", author_id AS "authorId", title, content,
        is_pinned AS "isPinned", status, published_at AS "publishedAt",
        created_at AS "createdAt", updated_at AS "updatedAt"
    `;

    await this.db.sql`
      INSERT INTO audit_logs (id, action, entity_type, entity_id, user_id, metadata, ip_address, user_agent, occurred_at)
      VALUES (
        gen_random_uuid(),
        'ANNOUNCEMENT_UPDATED',
        'Announcement',
        ${announcementId},
        ${userId},
        ${this.db.json({ eventId, updates: JSON.parse(JSON.stringify(dto)) })},
        ${reqMeta?.ip ?? null},
        ${reqMeta?.userAgent ?? null},
        NOW()
      )
    `;

    return updated;
  }

  async deleteAnnouncement(
    eventId: string,
    announcementId: string,
    userId: string,
    userRole: UserRole,
    reqMeta?: { ip?: string; userAgent?: string }
  ) {
    await this.checkEventAuthorization(eventId, userId, userRole);

    const existing = await this.db.sql`
      SELECT id FROM announcements WHERE id = ${announcementId} AND event_id = ${eventId} LIMIT 1
    `;
    if (existing.length === 0) {
      throw new NotFoundException('Announcement not found for this event');
    }

    await this.db.sql`DELETE FROM announcements WHERE id = ${announcementId}`;

    await this.db.sql`
      INSERT INTO audit_logs (id, action, entity_type, entity_id, user_id, metadata, ip_address, user_agent, occurred_at)
      VALUES (
        gen_random_uuid(),
        'ANNOUNCEMENT_DELETED',
        'Announcement',
        ${announcementId},
        ${userId},
        ${this.db.json({ eventId })},
        ${reqMeta?.ip ?? null},
        ${reqMeta?.userAgent ?? null},
        NOW()
      )
    `;

    return { success: true };
  }

  async publishAnnouncement(
    eventId: string,
    announcementId: string,
    userId: string,
    userRole: UserRole,
    reqMeta?: { ip?: string; userAgent?: string }
  ) {
    await this.checkEventAuthorization(eventId, userId, userRole);

    const existingRows = await this.db.sql<
      Array<{ id: string; status: string; publishedAt: Date | null }>
    >`
      SELECT id, status, published_at AS "publishedAt"
      FROM announcements
      WHERE id = ${announcementId} AND event_id = ${eventId}
      LIMIT 1
    `;
    const announcement = existingRows[0];
    if (!announcement) {
      throw new NotFoundException('Announcement not found for this event');
    }

    const isAlreadyPublished = announcement.status === AnnouncementStatus.PUBLISHED;

    const [published] = await this.db.sql<
      Array<{ id: string; title: string; content: string; [key: string]: unknown }>
    >`
      UPDATE announcements
      SET
        status = ${AnnouncementStatus.PUBLISHED},
        published_at = COALESCE(published_at, NOW()),
        updated_at = NOW()
      WHERE id = ${announcementId}
      RETURNING
        id, event_id AS "eventId", author_id AS "authorId", title, content,
        is_pinned AS "isPinned", status, published_at AS "publishedAt",
        created_at AS "createdAt", updated_at AS "updatedAt"
    `;

    await this.db.sql`
      INSERT INTO audit_logs (id, action, entity_type, entity_id, user_id, metadata, ip_address, user_agent, occurred_at)
      VALUES (
        gen_random_uuid(),
        'ANNOUNCEMENT_PUBLISHED',
        'Announcement',
        ${announcementId},
        ${userId},
        ${this.db.json({ eventId, title: published.title })},
        ${reqMeta?.ip ?? null},
        ${reqMeta?.userAgent ?? null},
        NOW()
      )
    `;

    if (!isAlreadyPublished) {
      await this.fanOutAnnouncementNotifications(eventId, published);
    }

    return published;
  }

  async getPublicAnnouncements() {
    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        a.id, a.event_id AS "eventId", a.author_id AS "authorId",
        a.title, a.content, a.is_pinned AS "isPinned", a.status,
        a.published_at AS "publishedAt", a.created_at AS "createdAt", a.updated_at AS "updatedAt",
        u.id AS "author__id", u.name AS "author__name",
        e.id AS "event__id", e.title AS "event__title", e.slug AS "event__slug"
      FROM announcements a
      LEFT JOIN users u ON u.id = a.author_id
      LEFT JOIN events e ON e.id = a.event_id
      WHERE a.status::text = ${AnnouncementStatus.PUBLISHED}
      ORDER BY a.is_pinned DESC, a.published_at DESC NULLS LAST
      LIMIT 50
    `;

    return rows.map(
      ({ author__id, author__name, event__id, event__title, event__slug, ...rest }) => ({
        ...rest,
        author: author__id ? { id: author__id, name: author__name } : null,
        event: event__id ? { id: event__id, title: event__title, slug: event__slug } : null
      })
    );
  }

  private async fanOutAnnouncementNotifications(
    eventId: string,
    announcement: { id: string; title: string; content: string }
  ) {
    const eligibleStatuses = [
      RegistrationStatus.CONFIRMED,
      RegistrationStatus.PENDING,
      RegistrationStatus.WAITLISTED
    ];
    const registrations = await this.db.sql<Array<{ userId: string }>>`
      SELECT DISTINCT user_id AS "userId"
      FROM registrations
      WHERE event_id = ${eventId}
        AND status::text = ANY(${eligibleStatuses})
        AND user_id IS NOT NULL
    `;

    for (const { userId: targetUserId } of registrations) {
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
    const rows = await this.db.sql<Array<{ organizerId: string }>>`
      SELECT organizer_id AS "organizerId" FROM events WHERE id = ${eventId} LIMIT 1
    `;
    return rows[0]?.organizerId === userId;
  }
}
