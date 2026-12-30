import { Injectable, NotFoundException } from '@nestjs/common';
import { ChapterTeamGroup } from '@gdg/types';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { PostgresService } from '../database/postgres.service';
import { AuditService } from '../audit/audit.service';

export class UpsertTeamMemberDto {
  @IsString()
  @MaxLength(120)
  name!: string;

  @IsString()
  @MaxLength(120)
  role!: string;

  @IsEnum(ChapterTeamGroup)
  teamGroup!: ChapterTeamGroup;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  bio?: string;

  @IsOptional()
  @IsString()
  photoUrl?: string;

  @IsOptional()
  @IsString()
  githubUrl?: string;

  @IsOptional()
  @IsString()
  linkedinUrl?: string;

  @IsOptional()
  @IsString()
  twitterUrl?: string;

  @IsOptional()
  @IsString()
  websiteUrl?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

const MEMBER_COLS = `
  id, name, role,
  team_group AS "teamGroup",
  bio,
  photo_url AS "photoUrl",
  github_url AS "githubUrl",
  linkedin_url AS "linkedinUrl",
  twitter_url AS "twitterUrl",
  website_url AS "websiteUrl",
  sort_order AS "sortOrder",
  is_active AS "isActive",
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

@Injectable()
export class TeamMembersService {
  constructor(
    private readonly db: PostgresService,
    private readonly auditService: AuditService
  ) {}

  findPublic(group?: ChapterTeamGroup) {
    return this.db.sql`
      SELECT ${this.db.sql.unsafe(MEMBER_COLS)}
      FROM chapter_members
      WHERE is_active = true
        AND (${group ?? null}::text IS NULL OR team_group::text = ${group ?? null})
      ORDER BY sort_order ASC, created_at ASC
    `;
  }

  findAllAdmin() {
    return this.db.sql`
      SELECT ${this.db.sql.unsafe(MEMBER_COLS)}
      FROM chapter_members
      ORDER BY team_group ASC, sort_order ASC, created_at ASC
    `;
  }

  async create(dto: UpsertTeamMemberDto, actorId: string) {
    const [member] = await this.db.sql<Record<string, unknown>[]>`
      INSERT INTO chapter_members (
        id, name, role, team_group, bio, photo_url, github_url, linkedin_url,
        twitter_url, website_url, sort_order, is_active, created_at, updated_at
      )
      VALUES (
        gen_random_uuid(),
        ${dto.name.trim()},
        ${dto.role.trim()},
        ${dto.teamGroup},
        ${dto.bio?.trim() || null},
        ${dto.photoUrl?.trim() || null},
        ${dto.githubUrl?.trim() || null},
        ${dto.linkedinUrl?.trim() || null},
        ${dto.twitterUrl?.trim() || null},
        ${dto.websiteUrl?.trim() || null},
        ${dto.sortOrder ?? 0},
        ${dto.isActive ?? true},
        NOW(),
        NOW()
      )
      RETURNING ${this.db.sql.unsafe(MEMBER_COLS)}
    `;
    await this.auditService.log({
      userId: actorId,
      action: 'TEAM_MEMBER_CREATED',
      entityType: 'ChapterMember',
      entityId: String(member.id),
      metadata: { name: member.name }
    });
    return member;
  }

  async update(id: string, dto: Partial<UpsertTeamMemberDto>, actorId: string) {
    const existing = await this.db.sql`SELECT id FROM chapter_members WHERE id = ${id} LIMIT 1`;
    if (existing.length === 0) throw new NotFoundException('Team member not found');

    const [updated] = await this.db.sql`
      UPDATE chapter_members
      SET
        name = ${dto.name !== undefined ? dto.name.trim() : this.db.sql`name`},
        role = ${dto.role !== undefined ? dto.role.trim() : this.db.sql`role`},
        team_group = ${dto.teamGroup !== undefined ? dto.teamGroup : this.db.sql`team_group`},
        bio = ${dto.bio !== undefined ? dto.bio?.trim() || null : this.db.sql`bio`},
        photo_url = ${dto.photoUrl !== undefined ? dto.photoUrl?.trim() || null : this.db.sql`photo_url`},
        github_url = ${dto.githubUrl !== undefined ? dto.githubUrl?.trim() || null : this.db.sql`github_url`},
        linkedin_url = ${dto.linkedinUrl !== undefined ? dto.linkedinUrl?.trim() || null : this.db.sql`linkedin_url`},
        twitter_url = ${dto.twitterUrl !== undefined ? dto.twitterUrl?.trim() || null : this.db.sql`twitter_url`},
        website_url = ${dto.websiteUrl !== undefined ? dto.websiteUrl?.trim() || null : this.db.sql`website_url`},
        sort_order = ${dto.sortOrder !== undefined ? dto.sortOrder : this.db.sql`sort_order`},
        is_active = ${dto.isActive !== undefined ? dto.isActive : this.db.sql`is_active`},
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING ${this.db.sql.unsafe(MEMBER_COLS)}
    `;
    await this.auditService.log({
      userId: actorId,
      action: 'TEAM_MEMBER_UPDATED',
      entityType: 'ChapterMember',
      entityId: id
    });
    return updated;
  }

  async remove(id: string, actorId: string) {
    const existing = await this.db.sql`SELECT id FROM chapter_members WHERE id = ${id} LIMIT 1`;
    if (existing.length === 0) throw new NotFoundException('Team member not found');
    await this.db.sql`DELETE FROM chapter_members WHERE id = ${id}`;
    await this.auditService.log({
      userId: actorId,
      action: 'TEAM_MEMBER_DELETED',
      entityType: 'ChapterMember',
      entityId: id
    });
    return { success: true };
  }
}
