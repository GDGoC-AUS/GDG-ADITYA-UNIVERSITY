import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ContactMessageStatus } from '@prisma/client';
import { IsEmail, IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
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
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
    private readonly auditService: AuditService
  ) {}

  async submit(dto: SubmitContactDto, ipAddress?: string) {
    // Honeypot check: pretend success without storing spam
    if (dto.website && dto.website.trim().length > 0) {
      return { success: true, message: 'Thank you for reaching out!' };
    }

    if (!dto.message.trim()) {
      throw new BadRequestException('Message cannot be empty');
    }

    const record = await this.prisma.contactMessage.create({
      data: {
        name: dto.name.trim(),
        email: dto.email.trim().toLowerCase(),
        subject: dto.subject.trim(),
        message: dto.message.trim(),
        ipAddress
      }
    });

    // Notify admin asynchronously without blocking user submission
    void this.emailService
      .sendContactNotification(record.name, record.email, record.subject, record.message, record.id)
      .catch(() => {});

    return {
      success: true,
      id: record.id,
      message: 'Message received. Our team will get back to you soon.'
    };
  }

  findAllAdmin() {
    return this.prisma.contactMessage.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200
    });
  }

  async updateStatus(id: string, status: ContactMessageStatus, actorId: string) {
    const existing = await this.prisma.contactMessage.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Message not found');
    const updated = await this.prisma.contactMessage.update({
      where: { id },
      data: { status }
    });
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
