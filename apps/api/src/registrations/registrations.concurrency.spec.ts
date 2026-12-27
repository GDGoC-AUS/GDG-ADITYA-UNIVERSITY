import { Test } from '@nestjs/testing';
import { RegistrationsService } from './registrations.service';
import { PostgresService } from '../database/postgres.service';
import { EmailService } from '../auth/email.service';
import { CreateRegistrationDto } from './dto/create-registration.dto';

function makeSqlMock(eventOverride?: Record<string, unknown>) {
  let nextRegistrationNumber = 1n;
  const eventRow = {
    id: 'event-1',
    title: 'Concurrent event',
    slug: 'concurrency-event',
    eventType: 'WORKSHOP',
    mode: 'OFFLINE',
    status: 'PUBLISHED',
    capacity: null,
    capacityType: 'PARTICIPANTS',
    maxTeamSize: null,
    registrationOpenAt: null,
    registrationCloseAt: null,
    ...eventOverride
  };

  const state = {
    count: 0,
    teamCount: 0,
    existingReg: false,
    fields: [] as unknown[]
  };

  const tx = jest.fn(async (strings: TemplateStringsArray, ..._vals: unknown[]) => {
    const q = strings.join(' ');
    if (q.includes('FROM events')) return [eventRow];
    if (q.includes('pg_advisory_xact_lock')) return [{ pg_advisory_xact_lock: '' }];
    if (q.includes('FROM registrations WHERE event_id') && q.includes('user_id')) {
      return state.existingReg ? [{ id: 'existing' }] : [];
    }
    if (q.includes('COUNT(*)::int AS count FROM registrations')) {
      return [{ count: state.count }];
    }
    if (q.includes('COUNT(*)::int AS count FROM teams')) {
      return [{ count: state.teamCount }];
    }
    if (q.includes('FROM registration_fields')) return state.fields;
    if (q.includes('SUBSTRING(registration_number')) {
      return [{ nextNumber: nextRegistrationNumber++ }];
    }
    if (q.includes('INSERT INTO registrations')) {
      return [
        { id: 'reg-new', registrationNumber: _vals[4], status: _vals[3], createdAt: new Date() }
      ];
    }
    return [];
  });

  const sql = jest.fn(async (strings: TemplateStringsArray) => {
    const q = strings.join(' ');
    if (q.includes('FROM users')) return [{ email: 'user@example.com', name: 'User' }];
    return [];
  });

  const db = {
    sql,
    withTransaction: jest.fn(async (cb: (txClient: unknown) => Promise<unknown>) => cb(tx))
  };

  return { db, tx, state, eventRow };
}

