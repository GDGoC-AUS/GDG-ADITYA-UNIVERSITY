import { Test, TestingModule } from '@nestjs/testing';
import { AnnouncementsService } from './announcements.service';
import { PostgresService } from '../database/postgres.service';
import { NotificationsService } from '../notifications/notifications.service';
import { UserRole, AnnouncementStatus } from '@gdg/types';
import { ForbiddenException } from '@nestjs/common';

describe('AnnouncementsService', () => {
  let service: AnnouncementsService;
  let mockSql: jest.Mock & { json: jest.Mock };

  const mockNotificationsService = {
    send: jest.fn()
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockSql = Object.assign(jest.fn().mockResolvedValue([]), {
      json: jest.fn((v: unknown) => v)
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AnnouncementsService,
        {
          provide: PostgresService,
          useValue: { sql: mockSql, json: mockSql.json }
        },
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
      mockSql
        .mockResolvedValueOnce([{ organizerId: 'org-1' }]) // checkEventAuthorization
        .mockResolvedValueOnce([
          {
            id: 'ann-1',
            title: 'Title',
            content: 'Content',
            eventId: 'event-1',
            authorId: 'org-1',
            status: AnnouncementStatus.DRAFT
          }
        ])
        .mockResolvedValueOnce([]); // audit log

      const result = await service.createAnnouncement('event-1', 'org-1', UserRole.ORGANIZER, {
        title: 'Title',
        content: 'Content'
      });

      expect(result.id).toBe('ann-1');
      expect(mockSql).toHaveBeenCalledTimes(3);
    });

    it('should throw ForbiddenException if user is not organizer or admin', async () => {
      mockSql.mockResolvedValueOnce([{ organizerId: 'org-1' }]);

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
      mockSql
        .mockResolvedValueOnce([{ organizerId: 'org-1' }]) // checkEventAuthorization
        .mockResolvedValueOnce([
          { id: 'ann-1', eventId: 'event-1', status: AnnouncementStatus.DRAFT, publishedAt: null }
        ])
        .mockResolvedValueOnce([
          {
            id: 'ann-1',
            title: 'Title',
            content: 'Content',
            status: AnnouncementStatus.PUBLISHED,
            publishedAt: new Date()
          }
        ])
        .mockResolvedValueOnce([]) // audit log
        .mockResolvedValueOnce([{ userId: 'attendee-1' }, { userId: 'attendee-2' }]); // eligible registrations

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
      mockSql.mockResolvedValueOnce([
        {
          id: 'ann-1',
          author__id: 'u1',
          author__name: 'Lead',
          event__id: 'e1',
          event__title: 'Evt',
          event__slug: 'evt'
        }
      ]);

      const result = await service.getPublicAnnouncements();

      expect(result).toHaveLength(1);
    });
  });
});
