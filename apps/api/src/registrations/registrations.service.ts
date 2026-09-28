import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  Optional,
  Logger
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRegistrationDto } from './dto/create-registration.dto';
import { EventStatus, RegistrationStatus, TicketStatus, UserRole } from '@gdg/types';
import { NotificationCategory } from '@prisma/client';
import { FinalizeRegistrationFileDto } from './dto/create-registration.dto';
import { EmailService } from '../auth/email.service';
import { NotificationsService } from '../notifications/notifications.service';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';

type RegistrationFieldForValidation = {
  id: string;
  label: string;
  fieldType: string;
  isRequired: boolean;
  options: unknown;
  validationRules: unknown;
};
type RegistrationAnswerInput = CreateRegistrationDto['answers'][number];

@Injectable()
export class RegistrationsService {
  private readonly logger = new Logger(RegistrationsService.name);

  constructor(
    private prisma: PrismaService,
    private emailService: EmailService,
    @Optional() private readonly notificationsService?: NotificationsService
  ) {}

  private async generateRegistrationNumber(
    eventId: string,
    client: any = this.prisma
  ): Promise<string> {
    const event = await client.event.findUnique({
      where: { id: eventId },
      select: { slug: true }
    });
    const prefix = event?.slug.substring(0, 8).toUpperCase() || 'REG';
    // Keep the public PREFIX-000001 format while serializing the allocation
    // across transactions that can otherwise observe the same next number.
    await client.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${prefix}))`;
    const rows = await client.$queryRaw<Array<{ nextNumber: bigint }>>`
      SELECT COALESCE(MAX(CAST(SUBSTRING(registration_number FROM '-([0-9]+)$') AS BIGINT)), 0) + 1 AS "nextNumber"
      FROM registrations
      WHERE registration_number ~ ${`^${prefix}-[0-9]+$`}
    `;
    const nextNumber = rows[0]?.nextNumber ?? 1n;
    return `${prefix}-${nextNumber.toString().padStart(6, '0')}`;
  }

  /**
   * Validate registration is open
   */
  private validateRegistrationOpen(event: any): void {
    const now = new Date();

    // Check event status
    if (event.status !== EventStatus.REGISTRATION_OPEN && event.status !== EventStatus.PUBLISHED) {
      throw new BadRequestException('Registration is not open for this event');
    }

    // Check registration window
    if (event.registrationOpenAt && event.registrationOpenAt > now) {
      throw new BadRequestException('Registration has not opened yet');
    }

    if (event.registrationCloseAt && event.registrationCloseAt < now) {
      throw new BadRequestException('Registration has closed');
    }
  }

  /**
   * Validate form answers
   */
  private validateAnswers(
    fields: RegistrationFieldForValidation[],
    answers: RegistrationAnswerInput[]
  ): void {
    if (!Array.isArray(answers)) {
      throw new BadRequestException('Answers must be an array');
    }

    const fieldsById = new Map(fields.map((field) => [field.id, field]));
    const answerMap = new Map<string, string | undefined>();

    for (const answer of answers) {
      if (
        !answer ||
        typeof answer.fieldId !== 'string' ||
        answer.fieldId.trim() === '' ||
        (answer.value !== undefined && typeof answer.value !== 'string')
      ) {
        throw new BadRequestException('Malformed registration answer');
      }

      const field = fieldsById.get(answer.fieldId);
      if (!field) {
        throw new BadRequestException(`Field "${answer.fieldId}" does not belong to this form`);
      }
      if (answerMap.has(answer.fieldId)) {
        throw new BadRequestException(`Field "${field.label}" was submitted more than once`);
      }
      answerMap.set(answer.fieldId, answer.value);
    }

    for (const field of fields) {
      const value = answerMap.get(field.id);
      const isBlank = value === undefined || value.trim() === '';
      if (field.isRequired && isBlank && field.fieldType !== 'FILE_UPLOAD') {
        throw new BadRequestException(`Required field "${field.label}" is missing`);
      }
      if (isBlank) {
        continue;
      }

      const options = Array.isArray(field.options)
        ? field.options.filter((option: any): option is string => typeof option === 'string')
        : [];
      if (
        (field.fieldType === 'DROPDOWN' || field.fieldType === 'RADIO') &&
        (!options.length || !options.includes(value))
      ) {
        throw new BadRequestException(`Invalid option for field "${field.label}"`);
      }
      if (field.fieldType === 'CHECKBOX' && value !== 'true' && value !== 'false') {
        throw new BadRequestException(`Field "${field.label}" must be a checkbox value`);
      }
      if (field.fieldType === 'FILE_UPLOAD') {
        throw new BadRequestException(`Field "${field.label}" must be uploaded separately`);
      }
      if (field.fieldType === 'NUMBER' && !this.isStrictNumber(value)) {
        throw new BadRequestException(`Field "${field.label}" must be a number`);
      }

      if (field.fieldType === 'TEXT' || field.fieldType === 'NUMBER') {
        const rules = this.getValidationRules(field.validationRules);
        if (rules.min !== undefined) {
          const meetsMinimum =
            field.fieldType === 'NUMBER' ? Number(value) >= rules.min : value.length >= rules.min;
          if (!meetsMinimum) {
            throw new BadRequestException(`Field "${field.label}" is below the minimum`);
          }
        }
        if (rules.max !== undefined) {
          const meetsMaximum =
            field.fieldType === 'NUMBER' ? Number(value) <= rules.max : value.length <= rules.max;
          if (!meetsMaximum) {
            throw new BadRequestException(`Field "${field.label}" exceeds the maximum`);
          }
        }
        if (rules.pattern !== undefined) {
          if (!this.isSafePattern(rules.pattern)) {
            throw new BadRequestException(`Field "${field.label}" has invalid validation rules`);
          }
          if (value.length > 2000) {
            throw new BadRequestException(`Field "${field.label}" exceeds maximum length`);
          }
          let matches = false;
          try {
            const safeValue = value.slice(0, 2000);
            matches = new RegExp(rules.pattern).test(safeValue);
          } catch {
            throw new BadRequestException(`Field "${field.label}" has invalid validation rules`);
          }
          if (!matches) {
            throw new BadRequestException(`Field "${field.label}" has an invalid format`);
          }
        }
      }
    }
  }

  private isStrictNumber(value: string): boolean {
    return (
      /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(value.trim()) &&
      Number.isFinite(Number(value))
    );
  }

  private getValidationRules(value: unknown): {
    min?: number;
    max?: number;
    pattern?: string;
  } {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return {};
    }
    const rules = value as { min?: unknown; max?: unknown; pattern?: unknown };
    return {
      ...(typeof rules.min === 'number' && Number.isFinite(rules.min) ? { min: rules.min } : {}),
      ...(typeof rules.max === 'number' && Number.isFinite(rules.max) ? { max: rules.max } : {}),
      ...(typeof rules.pattern === 'string' ? { pattern: rules.pattern } : {})
    };
  }

  private isSafePattern(pattern: string): boolean {
    if (typeof pattern !== 'string' || pattern.length === 0 || pattern.length > 200) {
      return false;
    }
    if (/(\([^)]*[+*][^)]*\))[+*]/.test(pattern)) {
      return false;
    }
    const quantifierCount = (pattern.match(/[+*{]/g) || []).length;
    if (quantifierCount > 10) {
      return false;
    }
    try {
      void new RegExp(pattern);
    } catch {
      return false;
    }
    return true;
  }

  private isRetryableTransactionError(error: unknown): boolean {
    const e = error as { code?: string; name?: string };
    return Boolean(e && (e.code === 'P2034' || e.code === 'P2002'));
  }

  /**
   * Create registration with capacity check (transaction-safe)
   */
  async create(dto: CreateRegistrationDto, userId: string): Promise<any> {
    let registration: { event: { title: string }; registrationNumber: string | null } | null = null;
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        registration = await this.prisma.$transaction(
          async (tx: any) => {
            // Fetch event with lock
            const event = await tx.event.findUnique({
              where: { id: dto.eventId },
              include: {
                registrationForm: {
                  include: {
                    fields: true
                  }
                }
              }
            });

            if (!event) {
              throw new NotFoundException('Event not found');
            }

            // Validate registration is open
            this.validateRegistrationOpen(event);

            // Serialize all capacity decisions for this event before counting.
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`registration-capacity:${dto.eventId}`}))`;

            // Check if user already registered
            const existingReg = await tx.registration.findUnique({
              where: {
                eventId_userId: {
                  eventId: dto.eventId,
                  userId
                }
              }
            });

            if (existingReg) {
              throw new ConflictException('You are already registered for this event');
            }

            // Check capacity based on type
            if (event.capacity) {
              if (event.capacityType === 'PARTICIPANTS') {
                const confirmedCount = await tx.registration.count({
                  where: {
                    eventId: dto.eventId,
                    status: { in: [RegistrationStatus.CONFIRMED, RegistrationStatus.PENDING] }
                  }
                });

                if (confirmedCount >= event.capacity) {
                  throw new BadRequestException('Event has reached maximum capacity');
                }
              } else if (event.capacityType === 'TEAMS' && dto.teamId) {
                const teamCount = await tx.team.count({
                  where: {
                    eventId: dto.eventId
                  }
                });

                if (teamCount >= event.capacity) {
                  throw new BadRequestException('Event has reached maximum team capacity');
                }
              }
            }

            // Validate team if provided
            if (dto.teamId) {
              const team = await tx.team.findUnique({
                where: { id: dto.teamId },
                include: {
                  members: true
                }
              });

              if (!team || team.eventId !== dto.eventId) {
                throw new BadRequestException('Invalid team for this event');
              }

              // Check if user is a member
              const isMember = team.members.some((m: any) => m.userId === userId);
              if (!isMember) {
                throw new BadRequestException('You are not a member of this team');
              }

              // Check max team size
              if (event.maxTeamSize) {
                const teamRegistrations = await tx.registration.count({
                  where: {
                    teamId: dto.teamId,
                    status: { in: [RegistrationStatus.CONFIRMED, RegistrationStatus.PENDING] }
                  }
                });

                if (teamRegistrations >= event.maxTeamSize) {
                  throw new BadRequestException('Team has reached maximum size');
                }
              }
            }

            // Validate form answers
            this.validateAnswers(event.registrationForm?.fields ?? [], dto.answers);

            // Generate registration number
            const registrationNumber = await this.generateRegistrationNumber(dto.eventId, tx);

            // Create registration
            const registration = await tx.registration.create({
              data: {
                eventId: dto.eventId,
                userId,
                teamId: dto.teamId,
                status: event.fee ? RegistrationStatus.PENDING : RegistrationStatus.CONFIRMED,
                registrationNumber,
                confirmedAt: event.fee ? null : new Date()
              }
            });

            // Save answers
            if (dto.answers.length > 0) {
              await tx.registrationAnswer.createMany({
                data: dto.answers.map((answer: any) => ({
                  registrationId: registration.id,
                  fieldId: answer.fieldId,
                  value: answer.value
                }))
              });
            }

            const result = await tx.registration.findUnique({
              where: { id: registration.id },
              include: {
                event: {
                  select: {
                    id: true,
                    title: true,
                    slug: true,
                    eventType: true,
                    mode: true
                  }
                },
                team: true,
                answers: {
                  include: {
                    field: true
                  }
                }
              }
            });
            return result;
          },
          {
            isolationLevel: 'Serializable' as unknown as never,
            timeout: 10000
          }
        );
        break;
      } catch (error) {
        if (!this.isRetryableTransactionError(error) || attempt === 3) {
          throw error;
        }
        await new Promise((resolve) => setTimeout(resolve, attempt * 25));
      }
    }

    if (registration) {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { email: true, name: true }
      });
      if (user) {
        try {
          await this.emailService.sendRegistrationConfirmation(
            user.email,
            user.name,
            registration.event.title,
            registration.registrationNumber || ''
          );
        } catch (err) {
          this.logger.warn(`Failed to send registration confirmation email: ${err}`);
        }
      }
      if (this.notificationsService) {
        try {
          await this.notificationsService.send({
            userId,
            title: 'Registration Submitted',
            message: `Your registration for ${registration.event.title} has been received (${registration.registrationNumber || ''}).`,
            category: NotificationCategory.EVENTS,
            eventId: dto.eventId,
            actionUrl: `/events/${dto.eventId}/registration`
          });
        } catch (err) {
          this.logger.warn(`Failed to send registration notification: ${err}`);
        }
      }
    }
    return registration;
  }

  async assertCanUploadFile(
    registrationId: string,
    fieldId: string,
    userId: string
  ): Promise<void> {
    const registration = await this.prisma.registration.findUnique({
      where: { id: registrationId },
      include: { event: { include: { registrationForm: { include: { fields: true } } } } }
    });
    if (!registration || registration.userId !== userId)
      throw new ForbiddenException('You do not have permission to upload this file');
    const field = registration.event.registrationForm?.fields.find(
      (item: any) => item.id === fieldId
    );
    if (!field || field.fieldType !== 'FILE_UPLOAD')
      throw new BadRequestException('This is not a file upload field');
  }

  async finalizeFile(
    registrationId: string,
    dto: FinalizeRegistrationFileDto,
    userId: string
  ): Promise<any> {
    await this.assertCanUploadFile(registrationId, dto.fieldId, userId);
    const requiredPrefix = `registrations/${registrationId}/${dto.fieldId}/`;
    const storedFilename = dto.storagePath.startsWith(requiredPrefix)
      ? dto.storagePath.slice(requiredPrefix.length)
      : '';
    if (
      !storedFilename ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}(?:\.[a-z0-9]{1,10})?$/i.test(
        storedFilename
      ) ||
      dto.originalFilename.includes('/') ||
      dto.originalFilename.includes('\\')
    ) {
      throw new BadRequestException('Invalid storage path');
    }
    const existing = await this.prisma.registrationFile.findFirst({
      where: { registrationId, fieldId: dto.fieldId }
    });
    const data = {
      storagePath: dto.storagePath,
      originalFilename: dto.originalFilename,
      mimeType: dto.mimeType,
      fileSize: dto.fileSize
    };
    return existing
      ? this.prisma.registrationFile.update({ where: { id: existing.id }, data })
      : this.prisma.registrationFile.create({
          data: { registrationId, fieldId: dto.fieldId, ...data }
        });
  }

  /**
   * Get user's registrations
   */
  async findByUser(userId: string): Promise<any[]> {
    return this.prisma.registration.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        event: {
          select: {
            id: true,
            title: true,
            slug: true,
            eventType: true,
            status: true,
            mode: true,
            coverImage: true,
            fee: true,
            currency: true,
            registrationOpenAt: true,
            registrationCloseAt: true
          }
        },
        payments: {
          select: {
            id: true,
            status: true,
            amount: true,
            currency: true,
            gatewayOrderId: true,
            paidAt: true
          },
          orderBy: { createdAt: 'desc' }
        },
        tickets: {
          select: {
            id: true,
            ticketNumber: true,
            status: true,
            issuedAt: true
          }
        },
        team: {
          include: {
            members: {
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                    email: true
                  }
                }
              }
            }
          }
        }
      }
    });
  }

  /**
   * Get registrations for an event (management)
   */
  async findByEvent(eventId: string, userId: string, userRole: UserRole): Promise<any[]> {
    // Check authorization
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: { id: true, organizerId: true }
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    if (userRole !== UserRole.ADMIN && event.organizerId !== userId) {
      throw new ForbiddenException(
        'You do not have permission to view registrations for this event'
      );
    }

    return this.prisma.registration.findMany({
      where: { eventId },
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            college: true
          }
        },
        team: {
          select: {
            id: true,
            name: true
          }
        },
        payments: {
          select: {
            id: true,
            status: true,
            amount: true,
            currency: true,
            gatewayOrderId: true,
            paidAt: true
          },
          orderBy: { createdAt: 'desc' }
        },
        tickets: {
          select: {
            id: true,
            ticketNumber: true,
            status: true,
            issuedAt: true
          }
        },
        answers: {
          include: {
            field: {
              select: {
                id: true,
                label: true,
                fieldType: true
              }
            }
          }
        }
      }
    });
  }

  /**
   * Get single registration details
   */
  async findOne(id: string, userId: string, userRole: UserRole): Promise<any> {
    const registration = await this.prisma.registration.findUnique({
      where: { id },
      include: {
        event: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            college: true
          }
        },
        team: {
          include: {
            members: {
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                    email: true
                  }
                }
              }
            }
          }
        },
        answers: {
          include: {
            field: true
          }
        }
      }
    });

    if (!registration) {
      throw new NotFoundException('Registration not found');
    }

    // Authorization: user owns registration OR user manages the event
    if (
      registration.userId !== userId &&
      userRole !== UserRole.ADMIN &&
      registration.event.organizerId !== userId
    ) {
      throw new ForbiddenException('You do not have permission to view this registration');
    }

    return registration;
  }

  /**
   * Cancel registration
   */
  async cancel(id: string, userId: string, userRole: UserRole): Promise<any> {
    const registration = await this.prisma.registration.findUnique({
      where: { id },
      include: {
        event: {
          select: {
            id: true,
            organizerId: true,
            status: true
          }
        }
      }
    });

    if (!registration) {
      throw new NotFoundException('Registration not found');
    }

    // Authorization: user owns registration OR user manages the event
    if (
      registration.userId !== userId &&
      userRole !== UserRole.ADMIN &&
      registration.event.organizerId !== userId
    ) {
      throw new ForbiddenException('You do not have permission to cancel this registration');
    }

    // Check if already cancelled
    if (registration.status === RegistrationStatus.CANCELLED) {
      throw new BadRequestException('Registration is already cancelled');
    }

    // Prevent cancellation if event has started
    if (
      registration.event.status === EventStatus.ONGOING ||
      registration.event.status === EventStatus.COMPLETED
    ) {
      throw new BadRequestException(
        'Cannot cancel registration for an event that has started or completed'
      );
    }

    const updated = await this.prisma.registration.update({
      where: { id },
      data: {
        status: RegistrationStatus.CANCELLED,
        cancelledAt: new Date()
      }
    });

    if (this.prisma.ticket?.updateMany) {
      await this.prisma.ticket.updateMany({
        where: {
          registrationId: id,
          status: { in: [TicketStatus.ACTIVE, TicketStatus.EXPIRED] }
        },
        data: {
          status: TicketStatus.CANCELLED
        }
      });
    }

    return updated;
  }

  /**
   * Export registrations (CSV format)
   */
  async exportRegistrations(eventId: string, userId: string, userRole: UserRole): Promise<string> {
    const registrations = await this.findByEvent(eventId, userId, userRole);

    if (registrations.length === 0) {
      return 'No registrations found';
    }

    // Build CSV header
    const headers = [
      'Registration Number',
      'Name',
      'Email',
      'Phone',
      'College',
      'Status',
      'Team',
      'Registered At'
    ];

    // Add custom field headers
    const customFields = new Set<string>();
    registrations.forEach((reg) => {
      reg.answers.forEach((answer: any) => {
        customFields.add(answer.field.label);
      });
    });
    headers.push(...Array.from(customFields));

    // Build CSV rows
    const rows = registrations.map((reg) => {
      const answerMap = new Map(reg.answers.map((a: any) => [a.field.label, a.value || '']));

      const row = [
        reg.registrationNumber || '',
        reg.user.name || '',
        reg.user.email || '',
        reg.user.phone || '',
        reg.user.college || '',
        reg.status || '',
        reg.team?.name || '',
        reg.createdAt.toISOString() || ''
      ];

      // Add custom field values
      customFields.forEach((field) => {
        row.push(answerMap.get(field) || '');
      });

      return row;
    });

    // Convert to CSV
    const csvContent = [headers, ...rows]
      .map((row) => row.map((cell) => `"${cell}"`).join(','))
      .join('\n');

    return csvContent;
  }

  async exportDocument(
    eventId: string,
    userId: string,
    userRole: UserRole,
    format: 'xlsx' | 'pdf'
  ): Promise<Buffer> {
    const registrations = await this.findByEvent(eventId, userId, userRole);
    const customFields = Array.from(
      new Set(
        registrations.flatMap((registration) =>
          registration.answers.map((answer: any) => answer.field.label)
        )
      )
    );
    const headers = [
      'Registration Number',
      'Name',
      'Email',
      'Phone',
      'College',
      'Status',
      'Team',
      'Registered At',
      ...customFields
    ];
    const rows = registrations.map((registration) => {
      const answers = new Map(
        registration.answers.map((answer: any) => [answer.field.label, answer.value || ''])
      );
      return [
        registration.registrationNumber || '',
        registration.user.name || '',
        registration.user.email || '',
        registration.user.phone || '',
        registration.user.college || '',
        registration.status,
        registration.team?.name || '',
        registration.createdAt.toISOString(),
        ...customFields.map((field) => answers.get(field) || '')
      ];
    });
    if (format === 'xlsx') {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Registrations');
      sheet.addRow(headers);
      rows.forEach((row) => sheet.addRow(row));
      sheet.getRow(1).font = { bold: true };
      sheet.columns.forEach((column) => {
        column.width = 22;
      });
      return Buffer.from(await workbook.xlsx.writeBuffer());
    }
    return new Promise<Buffer>((resolve, reject) => {
      const document = new PDFDocument({ margin: 36, size: 'A4', layout: 'landscape' });
      const chunks: Buffer[] = [];
      document.on('data', (chunk: Buffer) => chunks.push(chunk));
      document.on('end', () => resolve(Buffer.concat(chunks)));
      document.on('error', reject);
      document.fontSize(16).text('Event registrations');
      document.moveDown().fontSize(8).text(headers.join(' | '));
      document.moveDown();
      rows.forEach((row) => {
        document.text(row.join(' | '), { width: 720 });
      });
      document.end();
    });
  }
}