describe('RegistrationsService concurrency', () => {
  it('generates unique registration numbers for concurrent registrations', async () => {
    const { db, tx } = makeSqlMock();
    const email = { sendRegistrationConfirmation: jest.fn().mockResolvedValue(undefined) };
    const module = await Test.createTestingModule({
      providers: [
        RegistrationsService,
        { provide: PostgresService, useValue: db },
        { provide: EmailService, useValue: email }
      ]
    }).compile();
    const service = module.get(RegistrationsService);

    const results = await Promise.all(
      ['user-1', 'user-2', 'user-3', 'user-4'].map((userId) =>
        service.create({ eventId: 'event-1', answers: [] }, userId)
      )
    );

    const numbers = results.map((r) => r.registrationNumber);
    expect(new Set(numbers).size).toBe(4);
    expect(numbers).toEqual([
      'CONCURRE-000001',
      'CONCURRE-000002',
      'CONCURRE-000003',
      'CONCURRE-000004'
    ]);
    expect(tx).toHaveBeenCalled();
  });

  it('shares the allocation namespace for events with the same eight-character prefix', async () => {
    const { db } = makeSqlMock();
    const email = { sendRegistrationConfirmation: jest.fn().mockResolvedValue(undefined) };
    const module = await Test.createTestingModule({
      providers: [
        RegistrationsService,
        { provide: PostgresService, useValue: db },
        { provide: EmailService, useValue: email }
      ]
    }).compile();
    const service = module.get(RegistrationsService);

    const nextByPrefix = new Map<string, bigint>();
    const lockKeys: string[] = [];
    const eventSlugs = new Map([
      ['event-a', 'hackathon-2026'],
      ['event-b', 'hackathon-2027'],
      ['event-c', 'workshop-2026']
    ]);

    const mockTx = jest.fn(async (strings: TemplateStringsArray, ...vals: unknown[]) => {
      const q = strings.join(' ');
      if (q.includes('SELECT slug FROM events')) {
        return [{ slug: eventSlugs.get(String(vals[0])) }];
      }
      if (q.includes('pg_advisory_xact_lock')) {
        lockKeys.push(String(vals[0]));
        return [];
      }
      if (q.includes('SUBSTRING(registration_number')) {
        const pattern = String(vals[0]);
        const prefix = pattern.slice(1, pattern.indexOf('-[0-9'));
        const nextNumber = nextByPrefix.get(prefix) ?? 1n;
        nextByPrefix.set(prefix, nextNumber + 1n);
        return [{ nextNumber }];
      }
      return [];
    });

    const generateRegistrationNumber = (
      service as unknown as {
        generateRegistrationNumber: (eventId: string, tx: unknown) => Promise<string>;
      }
    ).generateRegistrationNumber.bind(service);

    const numbers = await Promise.all([
      generateRegistrationNumber('event-a', mockTx),
      generateRegistrationNumber('event-b', mockTx),
      generateRegistrationNumber('event-c', mockTx)
    ]);

    expect(new Set(numbers).size).toBe(3);
    expect(numbers).toEqual(['HACKATHO-000001', 'HACKATHO-000002', 'WORKSHOP-000001']);
    expect(lockKeys).toEqual(['HACKATHO', 'HACKATHO', 'WORKSHOP']);
  });

  it('retries a serializable transaction conflict (SQLSTATE 40001)', async () => {
    const { db, tx } = makeSqlMock();
    const email = { sendRegistrationConfirmation: jest.fn().mockResolvedValue(undefined) };
    const module = await Test.createTestingModule({
      providers: [
        RegistrationsService,
        { provide: PostgresService, useValue: db },
        { provide: EmailService, useValue: email }
      ]
    }).compile();
    const service = module.get(RegistrationsService);

    db.withTransaction
      .mockRejectedValueOnce(Object.assign(new Error('serialization failure'), { code: '40001' }))
      .mockImplementationOnce(async (cb: (txClient: unknown) => Promise<unknown>) => cb(tx));

    const result = await service.create({ eventId: 'event-1', answers: [] }, 'user-1');
    expect(result.registrationNumber).toBeDefined();
    expect(db.withTransaction).toHaveBeenCalledTimes(2);
  });

  it('preserves duplicate-registration conflict semantics after a unique violation retry (23505)', async () => {
    const { db, tx, state } = makeSqlMock();
    const email = { sendRegistrationConfirmation: jest.fn().mockResolvedValue(undefined) };
    const module = await Test.createTestingModule({
      providers: [
        RegistrationsService,
        { provide: PostgresService, useValue: db },
        { provide: EmailService, useValue: email }
      ]
    }).compile();
    const service = module.get(RegistrationsService);

    db.withTransaction
      .mockImplementationOnce(async () => {
        throw Object.assign(new Error('unique violation'), { code: '23505' });
      })
      .mockImplementationOnce(async (cb: (txClient: unknown) => Promise<unknown>) => {
        state.existingReg = true;
        return cb(tx);
      });

    await expect(service.create({ eventId: 'event-1', answers: [] }, 'user-1')).rejects.toThrow(
      'already registered'
    );
    expect(db.withTransaction).toHaveBeenCalledTimes(2);
  });

  it('rejects participant registrations at the capacity boundary', async () => {
    const { db, state } = makeSqlMock({ capacity: 1, capacityType: 'PARTICIPANTS' });
    state.count = 1;
    const module = await Test.createTestingModule({
      providers: [
        RegistrationsService,
        { provide: PostgresService, useValue: db },
        { provide: EmailService, useValue: { sendRegistrationConfirmation: jest.fn() } }
      ]
    }).compile();
    const service = module.get(RegistrationsService);

    await expect(service.create({ eventId: 'event-1', answers: [] }, 'user-1')).rejects.toThrow(
      'maximum capacity'
    );
  });

  it('rejects answers when the event has no registration form', async () => {
    const { db } = makeSqlMock();
    const module = await Test.createTestingModule({
      providers: [
        RegistrationsService,
        { provide: PostgresService, useValue: db },
        { provide: EmailService, useValue: { sendRegistrationConfirmation: jest.fn() } }
      ]
    }).compile();
    const service = module.get(RegistrationsService);

    await expect(
      service.create(
        { eventId: 'event-1', answers: [{ fieldId: 'unknown', value: 'value' }] },
        'user-1'
      )
    ).rejects.toThrow('does not belong to this form');
  });

  it('rejects team registrations at the team-capacity boundary', async () => {
    const { db, state } = makeSqlMock({ capacity: 1, capacityType: 'TEAMS' });
    state.teamCount = 1;
    const module = await Test.createTestingModule({
      providers: [
        RegistrationsService,
        { provide: PostgresService, useValue: db },
        { provide: EmailService, useValue: { sendRegistrationConfirmation: jest.fn() } }
      ]
    }).compile();
    const service = module.get(RegistrationsService);

    await expect(
      service.create({ eventId: 'event-1', teamId: 'team-1', answers: [] }, 'user-1')
    ).rejects.toThrow('maximum team capacity');
  });

  it('validates every supported answer contract', async () => {
    const { db } = makeSqlMock();
    const module = await Test.createTestingModule({
      providers: [
        RegistrationsService,
        { provide: PostgresService, useValue: db },
        { provide: EmailService, useValue: { sendRegistrationConfirmation: jest.fn() } }
      ]
    }).compile();
    const service = module.get(RegistrationsService);

    const validateAnswers = (
      service as unknown as {
        validateAnswers: (fields: unknown[], answers: CreateRegistrationDto['answers']) => void;
      }
    ).validateAnswers.bind(service);

    const field = {
      id: 'age',
      label: 'Age',
      fieldType: 'NUMBER',
      isRequired: true,
      options: null,
      validationRules: { min: 18, max: 60 }
    };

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
    ];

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

  it('rejects duplicate and malformed answers', async () => {
    const { db } = makeSqlMock();
    const module = await Test.createTestingModule({
      providers: [
        RegistrationsService,
        { provide: PostgresService, useValue: db },
        { provide: EmailService, useValue: { sendRegistrationConfirmation: jest.fn() } }
      ]
    }).compile();
    const service = module.get(RegistrationsService);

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
