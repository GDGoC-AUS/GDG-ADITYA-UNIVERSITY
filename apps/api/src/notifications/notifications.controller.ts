import { Controller, Get, Patch, Put, Param, Query, Body, UseGuards, Req } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { NotificationsService } from './notifications.service';
import { NotificationQueryDto, UpdateNotificationPreferenceDto } from './dto/notifications.dto';

@Controller('notifications')
@UseGuards(AuthGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  async getUserNotifications(
    @CurrentUser('id') userId: string,
    @Query() query: NotificationQueryDto
  ) {
    return this.notificationsService.getUserNotifications(userId, query);
  }

  @Get('unread-count')
  async getUnreadCount(@CurrentUser('id') userId: string) {
    return this.notificationsService.getUnreadCount(userId);
  }

  @Patch('read-all')
  async markAllAsRead(@CurrentUser('id') userId: string) {
    return this.notificationsService.markAllAsRead(userId);
  }

  @Patch(':id/read')
  async markAsRead(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.notificationsService.markAsRead(userId, id);
  }

  @Get('preferences')
  async getUserPreferences(@CurrentUser('id') userId: string) {
    return this.notificationsService.getUserPreferences(userId);
  }

  @Put('preferences')
  async updatePreference(
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateNotificationPreferenceDto,
    @Req() req: any
  ) {
    return this.notificationsService.updatePreference(userId, dto, {
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });
  }
}
