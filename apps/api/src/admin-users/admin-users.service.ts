import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException
} from '@nestjs/common';
import { UserRole } from '@gdg/types';
import { PostgresService } from '../database/postgres.service';
import { AuditService } from '../audit/audit.service';
import { hashPassword } from '../auth/password.util';
import { IsEmail, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';

export class CreateAdminUserDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(2)
  name!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsEnum(UserRole)
  role!: UserRole;
}

export class UpdateAdminUserDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @IsOptional()
  @IsString()
  @MinLength(8)
  password?: string;
}

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly db: PostgresService,
    private readonly auditService: AuditService
  ) {}

  async findAll() {
    return this.db.sql`
      SELECT
        id,
        email,
        name,
        role,
        email_verified AS "emailVerified",
        last_login_at AS "lastLoginAt",
        created_at AS "createdAt"
      FROM users
      WHERE archived_at IS NULL
        AND role::text = ANY(${[UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.EDITOR]})
      ORDER BY role ASC, created_at DESC
    `;
  }

  async create(dto: CreateAdminUserDto, actorId: string) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.db.sql`SELECT id FROM users WHERE email = ${email} LIMIT 1`;
    if (existing.length > 0) {
      throw new ConflictException('A user with this email already exists');
    }

    const [user] = await this.db.sql<
      Array<{ id: string; email: string; name: string; role: string; createdAt: Date }>
    >`
      INSERT INTO users (id, email, name, password_hash, role, email_verified, college, created_at, updated_at)
      VALUES (
        gen_random_uuid(),
        ${email},
        ${dto.name.trim()},
        ${hashPassword(dto.password)},
        ${dto.role},
        true,
        'Aditya University',
        NOW(),
        NOW()
      )
      RETURNING id, email, name, role, created_at AS "createdAt"
    `;

    await this.auditService.log({
      userId: actorId,
      action: 'ADMIN_USER_CREATED',
      entityType: 'User',
      entityId: user.id,
      metadata: { email: user.email, role: user.role }
    });

    return user;
  }

  async update(id: string, dto: UpdateAdminUserDto, actorId: string) {
    const existing = await this.db.sql<Array<{ id: string; archivedAt: Date | null }>>`
      SELECT id, archived_at AS "archivedAt" FROM users WHERE id = ${id} LIMIT 1
    `;
    if (!existing[0] || existing[0].archivedAt) {
      throw new NotFoundException('User not found');
    }

    if (id === actorId && dto.role && dto.role !== UserRole.SUPER_ADMIN) {
      throw new BadRequestException('You cannot demote your own SUPER_ADMIN account');
    }

    const [updated] = await this.db.sql`
      UPDATE users
      SET
        name = COALESCE(${dto.name ? dto.name.trim() : null}, name),
        role = COALESCE(${dto.role ?? null}, role),
        password_hash = COALESCE(${dto.password ? hashPassword(dto.password) : null}, password_hash),
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING
        id,
        email,
        name,
        role,
        last_login_at AS "lastLoginAt",
        updated_at AS "updatedAt"
    `;

    await this.auditService.log({
      userId: actorId,
      action: 'ADMIN_USER_UPDATED',
      entityType: 'User',
      entityId: id,
      metadata: { role: dto.role, passwordReset: Boolean(dto.password) }
    });

    return updated;
  }

  async deactivate(id: string, actorId: string) {
    if (id === actorId) {
      throw new BadRequestException('You cannot deactivate your own account');
    }
    const existing = await this.db.sql`SELECT id FROM users WHERE id = ${id} LIMIT 1`;
    if (existing.length === 0) {
      throw new NotFoundException('User not found');
    }

    await this.db.withTransaction(async (tx) => {
      await tx`UPDATE users SET archived_at = NOW(), updated_at = NOW() WHERE id = ${id}`;
      await tx`DELETE FROM sessions WHERE user_id = ${id}`;
    });

    await this.auditService.log({
      userId: actorId,
      action: 'ADMIN_USER_DEACTIVATED',
      entityType: 'User',
      entityId: id
    });

    return { success: true };
  }
}
