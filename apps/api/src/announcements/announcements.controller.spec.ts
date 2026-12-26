import { Test, TestingModule } from '@nestjs/testing';
import { AnnouncementsController } from './announcements.controller';
import { AnnouncementsService } from './announcements.service';
import { AnnouncementStatus } from '@prisma/client';
import { UserRole } from '@gdg/types';
import { AuthGuard } from '../auth/auth.guard';

describe('AnnouncementsController', () => {
  let controller: AnnouncementsController;

  const mockAnnouncementsService = {
    createAnnouncement: jest.fn(),
    getEventAnnouncements: jest.fn(),
    updateAnnouncement: jest.fn(),
    deleteAnnouncement: jest.fn(),
    publishAnnouncement: jest.fn(),
    getPublicAnnouncements: jest.fn()
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AnnouncementsController],
      providers: [
        {
          provide: AnnouncementsService,
          useValue: mockAnnouncementsService
        }
      ]
    })
      .overrideGuard(AuthGuard)
      .useValue({
        canActivate: () => true
      })
      .compile();

    controller = module.get<AnnouncementsController>(AnnouncementsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('should create announcement', async () => {
      mockAnnouncementsService.createAnnouncement.mockResolvedValue({
        id: 'ann-1',
        title: 'Title'
      });

      const req = { ip: '127.0.0.1', headers: { 'user-agent': 'Jest' } };
      const dto = { title: 'Title', content: 'Content' };

      const result = await controller.create('event-1', 'user-1', UserRole.ORGANIZER, dto, req);
      expect(result).toEqual({ id: 'ann-1', title: 'Title' });
      expect(mockAnnouncementsService.createAnnouncement).toHaveBeenCalledWith(
        'event-1',
        'user-1',
        UserRole.ORGANIZER,
        dto,
        { ip: '127.0.0.1', userAgent: 'Jest' }
      );
    });
  });

  describe('findAll', () => {
    it('should return announcements for event', async () => {
      mockAnnouncementsService.getEventAnnouncements.mockResolvedValue([]);

      const result = await controller.findAll('event-1', 'user-1', UserRole.PARTICIPANT);
      expect(result).toEqual([]);
      expect(mockAnnouncementsService.getEventAnnouncements).toHaveBeenCalledWith(
        'event-1',
        'user-1',
        UserRole.PARTICIPANT
      );
    });
  });

  describe('publish', () => {
    it('should publish announcement', async () => {
      mockAnnouncementsService.publishAnnouncement.mockResolvedValue({
        id: 'ann-1',
        status: AnnouncementStatus.PUBLISHED
      });

      const req = { ip: '127.0.0.1', headers: { 'user-agent': 'Jest' } };

      const result = await controller.publish(
        'event-1',
        'ann-1',
        'user-1',
        UserRole.ORGANIZER,
        req
      );
      expect(result.status).toBe(AnnouncementStatus.PUBLISHED);
    });
  });

  describe('public', () => {
    it('should return public announcements', async () => {
      mockAnnouncementsService.getPublicAnnouncements.mockResolvedValue([]);

      const result = await controller.public();
      expect(result).toEqual([]);
    });
  });
});
