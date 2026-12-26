import { Controller, Get, Post, Body, Param, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { UserRole } from '@gdg/types';
import { CheckinService } from './checkin.service';
import {
  ValidateTicketDto,
  ScanTicketDto,
  ManualCheckinDto,
  AttendeeQueryDto
} from './dto/checkin.dto';

@Controller('events/:eventId/checkin')
@UseGuards(AuthGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
export class CheckinController {
  constructor(private readonly checkinService: CheckinService) {}

  /**
   * Validate ticket before scanning (optional preview/status check)
   */
  @Post('validate')
  async validateTicket(
    @Param('eventId') eventId: string,
    @Body() dto: ValidateTicketDto,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.checkinService.validateTicket(eventId, dto, userId, userRole);
  }

  /**
   * Process QR scan check-in
   */
  @Post('scan')
  async scanTicket(
    @Param('eventId') eventId: string,
    @Body() dto: ScanTicketDto,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.checkinService.scanCheckIn(eventId, userId, userRole, dto);
  }

  /**
   * Process manual check-in with reason & audit trail
   */
  @Post('manual')
  async manualCheckIn(
    @Param('eventId') eventId: string,
    @Body() dto: ManualCheckinDto,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.checkinService.manualCheckIn(eventId, userId, userRole, dto);
  }

  /**
   * Get check-in statistics & metrics
   */
  @Get('stats')
  async getStats(
    @Param('eventId') eventId: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.checkinService.getEventStats(eventId, userId, userRole);
  }

  /**
   * Get attendee check-in directory with search & status filters
   */
  @Get('attendees')
  async getAttendees(
    @Param('eventId') eventId: string,
    @Query() query: AttendeeQueryDto,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.checkinService.getAttendees(eventId, query, userId, userRole);
  }

  /**
   * Get live feed of recent check-ins
   */
  @Get('recent')
  async getRecentScans(
    @Param('eventId') eventId: string,
    @Query('limit') limit: number,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.checkinService.getRecentScans(
      eventId,
      limit ? Number(limit) : 20,
      userId,
      userRole
    );
  }
}
