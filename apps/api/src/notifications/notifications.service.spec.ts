import { Test, TestingModule } from '@nestjs/testing';
import { NotificationsService } from './notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../auth/email.service';
import { NotificationCategory } from '@prisma/client';
import { NotFoundException, ForbiddenException } from '@nestjs/common';

describe('NotificationsService', () => {
  let service: NotificationsService;

  const mockPrisma = {
    notification: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn()
    },
    notificationPreference: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      upsert: jest.fn()
    },
    user: {
      findUnique: jest.fn()
    },
    auditLog: {
      create: jest.fn()
    }
  };

  const mockEmailService = {
    sendNotificationEmail: jest.fn()
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: EmailService, useValue: mockEmailService }
      ]
    }).compile();

    service = module.get<NotificationsService>(NotificationsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('send', () => {
    it('should create notification and send email if preference is enabled', async () => {
      mockPrisma.notificationPreference.findUnique.mockResolvedValue(null);
      mockPrisma.notification.create.mockResolvedValue({
        id: 'notif-1',
        userId: 'user-1',
        title: 'Test',
        message: 'Hello',
        category: NotificationCategory.EVENTS
      });
      mockPrisma.user.findUnique.mockResolvedValue({
        email: 'user@example.com',
        name: 'John Doe'
      });

      const result = await service.send({
        userId: 'user-1',
        title: 'Test',
        message: 'Hello',
        category: NotificationCategory.EVENTS,
        sendEmail: true
      });

      expect(result).toBeDefined();
      expect(mockPrisma.notification.create).toHaveBeenCalledWith({
        data: {
          userId: 'user-1',
          title: 'Test',
          message: 'Hello',
          category: NotificationCategory.EVENTS,
          eventId: undefined,
          actionUrl: undefined
        }
      });
      expect(mockEmailService.sendNotificationEmail).toHaveBeenCalledWith(
        'user@example.com',
        'John Doe',
        'Test',
        'Hello'
      );
    });

    it('should skip notification if user preference is disabled', async () => {
      mockPrisma.notificationPreference.findUnique.mockResolvedValue({
        userId: 'user-1',
        category: NotificationCategory.EVENTS,
        enabled: false
      });

      const result = await service.send({
        userId: 'user-1',
        title: 'Test',
        message: 'Hello',
        category: NotificationCategory.EVENTS
      });

      expect(result).toBeNull();
      expect(mockPrisma.notification.create).not.toHaveBeenCalled();
    });
  });

  describe('getUserNotifications', () => {
    it('should return paginated notifications', async () => {
      mockPrisma.notification.findMany.mockResolvedValue([{ id: 'n1', title: 'N1' }]);
      mockPrisma.notification.count.mockResolvedValue(1);

      const result = await service.getUserNotifications('user-1', { page: 1, limit: 10 });

      expect(result.items).toHaveLength(1);
      expect(result.meta.total).toBe(1);
      expect(result.meta.totalPages).toBe(1);
    });
  });

  describe('getUnreadCount', () => {
    it('should return unread count', async () => {
      mockPrisma.notification.count.mockResolvedValue(5);

      const result = await service.getUnreadCount('user-1');

      expect(result).toEqual({ count: 5 });
    });
  });

  describe('markAsRead', () => {
    it('should mark single notification as read', async () => {
      mockPrisma.notification.findUnique.mockResolvedValue({
        id: 'n1',
        userId: 'user-1',
        isRead: false
      });
      mockPrisma.notification.update.mockResolvedValue({
        id: 'n1',
        userId: 'user-1',
        isRead: true
      });

      const result = await service.markAsRead('user-1', 'n1');

      expect(result.isRead).toBe(true);
    });

    it('should throw NotFoundException if notification does not exist', async () => {
      mockPrisma.notification.findUnique.mockResolvedValue(null);

      await expect(service.markAsRead('user-1', 'n999')).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if user does not own notification', async () => {
      mockPrisma.notification.findUnique.mockResolvedValue({
        id: 'n1',
        userId: 'other-user',
        isRead: false
      });

      await expect(service.markAsRead('user-1', 'n1')).rejects.toThrow(ForbiddenException);
    });
  });

  describe('getUserPreferences', () => {
    it('should return default preferences for all categories', async () => {
      mockPrisma.notificationPreference.findMany.mockResolvedValue([]);

      const prefs = await service.getUserPreferences('user-1');

      expect(prefs.length).toBeGreaterThan(0);
      expect(prefs.every((p) => p.enabled === true)).toBe(true);
    });
  });

  describe('updatePreference', () => {
    it('should upsert preference and create audit log', async () => {
      mockPrisma.notificationPreference.upsert.mockResolvedValue({
        id: 'pref-1',
        userId: 'user-1',
        category: NotificationCategory.EVENTS,
        enabled: false
      });

      const result = await service.updatePreference('user-1', {
        category: NotificationCategory.EVENTS,
        enabled: false
      });

      expect(result.enabled).toBe(false);
      expect(mockPrisma.auditLog.create).toHaveBeenCalled();
    });
  });
});
