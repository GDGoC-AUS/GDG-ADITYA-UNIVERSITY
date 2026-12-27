import { ForbiddenException, Injectable } from '@nestjs/common';
import { UserRole } from '@gdg/types';
import { IsDefined, IsOptional, IsString } from 'class-validator';
import { PostgresService } from '../database/postgres.service';
import { AuditService } from '../audit/audit.service';

export class UpdateSettingDto {
  @IsDefined()
  value!: unknown;

  @IsOptional()
  @IsString()
  description?: string;
}

const PUBLIC_SETTING_KEYS = ['site_profile', 'collage_photos', 'faqs'];

@Injectable()
export class SettingsService {
  constructor(
    private readonly db: PostgresService,
    private readonly auditService: AuditService
  ) {}

  async getPublicSettings(): Promise<Record<string, unknown>> {
    const rows = await this.db.sql<Array<{ key: string; value: unknown }>>`
      SELECT key, value
      FROM site_settings
      WHERE key = ANY(${PUBLIC_SETTING_KEYS})
    `;
    const map: Record<string, unknown> = {};
    for (const row of rows) {
      map[row.key] = row.value;
    }
    return map;
  }

  getAllAdmin() {
    return this.db.sql`
      SELECT id, key, value, description, updated_at AS "updatedAt"
      FROM site_settings
      ORDER BY key ASC
    `;
  }

  async upsert(key: string, dto: UpdateSettingDto, actorId: string, actorRole?: UserRole) {
    const safeKey = key
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_');

    // Protect official support email inside site_profile so only SUPER_ADMIN can override it.
    if (safeKey === 'site_profile' && dto.value && typeof dto.value === 'object') {
      const nextEmail = String((dto.value as Record<string, unknown>).email ?? '')
        .trim()
        .toLowerCase();
      const officialSupport = (process.env.SUPPORT_EMAIL || 'gdgaus.support@gmail.com')
        .trim()
        .toLowerCase();
      if (
        nextEmail &&
        nextEmail !== officialSupport &&
        actorRole &&
        actorRole !== UserRole.SUPER_ADMIN
      ) {
        const existingRows = await this.db.sql<Array<{ value: Record<string, unknown> }>>`
          SELECT value FROM site_settings WHERE key = 'site_profile' LIMIT 1
        `;
        const currentEmail = String(existingRows[0]?.value?.email ?? officialSupport)
          .trim()
          .toLowerCase();
        if (nextEmail !== currentEmail) {
          throw new ForbiddenException(
            'Only a SUPER_ADMIN may change the official chapter contact email.'
          );
        }
      }
    }

    const jsonVal = this.db.json(dto.value);
    const [saved] = await this.db.sql<Record<string, unknown>[]>`
      INSERT INTO site_settings (id, key, value, description, updated_at)
      VALUES (gen_random_uuid(), ${safeKey}, ${jsonVal}, ${dto.description ?? null}, NOW())
      ON CONFLICT (key) DO UPDATE SET
        value = EXCLUDED.value,
        description = CASE WHEN ${dto.description !== undefined} THEN EXCLUDED.description ELSE site_settings.description END,
        updated_at = NOW()
      RETURNING id, key, value, description, updated_at AS "updatedAt"
    `;
    await this.auditService.log({
      userId: actorId,
      action: 'SITE_SETTING_UPDATED',
      entityType: 'SiteSetting',
      entityId: String(saved.id),
      metadata: { key: safeKey }
    });
    return saved;
  }
}
