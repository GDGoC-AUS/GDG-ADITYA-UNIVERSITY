import { Test } from '@nestjs/testing';
import { TeamsService } from './teams.service';
import { PostgresService } from '../database/postgres.service';
import { EmailService } from '../auth/email.service';
import { UserRole } from '@gdg/types';

describe('TeamsService concurrency and authorization', () => {
  let service: TeamsService;
  let mockTx: jest.Mock;
  let mockSql: jest.Mock;
  let db: { sql: jest.Mock; withTransaction: jest.Mock };

  beforeEach(async () => {
    mockTx = jest.fn().mockResolvedValue([]);
    mockSql = jest.fn().mockResolvedValue([]);
    db = {
      sql: mockSql,
      withTransaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(mockTx))
    };

    const module = await Test.createTestingModule({
      providers: [
        TeamsService,
        { provide: PostgresService, useValue: db },
        {
          provide: EmailService,
          useValue: { sendTeamInvitation: jest.fn().mockResolvedValue(undefined) }
        }
      ]
    }).compile();
    service = module.get(TeamsService);
  });

  it('checks team capacity inside the locked transaction', async () => {
    mockTx
      .mockResolvedValueOnce([
        { id: 'event-1', minTeamSize: 1, maxTeamSize: 3, capacity: 1, capacityType: 'TEAMS' }
      ])
      .mockResolvedValueOnce([]) // advisory lock
      .mockResolvedValueOnce([]) // name check
      .mockResolvedValueOnce([]) // user team check
      .mockResolvedValueOnce([{ count: 0 }]) // team capacity count
      .mockResolvedValueOnce([{ id: 'team-1', name: 'Team One' }]) // insert team
      .mockResolvedValueOnce([]) // insert member
      .mockResolvedValueOnce([]); // loadTeamMembers

    const result = await service.create({ eventId: 'event-1', name: 'Team One' }, 'user-1');

    expect(result.id).toBe('team-1');
    expect(db.withTransaction).toHaveBeenCalledTimes(1);
    expect(mockTx).toHaveBeenCalledTimes(8);
  });

  it('rejects team creation at capacity without creating a team', async () => {
    mockTx
      .mockResolvedValueOnce([
        { id: 'event-1', minTeamSize: 1, maxTeamSize: 3, capacity: 1, capacityType: 'TEAMS' }
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ count: 1 }]);

    await expect(
      service.create({ eventId: 'event-1', name: 'Team Two' }, 'user-2')
    ).rejects.toThrow('Maximum team capacity');
    expect(mockTx).toHaveBeenCalledTimes(5);
  });

  it('rechecks invitation membership and size after taking the team lock', async () => {
    mockTx
      .mockResolvedValueOnce([
        {
          id: 'invitation-1',
          teamId: 'team-1',
          recipientId: 'user-2',
          status: 'PENDING',
          expiresAt: new Date(Date.now() + 60_000),
          eventId: 'event-1',
          maxTeamSize: 3
        }
      ])
      .mockResolvedValueOnce([]) // advisory lock
      .mockResolvedValueOnce([]) // existingMembership
      .mockResolvedValueOnce([{ count: 1 }]) // member count
      .mockResolvedValueOnce([]) // update invitation ACCEPTED
      .mockResolvedValueOnce([]) // insert team member
      .mockResolvedValueOnce([{ id: 'team-1', name: 'Team One' }]) // select team
      .mockResolvedValueOnce([]); // loadTeamMembers

    const result = await service.respondToInvitation('invitation-1', 'user-2', true);

    expect(result.id).toBe('team-1');
    expect(mockTx).toHaveBeenCalledTimes(8);
  });

  it('requires event ownership for event team listings', async () => {
    mockSql.mockResolvedValueOnce([{ organizerId: 'organizer-1' }]);

    await expect(
      service.findByEvent('event-1', 'other-user', UserRole.PARTICIPANT)
    ).rejects.toThrow('permission');
  });
});
