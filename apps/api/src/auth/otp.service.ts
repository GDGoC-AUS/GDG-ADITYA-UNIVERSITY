import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from './email.service';
import * as crypto from 'crypto';

const OTP_EXPIRY_MINUTES = 10;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const OTP_MAX_REQUESTS_PER_WINDOW = 3;

@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  constructor(
    private prisma: PrismaService,
    private emailService: EmailService
  ) {}

  /**
   * Generate a 6-digit OTP
   */
  private generateCode(): string {
    return crypto.randomInt(100000, 999999).toString();
  }

  /**
   * Generate and send OTP to user
   */
  async generateAndSend(userId: string, email: string, name: string): Promise<void> {
    // Rate limiting: check recent OTP requests
    const recentOtps = await this.prisma.$queryRaw<Array<{ count: number }>>`
      SELECT COUNT(*) as count
      FROM otp_codes
      WHERE user_id = ${userId}
        AND created_at > NOW() - INTERVAL '${OTP_RATE_LIMIT_WINDOW_MS} milliseconds'
    `;

    if (recentOtps[0]?.count >= OTP_MAX_REQUESTS_PER_WINDOW) {
      this.logger.warn(`OTP rate limit exceeded for user ${userId}`);
      throw new Error('Too many OTP requests. Please try again later.');
    }

    // Invalidate any existing OTPs for this user
    await this.prisma.$executeRaw`
      UPDATE otp_codes
      SET used = true
      WHERE user_id = ${userId} AND used = false
    `;

    // Generate new OTP
    const code = this.generateCode();
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

    // Store OTP in database
    await this.prisma.$executeRaw`
      INSERT INTO otp_codes (id, user_id, code, expires_at, attempts, used, created_at)
      VALUES (
        gen_random_uuid(),
        ${userId},
        ${crypto.createHash('sha256').update(code).digest('hex')},
        ${expiresAt},
        0,
        false,
        NOW()
      )
    `;

    // Send OTP via email
    await this.emailService.sendOtp(email, name, code, OTP_EXPIRY_MINUTES);

    this.logger.log(`OTP generated for user ${userId}`); // code never logged
  }

  /**
   * Verify OTP code
   */
  async verify(userId: string, code: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx: any) => {
      const otpRecords = await tx.$queryRaw<Array<{ id: string; code: string; attempts: number }>>`
        SELECT id, code, attempts
        FROM otp_codes
        WHERE user_id = ${userId}
          AND used = false
          AND expires_at > NOW()
        ORDER BY created_at DESC
        LIMIT 1
        FOR UPDATE
      `;

      if (otpRecords.length === 0) {
        this.logger.warn(`No valid OTP found for user ${userId}`);
        return false;
      }

      const otp = otpRecords[0];
      if (otp.attempts >= OTP_MAX_ATTEMPTS) {
        await tx.$executeRaw`UPDATE otp_codes SET used = true WHERE id = ${otp.id}`;
        return false;
      }

      await tx.$executeRaw`
        UPDATE otp_codes
        SET attempts = attempts + 1
        WHERE id = ${otp.id}
      `;

      const expectedHash = crypto.createHash('sha256').update(code).digest('hex');
      const valid =
        otp.code.length === expectedHash.length &&
        crypto.timingSafeEqual(Buffer.from(otp.code), Buffer.from(expectedHash));
      if (!valid) {
        this.logger.warn(`Invalid OTP code attempt for user ${userId}`);
        return false;
      }

      await tx.$executeRaw`UPDATE otp_codes SET used = true WHERE id = ${otp.id}`;
      this.logger.log(`OTP verified successfully for user ${userId}`);
      return true;
    });
  }

  /**
   * Cleanup expired OTPs (should be called periodically)
   */
  async cleanupExpired(): Promise<void> {
    const result = await this.prisma.$executeRaw`
      DELETE FROM otp_codes
      WHERE expires_at < NOW() - INTERVAL '24 hours'
    `;

    this.logger.log(`Cleaned up ${result} expired OTP records`);
  }
}
