import { Test } from '@nestjs/testing';
import { CheckinService } from './checkin.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException
} from '@nestjs/common';
import { TicketStatus, UserRole } from '@prisma/client';
import { AttendeeCheckInFilterStatus } from './dto/checkin.dto';

describe('Phase 8 — Check-In & Event-Day Operations Unit & Integration Suite', () => {
  let checkinService: CheckinService;
  let prisma: any;

  const mockEventId = 'event-101';
  const mockOrganizerId = 'organizer-user-1';
  const mockAdminId = 'admin-user-1';
  const mockRandomUserId = 'random-user-1';
  const mockAttendeeId = 'attendee-user-1';

  beforeEach(async () => {
    prisma = {
      $transaction: jest.fn().mockImplementation((fn: any) => {
        if (Array.isArray(fn)) {
          return Promise.all(fn);
        }
        return fn(prisma);
      }),
      $executeRaw: jest.fn().mockResolvedValue(1),
      event: {
        findUnique: jest.fn()
      },
      ticket: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        update: jest.fn()
      },
      checkIn: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        create: jest.fn()
      },
      registration: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn()
      },
      auditLog: {
        create: jest.fn()
      }
    };

    const moduleRef = await Test.createTestingModule({
      providers: [CheckinService, { provide: PrismaService, useValue: prisma }]
    }).compile();

    checkinService = moduleRef.get<CheckinService>(CheckinService);
  });

  describe('1. Authorization & Event Management', () => {
    it('should allow event organizer to manage event check-ins', async () => {
      prisma.event.findUnique.mockResolvedValue({
        id: mockEventId,
        title: 'Tech Summit 2026',
        organizerId: mockOrganizerId,
        capacity: 200
      });

      const res = await checkinService.assertCanManageEvent(
        mockEventId,
        mockOrganizerId,
        UserRole.ORGANIZER
      );
      expect(res.id).toBe(mockEventId);
    });

    it('should allow admin to manage check-ins even if not organizer', async () => {
      prisma.event.findUnique.mockResolvedValue({
        id: mockEventId,
        title: 'Tech Summit 2026',
        organizerId: mockOrganizerId,
        capacity: 200
      });

      const res = await checkinService.assertCanManageEvent(
        mockEventId,
        mockAdminId,
        UserRole.SUPER_ADMIN
      );
      expect(res.id).toBe(mockEventId);
    });

    it('should deny unauthorized organizer from another event', async () => {
      prisma.event.findUnique.mockResolvedValue({
        id: mockEventId,
        title: 'Tech Summit 2026',
        organizerId: mockOrganizerId,
        capacity: 200
      });

      await expect(
        checkinService.assertCanManageEvent(mockEventId, mockRandomUserId, UserRole.ORGANIZER)
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects a participant even if their id matches the event organizer id', async () => {
      prisma.event.findUnique.mockResolvedValue({ id: mockEventId, organizerId: mockOrganizerId });
      await expect(
        checkinService.assertCanManageEvent(mockEventId, mockOrganizerId, UserRole.PARTICIPANT)
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException if event does not exist', async () => {
      prisma.event.findUnique.mockResolvedValue(null);

      await expect(
        checkinService.assertCanManageEvent('non-existent-event', mockAdminId, UserRole.SUPER_ADMIN)
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('2. Ticket Validation (Preview & Status Check)', () => {
    beforeEach(() => {
      prisma.event.findUnique.mockResolvedValue({
        id: mockEventId,
        organizerId: mockOrganizerId
      });
    });

    it('should validate an active ticket correctly', async () => {
      prisma.ticket.findFirst.mockResolvedValue({
        id: 'tkt-1',
        ticketNumber: 'TKT-TECH-001',
        status: TicketStatus.ACTIVE,
        issuedAt: new Date(),
        registrationId: 'reg-1',
        userId: mockAttendeeId,
        registration: {
          id: 'reg-1',
          status: 'CONFIRMED',
          registrationNumber: 'REG-001',
          user: { id: mockAttendeeId, name: 'Alice Wonderland', email: 'alice@example.com' }
        },
        checkIns: []
      });

      const result = await checkinService.validateTicket(
        mockEventId,
        { qrToken: 'valid-qr-token-123' },
        mockOrganizerId,
        UserRole.ORGANIZER
      );

      expect(result.isValid).toBe(true);
      expect(result.code).toBe('VALID');
      expect(result.ticket.ticketNumber).toBe('TKT-TECH-001');
      expect((result.ticket as any).qrToken).toBeUndefined(); // Verify qrToken not leaked
    });

    it('should indicate ticket is already checked in if USED', async () => {
      prisma.ticket.findFirst.mockResolvedValue({
        id: 'tkt-1',
        ticketNumber: 'TKT-TECH-001',
        status: TicketStatus.USED,
        issuedAt: new Date(),
        registrationId: 'reg-1',
        registration: {
          id: 'reg-1',
          user: { name: 'Alice Wonderland' }
        },
        checkIns: [
          {
            id: 'checkin-1',
            scannedAt: new Date('2026-09-25T10:00:00Z'),
            scannedBy: { name: 'Gate Scanner' }
          }
        ]
      });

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
      prisma.ticket.findFirst.mockResolvedValueOnce(null);

      const result = await checkinService.validateTicket(
        mockEventId,
        { qrToken: 'other-event-token' },
        mockOrganizerId,
        UserRole.ORGANIZER
      );

      expect(result.isValid).toBe(false);
      expect(result.code).toBe('TICKET_NOT_FOUND');
      expect(prisma.ticket.findFirst).toHaveBeenCalledTimes(1);
    });
  });

  describe('3. QR Scan Check-In & Atomic Execution', () => {
    beforeEach(() => {
      prisma.event.findUnique.mockResolvedValue({
        id: mockEventId,
        organizerId: mockOrganizerId
      });
    });

    it('should successfully check in an active ticket via QR scan', async () => {
      prisma.ticket.findFirst.mockResolvedValue({
        id: 'tkt-1',
        ticketNumber: 'TKT-TECH-001',
        registration: { eventId: mockEventId }
      });

      prisma.ticket.findUnique.mockResolvedValue({
        id: 'tkt-1',
        ticketNumber: 'TKT-TECH-001',
        status: TicketStatus.ACTIVE,
        registrationId: 'reg-1',
        userId: mockAttendeeId,
        registration: {
          id: 'reg-1',
          eventId: mockEventId,
          status: 'CONFIRMED',
          registrationNumber: 'REG-001',
          user: { name: 'Alice Wonderland', email: 'alice@example.com' }
        },
        checkIns: []
      });

      prisma.checkIn.create.mockResolvedValue({
        id: 'checkin-new',
        ticketId: 'tkt-1',
        scannedById: mockOrganizerId,
        scannedAt: new Date(),
        deviceInfo: 'Main Gate Scanner',
        scannedBy: { id: mockOrganizerId, name: 'Organizer One', email: 'org@example.com' }
      });

      prisma.ticket.update.mockResolvedValue({
        id: 'tkt-1',
        ticketNumber: 'TKT-TECH-001',
        status: TicketStatus.USED,
        registrationId: 'reg-1',
        userId: mockAttendeeId,
        registration: {
          id: 'reg-1',
          user: { name: 'Alice Wonderland', email: 'alice@example.com' }
        }
      });

      prisma.auditLog.create.mockResolvedValue({ id: 'audit-1' });

      const result = await checkinService.scanCheckIn(
        mockEventId,
        mockOrganizerId,
        UserRole.ORGANIZER,
        {
          qrToken: 'valid-qr-token',
          deviceInfo: 'Main Gate Scanner'
        }
      );

      expect(result.success).toBe(true);
      expect(result.code).toBe('CHECKIN_SUCCESS');
      expect(result.ticket.status).toBe(TicketStatus.USED);
      expect(prisma.checkIn.create).toHaveBeenCalledTimes(1);
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'CHECKIN_COMPLETED',
            entityType: 'Ticket',
            entityId: 'tkt-1',
            userId: mockOrganizerId
          })
        })
      );
    });

    it('should throw ConflictException on duplicate check-in scan', async () => {
      prisma.ticket.findFirst.mockResolvedValue({
        id: 'tkt-1',
        ticketNumber: 'TKT-TECH-001',
        registration: { eventId: mockEventId }
      });

      prisma.ticket.findUnique.mockResolvedValue({
        id: 'tkt-1',
        ticketNumber: 'TKT-TECH-001',
        status: TicketStatus.USED,
        registrationId: 'reg-1',
        registration: {
          id: 'reg-1',
          eventId: mockEventId,
          user: { name: 'Alice Wonderland' }
        },
        checkIns: [
          {
            id: 'checkin-prev',
            scannedAt: new Date('2026-09-25T10:00:00Z'),
            scannedBy: { name: 'Morning Scanner' }
          }
        ]
      });

      await expect(
        checkinService.scanCheckIn(mockEventId, mockOrganizerId, UserRole.ORGANIZER, {
          ticketNumber: 'TKT-TECH-001'
        })
      ).rejects.toThrow(ConflictException);

      expect(prisma.checkIn.create).not.toHaveBeenCalled();
      expect(prisma.auditLog.create).not.toHaveBeenCalled();
    });

    it('rejects refunded registrations even when a stale ticket is still ACTIVE', async () => {
      prisma.ticket.findFirst.mockResolvedValue({ id: 'tkt-refund' });
      prisma.ticket.findUnique.mockResolvedValue({
        id: 'tkt-refund',
        status: TicketStatus.ACTIVE,
        ticketNumber: 'TKT-REFUND',
        registration: { eventId: mockEventId, status: 'CANCELLED' },
        checkIns: []
      });
      await expect(
        checkinService.manualCheckIn(mockEventId, mockOrganizerId, UserRole.ORGANIZER, {
          ticketId: 'tkt-refund'
        })
      ).rejects.toThrow(BadRequestException);
      expect(prisma.checkIn.create).not.toHaveBeenCalled();
    });

    it('does not disclose or accept a cross-event ticket via manual check-in', async () => {
      prisma.ticket.findFirst.mockResolvedValue(null);
      await expect(
        checkinService.manualCheckIn(mockEventId, mockOrganizerId, UserRole.ORGANIZER, {
          ticketId: 'other-event-ticket'
        })
      ).rejects.toThrow(NotFoundException);
      expect(prisma.ticket.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ registration: { eventId: mockEventId } })
        })
      );
    });

    it('should reject check-in for cancelled tickets', async () => {
      prisma.ticket.findFirst.mockResolvedValue({
        id: 'tkt-cancelled',
        ticketNumber: 'TKT-TECH-CANCELLED',
        registration: { eventId: mockEventId }
      });

      prisma.ticket.findUnique.mockResolvedValue({
        id: 'tkt-cancelled',
        ticketNumber: 'TKT-TECH-CANCELLED',
        status: TicketStatus.CANCELLED,
        registrationId: 'reg-1',
        registration: {
          id: 'reg-1',
          eventId: mockEventId,
          user: { name: 'Cancelled Attendee' }
        },
        checkIns: []
      });

      await expect(
        checkinService.scanCheckIn(mockEventId, mockOrganizerId, UserRole.ORGANIZER, {
          ticketNumber: 'TKT-TECH-CANCELLED'
        })
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('4. Manual Check-In with Reason & Audit Trail', () => {
    beforeEach(() => {
      prisma.event.findUnique.mockResolvedValue({
        id: mockEventId,
        organizerId: mockOrganizerId
      });
    });

    it('should execute manual check-in with custom reason and record MANUAL_CHECKIN_COMPLETED audit log', async () => {
      prisma.ticket.findFirst.mockResolvedValue({
        id: 'tkt-manual',
        ticketNumber: 'TKT-TECH-MANUAL',
        registration: { eventId: mockEventId }
      });

      prisma.ticket.findUnique.mockResolvedValue({
        id: 'tkt-manual',
        ticketNumber: 'TKT-TECH-MANUAL',
        status: TicketStatus.ACTIVE,
        registrationId: 'reg-manual-1',
        userId: mockAttendeeId,
        registration: {
          id: 'reg-manual-1',
          eventId: mockEventId,
          status: 'CONFIRMED',
          registrationNumber: 'REG-MANUAL-001',
          user: { name: 'Bob Builder', email: 'bob@example.com' }
        },
        checkIns: []
      });

      prisma.checkIn.create.mockResolvedValue({
        id: 'checkin-manual-1',
        ticketId: 'tkt-manual',
        scannedById: mockOrganizerId,
        scannedAt: new Date(),
        deviceInfo: 'Manual Web Dashboard',
        scannedBy: { id: mockOrganizerId, name: 'Organizer One', email: 'org@example.com' }
      });

      prisma.ticket.update.mockResolvedValue({
        id: 'tkt-manual',
        ticketNumber: 'TKT-TECH-MANUAL',
        status: TicketStatus.USED,
        registrationId: 'reg-manual-1',
        userId: mockAttendeeId,
        registration: {
          id: 'reg-manual-1',
          user: { name: 'Bob Builder', email: 'bob@example.com' }
        }
      });

      prisma.auditLog.create.mockResolvedValue({ id: 'audit-manual-1' });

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
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'MANUAL_CHECKIN_COMPLETED',
            entityType: 'Ticket',
            entityId: 'tkt-manual',
            metadata: expect.objectContaining({
              isManual: true,
              reason: 'Phone battery died, verified physical college ID'
            })
          })
        })
      );
    });
  });

  describe('5. Statistics and Aggregates', () => {
    it('should calculate event metrics accurately using aggregate counts', async () => {
      prisma.event.findUnique.mockResolvedValue({
        id: mockEventId,
        title: 'GDG DevFest 2026',
        organizerId: mockOrganizerId,
        capacity: 500
      });

      prisma.registration.count
        .mockResolvedValueOnce(350) // totalRegistrations
        .mockResolvedValueOnce(300); // confirmedRegistrations

      prisma.ticket.count.mockResolvedValueOnce(300).mockResolvedValueOnce(150); // totalTicketsIssued

      prisma.checkIn.count
        .mockResolvedValueOnce(150) // totalCheckedIn
        .mockResolvedValueOnce(45); // scansInLastHour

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
      prisma.event.findUnique.mockResolvedValue({ id: mockEventId, organizerId: mockOrganizerId });
      await expect(
        checkinService.getAttendees(
          mockEventId,
          { page: 2, limit: 10 },
          mockRandomUserId,
          UserRole.ORGANIZER
        )
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.registration.findMany).not.toHaveBeenCalled();
      prisma.registration.count.mockResolvedValue(0);
      prisma.registration.findMany.mockResolvedValue([]);
      await checkinService.getAttendees(
        mockEventId,
        { search: 'ticket', status: AttendeeCheckInFilterStatus.PENDING, page: 2, limit: 10 },
        mockOrganizerId,
        UserRole.ORGANIZER
      );
      expect(prisma.registration.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 10,
          take: 10,
          where: expect.objectContaining({
            eventId: mockEventId,
            tickets: { some: { status: TicketStatus.ACTIVE, checkIns: { none: {} } } }
          })
        })
      );
    });

    it('should return attendees directory with pagination and without qrToken leakage', async () => {
      prisma.event.findUnique.mockResolvedValue({
        id: mockEventId,
        organizerId: mockOrganizerId
      });

      prisma.registration.count.mockResolvedValue(1);
      prisma.registration.findMany.mockResolvedValue([
        {
          id: 'reg-1',
          registrationNumber: 'REG-001',
          status: 'CONFIRMED',
          createdAt: new Date(),
          user: {
            id: 'user-1',
            name: 'Charlie Chaplin',
            email: 'charlie@example.com',
            profilePhoto: null
          },
          team: null,
          tickets: [
            {
              id: 'tkt-1',
              ticketNumber: 'TKT-001',
              status: TicketStatus.USED,
              issuedAt: new Date(),
              checkIns: [
                {
                  id: 'ci-1',
                  scannedAt: new Date(),
                  deviceInfo: 'Gate 1',
                  scannedBy: {
                    id: mockOrganizerId,
                    name: 'Scanner Staff',
                    email: 'staff@example.com'
                  }
                }
              ]
            }
          ]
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
      prisma.event.findUnique.mockResolvedValue({
        id: mockEventId,
        organizerId: mockOrganizerId
      });

      prisma.checkIn.findMany.mockResolvedValue([
        {
          id: 'ci-100',
          scannedAt: new Date('2026-09-25T12:00:00Z'),
          deviceInfo: 'Camera Scanner',
          sessionInfo: 'Session A',
          scannedBy: { id: mockOrganizerId, name: 'Scanner 1', email: 's1@gdg.org' },
          ticket: {
            id: 'tkt-100',
            ticketNumber: 'TKT-100',
            status: TicketStatus.USED,
            registration: {
              id: 'reg-100',
              registrationNumber: 'REG-100',
              user: {
                id: 'u-100',
                name: 'Daisy Duck',
                email: 'daisy@example.com',
                profilePhoto: null
              },
              team: null
            }
          }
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
