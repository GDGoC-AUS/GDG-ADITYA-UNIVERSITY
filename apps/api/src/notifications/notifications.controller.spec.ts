import { Test, TestingModule } from '@nestjs/testing';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { NotificationCategory } from '@prisma/client';
import { AuthGuard } from '../auth/auth.guard';

describe('NotificationsController', () => {
  let controller: NotificationsController;

  const mockNotificationsService = {
    getUserNotifications: jest.fn(),
    getUnreadCount: jest.fn(),
    markAllAsRead: jest.fn(),
    markAsRead: jest.fn(),
    getUserPreferences: jest.fn(),
    updatePreference: jest.fn()
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [NotificationsController],
      providers: [
        {
          provide: NotificationsService,
          useValue: mockNotificationsService
        }
      ]
    })
      .overrideGuard(AuthGuard)
      .useValue({
        canActivate: () => true
      })
      .compile();

    controller = module.get<NotificationsController>(NotificationsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getUserNotifications', () => {
    it('should return list of notifications', async () => {
      mockNotificationsService.getUserNotifications.mockResolvedValue({
        items: [],
        meta: { total: 0, page: 1, limit: 20, totalPages: 0 }
      });

      const result = await controller.getUserNotifications('user-1', { page: 1, limit: 20 });
      expect(result.items).toEqual([]);
      expect(mockNotificationsService.getUserNotifications).toHaveBeenCalledWith('user-1', {
        page: 1,
        limit: 20
      });
    });
  });

  describe('getUnreadCount', () => {
    it('should return unread count', async () => {
      mockNotificationsService.getUnreadCount.mockResolvedValue({ count: 3 });

      const result = await controller.getUnreadCount('user-1');
      expect(result).toEqual({ count: 3 });
      expect(mockNotificationsService.getUnreadCount).toHaveBeenCalledWith('user-1');
    });
  });

  describe('markAllAsRead', () => {
    it('should mark all as read', async () => {
      mockNotificationsService.markAllAsRead.mockResolvedValue({ updatedCount: 2 });

      const result = await controller.markAllAsRead('user-1');
      expect(result).toEqual({ updatedCount: 2 });
      expect(mockNotificationsService.markAllAsRead).toHaveBeenCalledWith('user-1');
    });
  });

  describe('markAsRead', () => {
    it('should mark single notification as read', async () => {
      mockNotificationsService.markAsRead.mockResolvedValue({ id: 'n1', isRead: true });

      const result = await controller.markAsRead('user-1', 'n1');
      expect(result).toEqual({ id: 'n1', isRead: true });
      expect(mockNotificationsService.markAsRead).toHaveBeenCalledWith('user-1', 'n1');
    });
  });

  describe('getUserPreferences', () => {
    it('should return preferences', async () => {
      mockNotificationsService.getUserPreferences.mockResolvedValue([
        { category: NotificationCategory.EVENTS, enabled: true }
      ]);

      const result = await controller.getUserPreferences('user-1');
      expect(result).toHaveLength(1);
    });
  });

  describe('updatePreference', () => {
    it('should update user preference', async () => {
      mockNotificationsService.updatePreference.mockResolvedValue({
        category: NotificationCategory.EVENTS,
        enabled: false
      });

      const req = { ip: '127.0.0.1', headers: { 'user-agent': 'Jest' } };
      const dto = { category: NotificationCategory.EVENTS, enabled: false };

      const result = await controller.updatePreference('user-1', dto, req);
      expect(result).toEqual({ category: NotificationCategory.EVENTS, enabled: false });
      expect(mockNotificationsService.updatePreference).toHaveBeenCalledWith('user-1', dto, {
        ip: '127.0.0.1',
        userAgent: 'Jest'
      });
    });
  });
});
