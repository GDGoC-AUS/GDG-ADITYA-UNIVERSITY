import { Injectable } from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

export class UpdateSettingDto {
  value!: unknown;

  @IsOptional()
  @IsString()
  description?: string;
}

const PUBLIC_SETTING_KEYS = new Set(['site_profile', 'collage_photos', 'faqs']);

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService
  ) {}

  async getPublicSettings(): Promise<Record<string, unknown>> {
    const rows = await this.prisma.siteSetting.findMany({
      where: { key: { in: Array.from(PUBLIC_SETTING_KEYS) } }
    });
    const map: Record<string, unknown> = {};
    for (const row of rows) {
      map[row.key] = row.value;
    }
    return map;
  }

  getAllAdmin() {
    return this.prisma.siteSetting.findMany({ orderBy: { key: 'asc' } });
  }

  async upsert(key: string, dto: UpdateSettingDto, actorId: string) {
    const safeKey = key.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    const saved = await this.prisma.siteSetting.upsert({
      where: { key: safeKey },
      update: {
        value: dto.value as never,
        ...(dto.description !== undefined ? { description: dto.description } : {})
      },
      create: {
        key: safeKey,
        value: dto.value as never,
        description: dto.description
      }
    });
    await this.auditService.log({
      userId: actorId,
      action: 'SITE_SETTING_UPDATED',
      entityType: 'SiteSetting',
      entityId: saved.id,
      metadata: { key: safeKey }
    });
    return saved;
  }
}
