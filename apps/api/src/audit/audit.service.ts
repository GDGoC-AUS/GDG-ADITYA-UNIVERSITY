import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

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
      await this.prisma.auditLog.create({
        data: {
          userId: entry.userId,
          action: entry.action,
          entityType: entry.entityType,
          entityId: entry.entityId,
          metadata: entry.metadata ? (JSON.parse(JSON.stringify(entry.metadata)) as never) : undefined,
          ipAddress: entry.ipAddress,
          userAgent: entry.userAgent?.slice(0, 255)
        }
      });
    } catch (error) {
      this.logger.warn(`Failed to write audit log (${entry.action}): ${error}`);
    }
  }

  async recent(limit = 20) {
    return this.prisma.auditLog.findMany({
      orderBy: { occurredAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 100),
      include: {
        user: { select: { id: true, name: true, email: true, role: true } }
      }
    });
  }
}
