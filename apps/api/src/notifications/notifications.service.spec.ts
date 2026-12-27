import { Test, TestingModule } from '@nestjs/testing';
import { NotificationsService } from './notifications.service';
import { PostgresService } from '../database/postgres.service';
import { EmailService } from '../auth/email.service';
import { NotificationCategory } from '@gdg/types';
import { NotFoundException, ForbiddenException } from '@nestjs/common';

describe('NotificationsService', () => {
  let service: NotificationsService;
  let mockSql: jest.Mock;

  const mockEmailService = {
    sendNotificationEmail: jest.fn()
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockSql = jest.fn().mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        {
          provide: PostgresService,
          useValue: { sql: mockSql, json: jest.fn((v: unknown) => v) }
        },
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
      mockSql
        .mockResolvedValueOnce([]) // no preference row (defaults to enabled)
        .mockResolvedValueOnce([
          {
            id: 'notif-1',
            userId: 'user-1',
            title: 'Test',
            message: 'Hello',
            category: NotificationCategory.EVENTS
          }
        ])
        .mockResolvedValueOnce([{ email: 'user@example.com', name: 'John Doe' }]);

      const result = await service.send({
        userId: 'user-1',
        title: 'Test',
        message: 'Hello',
        category: NotificationCategory.EVENTS,
        sendEmail: true
      });

      expect(result).toBeDefined();
      expect(mockSql).toHaveBeenCalledTimes(3);
      expect(mockEmailService.sendNotificationEmail).toHaveBeenCalledWith(
        'user@example.com',
        'John Doe',
        'Test',
        'Hello'
      );
    });

    it('should skip notification if user preference is disabled', async () => {
      mockSql.mockResolvedValueOnce([{ enabled: false }]);

      const result = await service.send({
        userId: 'user-1',
        title: 'Test',
        message: 'Hello',
        category: NotificationCategory.EVENTS
      });

      expect(result).toBeNull();
      expect(mockSql).toHaveBeenCalledTimes(1);
    });
  });

  describe('getUserNotifications', () => {
    it('should return paginated notifications', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: 'n1', title: 'N1' }])
        .mockResolvedValueOnce([{ count: 1 }]);

      const result = await service.getUserNotifications('user-1', { page: 1, limit: 10 });

      expect(result.items).toHaveLength(1);
      expect(result.meta.total).toBe(1);
      expect(result.meta.totalPages).toBe(1);
    });
  });

  describe('getUnreadCount', () => {
    it('should return unread count', async () => {
      mockSql.mockResolvedValueOnce([{ count: 5 }]);

      const result = await service.getUnreadCount('user-1');

      expect(result).toEqual({ count: 5 });
    });
  });

  describe('markAsRead', () => {
    it('should mark single notification as read', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: 'n1', userId: 'user-1', isRead: false }])
        .mockResolvedValueOnce([{ id: 'n1', userId: 'user-1', isRead: true }]);

      const result = await service.markAsRead('user-1', 'n1');

      expect(result.isRead).toBe(true);
    });

    it('should throw NotFoundException if notification does not exist', async () => {
      mockSql.mockResolvedValueOnce([]);

      await expect(service.markAsRead('user-1', 'n999')).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if user does not own notification', async () => {
      mockSql.mockResolvedValueOnce([{ id: 'n1', userId: 'other-user', isRead: false }]);

      await expect(service.markAsRead('user-1', 'n1')).rejects.toThrow(ForbiddenException);
    });
  });

  describe('getUserPreferences', () => {
    it('should return default preferences for all categories', async () => {
      mockSql.mockResolvedValueOnce([]);

      const prefs = await service.getUserPreferences('user-1');

      expect(prefs.length).toBeGreaterThan(0);
      expect(prefs.every((p) => p.enabled === true)).toBe(true);
    });
  });

  describe('updatePreference', () => {
    it('should upsert preference and create audit log', async () => {
      mockSql
        .mockResolvedValueOnce([
          { id: 'pref-1', userId: 'user-1', category: NotificationCategory.EVENTS, enabled: false }
        ])
        .mockResolvedValueOnce([]);

      const result = await service.updatePreference('user-1', {
        category: NotificationCategory.EVENTS,
        enabled: false
      });

      expect(result.enabled).toBe(false);
      expect(mockSql).toHaveBeenCalledTimes(2);
    });
  });
});
