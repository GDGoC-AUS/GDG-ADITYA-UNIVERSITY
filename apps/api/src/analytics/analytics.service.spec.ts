import { Test, TestingModule } from '@nestjs/testing';
import { AnalyticsService } from './analytics.service';
import { PostgresService } from '../database/postgres.service';
import {
  UserRole,
  RegistrationStatus,
  TicketStatus,
  CertificateStatus,
  EventStatus
} from '@gdg/types';
import { NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';

describe('AnalyticsService', () => {
  let service: AnalyticsService;
  let mockSql: jest.Mock;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockSql = jest.fn().mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [AnalyticsService, { provide: PostgresService, useValue: { sql: mockSql } }]
    }).compile();

    service = module.get<AnalyticsService>(AnalyticsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getAdminOverview', () => {
    it('should calculate platform overview metrics safely even when empty', async () => {
      mockSql
        .mockResolvedValueOnce([
          {
            totalEvents: 0,
            totalUsers: 0,
            totalRegistrations: 0,
            totalTickets: 0,
            totalCheckIns: 0,
            totalCertificates: 0,
            revokedCertificates: 0
          }
        ])
        .mockResolvedValueOnce([]) // eventsByStatus
        .mockResolvedValueOnce([]) // eventsByType
        .mockResolvedValueOnce([]) // usersByRole
        .mockResolvedValueOnce([]) // regsByStatus
        .mockResolvedValueOnce([]) // ticketsByStatus
        .mockResolvedValueOnce([]) // certsByType
        .mockResolvedValueOnce([{ uniqueParticipants: 0, repeatParticipants: 0 }]) // participants
        .mockResolvedValueOnce([]); // trend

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

  describe('getAdminEvents', () => {
    it('should return aggregated list of events without PII', async () => {
      mockSql.mockResolvedValueOnce([
        {
          eventId: 'evt-1',
          eventName: 'Hackathon 2026',
          status: EventStatus.PUBLISHED,
          capacity: 100,
          registrations: 10,
          confirmedRegistrations: 8,
          ticketsIssued: 0,
          checkedIn: 0,
          teams: 2,
          certificatesIssued: 0
        }
      ]);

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
      mockSql
        .mockResolvedValueOnce([
          {
            id: 'evt-1',
            title: 'GDG DevFest',
            organizerId: 'org-1',
            status: EventStatus.PUBLISHED,
            capacity: 200,
            eventType: 'HACKATHON'
          }
        ])
        .mockResolvedValueOnce([
          { key: RegistrationStatus.CONFIRMED, count: 50 },
          { key: RegistrationStatus.PENDING, count: 10 }
        ])
        .mockResolvedValueOnce([
          { key: TicketStatus.ACTIVE, count: 30 },
          { key: TicketStatus.USED, count: 20 }
        ])
        .mockResolvedValueOnce([{ key: CertificateStatus.ISSUED, count: 20 }])
        .mockResolvedValueOnce([
          {
            totalRegistrations: 60,
            checkInCount: 20,
            recentScansCount: 5,
            judgesAssigned: 3,
            scoresSubmitted: 12,
            resultsFinalizedCount: 1,
            revokedCertificates: 0
          }
        ])
        .mockResolvedValueOnce([{ memberCount: 4 }, { memberCount: 3 }])
        .mockResolvedValueOnce([]);

      const result = await service.getEventAnalytics('evt-1', 'org-1', UserRole.ORGANIZER, {});

      expect(result.event.eventId).toBe('evt-1');
      expect(result.registrations.confirmed).toBe(50);
      expect(result.registrations.pending).toBe(10);
      expect(result.attendance.totalCheckedIn).toBe(20);
      expect(result.attendance.checkInRate).toBe(40);
      expect(result.teams.totalTeams).toBe(2);
      expect(result.teams.averageTeamSize).toBe(3.5);
      expect(result.judging.judgesAssigned).toBe(3);
      expect(result.payments.successfulRevenue).toBe(0);
    });

    it('should throw NotFoundException if event does not exist', async () => {
      mockSql.mockResolvedValueOnce([]);

      await expect(
        service.getEventAnalytics('non-existent', 'org-1', UserRole.ORGANIZER, {})
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if organizer does not own the event (IDOR protection)', async () => {
      mockSql.mockResolvedValueOnce([
        { id: 'evt-1', title: 'Other Event', organizerId: 'org-1' }
      ]);

      await expect(
        service.getEventAnalytics('evt-1', 'other-org-user', UserRole.ORGANIZER, {})
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException if user is a PARTICIPANT', async () => {
      mockSql.mockResolvedValueOnce([
        { id: 'evt-1', title: 'GDG Event', organizerId: 'org-1' }
      ]);

      await expect(
        service.getEventAnalytics('evt-1', 'user-participant', UserRole.PARTICIPANT, {})
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('exportAdminAnalytics', () => {
    beforeEach(() => {
      mockSql
        .mockResolvedValueOnce([
          {
            totalEvents: 5,
            totalUsers: 50,
            totalRegistrations: 100,
            totalTickets: 80,
            totalCheckIns: 60,
            totalCertificates: 40,
            revokedCertificates: 0
          }
        ])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ uniqueParticipants: 50, repeatParticipants: 10 }])
        .mockResolvedValueOnce([]);
    });

    it('should export admin analytics as JSON', async () => {
      const result = await service.exportAdminAnalytics({ format: 'json' });

      expect(result).toHaveProperty('overview');
      expect(result).toHaveProperty('revenue');
      expect(result.overview.events.totalEvents).toBe(5);
      expect(result.revenue.successfulRevenue).toBe(0);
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
      mockSql
        .mockResolvedValueOnce([
          {
            id: 'evt-1',
            title: 'Tech Summit 2026',
            organizerId: 'org-1',
            status: EventStatus.PUBLISHED,
            capacity: 150,
            eventType: 'WORKSHOP'
          }
        ])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          {
            totalRegistrations: 50,
            checkInCount: 30,
            recentScansCount: 0,
            judgesAssigned: 2,
            scoresSubmitted: 5,
            resultsFinalizedCount: 0,
            revokedCertificates: 0
          }
        ])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);
    });

    it('should export event analytics as JSON for owning organizer', async () => {
      const result = await service.exportEventAnalytics('evt-1', 'org-1', UserRole.ORGANIZER, {
        format: 'json'
      });

      expect(result.event.eventId).toBe('evt-1');
      expect(result.event.eventName).toBe('Tech Summit 2026');
    });

    it('should export event analytics as CSV for admin', async () => {
      const csv = await service.exportEventAnalytics('evt-1', 'admin-1', UserRole.SUPER_ADMIN, {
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
