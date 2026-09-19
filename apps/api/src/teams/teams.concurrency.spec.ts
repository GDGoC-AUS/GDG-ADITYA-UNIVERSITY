import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { TeamsService } from './teams.service';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../auth/email.service';
import { UserRole } from '@gdg/types';

describe('TeamsService concurrency and authorization', () => {
  let service: TeamsService;
  let tx: {
    event: { findUnique: jest.Mock };
    team: { findUnique: jest.Mock; count: jest.Mock; create: jest.Mock };
    teamMember: { findFirst: jest.Mock; create: jest.Mock };
    teamInvitation: { findUnique: jest.Mock; update: jest.Mock };
    $executeRaw: jest.Mock;
  };
  let prisma: {
    $transaction: jest.Mock;
    event: { findUnique: jest.Mock };
    teamInvitation: { findUnique: jest.Mock };
  };

  beforeEach(async () => {
    tx = {
      event: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'event-1',
          minTeamSize: 1,
          maxTeamSize: 3,
          capacity: 1,
          capacityType: 'TEAMS',
          status: 'PUBLISHED'
        })
      },
      team: {
        findUnique: jest
          .fn()
          .mockImplementation((args: { where: { id?: string } }) =>
            Promise.resolve(args.where.id ? { id: 'team-1', members: [] } : null)
          ),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockResolvedValue({ id: 'team-1' })
      },
      teamMember: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'member-1' })
      },
      teamInvitation: {
        findUnique: jest.fn(),
        update: jest.fn().mockResolvedValue({})
      },
      $executeRaw: jest.fn().mockResolvedValue(1)
    };
    const email = { sendTeamInvitation: jest.fn().mockResolvedValue(undefined) };
    prisma = {
      $transaction: jest
        .fn()
        .mockImplementation(async (callback: (client: unknown) => unknown) => callback(tx)),
      event: { findUnique: jest.fn() },
      teamInvitation: { findUnique: jest.fn() }
    };

    const module = await Test.createTestingModule({
      providers: [
        TeamsService,
        { provide: PrismaService, useValue: prisma },
        { provide: EmailService, useValue: email }
      ]
    }).compile();
    service = module.get(TeamsService);
  });

  it('checks team capacity inside the locked serializable transaction', async () => {
    await service.create({ eventId: 'event-1', name: 'Team One' }, 'user-1');

    expect(prisma.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({
        isolationLevel: (Prisma as any)?.TransactionIsolationLevel?.Serializable ?? 'Serializable'
      })
    );
    expect(tx.$executeRaw).toHaveBeenCalled();
    expect(tx.team.count).toHaveBeenCalledWith({ where: { eventId: 'event-1' } });
  });

  it('rejects team creation at capacity without creating a team', async () => {
    tx.team.count.mockResolvedValue(1);

    await expect(
      service.create({ eventId: 'event-1', name: 'Team Two' }, 'user-2')
    ).rejects.toThrow('Maximum team capacity');
    expect(tx.team.create).not.toHaveBeenCalled();
  });

  it('rechecks invitation membership and size after taking the team lock', async () => {
    const invitation = {
      id: 'invitation-1',
      teamId: 'team-1',
      recipientId: 'user-2',
      status: 'PENDING',
      expiresAt: new Date(Date.now() + 60_000),
      team: { event: { id: 'event-1', maxTeamSize: 3 }, members: [] }
    };
    prisma.teamInvitation.findUnique.mockResolvedValue(invitation);
    tx.teamInvitation.findUnique.mockResolvedValue(invitation);
    tx.team.findUnique.mockResolvedValue({ id: 'team-1', members: [] });

    await service.respondToInvitation('invitation-1', 'user-2', true);

    expect(tx.$executeRaw).toHaveBeenCalled();
    expect(tx.teamInvitation.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'ACCEPTED' }) })
    );
    expect(tx.teamMember.create).toHaveBeenCalled();
  });

  it('requires event ownership for event team listings', async () => {
    prisma.event.findUnique.mockResolvedValue({ organizerId: 'organizer-1' });

    await expect(
      service.findByEvent('event-1', 'other-user', UserRole.PARTICIPANT)
    ).rejects.toThrow('permission');
  });
});
