import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  Optional,
  Logger
} from '@nestjs/common';
import { PostgresService, PostgresTransaction } from '../database/postgres.service';
import { isPostgresError } from '../database/postgres.errors';
import { CreateRegistrationDto, FinalizeRegistrationFileDto } from './dto/create-registration.dto';
import {
  EventStatus,
  NotificationCategory,
  RegistrationStatus,
  TicketStatus,
  UserRole
} from '@gdg/types';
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
    private readonly db: PostgresService,
    private readonly emailService: EmailService,
    @Optional() private readonly notificationsService?: NotificationsService
  ) {}

  private async generateRegistrationNumber(
    eventId: string,
    tx: PostgresTransaction
  ): Promise<string> {
    const eventRows = await tx<Array<{ slug: string }>>`
      SELECT slug FROM events WHERE id = ${eventId} LIMIT 1
    `;
    const prefix = eventRows[0]?.slug.substring(0, 8).toUpperCase() || 'REG';
    await tx`SELECT pg_advisory_xact_lock(hashtext(${prefix}))`;
    const rows = await tx<Array<{ nextNumber: bigint | string | number }>>`
      SELECT COALESCE(MAX(CAST(SUBSTRING(registration_number FROM '-([0-9]+)$') AS BIGINT)), 0) + 1 AS "nextNumber"
      FROM registrations
      WHERE registration_number ~ ${`^${prefix}-[0-9]+$`}
    `;
    const nextNumber = BigInt(rows[0]?.nextNumber ?? 1);
    return `${prefix}-${nextNumber.toString().padStart(6, '0')}`;
  }

  private validateRegistrationOpen(event: {
    status: string;
    registrationOpenAt: Date | null;
    registrationCloseAt: Date | null;
  }): void {
    const now = new Date();
    if (event.status !== EventStatus.REGISTRATION_OPEN && event.status !== EventStatus.PUBLISHED) {
      throw new BadRequestException('Registration is not open for this event');
    }
    if (event.registrationOpenAt && new Date(event.registrationOpenAt) > now) {
      throw new BadRequestException('Registration has not opened yet');
    }
    if (event.registrationCloseAt && new Date(event.registrationCloseAt) < now) {
      throw new BadRequestException('Registration has closed');
    }
  }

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
      if (isBlank) continue;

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
          const ok =
            field.fieldType === 'NUMBER' ? Number(value) >= rules.min : value.length >= rules.min;
          if (!ok) throw new BadRequestException(`Field "${field.label}" is below the minimum`);
        }
        if (rules.max !== undefined) {
          const ok =
            field.fieldType === 'NUMBER' ? Number(value) <= rules.max : value.length <= rules.max;
          if (!ok) throw new BadRequestException(`Field "${field.label}" exceeds the maximum`);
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
            matches = new RegExp(rules.pattern).test(value.slice(0, 2000));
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
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    const rules = value as { min?: unknown; max?: unknown; pattern?: unknown };
    return {
      ...(typeof rules.min === 'number' && Number.isFinite(rules.min) ? { min: rules.min } : {}),
      ...(typeof rules.max === 'number' && Number.isFinite(rules.max) ? { max: rules.max } : {}),
      ...(typeof rules.pattern === 'string' ? { pattern: rules.pattern } : {})
    };
  }

  private isSafePattern(pattern: string): boolean {
    if (typeof pattern !== 'string' || pattern.length === 0 || pattern.length > 200) return false;
    if (/(\([^)]*[+*][^)]*\))[+*]/.test(pattern)) return false;
    if ((pattern.match(/[+*{]/g) || []).length > 10) return false;
    try {
      void new RegExp(pattern);
    } catch {
      return false;
    }
    return true;
  }

  private isRetryableTransactionError(error: unknown): boolean {
    return isPostgresError(error) && ['23505', '40001', '40P01'].includes(error.code ?? '');
  }

  async create(dto: CreateRegistrationDto, userId: string): Promise<any> {
    let registration: { event: { title: string }; registrationNumber: string | null } | null = null;
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        registration = await this.db.withTransaction(async (tx) => {
          const eventRows = await tx<
            Array<{
              id: string;
              title: string;
              slug: string;
              eventType: string;
              mode: string;
              status: string;
              capacity: number | null;
              capacityType: string;
              maxTeamSize: number | null;
              registrationOpenAt: Date | null;
              registrationCloseAt: Date | null;
            }>
          >`
            SELECT
              id, title, slug, event_type AS "eventType", mode, status,
              start_date AS "startDate", venue_text AS "venueText",
              capacity, capacity_type AS "capacityType", max_team_size AS "maxTeamSize",
              registration_open_at AS "registrationOpenAt", registration_close_at AS "registrationCloseAt"
            FROM events
            WHERE id = ${dto.eventId}
            LIMIT 1
          `;
          const event = eventRows[0] as
            | {
                id: string;
                title: string;
                slug: string;
                eventType: string;
                mode: string;
                status: string;
                startDate?: Date | null;
                venueText?: string | null;
                capacity: number | null;
                capacityType: string;
                maxTeamSize: number | null;
                registrationOpenAt: Date | null;
                registrationCloseAt: Date | null;
              }
            | undefined;
          if (!event) throw new NotFoundException('Event not found');

          this.validateRegistrationOpen(event);
          await tx`SELECT pg_advisory_xact_lock(hashtext(${`registration-capacity:${dto.eventId}`}))`;

          const existingReg = await tx`
            SELECT id FROM registrations WHERE event_id = ${dto.eventId} AND user_id = ${userId} LIMIT 1
          `;
          if (existingReg.length > 0) {
            throw new ConflictException('You are already registered for this event');
          }

          if (event.capacity) {
            if (event.capacityType === 'PARTICIPANTS') {
              const countRows = await tx<Array<{ count: number }>>`
                SELECT COUNT(*)::int AS count FROM registrations
                WHERE event_id = ${dto.eventId}
                  AND status::text = ANY(${[RegistrationStatus.CONFIRMED, RegistrationStatus.PENDING]})
              `;
              if ((countRows[0]?.count ?? 0) >= event.capacity) {
                throw new BadRequestException('Event has reached maximum capacity');
              }
            } else if (event.capacityType === 'TEAMS' && dto.teamId) {
              const countRows = await tx<Array<{ count: number }>>`
                SELECT COUNT(*)::int AS count FROM teams WHERE event_id = ${dto.eventId}
              `;
              if ((countRows[0]?.count ?? 0) >= event.capacity) {
                throw new BadRequestException('Event has reached maximum team capacity');
              }
            }
          }

          let teamObj: Record<string, unknown> | null = null;
          if (dto.teamId) {
            const teamRows = await tx<Array<{ id: string; eventId: string; name: string }>>`
              SELECT id, event_id AS "eventId", name FROM teams WHERE id = ${dto.teamId} LIMIT 1
            `;
            const team = teamRows[0];
            if (!team || team.eventId !== dto.eventId) {
              throw new BadRequestException('Invalid team for this event');
            }
            const memberRows = await tx`
              SELECT id FROM team_members WHERE team_id = ${dto.teamId} AND user_id = ${userId} LIMIT 1
            `;
            if (memberRows.length === 0) {
              throw new BadRequestException('You are not a member of this team');
            }
            if (event.maxTeamSize) {
              const countRows = await tx<Array<{ count: number }>>`
                SELECT COUNT(*)::int AS count FROM registrations
                WHERE team_id = ${dto.teamId}
                  AND status::text = ANY(${[RegistrationStatus.CONFIRMED, RegistrationStatus.PENDING]})
              `;
              if ((countRows[0]?.count ?? 0) >= event.maxTeamSize) {
                throw new BadRequestException('Team has reached maximum size');
              }
            }
            teamObj = team;
          }

          const fields = await tx<RegistrationFieldForValidation[]>`
            SELECT rf.id, rf.label, rf.field_type AS "fieldType", rf.is_required AS "isRequired",
                   rf.options, rf.validation_rules AS "validationRules"
            FROM registration_fields rf
            JOIN registration_forms form ON form.id = rf.form_id
            WHERE form.event_id = ${dto.eventId}
            ORDER BY rf.sort_order ASC
          `;

          this.validateAnswers(fields, dto.answers);
          const registrationNumber = await this.generateRegistrationNumber(dto.eventId, tx);

          const [created] = await tx<Record<string, unknown>[]>`
            INSERT INTO registrations (
              id, event_id, user_id, team_id, status, registration_number, confirmed_at, created_at, updated_at
            )
            VALUES (
              gen_random_uuid(),
              ${dto.eventId},
              ${userId},
              ${dto.teamId ?? null},
              ${RegistrationStatus.CONFIRMED},
              ${registrationNumber},
              NOW(),
              NOW(),
              NOW()
            )
            RETURNING
              id, event_id AS "eventId", user_id AS "userId", team_id AS "teamId",
              status, registration_number AS "registrationNumber",
              confirmed_at AS "confirmedAt", created_at AS "createdAt", updated_at AS "updatedAt"
          `;

          const savedAnswers = [];
          for (const answer of dto.answers) {
            const [ans] = await tx<Record<string, unknown>[]>`
              INSERT INTO registration_answers (
                id, registration_id, field_id, value, created_at, updated_at
              )
              VALUES (
                gen_random_uuid(),
                ${String(created.id)},
                ${answer.fieldId},
                ${answer.value ?? null},
                NOW(),
                NOW()
              )
              RETURNING id, registration_id AS "registrationId", field_id AS "fieldId", value
            `;
            savedAnswers.push({
              ...ans,
              field: fields.find((f) => f.id === answer.fieldId) ?? null
            });
          }

          if (typeof this.emailService.enqueue === 'function') {
            const userRows = await tx<Array<{ email: string; name: string }>>`
              SELECT email, name FROM users WHERE id = ${userId} LIMIT 1
            `;
            const user = userRows[0];
            if (user?.email) {
              await this.emailService.enqueue(
                this.emailService.buildRegistrationEmailOptions({
                  to: user.email,
                  name: user.name || 'Attendee',
                  eventTitle: event.title,
                  registrationNumber,
                  status: RegistrationStatus.CONFIRMED,
                  eventDate: event.startDate,
                  venue: event.venueText,
                  eventMode: event.mode,
                  eventSlug: event.slug,
                  registrationId: String(created.id)
                }),
                tx
              );
              await this.emailService.enqueue(
                this.emailService.buildAdminRegistrationOptions({
                  eventTitle: event.title,
                  attendeeName: user.name || 'Attendee',
                  attendeeEmail: user.email,
                  registrationNumber,
                  status: RegistrationStatus.CONFIRMED,
                  registrationId: String(created.id)
                }),
                tx
              );
            }
          }

          return {
            ...created,
            event: {
              id: event.id,
              title: event.title,
              slug: event.slug,
              eventType: event.eventType,
              mode: event.mode
            },
            team: teamObj,
            answers: savedAnswers
          } as unknown as {
            id?: string;
            event: { title: string };
            registrationNumber: string | null;
          };
        });
        break;
      } catch (error) {
        if (!this.isRetryableTransactionError(error) || attempt === 3) {
          throw error;
        }
        await new Promise((resolve) => setTimeout(resolve, attempt * 25));
      }
    }

    if (registration) {
      if (typeof this.emailService.triggerOutboxFlush === 'function') {
        this.emailService.triggerOutboxFlush();
      } else {
        const userRows = await this.db.sql<Array<{ email: string; name: string }>>`
          SELECT email, name FROM users WHERE id = ${userId} LIMIT 1
        `;
        if (userRows[0]) {
          await this.emailService.sendRegistrationConfirmation(
            userRows[0].email,
            userRows[0].name,
            registration.event.title,
            registration.registrationNumber || ''
          );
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
    const rows = await this.db.sql<Array<{ userId: string | null; eventId: string }>>`
      SELECT user_id AS "userId", event_id AS "eventId"
      FROM registrations WHERE id = ${registrationId} LIMIT 1
    `;
    const reg = rows[0];
    if (!reg || reg.userId !== userId) {
      throw new ForbiddenException('You do not have permission to upload this file');
    }
    const fieldRows = await this.db.sql<Array<{ fieldType: string }>>`
      SELECT rf.field_type AS "fieldType"
      FROM registration_fields rf
      JOIN registration_forms form ON form.id = rf.form_id
      WHERE form.event_id = ${reg.eventId} AND rf.id = ${fieldId}
      LIMIT 1
    `;
    if (!fieldRows[0] || fieldRows[0].fieldType !== 'FILE_UPLOAD') {
      throw new BadRequestException('This is not a file upload field');
    }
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

    const existing = await this.db.sql<Array<{ id: string }>>`
      SELECT id FROM registration_files
      WHERE registration_id = ${registrationId} AND field_id = ${dto.fieldId}
      LIMIT 1
    `;
    if (existing[0]) {
      const [updated] = await this.db.sql`
        UPDATE registration_files
        SET storage_path = ${dto.storagePath}, original_filename = ${dto.originalFilename},
            mime_type = ${dto.mimeType}, file_size = ${dto.fileSize}
        WHERE id = ${existing[0].id}
        RETURNING id, registration_id AS "registrationId", field_id AS "fieldId",
                  storage_path AS "storagePath", original_filename AS "originalFilename",
                  mime_type AS "mimeType", file_size AS "fileSize", created_at AS "createdAt"
      `;
      return updated;
    }

    const [created] = await this.db.sql`
      INSERT INTO registration_files (
        id, registration_id, field_id, storage_path, original_filename, mime_type, file_size, created_at
      )
      VALUES (
        gen_random_uuid(), ${registrationId}, ${dto.fieldId}, ${dto.storagePath},
        ${dto.originalFilename}, ${dto.mimeType}, ${dto.fileSize}, NOW()
      )
      RETURNING id, registration_id AS "registrationId", field_id AS "fieldId",
                storage_path AS "storagePath", original_filename AS "originalFilename",
                mime_type AS "mimeType", file_size AS "fileSize", created_at AS "createdAt"
    `;
    return created;
  }

  async findByUser(userId: string): Promise<any[]> {
    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        r.id, r.status, r.registration_number AS "registrationNumber", r.notes,
        r.confirmed_at AS "confirmedAt", r.cancelled_at AS "cancelledAt",
        r.created_at AS "createdAt", r.updated_at AS "updatedAt",
        r.event_id AS "eventId", r.user_id AS "userId", r.team_id AS "teamId",
        e.title AS "event__title", e.slug AS "event__slug", e.event_type AS "event__eventType",
        e.status AS "event__status", e.mode AS "event__mode", e.cover_image AS "event__coverImage",
        e.registration_open_at AS "event__registrationOpenAt",
        e.registration_close_at AS "event__registrationCloseAt",
        t.name AS "team__name"
      FROM registrations r
      JOIN events e ON e.id = r.event_id
      LEFT JOIN teams t ON t.id = r.team_id
      WHERE r.user_id = ${userId}
      ORDER BY r.created_at DESC
    `;

    const regIds = rows.map((r) => String(r.id));
    const tickets =
      regIds.length > 0
        ? await this.db.sql<Array<{ registrationId: string; [key: string]: unknown }>>`
            SELECT id, ticket_number AS "ticketNumber", status, issued_at AS "issuedAt",
                   registration_id AS "registrationId"
            FROM tickets WHERE registration_id = ANY(${regIds})
          `
        : [];
    const ticketsByReg = new Map<string, unknown[]>();
    for (const tk of tickets) {
      const list = ticketsByReg.get(tk.registrationId) ?? [];
      list.push(tk);
      ticketsByReg.set(tk.registrationId, list);
    }

    return rows.map((r) => ({
      id: r.id,
      status: r.status,
      registrationNumber: r.registrationNumber,
      notes: r.notes,
      confirmedAt: r.confirmedAt,
      cancelledAt: r.cancelledAt,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      eventId: r.eventId,
      userId: r.userId,
      teamId: r.teamId,
      event: {
        id: r.eventId,
        title: r.event__title,
        slug: r.event__slug,
        eventType: r.event__eventType,
        status: r.event__status,
        mode: r.event__mode,
        coverImage: r.event__coverImage,
        registrationOpenAt: r.event__registrationOpenAt,
        registrationCloseAt: r.event__registrationCloseAt
      },
      tickets: ticketsByReg.get(String(r.id)) ?? [],
      team: r.teamId ? { id: r.teamId, name: r.team__name, members: [] } : null
    }));
  }

  async findByEvent(eventId: string, userId: string, userRole: UserRole): Promise<any[]> {
    const eventRows = await this.db.sql<Array<{ id: string; organizerId: string }>>`
      SELECT id, organizer_id AS "organizerId" FROM events WHERE id = ${eventId} LIMIT 1
    `;
    if (!eventRows[0]) throw new NotFoundException('Event not found');
    if (userRole !== UserRole.SUPER_ADMIN && eventRows[0].organizerId !== userId) {
      throw new ForbiddenException(
        'You do not have permission to view registrations for this event'
      );
    }

    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        r.id, r.status, r.registration_number AS "registrationNumber", r.notes,
        r.confirmed_at AS "confirmedAt", r.cancelled_at AS "cancelledAt",
        r.created_at AS "createdAt", r.updated_at AS "updatedAt",
        r.event_id AS "eventId", r.user_id AS "userId", r.team_id AS "teamId",
        u.name AS "user__name", u.email AS "user__email",
        u.phone AS "user__phone", u.college AS "user__college",
        t.name AS "team__name"
      FROM registrations r
      LEFT JOIN users u ON u.id = r.user_id
      LEFT JOIN teams t ON t.id = r.team_id
      WHERE r.event_id = ${eventId}
      ORDER BY r.created_at DESC
    `;

    const regIds = rows.map((r) => String(r.id));
    const [tickets, answers] =
      regIds.length > 0
        ? await Promise.all([
            this.db.sql<Array<{ registrationId: string; [key: string]: unknown }>>`
              SELECT id, ticket_number AS "ticketNumber", status, issued_at AS "issuedAt",
                     registration_id AS "registrationId"
              FROM tickets WHERE registration_id = ANY(${regIds})
            `,
            this.db.sql<Array<{ registrationId: string; [key: string]: unknown }>>`
              SELECT ra.id, ra.value, ra.registration_id AS "registrationId", ra.field_id AS "fieldId",
                     rf.label AS "field__label", rf.field_type AS "field__fieldType"
              FROM registration_answers ra
              JOIN registration_fields rf ON rf.id = ra.field_id
              WHERE ra.registration_id = ANY(${regIds})
            `
          ])
        : [[], []];

    const ticketsByReg = new Map<string, unknown[]>();
    for (const tk of tickets) {
      const list = ticketsByReg.get(tk.registrationId) ?? [];
      list.push(tk);
      ticketsByReg.set(tk.registrationId, list);
    }

    const answersByReg = new Map<string, unknown[]>();
    for (const ans of answers) {
      const list = answersByReg.get(ans.registrationId) ?? [];
      list.push({
        id: ans.id,
        value: ans.value,
        fieldId: ans.fieldId,
        field: { id: ans.fieldId, label: ans.field__label, fieldType: ans.field__fieldType }
      });
      answersByReg.set(ans.registrationId, list);
    }

    return rows.map((r) => ({
      id: r.id,
      status: r.status,
      registrationNumber: r.registrationNumber,
      notes: r.notes,
      confirmedAt: r.confirmedAt,
      cancelledAt: r.cancelledAt,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      eventId: r.eventId,
      userId: r.userId,
      teamId: r.teamId,
      user: r.userId
        ? {
            id: r.userId,
            name: r.user__name,
            email: r.user__email,
            phone: r.user__phone,
            college: r.user__college
          }
        : { id: null, name: '', email: '', phone: '', college: '' },
      team: r.teamId ? { id: r.teamId, name: r.team__name } : null,
      tickets: ticketsByReg.get(String(r.id)) ?? [],
      answers: answersByReg.get(String(r.id)) ?? []
    }));
  }

  async findOne(id: string, userId: string, userRole: UserRole): Promise<any> {
    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        r.id, r.status, r.registration_number AS "registrationNumber", r.notes,
        r.confirmed_at AS "confirmedAt", r.cancelled_at AS "cancelledAt",
        r.created_at AS "createdAt", r.updated_at AS "updatedAt",
        r.event_id AS "eventId", r.user_id AS "userId", r.team_id AS "teamId",
        e.title AS "event__title", e.slug AS "event__slug", e.organizer_id AS "event__organizerId",
        e.status AS "event__status",
        u.name AS "user__name", u.email AS "user__email",
        u.phone AS "user__phone", u.college AS "user__college"
      FROM registrations r
      JOIN events e ON e.id = r.event_id
      LEFT JOIN users u ON u.id = r.user_id
      WHERE r.id = ${id}
      LIMIT 1
    `;
    const r = rows[0];
    if (!r) throw new NotFoundException('Registration not found');
    if (
      r.userId !== userId &&
      userRole !== UserRole.SUPER_ADMIN &&
      r.event__organizerId !== userId
    ) {
      throw new ForbiddenException('You do not have permission to view this registration');
    }

    const answers = await this.db.sql`
      SELECT ra.id, ra.value, ra.field_id AS "fieldId",
             rf.label AS "field__label", rf.field_type AS "field__fieldType"
      FROM registration_answers ra
      JOIN registration_fields rf ON rf.id = ra.field_id
      WHERE ra.registration_id = ${id}
    `;

    return {
      id: r.id,
      status: r.status,
      registrationNumber: r.registrationNumber,
      notes: r.notes,
      confirmedAt: r.confirmedAt,
      cancelledAt: r.cancelledAt,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      eventId: r.eventId,
      userId: r.userId,
      teamId: r.teamId,
      event: {
        id: r.eventId,
        title: r.event__title,
        slug: r.event__slug,
        organizerId: r.event__organizerId,
        status: r.event__status
      },
      user: r.userId
        ? {
            id: r.userId,
            name: r.user__name,
            email: r.user__email,
            phone: r.user__phone,
            college: r.user__college
          }
        : null,
      answers: answers.map((a) => ({
        id: a.id,
        value: a.value,
        fieldId: a.fieldId,
        field: { id: a.fieldId, label: a.field__label, fieldType: a.field__fieldType }
      }))
    };
  }

  async cancel(id: string, userId: string, userRole: UserRole): Promise<any> {
    const rows = await this.db.sql<
      Array<{
        id: string;
        userId: string | null;
        status: string;
        registrationNumber?: string | null;
        attendeeName?: string | null;
        attendeeEmail?: string | null;
        eventId: string;
        eventTitle?: string | null;
        eventSlug?: string | null;
        eventMode?: string | null;
        eventStartDate?: Date | null;
        eventVenueText?: string | null;
        organizerId: string;
        eventStatus: string;
      }>
    >`
      SELECT
        r.id,
        r.user_id AS "userId",
        r.status,
        r.registration_number AS "registrationNumber",
        COALESCE(r.full_name, u.name, 'Attendee') AS "attendeeName",
        COALESCE(r.email, u.email) AS "attendeeEmail",
        r.event_id AS "eventId",
        e.title AS "eventTitle",
        e.slug AS "eventSlug",
        e.mode AS "eventMode",
        e.start_date AS "eventStartDate",
        e.venue_text AS "eventVenueText",
        e.organizer_id AS "organizerId",
        e.status AS "eventStatus"
      FROM registrations r
      JOIN events e ON e.id = r.event_id
      LEFT JOIN users u ON u.id = r.user_id
      WHERE r.id = ${id}
      LIMIT 1
    `;
    const registration = rows[0];
    if (!registration) throw new NotFoundException('Registration not found');

    if (
      registration.userId !== userId &&
      userRole !== UserRole.SUPER_ADMIN &&
      registration.organizerId !== userId
    ) {
      throw new ForbiddenException('You do not have permission to cancel this registration');
    }
    if (registration.status === RegistrationStatus.CANCELLED) {
      throw new BadRequestException('Registration is already cancelled');
    }
    if (
      registration.eventStatus === EventStatus.ONGOING ||
      registration.eventStatus === EventStatus.COMPLETED
    ) {
      throw new BadRequestException(
        'Cannot cancel registration for an event that has started or completed'
      );
    }

    const wasConfirmed = registration.status === RegistrationStatus.CONFIRMED;
    const result = await this.db.withTransaction(async (tx) => {
      const [updated] = await tx`
        UPDATE registrations
        SET status = ${RegistrationStatus.CANCELLED}, cancelled_at = NOW(), updated_at = NOW()
        WHERE id = ${id}
        RETURNING id, event_id AS "eventId", user_id AS "userId", status, cancelled_at AS "cancelledAt", updated_at AS "updatedAt"
      `;
      await tx`
        UPDATE tickets
        SET status = ${TicketStatus.CANCELLED}, updated_at = NOW()
        WHERE registration_id = ${id}
          AND status::text = ANY(${[TicketStatus.ACTIVE, TicketStatus.EXPIRED]})
      `;

      let promoted: {
        id: string;
        registrationNumber: string | null;
        name: string;
        email: string | null;
      } | null = null;
      if (wasConfirmed && typeof this.emailService.enqueue === 'function') {
        const nextWaitlisted = await tx<
          Array<{
            id: string;
            registrationNumber: string | null;
            name: string | null;
            email: string | null;
          }>
        >`
          SELECT
            r.id,
            r.registration_number AS "registrationNumber",
            COALESCE(r.full_name, u.name, 'Attendee') AS name,
            COALESCE(r.email, u.email) AS email
          FROM registrations r
          LEFT JOIN users u ON u.id = r.user_id
          WHERE r.event_id = ${registration.eventId}
            AND r.status::text = ${RegistrationStatus.WAITLISTED}
          ORDER BY r.created_at ASC
          LIMIT 1
          FOR UPDATE OF r
        `;
        if (nextWaitlisted[0]) {
          await tx`
            UPDATE registrations
            SET status = ${RegistrationStatus.CONFIRMED}, confirmed_at = NOW(), updated_at = NOW()
            WHERE id = ${nextWaitlisted[0].id}
          `;
          promoted = {
            id: nextWaitlisted[0].id,
            registrationNumber: nextWaitlisted[0].registrationNumber,
            name: nextWaitlisted[0].name || 'Attendee',
            email: nextWaitlisted[0].email
          };
        }
      }

      if (typeof this.emailService.enqueue === 'function') {
        const cancelledBy =
          registration.userId === userId ? 'Attendee' : `Organizer/Admin (${userRole})`;
        if (registration.attendeeEmail && registration.eventTitle) {
          await this.emailService.enqueue(
            this.emailService.buildCancellationConfirmationOptions({
              to: registration.attendeeEmail,
              name: registration.attendeeName || 'Attendee',
              eventTitle: registration.eventTitle,
              registrationNumber: registration.registrationNumber || id,
              eventSlug: registration.eventSlug,
              registrationId: id
            }),
            tx
          );
          await this.emailService.enqueue(
            this.emailService.buildAdminCancellationOptions({
              eventTitle: registration.eventTitle,
              attendeeName: registration.attendeeName || 'Attendee',
              attendeeEmail: registration.attendeeEmail,
              registrationNumber: registration.registrationNumber || id,
              promotedWaitlisted: Boolean(promoted),
              cancelledBy,
              registrationId: id
            }),
            tx
          );
        }

        if (promoted?.email && registration.eventTitle) {
          await this.emailService.enqueue(
            this.emailService.buildWaitlistPromotionOptions({
              to: promoted.email,
              name: promoted.name,
              eventTitle: registration.eventTitle,
              registrationNumber: promoted.registrationNumber || '',
              eventDate: registration.eventStartDate,
              venue: registration.eventVenueText,
              eventMode: registration.eventMode,
              eventSlug: registration.eventSlug,
              registrationId: promoted.id
            }),
            tx
          );
        }
      }

      return updated;
    });

    if (typeof this.emailService.triggerOutboxFlush === 'function') {
      this.emailService.triggerOutboxFlush();
    }
    return result;
  }

  async exportRegistrations(eventId: string, userId: string, userRole: UserRole): Promise<string> {
    const registrations = await this.findByEvent(eventId, userId, userRole);
    if (registrations.length === 0) return 'No registrations found';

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
    const customFields = new Set<string>();
    registrations.forEach((reg) => {
      reg.answers.forEach((answer: any) => customFields.add(answer.field.label));
    });
    headers.push(...Array.from(customFields));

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
        new Date(reg.createdAt).toISOString()
      ];
      customFields.forEach((field) => row.push(answerMap.get(field) || ''));
      return row;
    });

    return [headers, ...rows].map((row) => row.map((cell) => `"${cell}"`).join(',')).join('\n');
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
        new Date(registration.createdAt).toISOString(),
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
