import { Injectable, NotFoundException } from '@nestjs/common';
import { ChapterTeamGroup } from '@prisma/client';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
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

@Injectable()
export class TeamMembersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService
  ) {}

  findPublic(group?: ChapterTeamGroup) {
    return this.prisma.chapterMember.findMany({
      where: {
        isActive: true,
        ...(group ? { teamGroup: group } : {})
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
    });
  }

  findAllAdmin() {
    return this.prisma.chapterMember.findMany({
      orderBy: [{ teamGroup: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }]
    });
  }

  async create(dto: UpsertTeamMemberDto, actorId: string) {
    const member = await this.prisma.chapterMember.create({
      data: {
        name: dto.name.trim(),
        role: dto.role.trim(),
        teamGroup: dto.teamGroup,
        bio: dto.bio?.trim() || null,
        photoUrl: dto.photoUrl?.trim() || null,
        githubUrl: dto.githubUrl?.trim() || null,
        linkedinUrl: dto.linkedinUrl?.trim() || null,
        twitterUrl: dto.twitterUrl?.trim() || null,
        websiteUrl: dto.websiteUrl?.trim() || null,
        sortOrder: dto.sortOrder ?? 0,
        isActive: dto.isActive ?? true
      }
    });
    await this.auditService.log({
      userId: actorId,
      action: 'TEAM_MEMBER_CREATED',
      entityType: 'ChapterMember',
      entityId: member.id,
      metadata: { name: member.name }
    });
    return member;
  }

  async update(id: string, dto: Partial<UpsertTeamMemberDto>, actorId: string) {
    const existing = await this.prisma.chapterMember.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Team member not found');

    const updated = await this.prisma.chapterMember.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.role !== undefined ? { role: dto.role.trim() } : {}),
        ...(dto.teamGroup !== undefined ? { teamGroup: dto.teamGroup } : {}),
        ...(dto.bio !== undefined ? { bio: dto.bio?.trim() || null } : {}),
        ...(dto.photoUrl !== undefined ? { photoUrl: dto.photoUrl?.trim() || null } : {}),
        ...(dto.githubUrl !== undefined ? { githubUrl: dto.githubUrl?.trim() || null } : {}),
        ...(dto.linkedinUrl !== undefined ? { linkedinUrl: dto.linkedinUrl?.trim() || null } : {}),
        ...(dto.twitterUrl !== undefined ? { twitterUrl: dto.twitterUrl?.trim() || null } : {}),
        ...(dto.websiteUrl !== undefined ? { websiteUrl: dto.websiteUrl?.trim() || null } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {})
      }
    });
    await this.auditService.log({
      userId: actorId,
      action: 'TEAM_MEMBER_UPDATED',
      entityType: 'ChapterMember',
      entityId: id
    });
    return updated;
  }

  async remove(id: string, actorId: string) {
    const existing = await this.prisma.chapterMember.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Team member not found');
    await this.prisma.chapterMember.delete({ where: { id } });
    await this.auditService.log({
      userId: actorId,
      action: 'TEAM_MEMBER_DELETED',
      entityType: 'ChapterMember',
      entityId: id
    });
    return { success: true };
  }
}
