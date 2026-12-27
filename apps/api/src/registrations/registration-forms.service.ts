import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException
} from '@nestjs/common';
import { PostgresService, PostgresTransaction } from '../database/postgres.service';
import { CreateRegistrationFormDto, UpdateRegistrationFormDto } from './dto/registration-form.dto';
import { UserRole } from '@gdg/types';

@Injectable()
export class RegistrationFormsService {
  constructor(private readonly db: PostgresService) {}

  private isSafePattern(pattern: string): boolean {
    if (typeof pattern !== 'string' || pattern.length === 0 || pattern.length > 200) return false;
    if (/(\([^)]*[+*][^)]*\))[+*]/.test(pattern)) return false;
    const quantifierCount = (pattern.match(/[+*{]/g) || []).length;
    if (quantifierCount > 10) return false;
    try {
      void new RegExp(pattern);
    } catch {
      return false;
    }
    return true;
  }

  private validateFields(fields?: CreateRegistrationFormDto['fields']): void {
    if (!fields) return;
    const orders = new Set<number>();
    for (const field of fields) {
      if (!field.label.trim()) {
        throw new BadRequestException('Registration field labels are required');
      }
      if (orders.has(field.sortOrder)) {
        throw new BadRequestException('Registration field order must be unique');
      }
      orders.add(field.sortOrder);
      if (
        (field.fieldType === 'DROPDOWN' || field.fieldType === 'RADIO') &&
        (!field.options?.length || new Set(field.options).size !== field.options.length)
      ) {
        throw new BadRequestException(`${field.fieldType} fields require unique options`);
      }
      if (field.fieldType !== 'DROPDOWN' && field.fieldType !== 'RADIO' && field.options?.length) {
        throw new BadRequestException('Options are only supported for dropdown and radio fields');
      }
      if (
        field.validationRules?.min !== undefined &&
        field.validationRules?.max !== undefined &&
        field.validationRules.min > field.validationRules.max
      ) {
        throw new BadRequestException('Validation minimum cannot exceed maximum');
      }
      if (field.validationRules?.pattern !== undefined) {
        const pattern = field.validationRules.pattern as unknown as string;
        if (typeof pattern === 'string' && !this.isSafePattern(pattern)) {
          throw new BadRequestException(`Invalid validation pattern for field "${field.label}"`);
        }
      }
    }
  }

  private async fetchFormWithFields(formId: string, q: PostgresTransaction | typeof this.db.sql) {
    const formRows = await q<Record<string, unknown>[]>`
      SELECT id, event_id AS "eventId", title, description, created_at AS "createdAt", updated_at AS "updatedAt"
      FROM registration_forms
      WHERE id = ${formId}
      LIMIT 1
    `;
    if (!formRows[0]) return null;
    const fields = await q`
      SELECT id, form_id AS "formId", label, field_type AS "fieldType", placeholder,
             help_text AS "helpText", is_required AS "isRequired", options,
             validation_rules AS "validationRules", sort_order AS "sortOrder",
             created_at AS "createdAt", updated_at AS "updatedAt"
      FROM registration_fields
      WHERE form_id = ${formId}
      ORDER BY sort_order ASC
    `;
    return { ...formRows[0], fields };
  }

  async create(dto: CreateRegistrationFormDto, userId: string, userRole: UserRole): Promise<any> {
    this.validateFields(dto.fields);
    const eventRows = await this.db.sql<Array<{ id: string; organizerId: string }>>`
      SELECT id, organizer_id AS "organizerId" FROM events WHERE id = ${dto.eventId} LIMIT 1
    `;
    const event = eventRows[0];
    if (!event) throw new NotFoundException('Event not found');
    if (userRole !== UserRole.SUPER_ADMIN && event.organizerId !== userId) {
      throw new ForbiddenException('You do not have permission to create a form for this event');
    }

    const existing = await this.db.sql`
      SELECT id FROM registration_forms WHERE event_id = ${dto.eventId} LIMIT 1
    `;
    if (existing.length > 0) {
      throw new BadRequestException('Registration form already exists for this event');
    }

    return this.db.withTransaction(async (tx) => {
      const [form] = await tx<Array<{ id: string }>>`
        INSERT INTO registration_forms (id, event_id, title, description, created_at, updated_at)
        VALUES (gen_random_uuid(), ${dto.eventId}, ${dto.title ?? null}, ${dto.description ?? null}, NOW(), NOW())
        RETURNING id
      `;

      if (dto.fields && dto.fields.length > 0) {
        for (const field of dto.fields) {
          await tx`
            INSERT INTO registration_fields (
              id, form_id, label, field_type, placeholder, help_text,
              is_required, options, validation_rules, sort_order, created_at, updated_at
            )
            VALUES (
              gen_random_uuid(),
              ${form.id},
              ${field.label},
              ${field.fieldType},
              ${field.placeholder || null},
              ${field.helpText || null},
              ${field.isRequired},
              ${field.options ? tx.json(JSON.parse(JSON.stringify(field.options))) : null},
              ${field.validationRules ? tx.json(JSON.parse(JSON.stringify(field.validationRules))) : null},
              ${field.sortOrder},
              NOW(),
              NOW()
            )
          `;
        }
      }

      return this.fetchFormWithFields(form.id, tx);
    });
  }

  async update(
    eventId: string,
    dto: UpdateRegistrationFormDto,
    userId: string,
    userRole: UserRole
  ): Promise<any> {
    if (dto.fields) {
      this.validateFields(dto.fields as CreateRegistrationFormDto['fields']);
    }
    const eventRows = await this.db.sql<Array<{ id: string; organizerId: string }>>`
      SELECT id, organizer_id AS "organizerId" FROM events WHERE id = ${eventId} LIMIT 1
    `;
    const event = eventRows[0];
    if (!event) throw new NotFoundException('Event not found');
    if (userRole !== UserRole.SUPER_ADMIN && event.organizerId !== userId) {
      throw new ForbiddenException('You do not have permission to update this form');
    }

    const formRows = await this.db.sql<Array<{ id: string }>>`
      SELECT id FROM registration_forms WHERE event_id = ${eventId} LIMIT 1
    `;
    const form = formRows[0];
    if (!form) throw new NotFoundException('Registration form not found');

    return this.db.withTransaction(async (tx) => {
      await tx`
        UPDATE registration_forms
        SET
          title = ${dto.title !== undefined ? dto.title : tx`title`},
          description = ${dto.description !== undefined ? dto.description : tx`description`},
          updated_at = NOW()
        WHERE id = ${form.id}
      `;

      if (dto.fields) {
        await tx`DELETE FROM registration_fields WHERE form_id = ${form.id}`;
        for (const field of dto.fields) {
          await tx`
            INSERT INTO registration_fields (
              id, form_id, label, field_type, placeholder, help_text,
              is_required, options, validation_rules, sort_order, created_at, updated_at
            )
            VALUES (
              gen_random_uuid(),
              ${form.id},
              ${field.label},
              ${field.fieldType},
              ${field.placeholder || null},
              ${field.helpText || null},
              ${field.isRequired},
              ${field.options ? tx.json(JSON.parse(JSON.stringify(field.options))) : null},
              ${field.validationRules ? tx.json(JSON.parse(JSON.stringify(field.validationRules))) : null},
              ${field.sortOrder},
              NOW(),
              NOW()
            )
          `;
        }
      }

      return this.fetchFormWithFields(form.id, tx);
    });
  }

  async findByEventId(eventId: string): Promise<any> {
    const formRows = await this.db.sql<Array<{ id: string }>>`
      SELECT id FROM registration_forms WHERE event_id = ${eventId} LIMIT 1
    `;
    if (!formRows[0]) throw new NotFoundException('Registration form not found');
    return this.fetchFormWithFields(formRows[0].id, this.db.sql);
  }

  async remove(eventId: string, userId: string, userRole: UserRole): Promise<void> {
    const eventRows = await this.db.sql<Array<{ id: string; organizerId: string }>>`
      SELECT id, organizer_id AS "organizerId" FROM events WHERE id = ${eventId} LIMIT 1
    `;
    const event = eventRows[0];
    if (!event) throw new NotFoundException('Event not found');
    if (userRole !== UserRole.SUPER_ADMIN && event.organizerId !== userId) {
      throw new ForbiddenException('You do not have permission to delete this form');
    }

    const formRows = await this.db.sql<Array<{ id: string }>>`
      SELECT id FROM registration_forms WHERE event_id = ${eventId} LIMIT 1
    `;
    if (!formRows[0]) throw new NotFoundException('Registration form not found');
    await this.db.sql`DELETE FROM registration_forms WHERE id = ${formRows[0].id}`;
  }
}
