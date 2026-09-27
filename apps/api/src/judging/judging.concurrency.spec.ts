import { Test } from '@nestjs/testing';
import { JudgingService } from './judging.service';
import { PrismaService } from '../prisma/prisma.service';
import { UserRole } from '@prisma/client';

describe('Phase 9A — Judging Concurrency & Race Condition Suite', () => {
  let judgingService: JudgingService;
  let prisma: any;

  const mockEventId = 'event-concurrency-901';
  const mockOrganizerId = 'organizer-concurrent-901';
  const mockJudgeUserId = 'judge-concurrent-901';
  const mockTeamId = 'team-concurrent-901';
  const mockCriteriaId = 'crit-concurrent-901';

  beforeEach(async () => {
    let savedScoreRecord: any = null;
    let queue = Promise.resolve();

    prisma = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      $transaction: jest.fn().mockImplementation(async (callback: any) => {
        const tx = {
          $executeRaw: jest.fn().mockImplementation(async () => {
            const prior = queue;
            let release!: () => void;
            queue = new Promise<void>((resolve) => {
              release = resolve;
            });
            await prior;
            (tx as any).release = release;
          }),
          eventResult: {
            findFirst: jest.fn().mockResolvedValue(null)
          },
          judgingScore: {
            upsert: jest.fn().mockImplementation(async ({ create, update }: any) => {
              if (savedScoreRecord) {
                savedScoreRecord = {
                  ...savedScoreRecord,
                  score: update.score,
                  comment: update.comment,
                  updatedAt: new Date()
                };
              } else {
                savedScoreRecord = {
                  id: 'score-concurrent-id-1',
                  score: create.score,
                  comment: create.comment,
                  judgeId: create.judgeId,
                  teamId: create.teamId,
                  criteriaId: create.criteriaId,
                  userId: create.userId,
                  createdAt: new Date(),
                  updatedAt: new Date(),
                  judge: {
                    user: { id: create.userId, name: 'Concurrent Judge', email: 'cjudge@test.com' }
                  },
                  team: { id: create.teamId, name: 'Concurrent Team' },
                  criteria: {
                    id: create.criteriaId,
                    name: 'Architecture',
                    maxScore: 10,
                    weight: 1.0
                  }
                };
              }
              return savedScoreRecord;
            })
          },
          auditLog: {
            create: jest.fn().mockResolvedValue({ id: 'audit-concurrent-1' })
          }
        };

        try {
          const result = await callback(tx);
          return result;
        } finally {
          if ((tx as any).release) {
            (tx as any).release();
          }
        }
      }),
      event: {
        findUnique: jest.fn().mockResolvedValue({
          id: mockEventId,
          title: 'Concurrent Hackathon',
          organizerId: mockOrganizerId
        })
      },
      judge: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'judge-concurrent-rec',
          eventId: mockEventId,
          userId: mockJudgeUserId
        })
      },
      team: {
        findUnique: jest.fn().mockResolvedValue({
          id: mockTeamId,
          name: 'Concurrent Team',
          eventId: mockEventId
        })
      },
      judgingCriteria: {
        findUnique: jest.fn().mockResolvedValue({
          id: mockCriteriaId,
          name: 'Architecture',
          maxScore: 10,
          weight: 1.0,
          eventId: mockEventId
        })
      },
      eventResult: {
        findFirst: jest.fn().mockResolvedValue(null)
      },
      auditLog: {
        create: jest.fn().mockResolvedValue({ id: 'audit-log-1' })
      }
    };

    const moduleRef = await Test.createTestingModule({
      providers: [JudgingService, { provide: PrismaService, useValue: prisma }]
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
    expect(prisma.$transaction).toHaveBeenCalledTimes(5);
  });
});
