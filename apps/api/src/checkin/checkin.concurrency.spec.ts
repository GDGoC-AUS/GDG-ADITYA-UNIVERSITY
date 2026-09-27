import { Test } from '@nestjs/testing';
import { CheckinService } from './checkin.service';
import { PrismaService } from '../prisma/prisma.service';
import { ConflictException } from '@nestjs/common';
import { TicketStatus, UserRole } from '@prisma/client';

describe('Phase 8 — Check-In Concurrency & Race Condition Suite', () => {
  let checkinService: CheckinService;
  let prisma: any;

  const mockEventId = 'event-concurrency-101';
  const mockOrganizerId = 'organizer-concurrent';
  const mockTicketId = 'tkt-race-condition-1';
  const mockTicketNumber = 'TKT-RACE-001';

  beforeEach(async () => {
    // In-memory simulation of atomic Postgres transaction with row lock
    let isCheckedIn = false;
    let savedCheckInRecord: any = null;
    let _savedAuditLog: any = null;

    let queue = Promise.resolve();
    prisma = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      $transaction: jest.fn().mockImplementation(async (callback: any) => {
        const tx = {
          $executeRaw: jest.fn().mockImplementation(async () => {
            const prior = queue;
            let release!: () => void;
            queue = new Promise<void>((resolve) => {
              release = resolve;
            });
            await prior;
            (tx as any).release = release;
          }),
          ticket: {
            findUnique: jest.fn().mockImplementation(async () => {
              if (isCheckedIn) {
                return {
                  id: mockTicketId,
                  ticketNumber: mockTicketNumber,
                  status: TicketStatus.USED,
                  registrationId: 'reg-race-1',
                  userId: 'user-race-1',
                  registration: {
                    id: 'reg-race-1',
                    eventId: mockEventId,
                    status: 'CONFIRMED',
                    user: { name: 'Concurrent Attendee', email: 'attendee@test.com' }
                  },
                  checkIns: savedCheckInRecord ? [savedCheckInRecord] : []
                };
              }

              return {
                id: mockTicketId,
                ticketNumber: mockTicketNumber,
                status: TicketStatus.ACTIVE,
                registrationId: 'reg-race-1',
                userId: 'user-race-1',
                registration: {
                  id: 'reg-race-1',
                  eventId: mockEventId,
                  status: 'CONFIRMED',
                  user: { name: 'Concurrent Attendee', email: 'attendee@test.com' }
                },
                checkIns: []
              };
            }),
            update: jest.fn().mockImplementation(async ({ data }: any) => {
              isCheckedIn = true;
              return {
                id: mockTicketId,
                ticketNumber: mockTicketNumber,
                status: data.status,
                registration: {
                  id: 'reg-race-1',
                  user: { name: 'Concurrent Attendee', email: 'attendee@test.com' }
                }
              };
            })
          },
          checkIn: {
            create: jest.fn().mockImplementation(async ({ data }: any) => {
              if (savedCheckInRecord) {
                const err: any = new Error('Unique constraint failed on the fields: (`ticket_id`)');
                err.code = 'P2002';
                throw err;
              }
              savedCheckInRecord = {
                id: 'ci-' + Math.random().toString(36).substring(7),
                scannedAt: new Date(),
                ticketId: data.ticketId,
                scannedById: data.scannedById,
                deviceInfo: data.deviceInfo,
                scannedBy: {
                  id: data.scannedById,
                  name: 'Staff Scanner',
                  email: 'staff@gdg.org'
                }
              };
              return savedCheckInRecord;
            })
          },
          auditLog: {
            create: jest.fn().mockImplementation(async ({ data }: any) => {
              _savedAuditLog = data;
              return { id: 'audit-' + Math.random().toString(36).substring(7), ...data };
            })
          }
        };

        try {
          return await callback(tx);
        } finally {
          (tx as any).release?.();
        }
      }),
      event: {
        findUnique: jest.fn().mockResolvedValue({
          id: mockEventId,
          organizerId: mockOrganizerId,
          capacity: 500
        })
      },
      ticket: {
        findFirst: jest.fn().mockResolvedValue({
          id: mockTicketId,
          ticketNumber: mockTicketNumber,
          registration: { eventId: mockEventId }
        })
      }
    };

    const moduleRef = await Test.createTestingModule({
      providers: [CheckinService, { provide: PrismaService, useValue: prisma }]
    }).compile();

    checkinService = moduleRef.get<CheckinService>(CheckinService);
  });

  it('should allow exactly ONE check-in when 10 concurrent scan requests arrive simultaneously', async () => {
    const concurrentAttempts = 10;
    const promises = Array.from({ length: concurrentAttempts }).map((_, idx) =>
      checkinService
        .scanCheckIn(mockEventId, mockOrganizerId, UserRole.ORGANIZER, {
          qrToken: 'shared-qr-token',
          deviceInfo: `Device-${idx}`
        })
        .then((res) => ({ success: true, res, err: undefined }))
        .catch((err) => ({ success: false, res: undefined, err }))
    );

    const results = await Promise.all(promises);

    const successful = results.filter((r) => r.success);
    const conflicts = results.filter((r) => !r.success && r.err instanceof ConflictException);

    expect(successful.length).toBe(1);
    expect(conflicts.length).toBe(concurrentAttempts - 1);
    expect((successful[0] as any).res.code).toBe('CHECKIN_SUCCESS');
  });

  it('should handle concurrent mix of QR scan and manual check-in safely', async () => {
    const promises = [
      checkinService.scanCheckIn(mockEventId, mockOrganizerId, UserRole.ORGANIZER, {
        qrToken: 'shared-qr-token',
        deviceInfo: 'QR Scanner Device'
      }),
      checkinService.manualCheckIn(mockEventId, mockOrganizerId, UserRole.ORGANIZER, {
        ticketId: mockTicketId,
        reason: 'Manual gate override'
      })
    ].map((p) =>
      p
        .then((res) => ({ success: true, res, err: undefined }))
        .catch((err) => ({ success: false, res: undefined, err }))
    );

    const results = await Promise.all(promises);
    const successful = results.filter((r) => r.success);
    const failed = results.filter((r) => !r.success);

    expect(successful.length).toBe(1);
    expect(failed.length).toBe(1);
    expect(failed[0].err).toBeInstanceOf(ConflictException);
  });
});
