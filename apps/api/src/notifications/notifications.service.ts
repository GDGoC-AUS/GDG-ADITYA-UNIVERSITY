import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../auth/email.service';
import { NotificationCategory } from '@prisma/client';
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
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService
  ) {}

  /**
   * Reusable notification dispatcher
   * Checks NotificationPreference before creating in-app notification and sending email.
   */
  async send(options: SendNotificationOptions) {
    const { userId, title, message, category, eventId, actionUrl, sendEmail } = options;

    // Check preference
    const pref = await this.prisma.notificationPreference.findUnique({
      where: {
        userId_category: {
          userId,
          category
        }
      }
    });

    if (pref && !pref.enabled) {
      this.logger.log(
        `Notification skipped for user ${userId} due to preference setting for category ${category}`
      );
      return null;
    }

    // Create in-app notification
    const notification = await this.prisma.notification.create({
      data: {
        userId,
        title,
        message,
        category,
        eventId,
        actionUrl
      }
    });

    // Send email if requested and email exists
    if (sendEmail) {
      try {
        const user = await this.prisma.user.findUnique({
          where: { id: userId },
          select: { email: true, name: true }
        });
        if (user?.email) {
          await this.emailService.sendNotificationEmail(user.email, user.name, title, message);
        }
      } catch (error) {
        this.logger.error(`Failed to send notification email to user ${userId}:`, error);
      }
    }

    return notification;
  }

  /**
   * Get user's paginated notifications
   */
  async getUserNotifications(userId: string, query: NotificationQueryDto) {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const where: any = { userId };
    if (query.category) {
      where.category = query.category;
    }
    if (query.unreadOnly) {
      where.isRead = false;
    }

    const [items, total] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit
      }),
      this.prisma.notification.count({ where })
    ]);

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

  /**
   * Get unread notification count
   */
  async getUnreadCount(userId: string): Promise<{ count: number }> {
    const count = await this.prisma.notification.count({
      where: { userId, isRead: false }
    });
    return { count };
  }

  /**
   * Mark a single notification as read
   */
  async markAsRead(userId: string, notificationId: string) {
    const notification = await this.prisma.notification.findUnique({
      where: { id: notificationId }
    });

    if (!notification) {
      throw new NotFoundException('Notification not found');
    }

    if (notification.userId !== userId) {
      throw new ForbiddenException('Access denied');
    }

    if (notification.isRead) {
      return notification;
    }

    return this.prisma.notification.update({
      where: { id: notificationId },
      data: {
        isRead: true,
        readAt: new Date()
      }
    });
  }

  /**
   * Mark all unread notifications as read for current user
   */
  async markAllAsRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: {
        isRead: true,
        readAt: new Date()
      }
    });

    return { updatedCount: result.count };
  }

  /**
   * Get user notification preferences
   */
  async getUserPreferences(userId: string) {
    const preferences = await this.prisma.notificationPreference.findMany({
      where: { userId }
    });

    // Ensure all categories have a representation (default true if missing)
    const allCategories = Object.values(NotificationCategory);
    return allCategories.map((cat) => {
      const existing = preferences.find((p) => p.category === cat);
      return {
        category: cat,
        enabled: existing ? existing.enabled : true
      };
    });
  }

  /**
   * Upsert notification preference
   */
  async updatePreference(
    userId: string,
    dto: UpdateNotificationPreferenceDto,
    reqMeta?: { ip?: string; userAgent?: string }
  ) {
    if (!Object.values(NotificationCategory).includes(dto.category)) {
      throw new BadRequestException(`Invalid notification category: ${dto.category}`);
    }

    const updated = await this.prisma.notificationPreference.upsert({
      where: {
        userId_category: {
          userId,
          category: dto.category
        }
      },
      create: {
        userId,
        category: dto.category,
        enabled: dto.enabled
      },
      update: {
        enabled: dto.enabled
      }
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'NOTIFICATION_PREFERENCE_UPDATED',
        entityType: 'NotificationPreference',
        entityId: updated.id,
        userId,
        metadata: {
          category: dto.category,
          enabled: dto.enabled
        },
        ipAddress: reqMeta?.ip,
        userAgent: reqMeta?.userAgent
      }
    });

    return updated;
  }
}
