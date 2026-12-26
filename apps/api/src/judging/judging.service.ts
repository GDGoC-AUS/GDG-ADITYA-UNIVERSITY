import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  Logger,
  Optional
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UserRole, NotificationCategory } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import {
  CreateJudgingCriteriaDto,
  UpdateJudgingCriteriaDto,
  AssignJudgeDto,
  SubmitJudgingScoreDto,
  FinalizeResultsDto
} from './dto/judging.dto';

@Injectable()
export class JudgingService {
  private readonly logger = new Logger(JudgingService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly notificationsService?: NotificationsService
  ) {}

  /**
   * Helper to verify if user has permission to manage judging for an event (ADMIN or Event ORGANIZER).
   */
  async assertCanManageEvent(eventId: string, userId: string, userRole: UserRole): Promise<any> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: {
        id: true,
        title: true,
        slug: true,
        organizerId: true,
        status: true
      }
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    if (
      userRole !== UserRole.SUPER_ADMIN &&
      (userRole !== UserRole.ORGANIZER || event.organizerId !== userId)
    ) {
      throw new ForbiddenException('You do not have permission to manage judging for this event');
    }

    return event;
  }

  /**
   * Helper to verify if user can judge or view judging data for an event.
   * Allowed if user is ADMIN, Event ORGANIZER, or assigned Judge for the event.
   */
  async assertCanJudgeOrManageEvent(
    eventId: string,
    userId: string,
    userRole: UserRole
  ): Promise<{ event: any; isJudge: boolean; judge: any }> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: {
        id: true,
        title: true,
        slug: true,
        organizerId: true,
        status: true
      }
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    if (
      userRole === UserRole.SUPER_ADMIN ||
      (userRole === UserRole.ORGANIZER && event.organizerId === userId)
    ) {
      const judge = await this.prisma.judge.findUnique({
        where: { eventId_userId: { eventId, userId } }
      });
      return { event, isJudge: Boolean(judge), judge };
    }

    // Check if assigned as a Judge
    const judge = await this.prisma.judge.findUnique({
      where: { eventId_userId: { eventId, userId } }
    });

    if (!judge) {
      throw new ForbiddenException(
        'You do not have permission to judge or view scores for this event'
      );
    }

    return { event, isJudge: true, judge };
  }

  // ===========================================================================
  // CRITERIA MANAGEMENT
  // ===========================================================================

  async createCriteria(
    eventId: string,
    dto: CreateJudgingCriteriaDto,
    userId: string,
    userRole: UserRole
  ): Promise<any> {
    await this.assertCanManageEvent(eventId, userId, userRole);

    const { name, description, maxScore = 10, weight = 1.0, sortOrder = 0 } = dto;

    if (maxScore <= 0) {
      throw new BadRequestException('maxScore must be greater than 0');
    }
    if (weight <= 0) {
      throw new BadRequestException('weight must be greater than 0');
    }

    const existing = await this.prisma.judgingCriteria.findUnique({
      where: {
        eventId_name: {
          eventId,
          name: name.trim()
        }
      }
    });

    if (existing) {
      throw new ConflictException('A criterion with this name already exists for this event');
    }

    const criteria = await this.prisma.judgingCriteria.create({
      data: {
        eventId,
        name: name.trim(),
        description: description?.trim() || null,
        maxScore,
        weight,
        sortOrder
      }
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'JUDGING_CRITERIA_CREATED',
        entityType: 'JudgingCriteria',
        entityId: criteria.id,
        userId,
        metadata: {
          eventId,
          name: criteria.name,
          maxScore: criteria.maxScore,
          weight: Number(criteria.weight)
        }
      }
    });

    return criteria;
  }

  async getCriteria(eventId: string, userId: string, userRole: UserRole): Promise<any> {
    await this.assertCanJudgeOrManageEvent(eventId, userId, userRole);

    return this.prisma.judgingCriteria.findMany({
      where: { eventId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
    });
  }

  async updateCriteria(
    eventId: string,
    criteriaId: string,
    dto: UpdateJudgingCriteriaDto,
    userId: string,
    userRole: UserRole
  ): Promise<any> {
    await this.assertCanManageEvent(eventId, userId, userRole);

    const criteria = await this.prisma.judgingCriteria.findUnique({
      where: { id: criteriaId }
    });

    if (!criteria || criteria.eventId !== eventId) {
      throw new NotFoundException('Judging criteria not found for this event');
    }

    if (dto.maxScore !== undefined && dto.maxScore <= 0) {
      throw new BadRequestException('maxScore must be greater than 0');
    }
    if (dto.weight !== undefined && dto.weight <= 0) {
      throw new BadRequestException('weight must be greater than 0');
    }

    if (dto.name && dto.name.trim() !== criteria.name) {
      const existing = await this.prisma.judgingCriteria.findUnique({
        where: {
          eventId_name: {
            eventId,
            name: dto.name.trim()
          }
        }
      });
      if (existing && existing.id !== criteriaId) {
        throw new ConflictException('A criterion with this name already exists for this event');
      }
    }

    const updated = await this.prisma.judgingCriteria.update({
      where: { id: criteriaId },
      data: {
        ...(dto.name ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.maxScore !== undefined ? { maxScore: dto.maxScore } : {}),
        ...(dto.weight !== undefined ? { weight: dto.weight } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {})
      }
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'JUDGING_CRITERIA_UPDATED',
        entityType: 'JudgingCriteria',
        entityId: updated.id,
        userId,
        metadata: {
          eventId,
          name: updated.name,
          maxScore: updated.maxScore,
          weight: Number(updated.weight)
        }
      }
    });

    return updated;
  }

  async deleteCriteria(
    eventId: string,
    criteriaId: string,
    userId: string,
    userRole: UserRole
  ): Promise<any> {
    await this.assertCanManageEvent(eventId, userId, userRole);

    const criteria = await this.prisma.judgingCriteria.findUnique({
      where: { id: criteriaId }
    });

    if (!criteria || criteria.eventId !== eventId) {
      throw new NotFoundException('Judging criteria not found for this event');
    }

    const scoresCount = await this.prisma.judgingScore.count({
      where: { criteriaId }
    });

    if (scoresCount > 0) {
      throw new BadRequestException('Cannot delete criteria that already has submitted scores');
    }

    await this.prisma.judgingCriteria.delete({
      where: { id: criteriaId }
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'JUDGING_CRITERIA_DELETED',
        entityType: 'JudgingCriteria',
        entityId: criteriaId,
        userId,
        metadata: {
          eventId,
          name: criteria.name
        }
      }
    });

    return { success: true, message: 'Judging criteria deleted successfully' };
  }

  // ===========================================================================
  // JUDGES MANAGEMENT
  // ===========================================================================

  async assignJudge(
    eventId: string,
    dto: AssignJudgeDto,
    actorUserId: string,
    userRole: UserRole
  ): Promise<any> {
    await this.assertCanManageEvent(eventId, actorUserId, userRole);

    const targetUser = await this.prisma.user.findUnique({
      where: { id: dto.userId },
      select: { id: true, name: true, email: true, role: true }
    });

    if (!targetUser) {
      throw new NotFoundException('User not found');
    }

    const existingJudge = await this.prisma.judge.findUnique({
      where: {
        eventId_userId: {
          eventId,
          userId: dto.userId
        }
      }
    });

    if (existingJudge) {
      throw new ConflictException('User is already assigned as a judge for this event');
    }

    const judge = await this.prisma.judge.create({
      data: {
        eventId,
        userId: dto.userId
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            profilePhoto: true,
            role: true
          }
        }
      }
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'JUDGE_ASSIGNED',
        entityType: 'Judge',
        entityId: judge.id,
        userId: actorUserId,
        metadata: {
          eventId,
          assignedUserId: dto.userId,
          assignedUserName: targetUser.name,
          assignedUserEmail: targetUser.email
        }
      }
    });

    if (this.notificationsService) {
      void this.notificationsService
        .send({
          userId: dto.userId,
          title: 'Judge Assignment',
          message: 'You have been assigned as a judge for an event.',
          category: NotificationCategory.HACKATHONS,
          eventId
        })
        .catch((err) =>
          this.logger.warn(`Failed to send judge assignment notification: ${err.message}`)
        );
    }

    return judge;
  }

  async getJudges(eventId: string, userId: string, userRole: UserRole): Promise<any> {
    await this.assertCanJudgeOrManageEvent(eventId, userId, userRole);

    return this.prisma.judge.findMany({
      where: { eventId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            profilePhoto: true,
            role: true
          }
        }
      },
      orderBy: { createdAt: 'asc' }
    });
  }

  async removeJudge(
    eventId: string,
    judgeId: string,
    actorUserId: string,
    userRole: UserRole
  ): Promise<any> {
    await this.assertCanManageEvent(eventId, actorUserId, userRole);

    const judge = await this.prisma.judge.findUnique({
      where: { id: judgeId },
      include: {
        user: {
          select: { id: true, name: true, email: true }
        }
      }
    });

    if (!judge || judge.eventId !== eventId) {
      throw new NotFoundException('Judge assignment not found for this event');
    }

    const scoresCount = await this.prisma.judgingScore.count({
      where: { judgeId }
    });

    if (scoresCount > 0) {
      throw new BadRequestException('Cannot remove a judge who has already submitted scores');
    }

    await this.prisma.judge.delete({
      where: { id: judgeId }
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'JUDGE_REMOVED',
        entityType: 'Judge',
        entityId: judgeId,
        userId: actorUserId,
        metadata: {
          eventId,
          removedUserId: judge.userId,
          removedUserName: judge.user.name
        }
      }
    });

    return { success: true, message: 'Judge removed successfully' };
  }

  // ===========================================================================
  // SCORES MANAGEMENT & CONCURRENCY
  // ===========================================================================

  async submitScore(
    eventId: string,
    dto: SubmitJudgingScoreDto,
    actorUserId: string,
    userRole: UserRole
  ): Promise<any> {
    const { event, judge: existingJudge } = await this.assertCanJudgeOrManageEvent(
      eventId,
      actorUserId,
      userRole
    );

    // Check if event results are finalized
    const finalizedResult = await this.prisma.eventResult.findFirst({
      where: { eventId, isFinalized: true }
    });

    if (finalizedResult) {
      throw new BadRequestException('Cannot submit or modify scores for a finalized event');
    }

    // Verify Team belongs to this event
    const team = await this.prisma.team.findUnique({
      where: { id: dto.teamId },
      select: { id: true, name: true, eventId: true }
    });

    if (!team || team.eventId !== eventId) {
      throw new BadRequestException('Team does not belong to this event');
    }

    // Verify Criteria belongs to this event
    const criteria = await this.prisma.judgingCriteria.findUnique({
      where: { id: dto.criteriaId }
    });

    if (!criteria || criteria.eventId !== eventId) {
      throw new BadRequestException('Criteria does not belong to this event');
    }

    if (dto.score < 0 || dto.score > criteria.maxScore) {
      throw new BadRequestException(
        `Score must be between 0 and ${criteria.maxScore} for criteria "${criteria.name}"`
      );
    }

    // Resolve judge record (if organizer/admin is submitting, auto-assign or reuse judge entry)
    let judge = existingJudge;
    if (!judge) {
      judge = await this.prisma.judge.findUnique({
        where: { eventId_userId: { eventId, userId: actorUserId } }
      });

      if (!judge) {
        if (
          userRole === UserRole.SUPER_ADMIN ||
          (userRole === UserRole.ORGANIZER && event.organizerId === actorUserId)
        ) {
          judge = await this.prisma.judge.create({
            data: { eventId, userId: actorUserId }
          });
        } else {
          throw new ForbiddenException(
            'You must be an assigned judge to submit scores for this event'
          );
        }
      }
    }

    const judgeId = judge.id;

    // Atomic transaction with advisory lock to handle simultaneous score submissions safely
    return this.prisma.$transaction(
      async (tx) => {
        // Lock combination of (judgeId, teamId, criteriaId)
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`score:${judgeId}:${dto.teamId}:${dto.criteriaId}`}))`;

        // Double check finalized status within transaction
        const finalizedCheck = await tx.eventResult.findFirst({
          where: { eventId, isFinalized: true }
        });
        if (finalizedCheck) {
          throw new BadRequestException('Cannot submit or modify scores for a finalized event');
        }

        const scoreRecord = await tx.judgingScore.upsert({
          where: {
            judgeId_teamId_criteriaId: {
              judgeId,
              teamId: dto.teamId,
              criteriaId: dto.criteriaId
            }
          },
          create: {
            judgeId,
            teamId: dto.teamId,
            criteriaId: dto.criteriaId,
            userId: actorUserId,
            score: dto.score,
            comment: dto.comment?.trim() || null
          },
          update: {
            score: dto.score,
            comment: dto.comment?.trim() || null,
            userId: actorUserId
          },
          include: {
            judge: {
              include: {
                user: {
                  select: { id: true, name: true, email: true }
                }
              }
            },
            team: {
              select: { id: true, name: true }
            },
            criteria: {
              select: { id: true, name: true, maxScore: true, weight: true }
            }
          }
        });

        await tx.auditLog.create({
          data: {
            action: 'JUDGING_SCORE_SUBMITTED',
            entityType: 'JudgingScore',
            entityId: scoreRecord.id,
            userId: actorUserId,
            metadata: {
              eventId,
              judgeId,
              teamId: dto.teamId,
              teamName: team.name,
              criteriaId: dto.criteriaId,
              criteriaName: criteria.name,
              score: Number(scoreRecord.score)
            }
          }
        });

        return {
          id: scoreRecord.id,
          score: Number(scoreRecord.score),
          comment: scoreRecord.comment,
          judgeId: scoreRecord.judgeId,
          teamId: scoreRecord.teamId,
          criteriaId: scoreRecord.criteriaId,
          createdAt: scoreRecord.createdAt,
          updatedAt: scoreRecord.updatedAt,
          judge: scoreRecord.judge,
          team: scoreRecord.team,
          criteria: scoreRecord.criteria
        };
      },
      {
        isolationLevel: 'ReadCommitted' as unknown as never,
        timeout: 10000
      }
    );
  }

  async getScores(
    eventId: string,
    query: { teamId?: string; judgeId?: string; criteriaId?: string },
    actorUserId: string,
    userRole: UserRole
  ): Promise<any> {
    await this.assertCanJudgeOrManageEvent(eventId, actorUserId, userRole);

    const scores = await this.prisma.judgingScore.findMany({
      where: {
        criteria: { eventId },
        ...(query.teamId ? { teamId: query.teamId } : {}),
        ...(query.judgeId ? { judgeId: query.judgeId } : {}),
        ...(query.criteriaId ? { criteriaId: query.criteriaId } : {})
      },
      include: {
        judge: {
          include: {
            user: {
              select: { id: true, name: true, email: true }
            }
          }
        },
        team: {
          select: { id: true, name: true }
        },
        criteria: {
          select: { id: true, name: true, maxScore: true, weight: true }
        }
      },
      orderBy: { updatedAt: 'desc' }
    });

    return scores.map((s) => ({
      id: s.id,
      score: Number(s.score),
      comment: s.comment,
      judgeId: s.judgeId,
      teamId: s.teamId,
      criteriaId: s.criteriaId,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
      judge: s.judge,
      team: s.team,
      criteria: s.criteria
    }));
  }

  // ===========================================================================
  // LEADERBOARD & RESULTS
  // ===========================================================================

  async getLeaderboard(eventId: string, actorUserId: string, userRole: UserRole): Promise<any> {
    await this.assertCanJudgeOrManageEvent(eventId, actorUserId, userRole);

    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: { id: true, title: true }
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    const finalizedResults = await this.prisma.eventResult.findMany({
      where: { eventId },
      include: {
        team: {
          select: { id: true, name: true, description: true }
        }
      },
      orderBy: { rank: 'asc' }
    });

    const isFinalized = finalizedResults.length > 0 && finalizedResults[0].isFinalized;

    const [teams, criteria, scores] = await Promise.all([
      this.prisma.team.findMany({
        where: { eventId },
        select: { id: true, name: true, description: true }
      }),
      this.prisma.judgingCriteria.findMany({
        where: { eventId },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
      }),
      this.prisma.judgingScore.findMany({
        where: { criteria: { eventId } },
        include: {
          criteria: { select: { id: true, name: true, weight: true } }
        }
      })
    ]);

    // Build map of team scores per criteria
    const leaderboardTeams = teams.map((team) => {
      const teamScores = scores.filter((s) => s.teamId === team.id);

      let totalScore = 0;
      let weightedScore = 0;

      const criteriaBreakdown = criteria.map((c) => {
        const matchingScores = teamScores.filter((s) => s.criteriaId === c.id);
        const count = matchingScores.length;
        const sum = matchingScores.reduce((acc, curr) => acc + Number(curr.score), 0);
        const avg = count > 0 ? sum / count : 0;
        const weight = Number(c.weight);
        const weighted = avg * weight;

        totalScore += sum;
        weightedScore += weighted;

        return {
          criteriaId: c.id,
          criteriaName: c.name,
          maxScore: c.maxScore,
          weight,
          scoresCount: count,
          averageScore: Math.round(avg * 100) / 100,
          weightedScore: Math.round(weighted * 100) / 100
        };
      });

      return {
        teamId: team.id,
        teamName: team.name,
        description: team.description,
        totalScore: Math.round(totalScore * 100) / 100,
        weightedScore: Math.round(weightedScore * 100) / 100,
        criteriaBreakdown
      };
    });

    // Sort deterministically: weightedScore desc -> totalScore desc -> teamName asc
    leaderboardTeams.sort((a, b) => {
      if (b.weightedScore !== a.weightedScore) {
        return b.weightedScore - a.weightedScore;
      }
      if (b.totalScore !== a.totalScore) {
        return b.totalScore - a.totalScore;
      }
      return a.teamName.localeCompare(b.teamName);
    });

    const rankedTeams = leaderboardTeams.map((team, idx) => ({
      rank: idx + 1,
      ...team
    }));

    return {
      eventId: event.id,
      eventTitle: event.title,
      isFinalized,
      totalTeams: teams.length,
      totalCriteria: criteria.length,
      totalScoresSubmitted: scores.length,
      leaderboard: rankedTeams,
      finalizedResults: isFinalized
        ? finalizedResults.map((r) => ({
            id: r.id,
            rank: r.rank,
            teamId: r.teamId,
            teamName: r.team?.name,
            totalScore: r.totalScore ? Number(r.totalScore) : null,
            weightedScore: r.weightedScore ? Number(r.weightedScore) : null,
            prize: r.prize,
            remarks: r.remarks,
            isFinalized: r.isFinalized,
            finalizedAt: r.finalizedAt
          }))
        : null
    };
  }

  async finalizeResults(
    eventId: string,
    dto: FinalizeResultsDto,
    actorUserId: string,
    userRole: UserRole
  ): Promise<any> {
    await this.assertCanManageEvent(eventId, actorUserId, userRole);

    const existingFinalized = await this.prisma.eventResult.findFirst({
      where: { eventId, isFinalized: true }
    });

    if (existingFinalized) {
      throw new ConflictException('Event results have already been finalized');
    }

    const leaderboardData = await this.getLeaderboard(eventId, actorUserId, userRole);
    const { leaderboard } = leaderboardData;

    if (!leaderboard || leaderboard.length === 0) {
      throw new BadRequestException('Cannot finalize results for an event with no teams');
    }

    const overrideMap = new Map<string, { prize?: string; remarks?: string }>();
    if (dto.overrides) {
      for (const override of dto.overrides) {
        overrideMap.set(override.teamId, {
          prize: override.prize,
          remarks: override.remarks
        });
      }
    }

    return this.prisma.$transaction(
      async (tx) => {
        // Double check inside transaction
        const checkInside = await tx.eventResult.findFirst({
          where: { eventId, isFinalized: true }
        });
        if (checkInside) {
          throw new ConflictException('Event results have already been finalized');
        }

        const createdResults: any[] = [];
        const finalizedAt = new Date();

        for (const item of leaderboard) {
          const override = overrideMap.get(item.teamId);
          const result = await tx.eventResult.create({
            data: {
              eventId,
              teamId: item.teamId,
              rank: item.rank,
              totalScore: item.totalScore,
              weightedScore: item.weightedScore,
              prize: override?.prize || null,
              remarks: override?.remarks || null,
              isFinalized: true,
              finalizedAt
            },
            include: {
              team: {
                select: { id: true, name: true }
              }
            }
          });
          createdResults.push(result);
        }

        await tx.auditLog.create({
          data: {
            action: 'EVENT_RESULTS_FINALIZED',
            entityType: 'EventResult',
            entityId: eventId,
            userId: actorUserId,
            metadata: {
              eventId,
              totalTeamsFinalized: createdResults.length
            }
          }
        });

        return {
          success: true,
          message: `Results finalized successfully for ${createdResults.length} teams`,
          finalizedAt,
          results: createdResults.map((r) => ({
            id: r.id,
            rank: r.rank,
            teamId: r.teamId,
            teamName: r.team?.name,
            totalScore: Number(r.totalScore),
            weightedScore: Number(r.weightedScore),
            prize: r.prize,
            remarks: r.remarks,
            isFinalized: r.isFinalized,
            finalizedAt: r.finalizedAt
          }))
        };
      },
      {
        isolationLevel: 'ReadCommitted' as unknown as never,
        timeout: 10000
      }
    );
  }
}
