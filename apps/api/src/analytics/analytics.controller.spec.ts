import { Test, TestingModule } from '@nestjs/testing';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';
import { UserRole } from '@gdg/types';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { ExecutionContext, BadRequestException } from '@nestjs/common';
import { Response } from 'express';

describe('AnalyticsController', () => {
  let controller: AnalyticsController;

  const mockAnalyticsService = {
    getAdminOverview: jest.fn(),
    getAdminRevenue: jest.fn(),
    getAdminEvents: jest.fn(),
    getEventAnalytics: jest.fn(),
    exportAdminAnalytics: jest.fn(),
    exportEventAnalytics: jest.fn()
  };

  const createMockResponse = () => {
    const res: Partial<Response> = {
      setHeader: jest.fn().mockReturnThis(),
      send: jest.fn().mockImplementation((val) => val)
    };
    return res as Response;
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AnalyticsController],
      providers: [
        {
          provide: AnalyticsService,
          useValue: mockAnalyticsService
        }
      ]
    })
      .overrideGuard(AuthGuard)
      .useValue({
        canActivate: () => true
      })
      .overrideGuard(RolesGuard)
      .useValue({
        canActivate: (_context: ExecutionContext) => true
      })
      .compile();

    controller = module.get<AnalyticsController>(AnalyticsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getAdminOverview', () => {
    it('should return admin overview metrics', async () => {
      mockAnalyticsService.getAdminOverview.mockResolvedValue({
        events: { totalEvents: 10 }
      });

      const result = await controller.getAdminOverview({});

      expect(result).toEqual({ events: { totalEvents: 10 } });
      expect(mockAnalyticsService.getAdminOverview).toHaveBeenCalledWith({});
    });
  });

  describe('getAdminRevenue', () => {
    it('should return admin financial metrics', async () => {
      mockAnalyticsService.getAdminRevenue.mockResolvedValue({
        successfulRevenue: 15000
      });

      const result = await controller.getAdminRevenue({});

      expect(result).toEqual({ successfulRevenue: 15000 });
      expect(mockAnalyticsService.getAdminRevenue).toHaveBeenCalledWith({});
    });
  });

  describe('getAdminEvents', () => {
    it('should return admin event list comparison', async () => {
      mockAnalyticsService.getAdminEvents.mockResolvedValue({
        events: []
      });

      const result = await controller.getAdminEvents({});

      expect(result).toEqual({ events: [] });
      expect(mockAnalyticsService.getAdminEvents).toHaveBeenCalledWith({});
    });
  });

  describe('exportAdminAnalytics', () => {
    it('should export admin analytics in JSON format', async () => {
      const res = createMockResponse();
      mockAnalyticsService.exportAdminAnalytics.mockResolvedValue({ overview: {}, revenue: {} });

      await controller.exportAdminAnalytics({ format: 'json' }, res);

      expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'application/json');
      expect(res.send).toHaveBeenCalledWith({ overview: {}, revenue: {} });
    });

    it('should export admin analytics in CSV format', async () => {
      const res = createMockResponse();
      mockAnalyticsService.exportAdminAnalytics.mockResolvedValue('SECTION,METRIC,VALUE');

      await controller.exportAdminAnalytics({ format: 'csv' }, res);

      expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'text/csv; charset=utf-8');
      expect(res.setHeader).toHaveBeenCalledWith(
        'Content-Disposition',
        'attachment; filename="analytics-report.csv"'
      );
      expect(res.send).toHaveBeenCalledWith('SECTION,METRIC,VALUE');
    });

    it('should export admin analytics in PDF format', async () => {
      const res = createMockResponse();
      const pdfBuffer = Buffer.from('mock pdf');
      mockAnalyticsService.exportAdminAnalytics.mockResolvedValue(pdfBuffer);

      await controller.exportAdminAnalytics({ format: 'pdf' }, res);

      expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'application/pdf');
      expect(res.setHeader).toHaveBeenCalledWith(
        'Content-Disposition',
        'attachment; filename="analytics-report.pdf"'
      );
      expect(res.send).toHaveBeenCalledWith(pdfBuffer);
    });

    it('should throw BadRequestException for invalid export format', async () => {
      const res = createMockResponse();
      await expect(controller.exportAdminAnalytics({ format: 'xml' }, res)).rejects.toThrow(
        BadRequestException
      );
    });
  });

  describe('getEventAnalytics', () => {
    it('should return event analytics for authorized organizer', async () => {
      mockAnalyticsService.getEventAnalytics.mockResolvedValue({
        event: { eventId: 'evt-1' }
      });

      const result = await controller.getEventAnalytics('evt-1', 'org-1', UserRole.ORGANIZER, {});

      expect(result).toEqual({ event: { eventId: 'evt-1' } });
      expect(mockAnalyticsService.getEventAnalytics).toHaveBeenCalledWith(
        'evt-1',
        'org-1',
        UserRole.ORGANIZER,
        {}
      );
    });
  });

  describe('exportEventAnalytics', () => {
    it('should export event analytics in JSON format', async () => {
      const res = createMockResponse();
      mockAnalyticsService.exportEventAnalytics.mockResolvedValue({ event: { eventId: 'evt-1' } });

      await controller.exportEventAnalytics(
        'evt-1',
        'org-1',
        UserRole.ORGANIZER,
        { format: 'json' },
        res
      );

      expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'application/json');
      expect(res.send).toHaveBeenCalledWith({ event: { eventId: 'evt-1' } });
    });

    it('should export event analytics in CSV format', async () => {
      const res = createMockResponse();
      mockAnalyticsService.exportEventAnalytics.mockResolvedValue('SECTION,METRIC,VALUE');

      await controller.exportEventAnalytics(
        'evt-1',
        'org-1',
        UserRole.ORGANIZER,
        { format: 'csv' },
        res
      );

      expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'text/csv; charset=utf-8');
      expect(res.setHeader).toHaveBeenCalledWith(
        'Content-Disposition',
        'attachment; filename="event-evt-1-analytics.csv"'
      );
      expect(res.send).toHaveBeenCalledWith('SECTION,METRIC,VALUE');
    });

    it('should export event analytics in PDF format', async () => {
      const res = createMockResponse();
      const pdfBuffer = Buffer.from('mock pdf');
      mockAnalyticsService.exportEventAnalytics.mockResolvedValue(pdfBuffer);

      await controller.exportEventAnalytics(
        'evt-1',
        'org-1',
        UserRole.ORGANIZER,
        { format: 'pdf' },
        res
      );

      expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'application/pdf');
      expect(res.setHeader).toHaveBeenCalledWith(
        'Content-Disposition',
        'attachment; filename="event-evt-1-analytics.pdf"'
      );
      expect(res.send).toHaveBeenCalledWith(pdfBuffer);
    });

    it('should throw BadRequestException for invalid export format', async () => {
      const res = createMockResponse();
      await expect(
        controller.exportEventAnalytics(
          'evt-1',
          'org-1',
          UserRole.ORGANIZER,
          { format: 'xml' },
          res
        )
      ).rejects.toThrow(BadRequestException);
    });
  });
});
