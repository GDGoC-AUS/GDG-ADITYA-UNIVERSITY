import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventStatus, RegistrationStatus } from '@gdg/types';
import { PostgresService } from '../database/postgres.service';
import { EmailService, OutboxProcessSummary } from './email.service';

export interface ReminderEnqueueSummary {
  windowsHours: number[];
  eventsChecked: number;
  enqueued: number;
  duplicates: number;
}

export interface EmailWorkerRunResult {
  ranAt: string;
  outbox: OutboxProcessSummary | null;
  reminders: ReminderEnqueueSummary | null;
}

/**
 * Scheduled worker service for Render Free + external cron invocation.
 * Performs two idempotent duties:
 *   1. Enqueues due event reminders (default 24h and 2h windows, configurable)
 *   2. Processes queued / retryable transactional outbox jobs with SKIP LOCKED
 */
@Injectable()
export class EmailWorkerService {
  private readonly logger = new Logger(EmailWorkerService.name);

  constructor(
    private readonly db: PostgresService,
    private readonly emailService: EmailService,
    private readonly configService: ConfigService
  ) {}

  getReminderWindowsHours(): number[] {
    const configured = this.configService.get<number[]>('emailReminderWindowsHours');
    if (Array.isArray(configured) && configured.length > 0) {
      return [...new Set(configured.filter((h) => Number.isFinite(h) && h > 0))].sort(
        (a, b) => b - a
      );
    }
    return [24, 2];
  }

  async run(options?: {
    runOutbox?: boolean;
    runReminders?: boolean;
    limit?: number;
  }): Promise<EmailWorkerRunResult> {
    const runOutbox = options?.runOutbox !== false;
    const runReminders = options?.runReminders !== false;

    const reminders = runReminders ? await this.enqueueDueEventReminders() : null;
    const outbox = runOutbox ? await this.emailService.processOutboxBatch(options?.limit) : null;

    this.logger.log(
      `Email worker run completed (remindersEnqueued=${reminders?.enqueued ?? 0}, outboxClaimed=${outbox?.claimed ?? 0}, accepted=${outbox?.accepted ?? 0}, retried=${outbox?.retried ?? 0}, deadLettered=${outbox?.deadLettered ?? 0})`
    );

    return {
      ranAt: new Date().toISOString(),
      outbox,
      reminders
    };
  }

  async enqueueDueEventReminders(now: Date = new Date()): Promise<ReminderEnqueueSummary> {
    const windowsHours = this.getReminderWindowsHours();
    if (!this.db.isConfigured || windowsHours.length === 0) {
      return { windowsHours, eventsChecked: 0, enqueued: 0, duplicates: 0 };
    }

    const maxWindowHours = windowsHours[0];
    const upperBound = new Date(now.getTime() + maxWindowHours * 3600_000);
    const eligibleEventStatuses = [
      EventStatus.PUBLISHED,
      EventStatus.REGISTRATION_OPEN,
      EventStatus.REGISTRATION_CLOSED
    ];

    const events = await this.db.sql<
      Array<{
        id: string;
        title: string;
        slug: string;
        mode: string | null;
        startDate: Date;
        venueText: string | null;
        venueName: string | null;
      }>
    >`
      SELECT
        e.id,
        e.title,
        e.slug,
        e.mode,
        e.start_date AS "startDate",
        e.venue_text AS "venueText",
        v.name AS "venueName"
      FROM events e
      LEFT JOIN venues v ON v.id = e.venue_id
      WHERE e.archived_at IS NULL
        AND e.status::text = ANY(${eligibleEventStatuses})
        AND e.start_date IS NOT NULL
        AND e.start_date > ${now}
        AND e.start_date <= ${upperBound}
      ORDER BY e.start_date ASC
    `;

    let enqueued = 0;
    let duplicates = 0;
    const recentCutoff = new Date(now.getTime() - 30 * 60_000);

    for (const event of events) {
      const hoursUntilStart = (new Date(event.startDate).getTime() - now.getTime()) / 3600_000;
      const selectedWindow = this.selectReminderWindow(hoursUntilStart, windowsHours);
      if (selectedWindow === null) continue;

      const registrations = await this.db.sql<
        Array<{
          id: string;
          registrationNumber: string | null;
          email: string | null;
          name: string | null;
          createdAt: Date;
        }>
      >`
        SELECT
          r.id,
          r.registration_number AS "registrationNumber",
          COALESCE(r.email, u.email) AS email,
          COALESCE(r.full_name, u.name, 'Attendee') AS name,
          r.created_at AS "createdAt"
        FROM registrations r
        LEFT JOIN users u ON u.id = r.user_id
        WHERE r.event_id = ${event.id}
          AND r.status::text = ANY(${[RegistrationStatus.CONFIRMED, RegistrationStatus.PENDING]})
          AND r.created_at <= ${recentCutoff}
          AND COALESCE(r.email, u.email) IS NOT NULL
        ORDER BY r.created_at ASC
      `;

      const venue = event.venueText || event.venueName || null;

      for (const reg of registrations) {
        if (!reg.email) continue;
        const result = await this.emailService.enqueue(
          this.emailService.buildEventReminderOptions({
            to: reg.email,
            name: reg.name || 'Attendee',
            eventTitle: event.title,
            eventId: event.id,
            eventDate: event.startDate,
            eventSlug: event.slug,
            eventMode: event.mode,
            venue,
            registrationId: reg.id,
            registrationNumber: reg.registrationNumber || undefined,
            windowHours: selectedWindow
          })
        );
        if (result.enqueued) enqueued += 1;
        else if (result.duplicate) duplicates += 1;
      }
    }

    return { windowsHours, eventsChecked: events.length, enqueued, duplicates };
  }

  /**
   * Selects the tightest matching reminder window for an upcoming event.
   * For sorted windows [24, 2]:
   *   - 2h < hoursUntilStart <= 24h -> 24
   *   - 0  < hoursUntilStart <= 2h  -> 2
   * Prevents sending a stale 24h reminder if the event is already inside the 2h window.
   */
  private selectReminderWindow(hoursUntilStart: number, windowsDesc: number[]): number | null {
    if (hoursUntilStart <= 0) return null;
    for (let i = 0; i < windowsDesc.length; i += 1) {
      const upper = windowsDesc[i];
      const lower = i + 1 < windowsDesc.length ? windowsDesc[i + 1] : 0;
      if (hoursUntilStart <= upper && hoursUntilStart > lower) {
        return upper;
      }
    }
    return null;
  }
}
