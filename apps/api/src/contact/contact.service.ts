import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ContactMessageStatus } from '@gdg/types';
import { IsEmail, IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { PostgresService } from '../database/postgres.service';
import { EmailService } from '../auth/email.service';
import { AuditService } from '../audit/audit.service';

export class SubmitContactDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(200)
  subject!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(4000)
  message!: string;

  // Honeypot spam trap — must remain empty for legitimate users
  @IsOptional()
  @IsString()
  website?: string;
}

export class UpdateContactStatusDto {
  @IsEnum(ContactMessageStatus)
  status!: ContactMessageStatus;
}

@Injectable()
export class ContactService {
  constructor(
    private readonly db: PostgresService,
    private readonly emailService: EmailService,
    private readonly auditService: AuditService
  ) {}

  async submit(dto: SubmitContactDto, ipAddress?: string) {
    if (dto.website && dto.website.trim().length > 0) {
      return { success: true, message: 'Thank you for reaching out!' };
    }

    if (!dto.message.trim()) {
      throw new BadRequestException('Message cannot be empty');
    }

    const [record] = await this.db.sql<
      Array<{ id: string; name: string; email: string; subject: string; message: string }>
    >`
      INSERT INTO contact_messages (
        id, name, email, subject, message, status, ip_address, created_at, updated_at
      )
      VALUES (
        gen_random_uuid(),
        ${dto.name.trim()},
        ${dto.email.trim().toLowerCase()},
        ${dto.subject.trim()},
        ${dto.message.trim()},
        ${ContactMessageStatus.NEW},
        ${ipAddress ?? null},
        NOW(),
        NOW()
      )
      RETURNING id, name, email, subject, message
    `;

    void this.emailService
      .sendContactNotification(record.name, record.email, record.subject, record.message, record.id)
      .catch(() => {});
    void this.emailService
      .sendContactAcknowledgement(record.email, record.name, record.subject, record.id)
      .catch(() => {});

    return {
      success: true,
      id: record.id,
      message: 'Message received. Our team will get back to you soon.'
    };
  }

  findAllAdmin() {
    return this.db.sql`
      SELECT
        id, name, email, subject, message, status,
        ip_address AS "ipAddress",
        created_at AS "createdAt",
        updated_at AS "updatedAt"
      FROM contact_messages
      ORDER BY created_at DESC
      LIMIT 200
    `;
  }

  async updateStatus(id: string, status: ContactMessageStatus, actorId: string) {
    const existing = await this.db.sql`SELECT id FROM contact_messages WHERE id = ${id} LIMIT 1`;
    if (existing.length === 0) throw new NotFoundException('Message not found');

    const [updated] = await this.db.sql`
      UPDATE contact_messages
      SET status = ${status}, updated_at = NOW()
      WHERE id = ${id}
      RETURNING
        id, name, email, subject, message, status,
        ip_address AS "ipAddress",
        created_at AS "createdAt",
        updated_at AS "updatedAt"
    `;
    await this.auditService.log({
      userId: actorId,
      action: 'CONTACT_STATUS_UPDATED',
      entityType: 'ContactMessage',
      entityId: id,
      metadata: { status }
    });
    return updated;
  }
}
