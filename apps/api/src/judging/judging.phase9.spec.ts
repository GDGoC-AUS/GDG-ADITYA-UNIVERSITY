import { Test } from '@nestjs/testing';
import { JudgingService } from './judging.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException
} from '@nestjs/common';
import { UserRole } from '@prisma/client';

describe('Phase 9A — Judging & Results Unit & Authorization Suite', () => {
  let judgingService: JudgingService;
  let prisma: any;

  const mockEventId = 'event-hackathon-2026';
  const mockOrganizerId = 'organizer-user-1';
  const mockAdminId = 'admin-user-1';
  const mockJudgeUserId = 'judge-user-1';
  const mockOtherJudgeUserId = 'judge-user-2';
  const mockParticipantId = 'participant-user-1';
  const mockTeamId1 = 'team-alpha-1';
  const mockTeamId2 = 'team-beta-2';
  const mockCriteriaId1 = 'criteria-code-1';

  beforeEach(async () => {
    prisma = {
      $transaction: jest.fn().mockImplementation((fn: any) => {
        if (Array.isArray(fn)) {
          return Promise.all(fn);
        }
        return fn(prisma);
      }),
      $executeRaw: jest.fn().mockResolvedValue(1),
      event: {
        findUnique: jest.fn()
      },
      user: {
        findUnique: jest.fn()
      },
      team: {
        findUnique: jest.fn(),
        findMany: jest.fn()
      },
      judgingCriteria: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        count: jest.fn()
      },
      judge: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        delete: jest.fn()
      },
      judgingScore: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        upsert: jest.fn(),
        count: jest.fn()
      },
      eventResult: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn()
      },
      auditLog: {
        create: jest.fn()
      }
    };

    const moduleRef = await Test.createTestingModule({
      providers: [JudgingService, { provide: PrismaService, useValue: prisma }]
    }).compile();

    judgingService = moduleRef.get<JudgingService>(JudgingService);
  });

  describe('1. Authorization & Access Control', () => {
    it('allows event organizer to manage judging', async () => {
      prisma.event.findUnique.mockResolvedValue({
        id: mockEventId,
        title: 'GDG Hackathon',
        organizerId: mockOrganizerId
      });

      const res = await judgingService.assertCanManageEvent(
        mockEventId,
        mockOrganizerId,
        UserRole.ORGANIZER
      );
      expect(res.id).toBe(mockEventId);
    });

    it('allows admin to manage judging for any event', async () => {
      prisma.event.findUnique.mockResolvedValue({
        id: mockEventId,
        title: 'GDG Hackathon',
        organizerId: mockOrganizerId
      });

      const res = await judgingService.assertCanManageEvent(
        mockEventId,
        mockAdminId,
        UserRole.SUPER_ADMIN
      );
      expect(res.id).toBe(mockEventId);
    });

    it('denies organizer of another event', async () => {
      prisma.event.findUnique.mockResolvedValue({
        id: mockEventId,
        title: 'GDG Hackathon',
        organizerId: mockOrganizerId
      });

      await expect(
        judgingService.assertCanManageEvent(mockEventId, 'other-organizer', UserRole.ORGANIZER)
      ).rejects.toThrow(ForbiddenException);
    });

    it('denies unassigned participant from managing judging', async () => {
      prisma.event.findUnique.mockResolvedValue({
        id: mockEventId,
        organizerId: mockOrganizerId
      });
      await expect(
        judgingService.assertCanManageEvent(mockEventId, mockParticipantId, UserRole.PARTICIPANT)
      ).rejects.toThrow(ForbiddenException);
    });

    it('allows assigned judge to access judging functions', async () => {
      prisma.event.findUnique.mockResolvedValue({
        id: mockEventId,
        organizerId: mockOrganizerId
      });
      prisma.judge.findUnique.mockResolvedValue({
        id: 'judge-rec-1',
        eventId: mockEventId,
        userId: mockJudgeUserId
      });

      const res = await judgingService.assertCanJudgeOrManageEvent(
        mockEventId,
        mockJudgeUserId,
        UserRole.PARTICIPANT
      );
      expect(res.isJudge).toBe(true);
    });

    it('denies user who is not an assigned judge or organizer', async () => {
      prisma.event.findUnique.mockResolvedValue({
        id: mockEventId,
        organizerId: mockOrganizerId
      });
      prisma.judge.findUnique.mockResolvedValue(null);

      await expect(
        judgingService.assertCanJudgeOrManageEvent(
          mockEventId,
          mockParticipantId,
          UserRole.PARTICIPANT
        )
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('2. Criteria Management', () => {
    beforeEach(() => {
      prisma.event.findUnique.mockResolvedValue({
        id: mockEventId,
        organizerId: mockOrganizerId
      });
    });

    it('creates a valid judging criterion', async () => {
      prisma.judgingCriteria.findUnique.mockResolvedValue(null);
      prisma.judgingCriteria.create.mockResolvedValue({
        id: mockCriteriaId1,
        eventId: mockEventId,
        name: 'Code Quality',
        description: 'Clean code & structure',
        maxScore: 10,
        weight: 1.5,
        sortOrder: 1
      });

      const res = await judgingService.createCriteria(
        mockEventId,
        {
          name: 'Code Quality',
          description: 'Clean code & structure',
          maxScore: 10,
          weight: 1.5,
          sortOrder: 1
        },
        mockOrganizerId,
        UserRole.ORGANIZER
      );

      expect(res.name).toBe('Code Quality');
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: 'JUDGING_CRITERIA_CREATED' })
        })
      );
    });

    it('prevents duplicate criterion names within an event', async () => {
      prisma.judgingCriteria.findUnique.mockResolvedValue({
        id: 'existing-crit',
        name: 'Code Quality'
      });

      await expect(
        judgingService.createCriteria(
          mockEventId,
          { name: 'Code Quality' },
          mockOrganizerId,
          UserRole.ORGANIZER
        )
      ).rejects.toThrow(ConflictException);
    });

    it('rejects invalid maxScore <= 0 or weight <= 0', async () => {
      await expect(
        judgingService.createCriteria(
          mockEventId,
          { name: 'Test', maxScore: 0 },
          mockOrganizerId,
          UserRole.ORGANIZER
        )
      ).rejects.toThrow(BadRequestException);

      await expect(
        judgingService.createCriteria(
          mockEventId,
          { name: 'Test', weight: -1 },
          mockOrganizerId,
          UserRole.ORGANIZER
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('prevents deletion of criteria with submitted scores', async () => {
      prisma.judgingCriteria.findUnique.mockResolvedValue({
        id: mockCriteriaId1,
        eventId: mockEventId,
        name: 'Code Quality'
      });
      prisma.judgingScore.count.mockResolvedValue(3);

      await expect(
        judgingService.deleteCriteria(
          mockEventId,
          mockCriteriaId1,
          mockOrganizerId,
          UserRole.ORGANIZER
        )
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('3. Judges Assignment', () => {
    beforeEach(() => {
      prisma.event.findUnique.mockResolvedValue({
        id: mockEventId,
        organizerId: mockOrganizerId
      });
    });

    it('assigns a valid user as a judge', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: mockJudgeUserId,
        name: 'Jane Doe',
        email: 'jane@example.com'
      });
      prisma.judge.findUnique.mockResolvedValue(null);
      prisma.judge.create.mockResolvedValue({
        id: 'judge-assigned-1',
        eventId: mockEventId,
        userId: mockJudgeUserId,
        user: { id: mockJudgeUserId, name: 'Jane Doe', email: 'jane@example.com' }
      });

      const res = await judgingService.assignJudge(
        mockEventId,
        { userId: mockJudgeUserId },
        mockOrganizerId,
        UserRole.ORGANIZER
      );

      expect(res.userId).toBe(mockJudgeUserId);
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: 'JUDGE_ASSIGNED' })
        })
      );
    });

    it('prevents duplicate judge assignment', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: mockJudgeUserId });
      prisma.judge.findUnique.mockResolvedValue({ id: 'existing-judge' });

      await expect(
        judgingService.assignJudge(
          mockEventId,
          { userId: mockJudgeUserId },
          mockOrganizerId,
          UserRole.ORGANIZER
        )
      ).rejects.toThrow(ConflictException);
    });

    it('throws NotFoundException if assigned user does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        judgingService.assignJudge(
          mockEventId,
          { userId: 'non-existent-user' },
          mockOrganizerId,
          UserRole.ORGANIZER
        )
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('4. Score Submission & Validation', () => {
    beforeEach(() => {
      prisma.event.findUnique.mockResolvedValue({
        id: mockEventId,
        organizerId: mockOrganizerId
      });
      prisma.eventResult.findFirst.mockResolvedValue(null);
    });

    it('submits a valid score by an assigned judge', async () => {
      prisma.judge.findUnique.mockResolvedValue({
        id: 'judge-1',
        eventId: mockEventId,
        userId: mockJudgeUserId
      });
      prisma.team.findUnique.mockResolvedValue({
        id: mockTeamId1,
        name: 'Team Alpha',
        eventId: mockEventId
      });
      prisma.judgingCriteria.findUnique.mockResolvedValue({
        id: mockCriteriaId1,
        eventId: mockEventId,
        name: 'Code Quality',
        maxScore: 10,
        weight: 1.0
      });
      prisma.judgingScore.upsert.mockResolvedValue({
        id: 'score-1',
        judgeId: 'judge-1',
        teamId: mockTeamId1,
        criteriaId: mockCriteriaId1,
        score: 9.5,
        comment: 'Great clean structure',
        createdAt: new Date(),
        updatedAt: new Date(),
        judge: { user: { id: mockJudgeUserId, name: 'Judge One', email: 'j1@test.com' } },
        team: { id: mockTeamId1, name: 'Team Alpha' },
        criteria: { id: mockCriteriaId1, name: 'Code Quality', maxScore: 10, weight: 1.0 }
      });

      const res = await judgingService.submitScore(
        mockEventId,
        {
          teamId: mockTeamId1,
          criteriaId: mockCriteriaId1,
          score: 9.5,
          comment: 'Great clean structure'
        },
        mockJudgeUserId,
        UserRole.PARTICIPANT
      );

      expect(res.score).toBe(9.5);
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: 'JUDGING_SCORE_SUBMITTED' })
        })
      );
    });

    it('rejects cross-event team scoring', async () => {
      prisma.judge.findUnique.mockResolvedValue({
        id: 'judge-1',
        eventId: mockEventId,
        userId: mockJudgeUserId
      });
      prisma.team.findUnique.mockResolvedValue({
        id: 'other-event-team',
        name: 'Other Team',
        eventId: 'other-event-id'
      });

      await expect(
        judgingService.submitScore(
          mockEventId,
          {
            teamId: 'other-event-team',
            criteriaId: mockCriteriaId1,
            score: 8
          },
          mockJudgeUserId,
          UserRole.PARTICIPANT
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects cross-event criteria scoring', async () => {
      prisma.judge.findUnique.mockResolvedValue({
        id: 'judge-1',
        eventId: mockEventId,
        userId: mockJudgeUserId
      });
      prisma.team.findUnique.mockResolvedValue({
        id: mockTeamId1,
        name: 'Team Alpha',
        eventId: mockEventId
      });
      prisma.judgingCriteria.findUnique.mockResolvedValue({
        id: 'other-event-criteria',
        name: 'Other Crit',
        eventId: 'other-event-id'
      });

      await expect(
        judgingService.submitScore(
          mockEventId,
          {
            teamId: mockTeamId1,
            criteriaId: 'other-event-criteria',
            score: 8
          },
          mockJudgeUserId,
          UserRole.PARTICIPANT
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects score greater than criteria maxScore', async () => {
      prisma.judge.findUnique.mockResolvedValue({
        id: 'judge-1',
        eventId: mockEventId,
        userId: mockJudgeUserId
      });
      prisma.team.findUnique.mockResolvedValue({
        id: mockTeamId1,
        name: 'Team Alpha',
        eventId: mockEventId
      });
      prisma.judgingCriteria.findUnique.mockResolvedValue({
        id: mockCriteriaId1,
        eventId: mockEventId,
        maxScore: 10
      });

      await expect(
        judgingService.submitScore(
          mockEventId,
          {
            teamId: mockTeamId1,
            criteriaId: mockCriteriaId1,
            score: 15 // Exceeds maxScore 10
          },
          mockJudgeUserId,
          UserRole.PARTICIPANT
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects score submission after event results are finalized', async () => {
      prisma.judge.findUnique.mockResolvedValue({
        id: 'judge-1',
        eventId: mockEventId,
        userId: mockJudgeUserId
      });
      prisma.eventResult.findFirst.mockResolvedValue({
        id: 'res-final-1',
        isFinalized: true
      });

      await expect(
        judgingService.submitScore(
          mockEventId,
          {
            teamId: mockTeamId1,
            criteriaId: mockCriteriaId1,
            score: 9
          },
          mockJudgeUserId,
          UserRole.PARTICIPANT
        )
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('5. Leaderboard Aggregation & Results Finalization', () => {
    beforeEach(() => {
      prisma.event.findUnique.mockResolvedValue({
        id: mockEventId,
        title: 'GDG Hackathon 2026',
        organizerId: mockOrganizerId
      });
    });

    it('calculates leaderboard deterministically with weighted totals', async () => {
      prisma.eventResult.findMany.mockResolvedValue([]);
      prisma.team.findMany.mockResolvedValue([
        { id: mockTeamId1, name: 'Team Alpha', description: 'Alpha Desc' },
        { id: mockTeamId2, name: 'Team Beta', description: 'Beta Desc' }
      ]);
      prisma.judgingCriteria.findMany.mockResolvedValue([
        { id: 'crit-1', name: 'Innovation', maxScore: 10, weight: 2.0 },
        { id: 'crit-2', name: 'Presentation', maxScore: 10, weight: 1.0 }
      ]);
      prisma.judgingScore.findMany.mockResolvedValue([
        // Team Alpha scores
        { teamId: mockTeamId1, criteriaId: 'crit-1', score: 9, criteria: { weight: 2.0 } },
        { teamId: mockTeamId1, criteriaId: 'crit-2', score: 8, criteria: { weight: 1.0 } },
        // Team Beta scores
        { teamId: mockTeamId2, criteriaId: 'crit-1', score: 7, criteria: { weight: 2.0 } },
        { teamId: mockTeamId2, criteriaId: 'crit-2', score: 6, criteria: { weight: 1.0 } }
      ]);

      const res = await judgingService.getLeaderboard(
        mockEventId,
        mockOrganizerId,
        UserRole.ORGANIZER
      );

      expect(res.leaderboard).toHaveLength(2);
      expect(res.leaderboard[0].teamId).toBe(mockTeamId1);
      expect(res.leaderboard[0].rank).toBe(1);
      // Team Alpha: Innovation avg 9 * 2 = 18, Presentation avg 8 * 1 = 8. Weighted = 26.
      expect(res.leaderboard[0].weightedScore).toBe(26);
      expect(res.leaderboard[1].teamId).toBe(mockTeamId2);
      expect(res.leaderboard[1].rank).toBe(2);
      // Team Beta: Innovation avg 7 * 2 = 14, Presentation avg 6 * 1 = 6. Weighted = 20.
      expect(res.leaderboard[1].weightedScore).toBe(20);
    });

    it('finalizes event results and makes them immutable', async () => {
      prisma.eventResult.findFirst.mockResolvedValue(null);
      prisma.eventResult.findMany.mockResolvedValue([]);
      prisma.team.findMany.mockResolvedValue([
        { id: mockTeamId1, name: 'Team Alpha', description: 'Alpha Desc' }
      ]);
      prisma.judgingCriteria.findMany.mockResolvedValue([
        { id: 'crit-1', name: 'Innovation', maxScore: 10, weight: 1.0 }
      ]);
      prisma.judgingScore.findMany.mockResolvedValue([
        { teamId: mockTeamId1, criteriaId: 'crit-1', score: 10, criteria: { weight: 1.0 } }
      ]);
      prisma.eventResult.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 'er-1', ...data, team: { id: mockTeamId1, name: 'Team Alpha' } })
      );

      const res = await judgingService.finalizeResults(
        mockEventId,
        {
          overrides: [{ teamId: mockTeamId1, prize: '1st Place', remarks: 'Outstanding project' }]
        },
        mockOrganizerId,
        UserRole.ORGANIZER
      );

      expect(res.success).toBe(true);
      expect(res.results[0].rank).toBe(1);
      expect(res.results[0].prize).toBe('1st Place');
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: 'EVENT_RESULTS_FINALIZED' })
        })
      );
    });

    it('prevents duplicate finalization of event results', async () => {
      prisma.eventResult.findFirst.mockResolvedValue({
        id: 'existing-result',
        isFinalized: true
      });

      await expect(
        judgingService.finalizeResults(mockEventId, {}, mockOrganizerId, UserRole.ORGANIZER)
      ).rejects.toThrow(ConflictException);
    });
  });
});
