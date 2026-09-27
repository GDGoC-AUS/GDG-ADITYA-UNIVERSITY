import { Controller, Get, Post, Patch, Delete, Param, Body, UseGuards, Req } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { AnnouncementsService } from './announcements.service';
import {
  CreateAnnouncementDto,
  UpdateAnnouncementDto
} from '../notifications/dto/notifications.dto';
import { UserRole } from '@prisma/client';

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
    return this.announcementsService.createAnnouncement(eventId, userId, role, dto, {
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
    return this.announcementsService.getEventAnnouncements(eventId, userId, role);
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
    return this.announcementsService.updateAnnouncement(eventId, id, userId, role, dto, {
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
    return this.announcementsService.deleteAnnouncement(eventId, id, userId, role, {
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
    return this.announcementsService.publishAnnouncement(eventId, id, userId, role, {
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });
  }

  @Get('public')
  async public() {
    return this.announcementsService.getPublicAnnouncements();
  }
}
