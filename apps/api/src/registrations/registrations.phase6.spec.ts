import { Test } from '@nestjs/testing';
import { RegistrationsService } from './registrations.service';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../auth/email.service';
import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { EventStatus, RegistrationStatus, UserRole } from '@gdg/types';

describe('RegistrationsService Phase 6 End-to-End Unit Suite', () => {
  let service: RegistrationsService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      $transaction: jest.fn().mockImplementation((fn: any) => fn(prisma)),
      $executeRaw: jest.fn().mockResolvedValue(1),
      $queryRaw: jest.fn().mockResolvedValue([{ nextNumber: 1n }]),
      event: {
        findUnique: jest.fn()
      },
      registration: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        count: jest.fn()
      },
      registrationAnswer: {
        createMany: jest.fn()
      },
      team: {
        findUnique: jest.fn(),
        count: jest.fn()
      },
      user: {
        findUnique: jest.fn()
      }
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        RegistrationsService,
        { provide: PrismaService, useValue: prisma },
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
      prisma.event.findUnique.mockResolvedValue({
        id: 'evt-draft',
        status: EventStatus.DRAFT
      });

      await expect(service.create({ eventId: 'evt-draft', answers: [] }, 'user-1')).rejects.toThrow(
        BadRequestException
      );
    });

    it('should reject registration when registration window is closed', async () => {
      prisma.event.findUnique.mockResolvedValue({
        id: 'evt-closed',
        status: EventStatus.PUBLISHED,
        registrationCloseAt: new Date(Date.now() - 10000)
      });

      await expect(
        service.create({ eventId: 'evt-closed', answers: [] }, 'user-1')
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject duplicate registration for the same user', async () => {
      prisma.event.findUnique.mockResolvedValue({
        id: 'evt-1',
        status: EventStatus.PUBLISHED,
        capacity: 10,
        capacityType: 'PARTICIPANTS',
        registrationForm: { fields: [] }
      });
      prisma.registration.findUnique.mockResolvedValue({ id: 'reg-existing' });

      await expect(service.create({ eventId: 'evt-1', answers: [] }, 'user-1')).rejects.toThrow(
        ConflictException
      );
    });

    it('should reject registration when event capacity is reached', async () => {
      prisma.event.findUnique.mockResolvedValue({
        id: 'evt-full',
        status: EventStatus.PUBLISHED,
        capacity: 5,
        capacityType: 'PARTICIPANTS',
        registrationForm: { fields: [] }
      });
      prisma.registration.findUnique.mockResolvedValue(null);
      prisma.registration.count.mockResolvedValue(5);

      await expect(service.create({ eventId: 'evt-full', answers: [] }, 'user-1')).rejects.toThrow(
        BadRequestException
      );
    });

    it('should reject missing required form field', async () => {
      prisma.event.findUnique.mockResolvedValue({
        id: 'evt-1',
        status: EventStatus.PUBLISHED,
        capacity: null,
        registrationForm: {
          fields: [
            {
              id: 'f-name',
              label: 'Full Name',
              fieldType: 'TEXT',
              isRequired: true
            }
          ]
        }
      });
      prisma.registration.findUnique.mockResolvedValue(null);

      await expect(service.create({ eventId: 'evt-1', answers: [] }, 'user-1')).rejects.toThrow(
        BadRequestException
      );
    });

    it('should reject field ID not belonging to the form', async () => {
      prisma.event.findUnique.mockResolvedValue({
        id: 'evt-1',
        status: EventStatus.PUBLISHED,
        capacity: null,
        registrationForm: { fields: [] }
      });
      prisma.registration.findUnique.mockResolvedValue(null);

      await expect(
        service.create(
          { eventId: 'evt-1', answers: [{ fieldId: 'fake-field', value: 'hello' }] },
          'user-1'
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject duplicate field answer submissions', async () => {
      prisma.event.findUnique.mockResolvedValue({
        id: 'evt-1',
        status: EventStatus.PUBLISHED,
        capacity: null,
        registrationForm: {
          fields: [{ id: 'f-1', label: 'College', fieldType: 'TEXT', isRequired: false }]
        }
      });
      prisma.registration.findUnique.mockResolvedValue(null);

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
      prisma.event.findUnique.mockResolvedValue({
        id: 'evt-1',
        status: EventStatus.PUBLISHED,
        capacity: null,
        registrationForm: {
          fields: [
            {
              id: 'f-year',
              label: 'Year',
              fieldType: 'DROPDOWN',
              isRequired: true,
              options: ['1st Year', '2nd Year', '3rd Year', '4th Year']
            }
          ]
        }
      });
      prisma.registration.findUnique.mockResolvedValue(null);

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
      prisma.registration.findUnique.mockResolvedValue({
        id: 'reg-1',
        userId: 'user-owner',
        status: RegistrationStatus.CONFIRMED,
        event: { id: 'evt-1', organizerId: 'org-1', status: EventStatus.PUBLISHED }
      });
      prisma.registration.update.mockResolvedValue({
        id: 'reg-1',
        status: RegistrationStatus.CANCELLED
      });

      const result = await service.cancel('reg-1', 'user-owner', UserRole.PARTICIPANT);
      expect(result.status).toBe(RegistrationStatus.CANCELLED);
    });

    it('should prevent non-owner from cancelling another user registration', async () => {
      prisma.registration.findUnique.mockResolvedValue({
        id: 'reg-1',
        userId: 'user-owner',
        status: RegistrationStatus.CONFIRMED,
        event: { id: 'evt-1', organizerId: 'org-1', status: EventStatus.PUBLISHED }
      });

      await expect(service.cancel('reg-1', 'user-attacker', UserRole.PARTICIPANT)).rejects.toThrow(
        ForbiddenException
      );
    });

    it('should reject cancelling an already cancelled registration', async () => {
      prisma.registration.findUnique.mockResolvedValue({
        id: 'reg-1',
        userId: 'user-owner',
        status: RegistrationStatus.CANCELLED,
        event: { id: 'evt-1', organizerId: 'org-1', status: EventStatus.PUBLISHED }
      });

      await expect(service.cancel('reg-1', 'user-owner', UserRole.PARTICIPANT)).rejects.toThrow(
        BadRequestException
      );
    });
  });
});
