import { Test } from '@nestjs/testing';
import { CheckinService } from './checkin.service';
import { PostgresService } from '../database/postgres.service';
import { ConflictException } from '@nestjs/common';
import { TicketStatus, UserRole } from '@gdg/types';

describe('Phase 8 — Check-In Concurrency & Race Condition Suite', () => {
  let checkinService: CheckinService;

  const mockEventId = 'event-concurrency-101';
  const mockOrganizerId = 'organizer-concurrent';
  const mockTicketId = 'tkt-race-condition-1';
  const mockTicketNumber = 'TKT-RACE-001';

  beforeEach(async () => {
    let isCheckedIn = false;
    let savedCheckInRecord: { id: string; scannedAt: Date } | null = null;
    let queue = Promise.resolve();

    const sql = jest.fn(async (strings: TemplateStringsArray) => {
      const q = strings.join(' ');
      if (q.includes('FROM events')) {
        return [{ id: mockEventId, organizerId: mockOrganizerId, capacity: 500 }];
      }
      if (q.includes('FROM tickets')) {
        return [{ id: mockTicketId }];
      }
      return [];
    });

    const db = {
      sql,
      withTransaction: jest.fn(async (callback: (tx: unknown) => Promise<unknown>) => {
        const prior = queue;
        let release!: () => void;
        queue = new Promise<void>((resolve) => {
          release = resolve;
        });
        await prior;

        const tx = Object.assign(
          jest.fn(async (strings: TemplateStringsArray) => {
            const q = strings.join(' ');
            if (q.includes('pg_advisory_xact_lock')) return [];
            if (q.includes('FROM tickets t')) {
              return [
                {
                  id: mockTicketId,
                  ticketNumber: mockTicketNumber,
                  status: isCheckedIn ? TicketStatus.USED : TicketStatus.ACTIVE,
                  issuedAt: new Date(),
                  createdAt: new Date(),
                  registrationId: 'reg-race-1',
                  userId: 'user-race-1',
                  eventId: mockEventId,
                  reg__status: 'CONFIRMED',
                  user__id: 'user-race-1',
                  user__name: 'Concurrent Attendee',
                  user__email: 'attendee@test.com',
                  user__profilePhoto: null,
                  team__id: null,
                  team__name: null,
                  ci__id: savedCheckInRecord?.id ?? null,
                  ci__scannedAt: savedCheckInRecord?.scannedAt ?? null,
                  sb__name: savedCheckInRecord ? 'Staff Scanner' : null
                }
              ];
            }
            if (q.includes('INSERT INTO check_ins')) {
              if (savedCheckInRecord) {
                throw Object.assign(new Error('duplicate'), { code: '23505' });
              }
              savedCheckInRecord = { id: 'ci-1', scannedAt: new Date() };
              return [
                {
                  id: savedCheckInRecord.id,
                  ticketId: mockTicketId,
                  scannedById: mockOrganizerId,
                  deviceInfo: 'Scanner',
                  sessionInfo: null,
                  scannedAt: savedCheckInRecord.scannedAt
                }
              ];
            }
            if (q.includes('FROM users')) {
              return [{ id: mockOrganizerId, name: 'Staff Scanner', email: 'staff@gdg.org' }];
            }
            if (q.includes('UPDATE tickets')) {
              isCheckedIn = true;
              return [];
            }
            return [];
          }),
          { json: jest.fn((v: unknown) => v) }
        );

        try {
          return await callback(tx);
        } finally {
          release();
        }
      })
    };

    const moduleRef = await Test.createTestingModule({
      providers: [CheckinService, { provide: PostgresService, useValue: db }]
    }).compile();

    checkinService = moduleRef.get<CheckinService>(CheckinService);
  });

  it('should allow exactly ONE check-in when 10 concurrent scan requests arrive simultaneously', async () => {
    const concurrentAttempts = 10;
    const results = await Promise.all(
      Array.from({ length: concurrentAttempts }).map((_, idx) =>
        checkinService
          .scanCheckIn(mockEventId, mockOrganizerId, UserRole.ORGANIZER, {
            qrToken: 'shared-qr-token',
            deviceInfo: `Device-${idx}`
          })
          .then((res) => ({ success: true, res, err: undefined }))
          .catch((err) => ({ success: false, res: undefined, err }))
      )
    );

    const successful = results.filter((r) => r.success);
    const conflicts = results.filter((r) => !r.success && r.err instanceof ConflictException);

    expect(successful.length).toBe(1);
    expect(conflicts.length).toBe(concurrentAttempts - 1);
    expect((successful[0] as any).res.code).toBe('CHECKIN_SUCCESS');
  });

  it('should handle concurrent mix of QR scan and manual check-in safely', async () => {
    const results = await Promise.all(
      [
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
      )
    );

    const successful = results.filter((r) => r.success);
    const failed = results.filter((r) => !r.success);

    expect(successful.length).toBe(1);
    expect(failed.length).toBe(1);
    expect(failed[0].err).toBeInstanceOf(ConflictException);
  });
});
