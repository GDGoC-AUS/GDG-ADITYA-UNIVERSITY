import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as request from 'supertest';
import { UserRole } from '@prisma/client';
import { CheckinController } from './checkin.controller';
import { CheckinService } from './checkin.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { AuthService } from '../auth/auth.service';
import { PrismaService } from '../prisma/prisma.service';

describe('Phase 8 check-in HTTP authorization', () => {
  let app: INestApplication;
  const prisma = {
    event: { findUnique: jest.fn().mockResolvedValue({ id: 'event-a', organizerId: 'owner' }) },
    ticket: { findFirst: jest.fn().mockResolvedValue(null) }
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [CheckinController],
      providers: [
        CheckinService,
        AuthGuard,
        RolesGuard,
        { provide: PrismaService, useValue: prisma },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, fallback?: unknown) =>
              key === 'auth.cookieName' ? 'gdg_session' : fallback
            )
          }
        },
        {
          provide: AuthService,
          useValue: {
            validateSession: jest.fn().mockImplementation(async (token: string) => {
              const identities: Record<string, { id: string; role: UserRole }> = {
                participant: { id: 'participant', role: UserRole.PARTICIPANT },
                outsider: { id: 'other-owner', role: UserRole.ORGANIZER },
                owner: { id: 'owner', role: UserRole.ORGANIZER },
                admin: { id: 'admin', role: UserRole.SUPER_ADMIN }
              };
              return identities[token] || null;
            })
          }
        }
      ]
    }).compile();
    app = module.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  const path = '/events/event-a/checkin/validate';
  const payload = { ticketNumber: 'TKT-NOT-FOUND' };

  it('rejects unauthenticated and participant requests before accessing the event', async () => {
    await request(app.getHttpServer()).post(path).send(payload).expect(401);
    await request(app.getHttpServer())
      .post(path)
      .set('Authorization', 'Bearer participant')
      .send(payload)
      .expect(403);
    expect(prisma.event.findUnique).not.toHaveBeenCalled();
  });

  it('rejects an organizer of another event', async () => {
    await request(app.getHttpServer())
      .post(path)
      .set('Authorization', 'Bearer outsider')
      .send(payload)
      .expect(403);
  });

  it.each(['owner', 'admin'])(
    'allows the authorized %s to validate an event-scoped ticket',
    async (identity) => {
      const response = await request(app.getHttpServer())
        .post(path)
        .set('Authorization', `Bearer ${identity}`)
        .send(payload)
        .expect(201);
      expect(response.body.code).toBe('TICKET_NOT_FOUND');
      expect(prisma.ticket.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ registration: { eventId: 'event-a' } })
        })
      );
    }
  );
});
