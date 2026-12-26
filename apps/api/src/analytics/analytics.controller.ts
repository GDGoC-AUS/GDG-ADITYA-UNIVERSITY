import { Controller, Get, Param, Query, UseGuards, Res, BadRequestException } from '@nestjs/common';
import { Response } from 'express';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { UserRole } from '@gdg/types';
import { AnalyticsService } from './analytics.service';
import { AnalyticsQueryDto, AnalyticsExportDto } from './dto/analytics.dto';

@UseGuards(AuthGuard)
@Controller()
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('analytics/admin/overview')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async getAdminOverview(@Query() query: AnalyticsQueryDto) {
    return this.analyticsService.getAdminOverview(query);
  }

  @Get('analytics/admin/revenue')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async getAdminRevenue(@Query() query: AnalyticsQueryDto) {
    return this.analyticsService.getAdminRevenue(query);
  }

  @Get('analytics/admin/events')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async getAdminEvents(@Query() query: AnalyticsQueryDto) {
    return this.analyticsService.getAdminEvents(query);
  }

  @Get('analytics/admin/export')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async exportAdminAnalytics(@Query() query: AnalyticsExportDto, @Res() res: Response) {
    const format = (query.format || '').toLowerCase();
    if (!['json', 'csv', 'pdf'].includes(format)) {
      throw new BadRequestException('Unsupported export format. Supported formats: json, csv, pdf');
    }

    const result = await this.analyticsService.exportAdminAnalytics(query);

    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json');
      return res.send(result);
    } else if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="analytics-report.csv"');
      return res.send(result);
    } else if (format === 'pdf') {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="analytics-report.pdf"');
      return res.send(result);
    }
  }

  @Get('events/:eventId/analytics')
  async getEventAnalytics(
    @Param('eventId') eventId: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Query() query: AnalyticsQueryDto
  ) {
    return this.analyticsService.getEventAnalytics(eventId, userId, role, query);
  }

  @Get('events/:eventId/analytics/export')
  async exportEventAnalytics(
    @Param('eventId') eventId: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Query() query: AnalyticsExportDto,
    @Res() res: Response
  ) {
    const format = (query.format || '').toLowerCase();
    if (!['json', 'csv', 'pdf'].includes(format)) {
      throw new BadRequestException('Unsupported export format. Supported formats: json, csv, pdf');
    }

    const result = await this.analyticsService.exportEventAnalytics(eventId, userId, role, query);

    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json');
      return res.send(result);
    } else if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="event-${eventId}-analytics.csv"`);
      return res.send(result);
    } else if (format === 'pdf') {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="event-${eventId}-analytics.pdf"`);
      return res.send(result);
    }
  }
}
