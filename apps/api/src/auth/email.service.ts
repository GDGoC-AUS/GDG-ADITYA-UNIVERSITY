import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface EmailSendOptions {
  to: string;
  subject: string;
  text: string;
  html?: string;
  template: string;
  payload?: Record<string, unknown>;
  relatedEntityType?: string;
  relatedEntityId?: string;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly isProduction: boolean;

  constructor(
    private readonly configService: ConfigService,
    @Optional() private readonly prisma?: PrismaService
  ) {
    this.isProduction = this.configService.get<string>('nodeEnv') === 'production';
  }

  async sendOtp(to: string, name: string, code: string, expiryMinutes: number): Promise<void> {
    const subject = 'GDG on Campus Aditya University - Verification Code';
    const text = `Hello ${name},\n\nYour verification code is: ${code}\n\nThis code expires in ${expiryMinutes} minutes.\n\nIf you did not request this, please ignore this email.\n\nGDG on Campus Aditya University`;
    await this.deliver({ to, subject, text, template: 'admin_otp', payload: { name, expiryMinutes } });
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

    await this.deliver({
      to,
      subject,
      text: lines.join('\n'),
      template: isWaitlisted ? 'registration_waitlisted' : 'registration_confirmation',
      payload: { name, eventTitle, registrationNumber, ...options },
      relatedEntityType: 'Registration',
      relatedEntityId: options?.registrationId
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
    const adminEmail = this.configService.get<string>('adminContactEmail');
    if (!adminEmail) {
      this.logger.log(`Contact form message received from ${senderEmail} (no ADMIN_CONTACT_EMAIL configured).`);
      return;
    }
    const text = `New contact form submission:\n\nFrom: ${name} <${senderEmail}>\nSubject: ${subject}\n\n${message}`;
    await this.deliver({
      to: adminEmail,
      subject: `[Contact] ${subject}`,
      text,
      template: 'contact_notification',
      payload: { name, senderEmail, subject },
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
   * Persist email delivery log first, then send via Resend REST API.
   * Failures are captured safely so callers (e.g. event registration) never fail
   * due to email provider outages.
   */
  async deliver(options: EmailSendOptions): Promise<{ status: EmailStatus; logId?: string; providerMessageId?: string }> {
    let logId: string | undefined;

    if (this.prisma?.emailDeliveryLog) {
      try {
        const log = await this.prisma.emailDeliveryLog.create({
          data: {
            recipient: options.to,
            subject: options.subject,
            template: options.template,
            payload: {
              text: options.text,
              ...(options.payload || {})
            } as never,
            status: EmailStatus.PENDING,
            attempts: 0,
            relatedEntityType: options.relatedEntityType,
            relatedEntityId: options.relatedEntityId
          }
        });
        logId = log.id;
      } catch (err) {
        this.logger.warn(`Could not persist EmailDeliveryLog: ${String(err)}`);
      }
    }

    const apiKey = this.configService.get<string>('resendApiKey');
    const from = this.configService.get<string>('emailFrom');

    if (!apiKey || !from) {
      if (!this.isProduction) {
        this.logger.log(`[EMAIL DEV] To: ${options.to} | Subject: ${options.subject}`);
        await this.updateLog(logId, EmailStatus.SENT, 1, undefined);
        return { status: EmailStatus.SENT, logId };
      }
      const errMsg = 'Resend email provider is not configured (missing RESEND_API_KEY or EMAIL_FROM)';
      this.logger.error(errMsg);
      await this.updateLog(logId, EmailStatus.FAILED, 1, errMsg);
      return { status: EmailStatus.FAILED, logId };
    }

    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from,
          to: [options.to],
          subject: options.subject,
          text: options.text,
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
      await this.updateLog(logId, EmailStatus.SENT, 1, undefined);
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
    if (!this.prisma?.emailDeliveryLog) {
      return { attempted: 0, succeeded: 0, failed: 0 };
    }

    const pending = await this.prisma.emailDeliveryLog.findMany({
      where: {
        status: { in: [EmailStatus.FAILED, EmailStatus.PENDING] },
        attempts: { lt: 3 }
      },
      orderBy: { createdAt: 'asc' },
      take: limit
    });

    let succeeded = 0;
    let failed = 0;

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
          body: JSON.stringify({
            from,
            to: [log.recipient],
            subject: log.subject,
            text
          })
        });

        if (response.ok) {
          const data = (
        typeof response.json === 'function' ? await response.json().catch(() => null) : null
      ) as { id?: string } | null;
          this.logger.log(
            `Retry email accepted by Resend (logId=${log.id}, messageId=${data?.id ?? 'unknown'})`
          );
          await this.updateLog(log.id, EmailStatus.SENT, log.attempts + 1, undefined);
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

  private async updateLog(
    logId: string | undefined,
    status: EmailStatus,
    attempts: number,
    lastError: string | undefined
  ): Promise<void> {
    if (!logId || !this.prisma?.emailDeliveryLog) return;
    try {
      await this.prisma.emailDeliveryLog.update({
        where: { id: logId },
        data: {
          status,
          attempts,
          lastError: lastError ?? null,
          ...(status === EmailStatus.SENT ? { sentAt: new Date() } : {})
        }
      });
    } catch (err) {
      this.logger.warn(`Could not update EmailDeliveryLog ${logId}: ${String(err)}`);
    }
  }
}
