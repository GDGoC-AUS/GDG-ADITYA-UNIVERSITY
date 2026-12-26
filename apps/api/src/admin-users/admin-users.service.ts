import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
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
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService
  ) {}

  async findAll() {
    return this.prisma.user.findMany({
      where: {
        archivedAt: null,
        role: { in: [UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.EDITOR] }
      },
      orderBy: [{ role: 'asc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        emailVerified: true,
        lastLoginAt: true,
        createdAt: true
      }
    });
  }

  async create(dto: CreateAdminUserDto, actorId: string) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('A user with this email already exists');
    }

    const user = await this.prisma.user.create({
      data: {
        email,
        name: dto.name.trim(),
        passwordHash: hashPassword(dto.password),
        role: dto.role,
        emailVerified: true,
        college: 'Aditya University'
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        createdAt: true
      }
    });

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
    const target = await this.prisma.user.findUnique({ where: { id } });
    if (!target || target.archivedAt) {
      throw new NotFoundException('User not found');
    }

    if (id === actorId && dto.role && dto.role !== UserRole.SUPER_ADMIN) {
      throw new BadRequestException('You cannot demote your own SUPER_ADMIN account');
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        ...(dto.name ? { name: dto.name.trim() } : {}),
        ...(dto.role ? { role: dto.role } : {}),
        ...(dto.password ? { passwordHash: hashPassword(dto.password) } : {})
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        lastLoginAt: true,
        updatedAt: true
      }
    });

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
    const target = await this.prisma.user.findUnique({ where: { id } });
    if (!target) {
      throw new NotFoundException('User not found');
    }

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id },
        data: { archivedAt: new Date() }
      }),
      this.prisma.session.deleteMany({ where: { userId: id } })
    ]);

    await this.auditService.log({
      userId: actorId,
      action: 'ADMIN_USER_DEACTIVATED',
      entityType: 'User',
      entityId: id
    });

    return { success: true };
  }
}
