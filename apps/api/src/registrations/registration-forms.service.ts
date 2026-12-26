import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRegistrationFormDto, UpdateRegistrationFormDto } from './dto/registration-form.dto';
import { UserRole } from '@gdg/types';

@Injectable()
export class RegistrationFormsService {
  constructor(private prisma: PrismaService) {}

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
      if (!field.label.trim())
        throw new BadRequestException('Registration field labels are required');
      if (orders.has(field.sortOrder))
        throw new BadRequestException('Registration field order must be unique');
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

  /**
   * Create registration form for an event
   */
  async create(dto: CreateRegistrationFormDto, userId: string, userRole: UserRole): Promise<any> {
    this.validateFields(dto.fields);
    // Check event exists and user has permission
    const event = await this.prisma.event.findUnique({
      where: { id: dto.eventId },
      select: { id: true, organizerId: true }
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    if (userRole !== UserRole.SUPER_ADMIN && event.organizerId !== userId) {
      throw new ForbiddenException('You do not have permission to create a form for this event');
    }

    // Check if form already exists
    const existing = await this.prisma.registrationForm.findUnique({
      where: { eventId: dto.eventId }
    });

    if (existing) {
      throw new BadRequestException('Registration form already exists for this event');
    }

    // Create form and fields in transaction
    return this.prisma.$transaction(async (tx: any) => {
      const form = await tx.registrationForm.create({
        data: {
          eventId: dto.eventId,
          title: dto.title,
          description: dto.description
        }
      });

      if (dto.fields && dto.fields.length > 0) {
        await tx.registrationField.createMany({
          data: dto.fields.map((field) => ({
            formId: form.id,
            label: field.label,
            fieldType: field.fieldType,
            placeholder: field.placeholder || null,
            helpText: field.helpText || null,
            isRequired: field.isRequired,
            options: field.options ? JSON.parse(JSON.stringify(field.options)) : null,
            validationRules: field.validationRules
              ? JSON.parse(JSON.stringify(field.validationRules))
              : null,
            sortOrder: field.sortOrder
          }))
        });
      }

      return tx.registrationForm.findUnique({
        where: { id: form.id },
        include: {
          fields: {
            orderBy: { sortOrder: 'asc' }
          }
        }
      });
    });
  }

  /**
   * Update registration form
   */
  async update(
    eventId: string,
    dto: UpdateRegistrationFormDto,
    userId: string,
    userRole: UserRole
  ): Promise<any> {
    if (dto.fields) {
      this.validateFields(dto.fields as CreateRegistrationFormDto['fields']);
    }
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: { id: true, organizerId: true }
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    if (userRole !== UserRole.SUPER_ADMIN && event.organizerId !== userId) {
      throw new ForbiddenException('You do not have permission to update this form');
    }

    const form = await this.prisma.registrationForm.findUnique({
      where: { eventId }
    });

    if (!form) {
      throw new NotFoundException('Registration form not found');
    }

    return this.prisma.$transaction(async (tx: any) => {
      // Update form metadata
      const updated = await tx.registrationForm.update({
        where: { id: form.id },
        data: {
          ...(dto.title !== undefined && { title: dto.title }),
          ...(dto.description !== undefined && { description: dto.description })
        }
      });

      // If fields provided, replace all fields
      if (dto.fields) {
        // Delete existing fields
        await tx.registrationField.deleteMany({
          where: { formId: form.id }
        });

        // Create new fields
        if (dto.fields.length > 0) {
          await tx.registrationField.createMany({
            data: dto.fields.map((field) => ({
              formId: form.id,
              label: field.label,
              fieldType: field.fieldType,
              placeholder: field.placeholder || null,
              helpText: field.helpText || null,
              isRequired: field.isRequired,
              options: field.options ? JSON.parse(JSON.stringify(field.options)) : null,
              validationRules: field.validationRules
                ? JSON.parse(JSON.stringify(field.validationRules))
                : null,
              sortOrder: field.sortOrder
            }))
          });
        }
      }

      return tx.registrationForm.findUnique({
        where: { id: updated.id },
        include: {
          fields: {
            orderBy: { sortOrder: 'asc' }
          }
        }
      });
    });
  }

  /**
   * Get registration form for an event (public)
   */
  async findByEventId(eventId: string): Promise<any> {
    const form = await this.prisma.registrationForm.findUnique({
      where: { eventId },
      include: {
        fields: {
          orderBy: { sortOrder: 'asc' }
        }
      }
    });

    if (!form) {
      throw new NotFoundException('Registration form not found');
    }

    return form;
  }

  /**
   * Delete registration form
   */
  async remove(eventId: string, userId: string, userRole: UserRole): Promise<void> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: { id: true, organizerId: true }
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    if (userRole !== UserRole.SUPER_ADMIN && event.organizerId !== userId) {
      throw new ForbiddenException('You do not have permission to delete this form');
    }

    const form = await this.prisma.registrationForm.findUnique({
      where: { eventId }
    });

    if (!form) {
      throw new NotFoundException('Registration form not found');
    }

    await this.prisma.registrationForm.delete({
      where: { id: form.id }
    });
  }
}
