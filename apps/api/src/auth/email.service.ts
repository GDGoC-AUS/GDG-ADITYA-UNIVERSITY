import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailDeliveryStatus, EmailErrorKind, EmailStatus } from '@gdg/types';
import * as crypto from 'crypto';
import { PostgresService, PostgresTransaction } from '../database/postgres.service';
import { formatSafeDatabaseError } from '../database/postgres.errors';
import {
  EMAIL_TEMPLATE_VERSION,
  EmailBrandContext,
  isValidEmailAddress,
  renderAdminCancellationNotificationEmail,
  renderAdminOtpEmail,
  renderAdminRegistrationNotificationEmail,
  renderContactAcknowledgementEmail,
  renderContactNotificationEmail,
  renderEmailVerificationEmail,
  renderEventCancelledEmail,
  renderEventReminderEmail,
  renderEventUpdatedEmail,
  renderNotificationEmail,
  renderPasswordResetEmail,
  renderRegistrationCancelledEmail,
  renderRegistrationConfirmationEmail,
  renderRegistrationWaitlistedEmail,
  renderSecurityNotificationEmail,
  renderTeamInvitationEmail,
  renderWaitlistPromotedEmail,
  sanitizeSubject
} from './email-templates';

export interface EmailSendOptions {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  idempotencyKey?: string;
  template: string;
  payload?: Record<string, unknown>;
  relatedEntityType?: string;
  relatedEntityId?: string;
  sensitive?: boolean;
  maxAttempts?: number;
}

export interface EmailEnqueueResult {
  enqueued: boolean;
  duplicate: boolean;
  invalidRecipient?: boolean;
  logId?: string;
}

export interface OutboxProcessSummary {
  claimed: number;
  accepted: number;
  retried: number;
  deadLettered: number;
  skippedConfig: number;
}

export interface WebhookEventMeta {
  svixId?: string;
  rawPayload?: Record<string, unknown>;
}

const RESEND_TIMEOUT_MS = 10_000;
const STALE_LOCK_MINUTES = 5;
const BACKOFF_MINUTES = [1, 5, 15, 60, 240, 360];
const TERMINAL_DELIVERY_STATUSES: ReadonlySet<string> = new Set([
  EmailStatus.DELIVERED,
  EmailStatus.BOUNCED,
  EmailStatus.COMPLAINED
]);
const NON_RETRYABLE_DELIVERY_STATES = ['bounced', 'complained'];

export function computeRetryBackoffMinutes(attempts: number): number {
  const idx = Math.max(0, Math.min(attempts - 1, BACKOFF_MINUTES.length - 1));
  return BACKOFF_MINUTES[idx];
}

export function classifyResendError(
  statusCode?: number,
  err?: unknown,
  providerDetail?: string
): EmailErrorKind {
  if (typeof statusCode === 'number') {
    if (statusCode === 408 || statusCode === 425 || statusCode === 429 || statusCode >= 500) {
      return 'TRANSIENT';
    }
    if (statusCode === 409) {
      return providerDetail?.toLowerCase().includes('concurrent_idempotent_requests')
        ? 'TRANSIENT'
        : 'PERMANENT';
    }
    if (statusCode >= 400 && statusCode < 500) {
      return 'PERMANENT';
    }
  }
  if (err) return 'TRANSIENT';
  return 'TRANSIENT';
}

