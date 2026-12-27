import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException
} from '@nestjs/common';
import { PostgresService, PostgresTransaction } from '../database/postgres.service';
import { CreateTeamDto, InviteTeamMemberDto } from './dto/team.dto';
import { TeamMemberRole, InvitationStatus, UserRole } from '@gdg/types';
import { EmailService } from '../auth/email.service';
import { isPostgresError } from '../database/postgres.errors';

@Injectable()
export class TeamsService {
  constructor(
    private readonly db: PostgresService,
    private readonly emailService: EmailService
  ) {}

  private async loadTeamMembers(teamId: string, q: PostgresTransaction | typeof this.db.sql) {
    const rows = await q<Record<string, unknown>[]>`
      SELECT
        tm.id, tm.role, tm.joined_at AS "joinedAt", tm.team_id AS "teamId", tm.user_id AS "userId",
        u.id AS "user__id", u.name AS "user__name", u.email AS "user__email",
        u.profile_photo AS "user__profilePhoto", u.college AS "user__college"
      FROM team_members tm
      JOIN users u ON u.id = tm.user_id
      WHERE tm.team_id = ${teamId}
      ORDER BY tm.joined_at ASC
    `;
    return rows.map(
      ({ user__id, user__name, user__email, user__profilePhoto, user__college, ...rest }) => ({
        ...rest,
        user: {
          id: user__id,
          name: user__name,
          email: user__email,
          profilePhoto: user__profilePhoto,
          college: user__college
        }
      })
    );
  }

