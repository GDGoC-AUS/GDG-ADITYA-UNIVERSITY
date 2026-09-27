import { Test, TestingModule } from '@nestjs/testing';
import { AnalyticsService } from './analytics.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  UserRole,
  PaymentStatus,
  RegistrationStatus,
  TicketStatus,
  CertificateStatus,
  EventStatus
} from '@prisma/client';
import { NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';

describe('AnalyticsService', () => {
  let service: AnalyticsService;

  const mockPrisma = {
    event: {
      count: jest.fn(),
      groupBy: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn()
    },
    user: {
      count: jest.fn(),
      groupBy: jest.fn()
    },
    registration: {
      count: jest.fn(),
      groupBy: jest.fn(),
      findMany: jest.fn()
    },
    ticket: {
      count: jest.fn(),
      groupBy: jest.fn(),
      findMany: jest.fn()
    },
    checkIn: {
      count: jest.fn(),
      groupBy: jest.fn()
    },
    certificate: {
      count: jest.fn(),
      groupBy: jest.fn()
    },
    payment: {
      aggregate: jest.fn(),
      count: jest.fn(),
      groupBy: jest.fn(),
      findMany: jest.fn()
    },
    team: {
      findMany: jest.fn(),
      groupBy: jest.fn()
    },
    judge: {
      count: jest.fn()
    },
    judgingScore: {
      count: jest.fn()
    },
    eventResult: {
      count: jest.fn()
    }
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [AnalyticsService, { provide: PrismaService, useValue: mockPrisma }]
    }).compile();

    service = module.get<AnalyticsService>(AnalyticsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getAdminOverview', () => {
    it('should calculate platform overview metrics safely even when empty', async () => {
      mockPrisma.event.count.mockResolvedValue(0);
      mockPrisma.event.groupBy.mockResolvedValue([]);
      mockPrisma.user.count.mockResolvedValue(0);
      mockPrisma.user.groupBy.mockResolvedValue([]);
      mockPrisma.registration.count.mockResolvedValue(0);
      mockPrisma.registration.groupBy.mockResolvedValue([]);
      mockPrisma.registration.findMany.mockResolvedValue([]);
      mockPrisma.ticket.count.mockResolvedValue(0);
      mockPrisma.ticket.groupBy.mockResolvedValue([]);
      mockPrisma.checkIn.count.mockResolvedValue(0);
      mockPrisma.certificate.count.mockResolvedValue(0);
      mockPrisma.certificate.groupBy.mockResolvedValue([]);

      const result = await service.getAdminOverview({});

      expect(result.events.totalEvents).toBe(0);
      expect(result.users.totalUsers).toBe(0);
      expect(result.registrations.totalRegistrations).toBe(0);
      expect(result.tickets.totalTickets).toBe(0);
      expect(result.checkIns.totalCheckIns).toBe(0);
      expect(result.checkIns.overallCheckInRate).toBe(0);
      expect(result.participants.uniqueParticipants).toBe(0);
      expect(result.participants.repeatParticipants).toBe(0);
    });

    it('should throw BadRequestException for invalid date range where startDate > endDate', async () => {
      await expect(
        service.getAdminOverview({ startDate: '2026-10-01', endDate: '2026-01-01' })
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('getAdminRevenue', () => {
    it('should aggregate revenue strictly counting SUCCESS status and avoiding failed/refunded as revenue', async () => {
      mockPrisma.payment.aggregate.mockImplementation((args) => {
        if (args.where.status === PaymentStatus.SUCCESS) {
          return Promise.resolve({ _sum: { amount: 1500 }, _count: { _all: 3 } });
        }
        if (args.where.status === PaymentStatus.REFUNDED) {
          return Promise.resolve({ _sum: { amount: 500 }, _count: { _all: 1 } });
        }
        return Promise.resolve({ _sum: { amount: 0 }, _count: { _all: 0 } });
      });

      mockPrisma.payment.count.mockResolvedValue(2); // failed count
      mockPrisma.payment.findMany.mockResolvedValue([
        {
          amount: 500,
          createdAt: new Date('2026-09-01'),
          registration: { eventId: 'evt-1', event: { title: 'Tech Conference' } }
        },
        {
          amount: 1000,
          createdAt: new Date('2026-09-02'),
          registration: { eventId: 'evt-1', event: { title: 'Tech Conference' } }
        }
      ]);

      const result = await service.getAdminRevenue({});

      expect(result.successfulRevenue).toBe(1500);
      expect(result.successfulPaymentCount).toBe(3);
      expect(result.failedPaymentCount).toBe(2);
      expect(result.refundedPaymentCount).toBe(1);
      expect(result.refundedAmount).toBe(500);
      expect(result.averageSuccessfulPayment).toBe(500);
      expect(result.revenueByEvent).toHaveLength(1);
      expect(result.revenueByEvent[0].revenue).toBe(1500);
    });
  });

  describe('getAdminEvents', () => {
    it('should return aggregated list of events without PII', async () => {
      mockPrisma.event.findMany.mockResolvedValue([
        { id: 'evt-1', title: 'Hackathon 2026', status: EventStatus.PUBLISHED, capacity: 100 }
      ]);
      mockPrisma.registration.groupBy.mockResolvedValue([
        { eventId: 'evt-1', _count: { _all: 10 } }
      ]);
      mockPrisma.ticket.groupBy.mockResolvedValue([]);
      mockPrisma.checkIn.groupBy.mockResolvedValue([]);
      mockPrisma.payment.findMany.mockResolvedValue([]);
      mockPrisma.team.groupBy.mockResolvedValue([{ eventId: 'evt-1', _count: { _all: 2 } }]);
      mockPrisma.certificate.groupBy.mockResolvedValue([]);
      mockPrisma.registration.findMany.mockResolvedValue([{ id: 'reg-1', eventId: 'evt-1' }]);
      mockPrisma.ticket.findMany.mockResolvedValue([]);

      const result = await service.getAdminEvents({});

      expect(result.events).toHaveLength(1);
      expect(result.events[0].eventId).toBe('evt-1');
      expect(result.events[0].registrations).toBe(10);
      expect(result.events[0].teams).toBe(2);
      expect(result.events[0]).not.toHaveProperty('email');
      expect(result.events[0]).not.toHaveProperty('phone');
    });
  });

  describe('getEventAnalytics', () => {
    it('should calculate event metrics for organizer owning the event', async () => {
      mockPrisma.event.findUnique.mockResolvedValue({
        id: 'evt-1',
        title: 'GDG DevFest',
        organizerId: 'org-1',
        status: EventStatus.PUBLISHED,
        capacity: 200,
        eventType: 'HACKATHON'
      });

      mockPrisma.registration.groupBy.mockResolvedValue([
        { status: RegistrationStatus.CONFIRMED, _count: { _all: 50 } },
        { status: RegistrationStatus.PENDING, _count: { _all: 10 } }
      ]);
      mockPrisma.registration.count.mockResolvedValue(60);
      mockPrisma.ticket.groupBy.mockResolvedValue([
        { status: TicketStatus.ACTIVE, _count: { _all: 30 } },
        { status: TicketStatus.USED, _count: { _all: 20 } }
      ]);
      mockPrisma.checkIn.count.mockImplementation((args) => {
        if (args.where.scannedAt) return Promise.resolve(5); // last hour
        return Promise.resolve(20);
      });
      mockPrisma.payment.aggregate.mockResolvedValue({
        _sum: { amount: 5000 },
        _count: { _all: 50 }
      });
      mockPrisma.payment.count.mockResolvedValue(2);
      mockPrisma.team.findMany.mockResolvedValue([
        { id: 't-1', _count: { members: 4 } },
        { id: 't-2', _count: { members: 3 } }
      ]);
      mockPrisma.judge.count.mockResolvedValue(3);
      mockPrisma.judgingScore.count.mockResolvedValue(12);
      mockPrisma.eventResult.count.mockResolvedValue(1);
      mockPrisma.certificate.groupBy.mockResolvedValue([
        { type: CertificateStatus.ISSUED, _count: { _all: 20 } }
      ]);
      mockPrisma.certificate.count.mockResolvedValue(0);
      mockPrisma.registration.findMany.mockResolvedValue([]);

      const result = await service.getEventAnalytics('evt-1', 'org-1', UserRole.ORGANIZER, {});

      expect(result.event.eventId).toBe('evt-1');
      expect(result.registrations.confirmed).toBe(50);
      expect(result.registrations.pending).toBe(10);
      expect(result.attendance.totalCheckedIn).toBe(20);
      expect(result.attendance.checkInRate).toBe(40); // 20 / 50 * 100
      expect(result.teams.totalTeams).toBe(2);
      expect(result.teams.averageTeamSize).toBe(3.5);
      expect(result.judging.judgesAssigned).toBe(3);
      expect(result.payments.successfulRevenue).toBe(5000);
    });

    it('should throw NotFoundException if event does not exist', async () => {
      mockPrisma.event.findUnique.mockResolvedValue(null);

      await expect(
        service.getEventAnalytics('non-existent', 'org-1', UserRole.ORGANIZER, {})
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if organizer does not own the event (IDOR protection)', async () => {
      mockPrisma.event.findUnique.mockResolvedValue({
        id: 'evt-1',
        title: 'Other Event',
        organizerId: 'org-1'
      });

      await expect(
        service.getEventAnalytics('evt-1', 'other-org-user', UserRole.ORGANIZER, {})
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException if user is a PARTICIPANT', async () => {
      mockPrisma.event.findUnique.mockResolvedValue({
        id: 'evt-1',
        title: 'GDG Event',
        organizerId: 'org-1'
      });

      await expect(
        service.getEventAnalytics('evt-1', 'user-participant', UserRole.PARTICIPANT, {})
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('exportAdminAnalytics', () => {
    beforeEach(() => {
      mockPrisma.event.count.mockResolvedValue(5);
      mockPrisma.event.groupBy.mockResolvedValue([]);
      mockPrisma.user.count.mockResolvedValue(50);
      mockPrisma.user.groupBy.mockResolvedValue([]);
      mockPrisma.registration.count.mockResolvedValue(100);
      mockPrisma.registration.groupBy.mockResolvedValue([]);
      mockPrisma.registration.findMany.mockResolvedValue([]);
      mockPrisma.ticket.count.mockResolvedValue(80);
      mockPrisma.ticket.groupBy.mockResolvedValue([]);
      mockPrisma.checkIn.count.mockResolvedValue(60);
      mockPrisma.certificate.count.mockResolvedValue(40);
      mockPrisma.certificate.groupBy.mockResolvedValue([]);
      mockPrisma.payment.aggregate.mockResolvedValue({
        _sum: { amount: 10000 },
        _count: { _all: 20 }
      });
      mockPrisma.payment.count.mockResolvedValue(1);
      mockPrisma.payment.findMany.mockResolvedValue([]);
    });

    it('should export admin analytics as JSON', async () => {
      const result = await service.exportAdminAnalytics({ format: 'json' });

      expect(result).toHaveProperty('overview');
      expect(result).toHaveProperty('revenue');
      expect(result.overview.events.totalEvents).toBe(5);
      expect(result.revenue.successfulRevenue).toBe(10000);
    });

    it('should export admin analytics as CSV', async () => {
      const csv = await service.exportAdminAnalytics({ format: 'csv' });

      expect(typeof csv).toBe('string');
      expect(csv).toContain('GDG ON CAMPUS - PLATFORM ANALYTICS REPORT');
      expect(csv).toContain('SECTION,METRIC,VALUE');
      expect(csv).toContain('Events,Total Events,5');
      expect(csv).not.toContain('password');
      expect(csv).not.toContain('email');
    });

    it('should export admin analytics as PDF buffer', async () => {
      const pdf = await service.exportAdminAnalytics({ format: 'pdf' });

      expect(Buffer.isBuffer(pdf)).toBe(true);
      expect(pdf.toString('utf8', 0, 4)).toBe('%PDF');
    });

    it('should throw BadRequestException for invalid format', async () => {
      await expect(service.exportAdminAnalytics({ format: 'invalid' })).rejects.toThrow(
        BadRequestException
      );
    });
  });

  describe('exportEventAnalytics', () => {
    beforeEach(() => {
      mockPrisma.event.findUnique.mockResolvedValue({
        id: 'evt-1',
        title: 'Tech Summit 2026',
        organizerId: 'org-1',
        status: EventStatus.PUBLISHED,
        capacity: 150,
        eventType: 'WORKSHOP'
      });
      mockPrisma.registration.groupBy.mockResolvedValue([]);
      mockPrisma.registration.count.mockResolvedValue(50);
      mockPrisma.ticket.groupBy.mockResolvedValue([]);
      mockPrisma.checkIn.count.mockResolvedValue(30);
      mockPrisma.payment.aggregate.mockResolvedValue({
        _sum: { amount: 2500 },
        _count: { _all: 25 }
      });
      mockPrisma.payment.count.mockResolvedValue(0);
      mockPrisma.team.findMany.mockResolvedValue([]);
      mockPrisma.judge.count.mockResolvedValue(2);
      mockPrisma.judgingScore.count.mockResolvedValue(5);
      mockPrisma.eventResult.count.mockResolvedValue(0);
      mockPrisma.certificate.groupBy.mockResolvedValue([]);
      mockPrisma.certificate.count.mockResolvedValue(0);
      mockPrisma.registration.findMany.mockResolvedValue([]);
    });

    it('should export event analytics as JSON for owning organizer', async () => {
      const result = await service.exportEventAnalytics('evt-1', 'org-1', UserRole.ORGANIZER, {
        format: 'json'
      });

      expect(result.event.eventId).toBe('evt-1');
      expect(result.event.eventName).toBe('Tech Summit 2026');
    });

    it('should export event analytics as CSV for admin', async () => {
      const csv = await service.exportEventAnalytics('evt-1', 'admin-1', UserRole.ADMIN, {
        format: 'csv'
      });

      expect(typeof csv).toBe('string');
      expect(csv).toContain('GDG ON CAMPUS - EVENT ANALYTICS REPORT');
      expect(csv).toContain('Tech Summit 2026');
      expect(csv).not.toContain('email');
      expect(csv).not.toContain('phone');
    });

    it('should export event analytics as PDF buffer', async () => {
      const pdf = await service.exportEventAnalytics('evt-1', 'org-1', UserRole.ORGANIZER, {
        format: 'pdf'
      });

      expect(Buffer.isBuffer(pdf)).toBe(true);
      expect(pdf.toString('utf8', 0, 4)).toBe('%PDF');
    });

    it('should throw ForbiddenException for cross-organizer export', async () => {
      await expect(
        service.exportEventAnalytics('evt-1', 'other-org', UserRole.ORGANIZER, { format: 'json' })
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for participant export', async () => {
      await expect(
        service.exportEventAnalytics('evt-1', 'user-part', UserRole.PARTICIPANT, {
          format: 'json'
        })
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
