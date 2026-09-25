import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface AuditContext {
  userId: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Record an audit log entry for an administrative or important mutation.
   * Failures are logged but never thrown — audit logging must never block
   * the primary operation.
   */
  async log(ctx: AuditContext): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          action: ctx.action,
          entityType: ctx.entityType,
          entityId: ctx.entityId,
          userId: ctx.userId,
          metadata:
            ctx.metadata !== undefined ? (ctx.metadata as Prisma.InputJsonValue) : Prisma.DbNull,
          ipAddress: ctx.ipAddress ?? null,
          userAgent: ctx.userAgent ?? null
        }
      });
    } catch (err) {
      this.logger.error(
        `Failed to write audit log [${ctx.action}] for ${ctx.entityType}/${ctx.entityId}: ${(err as Error).message}`
      );
    }
  }
}
