import { Test } from '@nestjs/testing';
import { TeamsService } from './teams.service';
import { PostgresService } from '../database/postgres.service';
import { EmailService } from '../auth/email.service';
import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { TeamMemberRole, InvitationStatus, UserRole } from '@gdg/types';

describe('TeamsService Phase 6 End-to-End Unit Suite', () => {
  let service: TeamsService;
  let mockTx: jest.Mock;
  let mockSql: jest.Mock;

  beforeEach(async () => {
    mockTx = jest.fn().mockResolvedValue([]);
    mockSql = jest.fn().mockResolvedValue([]);

    const moduleRef = await Test.createTestingModule({
      providers: [
        TeamsService,
        {
          provide: PostgresService,
          useValue: {
            sql: mockSql,
            withTransaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(mockTx))
          }
        },
        {
          provide: EmailService,
          useValue: { sendTeamInvitation: jest.fn().mockResolvedValue(undefined) }
        }
      ]
    }).compile();

    service = moduleRef.get<TeamsService>(TeamsService);
  });

  describe('Team Creation & Member Authorization', () => {
    it('should reject team creation if event does not support team registration', async () => {
      mockTx.mockResolvedValueOnce([
        { id: 'evt-indiv', minTeamSize: null, maxTeamSize: null }
      ]);

      await expect(
        service.create({ eventId: 'evt-indiv', name: 'Alpha' }, 'user-1')
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject team creation if team name already exists for event', async () => {
      mockTx
        .mockResolvedValueOnce([{ id: 'evt-team', minTeamSize: 2, maxTeamSize: 4 }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 'existing-team' }]);

      await expect(
        service.create({ eventId: 'evt-team', name: 'Alpha' }, 'user-1')
      ).rejects.toThrow(ConflictException);
    });

    it('should reject team creation if user is already in a team for event', async () => {
      mockTx
        .mockResolvedValueOnce([{ id: 'evt-team', minTeamSize: 2, maxTeamSize: 4 }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 'mem-1' }]);

      await expect(service.create({ eventId: 'evt-team', name: 'Beta' }, 'user-1')).rejects.toThrow(
        BadRequestException
      );
    });

    it('should allow team members to view team details in findOne', async () => {
      mockSql
        .mockResolvedValueOnce([
          { id: 'team-1', name: 'Devs', eventId: 'evt-1', event__organizerId: 'org-1' }
        ])
        .mockResolvedValueOnce([{ userId: 'user-member', role: TeamMemberRole.MEMBER }]);

      const team = await service.findOne('team-1', 'user-member', UserRole.PARTICIPANT);
      expect(team.name).toBe('Devs');
    });

    it('should reject non-members from viewing team details', async () => {
      mockSql
        .mockResolvedValueOnce([
          { id: 'team-1', name: 'Devs', eventId: 'evt-1', event__organizerId: 'org-1' }
        ])
        .mockResolvedValueOnce([{ userId: 'user-member', role: TeamMemberRole.MEMBER }]);

      await expect(
        service.findOne('team-1', 'user-stranger', UserRole.PARTICIPANT)
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('Team Invitations & Membership Management', () => {
    it('should reject non-leader from sending team invitation', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: 'team-1', eventId: 'evt-1', maxTeamSize: 4 }])
        .mockResolvedValueOnce([{ userId: 'user-member', role: TeamMemberRole.MEMBER }]);

      await expect(
        service.inviteMember(
          { teamId: 'team-1', recipientEmail: 'friend@email.com' },
          'user-member'
        )
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject invitation if recipient is already in another team for event', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: 'team-1', eventId: 'evt-1', maxTeamSize: 4 }])
        .mockResolvedValueOnce([{ userId: 'user-leader', role: TeamMemberRole.LEADER }])
        .mockResolvedValueOnce([{ id: 'user-busy', name: 'Busy', email: 'busy@email.com' }])
        .mockResolvedValueOnce([{ id: 'mem-busy' }]);

      await expect(
        service.inviteMember({ teamId: 'team-1', recipientEmail: 'busy@email.com' }, 'user-leader')
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject non-recipient from responding to invitation', async () => {
      mockTx.mockResolvedValueOnce([
        { id: 'inv-1', recipientId: 'user-intended', status: InvitationStatus.PENDING }
      ]);

      await expect(service.respondToInvitation('inv-1', 'user-hacker', true)).rejects.toThrow(
        ForbiddenException
      );
    });

    it('should reject responding to an already accepted/declined invitation', async () => {
      mockTx.mockResolvedValueOnce([
        { id: 'inv-1', recipientId: 'user-intended', status: InvitationStatus.ACCEPTED }
      ]);

      await expect(service.respondToInvitation('inv-1', 'user-intended', true)).rejects.toThrow(
        BadRequestException
      );
    });
  });
});
