import { Injectable, Logger } from '@nestjs/common';
import { PostgresService } from '../database/postgres.service';
import { formatSafeDatabaseError } from '../database/postgres.errors';

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly db: PostgresService) {}

  async log(entry: {
    userId: string;
    action: string;
    entityType: string;
    entityId: string;
    metadata?: Record<string, unknown>;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<void> {
    try {
      const metadata =
        entry.metadata !== undefined
          ? this.db.json(JSON.parse(JSON.stringify(entry.metadata)))
          : null;
      await this.db.sql`
        INSERT INTO audit_logs (id, user_id, action, entity_type, entity_id, metadata, ip_address, user_agent, occurred_at)
        VALUES (
          gen_random_uuid(),
          ${entry.userId},
          ${entry.action},
          ${entry.entityType},
          ${entry.entityId},
          ${metadata},
          ${entry.ipAddress ?? null},
          ${entry.userAgent?.slice(0, 255) ?? null},
          NOW()
        )
      `;
    } catch (error) {
      this.logger.warn(
        `Failed to write audit log (${entry.action}): ${formatSafeDatabaseError(error)}`
      );
    }
  }

  async recent(limit = 20) {
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        a.id,
        a.action,
        a.entity_type AS "entityType",
        a.entity_id AS "entityId",
        a.metadata,
        a.ip_address AS "ipAddress",
        a.user_agent AS "userAgent",
        a.occurred_at AS "occurredAt",
        a.user_id AS "userId",
        u.id AS "user__id",
        u.name AS "user__name",
        u.email AS "user__email",
        u.role AS "user__role"
      FROM audit_logs a
      LEFT JOIN users u ON u.id = a.user_id
      ORDER BY a.occurred_at DESC
      LIMIT ${safeLimit}
    `;

    return rows.map((r) => ({
      id: r.id,
      action: r.action,
      entityType: r.entityType,
      entityId: r.entityId,
      metadata: r.metadata,
      ipAddress: r.ipAddress,
      userAgent: r.userAgent,
      occurredAt: r.occurredAt,
      userId: r.userId,
      user: r.user__id
        ? {
            id: r.user__id,
            name: r.user__name,
            email: r.user__email,
            role: r.user__role
          }
        : null
    }));
  }
}
