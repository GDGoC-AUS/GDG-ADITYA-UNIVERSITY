import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailStatus } from '@gdg/types';
import * as crypto from 'crypto';
import { PostgresService } from '../database/postgres.service';
import { formatSafeDatabaseError } from '../database/postgres.errors';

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
}

const RESEND_TIMEOUT_MS = 10_000;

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
    return { supportEmail, adminEmail, replyTo };
  }

  getProviderSummary() {
    const apiKey = this.configService.get<string>('resendApiKey');
    const from = this.configService.get<string>('emailFrom');
    const webhookSecret = this.configService.get<string>('resendWebhookSecret');
    const { supportEmail, adminEmail, replyTo } = this.getOperationalInboxes();
    const isTestSender = Boolean(from && from.toLowerCase().includes('onboarding@resend.dev'));
    return {
      configured: Boolean(apiKey && from),
      senderConfigured: Boolean(from),
      senderAddress: from || null,
      isTestSender,
      webhookConfigured: Boolean(webhookSecret),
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

  async sendOtp(to: string, name: string, code: string, expiryMinutes: number): Promise<void> {
    const subject = 'GDG on Campus Aditya University - Verification Code';
    const text = `Hello ${name},\n\nYour verification code is: ${code}\n\nThis code expires in ${expiryMinutes} minutes.\n\nIf you did not request this, please ignore this email.\n\nGDG on Campus Aditya University`;
    await this.deliver({
      to,
      subject,
      text,
      template: 'admin_otp',
      payload: { name, expiryMinutes }
    });
  }

  async sendEmailVerification(to: string, name: string, verificationUrl: string): Promise<void> {
    await this.deliver({
      to,
      subject: 'Verify your email — GDG on Campus Aditya University',
      text: `Hello ${name},\n\nPlease verify your email address using this link:\n${verificationUrl}\n\nIf you did not create this request, you can safely ignore this email.\n\nGDG on Campus — Aditya University`,
      template: 'email_verification',
      payload: { name }
    });
  }

  async sendPasswordReset(
    to: string,
    name: string,
    resetUrl: string,
    expiryMinutes = 30
  ): Promise<void> {
    await this.deliver({
      to,
      subject: 'Password reset — GDG on Campus Aditya University',
      text: `Hello ${name},\n\nWe received a password reset request. Use the link below within ${expiryMinutes} minutes:\n${resetUrl}\n\nIf you did not request this, please ignore this email.\n\nGDG on Campus — Aditya University`,
      template: 'password_reset',
      payload: { name, expiryMinutes }
    });
  }

  async sendSecurityNotification(
    eventTitle: string,
    details: string,
    entityId?: string
  ): Promise<void> {
    const { adminEmail } = this.getOperationalInboxes();
    await this.deliver({
      to: adminEmail,
      subject: `[Security] ${eventTitle}`,
      text: `Security alert for GDG on Campus — Aditya University:\n\n${details}\n\nTime: ${new Date().toISOString()}`,
      template: 'security_notification',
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
      cancellationUrl?: string;
      registrationId?: string;
    }
  ): Promise<void> {
    const isWaitlisted = options?.status === 'WAITLISTED';
    const subject = isWaitlisted
      ? `Waitlisted: ${eventTitle} (${registrationNumber})`
      : `Registration confirmed: ${eventTitle} (${registrationNumber})`;

    const lines = [
      `Hello ${name},`,
      '',
      isWaitlisted
        ? `You have been added to the waitlist for "${eventTitle}". We will notify you if a spot opens up.`
        : `Your free registration for "${eventTitle}" is confirmed!`,
      '',
      `Registration Number: ${registrationNumber}`
    ];

    if (options?.eventDate) lines.push(`Date & Time: ${options.eventDate}`);
    if (options?.venue) lines.push(`Venue: ${options.venue}`);
    if (options?.cancellationUrl) {
      lines.push('', `Need to cancel? Use this link: ${options.cancellationUrl}`);
    }
    lines.push('', 'See you there,', 'GDG on Campus — Aditya University');

    const template = isWaitlisted ? 'registration_waitlisted' : 'registration_confirmation';
    await this.deliver({
      to,
      subject,
      text: lines.join('\n'),
      template,
      idempotencyKey: options?.registrationId
        ? `reg:${options.registrationId}:${template}`
        : undefined,
      payload: { name, eventTitle, registrationNumber, ...options },
      relatedEntityType: 'Registration',
      relatedEntityId: options?.registrationId
    });
  }

  async sendAdminRegistrationNotification(
    eventTitle: string,
    attendeeName: string,
    attendeeEmail: string,
    registrationNumber: string,
    status: string,
    registrationId?: string
  ): Promise<void> {
    const { adminEmail } = this.getOperationalInboxes();
    await this.deliver({
      to: adminEmail,
      subject: `[Registration] ${eventTitle} — ${attendeeName}`,
      text: `New event registration received:\n\nEvent: ${eventTitle}\nName: ${attendeeName}\nEmail: ${attendeeEmail}\nRegistration #: ${registrationNumber}\nStatus: ${status}`,
      template: 'admin_registration_notification',
      idempotencyKey: registrationId ? `reg-admin:${registrationId}` : undefined,
      payload: { eventTitle, attendeeName, registrationNumber, status },
      relatedEntityType: 'Registration',
      relatedEntityId: registrationId
    });
  }

  async sendCancellationConfirmation(
    to: string,
    name: string,
    eventTitle: string,
    registrationNumber: string,
    registrationId?: string
  ): Promise<void> {
    await this.deliver({
      to,
      subject: `Registration cancelled: ${eventTitle} (${registrationNumber})`,
      text: `Hello ${name},\n\nYour registration (${registrationNumber}) for "${eventTitle}" has been cancelled as requested.\n\nIf this was a mistake, please register again while spots remain.\n\nGDG on Campus — Aditya University`,
      template: 'registration_cancelled',
      idempotencyKey: registrationId ? `reg-cancel:${registrationId}` : undefined,
      payload: { name, eventTitle, registrationNumber },
      relatedEntityType: 'Registration',
      relatedEntityId: registrationId
    });
  }

  async sendEventCancellation(
    to: string,
    name: string,
    eventTitle: string,
    reason?: string,
    eventId?: string
  ): Promise<void> {
    const subject = `Event Cancelled: ${eventTitle}`;
    const text = `Hello ${name},\n\nWe regret to inform you that "${eventTitle}" has been cancelled.${reason ? `\n\nReason: ${reason}` : ''}\n\nThank you for your understanding.\n\nGDG on Campus — Aditya University`;
    await this.deliver({
      to,
      subject,
      text,
      template: 'event_cancellation',
      payload: { name, eventTitle, reason },
      relatedEntityType: 'Event',
      relatedEntityId: eventId
    });
  }

  async sendEventReminder(
    to: string,
    name: string,
    eventTitle: string,
    eventDate: string,
    venue?: string,
    eventId?: string
  ): Promise<void> {
    const subject = `Reminder: ${eventTitle} is coming up`;
    const text = `Hello ${name},\n\nThis is a reminder that "${eventTitle}" takes place on ${eventDate}.${venue ? ` Venue: ${venue}.` : ''}\n\nGDG on Campus — Aditya University`;
    await this.deliver({
      to,
      subject,
      text,
      template: 'event_reminder',
      payload: { name, eventTitle, eventDate, venue },
      relatedEntityType: 'Event',
      relatedEntityId: eventId
    });
  }

  async sendContactNotification(
    name: string,
    senderEmail: string,
    subject: string,
    message: string,
    contactId?: string
  ): Promise<void> {
    const { supportEmail } = this.getOperationalInboxes();
    const text = `New contact form submission:\n\nFrom: ${name} <${senderEmail}>\nSubject: ${subject}\n\n${message}`;
    await this.deliver({
      to: supportEmail,
      replyTo: senderEmail,
      subject: `[Contact] ${subject}`,
      text,
      template: 'contact_notification',
      idempotencyKey: contactId ? `contact-admin:${contactId}` : undefined,
      payload: { name, senderEmail, subject },
      relatedEntityType: 'ContactMessage',
      relatedEntityId: contactId
    });
  }

  async sendContactAcknowledgement(
    to: string,
    name: string,
    subject: string,
    contactId?: string
  ): Promise<void> {
    await this.deliver({
      to,
      subject: `We received your message: ${subject}`,
      text: `Hello ${name},\n\nThank you for contacting GDG on Campus — Aditya University. We have received your message regarding "${subject}" and our team will reply soon.\n\nGDG on Campus — Aditya University`,
      template: 'contact_acknowledgement',
      idempotencyKey: contactId ? `contact-ack:${contactId}` : undefined,
      payload: { name, subject },
      relatedEntityType: 'ContactMessage',
      relatedEntityId: contactId
    });
  }

  async sendTeamInvitation(
    to: string,
    recipientName: string,
    senderName: string,
    teamName: string,
    eventTitle: string,
    message?: string
  ): Promise<void> {
    await this.deliver({
      to,
      subject: `You're invited to join ${teamName}`,
      text: `Hello ${recipientName},\n\n${senderName} invited you to join team ${teamName} for ${eventTitle}.${message ? `\n\nMessage: ${message}` : ''}\n\nGDG on Campus — Aditya University`,
      template: 'team_invitation',
      payload: { recipientName, senderName, teamName, eventTitle }
    });
  }

  async sendNotificationEmail(
    to: string,
    name: string,
    title: string,
    message: string
  ): Promise<void> {
    await this.deliver({
      to,
      subject: title,
      text: `Hello ${name},\n\n${message}\n\nGDG on Campus — Aditya University`,
      template: 'notification',
      payload: { name, title }
    });
  }

  /**
   * Persist email delivery log first, guard against duplicates, then send via Resend REST API.
   * Failures are captured safely so callers (e.g. event registration) never fail
   * due to email provider outages.
   */
  async deliver(options: EmailSendOptions): Promise<{
    status: EmailStatus;
    logId?: string;
    providerMessageId?: string;
    skipped?: boolean;
  }> {
    let logId: string | undefined;

    if (this.db?.isConfigured) {
      // Idempotency check prevents duplicate SENT emails for the same entity & template
      if (options.relatedEntityType && options.relatedEntityId) {
        try {
          const existing = await this.db.sql<Array<{ id: string }>>`
            SELECT id
            FROM email_delivery_logs
            WHERE recipient = ${options.to}
              AND template = ${options.template}
              AND related_entity_type = ${options.relatedEntityType}
              AND related_entity_id = ${options.relatedEntityId}
              AND status::text = ${EmailStatus.SENT}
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
        const payload = this.db.json({
          text: options.text,
          ...(options.idempotencyKey ? { idempotencyKey: options.idempotencyKey } : {}),
          ...(options.payload || {})
        });
        const rows = await this.db.sql<Array<{ id: string }>>`
          INSERT INTO email_delivery_logs (
            id, recipient, subject, template, payload, status, attempts,
            related_entity_type, related_entity_id, created_at, updated_at
          )
          VALUES (
            gen_random_uuid(),
            ${options.to},
            ${options.subject},
            ${options.template},
            ${payload},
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

    const apiKey = this.configService.get<string>('resendApiKey');
    const from = this.configService.get<string>('emailFrom');
    const { replyTo } = this.getOperationalInboxes();

    if (!apiKey || !from) {
      if (!this.isProduction) {
        this.logger.log(`[EMAIL DEV] To: ${options.to} | Subject: ${options.subject}`);
        await this.updateLog(logId, EmailStatus.SENT, 1, undefined);
        return { status: EmailStatus.SENT, logId };
      }
      const errMsg =
        'Resend email provider is not configured (missing RESEND_API_KEY or EMAIL_FROM)';
      this.logger.error(errMsg);
      await this.updateLog(logId, EmailStatus.FAILED, 1, errMsg);
      return { status: EmailStatus.FAILED, logId };
    }

    const headers: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    };
    if (options.idempotencyKey) {
      headers['Idempotency-Key'] = options.idempotencyKey;
    }

    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers,
        signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
        body: JSON.stringify({
          from,
          to: [options.to],
          subject: options.subject,
          text: options.text,
          ...(options.replyTo || replyTo ? { reply_to: options.replyTo || replyTo } : {}),
          ...(options.html ? { html: options.html } : {})
        })
      });

      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        const msg = `Resend rejected email (${response.status}): ${detail.slice(0, 200)}`;
        this.logger.error(msg);
        await this.updateLog(logId, EmailStatus.FAILED, 1, msg);
        return { status: EmailStatus.FAILED, logId };
      }

      const data = (
        typeof response.json === 'function' ? await response.json().catch(() => null) : null
      ) as { id?: string } | null;
      const providerMessageId = data?.id;
      this.logger.log(
        `Email accepted by Resend (logId=${logId ?? 'none'}, messageId=${providerMessageId ?? 'unknown'})`
      );
      await this.updateLog(logId, EmailStatus.SENT, 1, undefined, providerMessageId);
      return { status: EmailStatus.SENT, logId, providerMessageId };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Email send failed for ${options.to}: ${msg}`);
      await this.updateLog(logId, EmailStatus.FAILED, 1, msg);
      return { status: EmailStatus.FAILED, logId };
    }
  }

  /**
   * Safe retry helper for failed email logs (max 3 attempts).
   */
  async retryFailed(limit = 25): Promise<{ attempted: number; succeeded: number; failed: number }> {
    if (!this.db?.isConfigured) {
      return { attempted: 0, succeeded: 0, failed: 0 };
    }

    const pending = await this.db.sql<
      Array<{
        id: string;
        recipient: string;
        subject: string;
        payload: Record<string, unknown> | null;
        attempts: number;
      }>
    >`
      SELECT id, recipient, subject, payload, attempts
      FROM email_delivery_logs
      WHERE status::text = ANY(${[EmailStatus.FAILED, EmailStatus.PENDING]})
        AND attempts < 3
      ORDER BY created_at ASC
      LIMIT ${limit}
    `;

    let succeeded = 0;
    let failed = 0;
    const { replyTo } = this.getOperationalInboxes();

    for (const log of pending) {
      const payload = (log.payload || {}) as Record<string, unknown>;
      const text = typeof payload.text === 'string' ? payload.text : log.subject;
      const apiKey = this.configService.get<string>('resendApiKey');
      const from = this.configService.get<string>('emailFrom');

      if (!apiKey || !from) {
        failed += 1;
        continue;
      }

      try {
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json'
          },
          signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
          body: JSON.stringify({
            from,
            to: [log.recipient],
            subject: log.subject,
            text,
            ...(replyTo ? { reply_to: replyTo } : {})
          })
        });

        if (response.ok) {
          const data = (
            typeof response.json === 'function' ? await response.json().catch(() => null) : null
          ) as { id?: string } | null;
          this.logger.log(
            `Retry email accepted by Resend (logId=${log.id}, messageId=${data?.id ?? 'unknown'})`
          );
          await this.updateLog(log.id, EmailStatus.SENT, log.attempts + 1, undefined, data?.id);
          succeeded += 1;
        } else {
          await this.updateLog(
            log.id,
            EmailStatus.FAILED,
            log.attempts + 1,
            `Resend status ${response.status}`
          );
          failed += 1;
        }
      } catch (err) {
        await this.updateLog(
          log.id,
          EmailStatus.FAILED,
          log.attempts + 1,
          err instanceof Error ? err.message : String(err)
        );
        failed += 1;
      }
    }

    return { attempted: pending.length, succeeded, failed };
  }

  async recordWebhookEvent(eventType: string, messageId?: string, reason?: string): Promise<void> {
    if (!this.db?.isConfigured || !messageId) return;
    if (
      eventType !== 'email.bounced' &&
      eventType !== 'email.delivery_delayed' &&
      eventType !== 'email.complained'
    ) {
      return;
    }
    const nextStatus =
      eventType === 'email.bounced' || eventType === 'email.complained'
        ? EmailStatus.FAILED
        : EmailStatus.PENDING;
    try {
      await this.db.sql`
        UPDATE email_delivery_logs
        SET
          status = ${nextStatus},
          last_error = ${reason || `Webhook: ${eventType}`},
          updated_at = NOW()
        WHERE payload->>'providerMessageId' = ${messageId}
      `;
    } catch (err) {
      this.logger.warn(
        `Could not apply Resend webhook (${eventType}): ${formatSafeDatabaseError(err)}`
      );
    }
  }

  private async updateLog(
    logId: string | undefined,
    status: EmailStatus,
    attempts: number,
    lastError: string | undefined,
    providerMessageId?: string
  ): Promise<void> {
    if (!logId || !this.db?.isConfigured) return;
    try {
      if (providerMessageId) {
        const patch = this.db.json({ providerMessageId });
        await this.db.sql`
          UPDATE email_delivery_logs
          SET
            status = ${status},
            attempts = ${attempts},
            last_error = ${lastError ?? null},
            payload = COALESCE(payload, '{}'::jsonb) || ${patch}::jsonb,
            sent_at = CASE WHEN ${status === EmailStatus.SENT} THEN NOW() ELSE sent_at END,
            updated_at = NOW()
          WHERE id = ${logId}
        `;
      } else {
        await this.db.sql`
          UPDATE email_delivery_logs
          SET
            status = ${status},
            attempts = ${attempts},
            last_error = ${lastError ?? null},
            sent_at = CASE WHEN ${status === EmailStatus.SENT} THEN NOW() ELSE sent_at END,
            updated_at = NOW()
          WHERE id = ${logId}
        `;
      }
    } catch (err) {
      this.logger.warn(
        `Could not update EmailDeliveryLog ${logId}: ${formatSafeDatabaseError(err)}`
      );
    }
  }
}
