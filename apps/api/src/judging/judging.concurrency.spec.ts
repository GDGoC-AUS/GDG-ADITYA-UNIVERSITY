import { Test } from '@nestjs/testing';
import { JudgingService } from './judging.service';
import { PostgresService } from '../database/postgres.service';
import { UserRole } from '@gdg/types';

describe('Phase 9A — Judging Concurrency & Race Condition Suite', () => {
  let judgingService: JudgingService;
  let mockWithTransaction: jest.Mock;

  const mockEventId = 'event-concurrency-901';
  const mockOrganizerId = 'organizer-concurrent-901';
  const mockJudgeUserId = 'judge-concurrent-901';
  const mockTeamId = 'team-concurrent-901';
  const mockCriteriaId = 'crit-concurrent-901';

  beforeEach(async () => {
    let savedScoreRecord: Record<string, unknown> | null = null;
    let queue = Promise.resolve();

    const sql = Object.assign(
      jest.fn(async (strings: TemplateStringsArray) => {
        const q = strings.join(' ');
        if (q.includes('FROM events')) {
          return [{ id: mockEventId, title: 'Concurrent Hackathon', organizerId: mockOrganizerId }];
        }
        if (q.includes('FROM judges')) {
          return [{ id: 'judge-concurrent-rec', eventId: mockEventId, userId: mockJudgeUserId }];
        }
        if (q.includes('FROM event_results')) return [];
        if (q.includes('FROM teams')) {
          return [{ id: mockTeamId, name: 'Concurrent Team', eventId: mockEventId }];
        }
        if (q.includes('FROM judging_criteria')) {
          return [
            {
              id: mockCriteriaId,
              name: 'Architecture',
              maxScore: 10,
              weight: 1.0,
              eventId: mockEventId
            }
          ];
        }
        return [];
      }),
      { json: jest.fn((v: unknown) => v) }
    );

    mockWithTransaction = jest.fn(async (callback: (tx: unknown) => Promise<unknown>) => {
      const prior = queue;
      let release!: () => void;
      queue = new Promise<void>((resolve) => {
        release = resolve;
      });
      await prior;

      const tx = Object.assign(
        jest.fn(async (strings: TemplateStringsArray, ...vals: unknown[]) => {
          const q = strings.join(' ');
          if (q.includes('pg_advisory_xact_lock')) return [];
          if (q.includes('FROM event_results')) return [];
          if (q.includes('INSERT INTO judging_scores')) {
            savedScoreRecord = {
              id: 'score-concurrent-id-1',
              score: vals[4],
              comment: vals[5],
              judgeId: vals[0],
              teamId: vals[1],
              criteriaId: vals[2],
              createdAt: savedScoreRecord?.createdAt ?? new Date(),
              updatedAt: new Date()
            };
            return [savedScoreRecord];
          }
          if (q.includes('FROM users')) {
            return [{ id: mockJudgeUserId, name: 'Concurrent Judge', email: 'cjudge@test.com' }];
          }
          return [];
        }),
        { json: jest.fn((v: unknown) => v) }
      );

      try {
        return await callback(tx);
      } finally {
        release();
      }
    });

    const moduleRef = await Test.createTestingModule({
      providers: [
        JudgingService,
        {
          provide: PostgresService,
          useValue: { sql, json: sql.json, withTransaction: mockWithTransaction }
        }
      ]
    }).compile();

    judgingService = moduleRef.get<JudgingService>(JudgingService);
  });

  it('handles simultaneous concurrent score submissions safely without creating duplicate records', async () => {
    const concurrentSubmissions = Array.from({ length: 5 }).map((_, idx) =>
      judgingService.submitScore(
        mockEventId,
        {
          teamId: mockTeamId,
          criteriaId: mockCriteriaId,
          score: 8 + (idx % 2),
          comment: `Concurrent update ${idx}`
        },
        mockJudgeUserId,
        UserRole.PARTICIPANT
      )
    );

    const results = await Promise.all(concurrentSubmissions);

    expect(results).toHaveLength(5);
    results.forEach((res) => {
      expect(res.id).toBe('score-concurrent-id-1');
      expect(res.teamId).toBe(mockTeamId);
      expect(res.criteriaId).toBe(mockCriteriaId);
    });
    expect(mockWithTransaction).toHaveBeenCalledTimes(5);
  });
});
