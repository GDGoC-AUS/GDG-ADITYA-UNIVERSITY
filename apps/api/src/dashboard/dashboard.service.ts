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

    const [metricsRows, recentRegistrations, recentActivity, eventsSummary] = await Promise.all([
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

  async getEmailLogs(filters?: { status?: string; template?: string; limit?: number }) {
    const status = filters?.status || null;
    const template = filters?.template || null;
    const limit = Math.min(Math.max(filters?.limit || 50, 1), 200);

    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        id,
        recipient,
        subject,
        template,
        payload,
        status,
        delivery_status AS "deliveryStatus",
        provider_message_id AS "providerMessageId",
        error_kind AS "errorKind",
        attempts,
        max_attempts AS "maxAttempts",
        last_error AS "lastError",
        next_attempt_at AS "nextAttemptAt",
        last_attempt_at AS "lastAttemptAt",
        sent_at AS "sentAt",
        delivered_at AS "deliveredAt",
        delayed_at AS "delayedAt",
        bounced_at AS "bouncedAt",
        complained_at AS "complainedAt",
        failed_at AS "failedAt",
        dead_lettered_at AS "deadLetteredAt",
        related_entity_type AS "relatedEntityType",
        related_entity_id AS "relatedEntityId",
        created_at AS "createdAt",
        updated_at AS "updatedAt"
      FROM email_delivery_logs
      WHERE (${status}::text IS NULL OR status::text = ${status})
        AND (${template}::text IS NULL OR template = ${template})
      ORDER BY created_at DESC
      LIMIT ${limit}
    `;

    // Strip any legacy sensitive keys (tokens, OTP text, cancellation links) from admin responses
    return rows.map((row) => {
      const rawPayload =
        row.payload && typeof row.payload === 'object' && !Array.isArray(row.payload)
          ? (row.payload as Record<string, unknown>)
          : {};
      const redactedKeys = new Set([
        'text',
        'html',
        'code',
        'otp',
        'token',
        'resetUrl',
        'verificationUrl',
        'cancellationUrl'
      ]);
      const safePayload: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(rawPayload)) {
        if (!redactedKeys.has(k)) safePayload[k] = v;
      }
      return { ...row, payload: safePayload };
    });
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
          queued: number;
          processing: number;
          sent: number;
          delivered: number;
          delayed: number;
          failed: number;
          bounced: number;
          complained: number;
          pending: number;
          pendingRetries: number;
          retryable: number;
          deadLetter: number;
          lastSentAt: Date | null;
          lastDeliveredAt: Date | null;
          webhookEvents24h: number;
        }>
      >`
        SELECT
          COUNT(*) FILTER (WHERE status::text = 'QUEUED')::int AS queued,
          COUNT(*) FILTER (WHERE status::text = 'PROCESSING')::int AS processing,
          COUNT(*) FILTER (WHERE status::text IN ('SENT', 'DELIVERED'))::int AS sent,
          COUNT(*) FILTER (WHERE status::text = 'DELIVERED' OR delivery_status = 'delivered')::int AS delivered,
          COUNT(*) FILTER (WHERE status::text = 'DELAYED' OR delivery_status = 'delayed')::int AS delayed,
          COUNT(*) FILTER (WHERE status::text = 'FAILED')::int AS failed,
          COUNT(*) FILTER (WHERE status::text = 'BOUNCED' OR delivery_status = 'bounced')::int AS bounced,
          COUNT(*) FILTER (WHERE status::text = 'COMPLAINED' OR delivery_status = 'complained')::int AS complained,
          COUNT(*) FILTER (WHERE status::text IN ('PENDING', 'QUEUED'))::int AS pending,
          COUNT(*) FILTER (
            WHERE status::text IN ('FAILED', 'DELAYED')
              AND attempts < COALESCE(max_attempts, 5)
              AND COALESCE(error_kind, '') <> 'PERMANENT'
              AND COALESCE(delivery_status, '') NOT IN ('bounced', 'complained')
          )::int AS "pendingRetries",
          COUNT(*) FILTER (
            WHERE status::text IN ('FAILED', 'PENDING', 'QUEUED', 'DELAYED')
              AND attempts < COALESCE(max_attempts, 5)
              AND COALESCE(error_kind, '') <> 'PERMANENT'
              AND COALESCE(delivery_status, '') NOT IN ('bounced', 'complained')
          )::int AS retryable,
          COUNT(*) FILTER (WHERE status::text = 'DEAD_LETTER')::int AS "deadLetter",
          MAX(sent_at) AS "lastSentAt",
          MAX(delivered_at) AS "lastDeliveredAt",
          (SELECT COUNT(*)::int FROM email_webhook_events WHERE received_at > NOW() - INTERVAL '24 hours') AS "webhookEvents24h"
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
      queued: 0,
      processing: 0,
      sent: 0,
      delivered: 0,
      delayed: 0,
      failed: 0,
      bounced: 0,
      complained: 0,
      pending: 0,
      pendingRetries: 0,
      retryable: 0,
      deadLetter: 0,
      lastSentAt: null,
      lastDeliveredAt: null,
      webhookEvents24h: 0
    };
    const backupRow = backupRows[0];

    const emailStatus: 'healthy' | 'warning' | 'failed' | 'not_configured' =
      !emailProvider.configured
        ? 'not_configured'
        : emailProvider.isTestSender ||
            emailStats.failed > 0 ||
            emailStats.deadLetter > 0 ||
            emailStats.bounced > 0 ||
            emailStats.complained > 0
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
