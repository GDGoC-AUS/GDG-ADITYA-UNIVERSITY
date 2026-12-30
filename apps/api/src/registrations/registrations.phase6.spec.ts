import { Test } from '@nestjs/testing';
import { RegistrationsService } from './registrations.service';
import { PostgresService } from '../database/postgres.service';
import { EmailService } from '../auth/email.service';
import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { EventStatus, RegistrationStatus, UserRole } from '@gdg/types';

describe('RegistrationsService Phase 6 End-to-End Unit Suite', () => {
  let service: RegistrationsService;
  let mockTx: jest.Mock;
  let mockSql: jest.Mock;

  beforeEach(async () => {
    mockTx = jest.fn().mockResolvedValue([]);
    mockSql = jest.fn().mockResolvedValue([]);

    const moduleRef = await Test.createTestingModule({
      providers: [
        RegistrationsService,
        {
          provide: PostgresService,
          useValue: {
            sql: mockSql,
            withTransaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(mockTx))
          }
        },
        {
          provide: EmailService,
          useValue: { sendRegistrationConfirmation: jest.fn().mockResolvedValue(undefined) }
        }
      ]
    }).compile();

    service = moduleRef.get<RegistrationsService>(RegistrationsService);
  });

  describe('Dynamic Form Validation & Registration Eligibility', () => {
    it('should reject registration when event status is DRAFT', async () => {
      mockTx.mockResolvedValueOnce([{ id: 'evt-draft', status: EventStatus.DRAFT }]);

      await expect(service.create({ eventId: 'evt-draft', answers: [] }, 'user-1')).rejects.toThrow(
        BadRequestException
      );
    });

    it('should reject registration when registration window is closed', async () => {
      mockTx.mockResolvedValueOnce([
        {
          id: 'evt-closed',
          status: EventStatus.PUBLISHED,
          registrationCloseAt: new Date(Date.now() - 10000)
        }
      ]);

      await expect(
        service.create({ eventId: 'evt-closed', answers: [] }, 'user-1')
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject duplicate registration for the same user', async () => {
      mockTx
        .mockResolvedValueOnce([
          { id: 'evt-1', status: EventStatus.PUBLISHED, capacity: 10, capacityType: 'PARTICIPANTS' }
        ])
        .mockResolvedValueOnce([]) // advisory lock
        .mockResolvedValueOnce([{ id: 'reg-existing' }]);

      await expect(service.create({ eventId: 'evt-1', answers: [] }, 'user-1')).rejects.toThrow(
        ConflictException
      );
    });

    it('should reject registration when event capacity is reached', async () => {
      mockTx
        .mockResolvedValueOnce([
          {
            id: 'evt-full',
            status: EventStatus.PUBLISHED,
            capacity: 5,
            capacityType: 'PARTICIPANTS'
          }
        ])
        .mockResolvedValueOnce([]) // advisory lock
        .mockResolvedValueOnce([]) // duplicate check
        .mockResolvedValueOnce([{ count: 5 }]);

      await expect(service.create({ eventId: 'evt-full', answers: [] }, 'user-1')).rejects.toThrow(
        BadRequestException
      );
    });

    it('should reject missing required form field', async () => {
      mockTx
        .mockResolvedValueOnce([{ id: 'evt-1', status: EventStatus.PUBLISHED, capacity: null }])
        .mockResolvedValueOnce([]) // advisory lock
        .mockResolvedValueOnce([]) // duplicate check
        .mockResolvedValueOnce([
          { id: 'f-name', label: 'Full Name', fieldType: 'TEXT', isRequired: true }
        ]);

      await expect(service.create({ eventId: 'evt-1', answers: [] }, 'user-1')).rejects.toThrow(
        BadRequestException
      );
    });

    it('should reject field ID not belonging to the form', async () => {
      mockTx
        .mockResolvedValueOnce([{ id: 'evt-1', status: EventStatus.PUBLISHED, capacity: null }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      await expect(
        service.create(
          { eventId: 'evt-1', answers: [{ fieldId: 'fake-field', value: 'hello' }] },
          'user-1'
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject duplicate field answer submissions', async () => {
      mockTx
        .mockResolvedValueOnce([{ id: 'evt-1', status: EventStatus.PUBLISHED, capacity: null }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          { id: 'f-1', label: 'College', fieldType: 'TEXT', isRequired: false }
        ]);

      await expect(
        service.create(
          {
            eventId: 'evt-1',
            answers: [
              { fieldId: 'f-1', value: 'Aditya' },
              { fieldId: 'f-1', value: 'University' }
            ]
          },
          'user-1'
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject dropdown option not listed in field options', async () => {
      mockTx
        .mockResolvedValueOnce([{ id: 'evt-1', status: EventStatus.PUBLISHED, capacity: null }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          {
            id: 'f-year',
            label: 'Year',
            fieldType: 'DROPDOWN',
            isRequired: true,
            options: ['1st Year', '2nd Year', '3rd Year', '4th Year']
          }
        ]);

      await expect(
        service.create(
          { eventId: 'evt-1', answers: [{ fieldId: 'f-year', value: '5th Year' }] },
          'user-1'
        )
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('Registration Cancellation & Ownership Protection', () => {
    it('should allow user to cancel their own registration', async () => {
      mockSql.mockResolvedValueOnce([
        {
          id: 'reg-1',
          userId: 'user-owner',
          status: RegistrationStatus.CONFIRMED,
          eventId: 'evt-1',
          organizerId: 'org-1',
          eventStatus: EventStatus.PUBLISHED
        }
      ]);
      mockTx
        .mockResolvedValueOnce([{ id: 'reg-1', status: RegistrationStatus.CANCELLED }])
        .mockResolvedValueOnce([]);

      const result = await service.cancel('reg-1', 'user-owner', UserRole.PARTICIPANT);
      expect(result.status).toBe(RegistrationStatus.CANCELLED);
    });

    it('should prevent non-owner from cancelling another user registration', async () => {
      mockSql.mockResolvedValueOnce([
        {
          id: 'reg-1',
          userId: 'user-owner',
          status: RegistrationStatus.CONFIRMED,
          eventId: 'evt-1',
          organizerId: 'org-1',
          eventStatus: EventStatus.PUBLISHED
        }
      ]);

      await expect(service.cancel('reg-1', 'user-attacker', UserRole.PARTICIPANT)).rejects.toThrow(
        ForbiddenException
      );
    });

    it('should reject cancelling an already cancelled registration', async () => {
      mockSql.mockResolvedValueOnce([
        {
          id: 'reg-1',
          userId: 'user-owner',
          status: RegistrationStatus.CANCELLED,
          eventId: 'evt-1',
          organizerId: 'org-1',
          eventStatus: EventStatus.PUBLISHED
        }
      ]);

      await expect(service.cancel('reg-1', 'user-owner', UserRole.PARTICIPANT)).rejects.toThrow(
        BadRequestException
      );
    });
  });
});
