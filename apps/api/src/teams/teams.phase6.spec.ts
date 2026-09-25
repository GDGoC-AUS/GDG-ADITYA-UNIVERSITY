import { Test } from '@nestjs/testing';
import { TeamsService } from './teams.service';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../auth/email.service';
import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { TeamMemberRole, InvitationStatus, UserRole } from '@gdg/types';

describe('TeamsService Phase 6 End-to-End Unit Suite', () => {
  let service: TeamsService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      $transaction: jest.fn().mockImplementation((fn: any) => fn(prisma)),
      $executeRaw: jest.fn().mockResolvedValue(1),
      team: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        delete: jest.fn(),
        count: jest.fn()
      },
      teamMember: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        delete: jest.fn()
      },
      teamInvitation: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn()
      },
      event: {
        findUnique: jest.fn()
      },
      user: {
        findUnique: jest.fn()
      }
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        TeamsService,
        { provide: PrismaService, useValue: prisma },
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
      prisma.event.findUnique.mockResolvedValue({
        id: 'evt-indiv',
        minTeamSize: null,
        maxTeamSize: null
      });

      await expect(
        service.create({ eventId: 'evt-indiv', name: 'Alpha' }, 'user-1')
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject team creation if team name already exists for event', async () => {
      prisma.event.findUnique.mockResolvedValue({
        id: 'evt-team',
        minTeamSize: 2,
        maxTeamSize: 4
      });
      prisma.team.findUnique.mockResolvedValue({ id: 'existing-team', name: 'Alpha' });

      await expect(
        service.create({ eventId: 'evt-team', name: 'Alpha' }, 'user-1')
      ).rejects.toThrow(ConflictException);
    });

    it('should reject team creation if user is already in a team for event', async () => {
      prisma.event.findUnique.mockResolvedValue({
        id: 'evt-team',
        minTeamSize: 2,
        maxTeamSize: 4
      });
      prisma.team.findUnique.mockResolvedValue(null);
      prisma.teamMember.findFirst.mockResolvedValue({ id: 'mem-1', userId: 'user-1' });

      await expect(service.create({ eventId: 'evt-team', name: 'Beta' }, 'user-1')).rejects.toThrow(
        BadRequestException
      );
    });

    it('should allow team members to view team details in findOne', async () => {
      prisma.team.findUnique.mockResolvedValue({
        id: 'team-1',
        name: 'Devs',
        event: { organizerId: 'org-1' },
        members: [{ userId: 'user-member', role: TeamMemberRole.MEMBER }]
      });

      const team = await service.findOne('team-1', 'user-member', UserRole.PARTICIPANT);
      expect(team.name).toBe('Devs');
    });

    it('should reject non-members from viewing team details', async () => {
      prisma.team.findUnique.mockResolvedValue({
        id: 'team-1',
        name: 'Devs',
        event: { organizerId: 'org-1' },
        members: [{ userId: 'user-member', role: TeamMemberRole.MEMBER }]
      });

      await expect(
        service.findOne('team-1', 'user-stranger', UserRole.PARTICIPANT)
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('Team Invitations & Membership Management', () => {
    it('should reject non-leader from sending team invitation', async () => {
      prisma.team.findUnique.mockResolvedValue({
        id: 'team-1',
        event: { maxTeamSize: 4 },
        members: [{ userId: 'user-member', role: TeamMemberRole.MEMBER }]
      });

      await expect(
        service.inviteMember(
          { teamId: 'team-1', recipientEmail: 'friend@email.com' },
          'user-member'
        )
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject invitation if recipient is already in another team for event', async () => {
      prisma.team.findUnique.mockResolvedValue({
        id: 'team-1',
        event: { id: 'evt-1', maxTeamSize: 4 },
        members: [{ userId: 'user-leader', role: TeamMemberRole.LEADER }]
      });
      prisma.user.findUnique.mockResolvedValue({ id: 'user-busy', email: 'busy@email.com' });
      prisma.teamMember.findFirst.mockResolvedValue({ id: 'mem-busy' });

      await expect(
        service.inviteMember({ teamId: 'team-1', recipientEmail: 'busy@email.com' }, 'user-leader')
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject non-recipient from responding to invitation', async () => {
      prisma.teamInvitation.findUnique.mockResolvedValue({
        id: 'inv-1',
        recipientId: 'user-intended',
        status: InvitationStatus.PENDING
      });

      await expect(service.respondToInvitation('inv-1', 'user-hacker', true)).rejects.toThrow(
        ForbiddenException
      );
    });

    it('should reject responding to an already accepted/declined invitation', async () => {
      prisma.teamInvitation.findUnique.mockResolvedValue({
        id: 'inv-1',
        recipientId: 'user-intended',
        status: InvitationStatus.ACCEPTED
      });

      await expect(service.respondToInvitation('inv-1', 'user-intended', true)).rejects.toThrow(
        BadRequestException
      );
    });
  });
});
