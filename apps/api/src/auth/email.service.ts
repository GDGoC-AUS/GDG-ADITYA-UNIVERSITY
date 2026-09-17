import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Email service abstraction for sending OTP and auth-related emails.
 *
 * In development/test: Logs emails to console (mockable for tests).
 * In production: Integrate with actual email provider (SendGrid, AWS SES, etc.)
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly isDevelopment: boolean;

  constructor(private configService: ConfigService) {
    this.isDevelopment = this.configService.get<string>('nodeEnv') === 'development';
  }

  /**
   * Send OTP code via email
   */
  async sendOtp(to: string, name: string, code: string, expiryMinutes: number): Promise<void> {
    const subject = 'GDG on Campus - Your Login Verification Code';
    const body = this.formatOtpEmail(name, code, expiryMinutes);

    await this.send(to, subject, body);
  }

  /**
   * Format OTP email body
   */
  private formatOtpEmail(name: string, code: string, expiryMinutes: number): string {
    return `
Hello ${name},

Your verification code for GDG on Campus Aditya University is:

${code}

This code will expire in ${expiryMinutes} minutes.

If you didn't request this code, please ignore this email.

Best regards,
GDG on Campus Team
Aditya University
    `.trim();
  }

  /**
   * Send email (abstraction layer)
   */
  private async send(to: string, subject: string, body: string): Promise<void> {
    if (this.isDevelopment) {
      // Development: Log to console
      this.logger.log('===== EMAIL (DEV MODE) =====');
      this.logger.log(`To: ${to}`);
      this.logger.log(`Subject: ${subject}`);
      this.logger.log(`Body:\n${body}`);
      this.logger.log('============================');
      return;
    }

    // Production: Integrate with email provider
    // TODO: Implement actual email sending
    // Example with SendGrid:
    // const sgMail = require('@sendgrid/mail');
    // sgMail.setApiKey(process.env.SENDGRID_API_KEY);
    // await sgMail.send({ to, from: 'noreply@gdg.example.com', subject, text: body });

    this.logger.warn('Email sending not configured for production. Email not sent.');
  }
}
