import { Injectable, NotFoundException } from '@nestjs/common';
import { IsArray, IsBoolean, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { PostgresService } from '../database/postgres.service';
import { AuditService } from '../audit/audit.service';

export class UpsertProjectDto {
  @IsString()
  @MaxLength(160)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  slug?: string;

  @IsString()
  @MaxLength(4000)
  description!: string;

  @IsOptional()
  @IsString()
  coverImage?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  technologies?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  teamMembers?: string[];

  @IsOptional()
  @IsString()
  githubUrl?: string;

  @IsOptional()
  @IsString()
  liveDemoUrl?: string;

  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;

  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

const PROJECT_COLS = `
  id, name, slug, description,
  cover_image AS "coverImage",
  technologies,
  team_members AS "teamMembers",
  github_url AS "githubUrl",
  live_demo_url AS "liveDemoUrl",
  is_featured AS "isFeatured",
  is_published AS "isPublished",
  sort_order AS "sortOrder",
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

@Injectable()
export class ProjectsService {
  constructor(
    private readonly db: PostgresService,
    private readonly auditService: AuditService
  ) {}

  findPublic(featured?: boolean) {
    return this.db.sql`
      SELECT ${this.db.sql.unsafe(PROJECT_COLS)}
      FROM projects
      WHERE is_published = true
        AND (${Boolean(featured)} = false OR is_featured = true)
      ORDER BY is_featured DESC, sort_order ASC, created_at DESC
    `;
  }

  findAllAdmin() {
    return this.db.sql`
      SELECT ${this.db.sql.unsafe(PROJECT_COLS)}
      FROM projects
      ORDER BY sort_order ASC, created_at DESC
    `;
  }

  private async uniqueSlug(base: string, excludeId?: string): Promise<string> {
    const normalized = slugify(base) || 'project';
    let candidate = normalized;
    let counter = 1;
    while (true) {
      const existing = await this.db.sql<Array<{ id: string }>>`
        SELECT id FROM projects WHERE slug = ${candidate} LIMIT 1
      `;
      if (!existing[0] || existing[0].id === excludeId) return candidate;
      candidate = `${normalized}-${counter++}`;
    }
  }

  async create(dto: UpsertProjectDto, actorId: string) {
    const slug = await this.uniqueSlug(dto.slug || dto.name);
    const [project] = await this.db.sql<Record<string, unknown>[]>`
      INSERT INTO projects (
        id, name, slug, description, cover_image, technologies, team_members,
        github_url, live_demo_url, is_featured, is_published, sort_order,
        created_at, updated_at
      )
      VALUES (
        gen_random_uuid(),
        ${dto.name.trim()},
        ${slug},
        ${dto.description.trim()},
        ${dto.coverImage?.trim() || null},
        ${dto.technologies ?? []},
        ${dto.teamMembers ?? []},
        ${dto.githubUrl?.trim() || null},
        ${dto.liveDemoUrl?.trim() || null},
        ${dto.isFeatured ?? false},
        ${dto.isPublished ?? true},
        ${dto.sortOrder ?? 0},
        NOW(),
        NOW()
      )
      RETURNING ${this.db.sql.unsafe(PROJECT_COLS)}
    `;
    await this.auditService.log({
      userId: actorId,
      action: 'PROJECT_CREATED',
      entityType: 'Project',
      entityId: String(project.id),
      metadata: { name: project.name }
    });
    return project;
  }

  async update(id: string, dto: Partial<UpsertProjectDto>, actorId: string) {
    const existing = await this.db.sql<Array<{ id: string; slug: string }>>`
      SELECT id, slug FROM projects WHERE id = ${id} LIMIT 1
    `;
    if (!existing[0]) throw new NotFoundException('Project not found');
    const slug =
      dto.slug || dto.name
        ? await this.uniqueSlug(dto.slug || dto.name || existing[0].slug, id)
        : undefined;

    const [updated] = await this.db.sql`
      UPDATE projects
      SET
        name = ${dto.name !== undefined ? dto.name.trim() : this.db.sql`name`},
        slug = ${slug ?? this.db.sql`slug`},
        description = ${dto.description !== undefined ? dto.description.trim() : this.db.sql`description`},
        cover_image = ${dto.coverImage !== undefined ? dto.coverImage?.trim() || null : this.db.sql`cover_image`},
        technologies = ${dto.technologies !== undefined ? dto.technologies : this.db.sql`technologies`},
        team_members = ${dto.teamMembers !== undefined ? dto.teamMembers : this.db.sql`team_members`},
        github_url = ${dto.githubUrl !== undefined ? dto.githubUrl?.trim() || null : this.db.sql`github_url`},
        live_demo_url = ${dto.liveDemoUrl !== undefined ? dto.liveDemoUrl?.trim() || null : this.db.sql`live_demo_url`},
        is_featured = ${dto.isFeatured !== undefined ? dto.isFeatured : this.db.sql`is_featured`},
        is_published = ${dto.isPublished !== undefined ? dto.isPublished : this.db.sql`is_published`},
        sort_order = ${dto.sortOrder !== undefined ? dto.sortOrder : this.db.sql`sort_order`},
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING ${this.db.sql.unsafe(PROJECT_COLS)}
    `;
    await this.auditService.log({
      userId: actorId,
      action: 'PROJECT_UPDATED',
      entityType: 'Project',
      entityId: id
    });
    return updated;
  }

  async remove(id: string, actorId: string) {
    const existing = await this.db.sql`SELECT id FROM projects WHERE id = ${id} LIMIT 1`;
    if (existing.length === 0) throw new NotFoundException('Project not found');
    await this.db.sql`DELETE FROM projects WHERE id = ${id}`;
    await this.auditService.log({
      userId: actorId,
      action: 'PROJECT_DELETED',
      entityType: 'Project',
      entityId: id
    });
    return { success: true };
  }
}
