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
import { AnnouncementStatus, UserRole } from '@gdg/types';
import { IsBoolean, IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { PostgresService } from '../database/postgres.service';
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
    private readonly db: PostgresService,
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
  async getAdmin() {
    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        a.id, a.title, a.content, a.status, a.is_pinned AS "isPinned",
        a.published_at AS "publishedAt", a.created_at AS "createdAt", a.updated_at AS "updatedAt",
        a.author_id AS "authorId", a.event_id AS "eventId",
        u.id AS "author__id", u.name AS "author__name",
        e.id AS "event__id", e.title AS "event__title", e.slug AS "event__slug"
      FROM announcements a
      LEFT JOIN users u ON u.id = a.author_id
      LEFT JOIN events e ON e.id = a.event_id
      ORDER BY a.is_pinned DESC, a.created_at DESC
    `;
    return rows.map(
      ({ author__id, author__name, event__id, event__title, event__slug, ...rest }) => ({
        ...rest,
        author: author__id ? { id: author__id, name: author__name } : null,
        event: event__id ? { id: event__id, title: event__title, slug: event__slug } : null
      })
    );
  }

  @Post()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.EDITOR, UserRole.ORGANIZER)
  async create(@Body() dto: GlobalAnnouncementDto, @CurrentUser('id') authorId: string) {
    const status = dto.status ?? AnnouncementStatus.PUBLISHED;
    const [item] = await this.db.sql<Array<{ id: string; [k: string]: unknown }>>`
      INSERT INTO announcements (
        id, title, content, is_pinned, status, author_id, event_id, published_at, created_at, updated_at
      )
      VALUES (
        gen_random_uuid(),
        ${dto.title.trim()},
        ${dto.content.trim()},
        ${dto.isPinned ?? false},
        ${status},
        ${authorId},
        ${dto.eventId || null},
        ${status === AnnouncementStatus.PUBLISHED ? new Date() : null},
        NOW(),
        NOW()
      )
      RETURNING
        id, title, content, is_pinned AS "isPinned", status,
        author_id AS "authorId", event_id AS "eventId",
        published_at AS "publishedAt", created_at AS "createdAt", updated_at AS "updatedAt"
    `;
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
    @CurrentUser('id') _actorId: string
  ) {
    const rows = await this.db.sql<Array<{ id: string; status: string; publishedAt: Date | null }>>`
      SELECT id, status, published_at AS "publishedAt" FROM announcements WHERE id = ${id} LIMIT 1
    `;
    const existing = rows[0];
    if (!existing) throw new NotFoundException('Announcement not found');
    const publishing =
      dto.status === AnnouncementStatus.PUBLISHED &&
      existing.status !== AnnouncementStatus.PUBLISHED;
    const [updated] = await this.db.sql`
      UPDATE announcements
      SET
        title = ${dto.title !== undefined ? dto.title.trim() : this.db.sql`title`},
        content = ${dto.content !== undefined ? dto.content.trim() : this.db.sql`content`},
        is_pinned = ${dto.isPinned !== undefined ? dto.isPinned : this.db.sql`is_pinned`},
        status = ${dto.status !== undefined ? dto.status : this.db.sql`status`},
        event_id = ${dto.eventId !== undefined ? dto.eventId || null : this.db.sql`event_id`},
        published_at = CASE WHEN ${publishing && !existing.publishedAt} THEN NOW() ELSE published_at END,
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING
        id, title, content, is_pinned AS "isPinned", status,
        author_id AS "authorId", event_id AS "eventId",
        published_at AS "publishedAt", created_at AS "createdAt", updated_at AS "updatedAt"
    `;
    return updated;
  }

  @Delete(':id')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.EDITOR, UserRole.ORGANIZER)
  async remove(@Param('id') id: string, @CurrentUser('id') actorId: string) {
    await this.db.sql`DELETE FROM announcements WHERE id = ${id}`;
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