  async create(dto: CreateTeamDto, userId: string): Promise<any> {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        return await this.db.withTransaction(async (tx) => {
          const eventRows = await tx<
            Array<{
              id: string;
              minTeamSize: number | null;
              maxTeamSize: number | null;
              capacity: number | null;
              capacityType: string;
            }>
          >`
            SELECT id, min_team_size AS "minTeamSize", max_team_size AS "maxTeamSize",
                   capacity, capacity_type AS "capacityType"
            FROM events
            WHERE id = ${dto.eventId}
            LIMIT 1
          `;
          const event = eventRows[0];
          if (!event) throw new NotFoundException('Event not found');
          if (!event.minTeamSize && !event.maxTeamSize) {
            throw new BadRequestException('This event does not support team registration');
          }

          await tx`SELECT pg_advisory_xact_lock(hashtext(${`registration-capacity:${dto.eventId}`}))`;

          const existing = await tx`
            SELECT id FROM teams WHERE event_id = ${dto.eventId} AND name = ${dto.name} LIMIT 1
          `;
          if (existing.length > 0) {
            throw new ConflictException('A team with this name already exists for this event');
          }

          const userTeam = await tx`
            SELECT tm.id
            FROM team_members tm
            JOIN teams t ON t.id = tm.team_id
            WHERE tm.user_id = ${userId} AND t.event_id = ${dto.eventId}
            LIMIT 1
          `;
          if (userTeam.length > 0) {
            throw new BadRequestException('You are already part of a team for this event');
          }

          if (event.capacityType === 'TEAMS' && event.capacity) {
            const countRows = await tx<Array<{ count: number }>>`
              SELECT COUNT(*)::int AS count FROM teams WHERE event_id = ${dto.eventId}
            `;
            if ((countRows[0]?.count ?? 0) >= event.capacity) {
              throw new BadRequestException('Maximum team capacity reached for this event');
            }
          }

          const [team] = await tx<Record<string, unknown>[]>`
            INSERT INTO teams (id, event_id, name, description, created_at, updated_at)
            VALUES (gen_random_uuid(), ${dto.eventId}, ${dto.name}, ${dto.description ?? null}, NOW(), NOW())
            RETURNING id, event_id AS "eventId", name, description, created_at AS "createdAt", updated_at AS "updatedAt"
          `;
          await tx`
            INSERT INTO team_members (id, team_id, user_id, role, joined_at)
            VALUES (gen_random_uuid(), ${String(team.id)}, ${userId}, ${TeamMemberRole.LEADER}, NOW())
          `;

          const members = await this.loadTeamMembers(String(team.id), tx);
          return { ...team, members };
        });
      } catch (error) {
        if (
          !isPostgresError(error) ||
          !['23505', '40001', '40P01'].includes(error.code ?? '') ||
          attempt === 3
        ) {
          throw error;
        }
        await new Promise((resolve) => setTimeout(resolve, attempt * 25));
      }
    }
    throw new ConflictException('Unable to create team');
  }

  async findOne(id: string, userId: string, userRole: UserRole): Promise<any> {
    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        t.id, t.event_id AS "eventId", t.name, t.description,
        t.created_at AS "createdAt", t.updated_at AS "updatedAt",
        e.id AS "event__id", e.title AS "event__title", e.slug AS "event__slug",
        e.organizer_id AS "event__organizerId", e.min_team_size AS "event__minTeamSize",
        e.max_team_size AS "event__maxTeamSize"
      FROM teams t
      JOIN events e ON e.id = t.event_id
      WHERE t.id = ${id}
      LIMIT 1
    `;
    const row = rows[0];
    if (!row) throw new NotFoundException('Team not found');

    const members = await this.loadTeamMembers(id, this.db.sql);
    const isMember = members.some((m) => (m as { userId?: string }).userId === userId);
    const isOrganizerOrAdmin =
      userRole === UserRole.SUPER_ADMIN || row.event__organizerId === userId;

    if (!isMember && !isOrganizerOrAdmin) {
      throw new ForbiddenException('You do not have permission to view this team');
    }

    return {
      id: row.id,
      eventId: row.eventId,
      name: row.name,
      description: row.description,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      event: {
        id: row.event__id,
        title: row.event__title,
        slug: row.event__slug,
        organizerId: row.event__organizerId,
        minTeamSize: row.event__minTeamSize,
        maxTeamSize: row.event__maxTeamSize
      },
      members
    };
  }

  async findByUser(userId: string): Promise<any[]> {
    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        tm.id, tm.role, tm.joined_at AS "joinedAt", tm.team_id AS "teamId", tm.user_id AS "userId",
        t.name AS "team__name", t.description AS "team__description", t.event_id AS "team__eventId",
        t.created_at AS "team__createdAt", t.updated_at AS "team__updatedAt",
        e.id AS "event__id", e.title AS "event__title", e.slug AS "event__slug",
        e.event_type AS "event__eventType", e.cover_image AS "event__coverImage"
      FROM team_members tm
      JOIN teams t ON t.id = tm.team_id
      JOIN events e ON e.id = t.event_id
      WHERE tm.user_id = ${userId}
    `;

    const results = [];
    for (const r of rows) {
      const members = await this.loadTeamMembers(String(r.teamId), this.db.sql);
      results.push({
        id: r.id,
        role: r.role,
        joinedAt: r.joinedAt,
        teamId: r.teamId,
        userId: r.userId,
        team: {
          id: r.teamId,
          name: r.team__name,
          description: r.team__description,
          eventId: r.team__eventId,
          createdAt: r.team__createdAt,
          updatedAt: r.team__updatedAt,
          event: {
            id: r.event__id,
            title: r.event__title,
            slug: r.event__slug,
            eventType: r.event__eventType,
            coverImage: r.event__coverImage
          },
          members
        }
      });
    }
    return results;
  }

  async findByEvent(eventId: string, userId: string, userRole: UserRole): Promise<any[]> {
    const eventRows = await this.db.sql<Array<{ organizerId: string }>>`
      SELECT organizer_id AS "organizerId" FROM events WHERE id = ${eventId} LIMIT 1
    `;
    if (!eventRows[0]) throw new NotFoundException('Event not found');
    if (userRole !== UserRole.SUPER_ADMIN && eventRows[0].organizerId !== userId) {
      throw new ForbiddenException('You do not have permission to view teams for this event');
    }

    const teams = await this.db.sql<Record<string, unknown>[]>`
      SELECT id, event_id AS "eventId", name, description, created_at AS "createdAt", updated_at AS "updatedAt"
      FROM teams
      WHERE event_id = ${eventId}
      ORDER BY created_at ASC
    `;
    const results = [];
    for (const t of teams) {
      const members = await this.loadTeamMembers(String(t.id), this.db.sql);
      results.push({ ...t, members });
    }
    return results;
  }

  async inviteMember(dto: InviteTeamMemberDto, senderId: string): Promise<any> {
    const teamRows = await this.db.sql<
      Array<{
        id: string;
        name: string;
        eventId: string;
        eventTitle: string;
        eventSlug: string;
        maxTeamSize: number | null;
      }>
    >`
      SELECT t.id, t.name, e.id AS "eventId", e.title AS "eventTitle", e.slug AS "eventSlug", e.max_team_size AS "maxTeamSize"
      FROM teams t
      JOIN events e ON e.id = t.event_id
      WHERE t.id = ${dto.teamId}
      LIMIT 1
    `;
    const team = teamRows[0];
    if (!team) throw new NotFoundException('Team not found');

    const members = await this.db.sql<Array<{ userId: string; role: string }>>`
      SELECT user_id AS "userId", role FROM team_members WHERE team_id = ${team.id}
    `;
    const senderMembership = members.find((m) => m.userId === senderId);
    if (!senderMembership || senderMembership.role !== TeamMemberRole.LEADER) {
      throw new ForbiddenException('Only team leaders can invite members');
    }

    const recipientRows = await this.db.sql<Array<{ id: string; name: string; email: string }>>`
      SELECT id, name, email FROM users WHERE email = ${dto.recipientEmail} LIMIT 1
    `;
    const recipient = recipientRows[0];
    if (!recipient) throw new NotFoundException('User with this email not found');

    if (members.some((m) => m.userId === recipient.id)) {
      throw new BadRequestException('This user is already a team member');
    }

    const recipientTeam = await this.db.sql`
      SELECT tm.id
      FROM team_members tm
      JOIN teams t ON t.id = tm.team_id
      WHERE tm.user_id = ${recipient.id} AND t.event_id = ${team.eventId}
      LIMIT 1
    `;
    if (recipientTeam.length > 0) {
      throw new BadRequestException('This user is already part of another team for this event');
    }

    if (team.maxTeamSize && members.length >= team.maxTeamSize) {
      throw new BadRequestException('Team has reached maximum size');
    }

    const existingInv = await this.db.sql<Array<{ status: string }>>`
      SELECT status FROM team_invitations
      WHERE team_id = ${dto.teamId} AND recipient_id = ${recipient.id}
      LIMIT 1
    `;
    if (existingInv[0] && existingInv[0].status === InvitationStatus.PENDING) {
      throw new ConflictException('An invitation to this user is already pending');
    }

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    let invitation: Record<string, unknown>;
    try {
      const [created] = await this.db.sql<Record<string, unknown>[]>`
        INSERT INTO team_invitations (
          id, team_id, sender_id, recipient_id, message, expires_at, status, created_at
        )
        VALUES (
          gen_random_uuid(),
          ${dto.teamId},
          ${senderId},
          ${recipient.id},
          ${dto.message ?? null},
          ${expiresAt},
          ${InvitationStatus.PENDING},
          NOW()
        )
        RETURNING id, team_id AS "teamId", sender_id AS "senderId", recipient_id AS "recipientId",
                  message, expires_at AS "expiresAt", status, created_at AS "createdAt"
      `;
      invitation = created;
    } catch (error) {
      if (isPostgresError(error) && error.code === '23505') {
        throw new ConflictException('An invitation to this user is already pending');
      }
      throw error;
    }

    const [sender] = await this.db.sql<Array<{ id: string; name: string; email: string }>>`
      SELECT id, name, email FROM users WHERE id = ${senderId} LIMIT 1
    `;

    await this.emailService.sendTeamInvitation(
      recipient.email,
      recipient.name,
      sender?.name ?? 'Team Leader',
      team.name,
      team.eventTitle,
      dto.message || undefined
    );

    return {
      ...invitation,
      team: {
        id: team.id,
        name: team.name,
        event: { id: team.eventId, title: team.eventTitle, slug: team.eventSlug }
      },
      sender: sender ?? null,
      recipient
    };
  }

  async findInvitationsByUser(userId: string): Promise<any[]> {
    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        ti.id, ti.status, ti.message, ti.expires_at AS "expiresAt", ti.created_at AS "createdAt",
        ti.team_id AS "teamId", ti.sender_id AS "senderId", ti.recipient_id AS "recipientId",
        t.name AS "team__name",
        e.id AS "event__id", e.title AS "event__title", e.slug AS "event__slug",
        e.event_type AS "event__eventType", e.cover_image AS "event__coverImage",
        s.id AS "sender__id", s.name AS "sender__name", s.email AS "sender__email"
      FROM team_invitations ti
      JOIN teams t ON t.id = ti.team_id
      JOIN events e ON e.id = t.event_id
      JOIN users s ON s.id = ti.sender_id
      WHERE ti.recipient_id = ${userId}
        AND ti.status::text = ${InvitationStatus.PENDING}
        AND ti.expires_at > NOW()
      ORDER BY ti.created_at DESC
    `;

    return rows.map((r) => ({
      id: r.id,
      status: r.status,
      message: r.message,
      expiresAt: r.expiresAt,
      createdAt: r.createdAt,
      teamId: r.teamId,
      senderId: r.senderId,
      recipientId: r.recipientId,
      team: {
        id: r.teamId,
        name: r.team__name,
        event: {
          id: r.event__id,
          title: r.event__title,
          slug: r.event__slug,
          eventType: r.event__eventType,
          coverImage: r.event__coverImage
        }
      },
      sender: { id: r.sender__id, name: r.sender__name, email: r.sender__email }
    }));
  }

  async respondToInvitation(invitationId: string, userId: string, accept: boolean): Promise<any> {
    if (!accept) {
      const invRows = await this.db.sql<
        Array<{ id: string; recipientId: string; status: string; expiresAt: Date | null }>
      >`
        SELECT id, recipient_id AS "recipientId", status, expires_at AS "expiresAt"
        FROM team_invitations WHERE id = ${invitationId} LIMIT 1
      `;
      const inv = invRows[0];
      if (!inv) throw new NotFoundException('Invitation not found');
      if (inv.recipientId !== userId) {
        throw new ForbiddenException('You can only respond to your own invitations');
      }
      if (inv.status !== InvitationStatus.PENDING) {
        throw new BadRequestException('This invitation has already been responded to');
      }
      if (inv.expiresAt && new Date(inv.expiresAt) < new Date()) {
        await this.db.sql`
          UPDATE team_invitations SET status = ${InvitationStatus.EXPIRED} WHERE id = ${invitationId}
        `;
        throw new BadRequestException('This invitation has expired');
      }
      await this.db.sql`
        UPDATE team_invitations
        SET status = ${InvitationStatus.DECLINED}, responded_at = NOW()
        WHERE id = ${invitationId}
      `;
      return { message: 'Invitation declined' };
    }

    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        return await this.db.withTransaction(async (tx) => {
          const invRows = await tx<
            Array<{
              id: string;
              teamId: string;
              recipientId: string;
              status: string;
              expiresAt: Date | null;
              eventId: string;
              maxTeamSize: number | null;
            }>
          >`
            SELECT
              ti.id, ti.team_id AS "teamId", ti.recipient_id AS "recipientId",
              ti.status, ti.expires_at AS "expiresAt",
              t.event_id AS "eventId", e.max_team_size AS "maxTeamSize"
            FROM team_invitations ti
            JOIN teams t ON t.id = ti.team_id
            JOIN events e ON e.id = t.event_id
            WHERE ti.id = ${invitationId}
            LIMIT 1
          `;
          const current = invRows[0];
          if (!current) throw new NotFoundException('Invitation not found');
          if (current.recipientId !== userId) {
            throw new ForbiddenException('You can only respond to your own invitations');
          }
          if (current.status !== InvitationStatus.PENDING) {
            throw new BadRequestException('This invitation has already been responded to');
          }
          if (current.expiresAt && new Date(current.expiresAt) < new Date()) {
            await tx`
              UPDATE team_invitations SET status = ${InvitationStatus.EXPIRED} WHERE id = ${invitationId}
            `;
            throw new BadRequestException('This invitation has expired');
          }

          await tx`SELECT pg_advisory_xact_lock(hashtext(${`team-members:${current.teamId}`}))`;

          const existingMembership = await tx`
            SELECT tm.id
            FROM team_members tm
            JOIN teams t ON t.id = tm.team_id
            WHERE tm.user_id = ${userId} AND t.event_id = ${current.eventId}
            LIMIT 1
          `;
          if (existingMembership.length > 0) {
            throw new BadRequestException('You are already part of a team for this event');
          }

          const countRows = await tx<Array<{ count: number }>>`
            SELECT COUNT(*)::int AS count FROM team_members WHERE team_id = ${current.teamId}
          `;
          if (current.maxTeamSize && (countRows[0]?.count ?? 0) >= current.maxTeamSize) {
            throw new BadRequestException('Team has reached maximum size');
          }

          await tx`
            UPDATE team_invitations
            SET status = ${InvitationStatus.ACCEPTED}, responded_at = NOW()
            WHERE id = ${invitationId}
          `;
          await tx`
            INSERT INTO team_members (id, team_id, user_id, role, joined_at)
            VALUES (gen_random_uuid(), ${current.teamId}, ${userId}, ${TeamMemberRole.MEMBER}, NOW())
          `;

          const [team] = await tx<Record<string, unknown>[]>`
            SELECT id, event_id AS "eventId", name, description, created_at AS "createdAt", updated_at AS "updatedAt"
            FROM teams WHERE id = ${current.teamId} LIMIT 1
          `;
          const members = await this.loadTeamMembers(current.teamId, tx);
          return { ...team, members };
        });
      } catch (error) {
        if (
          !isPostgresError(error) ||
          !['23505', '40001', '40P01'].includes(error.code ?? '') ||
          attempt === 3
        ) {
          throw error;
        }
        await new Promise((resolve) => setTimeout(resolve, attempt * 25));
      }
    }
    throw new ConflictException('Unable to accept invitation');
  }

  async leaveTeam(teamId: string, userId: string): Promise<any> {
    const teamRows = await this.db.sql<Array<{ id: string }>>`
      SELECT id FROM teams WHERE id = ${teamId} LIMIT 1
    `;
    if (!teamRows[0]) throw new NotFoundException('Team not found');

    const members = await this.db.sql<Array<{ id: string; userId: string; role: string }>>`
      SELECT id, user_id AS "userId", role FROM team_members WHERE team_id = ${teamId}
    `;
    const membership = members.find((m) => m.userId === userId);
    if (!membership) throw new BadRequestException('You are not a member of this team');

    if (membership.role === TeamMemberRole.LEADER && members.length > 1) {
      throw new BadRequestException(
        'Team leaders must transfer leadership before leaving. Remove all other members or promote a new leader first.'
      );
    }

    if (members.length === 1) {
      await this.db.sql`DELETE FROM teams WHERE id = ${teamId}`;
      return { message: 'Team deleted as you were the last member' };
    }

    await this.db.sql`DELETE FROM team_members WHERE id = ${membership.id}`;
    return { message: 'Successfully left the team' };
  }

  async removeMember(teamId: string, memberId: string, leaderId: string): Promise<any> {
    const teamRows = await this.db.sql<Array<{ id: string }>>`
      SELECT id FROM teams WHERE id = ${teamId} LIMIT 1
    `;
    if (!teamRows[0]) throw new NotFoundException('Team not found');

    const members = await this.db.sql<Array<{ id: string; userId: string; role: string }>>`
      SELECT id, user_id AS "userId", role FROM team_members WHERE team_id = ${teamId}
    `;
    const leaderMembership = members.find((m) => m.userId === leaderId);
    if (!leaderMembership || leaderMembership.role !== TeamMemberRole.LEADER) {
      throw new ForbiddenException('Only team leaders can remove members');
    }

    const memberToRemove = members.find((m) => m.userId === memberId);
    if (!memberToRemove) throw new NotFoundException('Member not found in this team');
    if (memberToRemove.role === TeamMemberRole.LEADER) {
      throw new BadRequestException('Cannot remove the team leader');
    }

    await this.db.sql`DELETE FROM team_members WHERE id = ${memberToRemove.id}`;
    return { message: 'Member removed successfully' };
  }
}
