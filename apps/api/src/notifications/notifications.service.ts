import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger
} from '@nestjs/common';
import { NotificationCategory } from '@gdg/types';
import { PostgresService } from '../database/postgres.service';
import { EmailService } from '../auth/email.service';
import { NotificationQueryDto, UpdateNotificationPreferenceDto } from './dto/notifications.dto';

export interface SendNotificationOptions {
  userId: string;
  title: string;
  message: string;
  category: NotificationCategory;
  eventId?: string;
  actionUrl?: string;
  sendEmail?: boolean;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly db: PostgresService,
    private readonly emailService: EmailService
  ) {}

  async send(options: SendNotificationOptions) {
    const { userId, title, message, category, eventId, actionUrl, sendEmail } = options;

    const prefRows = await this.db.sql<Array<{ enabled: boolean }>>`
      SELECT enabled FROM notification_preferences
      WHERE user_id = ${userId} AND category::text = ${category}
      LIMIT 1
    `;

    if (prefRows[0] && !prefRows[0].enabled) {
      this.logger.log(
        `Notification skipped for user ${userId} due to preference setting for category ${category}`
      );
      return null;
    }

    const [notification] = await this.db.sql<Record<string, unknown>[]>`
      INSERT INTO notifications (
        id, user_id, title, message, category, is_read, event_id, action_url, created_at
      )
      VALUES (
        gen_random_uuid(),
        ${userId},
        ${title},
        ${message},
        ${category},
        false,
        ${eventId ?? null},
        ${actionUrl ?? null},
        NOW()
      )
      RETURNING
        id, user_id AS "userId", title, message, category,
        is_read AS "isRead", read_at AS "readAt",
        action_url AS "actionUrl", event_id AS "eventId",
        created_at AS "createdAt"
    `;

    if (sendEmail) {
      try {
        const userRows = await this.db.sql<Array<{ email: string; name: string }>>`
          SELECT email, name FROM users WHERE id = ${userId} LIMIT 1
        `;
        if (userRows[0]?.email) {
          await this.emailService.sendNotificationEmail(
            userRows[0].email,
            userRows[0].name,
            title,
            message
          );
        }
      } catch (error) {
        this.logger.error(`Failed to send notification email to user ${userId}:`, error);
      }
    }

    return notification;
  }

  async getUserNotifications(userId: string, query: NotificationQueryDto) {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;
    const category = query.category ?? null;
    const unreadOnly = Boolean(query.unreadOnly);

    const [items, countRows] = await Promise.all([
      this.db.sql`
        SELECT
          id, user_id AS "userId", title, message, category,
          is_read AS "isRead", read_at AS "readAt",
          action_url AS "actionUrl", event_id AS "eventId",
          created_at AS "createdAt"
        FROM notifications
        WHERE user_id = ${userId}
          AND (${category}::text IS NULL OR category::text = ${category})
          AND (${unreadOnly} = false OR is_read = false)
        ORDER BY created_at DESC
        OFFSET ${skip}
        LIMIT ${limit}
      `,
      this.db.sql<Array<{ count: number }>>`
        SELECT COUNT(*)::int AS count
        FROM notifications
        WHERE user_id = ${userId}
          AND (${category}::text IS NULL OR category::text = ${category})
          AND (${unreadOnly} = false OR is_read = false)
      `
    ]);

    const total = countRows[0]?.count ?? 0;

    return {
      items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      }
    };
  }

  async getUnreadCount(userId: string): Promise<{ count: number }> {
    const rows = await this.db.sql<Array<{ count: number }>>`
      SELECT COUNT(*)::int AS count FROM notifications WHERE user_id = ${userId} AND is_read = false
    `;
    return { count: rows[0]?.count ?? 0 };
  }

  async markAsRead(userId: string, notificationId: string) {
    const rows = await this.db.sql<
      Array<{ id: string; userId: string; isRead: boolean; [key: string]: unknown }>
    >`
      SELECT
        id, user_id AS "userId", title, message, category,
        is_read AS "isRead", read_at AS "readAt",
        action_url AS "actionUrl", event_id AS "eventId",
        created_at AS "createdAt"
      FROM notifications
      WHERE id = ${notificationId}
      LIMIT 1
    `;
    const notification = rows[0];

    if (!notification) {
      throw new NotFoundException('Notification not found');
    }
    if (notification.userId !== userId) {
      throw new ForbiddenException('Access denied');
    }
    if (notification.isRead) {
      return notification;
    }

    const [updated] = await this.db.sql`
      UPDATE notifications
      SET is_read = true, read_at = NOW()
      WHERE id = ${notificationId}
      RETURNING
        id, user_id AS "userId", title, message, category,
        is_read AS "isRead", read_at AS "readAt",
        action_url AS "actionUrl", event_id AS "eventId",
        created_at AS "createdAt"
    `;
    return updated;
  }

  async markAllAsRead(userId: string) {
    const result = await this.db.sql`
      UPDATE notifications
      SET is_read = true, read_at = NOW()
      WHERE user_id = ${userId} AND is_read = false
    `;
    return { updatedCount: result.count };
  }

  async getUserPreferences(userId: string) {
    const preferences = await this.db.sql<Array<{ category: string; enabled: boolean }>>`
      SELECT category, enabled FROM notification_preferences WHERE user_id = ${userId}
    `;

    const allCategories = Object.values(NotificationCategory);
    return allCategories.map((cat) => {
      const existing = preferences.find((p) => p.category === cat);
      return {
        category: cat,
        enabled: existing ? existing.enabled : true
      };
    });
  }

  async updatePreference(
    userId: string,
    dto: UpdateNotificationPreferenceDto,
    reqMeta?: { ip?: string; userAgent?: string }
  ) {
    if (!Object.values(NotificationCategory).includes(dto.category)) {
      throw new BadRequestException(`Invalid notification category: ${dto.category}`);
    }

    const [updated] = await this.db.sql<Array<{ id: string; [key: string]: unknown }>>`
      INSERT INTO notification_preferences (id, user_id, category, enabled, created_at, updated_at)
      VALUES (gen_random_uuid(), ${userId}, ${dto.category}, ${dto.enabled}, NOW(), NOW())
      ON CONFLICT (user_id, category) DO UPDATE SET
        enabled = EXCLUDED.enabled,
        updated_at = NOW()
      RETURNING
        id, user_id AS "userId", category, enabled,
        created_at AS "createdAt", updated_at AS "updatedAt"
    `;

    await this.db.sql`
      INSERT INTO audit_logs (id, action, entity_type, entity_id, user_id, metadata, ip_address, user_agent, occurred_at)
      VALUES (
        gen_random_uuid(),
        'NOTIFICATION_PREFERENCE_UPDATED',
        'NotificationPreference',
        ${updated.id},
        ${userId},
        ${this.db.json({ category: dto.category, enabled: dto.enabled })},
        ${reqMeta?.ip ?? null},
        ${reqMeta?.userAgent ?? null},
        NOW()
      )
    `;

    return updated;
  }
}
