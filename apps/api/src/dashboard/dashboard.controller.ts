import { Controller, Get, Post, UseGuards } from '@nestjs/common';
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
  getEmailLogs() {
    return this.service.getEmailLogs();
  }

  @Post('email-logs/retry')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER)
  retryFailedEmails() {
    return this.service.retryFailedEmails();
  }
}
