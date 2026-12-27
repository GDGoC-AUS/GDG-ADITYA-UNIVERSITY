import { Injectable } from '@nestjs/common';
import { EventStatus, RegistrationStatus } from '@gdg/types';
import { PostgresService } from '../database/postgres.service';
import { AuditService } from '../audit/audit.service';
import { EmailService } from '../auth/email.service';
import { StorageService } from '../storage/storage.service';
import { RuntimeMetricsService } from '../common/metrics/runtime-metrics.service';
import {
  APP_MEDIA_BUDGET_BYTES,
  USER_PRIVATE_BUDGET_BYTES
} from '../storage/storage-provider.interface';

@Injectable()
export class DashboardService {
  private readonly startedAt = Date.now();

  constructor(
    private readonly db: PostgresService,
    private readonly auditService: AuditService,
    private readonly emailService: EmailService,
    private readonly storageService: StorageService,
    private readonly metrics: RuntimeMetricsService
  ) {}

  async getOverview() {
    const publishedStatuses = [
      EventStatus.PUBLISHED,
      EventStatus.REGISTRATION_OPEN,
      EventStatus.REGISTRATION_CLOSED,
      EventStatus.ONGOING,
      EventStatus.COMPLETED
    ];
    const upcomingStatuses = [
      EventStatus.PUBLISHED,
      EventStatus.REGISTRATION_OPEN,
      EventStatus.ONGOING
    ];

    const [
      metricsRows,
      recentRegistrations,
      recentActivity,
      eventsSummary
    ] = await Promise.all([
      this.db.sql<
        Array<{
          totalPublishedEvents: number;
          upcomingEvents: number;
          totalRegistrations: number;
          confirmedRegistrations: number;
          waitlistedRegistrations: number;
          checkedInCount: number;
          teamCount: number;
          projectCount: number;
          articleCount: number;
          unreadMessages: number;
        }>
      >`
        SELECT
          (SELECT COUNT(*)::int FROM events WHERE archived_at IS NULL AND status::text = ANY(${publishedStatuses})) AS "totalPublishedEvents",
          (SELECT COUNT(*)::int FROM events WHERE archived_at IS NULL AND status::text = ANY(${upcomingStatuses}) AND (start_date >= NOW() OR start_date IS NULL)) AS "upcomingEvents",
          (SELECT COUNT(*)::int FROM registrations WHERE status::text <> ${RegistrationStatus.CANCELLED}) AS "totalRegistrations",
          (SELECT COUNT(*)::int FROM registrations WHERE status::text = ${RegistrationStatus.CONFIRMED}) AS "confirmedRegistrations",
          (SELECT COUNT(*)::int FROM registrations WHERE status::text = ${RegistrationStatus.WAITLISTED}) AS "waitlistedRegistrations",
          (SELECT COUNT(*)::int FROM registrations WHERE checked_in_at IS NOT NULL) AS "checkedInCount",
          (SELECT COUNT(*)::int FROM chapter_members WHERE is_active = true) AS "teamCount",
          (SELECT COUNT(*)::int FROM projects WHERE is_published = true) AS "projectCount",
          (SELECT COUNT(*)::int FROM articles) AS "articleCount",
          (SELECT COUNT(*)::int FROM contact_messages WHERE status::text = 'NEW') AS "unreadMessages"
      `,
      this.db.sql<Record<string, unknown>[]>`
        SELECT
          r.id,
          r.registration_number AS "registrationNumber",
          r.full_name AS "fullName",
          r.email,
          r.department,
          r.academic_year AS "academicYear",
          r.status,
          r.checked_in_at AS "checkedInAt",
          r.created_at AS "createdAt",
          e.id AS "eventId",
          e.title AS "eventTitle",
          e.slug AS "eventSlug",
          u.name AS "userName",
          u.email AS "userEmail"
        FROM registrations r
        LEFT JOIN events e ON e.id = r.event_id
        LEFT JOIN users u ON u.id = r.user_id
        ORDER BY r.created_at DESC
        LIMIT 10
      `,
      this.auditService.recent(12),
      this.db.sql<
        Array<{
          id: string;
          title: string;
          capacity: number | null;
          status: string;
          registered: number;
        }>
      >`
        SELECT
          e.id,
          e.title,
          e.capacity,
          e.status,
          COUNT(r.id) FILTER (WHERE r.status::text = ANY(${[RegistrationStatus.CONFIRMED, RegistrationStatus.PENDING]}))::int AS registered
        FROM events e
        LEFT JOIN registrations r ON r.event_id = e.id
        WHERE e.archived_at IS NULL
        GROUP BY e.id
        ORDER BY e.created_at DESC
        LIMIT 8
      `
    ]);

    return {
      metrics: metricsRows[0],
      recentRegistrations: recentRegistrations.map((r) => ({
        id: r.id,
        registrationNumber: r.registrationNumber,
        name: r.fullName || r.userName || 'Attendee',
        email: r.email || r.userEmail || '',
        department: r.department,
        academicYear: r.academicYear,
        status: r.status,
        checkedInAt: r.checkedInAt,
        createdAt: r.createdAt,
        event: r.eventId ? { id: r.eventId, title: r.eventTitle, slug: r.eventSlug } : null
      })),
      recentActivity,
      registrationByEvent: eventsSummary
    };
  }

