import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { RegistrationsService } from './registrations.service';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../auth/email.service';
import { CreateRegistrationDto } from './dto/create-registration.dto';

describe('RegistrationsService concurrency', () => {
  let service: RegistrationsService;
  let prisma: {
    $transaction: jest.Mock;
    $executeRaw: jest.Mock;
    $queryRaw: jest.Mock;
    user: { findUnique: jest.Mock };
  };
  let transaction: {
    event: { findUnique: jest.Mock };
    registration: { findUnique: jest.Mock; create: jest.Mock; count: jest.Mock };
    registrationAnswer: { createMany: jest.Mock };
    team: { findUnique: jest.Mock; count: jest.Mock };
    $executeRaw: jest.Mock;
    $queryRaw: jest.Mock;
  };
  let registrations: Array<{ id: string; registrationNumber: string }>;
  let nextRegistrationNumber: bigint;

  beforeEach(async () => {
    registrations = [];
    nextRegistrationNumber = 1n;
    transaction = {
      event: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'event-1',
          slug: 'concurrency-event',
          status: 'PUBLISHED',
          registrationOpenAt: null,
          registrationCloseAt: null,
          capacity: null,
          capacityType: 'PARTICIPANTS',
          fee: null,
          maxTeamSize: null,
          registrationForm: { fields: [] }
        })
      },
      registration: {
        findUnique: jest
          .fn()
          .mockImplementation((args: { where: { id?: string; eventId_userId?: unknown } }) => {
            if (!args.where.id) {
              return Promise.resolve(null);
            }
            const registration = registrations.find((item) => item.id === args.where.id);
            return Promise.resolve(
              registration
                ? {
                    ...registration,
                    event: { title: 'Concurrent event' },
                    team: null,
                    answers: []
                  }
                : null
            );
          }),
        create: jest
          .fn()
          .mockImplementation(({ data }: { data: { registrationNumber: string } }) => {
            const registration = {
              id: `registration-${registrations.length + 1}`,
              registrationNumber: data.registrationNumber
            };
            registrations.push(registration);
            return Promise.resolve(registration);
          }),
        count: jest.fn().mockResolvedValue(0)
      },
      registrationAnswer: { createMany: jest.fn().mockResolvedValue({ count: 0 }) },
      team: { findUnique: jest.fn(), count: jest.fn().mockResolvedValue(0) },
      $executeRaw: jest.fn().mockResolvedValue(1),
      $queryRaw: jest
        .fn()
        .mockImplementation(async () => [{ nextNumber: nextRegistrationNumber++ }])
    };

    const email = { sendRegistrationConfirmation: jest.fn().mockResolvedValue(undefined) };
    prisma = {
      $transaction: jest
        .fn()
        .mockImplementation(async (callback: (tx: unknown) => unknown) => callback(transaction)),
      $executeRaw: transaction.$executeRaw,
      $queryRaw: transaction.$queryRaw,
      user: { findUnique: jest.fn().mockResolvedValue({ email: 'user@example.com', name: 'User' }) }
    };

    const module = await Test.createTestingModule({
      providers: [
        RegistrationsService,
        { provide: PrismaService, useValue: prisma },
        { provide: EmailService, useValue: email }
      ]
    }).compile();
    service = module.get(RegistrationsService);
  });

  it('generates unique registration numbers for concurrent registrations', async () => {
    const dto = (_userId: string): CreateRegistrationDto => ({
      eventId: 'event-1',
      answers: []
    });

    const results = await Promise.all(
      ['user-1', 'user-2', 'user-3', 'user-4'].map((userId) => service.create(dto(userId), userId))
    );

    const numbers = results.map((result) => result.registrationNumber);
    expect(new Set(numbers).size).toBe(numbers.length);
    expect(numbers).toEqual([
      'CONCURRE-000001',
      'CONCURRE-000002',
      'CONCURRE-000003',
      'CONCURRE-000004'
    ]);
    expect(prisma.$executeRaw).toHaveBeenCalled();
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(4);
  });

  it('shares the allocation namespace for events with the same eight-character prefix', async () => {
    const nextByPrefix = new Map<string, bigint>();
    const lockKeys: string[] = [];
    const eventSlugs = new Map([
      ['event-a', 'hackathon-2026'],
      ['event-b', 'hackathon-2027'],
      ['event-c', 'workshop-2026']
    ]);
    const generateRegistrationNumber = (
      service as unknown as {
        generateRegistrationNumber: (
          eventId: string,
          client: typeof transaction
        ) => Promise<string>;
      }
    ).generateRegistrationNumber.bind(service);

    transaction.event.findUnique.mockImplementation(({ where }: { where: { id: string } }) =>
      Promise.resolve({ slug: eventSlugs.get(where.id) })
    );
    transaction.$executeRaw.mockImplementation((_query: unknown, prefix: string) => {
      lockKeys.push(prefix);
      return Promise.resolve(1);
    });
    transaction.$queryRaw.mockImplementation(async (_query: unknown, pattern: string) => {
      const prefix = pattern.slice(1, pattern.indexOf('-[0-9'));
      const nextNumber = nextByPrefix.get(prefix) ?? 1n;
      nextByPrefix.set(prefix, nextNumber + 1n);
      return [{ nextNumber }];
    });

    const numbers = await Promise.all([
      generateRegistrationNumber('event-a', transaction),
      generateRegistrationNumber('event-b', transaction),
      generateRegistrationNumber('event-c', transaction)
    ]);

    expect(new Set(numbers).size).toBe(3);
    expect(numbers).toEqual(['HACKATHO-000001', 'HACKATHO-000002', 'WORKSHOP-000001']);
    expect(lockKeys).toEqual(['HACKATHO', 'HACKATHO', 'WORKSHOP']);
  });

  it('retries a serializable transaction conflict', async () => {
    const PrismaError = (Prisma as any)?.PrismaClientKnownRequestError;
    const conflict = PrismaError
      ? new PrismaError('serialization conflict', {
          code: 'P2034',
          clientVersion: '6.4.1'
        })
      : Object.assign(new Error('serialization conflict'), {
          code: 'P2034',
          clientVersion: '6.4.1'
        });
    prisma.$transaction
      .mockRejectedValueOnce(conflict)
      .mockImplementationOnce(async (callback: (tx: unknown) => unknown) => callback(transaction));

    const result = await service.create({ eventId: 'event-1', answers: [] }, 'user-1');

    expect(result.registrationNumber).toBeDefined();
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
  });

  it('preserves duplicate-registration conflict semantics after a unique violation retry', async () => {
    const existing = { id: 'existing', event: { title: 'Concurrent event' } };
    transaction.registration.findUnique.mockImplementation(
      (args: { where: { id?: string; eventId_userId?: unknown } }) => {
        if (args.where.eventId_userId && prisma.$transaction.mock.calls.length > 1) {
          return Promise.resolve(existing);
        }
        if (args.where.id) {
          const registration = registrations.find((item) => item.id === args.where.id);
          return Promise.resolve(
            registration
              ? { ...registration, event: { title: 'Concurrent event' }, team: null, answers: [] }
              : null
          );
        }
        return Promise.resolve(null);
      }
    );
    prisma.$transaction.mockImplementationOnce(async (callback: (tx: unknown) => unknown) => {
      await callback(transaction);
      const PrismaError = (Prisma as any)?.PrismaClientKnownRequestError;
      throw PrismaError
        ? new PrismaError('unique conflict', {
            code: 'P2002',
            clientVersion: '6.4.1'
          })
        : Object.assign(new Error('unique conflict'), { code: 'P2002', clientVersion: '6.4.1' });
    });

    await expect(service.create({ eventId: 'event-1', answers: [] }, 'user-1')).rejects.toThrow(
      'already registered'
    );
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
  });

  it('rejects participant registrations at the capacity boundary', async () => {
    transaction.event.findUnique.mockResolvedValue({
      id: 'event-1',
      slug: 'capacity-event',
      status: 'PUBLISHED',
      registrationOpenAt: null,
      registrationCloseAt: null,
      capacity: 1,
      capacityType: 'PARTICIPANTS',
      fee: null,
      maxTeamSize: null,
      registrationForm: { fields: [] }
    });
    transaction.registration.count.mockResolvedValue(1);

    await expect(service.create({ eventId: 'event-1', answers: [] }, 'user-1')).rejects.toThrow(
      'maximum capacity'
    );
    expect(prisma.$executeRaw).toHaveBeenCalled();
    expect(transaction.registration.create).not.toHaveBeenCalled();
  });

  it('rejects answers when the event has no registration form', async () => {
    await expect(
      service.create(
        { eventId: 'event-1', answers: [{ fieldId: 'unknown', value: 'value' }] },
        'user-1'
      )
    ).rejects.toThrow('does not belong to this form');
    expect(transaction.registration.create).not.toHaveBeenCalled();
  });

  it('rejects team registrations at the team-capacity boundary', async () => {
    transaction.event.findUnique.mockResolvedValue({
      id: 'event-1',
      slug: 'team-event',
      status: 'PUBLISHED',
      registrationOpenAt: null,
      registrationCloseAt: null,
      capacity: 1,
      capacityType: 'TEAMS',
      fee: null,
      maxTeamSize: null,
      registrationForm: { fields: [] }
    });
    transaction.team.count.mockResolvedValue(1);

    await expect(
      service.create({ eventId: 'event-1', teamId: 'team-1', answers: [] }, 'user-1')
    ).rejects.toThrow('maximum team capacity');
    expect(transaction.registration.create).not.toHaveBeenCalled();
  });

  it('validates every supported answer contract', () => {
    const validateAnswers = (
      service as unknown as {
        validateAnswers: (
          fields: Prisma.RegistrationFieldGetPayload<{
            select: {
              id: true;
              label: true;
              fieldType: true;
              isRequired: true;
              options: true;
              validationRules: true;
            };
          }>[],
          answers: CreateRegistrationDto['answers']
        ) => void;
      }
    ).validateAnswers.bind(service);
    const field = {
      id: 'age',
      label: 'Age',
      fieldType: 'NUMBER',
      isRequired: true,
      options: null,
      validationRules: { min: 18, max: 60 }
    } as unknown as Prisma.RegistrationFieldGetPayload<{
      select: {
        id: true;
        label: true;
        fieldType: true;
        isRequired: true;
        options: true;
        validationRules: true;
      };
    }>;

    expect(() => validateAnswers([field], [{ fieldId: 'unknown', value: '20' }])).toThrow(
      'does not belong to this form'
    );
    expect(() => validateAnswers([field], [{ fieldId: 'age', value: 'not-a-number' }])).toThrow(
      'must be a number'
    );
    expect(() => validateAnswers([field], [])).toThrow('is missing');

    const fields = [
      field,
      {
        id: 'choice',
        label: 'Choice',
        fieldType: 'DROPDOWN',
        isRequired: true,
        options: ['A', 'B'],
        validationRules: null
      },
      {
        id: 'radio',
        label: 'Radio',
        fieldType: 'RADIO',
        isRequired: false,
        options: ['X', 'Y'],
        validationRules: null
      },
      {
        id: 'accepted',
        label: 'Accepted',
        fieldType: 'CHECKBOX',
        isRequired: true,
        options: null,
        validationRules: null
      },
      {
        id: 'name',
        label: 'Name',
        fieldType: 'TEXT',
        isRequired: false,
        options: null,
        validationRules: { min: 3, max: 5, pattern: '^[A-Z]+$' }
      },
      {
        id: 'document',
        label: 'Document',
        fieldType: 'FILE_UPLOAD',
        isRequired: true,
        options: null,
        validationRules: null
      }
    ] as unknown as Parameters<typeof validateAnswers>[0];

    expect(() =>
      validateAnswers(fields, [
        { fieldId: 'choice', value: 'C' },
        { fieldId: 'accepted', value: 'yes' },
        { fieldId: 'name', value: 'AB' },
        { fieldId: 'age', value: '20' }
      ])
    ).toThrow('Invalid option');
    expect(() =>
      validateAnswers(fields, [
        { fieldId: 'choice', value: 'A' },
        { fieldId: 'radio', value: 'Z' },
        { fieldId: 'accepted', value: 'true' },
        { fieldId: 'name', value: 'ABCDE' },
        { fieldId: 'age', value: '20' }
      ])
    ).toThrow('Invalid option');
    expect(() =>
      validateAnswers(fields, [
        { fieldId: 'choice', value: 'A' },
        { fieldId: 'accepted', value: 'yes' },
        { fieldId: 'name', value: 'ABCDE' },
        { fieldId: 'age', value: '20' }
      ])
    ).toThrow('checkbox value');
    expect(() =>
      validateAnswers(fields, [
        { fieldId: 'choice', value: 'A' },
        { fieldId: 'accepted', value: 'true' },
        { fieldId: 'name', value: 'abcde' },
        { fieldId: 'age', value: '20' }
      ])
    ).toThrow('invalid format');
    expect(() =>
      validateAnswers(fields, [
        { fieldId: 'choice', value: 'A' },
        { fieldId: 'accepted', value: 'true' },
        { fieldId: 'name', value: 'ABCDE' },
        { fieldId: 'age', value: 'Infinity' }
      ])
    ).toThrow('must be a number');
    expect(() =>
      validateAnswers(fields, [
        { fieldId: 'choice', value: 'A' },
        { fieldId: 'accepted', value: 'true' },
        { fieldId: 'name', value: 'ABCDE' },
        { fieldId: 'age', value: '20' },
        { fieldId: 'document', value: 'uploaded' }
      ])
    ).toThrow('uploaded separately');
    expect(() =>
      validateAnswers(fields, [
        { fieldId: 'choice', value: 'A' },
        { fieldId: 'accepted', value: 'true' },
        { fieldId: 'name', value: 'ABCDE' },
        { fieldId: 'age', value: '20' }
      ])
    ).not.toThrow();
  });

  it('rejects duplicate and malformed answers', () => {
    const validateAnswers = (
      service as unknown as {
        validateAnswers: (fields: never[], answers: CreateRegistrationDto['answers']) => void;
      }
    ).validateAnswers.bind(service);
    const field = {
      id: 'name',
      label: 'Name',
      fieldType: 'TEXT',
      isRequired: false,
      options: null,
      validationRules: null
    } as never;

    expect(() =>
      validateAnswers(
        [field],
        [
          { fieldId: 'name', value: 'A' },
          { fieldId: 'name', value: 'B' }
        ]
      )
    ).toThrow('more than once');
    expect(() => validateAnswers([field], [{ fieldId: '', value: 'A' }])).toThrow('Malformed');
  });
});
