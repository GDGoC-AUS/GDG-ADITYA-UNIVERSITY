import { Injectable, NotFoundException } from '@nestjs/common';
import { IsArray, IsBoolean, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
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

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService
  ) {}

  findPublic(featured?: boolean) {
    return this.prisma.project.findMany({
      where: {
        isPublished: true,
        ...(featured ? { isFeatured: true } : {})
      },
      orderBy: [{ isFeatured: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'desc' }]
    });
  }

  findAllAdmin() {
    return this.prisma.project.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }]
    });
  }

  private async uniqueSlug(base: string, excludeId?: string): Promise<string> {
    let candidate = slugify(base) || 'project';
    let counter = 1;
    while (true) {
      const existing = await this.prisma.project.findUnique({
        where: { slug: candidate },
        select: { id: true }
      });
      if (!existing || existing.id === excludeId) return candidate;
      candidate = `${slugify(base)}-${counter++}`;
    }
  }

  async create(dto: UpsertProjectDto, actorId: string) {
    const slug = await this.uniqueSlug(dto.slug || dto.name);
    const project = await this.prisma.project.create({
      data: {
        name: dto.name.trim(),
        slug,
        description: dto.description.trim(),
        coverImage: dto.coverImage?.trim() || null,
        technologies: dto.technologies ?? [],
        teamMembers: dto.teamMembers ?? [],
        githubUrl: dto.githubUrl?.trim() || null,
        liveDemoUrl: dto.liveDemoUrl?.trim() || null,
        isFeatured: dto.isFeatured ?? false,
        isPublished: dto.isPublished ?? true,
        sortOrder: dto.sortOrder ?? 0
      }
    });
    await this.auditService.log({
      userId: actorId,
      action: 'PROJECT_CREATED',
      entityType: 'Project',
      entityId: project.id,
      metadata: { name: project.name }
    });
    return project;
  }

  async update(id: string, dto: Partial<UpsertProjectDto>, actorId: string) {
    const existing = await this.prisma.project.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Project not found');
    const slug =
      dto.slug || dto.name ? await this.uniqueSlug(dto.slug || dto.name || existing.slug, id) : undefined;

    const updated = await this.prisma.project.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(slug ? { slug } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.coverImage !== undefined ? { coverImage: dto.coverImage?.trim() || null } : {}),
        ...(dto.technologies !== undefined ? { technologies: dto.technologies } : {}),
        ...(dto.teamMembers !== undefined ? { teamMembers: dto.teamMembers } : {}),
        ...(dto.githubUrl !== undefined ? { githubUrl: dto.githubUrl?.trim() || null } : {}),
        ...(dto.liveDemoUrl !== undefined ? { liveDemoUrl: dto.liveDemoUrl?.trim() || null } : {}),
        ...(dto.isFeatured !== undefined ? { isFeatured: dto.isFeatured } : {}),
        ...(dto.isPublished !== undefined ? { isPublished: dto.isPublished } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {})
      }
    });
    await this.auditService.log({
      userId: actorId,
      action: 'PROJECT_UPDATED',
      entityType: 'Project',
      entityId: id
    });
    return updated;
  }

  async remove(id: string, actorId: string) {
    const existing = await this.prisma.project.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Project not found');
    await this.prisma.project.delete({ where: { id } });
    await this.auditService.log({
      userId: actorId,
      action: 'PROJECT_DELETED',
      entityType: 'Project',
      entityId: id
    });
    return { success: true };
  }
}