  getEmailLogs() {
    return this.db.sql`
      SELECT
        id, recipient, subject, template, payload, status, attempts,
        last_error AS "lastError",
        sent_at AS "sentAt",
        related_entity_type AS "relatedEntityType",
        related_entity_id AS "relatedEntityId",
        created_at AS "createdAt",
        updated_at AS "updatedAt"
      FROM email_delivery_logs
      ORDER BY created_at DESC
      LIMIT 50
    `;
  }

  retryFailedEmails() {
    return this.emailService.retryFailed(25);
  }

  async getOperations() {
    const dbStart = Date.now();
    let dbStatus: 'healthy' | 'failed' = 'healthy';
    let dbLatencyMs = 0;
    try {
      const ok = await this.db.ping();
      dbLatencyMs = Date.now() - dbStart;
      if (!ok) dbStatus = 'failed';
    } catch {
      dbLatencyMs = Date.now() - dbStart;
      dbStatus = 'failed';
    }

    const [
      countsRows,
      emailStatsRows,
      securityRows,
      backupRows,
      recentEmailLogs,
      recentAudit,
      privateBytes,
      publicBytes
    ] = await Promise.all([
      this.db.sql<
        Array<{
          users: number;
          events: number;
          registrations: number;
          projects: number;
          articles: number;
          announcements: number;
          contactMessages: number;
        }>
      >`
        SELECT
          (SELECT COUNT(*)::int FROM users WHERE archived_at IS NULL) AS users,
          (SELECT COUNT(*)::int FROM events WHERE archived_at IS NULL) AS events,
          (SELECT COUNT(*)::int FROM registrations) AS registrations,
          (SELECT COUNT(*)::int FROM projects) AS projects,
          (SELECT COUNT(*)::int FROM articles) AS articles,
          (SELECT COUNT(*)::int FROM announcements) AS announcements,
          (SELECT COUNT(*)::int FROM contact_messages) AS "contactMessages"
      `,
      this.db.sql<
        Array<{
          sent: number;
          failed: number;
          pending: number;
          retryable: number;
          lastSentAt: Date | null;
        }>
      >`
        SELECT
          COUNT(*) FILTER (WHERE status::text = 'SENT')::int AS sent,
          COUNT(*) FILTER (WHERE status::text = 'FAILED')::int AS failed,
          COUNT(*) FILTER (WHERE status::text = 'PENDING')::int AS pending,
          COUNT(*) FILTER (WHERE status::text IN ('FAILED', 'PENDING') AND attempts < 3)::int AS retryable,
          MAX(sent_at) AS "lastSentAt"
        FROM email_delivery_logs
      `,
      this.db.sql<Array<{ failedLogins24h: number; activeSessions: number }>>`
        SELECT
          (SELECT COUNT(*)::int FROM audit_logs WHERE action IN ('AUTH_LOGIN_FAILED', 'AUTH_LOGIN_LOCKED') AND occurred_at > NOW() - INTERVAL '24 hours') AS "failedLogins24h",
          (SELECT COUNT(*)::int FROM sessions WHERE expires_at > NOW()) AS "activeSessions"
      `,
      this.db.sql<Array<{ value: Record<string, unknown>; updatedAt: Date }>>`
        SELECT value, updated_at AS "updatedAt"
        FROM site_settings
        WHERE key = 'backup_status'
        LIMIT 1
      `,
      this.getEmailLogs(),
      this.auditService.recent(20),
      this.storageService.getAggregateUsageBytes('user_private').catch(() => 0),
      this.storageService.getAggregateUsageBytes('app_media').catch(() => 0)
    ]);

    const emailProvider = this.emailService.getProviderSummary();
    const storageStatus = this.storageService.getStatus();
    const emailStats = emailStatsRows[0] ?? {
      sent: 0,
      failed: 0,
      pending: 0,
      retryable: 0,
      lastSentAt: null
    };
    const backupRow = backupRows[0];

    const emailStatus: 'healthy' | 'warning' | 'failed' | 'not_configured' =
      !emailProvider.configured
        ? 'not_configured'
        : emailProvider.isTestSender || emailStats.failed > 0
          ? 'warning'
          : 'healthy';

    const storageUsageStatus: 'healthy' | 'warning' | 'not_configured' = !storageStatus.configured
      ? 'not_configured'
      : privateBytes / USER_PRIVATE_BUDGET_BYTES > 0.85 ||
          publicBytes / APP_MEDIA_BUDGET_BYTES > 0.85
        ? 'warning'
        : 'healthy';

    return {
      generatedAt: new Date().toISOString(),
      service: {
        name: 'gdg-aditya-api',
        version: '0.1.0',
        nodeVersion: process.version,
        environment: process.env.NODE_ENV || 'development',
        uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000)
      },
      database: {
        status: dbStatus,
        latencyMs: dbLatencyMs,
        pool: this.db.getPoolMetadata()
      },
      storage: {
        status: storageUsageStatus,
        provider: storageStatus.provider,
        configured: storageStatus.configured,
        s3Configured: storageStatus.s3Configured,
        supabaseConfigured: storageStatus.supabaseConfigured,
        privateBucket: {
          name: storageStatus.buckets.userPrivate.name,
          usedBytes: privateBytes,
          budgetBytes: USER_PRIVATE_BUDGET_BYTES
        },
        publicBucket: {
          name: storageStatus.buckets.appMedia.name,
          usedBytes: publicBytes,
          budgetBytes: APP_MEDIA_BUDGET_BYTES
        }
      },
      email: {
        status: emailStatus,
        provider: emailProvider,
        stats: emailStats,
        recentLogs: recentEmailLogs
      },
      backup: backupRow
        ? {
            status: 'healthy' as const,
            recordedAt: backupRow.updatedAt,
            details: backupRow.value
          }
        : {
            status: 'not_verified' as const,
            recordedAt: null,
            details: {
              message:
                'No verified backup or restore drill record has been recorded yet. See docs/OPERATIONS_AND_RECOVERY.md.'
            }
          },
      counts: countsRows[0],
      security: {
        failedLogins24h: securityRows[0]?.failedLogins24h ?? 0,
        activeSessions: securityRows[0]?.activeSessions ?? 0,
        recentAudit
      },
      runtime: this.metrics.snapshot()
    };
  }
}
