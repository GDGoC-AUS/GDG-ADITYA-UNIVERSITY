import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRegistrationDto } from './dto/create-registration.dto';
import { EventStatus, RegistrationStatus, UserRole, Prisma } from '@prisma/client';
import { FinalizeRegistrationFileDto } from './dto/create-registration.dto';
import { EmailService } from '../auth/email.service';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';

@Injectable()
export class RegistrationsService {
  constructor(
    private prisma: PrismaService,
    private emailService: EmailService
  ) {}

  /**
   * Generate unique registration number
   */
  private async generateRegistrationNumber(
    eventId: string,
    client: Prisma.TransactionClient = this.prisma
  ): Promise<string> {
    const count = await client.registration.count({
      where: { eventId }
    });
    const event = await client.event.findUnique({
      where: { id: eventId },
      select: { slug: true }
    });
    const prefix = event?.slug.substring(0, 8).toUpperCase() || 'REG';
    return `${prefix}-${(count + 1).toString().padStart(6, '0')}`;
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
  private validateAnswers(fields: any[], answers: any[]): void {
    const answerMap = new Map(answers.map((a) => [a.fieldId, a.value]));

    // Check required fields
    for (const field of fields) {
      if (field.isRequired && (!answerMap.has(field.id) || answerMap.get(field.id) === '')) {
        throw new BadRequestException(`Required field "${field.label}" is missing`);
      }

      const value = answerMap.get(field.id);

      // Validate field type-specific rules
      if (value !== undefined && value !== '') {
        switch (field.fieldType) {
          case 'NUMBER':
            if (isNaN(Number(value))) {
              throw new BadRequestException(`Field "${field.label}" must be a number`);
            }
            break;
          case 'DROPDOWN':
          case 'RADIO':
            if (field.options && !field.options.includes(value)) {
              throw new BadRequestException(`Invalid option for field "${field.label}"`);
            }
            break;
        }
      }
    }
  }

  /**
   * Create registration with capacity check (transaction-safe)
   */
  async create(dto: CreateRegistrationDto, userId: string): Promise<any> {
    // Use serializable transaction for capacity safety
    return this.prisma
      .$transaction(
        async (tx) => {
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
            const isMember = team.members.some((m) => m.userId === userId);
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
          if (event.registrationForm?.fields) {
            this.validateAnswers(event.registrationForm.fields, dto.answers);
          }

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
              data: dto.answers.map((answer) => ({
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
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          timeout: 10000
        }
      )
      .then(async (registration) => {
        if (registration) {
          const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { email: true, name: true }
          });
          if (user)
            await this.emailService.sendRegistrationConfirmation(
              user.email,
              user.name,
              registration.event.title,
              registration.registrationNumber || ''
            );
        }
        return registration;
      });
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
    const field = registration.event.registrationForm?.fields.find((item) => item.id === fieldId);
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
    if (!dto.storagePath.startsWith(requiredPrefix))
      throw new BadRequestException('Invalid storage path');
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
            registrationOpenAt: true,
            registrationCloseAt: true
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

    return this.prisma.registration.update({
      where: { id },
      data: {
        status: RegistrationStatus.CANCELLED,
        cancelledAt: new Date()
      }
    });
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
