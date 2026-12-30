import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  Logger,
  Optional
} from '@nestjs/common';
import { NotificationCategory, UserRole } from '@gdg/types';
import { PostgresService } from '../database/postgres.service';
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
    private readonly db: PostgresService,
    @Optional() private readonly notificationsService?: NotificationsService
  ) {}

  async assertCanManageEvent(eventId: string, userId: string, userRole: UserRole): Promise<any> {
    const rows = await this.db.sql<
      Array<{ id: string; title: string; slug: string; organizerId: string; status: string }>
    >`
      SELECT id, title, slug, organizer_id AS "organizerId", status
      FROM events WHERE id = ${eventId} LIMIT 1
    `;
    const event = rows[0];
    if (!event) throw new NotFoundException('Event not found');

    if (
      userRole !== UserRole.SUPER_ADMIN &&
      (userRole !== UserRole.ORGANIZER || event.organizerId !== userId)
    ) {
      throw new ForbiddenException('You do not have permission to manage judging for this event');
    }
    return event;
  }

  async assertCanJudgeOrManageEvent(
    eventId: string,
    userId: string,
    userRole: UserRole
  ): Promise<{ event: any; isJudge: boolean; judge: any }> {
    const rows = await this.db.sql<
      Array<{ id: string; title: string; slug: string; organizerId: string; status: string }>
    >`
      SELECT id, title, slug, organizer_id AS "organizerId", status
      FROM events WHERE id = ${eventId} LIMIT 1
    `;
    const event = rows[0];
    if (!event) throw new NotFoundException('Event not found');

    const judgeRows = await this.db.sql<Array<{ id: string; eventId: string; userId: string }>>`
      SELECT id, event_id AS "eventId", user_id AS "userId"
      FROM judges WHERE event_id = ${eventId} AND user_id = ${userId} LIMIT 1
    `;
    const judge = judgeRows[0] ?? null;

    if (
      userRole === UserRole.SUPER_ADMIN ||
      (userRole === UserRole.ORGANIZER && event.organizerId === userId)
    ) {
      return { event, isJudge: Boolean(judge), judge };
    }

    if (!judge) {
      throw new ForbiddenException(
        'You do not have permission to judge or view scores for this event'
      );
    }
    return { event, isJudge: true, judge };
  }

  async createCriteria(
    eventId: string,
    dto: CreateJudgingCriteriaDto,
    userId: string,
    userRole: UserRole
  ): Promise<any> {
    await this.assertCanManageEvent(eventId, userId, userRole);
    const { name, description, maxScore = 10, weight = 1.0, sortOrder = 0 } = dto;
    if (maxScore <= 0) throw new BadRequestException('maxScore must be greater than 0');
    if (weight <= 0) throw new BadRequestException('weight must be greater than 0');

    const existing = await this.db.sql`
      SELECT id FROM judging_criteria WHERE event_id = ${eventId} AND name = ${name.trim()} LIMIT 1
    `;
    if (existing.length > 0) {
      throw new ConflictException('A criterion with this name already exists for this event');
    }

    const [criteria] = await this.db.sql<
      Array<{
        id: string;
        name: string;
        maxScore: number;
        weight: string | number;
        [k: string]: unknown;
      }>
    >`
      INSERT INTO judging_criteria (
        id, event_id, name, description, max_score, weight, sort_order, created_at, updated_at
      )
      VALUES (
        gen_random_uuid(), ${eventId}, ${name.trim()}, ${description?.trim() || null},
        ${maxScore}, ${weight}, ${sortOrder}, NOW(), NOW()
      )
      RETURNING id, event_id AS "eventId", name, description, max_score AS "maxScore",
                weight, sort_order AS "sortOrder", created_at AS "createdAt", updated_at AS "updatedAt"
    `;

    await this.db.sql`
      INSERT INTO audit_logs (id, action, entity_type, entity_id, user_id, metadata, occurred_at)
      VALUES (
        gen_random_uuid(), 'JUDGING_CRITERIA_CREATED', 'JudgingCriteria', ${criteria.id}, ${userId},
        ${this.db.json({ eventId, name: criteria.name, maxScore: criteria.maxScore, weight: Number(criteria.weight) })},
        NOW()
      )
    `;

    return criteria;
  }

  async getCriteria(eventId: string, userId: string, userRole: UserRole): Promise<any> {
    await this.assertCanJudgeOrManageEvent(eventId, userId, userRole);
    return this.db.sql`
      SELECT id, event_id AS "eventId", name, description, max_score AS "maxScore",
             weight, sort_order AS "sortOrder", created_at AS "createdAt", updated_at AS "updatedAt"
      FROM judging_criteria
      WHERE event_id = ${eventId}
      ORDER BY sort_order ASC, created_at ASC
    `;
  }

  async updateCriteria(
    eventId: string,
    criteriaId: string,
    dto: UpdateJudgingCriteriaDto,
    userId: string,
    userRole: UserRole
  ): Promise<any> {
    await this.assertCanManageEvent(eventId, userId, userRole);

    const rows = await this.db.sql<Array<{ id: string; eventId: string; name: string }>>`
      SELECT id, event_id AS "eventId", name FROM judging_criteria WHERE id = ${criteriaId} LIMIT 1
    `;
    const criteria = rows[0];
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
      const dup = await this.db.sql<Array<{ id: string }>>`
        SELECT id FROM judging_criteria WHERE event_id = ${eventId} AND name = ${dto.name.trim()} LIMIT 1
      `;
      if (dup[0] && dup[0].id !== criteriaId) {
        throw new ConflictException('A criterion with this name already exists for this event');
      }
    }

    const [updated] = await this.db.sql<
      Array<{
        id: string;
        name: string;
        maxScore: number;
        weight: string | number;
        [k: string]: unknown;
      }>
    >`
      UPDATE judging_criteria
      SET
        name = ${dto.name ? dto.name.trim() : this.db.sql`name`},
        description = ${dto.description !== undefined ? dto.description?.trim() || null : this.db.sql`description`},
        max_score = ${dto.maxScore !== undefined ? dto.maxScore : this.db.sql`max_score`},
        weight = ${dto.weight !== undefined ? dto.weight : this.db.sql`weight`},
        sort_order = ${dto.sortOrder !== undefined ? dto.sortOrder : this.db.sql`sort_order`},
        updated_at = NOW()
      WHERE id = ${criteriaId}
      RETURNING id, event_id AS "eventId", name, description, max_score AS "maxScore",
                weight, sort_order AS "sortOrder", created_at AS "createdAt", updated_at AS "updatedAt"
    `;

    await this.db.sql`
      INSERT INTO audit_logs (id, action, entity_type, entity_id, user_id, metadata, occurred_at)
      VALUES (
        gen_random_uuid(), 'JUDGING_CRITERIA_UPDATED', 'JudgingCriteria', ${updated.id}, ${userId},
        ${this.db.json({ eventId, name: updated.name, maxScore: updated.maxScore, weight: Number(updated.weight) })},
        NOW()
      )
    `;

    return updated;
  }

  async deleteCriteria(
    eventId: string,
    criteriaId: string,
    userId: string,
    userRole: UserRole
  ): Promise<any> {
    await this.assertCanManageEvent(eventId, userId, userRole);
    const rows = await this.db.sql<Array<{ id: string; eventId: string; name: string }>>`
      SELECT id, event_id AS "eventId", name FROM judging_criteria WHERE id = ${criteriaId} LIMIT 1
    `;
    const criteria = rows[0];
    if (!criteria || criteria.eventId !== eventId) {
      throw new NotFoundException('Judging criteria not found for this event');
    }

    const scoreCount = await this.db.sql<Array<{ count: number }>>`
      SELECT COUNT(*)::int AS count FROM judging_scores WHERE criteria_id = ${criteriaId}
    `;
    if ((scoreCount[0]?.count ?? 0) > 0) {
      throw new BadRequestException('Cannot delete criteria that already has submitted scores');
    }

    await this.db.sql`DELETE FROM judging_criteria WHERE id = ${criteriaId}`;
    await this.db.sql`
      INSERT INTO audit_logs (id, action, entity_type, entity_id, user_id, metadata, occurred_at)
      VALUES (
        gen_random_uuid(), 'JUDGING_CRITERIA_DELETED', 'JudgingCriteria', ${criteriaId}, ${userId},
        ${this.db.json({ eventId, name: criteria.name })}, NOW()
      )
    `;
    return { success: true, message: 'Judging criteria deleted successfully' };
  }

  async assignJudge(
    eventId: string,
    dto: AssignJudgeDto,
    actorUserId: string,
    userRole: UserRole
  ): Promise<any> {
    await this.assertCanManageEvent(eventId, actorUserId, userRole);

    const userRows = await this.db.sql<
      Array<{ id: string; name: string; email: string; profilePhoto: string | null; role: string }>
    >`
      SELECT id, name, email, profile_photo AS "profilePhoto", role
      FROM users WHERE id = ${dto.userId} LIMIT 1
    `;
    const targetUser = userRows[0];
    if (!targetUser) throw new NotFoundException('User not found');

    const existing = await this.db.sql`
      SELECT id FROM judges WHERE event_id = ${eventId} AND user_id = ${dto.userId} LIMIT 1
    `;
    if (existing.length > 0) {
      throw new ConflictException('User is already assigned as a judge for this event');
    }

    const [judge] = await this.db.sql<
      Array<{ id: string; eventId: string; userId: string; createdAt: Date }>
    >`
      INSERT INTO judges (id, event_id, user_id, created_at)
      VALUES (gen_random_uuid(), ${eventId}, ${dto.userId}, NOW())
      RETURNING id, event_id AS "eventId", user_id AS "userId", created_at AS "createdAt"
    `;

    await this.db.sql`
      INSERT INTO audit_logs (id, action, entity_type, entity_id, user_id, metadata, occurred_at)
      VALUES (
        gen_random_uuid(), 'JUDGE_ASSIGNED', 'Judge', ${judge.id}, ${actorUserId},
        ${this.db.json({
          eventId,
          assignedUserId: dto.userId,
          assignedUserName: targetUser.name,
          assignedUserEmail: targetUser.email
        })},
        NOW()
      )
    `;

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

    return { ...judge, user: targetUser };
  }

  async getJudges(eventId: string, userId: string, userRole: UserRole): Promise<any> {
    await this.assertCanJudgeOrManageEvent(eventId, userId, userRole);
    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        j.id, j.event_id AS "eventId", j.user_id AS "userId", j.created_at AS "createdAt",
        u.name AS "user__name", u.email AS "user__email",
        u.profile_photo AS "user__profilePhoto", u.role AS "user__role"
      FROM judges j
      JOIN users u ON u.id = j.user_id
      WHERE j.event_id = ${eventId}
      ORDER BY j.created_at ASC
    `;
    return rows.map((r) => ({
      id: r.id,
      eventId: r.eventId,
      userId: r.userId,
      createdAt: r.createdAt,
      user: {
        id: r.userId,
        name: r.user__name,
        email: r.user__email,
        profilePhoto: r.user__profilePhoto,
        role: r.user__role
      }
    }));
  }

  async removeJudge(
    eventId: string,
    judgeId: string,
    actorUserId: string,
    userRole: UserRole
  ): Promise<any> {
    await this.assertCanManageEvent(eventId, actorUserId, userRole);

    const rows = await this.db.sql<
      Array<{ id: string; eventId: string; userId: string; userName: string }>
    >`
      SELECT j.id, j.event_id AS "eventId", j.user_id AS "userId", u.name AS "userName"
      FROM judges j JOIN users u ON u.id = j.user_id
      WHERE j.id = ${judgeId} LIMIT 1
    `;
    const judge = rows[0];
    if (!judge || judge.eventId !== eventId) {
      throw new NotFoundException('Judge assignment not found for this event');
    }

    const scoreCount = await this.db.sql<Array<{ count: number }>>`
      SELECT COUNT(*)::int AS count FROM judging_scores WHERE judge_id = ${judgeId}
    `;
    if ((scoreCount[0]?.count ?? 0) > 0) {
      throw new BadRequestException('Cannot remove a judge who has already submitted scores');
    }

    await this.db.sql`DELETE FROM judges WHERE id = ${judgeId}`;
    await this.db.sql`
      INSERT INTO audit_logs (id, action, entity_type, entity_id, user_id, metadata, occurred_at)
      VALUES (
        gen_random_uuid(), 'JUDGE_REMOVED', 'Judge', ${judgeId}, ${actorUserId},
        ${this.db.json({ eventId, removedUserId: judge.userId, removedUserName: judge.userName })},
        NOW()
      )
    `;
    return { success: true, message: 'Judge removed successfully' };
  }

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

    const finalized = await this.db.sql`
      SELECT id FROM event_results WHERE event_id = ${eventId} AND is_finalized = true LIMIT 1
    `;
    if (finalized.length > 0) {
      throw new BadRequestException('Cannot submit or modify scores for a finalized event');
    }

    const teamRows = await this.db.sql<Array<{ id: string; name: string; eventId: string }>>`
      SELECT id, name, event_id AS "eventId" FROM teams WHERE id = ${dto.teamId} LIMIT 1
    `;
    const team = teamRows[0];
    if (!team || team.eventId !== eventId) {
      throw new BadRequestException('Team does not belong to this event');
    }

    const criteriaRows = await this.db.sql<
      Array<{
        id: string;
        name: string;
        eventId: string;
        maxScore: number;
        weight: string | number;
      }>
    >`
      SELECT id, name, event_id AS "eventId", max_score AS "maxScore", weight
      FROM judging_criteria WHERE id = ${dto.criteriaId} LIMIT 1
    `;
    const criteria = criteriaRows[0];
    if (!criteria || criteria.eventId !== eventId) {
      throw new BadRequestException('Criteria does not belong to this event');
    }
    if (dto.score < 0 || dto.score > criteria.maxScore) {
      throw new BadRequestException(
        `Score must be between 0 and ${criteria.maxScore} for criteria "${criteria.name}"`
      );
    }

    let judge = existingJudge;
    if (!judge) {
      if (
        userRole === UserRole.SUPER_ADMIN ||
        (userRole === UserRole.ORGANIZER && event.organizerId === actorUserId)
      ) {
        const [createdJudge] = await this.db.sql<Array<{ id: string }>>`
          INSERT INTO judges (id, event_id, user_id, created_at)
          VALUES (gen_random_uuid(), ${eventId}, ${actorUserId}, NOW())
          ON CONFLICT (event_id, user_id) DO UPDATE SET user_id = EXCLUDED.user_id
          RETURNING id
        `;
        judge = createdJudge;
      } else {
        throw new ForbiddenException(
          'You must be an assigned judge to submit scores for this event'
        );
      }
    }

    const judgeId = judge.id;
    return this.db.withTransaction(async (tx) => {
      await tx`SELECT pg_advisory_xact_lock(hashtext(${`score:${judgeId}:${dto.teamId}:${dto.criteriaId}`}))`;

      const finalizedCheck = await tx`
        SELECT id FROM event_results WHERE event_id = ${eventId} AND is_finalized = true LIMIT 1
      `;
      if (finalizedCheck.length > 0) {
        throw new BadRequestException('Cannot submit or modify scores for a finalized event');
      }

      const [scoreRecord] = await tx<
        Array<{
          id: string;
          score: string | number;
          comment: string | null;
          judgeId: string;
          teamId: string;
          criteriaId: string;
          createdAt: Date;
          updatedAt: Date;
        }>
      >`
        INSERT INTO judging_scores (
          id, judge_id, team_id, criteria_id, user_id, score, comment, created_at, updated_at
        )
        VALUES (
          gen_random_uuid(), ${judgeId}, ${dto.teamId}, ${dto.criteriaId}, ${actorUserId},
          ${dto.score}, ${dto.comment?.trim() || null}, NOW(), NOW()
        )
        ON CONFLICT (judge_id, team_id, criteria_id) DO UPDATE SET
          score = EXCLUDED.score,
          comment = EXCLUDED.comment,
          user_id = EXCLUDED.user_id,
          updated_at = NOW()
        RETURNING id, score, comment, judge_id AS "judgeId", team_id AS "teamId",
                  criteria_id AS "criteriaId", created_at AS "createdAt", updated_at AS "updatedAt"
      `;

      const [judgeUser] =
        await tx`SELECT id, name, email FROM users WHERE id = ${actorUserId} LIMIT 1`;

      await tx`
        INSERT INTO audit_logs (id, action, entity_type, entity_id, user_id, metadata, occurred_at)
        VALUES (
          gen_random_uuid(), 'JUDGING_SCORE_SUBMITTED', 'JudgingScore', ${scoreRecord.id}, ${actorUserId},
          ${tx.json({
            eventId,
            judgeId,
            teamId: dto.teamId,
            teamName: team.name,
            criteriaId: dto.criteriaId,
            criteriaName: criteria.name,
            score: Number(scoreRecord.score)
          })},
          NOW()
        )
      `;

      return {
        ...scoreRecord,
        score: Number(scoreRecord.score),
        judge: { id: judgeId, user: judgeUser ?? null },
        team: { id: team.id, name: team.name },
        criteria: {
          id: criteria.id,
          name: criteria.name,
          maxScore: criteria.maxScore,
          weight: criteria.weight
        }
      };
    });
  }

  async getScores(
    eventId: string,
    query: { teamId?: string; judgeId?: string; criteriaId?: string },
    actorUserId: string,
    userRole: UserRole
  ): Promise<any> {
    await this.assertCanJudgeOrManageEvent(eventId, actorUserId, userRole);

    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        js.id, js.score, js.comment, js.judge_id AS "judgeId", js.team_id AS "teamId",
        js.criteria_id AS "criteriaId", js.created_at AS "createdAt", js.updated_at AS "updatedAt",
        u.id AS "judgeUser__id", u.name AS "judgeUser__name", u.email AS "judgeUser__email",
        t.name AS "team__name",
        c.name AS "criteria__name", c.max_score AS "criteria__maxScore", c.weight AS "criteria__weight"
      FROM judging_scores js
      JOIN judging_criteria c ON c.id = js.criteria_id
      JOIN teams t ON t.id = js.team_id
      JOIN judges j ON j.id = js.judge_id
      JOIN users u ON u.id = j.user_id
      WHERE c.event_id = ${eventId}
        AND (${query.teamId ?? null}::text IS NULL OR js.team_id = ${query.teamId ?? null}::text)
        AND (${query.judgeId ?? null}::text IS NULL OR js.judge_id = ${query.judgeId ?? null}::text)
        AND (${query.criteriaId ?? null}::text IS NULL OR js.criteria_id = ${query.criteriaId ?? null}::text)
      ORDER BY js.updated_at DESC
    `;

    return rows.map((r) => ({
      id: r.id,
      score: Number(r.score),
      comment: r.comment,
      judgeId: r.judgeId,
      teamId: r.teamId,
      criteriaId: r.criteriaId,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      judge: {
        id: r.judgeId,
        user: { id: r.judgeUser__id, name: r.judgeUser__name, email: r.judgeUser__email }
      },
      team: { id: r.teamId, name: r.team__name },
      criteria: {
        id: r.criteriaId,
        name: r.criteria__name,
        maxScore: r.criteria__maxScore,
        weight: r.criteria__weight
      }
    }));
  }

  async getLeaderboard(eventId: string, actorUserId: string, userRole: UserRole): Promise<any> {
    await this.assertCanJudgeOrManageEvent(eventId, actorUserId, userRole);

    const eventRows = await this.db.sql<Array<{ id: string; title: string }>>`
      SELECT id, title FROM events WHERE id = ${eventId} LIMIT 1
    `;
    const event = eventRows[0];
    if (!event) throw new NotFoundException('Event not found');

    const [finalizedResults, teams, criteria, scores] = await Promise.all([
      this.db.sql<Record<string, unknown>[]>`
        SELECT er.id, er.rank, er.team_id AS "teamId", er.total_score AS "totalScore",
               er.weighted_score AS "weightedScore", er.prize, er.remarks,
               er.is_finalized AS "isFinalized", er.finalized_at AS "finalizedAt",
               t.name AS "teamName"
        FROM event_results er
        JOIN teams t ON t.id = er.team_id
        WHERE er.event_id = ${eventId}
        ORDER BY er.rank ASC
      `,
      this.db.sql<Array<{ id: string; name: string; description: string | null }>>`
        SELECT id, name, description FROM teams WHERE event_id = ${eventId}
      `,
      this.db.sql<Array<{ id: string; name: string; maxScore: number; weight: string | number }>>`
        SELECT id, name, max_score AS "maxScore", weight
        FROM judging_criteria WHERE event_id = ${eventId}
        ORDER BY sort_order ASC, created_at ASC
      `,
      this.db.sql<Array<{ teamId: string; criteriaId: string; score: string | number }>>`
        SELECT js.team_id AS "teamId", js.criteria_id AS "criteriaId", js.score
        FROM judging_scores js
        JOIN judging_criteria c ON c.id = js.criteria_id
        WHERE c.event_id = ${eventId}
      `
    ]);

    const isFinalized = finalizedResults.length > 0 && Boolean(finalizedResults[0].isFinalized);

    const leaderboardTeams = teams.map((team) => {
      const teamScores = scores.filter((s) => s.teamId === team.id);
      let totalScore = 0;
      let weightedScore = 0;

      const criteriaBreakdown = criteria.map((c) => {
        const matching = teamScores.filter((s) => s.criteriaId === c.id);
        const count = matching.length;
        const sum = matching.reduce((acc, curr) => acc + Number(curr.score), 0);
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

    leaderboardTeams.sort((a, b) => {
      if (b.weightedScore !== a.weightedScore) return b.weightedScore - a.weightedScore;
      if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
      return a.teamName.localeCompare(b.teamName);
    });

    const rankedTeams = leaderboardTeams.map((team, idx) => ({ rank: idx + 1, ...team }));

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
            teamName: r.teamName,
            totalScore: r.totalScore !== null ? Number(r.totalScore) : null,
            weightedScore: r.weightedScore !== null ? Number(r.weightedScore) : null,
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

    const existing = await this.db.sql`
      SELECT id FROM event_results WHERE event_id = ${eventId} AND is_finalized = true LIMIT 1
    `;
    if (existing.length > 0) {
      throw new ConflictException('Event results have already been finalized');
    }

    const { leaderboard } = await this.getLeaderboard(eventId, actorUserId, userRole);
    if (!leaderboard || leaderboard.length === 0) {
      throw new BadRequestException('Cannot finalize results for an event with no teams');
    }

    const overrideMap = new Map<string, { prize?: string; remarks?: string }>();
    if (dto.overrides) {
      for (const override of dto.overrides) {
        overrideMap.set(override.teamId, { prize: override.prize, remarks: override.remarks });
      }
    }

    return this.db.withTransaction(async (tx) => {
      const checkInside = await tx`
        SELECT id FROM event_results WHERE event_id = ${eventId} AND is_finalized = true LIMIT 1
      `;
      if (checkInside.length > 0) {
        throw new ConflictException('Event results have already been finalized');
      }

      const createdResults: Array<Record<string, unknown>> = [];
      const finalizedAt = new Date();

      for (const item of leaderboard) {
        const override = overrideMap.get(item.teamId);
        const [result] = await tx<Record<string, unknown>[]>`
          INSERT INTO event_results (
            id, event_id, team_id, rank, total_score, weighted_score, prize, remarks,
            is_finalized, finalized_at, created_at, updated_at
          )
          VALUES (
            gen_random_uuid(), ${eventId}, ${item.teamId}, ${item.rank},
            ${item.totalScore}, ${item.weightedScore},
            ${override?.prize || null}, ${override?.remarks || null},
            true, ${finalizedAt}, NOW(), NOW()
          )
          RETURNING id, rank, team_id AS "teamId", total_score AS "totalScore",
                    weighted_score AS "weightedScore", prize, remarks,
                    is_finalized AS "isFinalized", finalized_at AS "finalizedAt"
        `;
        createdResults.push({ ...result, teamName: item.teamName });
      }

      await tx`
        INSERT INTO audit_logs (id, action, entity_type, entity_id, user_id, metadata, occurred_at)
        VALUES (
          gen_random_uuid(), 'EVENT_RESULTS_FINALIZED', 'EventResult', ${eventId}, ${actorUserId},
          ${tx.json({ eventId, totalTeamsFinalized: createdResults.length })}, NOW()
        )
      `;

      return {
        success: true,
        message: `Results finalized successfully for ${createdResults.length} teams`,
        finalizedAt,
        results: createdResults.map((r) => ({
          id: r.id,
          rank: r.rank,
          teamId: r.teamId,
          teamName: r.teamName,
          totalScore: Number(r.totalScore),
          weightedScore: Number(r.weightedScore),
          prize: r.prize,
          remarks: r.remarks,
          isFinalized: r.isFinalized,
          finalizedAt: r.finalizedAt
        }))
      };
    });
  }
}
