import { BadRequestException, ConflictException } from '@nestjs/common';
import { EventStatus, RegistrationStatus } from '@prisma/client';
import { PublicRegistrationsService } from './public-registrations.service';

function makeMocks(eventRow: Record<string, unknown>, existingDup: unknown = null, occupied = 0) {
  const createdReg = {
    id: 'reg-1',
    registrationNumber: 'GDG-ABC123',
    status: RegistrationStatus.CONFIRMED,
    fullName: 'Aarav Rao',
    email: 'aarav@adityauniversity.in',
    department: 'CSE',
    academicYear: '3rd Year',
    createdAt: new Date()
  };

  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([eventRow]),
    registration: {
      findFirst: jest.fn().mockResolvedValue(existingDup),
      count: jest.fn().mockResolvedValue(occupied),
      create: jest.fn().mockImplementation(async ({ data }) => ({ ...createdReg, ...data }))
    }
  };

  const prisma = {
    $transaction: jest.fn().mockImplementation(async (fn) => fn(tx))
  };

  const emailService = {
    sendRegistrationConfirmation: jest.fn().mockResolvedValue(undefined)
  };
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const configService = { get: jest.fn().mockReturnValue('http://localhost:3000') };

  const service = new PublicRegistrationsService(
    prisma as never,
    emailService as never,
    auditService as never,
    configService as never
  );

  return { service, tx, emailService };
}

const baseEvent = {
  id: '11111111-1111-4111-8111-111111111111',
  title: 'Cloud Study Jam',
  slug: 'cloud-study-jam',
  status: EventStatus.REGISTRATION_OPEN,
  capacity: 100,
  waitlist_enabled: false,
  registration_open_at: null,
  registration_close_at: new Date(Date.now() + 86400_000),
  start_date: new Date(Date.now() + 172800_000),
  venue_text: 'Auditorium',
  archived_at: null
};

const dto = {
  eventId: baseEvent.id,
  fullName: 'Aarav Rao',
  email: '  AARAV@AdityaUniversity.in ',
  department: 'CSE',
  academicYear: '3rd Year'
};

describe('PublicRegistrationsService', () => {
  it('registers student with normalized email and succeeds even if email provider fails', async () => {
    const { service, tx, emailService } = makeMocks(baseEvent, null, 10);
    emailService.sendRegistrationConfirmation.mockRejectedValue(new Error('Resend down'));

    const result = await service.register(dto);
    expect(result.status).toBe(RegistrationStatus.CONFIRMED);
    expect(tx.registration.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          normalizedEmail: 'aarav@adityauniversity.in',
          status: RegistrationStatus.CONFIRMED
        })
      })
    );
  });

  it('rejects duplicate registration for same event and normalized email', async () => {
    const { service } = makeMocks(baseEvent, { id: 'dup', status: RegistrationStatus.CONFIRMED });
    await expect(service.register(dto)).rejects.toThrow(ConflictException);
  });

  it('rejects registration for cancelled events', async () => {
    const { service } = makeMocks({ ...baseEvent, status: EventStatus.CANCELLED });
    await expect(service.register(dto)).rejects.toThrow(BadRequestException);
  });

  it('rejects registration after deadline', async () => {
    const { service } = makeMocks({
      ...baseEvent,
      registration_close_at: new Date(Date.now() - 60_000)
    });
    await expect(service.register(dto)).rejects.toThrow(BadRequestException);
  });

  it('rejects when event is full and waitlist is disabled', async () => {
    const { service } = makeMocks({ ...baseEvent, capacity: 50, waitlist_enabled: false }, null, 50);
    await expect(service.register(dto)).rejects.toThrow(ConflictException);
  });

  it('waitlists attendee when event is full and waitlist is enabled', async () => {
    const { service } = makeMocks({ ...baseEvent, capacity: 50, waitlist_enabled: true }, null, 50);
    const result = await service.register(dto);
    expect(result.status).toBe(RegistrationStatus.WAITLISTED);
  });
});