function sanitizeWebhookReason(reason: string | undefined, fallback: string): string {
  const raw = (reason || fallback).replace(/[\r\n\t]+/g, ' ').trim();
  return raw.slice(0, 300);
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly isProduction: boolean;

  constructor(
    private readonly configService: ConfigService,
    @Optional() private readonly db?: PostgresService
  ) {
    this.isProduction = this.configService.get<string>('nodeEnv') === 'production';
  }

  private getOperationalInboxes() {
    const supportEmail =
      this.configService.get<string>('supportEmail') || 'gdgaus.support@gmail.com';
    const adminEmail =
      this.configService.get<string>('adminEmail') ||
      this.configService.get<string>('adminContactEmail') ||
      'gdgaus.admin@gmail.com';
    const replyTo = this.configService.get<string>('emailReplyTo') || supportEmail;
    const siteUrl = this.configService.get<string>('siteUrl') || 'http://localhost:3000';
    return { supportEmail, adminEmail, replyTo, siteUrl };
  }

  private getBrandContext(): EmailBrandContext {
    const { siteUrl, supportEmail } = this.getOperationalInboxes();
    return { siteUrl, supportEmail };
  }

  private getDefaultMaxAttempts(): number {
    const configured = this.configService.get<number>('emailMaxAttempts');
    return typeof configured === 'number' && Number.isFinite(configured) && configured > 0
      ? Math.min(Math.floor(configured), 10)
      : 5;
  }

  private getDefaultBatchSize(): number {
    const configured = this.configService.get<number>('emailBatchSize');
    return typeof configured === 'number' && Number.isFinite(configured) && configured > 0
      ? Math.min(Math.floor(configured), 100)
      : 25;
  }

  private formatEventDate(date: Date | string | null | undefined): string | undefined {
    if (!date) return undefined;
    const parsed = new Date(date);
    if (Number.isNaN(parsed.getTime())) return undefined;
    return parsed.toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Kolkata'
    });
  }

  getProviderSummary() {
    const apiKey = this.configService.get<string>('resendApiKey');
    const from = this.configService.get<string>('emailFrom');
    const webhookSecret = this.configService.get<string>('resendWebhookSecret');
    const workerSecret = this.configService.get<string>('emailWorkerSecret');
    const { supportEmail, adminEmail, replyTo } = this.getOperationalInboxes();
    const isTestSender = Boolean(from && from.toLowerCase().includes('onboarding@resend.dev'));
    return {
      configured: Boolean(apiKey && from),
      senderConfigured: Boolean(from),
      senderAddress: from || null,
      isTestSender,
      webhookConfigured: Boolean(webhookSecret),
      workerConfigured: Boolean(workerSecret),
      supportEmail,
      adminEmail,
      replyTo
    };
  }

  verifyWebhookSignature(rawBody: string, headers: Record<string, string | undefined>): boolean {
    const secret = this.configService.get<string>('resendWebhookSecret');
    if (!secret) return false;
    const svixId = headers['svix-id'];
    const svixTimestamp = headers['svix-timestamp'];
    const svixSignature = headers['svix-signature'];
    if (!svixId || !svixTimestamp || !svixSignature) return false;

    // Reject stale timestamps (> 5 minutes skew) to prevent replay attacks
    const ts = Number(svixTimestamp);
    if (!Number.isFinite(ts) || Math.abs(Math.floor(Date.now() / 1000) - ts) > 300) {
      return false;
    }

    const base64Secret = secret.startsWith('whsec_') ? secret.slice(6) : secret;
    const key = Buffer.from(base64Secret, 'base64');
    const signedContent = `${svixId}.${svixTimestamp}.${rawBody}`;
    const expected = crypto.createHmac('sha256', key).update(signedContent).digest('base64');
    const expectedBuf = Buffer.from(expected, 'utf8');

    const candidates = svixSignature.split(' ').map((part) => {
      const idx = part.indexOf(',');
      return idx >= 0 ? part.slice(idx + 1) : part;
    });
    return candidates.some((sig) => {
      const sigBuf = Buffer.from(sig, 'utf8');
      return sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf);
    });
  }

  // ===========================================================================
  // Transactional Outbox Queueing (safe inside caller DB transactions)
  // ===========================================================================

  async enqueue(options: EmailSendOptions, tx?: PostgresTransaction): Promise<EmailEnqueueResult> {
    const recipient = (options.to || '').trim();
    if (!isValidEmailAddress(recipient)) {
      this.logger.warn(
        `Skipping email enqueue for invalid recipient address (template=${options.template})`
      );
      return { enqueued: false, duplicate: false, invalidRecipient: true };
    }

    const sql = tx ?? this.db?.sql;
    if (!sql || (!tx && !this.db?.isConfigured)) {
      return { enqueued: false, duplicate: false };
    }

    const safeSubject = sanitizeSubject(options.subject);
    const { replyTo: defaultReplyTo } = this.getOperationalInboxes();
    const replyTo =
      options.replyTo && isValidEmailAddress(options.replyTo)
        ? options.replyTo.trim()
        : defaultReplyTo;
    const maxAttempts = options.maxAttempts ?? this.getDefaultMaxAttempts();
    const sensitive = Boolean(options.sensitive);

    // Never store raw OTPs, reset/verification/cancel tokens in payload metadata.
    const safePayloadObj: Record<string, unknown> = {
      ...(options.idempotencyKey ? { idempotencyKey: options.idempotencyKey } : {}),
      ...(options.payload || {})
    };
    const jsonPayload = this.db ? this.db.json(safePayloadObj) : JSON.stringify(safePayloadObj);

    const rows = options.idempotencyKey
      ? await sql<Array<{ id: string }>>`
          INSERT INTO email_delivery_logs (
            id, recipient, subject, template, payload, status, attempts,
            related_entity_type, related_entity_id,
            idempotency_key, delivery_status, next_attempt_at, max_attempts,
            reply_to, html_body, text_body, sensitive, template_version,
            created_at, updated_at
          )
          VALUES (
            gen_random_uuid()::text,
            ${recipient},
            ${safeSubject},
            ${options.template},
            ${jsonPayload},
            ${EmailStatus.QUEUED},
            0,
            ${options.relatedEntityType ?? null},
            ${options.relatedEntityId ?? null},
            ${options.idempotencyKey},
            ${'queued' satisfies EmailDeliveryStatus},
            NOW(),
            ${maxAttempts},
            ${replyTo},
            ${options.html ?? null},
            ${options.text},
            ${sensitive},
            ${EMAIL_TEMPLATE_VERSION},
            NOW(),
            NOW()
          )
          ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
          RETURNING id
        `
      : await sql<Array<{ id: string }>>`
          INSERT INTO email_delivery_logs (
            id, recipient, subject, template, payload, status, attempts,
            related_entity_type, related_entity_id,
            delivery_status, next_attempt_at, max_attempts,
            reply_to, html_body, text_body, sensitive, template_version,
            created_at, updated_at
          )
          VALUES (
            gen_random_uuid()::text,
            ${recipient},
            ${safeSubject},
            ${options.template},
            ${jsonPayload},
            ${EmailStatus.QUEUED},
            0,
            ${options.relatedEntityType ?? null},
            ${options.relatedEntityId ?? null},
            ${'queued' satisfies EmailDeliveryStatus},
            NOW(),
            ${maxAttempts},
            ${replyTo},
            ${options.html ?? null},
            ${options.text},
            ${sensitive},
            ${EMAIL_TEMPLATE_VERSION},
            NOW(),
            NOW()
          )
          RETURNING id
        `;

    if (rows.length === 0) {
      return { enqueued: false, duplicate: true };
    }

    return { enqueued: true, duplicate: false, logId: rows[0].id };
  }

  /**
   * Fire-and-forget flush after a DB transaction commits.
   * Failure here is safe because the job remains durably queued in PostgreSQL.
   */
  triggerOutboxFlush(limit?: number): void {
    void this.processOutboxBatch(limit).catch((err) => {
      this.logger.warn(`Outbox flush deferred: ${formatSafeDatabaseError(err)}`);
    });
  }

  // ===========================================================================
  // Template-Backed High-Level Enqueue & Send Helpers
  // ===========================================================================

  buildRegistrationEmailOptions(input: {
    to: string;
    name: string;
    eventTitle: string;
    registrationNumber: string;
    status?: string;
    eventDate?: Date | string | null;
    venue?: string | null;
    eventMode?: string | null;
    eventSlug?: string | null;
    cancellationUrl?: string;
    registrationId?: string;
  }): EmailSendOptions {
    const brand = this.getBrandContext();
    const eventUrl = input.eventSlug ? `${brand.siteUrl}/events/${input.eventSlug}` : undefined;
    const formattedDate = this.formatEventDate(input.eventDate);
    const isWaitlisted = input.status === 'WAITLISTED';
    const rendered = isWaitlisted
      ? renderRegistrationWaitlistedEmail(
          {
            name: input.name,
            eventTitle: input.eventTitle,
            registrationNumber: input.registrationNumber,
            eventDate: formattedDate,
            venue: input.venue || undefined,
            eventUrl,
            cancellationUrl: input.cancellationUrl
          },
          brand
        )
      : renderRegistrationConfirmationEmail(
          {
            name: input.name,
            eventTitle: input.eventTitle,
            registrationNumber: input.registrationNumber,
            eventDate: formattedDate,
            venue: input.venue || undefined,
            eventMode: input.eventMode || undefined,
            eventUrl,
            cancellationUrl: input.cancellationUrl
          },
          brand
        );

    return {
      to: input.to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      template: rendered.template,
      sensitive: rendered.sensitive,
      idempotencyKey: input.registrationId
        ? `reg:${input.registrationId}:${rendered.template}`
        : undefined,
      payload: {
        name: input.name,
        eventTitle: input.eventTitle,
        registrationNumber: input.registrationNumber,
        status: input.status || 'CONFIRMED'
      },
      relatedEntityType: 'Registration',
      relatedEntityId: input.registrationId
    };
  }

  buildAdminRegistrationOptions(input: {
    eventTitle: string;
    attendeeName: string;
    attendeeEmail: string;
    registrationNumber: string;
    status: string;
    department?: string;
    academicYear?: string;
    registrationId?: string;
  }): EmailSendOptions {
    const { adminEmail } = this.getOperationalInboxes();
    const rendered = renderAdminRegistrationNotificationEmail(input, this.getBrandContext());
    return {
      to: adminEmail,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      template: rendered.template,
      sensitive: rendered.sensitive,
      idempotencyKey: input.registrationId ? `reg-admin:${input.registrationId}` : undefined,
      payload: {
        eventTitle: input.eventTitle,
        attendeeName: input.attendeeName,
        registrationNumber: input.registrationNumber,
        status: input.status
      },
      relatedEntityType: 'Registration',
      relatedEntityId: input.registrationId
    };
  }

  buildWaitlistPromotionOptions(input: {
    to: string;
    name: string;
    eventTitle: string;
    registrationNumber: string;
    eventDate?: Date | string | null;
    venue?: string | null;
    eventMode?: string | null;
    eventSlug?: string | null;
    registrationId?: string;
  }): EmailSendOptions {
    const brand = this.getBrandContext();
    const rendered = renderWaitlistPromotedEmail(
      {
        name: input.name,
        eventTitle: input.eventTitle,
        registrationNumber: input.registrationNumber,
        eventDate: this.formatEventDate(input.eventDate),
        venue: input.venue || undefined,
        eventMode: input.eventMode || undefined,
        eventUrl: input.eventSlug ? `${brand.siteUrl}/events/${input.eventSlug}` : undefined
      },
      brand
    );
    return {
      to: input.to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      template: rendered.template,
      sensitive: rendered.sensitive,
      idempotencyKey: input.registrationId ? `reg-promote:${input.registrationId}` : undefined,
      payload: {
        name: input.name,
        eventTitle: input.eventTitle,
        registrationNumber: input.registrationNumber,
        status: 'CONFIRMED'
      },
      relatedEntityType: 'Registration',
      relatedEntityId: input.registrationId
    };
  }

  buildCancellationConfirmationOptions(input: {
    to: string;
    name: string;
    eventTitle: string;
    registrationNumber: string;
    eventSlug?: string | null;
    registrationId?: string;
  }): EmailSendOptions {
    const brand = this.getBrandContext();
    const rendered = renderRegistrationCancelledEmail(
      {
        name: input.name,
        eventTitle: input.eventTitle,
        registrationNumber: input.registrationNumber,
        eventUrl: input.eventSlug ? `${brand.siteUrl}/events/${input.eventSlug}` : undefined
      },
      brand
    );
    return {
      to: input.to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      template: rendered.template,
      sensitive: rendered.sensitive,
      idempotencyKey: input.registrationId ? `reg-cancel:${input.registrationId}` : undefined,
      payload: {
        name: input.name,
        eventTitle: input.eventTitle,
        registrationNumber: input.registrationNumber
      },
      relatedEntityType: 'Registration',
      relatedEntityId: input.registrationId
    };
  }

  buildAdminCancellationOptions(input: {
    eventTitle: string;
    attendeeName: string;
    attendeeEmail: string;
    registrationNumber: string;
    promotedWaitlisted?: boolean;
    cancelledBy?: string;
    registrationId?: string;
  }): EmailSendOptions {
    const { adminEmail } = this.getOperationalInboxes();
    const rendered = renderAdminCancellationNotificationEmail(input, this.getBrandContext());
    return {
      to: adminEmail,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      template: rendered.template,
      sensitive: rendered.sensitive,
      idempotencyKey: input.registrationId ? `reg-cancel-admin:${input.registrationId}` : undefined,
      payload: {
        eventTitle: input.eventTitle,
        attendeeName: input.attendeeName,
        registrationNumber: input.registrationNumber,
        promotedWaitlisted: Boolean(input.promotedWaitlisted)
      },
      relatedEntityType: 'Registration',
      relatedEntityId: input.registrationId
    };
  }

  buildEventCancellationOptions(input: {
    to: string;
    name: string;
    eventTitle: string;
    eventId: string;
    registrationId?: string;
    eventDate?: Date | string | null;
    venue?: string | null;
    reason?: string;
  }): EmailSendOptions {
    const brand = this.getBrandContext();
    const rendered = renderEventCancelledEmail(
      {
        name: input.name,
        eventTitle: input.eventTitle,
        eventDate: this.formatEventDate(input.eventDate),
        venue: input.venue || undefined,
        reason: input.reason
      },
      brand
    );
    return {
      to: input.to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      template: rendered.template,
      sensitive: rendered.sensitive,
      idempotencyKey: input.registrationId
        ? `event-cancel:${input.eventId}:${input.registrationId}`
        : undefined,
      payload: {
        name: input.name,
        eventTitle: input.eventTitle,
        eventId: input.eventId
      },
      relatedEntityType: 'Event',
      relatedEntityId: input.eventId
    };
  }

  buildEventUpdatedOptions(input: {
    to: string;
    name: string;
    eventTitle: string;
    eventId: string;
    registrationId: string;
    changeDigest: string;
    changes: Array<{ field: string; from?: string; to: string }>;
    eventDate?: Date | string | null;
    venue?: string | null;
    eventMode?: string | null;
    eventSlug?: string | null;
  }): EmailSendOptions {
    const brand = this.getBrandContext();
    const rendered = renderEventUpdatedEmail(
      {
        name: input.name,
        eventTitle: input.eventTitle,
        changes: input.changes,
        eventDate: this.formatEventDate(input.eventDate),
        venue: input.venue || undefined,
        eventMode: input.eventMode || undefined,
        eventUrl: input.eventSlug ? `${brand.siteUrl}/events/${input.eventSlug}` : undefined
      },
      brand
    );
    return {
      to: input.to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      template: rendered.template,
      sensitive: rendered.sensitive,
      idempotencyKey: `event-update:${input.eventId}:${input.changeDigest}:${input.registrationId}`,
      payload: {
        eventTitle: input.eventTitle,
        eventId: input.eventId,
        changedFields: input.changes.map((c) => c.field)
      },
      relatedEntityType: 'Event',
      relatedEntityId: input.eventId
    };
  }

  buildEventReminderOptions(input: {
    to: string;
    name: string;
    eventTitle: string;
    eventId: string;
    eventDate: Date | string;
    registrationId?: string;
    registrationNumber?: string;
    windowHours?: number;
    venue?: string | null;
    eventMode?: string | null;
    eventSlug?: string | null;
  }): EmailSendOptions {
    const brand = this.getBrandContext();
    const windowLabel = input.windowHours
      ? input.windowHours === 1
        ? '1 hour'
        : `${input.windowHours} hours`
      : 'soon';
    const rendered = renderEventReminderEmail(
      {
        name: input.name,
        eventTitle: input.eventTitle,
        eventDate: this.formatEventDate(input.eventDate) || String(input.eventDate),
        venue: input.venue || undefined,
        eventMode: input.eventMode || undefined,
        registrationNumber: input.registrationNumber,
        windowLabel,
        eventUrl: input.eventSlug ? `${brand.siteUrl}/events/${input.eventSlug}` : undefined
      },
      brand
    );
    return {
      to: input.to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      template: rendered.template,
      sensitive: rendered.sensitive,
      idempotencyKey:
        input.registrationId && input.windowHours
          ? `reminder:${input.eventId}:${input.windowHours}h:${input.registrationId}`
          : undefined,
      payload: {
        eventTitle: input.eventTitle,
        eventId: input.eventId,
        windowHours: input.windowHours ?? null,
        registrationNumber: input.registrationNumber ?? null
      },
      relatedEntityType: 'Event',
      relatedEntityId: input.eventId
    };
  }

  buildContactNotificationOptions(input: {
    name: string;
    senderEmail: string;
    subject: string;
    message: string;
    contactId?: string;
  }): EmailSendOptions {
    const { supportEmail } = this.getOperationalInboxes();
    const rendered = renderContactNotificationEmail(input, this.getBrandContext());
    return {
      to: supportEmail,
      replyTo: input.senderEmail,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      template: rendered.template,
      sensitive: rendered.sensitive,
      idempotencyKey: input.contactId ? `contact-admin:${input.contactId}` : undefined,
      payload: { name: input.name, senderEmail: input.senderEmail, subject: input.subject },
      relatedEntityType: 'ContactMessage',
      relatedEntityId: input.contactId
    };
  }

  buildContactAcknowledgementOptions(input: {
    to: string;
    name: string;
    subject: string;
    contactId?: string;
  }): EmailSendOptions {
    const rendered = renderContactAcknowledgementEmail(input, this.getBrandContext());
    return {
      to: input.to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      template: rendered.template,
      sensitive: rendered.sensitive,
      idempotencyKey: input.contactId ? `contact-ack:${input.contactId}` : undefined,
      payload: { name: input.name, subject: input.subject },
      relatedEntityType: 'ContactMessage',
      relatedEntityId: input.contactId
    };
  }

  async sendOtp(to: string, name: string, code: string, expiryMinutes: number): Promise<void> {
    const rendered = renderAdminOtpEmail({ name, code, expiryMinutes }, this.getBrandContext());
    await this.deliver({
      to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      template: rendered.template,
      sensitive: rendered.sensitive,
      payload: { name, expiryMinutes }
    });
  }

  async sendEmailVerification(to: string, name: string, verificationUrl: string): Promise<void> {
    const rendered = renderEmailVerificationEmail(
      { name, verificationUrl },
      this.getBrandContext()
    );
    await this.deliver({
      to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      template: rendered.template,
      sensitive: rendered.sensitive,
      payload: { name }
    });
  }

  async sendPasswordReset(
    to: string,
    name: string,
    resetUrl: string,
    expiryMinutes = 30
  ): Promise<void> {
    const rendered = renderPasswordResetEmail(
      { name, resetUrl, expiryMinutes },
      this.getBrandContext()
    );
    await this.deliver({
      to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      template: rendered.template,
      sensitive: rendered.sensitive,
      payload: { name, expiryMinutes }
    });
  }

  async sendSecurityNotification(
    eventTitle: string,
    details: string,
    entityId?: string
  ): Promise<void> {
    const { adminEmail } = this.getOperationalInboxes();
    const rendered = renderSecurityNotificationEmail(
      { eventTitle, details },
      this.getBrandContext()
    );
    await this.deliver({
      to: adminEmail,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      template: rendered.template,
      sensitive: rendered.sensitive,
      payload: { eventTitle },
      relatedEntityType: 'SecurityEvent',
      relatedEntityId: entityId
    });
  }

  async sendRegistrationConfirmation(
    to: string,
    name: string,
    eventTitle: string,
    registrationNumber: string,
    options?: {
      status?: string;
      eventDate?: string;
      venue?: string;
      eventMode?: string;
      eventSlug?: string;
      cancellationUrl?: string;
      registrationId?: string;
    }
  ): Promise<void> {
    await this.deliver(
      this.buildRegistrationEmailOptions({
        to,
        name,
        eventTitle,
        registrationNumber,
        status: options?.status,
        eventDate: options?.eventDate,
        venue: options?.venue,
        eventMode: options?.eventMode,
        eventSlug: options?.eventSlug,
        cancellationUrl: options?.cancellationUrl,
        registrationId: options?.registrationId
      })
    );
  }

  async sendAdminRegistrationNotification(
    eventTitle: string,
    attendeeName: string,
    attendeeEmail: string,
    registrationNumber: string,
    status: string,
    registrationId?: string
  ): Promise<void> {
    await this.deliver(
      this.buildAdminRegistrationOptions({
        eventTitle,
        attendeeName,
        attendeeEmail,
        registrationNumber,
        status,
        registrationId
      })
    );
  }

  async sendWaitlistPromotion(
    to: string,
    name: string,
    eventTitle: string,
    registrationNumber: string,
    options?: {
      eventDate?: Date | string | null;
      venue?: string | null;
      eventMode?: string | null;
      eventSlug?: string | null;
      registrationId?: string;
    }
  ): Promise<void> {
    await this.deliver(
      this.buildWaitlistPromotionOptions({
        to,
        name,
        eventTitle,
        registrationNumber,
        ...options
      })
    );
  }

  async sendCancellationConfirmation(
    to: string,
    name: string,
    eventTitle: string,
    registrationNumber: string,
    registrationId?: string
  ): Promise<void> {
    await this.deliver(
      this.buildCancellationConfirmationOptions({
        to,
        name,
        eventTitle,
        registrationNumber,
        registrationId
      })
    );
  }

  async sendAdminCancellationNotification(
    eventTitle: string,
    attendeeName: string,
    attendeeEmail: string,
    registrationNumber: string,
    options?: { promotedWaitlisted?: boolean; cancelledBy?: string; registrationId?: string }
  ): Promise<void> {
    await this.deliver(
      this.buildAdminCancellationOptions({
        eventTitle,
        attendeeName,
        attendeeEmail,
        registrationNumber,
        ...options
      })
    );
  }

  async sendEventCancellation(
    to: string,
    name: string,
    eventTitle: string,
    reason?: string,
    eventId?: string,
    registrationId?: string
  ): Promise<void> {
    await this.deliver(
      this.buildEventCancellationOptions({
        to,
        name,
        eventTitle,
        reason,
        eventId: eventId || 'unknown',
        registrationId
      })
    );
  }

  async sendEventUpdated(
    to: string,
    name: string,
    eventTitle: string,
    eventId: string,
    registrationId: string,
    changeDigest: string,
    changes: Array<{ field: string; from?: string; to: string }>,
    options?: { eventDate?: Date | string | null; venue?: string | null; eventMode?: string | null }
  ): Promise<void> {
    await this.deliver(
      this.buildEventUpdatedOptions({
        to,
        name,
        eventTitle,
        eventId,
        registrationId,
        changeDigest,
        changes,
        ...options
      })
    );
  }

  async sendEventReminder(
    to: string,
    name: string,
    eventTitle: string,
    eventDate: string,
    venue?: string,
    eventId?: string,
    options?: { registrationId?: string; registrationNumber?: string; windowHours?: number }
  ): Promise<void> {
    await this.deliver(
      this.buildEventReminderOptions({
        to,
        name,
        eventTitle,
        eventId: eventId || 'unknown',
        eventDate,
        venue,
        ...options
      })
    );
  }

  async sendContactNotification(
    name: string,
    senderEmail: string,
    subject: string,
    message: string,
    contactId?: string
  ): Promise<void> {
    await this.deliver(
      this.buildContactNotificationOptions({ name, senderEmail, subject, message, contactId })
    );
  }

  async sendContactAcknowledgement(
    to: string,
    name: string,
    subject: string,
    contactId?: string
  ): Promise<void> {
    await this.deliver(this.buildContactAcknowledgementOptions({ to, name, subject, contactId }));
  }

  async sendTeamInvitation(
    to: string,
    recipientName: string,
    senderName: string,
    teamName: string,
    eventTitle: string,
    message?: string,
    invitationUrl?: string
  ): Promise<void> {
    const rendered = renderTeamInvitationEmail(
      { recipientName, senderName, teamName, eventTitle, message, invitationUrl },
      this.getBrandContext()
    );
    await this.deliver({
      to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      template: rendered.template,
      sensitive: rendered.sensitive,
      payload: { recipientName, senderName, teamName, eventTitle }
    });
  }

  async sendNotificationEmail(
    to: string,
    name: string,
    title: string,
    message: string,
    actionUrl?: string
  ): Promise<void> {
    const rendered = renderNotificationEmail(
      { name, title, message, actionUrl },
      this.getBrandContext()
    );
    await this.deliver({
      to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      template: rendered.template,
      sensitive: rendered.sensitive,
      payload: { name, title }
    });
  }

  // ===========================================================================
  // Direct Delivery (preserves existing contract for OTP / auth / direct callers)
  // ===========================================================================

  async deliver(options: EmailSendOptions): Promise<{
    status: EmailStatus;
    logId?: string;
    providerMessageId?: string;
    skipped?: boolean;
  }> {
    const recipient = (options.to || '').trim();
    if (!isValidEmailAddress(recipient)) {
      this.logger.warn(`Rejected invalid recipient email for template=${options.template}`);
      return { status: EmailStatus.FAILED };
    }

    const safeSubject = sanitizeSubject(options.subject);
    let logId: string | undefined;
    const maxAttempts = options.maxAttempts ?? this.getDefaultMaxAttempts();

    if (this.db?.isConfigured) {
      if (options.relatedEntityType && options.relatedEntityId) {
        try {
          const existing = await this.db.sql<Array<{ id: string }>>`
            SELECT id
            FROM email_delivery_logs
            WHERE recipient = ${recipient}
              AND template = ${options.template}
              AND related_entity_type = ${options.relatedEntityType}
              AND related_entity_id = ${options.relatedEntityId}
              AND status::text = ANY(${[EmailStatus.SENT, EmailStatus.DELIVERED]})
            LIMIT 1
          `;
          if (existing.length > 0) {
            this.logger.log(
              `Skipping duplicate email (${options.template}, entity=${options.relatedEntityId})`
            );
            return { status: EmailStatus.SENT, logId: existing[0].id, skipped: true };
          }
        } catch {
          // Proceed cleanly if idempotency lookup fails
        }
      }

      try {
        const safePayload = this.db.json({
          ...(options.sensitive ? {} : { text: options.text }),
          ...(options.idempotencyKey ? { idempotencyKey: options.idempotencyKey } : {}),
          ...(options.payload || {})
        });
        const rows = await this.db.sql<Array<{ id: string }>>`
          INSERT INTO email_delivery_logs (
            id, recipient, subject, template, payload, status, attempts,
            related_entity_type, related_entity_id, created_at, updated_at
          )
          VALUES (
            gen_random_uuid()::text,
            ${recipient},
            ${safeSubject},
            ${options.template},
            ${safePayload},
            ${EmailStatus.PENDING},
            0,
            ${options.relatedEntityType ?? null},
            ${options.relatedEntityId ?? null},
            NOW(),
            NOW()
          )
          RETURNING id
        `;
        logId = rows[0]?.id;
      } catch (err) {
        this.logger.warn(`Could not persist EmailDeliveryLog: ${formatSafeDatabaseError(err)}`);
      }
    }

    const sendResult = await this.sendViaResend({
      to: recipient,
      subject: safeSubject,
      text: options.text,
      html: options.html,
      replyTo: options.replyTo,
      idempotencyKey: options.idempotencyKey
    });

    if (sendResult.ok) {
      await this.updateLog(logId, EmailStatus.SENT, 1, undefined, sendResult.providerMessageId, {
        deliveryStatus: 'accepted',
        clearBody: Boolean(options.sensitive)
      });
      return { status: EmailStatus.SENT, logId, providerMessageId: sendResult.providerMessageId };
    }

    const errorKind = sendResult.errorKind || 'TRANSIENT';
    const isTerminal = errorKind === 'PERMANENT' || 1 >= maxAttempts;
    await this.updateLog(
      logId,
      isTerminal ? EmailStatus.DEAD_LETTER : EmailStatus.FAILED,
      1,
      sendResult.error,
      undefined,
      {
        deliveryStatus: 'failed',
        errorKind,
        nextAttemptAtMinutes: isTerminal ? null : computeRetryBackoffMinutes(1),
        clearBody: Boolean(options.sensitive) && isTerminal
      }
    );
    return { status: EmailStatus.FAILED, logId };
  }

  // ===========================================================================
  // Concurrent-Safe Transactional Outbox Worker (FOR UPDATE SKIP LOCKED)
  // ===========================================================================

  async processOutboxBatch(
    limit = this.getDefaultBatchSize(),
    workerId = `api-${process.pid}-${crypto.randomBytes(4).toString('hex')}`
  ): Promise<OutboxProcessSummary> {
    if (!this.db?.isConfigured) {
      return { claimed: 0, accepted: 0, retried: 0, deadLettered: 0, skippedConfig: 0 };
    }

    const boundedLimit = Math.max(1, Math.min(limit, 100));
    const claimedRows = await this.claimOutboxRows(boundedLimit, workerId);
    if (claimedRows.length === 0) {
      return { claimed: 0, accepted: 0, retried: 0, deadLettered: 0, skippedConfig: 0 };
    }

    let accepted = 0;
    let retried = 0;
    let deadLettered = 0;
    let skippedConfig = 0;

    for (const row of claimedRows) {
      const nextAttempts = row.attempts + 1;
      const maxAttempts = row.maxAttempts || this.getDefaultMaxAttempts();
      const payload = (row.payload || {}) as Record<string, unknown>;
      const text =
        typeof row.textBody === 'string' && row.textBody.length > 0
          ? row.textBody
          : typeof payload.text === 'string'
            ? payload.text
            : row.subject;
      const html = typeof row.htmlBody === 'string' ? row.htmlBody : undefined;
      const idempotencyKey =
        row.idempotencyKey ||
        (typeof payload.idempotencyKey === 'string' ? payload.idempotencyKey : undefined);

      if (!isValidEmailAddress(row.recipient)) {
        await this.markDeadLetter(
          row.id,
          nextAttempts,
          'Invalid recipient email address',
          row.sensitive
        );
        deadLettered += 1;
        continue;
      }

      const sendResult = await this.sendViaResend({
        to: row.recipient,
        subject: row.subject,
        text,
        html,
        replyTo: row.replyTo || undefined,
        idempotencyKey
      });

      if (sendResult.missingConfig && this.isProduction) {
        const backoff = computeRetryBackoffMinutes(nextAttempts);
        await this.markRetry(
          row.id,
          nextAttempts,
          maxAttempts,
          sendResult.error || 'Resend is not configured',
          'TRANSIENT',
          backoff,
          row.sensitive
        );
        skippedConfig += 1;
        continue;
      }

      if (sendResult.ok) {
        await this.markAccepted(row.id, nextAttempts, sendResult.providerMessageId, row.sensitive);
        accepted += 1;
        continue;
      }

      const errorKind = sendResult.errorKind || 'TRANSIENT';
      if (errorKind === 'PERMANENT' || nextAttempts >= maxAttempts) {
        await this.markDeadLetter(
          row.id,
          nextAttempts,
          sendResult.error || 'Delivery failed permanently',
          row.sensitive
        );
        deadLettered += 1;
      } else {
        const backoff = computeRetryBackoffMinutes(nextAttempts);
        await this.markRetry(
          row.id,
          nextAttempts,
          maxAttempts,
          sendResult.error || 'Temporary delivery failure',
          errorKind,
          backoff,
          row.sensitive
        );
        retried += 1;
      }
    }

    return { claimed: claimedRows.length, accepted, retried, deadLettered, skippedConfig };
  }

  private async claimOutboxRows(limit: number, workerId: string) {
    return this.db!.withTransaction(async (tx) => {
      const retryableStatuses = [
        EmailStatus.QUEUED,
        EmailStatus.PENDING,
        EmailStatus.DELAYED,
        EmailStatus.FAILED
      ];
      return tx<
        Array<{
          id: string;
          recipient: string;
          subject: string;
          template: string;
          payload: Record<string, unknown> | null;
          attempts: number;
          maxAttempts: number;
          idempotencyKey: string | null;
          replyTo: string | null;
          htmlBody: string | null;
          textBody: string | null;
          sensitive: boolean;
        }>
      >`
        WITH candidates AS (
          SELECT id
          FROM email_delivery_logs
          WHERE (
            (
              status::text = ANY(${retryableStatuses})
              AND attempts < COALESCE(max_attempts, 5)
              AND (next_attempt_at IS NULL OR next_attempt_at <= NOW())
              AND COALESCE(delivery_status, 'pending') <> ALL(${NON_RETRYABLE_DELIVERY_STATES})
              AND COALESCE(error_kind, '') <> 'PERMANENT'
              AND provider_message_id IS NULL
              AND COALESCE(payload->>'providerMessageId', '') = ''
            )
            OR (
              status::text = ${EmailStatus.PROCESSING}
              AND locked_at < NOW() - (${STALE_LOCK_MINUTES} * INTERVAL '1 minute')
            )
          )
          ORDER BY next_attempt_at ASC NULLS FIRST, created_at ASC
          LIMIT ${limit}
          FOR UPDATE SKIP LOCKED
        )
        UPDATE email_delivery_logs e
        SET
          status = ${EmailStatus.PROCESSING},
          locked_at = NOW(),
          locked_by = ${workerId},
          last_attempt_at = NOW(),
          updated_at = NOW()
        FROM candidates c
        WHERE e.id = c.id
        RETURNING
          e.id,
          e.recipient,
          e.subject,
          e.template,
          e.payload,
          e.attempts,
          e.max_attempts AS "maxAttempts",
          e.idempotency_key AS "idempotencyKey",
          e.reply_to AS "replyTo",
          e.html_body AS "htmlBody",
          e.text_body AS "textBody",
          e.sensitive
      `;
    });
  }

  /**
   * Backward-compatible manual retry endpoint helper for admin dashboard.
   * Delegates to outbox processing when running against the migrated schema,
   * never retrying bounced, complained, or permanent failures.
   */
  async retryFailed(limit = 25): Promise<{ attempted: number; succeeded: number; failed: number }> {
    const summary = await this.processOutboxBatch(limit, `manual-retry-${process.pid}`);
    return {
      attempted: summary.claimed,
      succeeded: summary.accepted,
      failed: summary.retried + summary.deadLettered + summary.skippedConfig
    };
  }

  // ===========================================================================
  // Resend Webhook Processing (Idempotent, Non-Regressing State Machine)
  // ===========================================================================

  async recordWebhookEvent(
    eventType: string,
    messageId?: string,
    reason?: string,
    meta?: WebhookEventMeta
  ): Promise<{ processed: boolean; duplicate: boolean }> {
    const db = this.db;
    if (!db?.isConfigured) return { processed: false, duplicate: false };

    const supportedEvents = new Set([
      'email.sent',
      'email.delivered',
      'email.delivery_delayed',
      'email.bounced',
      'email.complained',
      'email.failed'
    ]);

    try {
      return await db.withTransaction(async (tx: PostgresTransaction) => {
        const sql = tx;

        if (meta?.svixId) {
          const safePayload = db.json(meta.rawPayload || { type: eventType });
          const inserted = await sql<Array<{ id: string }>>`
          INSERT INTO email_webhook_events (
            id, provider, svix_id, event_type, provider_message_id, payload, received_at
          )
          VALUES (
            gen_random_uuid()::text,
            'resend',
            ${meta.svixId},
            ${eventType},
            ${messageId ?? null},
            ${safePayload},
            NOW()
          )
          ON CONFLICT (provider, svix_id) DO NOTHING
          RETURNING id
        `;
          if (inserted.length === 0) {
            return { processed: false, duplicate: true };
          }
        }

        if (!messageId || !supportedEvents.has(eventType)) {
          if (meta?.svixId) {
            await sql`
          UPDATE email_webhook_events
          SET processed_at = NOW()
          WHERE provider = 'resend' AND svix_id = ${meta.svixId}
        `;
          }
          return { processed: false, duplicate: false };
        }

        const safeReason = sanitizeWebhookReason(reason, `Webhook: ${eventType}`);
        const terminalList = Array.from(TERMINAL_DELIVERY_STATUSES);
        const requireDeliveryUpdate = async (query: Promise<{ count?: number }>) => {
          const result = await query;
          if (result.count === 0) {
            throw new Error(`No email delivery record matched Resend message ${messageId}`);
          }
        };

        try {
          if (eventType === 'email.sent') {
            await requireDeliveryUpdate(sql`
          UPDATE email_delivery_logs
          SET
            delivery_status = CASE
              WHEN status::text = ANY(${terminalList}) THEN delivery_status
              ELSE 'sent'
            END,
            sent_at = COALESCE(sent_at, NOW()),
            updated_at = NOW()
          WHERE provider_message_id = ${messageId}
             OR payload->>'providerMessageId' = ${messageId}
        `);
          } else if (eventType === 'email.delivered') {
            await requireDeliveryUpdate(sql`
          UPDATE email_delivery_logs
          SET
            status = CASE
              WHEN status::text IN ('BOUNCED', 'COMPLAINED') THEN status
              ELSE ${EmailStatus.DELIVERED}
            END,
            delivery_status = CASE
              WHEN status::text IN ('BOUNCED', 'COMPLAINED') THEN delivery_status
              ELSE 'delivered'
            END,
            delivered_at = COALESCE(delivered_at, NOW()),
            last_error = CASE
              WHEN status::text IN ('BOUNCED', 'COMPLAINED') THEN last_error
              ELSE NULL
            END,
            html_body = CASE WHEN sensitive THEN NULL ELSE html_body END,
            text_body = CASE WHEN sensitive THEN NULL ELSE text_body END,
            updated_at = NOW()
          WHERE provider_message_id = ${messageId}
             OR payload->>'providerMessageId' = ${messageId}
        `);
          } else if (eventType === 'email.delivery_delayed') {
            await requireDeliveryUpdate(sql`
          UPDATE email_delivery_logs
          SET
            status = CASE
              WHEN status::text = ANY(${terminalList}) OR provider_message_id IS NOT NULL THEN status
              ELSE ${EmailStatus.DELAYED}
            END,
            delivery_status = CASE
              WHEN status::text = ANY(${terminalList}) OR provider_message_id IS NOT NULL THEN delivery_status
              ELSE 'delayed'
            END,
            delayed_at = COALESCE(delayed_at, NOW()),
            last_error = CASE
              WHEN status::text = ANY(${terminalList}) OR provider_message_id IS NOT NULL THEN last_error
              ELSE ${safeReason}
            END,
            next_attempt_at = CASE
              WHEN provider_message_id IS NOT NULL THEN NULL
              ELSE next_attempt_at
            END,
            updated_at = NOW()
          WHERE provider_message_id = ${messageId}
             OR payload->>'providerMessageId' = ${messageId}
        `);
          } else if (eventType === 'email.bounced') {
            await requireDeliveryUpdate(sql`
          UPDATE email_delivery_logs
          SET
            status = ${EmailStatus.BOUNCED},
            delivery_status = 'bounced',
            error_kind = 'PERMANENT',
            bounced_at = NOW(),
            next_attempt_at = NULL,
            last_error = ${safeReason},
            html_body = CASE WHEN sensitive THEN NULL ELSE html_body END,
            text_body = CASE WHEN sensitive THEN NULL ELSE text_body END,
            updated_at = NOW()
          WHERE provider_message_id = ${messageId}
             OR payload->>'providerMessageId' = ${messageId}
        `);
          } else if (eventType === 'email.complained') {
            await requireDeliveryUpdate(sql`
          UPDATE email_delivery_logs
          SET
            status = ${EmailStatus.COMPLAINED},
            delivery_status = 'complained',
            error_kind = 'PERMANENT',
            complained_at = NOW(),
            next_attempt_at = NULL,
            last_error = ${safeReason},
            html_body = CASE WHEN sensitive THEN NULL ELSE html_body END,
            text_body = CASE WHEN sensitive THEN NULL ELSE text_body END,
            updated_at = NOW()
          WHERE provider_message_id = ${messageId}
             OR payload->>'providerMessageId' = ${messageId}
        `);
          } else if (eventType === 'email.failed') {
            await requireDeliveryUpdate(sql`
          UPDATE email_delivery_logs
          SET
            status = CASE
              WHEN status::text = ANY(${terminalList}) THEN status
              ELSE ${EmailStatus.FAILED}
            END,
            delivery_status = CASE
              WHEN status::text = ANY(${terminalList}) THEN delivery_status
              ELSE 'failed'
            END,
            failed_at = NOW(),
            last_error = CASE
              WHEN status::text = ANY(${terminalList}) THEN last_error
              ELSE ${safeReason}
            END,
            updated_at = NOW()
          WHERE provider_message_id = ${messageId}
             OR payload->>'providerMessageId' = ${messageId}
        `);
          }

          if (meta?.svixId) {
            await sql`
          UPDATE email_webhook_events
          SET processed_at = NOW()
          WHERE provider = 'resend' AND svix_id = ${meta.svixId}
        `;
          }
          return { processed: true, duplicate: false };
        } catch (err) {
          this.logger.warn(
            `Could not apply Resend webhook (${eventType}): ${formatSafeDatabaseError(err)}`
          );
          throw err;
        }
      });
    } catch (err) {
      this.logger.warn(
        `Could not process Resend webhook (${eventType}): ${formatSafeDatabaseError(err)}`
      );
      throw err;
    }
  }

  // ===========================================================================
  // Low-level Resend API Sender & DB State Helpers
  // ===========================================================================

  private async sendViaResend(params: {
    to: string;
    subject: string;
    text: string;
    html?: string;
    replyTo?: string;
    idempotencyKey?: string;
  }): Promise<{
    ok: boolean;
    providerMessageId?: string;
    error?: string;
    errorKind?: EmailErrorKind;
    missingConfig?: boolean;
  }> {
    const apiKey = this.configService.get<string>('resendApiKey');
    const from = this.configService.get<string>('emailFrom');
    const { replyTo: defaultReplyTo } = this.getOperationalInboxes();

    if (!apiKey || !from) {
      if (!this.isProduction) {
        this.logger.log(`[EMAIL DEV] To: ${params.to} | Subject: ${params.subject}`);
        return { ok: true };
      }
      const errMsg =
        'Resend email provider is not configured (missing RESEND_API_KEY or EMAIL_FROM)';
      this.logger.error(errMsg);
      return { ok: false, error: errMsg, errorKind: 'TRANSIENT', missingConfig: true };
    }

    const headers: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    };
    if (params.idempotencyKey) {
      headers['Idempotency-Key'] = params.idempotencyKey;
    }

    const effectiveReplyTo =
      params.replyTo && isValidEmailAddress(params.replyTo)
        ? params.replyTo.trim()
        : defaultReplyTo;

    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers,
        signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
        body: JSON.stringify({
          from,
          to: [params.to],
          subject: params.subject,
          text: params.text,
          ...(effectiveReplyTo ? { reply_to: effectiveReplyTo } : {}),
          ...(params.html ? { html: params.html } : {})
        })
      });

      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        const msg = `Resend rejected email (${response.status}): ${detail.slice(0, 200)}`;
        this.logger.error(msg);
        return {
          ok: false,
          error: msg,
          errorKind: classifyResendError(response.status, undefined, detail)
        };
      }

      const data = (
        typeof response.json === 'function' ? await response.json().catch(() => null) : null
      ) as { id?: string } | null;
      const providerMessageId = data?.id;
      this.logger.log(`Email accepted by Resend (messageId=${providerMessageId ?? 'unknown'})`);
      return { ok: true, providerMessageId };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Email send failed (transient): ${msg.slice(0, 200)}`);
      return {
        ok: false,
        error: msg.slice(0, 300),
        errorKind: classifyResendError(undefined, err)
      };
    }
  }

  private async markAccepted(
    logId: string,
    attempts: number,
    providerMessageId: string | undefined,
    sensitive: boolean
  ): Promise<void> {
    if (!this.db?.isConfigured) return;
    try {
      const patch = providerMessageId ? this.db.json({ providerMessageId }) : null;
      await this.db.sql`
        UPDATE email_delivery_logs
        SET
          status = ${EmailStatus.SENT},
          delivery_status = 'accepted',
          attempts = ${attempts},
          provider_message_id = ${providerMessageId ?? null},
          payload = CASE WHEN ${patch !== null} THEN COALESCE(payload, '{}'::jsonb) || ${patch}::jsonb ELSE payload END,
          last_error = NULL,
          error_kind = NULL,
          sent_at = NOW(),
          next_attempt_at = NULL,
          locked_at = NULL,
          locked_by = NULL,
          html_body = CASE WHEN ${sensitive} THEN NULL ELSE html_body END,
          text_body = CASE WHEN ${sensitive} THEN NULL ELSE text_body END,
          updated_at = NOW()
        WHERE id = ${logId}
      `;
    } catch (err) {
      this.logger.warn(`Could not mark email ${logId} accepted: ${formatSafeDatabaseError(err)}`);
    }
  }

  private async markRetry(
    logId: string,
    attempts: number,
    maxAttempts: number,
    lastError: string,
    errorKind: EmailErrorKind,
    backoffMinutes: number,
    sensitive: boolean
  ): Promise<void> {
    if (!this.db?.isConfigured) return;
    const deadLetter = attempts >= maxAttempts;
    try {
      await this.db.sql`
        UPDATE email_delivery_logs
        SET
          status = ${deadLetter ? EmailStatus.DEAD_LETTER : EmailStatus.FAILED},
          delivery_status = 'failed',
          attempts = ${attempts},
          error_kind = ${errorKind},
          last_error = ${lastError.slice(0, 300)},
          next_attempt_at = CASE WHEN ${deadLetter} THEN NULL ELSE NOW() + (${backoffMinutes} * INTERVAL '1 minute') END,
          dead_lettered_at = CASE WHEN ${deadLetter} THEN NOW() ELSE dead_lettered_at END,
          failed_at = NOW(),
          locked_at = NULL,
          locked_by = NULL,
          html_body = CASE WHEN ${deadLetter && sensitive} THEN NULL ELSE html_body END,
          text_body = CASE WHEN ${deadLetter && sensitive} THEN NULL ELSE text_body END,
          updated_at = NOW()
        WHERE id = ${logId}
      `;
    } catch (err) {
      this.logger.warn(`Could not mark email ${logId} for retry: ${formatSafeDatabaseError(err)}`);
    }
  }

  private async markDeadLetter(
    logId: string,
    attempts: number,
    lastError: string,
    sensitive: boolean
  ): Promise<void> {
    if (!this.db?.isConfigured) return;
    try {
      await this.db.sql`
        UPDATE email_delivery_logs
        SET
          status = ${EmailStatus.DEAD_LETTER},
          delivery_status = 'failed',
          attempts = ${attempts},
          error_kind = 'PERMANENT',
          last_error = ${lastError.slice(0, 300)},
          next_attempt_at = NULL,
          dead_lettered_at = NOW(),
          failed_at = NOW(),
          locked_at = NULL,
          locked_by = NULL,
          html_body = CASE WHEN ${sensitive} THEN NULL ELSE html_body END,
          text_body = CASE WHEN ${sensitive} THEN NULL ELSE text_body END,
          updated_at = NOW()
        WHERE id = ${logId}
      `;
    } catch (err) {
      this.logger.warn(`Could not dead-letter email ${logId}: ${formatSafeDatabaseError(err)}`);
    }
  }

  private async updateLog(
    logId: string | undefined,
    status: EmailStatus,
    attempts: number,
    lastError: string | undefined,
    providerMessageId?: string,
    extra?: {
      deliveryStatus?: EmailDeliveryStatus;
      errorKind?: EmailErrorKind;
      nextAttemptAtMinutes?: number | null;
      clearBody?: boolean;
    }
  ): Promise<void> {
    if (!logId || !this.db?.isConfigured) return;
    try {
      const patch = providerMessageId ? this.db.json({ providerMessageId }) : null;
      await this.db.sql`
        UPDATE email_delivery_logs
        SET
          status = ${status},
          attempts = ${attempts},
          last_error = ${lastError ?? null},
          provider_message_id = COALESCE(${providerMessageId ?? null}, provider_message_id),
          delivery_status = COALESCE(${extra?.deliveryStatus ?? null}, delivery_status),
          error_kind = ${extra?.errorKind ?? null},
          payload = CASE WHEN ${patch !== null} THEN COALESCE(payload, '{}'::jsonb) || ${patch}::jsonb ELSE payload END,
          sent_at = CASE WHEN ${status === EmailStatus.SENT} THEN NOW() ELSE sent_at END,
          failed_at = CASE WHEN ${status === EmailStatus.FAILED || status === EmailStatus.DEAD_LETTER} THEN NOW() ELSE failed_at END,
          dead_lettered_at = CASE WHEN ${status === EmailStatus.DEAD_LETTER} THEN NOW() ELSE dead_lettered_at END,
          next_attempt_at = CASE
            WHEN ${status === EmailStatus.SENT || status === EmailStatus.DEAD_LETTER} THEN NULL
            WHEN ${typeof extra?.nextAttemptAtMinutes === 'number'} THEN NOW() + (${extra?.nextAttemptAtMinutes ?? 0} * INTERVAL '1 minute')
            ELSE next_attempt_at
          END,
          html_body = CASE WHEN ${Boolean(extra?.clearBody)} THEN NULL ELSE html_body END,
          text_body = CASE WHEN ${Boolean(extra?.clearBody)} THEN NULL ELSE text_body END,
          updated_at = NOW()
        WHERE id = ${logId}
      `;
    } catch (err) {
      this.logger.warn(
        `Could not update EmailDeliveryLog ${logId}: ${formatSafeDatabaseError(err)}`
      );
    }
  }
}
