import { Test, TestingModule } from '@nestjs/testing';
import { AnnouncementsService } from './announcements.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { UserRole, AnnouncementStatus } from '@prisma/client';
import { ForbiddenException } from '@nestjs/common';

describe('AnnouncementsService', () => {
  let service: AnnouncementsService;

  const mockPrisma = {
    event: {
      findUnique: jest.fn()
    },
    announcement: {
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      delete: jest.fn()
    },
    registration: {
      findMany: jest.fn()
    },
    auditLog: {
      create: jest.fn()
    }
  };

  const mockNotificationsService = {
    send: jest.fn()
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AnnouncementsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: mockNotificationsService }
      ]
    }).compile();

    service = module.get<AnnouncementsService>(AnnouncementsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createAnnouncement', () => {
    it('should create announcement if user is organizer', async () => {
      mockPrisma.event.findUnique.mockResolvedValue({ id: 'event-1', organizerId: 'org-1' });
      mockPrisma.announcement.create.mockResolvedValue({
        id: 'ann-1',
        title: 'Title',
        content: 'Content',
        eventId: 'event-1',
        authorId: 'org-1',
        status: AnnouncementStatus.DRAFT
      });

      const result = await service.createAnnouncement('event-1', 'org-1', UserRole.ORGANIZER, {
        title: 'Title',
        content: 'Content'
      });

      expect(result.id).toBe('ann-1');
      expect(mockPrisma.auditLog.create).toHaveBeenCalled();
    });

    it('should throw ForbiddenException if user is not organizer or admin', async () => {
      mockPrisma.event.findUnique.mockResolvedValue({ id: 'event-1', organizerId: 'org-1' });

      await expect(
        service.createAnnouncement('event-1', 'user-1', UserRole.PARTICIPANT, {
          title: 'Title',
          content: 'Content'
        })
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('publishAnnouncement', () => {
    it('should publish announcement and fan out notifications', async () => {
      mockPrisma.event.findUnique.mockResolvedValue({ id: 'event-1', organizerId: 'org-1' });
      mockPrisma.announcement.findFirst.mockResolvedValue({
        id: 'ann-1',
        eventId: 'event-1',
        status: AnnouncementStatus.DRAFT
      });
      mockPrisma.announcement.update.mockResolvedValue({
        id: 'ann-1',
        title: 'Title',
        content: 'Content',
        status: AnnouncementStatus.PUBLISHED,
        publishedAt: new Date()
      });
      mockPrisma.registration.findMany.mockResolvedValue([
        { userId: 'attendee-1' },
        { userId: 'attendee-2' }
      ]);

      const result = await service.publishAnnouncement(
        'event-1',
        'ann-1',
        'org-1',
        UserRole.ORGANIZER
      );

      expect(result.status).toBe(AnnouncementStatus.PUBLISHED);
      expect(mockNotificationsService.send).toHaveBeenCalledTimes(2);
    });
  });

  describe('getPublicAnnouncements', () => {
    it('should return published announcements', async () => {
      mockPrisma.announcement.findMany.mockResolvedValue([{ id: 'ann-1' }]);

      const result = await service.getPublicAnnouncements();

      expect(result).toHaveLength(1);
    });
  });
});
