import { Test } from '@nestjs/testing';
import { CheckinService } from './checkin.service';
import { PostgresService } from '../database/postgres.service';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException
} from '@nestjs/common';
import { TicketStatus, UserRole } from '@gdg/types';
import { AttendeeCheckInFilterStatus } from './dto/checkin.dto';

describe('Phase 8 — Check-In & Event-Day Operations Unit & Integration Suite', () => {
  let checkinService: CheckinService;
  let mockSql: jest.Mock;
  let mockTx: jest.Mock & { json: jest.Mock };

  const mockEventId = 'event-101';
  const mockOrganizerId = 'organizer-user-1';
  const mockAdminId = 'admin-user-1';
  const mockRandomUserId = 'random-user-1';
  const mockAttendeeId = 'attendee-user-1';

  beforeEach(async () => {
    mockSql = jest.fn().mockResolvedValue([]);
    mockTx = Object.assign(jest.fn().mockResolvedValue([]), {
      json: jest.fn((v: unknown) => v)
    });

    const db = {
      sql: mockSql,
      withTransaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(mockTx))
    };

    const moduleRef = await Test.createTestingModule({
      providers: [CheckinService, { provide: PostgresService, useValue: db }]
    }).compile();

    checkinService = moduleRef.get<CheckinService>(CheckinService);
  });

  describe('1. Authorization & Event Management', () => {
    it('should allow event organizer to manage event check-ins', async () => {
      mockSql.mockResolvedValueOnce([
        { id: mockEventId, title: 'Tech Summit 2026', organizerId: mockOrganizerId, capacity: 200 }
      ]);

      const res = await checkinService.assertCanManageEvent(
        mockEventId,
        mockOrganizerId,
        UserRole.ORGANIZER
      );
      expect(res.id).toBe(mockEventId);
    });

    it('should allow admin to manage check-ins even if not organizer', async () => {
      mockSql.mockResolvedValueOnce([
        { id: mockEventId, title: 'Tech Summit 2026', organizerId: mockOrganizerId, capacity: 200 }
      ]);

      const res = await checkinService.assertCanManageEvent(
        mockEventId,
        mockAdminId,
        UserRole.SUPER_ADMIN
      );
      expect(res.id).toBe(mockEventId);
    });

    it('should deny unauthorized organizer from another event', async () => {
      mockSql.mockResolvedValueOnce([
        { id: mockEventId, title: 'Tech Summit 2026', organizerId: mockOrganizerId, capacity: 200 }
      ]);

      await expect(
        checkinService.assertCanManageEvent(mockEventId, mockRandomUserId, UserRole.ORGANIZER)
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects a participant even if their id matches the event organizer id', async () => {
      mockSql.mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }]);
      await expect(
        checkinService.assertCanManageEvent(mockEventId, mockOrganizerId, UserRole.PARTICIPANT)
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException if event does not exist', async () => {
      mockSql.mockResolvedValueOnce([]);

      await expect(
        checkinService.assertCanManageEvent('non-existent-event', mockAdminId, UserRole.SUPER_ADMIN)
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('2. Ticket Validation (Preview & Status Check)', () => {
    it('should validate an active ticket correctly', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([
          {
            id: 'tkt-1',
            ticketNumber: 'TKT-TECH-001',
            status: TicketStatus.ACTIVE,
            issuedAt: new Date(),
            createdAt: new Date(),
            registrationId: 'reg-1',
            userId: mockAttendeeId,
            reg__status: 'CONFIRMED',
            reg__number: 'REG-001',
            user__id: mockAttendeeId,
            user__name: 'Alice Wonderland',
            user__email: 'alice@example.com',
            user__profilePhoto: null,
            team__id: null,
            team__name: null,
            ci__id: null
          }
        ]);

      const result = await checkinService.validateTicket(
        mockEventId,
        { qrToken: 'valid-qr-token-123' },
        mockOrganizerId,
        UserRole.ORGANIZER
      );

      expect(result.isValid).toBe(true);
      expect(result.code).toBe('VALID');
      expect(result.ticket.ticketNumber).toBe('TKT-TECH-001');
      expect((result.ticket as any).qrToken).toBeUndefined();
    });

    it('should indicate ticket is already checked in if USED', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([
          {
            id: 'tkt-1',
            ticketNumber: 'TKT-TECH-001',
            status: TicketStatus.USED,
            issuedAt: new Date(),
            registrationId: 'reg-1',
            reg__status: 'CONFIRMED',
            user__name: 'Alice Wonderland',
            ci__id: 'checkin-1',
            ci__scannedAt: new Date('2026-09-25T10:00:00Z'),
            sb__id: 'sb-1',
            sb__name: 'Gate Scanner'
          }
        ]);

      const result = await checkinService.validateTicket(
        mockEventId,
        { ticketNumber: 'TKT-TECH-001' },
        mockOrganizerId,
        UserRole.ORGANIZER
      );

      expect(result.isValid).toBe(false);
      expect(result.code).toBe('ALREADY_CHECKED_IN');
      expect(result.checkIn).toBeDefined();
    });

    it('should identify when ticket belongs to a different event', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([]);

      const result = await checkinService.validateTicket(
        mockEventId,
        { qrToken: 'other-event-token' },
        mockOrganizerId,
        UserRole.ORGANIZER
      );

      expect(result.isValid).toBe(false);
      expect(result.code).toBe('TICKET_NOT_FOUND');
    });
  });

  describe('3. QR Scan Check-In & Atomic Execution', () => {
    it('should successfully check in an active ticket via QR scan', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([{ id: 'tkt-1' }]);

      mockTx
        .mockResolvedValueOnce([]) // advisory lock
        .mockResolvedValueOnce([
          {
            id: 'tkt-1',
            ticketNumber: 'TKT-TECH-001',
            status: TicketStatus.ACTIVE,
            issuedAt: new Date(),
            createdAt: new Date(),
            registrationId: 'reg-1',
            userId: mockAttendeeId,
            eventId: mockEventId,
            reg__status: 'CONFIRMED',
            user__id: mockAttendeeId,
            user__name: 'Alice Wonderland',
            user__email: 'alice@example.com',
            ci__id: null
          }
        ])
        .mockResolvedValueOnce([
          {
            id: 'checkin-new',
            ticketId: 'tkt-1',
            scannedById: mockOrganizerId,
            scannedAt: new Date(),
            deviceInfo: 'Main Gate Scanner'
          }
        ])
        .mockResolvedValueOnce([
          { id: mockOrganizerId, name: 'Organizer One', email: 'org@example.com' }
        ])
        .mockResolvedValueOnce([]) // update ticket
        .mockResolvedValueOnce([]); // audit log

      const result = await checkinService.scanCheckIn(
        mockEventId,
        mockOrganizerId,
        UserRole.ORGANIZER,
        { qrToken: 'valid-qr-token', deviceInfo: 'Main Gate Scanner' }
      );

      expect(result.success).toBe(true);
      expect(result.code).toBe('CHECKIN_SUCCESS');
      expect(result.ticket.status).toBe(TicketStatus.USED);
      expect(mockTx).toHaveBeenCalledTimes(6);
    });

    it('should throw ConflictException on duplicate check-in scan', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([{ id: 'tkt-1' }]);

      mockTx.mockResolvedValueOnce([]).mockResolvedValueOnce([
        {
          id: 'tkt-1',
          ticketNumber: 'TKT-TECH-001',
          status: TicketStatus.USED,
          eventId: mockEventId,
          ci__id: 'checkin-prev',
          ci__scannedAt: new Date('2026-09-25T10:00:00Z'),
          sb__name: 'Morning Scanner'
        }
      ]);

      await expect(
        checkinService.scanCheckIn(mockEventId, mockOrganizerId, UserRole.ORGANIZER, {
          ticketNumber: 'TKT-TECH-001'
        })
      ).rejects.toThrow(ConflictException);
    });

    it('rejects refunded registrations even when a stale ticket is still ACTIVE', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([{ id: 'tkt-refund' }]);

      mockTx.mockResolvedValueOnce([]).mockResolvedValueOnce([
        {
          id: 'tkt-refund',
          status: TicketStatus.ACTIVE,
          ticketNumber: 'TKT-REFUND',
          eventId: mockEventId,
          reg__status: 'CANCELLED',
          ci__id: null
        }
      ]);

      await expect(
        checkinService.manualCheckIn(mockEventId, mockOrganizerId, UserRole.ORGANIZER, {
          ticketId: 'tkt-refund'
        })
      ).rejects.toThrow(BadRequestException);
    });

    it('does not disclose or accept a cross-event ticket via manual check-in', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([]);

      await expect(
        checkinService.manualCheckIn(mockEventId, mockOrganizerId, UserRole.ORGANIZER, {
          ticketId: 'other-event-ticket'
        })
      ).rejects.toThrow(NotFoundException);
    });

    it('should reject check-in for cancelled tickets', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([{ id: 'tkt-cancelled' }]);

      mockTx.mockResolvedValueOnce([]).mockResolvedValueOnce([
        {
          id: 'tkt-cancelled',
          ticketNumber: 'TKT-TECH-CANCELLED',
          status: TicketStatus.CANCELLED,
          eventId: mockEventId,
          ci__id: null
        }
      ]);

      await expect(
        checkinService.scanCheckIn(mockEventId, mockOrganizerId, UserRole.ORGANIZER, {
          ticketNumber: 'TKT-TECH-CANCELLED'
        })
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('4. Manual Check-In with Reason & Audit Trail', () => {
    it('should execute manual check-in with custom reason and record MANUAL_CHECKIN_COMPLETED audit log', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([{ id: 'tkt-manual' }]);

      mockTx
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          {
            id: 'tkt-manual',
            ticketNumber: 'TKT-TECH-MANUAL',
            status: TicketStatus.ACTIVE,
            registrationId: 'reg-manual-1',
            userId: mockAttendeeId,
            eventId: mockEventId,
            reg__status: 'CONFIRMED',
            user__id: mockAttendeeId,
            user__name: 'Bob Builder',
            user__email: 'bob@example.com',
            ci__id: null
          }
        ])
        .mockResolvedValueOnce([
          {
            id: 'checkin-manual-1',
            ticketId: 'tkt-manual',
            scannedById: mockOrganizerId,
            scannedAt: new Date(),
            deviceInfo: 'Manual Web Dashboard'
          }
        ])
        .mockResolvedValueOnce([
          { id: mockOrganizerId, name: 'Organizer One', email: 'org@example.com' }
        ])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      const result = await checkinService.manualCheckIn(
        mockEventId,
        mockOrganizerId,
        UserRole.ORGANIZER,
        {
          ticketId: 'tkt-manual',
          reason: 'Phone battery died, verified physical college ID'
        }
      );

      expect(result.success).toBe(true);
      expect(result.ticket.status).toBe(TicketStatus.USED);
      expect(mockTx.json).toHaveBeenCalledWith(
        expect.objectContaining({
          isManual: true,
          reason: 'Phone battery died, verified physical college ID'
        })
      );
    });
  });

  describe('5. Statistics and Aggregates', () => {
    it('should calculate event metrics accurately using aggregate counts', async () => {
      mockSql
        .mockResolvedValueOnce([
          {
            id: mockEventId,
            title: 'GDG DevFest 2026',
            organizerId: mockOrganizerId,
            capacity: 500
          }
        ])
        .mockResolvedValueOnce([
          {
            totalRegistrations: 350,
            confirmedRegistrations: 300,
            totalTicketsIssued: 300,
            totalCheckedIn: 150,
            scansInLastHour: 45,
            pendingCheckIns: 150
          }
        ]);

      const stats = await checkinService.getEventStats(
        mockEventId,
        mockOrganizerId,
        UserRole.ORGANIZER
      );

      expect(stats.totalRegistrations).toBe(350);
      expect(stats.confirmedRegistrations).toBe(300);
      expect(stats.totalTicketsIssued).toBe(300);
      expect(stats.totalCheckedIn).toBe(150);
      expect(stats.pendingCheckIns).toBe(150);
      expect(stats.checkInRate).toBe(50.0);
      expect(stats.capacityOccupancyRate).toBe(30.0);
      expect(stats.scansInLastHour).toBe(45);
    });
  });

  describe('6. Attendee Directory & Search', () => {
    it('requires event ownership and caps the directory query by page size', async () => {
      mockSql.mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }]);
      await expect(
        checkinService.getAttendees(
          mockEventId,
          { page: 2, limit: 10 },
          mockRandomUserId,
          UserRole.ORGANIZER
        )
      ).rejects.toThrow(ForbiddenException);

      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([]);
      const emptyRes = await checkinService.getAttendees(
        mockEventId,
        { search: 'ticket', status: AttendeeCheckInFilterStatus.PENDING, page: 2, limit: 10 },
        mockOrganizerId,
        UserRole.ORGANIZER
      );
      expect(emptyRes.total).toBe(0);
      expect(emptyRes.attendees).toEqual([]);
    });

    it('should return attendees directory with pagination and without qrToken leakage', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([
          {
            registrationId: 'reg-1',
            registrationNumber: 'REG-001',
            registrationStatus: 'CONFIRMED',
            totalCount: 1,
            user__id: 'user-1',
            user__name: 'Charlie Chaplin',
            user__email: 'charlie@example.com',
            user__profilePhoto: null,
            team__id: null,
            ticket__id: 'tkt-1',
            ticket__ticketNumber: 'TKT-001',
            ticket__status: TicketStatus.USED,
            ticket__issuedAt: new Date(),
            ci__id: 'ci-1',
            ci__scannedAt: new Date(),
            ci__deviceInfo: 'Gate 1',
            sb__id: mockOrganizerId,
            sb__name: 'Scanner Staff',
            sb__email: 'staff@example.com'
          }
        ]);

      const result = await checkinService.getAttendees(
        mockEventId,
        { search: 'Charlie', status: AttendeeCheckInFilterStatus.ALL, page: 1, limit: 10 },
        mockOrganizerId,
        UserRole.ORGANIZER
      );

      expect(result.total).toBe(1);
      expect(result.attendees).toHaveLength(1);
      expect(result.attendees[0].isCheckedIn).toBe(true);
      expect(result.attendees[0].ticket.ticketNumber).toBe('TKT-001');
      expect((result.attendees[0].ticket as any).qrToken).toBeUndefined();
    });
  });

  describe('7. Recent Scans Feed', () => {
    it('should return recent check-ins ordered by time', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([
          {
            id: 'ci-100',
            scannedAt: new Date('2026-09-25T12:00:00Z'),
            deviceInfo: 'Camera Scanner',
            sessionInfo: 'Session A',
            sb__id: mockOrganizerId,
            sb__name: 'Scanner 1',
            sb__email: 's1@gdg.org',
            ticket__id: 'tkt-100',
            ticket__ticketNumber: 'TKT-100',
            ticket__status: TicketStatus.USED,
            registrationNumber: 'REG-100',
            user__id: 'u-100',
            user__name: 'Daisy Duck',
            user__email: 'daisy@example.com',
            user__profilePhoto: null,
            team__id: null
          }
        ]);

      const feed = await checkinService.getRecentScans(
        mockEventId,
        10,
        mockOrganizerId,
        UserRole.ORGANIZER
      );

      expect(feed).toHaveLength(1);
      expect(feed[0].ticket.ticketNumber).toBe('TKT-100');
      expect(feed[0].scannedBy.name).toBe('Scanner 1');
      expect((feed[0].ticket as any).qrToken).toBeUndefined();
    });
  });
});
