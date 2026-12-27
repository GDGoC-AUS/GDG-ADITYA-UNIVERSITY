import { Test } from '@nestjs/testing';
import { JudgingService } from './judging.service';
import { PostgresService } from '../database/postgres.service';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException
} from '@nestjs/common';
import { UserRole } from '@gdg/types';

describe('Phase 9A — Judging & Results Unit & Authorization Suite', () => {
  let judgingService: JudgingService;
  let mockSql: jest.Mock & { json: jest.Mock };
  let mockTx: jest.Mock & { json: jest.Mock };

  const mockEventId = 'event-hackathon-2026';
  const mockOrganizerId = 'organizer-user-1';
  const mockAdminId = 'admin-user-1';
  const mockJudgeUserId = 'judge-user-1';
  const mockParticipantId = 'participant-user-1';
  const mockTeamId1 = 'team-alpha-1';
  const mockTeamId2 = 'team-beta-2';
  const mockCriteriaId1 = 'criteria-code-1';

  beforeEach(async () => {
    mockSql = Object.assign(jest.fn().mockResolvedValue([]), {
      json: jest.fn((v: unknown) => v)
    });
    mockTx = Object.assign(jest.fn().mockResolvedValue([]), {
      json: jest.fn((v: unknown) => v)
    });

    const db = {
      sql: mockSql,
      json: mockSql.json,
      withTransaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(mockTx))
    };

    const moduleRef = await Test.createTestingModule({
      providers: [JudgingService, { provide: PostgresService, useValue: db }]
    }).compile();

    judgingService = moduleRef.get<JudgingService>(JudgingService);
  });

  describe('1. Authorization & Access Control', () => {
    it('allows event organizer to manage judging', async () => {
      mockSql.mockResolvedValueOnce([
        { id: mockEventId, title: 'GDG Hackathon', organizerId: mockOrganizerId }
      ]);

      const res = await judgingService.assertCanManageEvent(
        mockEventId,
        mockOrganizerId,
        UserRole.ORGANIZER
      );
      expect(res.id).toBe(mockEventId);
    });

    it('allows admin to manage judging for any event', async () => {
      mockSql.mockResolvedValueOnce([
        { id: mockEventId, title: 'GDG Hackathon', organizerId: mockOrganizerId }
      ]);

      const res = await judgingService.assertCanManageEvent(
        mockEventId,
        mockAdminId,
        UserRole.SUPER_ADMIN
      );
      expect(res.id).toBe(mockEventId);
    });

    it('denies organizer of another event', async () => {
      mockSql.mockResolvedValueOnce([
        { id: mockEventId, title: 'GDG Hackathon', organizerId: mockOrganizerId }
      ]);

      await expect(
        judgingService.assertCanManageEvent(mockEventId, 'other-organizer', UserRole.ORGANIZER)
      ).rejects.toThrow(ForbiddenException);
    });

    it('denies unassigned participant from managing judging', async () => {
      mockSql.mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }]);
      await expect(
        judgingService.assertCanManageEvent(mockEventId, mockParticipantId, UserRole.PARTICIPANT)
      ).rejects.toThrow(ForbiddenException);
    });

    it('allows assigned judge to access judging functions', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([
          { id: 'judge-rec-1', eventId: mockEventId, userId: mockJudgeUserId }
        ]);

      const res = await judgingService.assertCanJudgeOrManageEvent(
        mockEventId,
        mockJudgeUserId,
        UserRole.PARTICIPANT
      );
      expect(res.isJudge).toBe(true);
    });

    it('denies user who is not an assigned judge or organizer', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([]);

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
    it('creates a valid judging criterion', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([]) // duplicate check
        .mockResolvedValueOnce([
          {
            id: mockCriteriaId1,
            eventId: mockEventId,
            name: 'Code Quality',
            description: 'Clean code & structure',
            maxScore: 10,
            weight: 1.5,
            sortOrder: 1
          }
        ])
        .mockResolvedValueOnce([]); // audit log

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
      expect(mockSql).toHaveBeenCalledTimes(4);
    });

    it('prevents duplicate criterion names within an event', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([{ id: 'existing-crit' }]);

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
      mockSql.mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }]);
      await expect(
        judgingService.createCriteria(
          mockEventId,
          { name: 'Test', maxScore: 0 },
          mockOrganizerId,
          UserRole.ORGANIZER
        )
      ).rejects.toThrow(BadRequestException);

      mockSql.mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }]);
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
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([
          { id: mockCriteriaId1, eventId: mockEventId, name: 'Code Quality' }
        ])
        .mockResolvedValueOnce([{ count: 3 }]);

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
    it('assigns a valid user as a judge', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([
          { id: mockJudgeUserId, name: 'Jane Doe', email: 'jane@example.com' }
        ])
        .mockResolvedValueOnce([]) // existing check
        .mockResolvedValueOnce([
          { id: 'judge-assigned-1', eventId: mockEventId, userId: mockJudgeUserId }
        ])
        .mockResolvedValueOnce([]); // audit log

      const res = await judgingService.assignJudge(
        mockEventId,
        { userId: mockJudgeUserId },
        mockOrganizerId,
        UserRole.ORGANIZER
      );

      expect(res.userId).toBe(mockJudgeUserId);
      expect(mockSql).toHaveBeenCalledTimes(5);
    });

    it('prevents duplicate judge assignment', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([{ id: mockJudgeUserId }])
        .mockResolvedValueOnce([{ id: 'existing-judge' }]);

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
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([]);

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
    it('submits a valid score by an assigned judge', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([{ id: 'judge-1', eventId: mockEventId, userId: mockJudgeUserId }])
        .mockResolvedValueOnce([]) // finalized check
        .mockResolvedValueOnce([{ id: mockTeamId1, name: 'Team Alpha', eventId: mockEventId }])
        .mockResolvedValueOnce([
          {
            id: mockCriteriaId1,
            eventId: mockEventId,
            name: 'Code Quality',
            maxScore: 10,
            weight: 1.0
          }
        ]);

      mockTx
        .mockResolvedValueOnce([]) // advisory lock
        .mockResolvedValueOnce([]) // finalized check inside tx
        .mockResolvedValueOnce([
          {
            id: 'score-1',
            judgeId: 'judge-1',
            teamId: mockTeamId1,
            criteriaId: mockCriteriaId1,
            score: 9.5,
            comment: 'Great clean structure',
            createdAt: new Date(),
            updatedAt: new Date()
          }
        ])
        .mockResolvedValueOnce([{ id: mockJudgeUserId, name: 'Judge One', email: 'j1@test.com' }])
        .mockResolvedValueOnce([]); // audit log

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
      expect(mockTx).toHaveBeenCalledTimes(5);
    });

    it('rejects cross-event team scoring', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([{ id: 'judge-1', eventId: mockEventId, userId: mockJudgeUserId }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          { id: 'other-event-team', name: 'Other Team', eventId: 'other-event-id' }
        ]);

      await expect(
        judgingService.submitScore(
          mockEventId,
          { teamId: 'other-event-team', criteriaId: mockCriteriaId1, score: 8 },
          mockJudgeUserId,
          UserRole.PARTICIPANT
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects cross-event criteria scoring', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([{ id: 'judge-1', eventId: mockEventId, userId: mockJudgeUserId }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: mockTeamId1, name: 'Team Alpha', eventId: mockEventId }])
        .mockResolvedValueOnce([
          { id: 'other-event-criteria', name: 'Other Crit', eventId: 'other-event-id' }
        ]);

      await expect(
        judgingService.submitScore(
          mockEventId,
          { teamId: mockTeamId1, criteriaId: 'other-event-criteria', score: 8 },
          mockJudgeUserId,
          UserRole.PARTICIPANT
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects score greater than criteria maxScore', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([{ id: 'judge-1', eventId: mockEventId, userId: mockJudgeUserId }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: mockTeamId1, name: 'Team Alpha', eventId: mockEventId }])
        .mockResolvedValueOnce([{ id: mockCriteriaId1, eventId: mockEventId, maxScore: 10 }]);

      await expect(
        judgingService.submitScore(
          mockEventId,
          { teamId: mockTeamId1, criteriaId: mockCriteriaId1, score: 15 },
          mockJudgeUserId,
          UserRole.PARTICIPANT
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects score submission after event results are finalized', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([{ id: 'judge-1', eventId: mockEventId, userId: mockJudgeUserId }])
        .mockResolvedValueOnce([{ id: 'res-final-1' }]);

      await expect(
        judgingService.submitScore(
          mockEventId,
          { teamId: mockTeamId1, criteriaId: mockCriteriaId1, score: 9 },
          mockJudgeUserId,
          UserRole.PARTICIPANT
        )
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('5. Leaderboard Aggregation & Results Finalization', () => {
    it('calculates leaderboard deterministically with weighted totals', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([]) // judge lookup
        .mockResolvedValueOnce([{ id: mockEventId, title: 'GDG Hackathon 2026' }])
        .mockResolvedValueOnce([]) // finalizedResults
        .mockResolvedValueOnce([
          { id: mockTeamId1, name: 'Team Alpha', description: 'Alpha Desc' },
          { id: mockTeamId2, name: 'Team Beta', description: 'Beta Desc' }
        ])
        .mockResolvedValueOnce([
          { id: 'crit-1', name: 'Innovation', maxScore: 10, weight: 2.0 },
          { id: 'crit-2', name: 'Presentation', maxScore: 10, weight: 1.0 }
        ])
        .mockResolvedValueOnce([
          { teamId: mockTeamId1, criteriaId: 'crit-1', score: 9 },
          { teamId: mockTeamId1, criteriaId: 'crit-2', score: 8 },
          { teamId: mockTeamId2, criteriaId: 'crit-1', score: 7 },
          { teamId: mockTeamId2, criteriaId: 'crit-2', score: 6 }
        ]);

      const res = await judgingService.getLeaderboard(
        mockEventId,
        mockOrganizerId,
        UserRole.ORGANIZER
      );

      expect(res.leaderboard).toHaveLength(2);
      expect(res.leaderboard[0].teamId).toBe(mockTeamId1);
      expect(res.leaderboard[0].rank).toBe(1);
      expect(res.leaderboard[0].weightedScore).toBe(26);
      expect(res.leaderboard[1].teamId).toBe(mockTeamId2);
      expect(res.leaderboard[1].rank).toBe(2);
      expect(res.leaderboard[1].weightedScore).toBe(20);
    });

    it('finalizes event results and makes them immutable', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }]) // assertCanManageEvent
        .mockResolvedValueOnce([]) // existing finalized check
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }]) // getLeaderboard -> assertCanJudgeOrManageEvent
        .mockResolvedValueOnce([]) // judge lookup
        .mockResolvedValueOnce([{ id: mockEventId, title: 'GDG Hackathon 2026' }])
        .mockResolvedValueOnce([]) // finalizedResults
        .mockResolvedValueOnce([{ id: mockTeamId1, name: 'Team Alpha', description: 'Alpha Desc' }])
        .mockResolvedValueOnce([{ id: 'crit-1', name: 'Innovation', maxScore: 10, weight: 1.0 }])
        .mockResolvedValueOnce([{ teamId: mockTeamId1, criteriaId: 'crit-1', score: 10 }]);

      mockTx
        .mockResolvedValueOnce([]) // checkInside
        .mockResolvedValueOnce([
          {
            id: 'er-1',
            rank: 1,
            teamId: mockTeamId1,
            totalScore: 10,
            weightedScore: 10,
            prize: '1st Place',
            remarks: 'Outstanding project',
            isFinalized: true,
            finalizedAt: new Date()
          }
        ])
        .mockResolvedValueOnce([]); // audit log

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
      expect(mockTx).toHaveBeenCalledTimes(3);
    });

    it('prevents duplicate finalization of event results', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([{ id: 'existing-result' }]);

      await expect(
        judgingService.finalizeResults(mockEventId, {}, mockOrganizerId, UserRole.ORGANIZER)
      ).rejects.toThrow(ConflictException);
    });
  });
});
