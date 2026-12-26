import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  UseGuards
} from '@nestjs/common';
import { AnnouncementStatus } from '@prisma/client';
import { IsBoolean, IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { UserRole } from '@gdg/types';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AnnouncementsService } from './announcements.service';
import {
  CreateAnnouncementDto,
  UpdateAnnouncementDto
} from '../notifications/dto/notifications.dto';

export class GlobalAnnouncementDto {
  @IsString()
  @MaxLength(200)
  title!: string;

  @IsString()
  @MaxLength(4000)
  content!: string;

  @IsOptional()
  @IsBoolean()
  isPinned?: boolean;

  @IsOptional()
  @IsEnum(AnnouncementStatus)
  status?: AnnouncementStatus;

  @IsOptional()
  @IsString()
  eventId?: string;
}

@Controller('announcements')
export class GlobalAnnouncementsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly announcementsService: AnnouncementsService
  ) {}

  @Get()
  getPublic() {
    return this.announcementsService.getPublicAnnouncements();
  }

  @Get('admin')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.EDITOR, UserRole.ORGANIZER)
  getAdmin() {
    return this.prisma.announcement.findMany({
      orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }],
      include: {
        author: { select: { id: true, name: true } },
        event: { select: { id: true, title: true, slug: true } }
      }
    });
  }

  @Post()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.EDITOR, UserRole.ORGANIZER)
  async create(@Body() dto: GlobalAnnouncementDto, @CurrentUser('id') authorId: string) {
    const status = dto.status ?? AnnouncementStatus.PUBLISHED;
    const item = await this.prisma.announcement.create({
      data: {
        title: dto.title.trim(),
        content: dto.content.trim(),
        isPinned: dto.isPinned ?? false,
        status,
        authorId,
        eventId: dto.eventId || null,
        publishedAt: status === AnnouncementStatus.PUBLISHED ? new Date() : null
      }
    });
    await this.auditService.log({
      userId: authorId,
      action: 'ANNOUNCEMENT_CREATED',
      entityType: 'Announcement',
      entityId: item.id
    });
    return item;
  }

  @Patch(':id')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.EDITOR, UserRole.ORGANIZER)
  async update(
    @Param('id') id: string,
    @Body() dto: Partial<GlobalAnnouncementDto>,
    @CurrentUser('id') actorId: string
  ) {
    const existing = await this.prisma.announcement.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Announcement not found');
    const publishing =
      dto.status === AnnouncementStatus.PUBLISHED && existing.status !== AnnouncementStatus.PUBLISHED;
    return this.prisma.announcement.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.content !== undefined ? { content: dto.content.trim() } : {}),
        ...(dto.isPinned !== undefined ? { isPinned: dto.isPinned } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.eventId !== undefined ? { eventId: dto.eventId || null } : {}),
        ...(publishing && !existing.publishedAt ? { publishedAt: new Date() } : {})
      }
    });
  }

  @Delete(':id')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.EDITOR, UserRole.ORGANIZER)
  async remove(@Param('id') id: string, @CurrentUser('id') actorId: string) {
    await this.prisma.announcement.delete({ where: { id } });
    await this.auditService.log({
      userId: actorId,
      action: 'ANNOUNCEMENT_DELETED',
      entityType: 'Announcement',
      entityId: id
    });
    return { success: true };
  }
}

@UseGuards(AuthGuard)
@Controller('events/:eventId/announcements')
export class AnnouncementsController {
  constructor(private readonly announcementsService: AnnouncementsService) {}

  @Post()
  async create(
    @Param('eventId') eventId: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Body() dto: CreateAnnouncementDto,
    @Req() req: any
  ) {
    return this.announcementsService.createAnnouncement(eventId, userId, role as never, dto, {
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });
  }

  @Get()
  async findAll(
    @Param('eventId') eventId: string,
    @CurrentUser('id') userId?: string,
    @CurrentUser('role') role?: UserRole
  ) {
    return this.announcementsService.getEventAnnouncements(eventId, userId, role as never);
  }

  @Patch(':id')
  async update(
    @Param('eventId') eventId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Body() dto: UpdateAnnouncementDto,
    @Req() req: any
  ) {
    return this.announcementsService.updateAnnouncement(eventId, id, userId, role as never, dto, {
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });
  }

  @Delete(':id')
  async remove(
    @Param('eventId') eventId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Req() req: any
  ) {
    return this.announcementsService.deleteAnnouncement(eventId, id, userId, role as never, {
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });
  }

  @Post(':id/publish')
  async publish(
    @Param('eventId') eventId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Req() req: any
  ) {
    return this.announcementsService.publishAnnouncement(eventId, id, userId, role as never, {
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });
  }

  @Get('public')
  async public() {
    return this.announcementsService.getPublicAnnouncements();
  }
}
