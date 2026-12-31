import { Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { UserRole } from '@gdg/types';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { DashboardService } from './dashboard.service';

@ApiTags('Dashboard')
@Controller('dashboard')
@UseGuards(AuthGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.EDITOR)
export class DashboardController {
  constructor(private readonly service: DashboardService) {}

  @Get('overview')
  getOverview() {
    return this.service.getOverview();
  }

  @Get('operations')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  getOperations() {
    return this.service.getOperations();
  }

  @Get('email-logs')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  getEmailLogs(
    @Query('status') status?: string,
    @Query('template') template?: string,
    @Query('limit') limit?: string
  ) {
    const parsedLimit = limit ? parseInt(limit, 10) : undefined;
    return this.service.getEmailLogs({
      status: status?.trim() || undefined,
      template: template?.trim() || undefined,
      limit: Number.isFinite(parsedLimit) ? parsedLimit : undefined
    });
  }

  @Post('email-logs/retry')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  retryFailedEmails() {
    return this.service.retryFailedEmails();
  }
}
