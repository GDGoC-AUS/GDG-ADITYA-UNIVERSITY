import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  UserRole,
  PaymentStatus,
  RegistrationStatus,
  TicketStatus,
  CertificateStatus
} from '@prisma/client';
import { AnalyticsQueryDto, AnalyticsExportDto } from './dto/analytics.dto';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const PDFDocument = require('pdfkit');

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Helper to build date range filters and validate startDate <= endDate.
   */
  private buildDateWhere(startDate?: string, endDate?: string, fieldName = 'createdAt'): any {
    const where: any = {};
    if (startDate || endDate) {
      const fieldWhere: any = {};
      if (startDate) {
        const start = new Date(startDate);
        if (isNaN(start.getTime())) {
          throw new BadRequestException('Invalid startDate format');
        }
        fieldWhere.gte = start;
      }
      if (endDate) {
        const end = new Date(endDate);
        if (isNaN(end.getTime())) {
          throw new BadRequestException('Invalid endDate format');
        }
        fieldWhere.lte = end;
      }
      if (startDate && endDate) {
        const start = new Date(startDate);
        const end = new Date(endDate);
        if (start > end) {
          throw new BadRequestException('startDate must be less than or equal to endDate');
        }
      }
      where[fieldName] = fieldWhere;
    }
    return where;
  }

  /**
   * Platform-level Overview Analytics (ADMIN only)
   */
  async getAdminOverview(query: AnalyticsQueryDto): Promise<any> {
    const dateWhere = this.buildDateWhere(query.startDate, query.endDate);

    const [
      totalEvents,
      eventsByStatusRaw,
      eventsByTypeRaw,
      totalUsers,
      usersByRoleRaw,
      totalRegistrations,
      registrationsByStatusRaw,
      totalTickets,
      ticketsByStatusRaw,
      totalCheckIns,
      totalCertificates,
      certificatesByTypeRaw,
      revokedCertificates,
      registrationsForUnique
    ] = await Promise.all([
      this.prisma.event.count({ where: dateWhere }),
      this.prisma.event.groupBy({
        by: ['status'],
        where: dateWhere,
        _count: { _all: true }
      }),
      this.prisma.event.groupBy({
        by: ['eventType'],
        where: dateWhere,
        _count: { _all: true }
      }),
      this.prisma.user.count({ where: dateWhere }),
      this.prisma.user.groupBy({
        by: ['role'],
        where: dateWhere,
        _count: { _all: true }
      }),
      this.prisma.registration.count({ where: dateWhere }),
      this.prisma.registration.groupBy({
        by: ['status'],
        where: dateWhere,
        _count: { _all: true }
      }),
      this.prisma.ticket.count({ where: dateWhere }),
      this.prisma.ticket.groupBy({
        by: ['status'],
        where: dateWhere,
        _count: { _all: true }
      }),
      this.prisma.checkIn.count({
        where:
          query.startDate || query.endDate
            ? {
                scannedAt: this.buildDateWhere(query.startDate, query.endDate, 'scannedAt')
                  .scannedAt
              }
            : {}
      }),
      this.prisma.certificate.count({ where: dateWhere }),
      this.prisma.certificate.groupBy({
        by: ['type'],
        where: dateWhere,
        _count: { _all: true }
      }),
      this.prisma.certificate.count({
        where: { ...dateWhere, status: CertificateStatus.REVOKED }
      }),
      this.prisma.registration.groupBy({
        by: ['userId'],
        where: dateWhere,
        _count: { userId: true }
      })
    ]);

    const eventsByStatus = (eventsByStatusRaw as Array<any>).reduce(
      (acc, curr) => {
        acc[curr.status] = curr._count?._all ?? 0;
        return acc;
      },
      {} as Record<string, number>
    );

    const eventsByType = (eventsByTypeRaw as Array<any>).reduce(
      (acc, curr) => {
        acc[curr.eventType || 'UNCATEGORIZED'] = curr._count?._all ?? 0;
        return acc;
      },
      {} as Record<string, number>
    );

    const usersByRole = (usersByRoleRaw as Array<any>).reduce(
      (acc, curr) => {
        acc[curr.role] = curr._count?._all ?? 0;
        return acc;
      },
      {} as Record<string, number>
    );

    const registrationsByStatus = (registrationsByStatusRaw as Array<any>).reduce(
      (acc, curr) => {
        acc[curr.status] = curr._count?._all ?? 0;
        return acc;
      },
      {} as Record<string, number>
    );

    const ticketsByStatus = (ticketsByStatusRaw as Array<any>).reduce(
      (acc, curr) => {
        acc[curr.status] = curr._count?._all ?? 0;
        return acc;
      },
      {} as Record<string, number>
    );

    const certificatesByType = (certificatesByTypeRaw as Array<any>).reduce(
      (acc, curr) => {
        acc[curr.type] = curr._count?._all ?? 0;
        return acc;
      },
      {} as Record<string, number>
    );

    const uniqueParticipants = registrationsForUnique.length;
    const repeatParticipants = registrationsForUnique.filter((r) => r._count.userId > 1).length;

    const overallCheckInRate =
      totalTickets > 0 ? Math.round((totalCheckIns / totalTickets) * 1000) / 10 : 0;

    // Aggregate registration trends by ISO date string YYYY-MM-DD
    const recentRegistrations = await this.prisma.registration.findMany({
      where: dateWhere,
      select: { createdAt: true },
      orderBy: { createdAt: 'asc' },
      take: 5000
    });

    const registrationTrendMap: Record<string, number> = {};
    for (const r of recentRegistrations) {
      const dateKey = r.createdAt.toISOString().split('T')[0];
      registrationTrendMap[dateKey] = (registrationTrendMap[dateKey] || 0) + 1;
    }
    const registrationTrend = Object.entries(registrationTrendMap).map(([date, count]) => ({
      date,
      count
    }));

    return {
      events: {
        totalEvents,
        eventsByStatus,
        eventsByType
      },
      users: {
        totalUsers,
        usersByRole
      },
      registrations: {
        totalRegistrations,
        registrationsByStatus,
        registrationTrend
      },
      tickets: {
        totalTickets,
        ticketsByStatus
      },
      checkIns: {
        totalCheckIns,
        overallCheckInRate
      },
      certificates: {
        totalCertificates,
        certificatesByType,
        revokedCertificates
      },
      participants: {
        uniqueParticipants,
        repeatParticipants
      }
    };
  }

  /**
   * Platform-level Financial Revenue Analytics (ADMIN only)
   */
  async getAdminRevenue(query: AnalyticsQueryDto): Promise<any> {
    const dateWhere = this.buildDateWhere(query.startDate, query.endDate);

    const [successfulAggregate, failedCount, refundedAggregate, successfulPaymentsWithEvents] =
      await Promise.all([
        this.prisma.payment.aggregate({
          where: { ...dateWhere, status: PaymentStatus.SUCCESS },
          _sum: { amount: true },
          _count: { _all: true }
        }),
        this.prisma.payment.count({
          where: { ...dateWhere, status: PaymentStatus.FAILED }
        }),
        this.prisma.payment.aggregate({
          where: { ...dateWhere, status: PaymentStatus.REFUNDED },
          _sum: { amount: true },
          _count: { _all: true }
        }),
        this.prisma.payment.findMany({
          where: { ...dateWhere, status: PaymentStatus.SUCCESS },
          select: {
            amount: true,
            createdAt: true,
            registration: {
              select: {
                eventId: true,
                event: {
                  select: { title: true }
                }
              }
            }
          },
          take: 10000
        })
      ]);

    const successfulRevenue = Number(successfulAggregate._sum.amount || 0);
    const successfulPaymentCount = successfulAggregate._count._all || 0;
    const failedPaymentCount = failedCount;
    const refundedPaymentCount = refundedAggregate._count._all || 0;
    const refundedAmount = Number(refundedAggregate._sum.amount || 0);

    const averageSuccessfulPayment =
      successfulPaymentCount > 0
        ? Math.round((successfulRevenue / successfulPaymentCount) * 100) / 100
        : 0;

    // Group revenue by event without N+1 queries
    const eventRevenueMap: Record<
      string,
      { eventId: string; eventName: string; revenue: number; count: number }
    > = {};
    const revenueTrendMap: Record<string, number> = {};

    for (const p of successfulPaymentsWithEvents) {
      const amt = Number(p.amount || 0);
      const eventId = p.registration?.eventId || 'UNKNOWN';
      const eventName = p.registration?.event?.title || 'Unknown Event';

      if (!eventRevenueMap[eventId]) {
        eventRevenueMap[eventId] = { eventId, eventName, revenue: 0, count: 0 };
      }
      eventRevenueMap[eventId].revenue += amt;
      eventRevenueMap[eventId].count += 1;

      const dateKey = p.createdAt.toISOString().split('T')[0];
      revenueTrendMap[dateKey] = (revenueTrendMap[dateKey] || 0) + amt;
    }

    const revenueByEvent = Object.values(eventRevenueMap);
    const revenueTrend = Object.entries(revenueTrendMap).map(([date, revenue]) => ({
      date,
      revenue
    }));

    return {
      totalGrossRevenue: successfulRevenue,
      successfulRevenue,
      successfulPaymentCount,
      failedPaymentCount,
      refundedPaymentCount,
      refundedAmount,
      averageSuccessfulPayment,
      revenueByEvent,
      revenueTrend
    };
  }

  /**
   * Event Comparison Analytics across all events (ADMIN only)
   */
  async getAdminEvents(query: AnalyticsQueryDto): Promise<any> {
    const dateWhere = this.buildDateWhere(query.startDate, query.endDate);

    const events = await this.prisma.event.findMany({
      where: dateWhere,
      select: {
        id: true,
        title: true,
        status: true,
        capacity: true
      },
      orderBy: { createdAt: 'desc' },
      take: 100
    });

    if (events.length === 0) {
      return { events: [] };
    }

    const eventIds = events.map((e) => e.id);

    const [regGroup, confRegGroup, ticketGroup, checkInGroup, paymentGroup, teamGroup, certGroup] =
      await Promise.all([
        this.prisma.registration.groupBy({
          by: ['eventId'],
          where: { eventId: { in: eventIds } },
          _count: { _all: true }
        }),
        this.prisma.registration.groupBy({
          by: ['eventId'],
          where: { eventId: { in: eventIds }, status: RegistrationStatus.CONFIRMED },
          _count: { _all: true }
        }),
        this.prisma.ticket.groupBy({
          by: ['registrationId'],
          where: { registration: { eventId: { in: eventIds } } },
          _count: { _all: true }
        }),
        this.prisma.checkIn.groupBy({
          by: ['ticketId'],
          where: { ticket: { registration: { eventId: { in: eventIds } } } },
          _count: { _all: true }
        }),
        this.prisma.payment.findMany({
          where: {
            status: PaymentStatus.SUCCESS,
            registration: { eventId: { in: eventIds } }
          },
          select: {
            amount: true,
            registration: { select: { eventId: true } }
          }
        }),
        this.prisma.team.groupBy({
          by: ['eventId'],
          where: { eventId: { in: eventIds } },
          _count: { _all: true }
        }),
        this.prisma.certificate.groupBy({
          by: ['eventId'],
          where: { eventId: { in: eventIds } },
          _count: { _all: true }
        })
      ]);

    // Map helper structures
    const regMap = new Map(regGroup.map((r) => [r.eventId, r._count._all]));
    const confRegMap = new Map(confRegGroup.map((r) => [r.eventId, r._count._all]));
    const teamMap = new Map(teamGroup.map((t) => [t.eventId, t._count._all]));
    const certMap = new Map(certGroup.map((c) => [c.eventId, c._count._all]));

    const revenueMap: Record<string, number> = {};
    for (const p of paymentGroup) {
      const eId = p.registration?.eventId;
      if (eId) {
        revenueMap[eId] = (revenueMap[eId] || 0) + Number(p.amount || 0);
      }
    }

    // Map tickets & checkins by fetching registration mapping
    const registrationsWithEvent = await this.prisma.registration.findMany({
      where: { eventId: { in: eventIds } },
      select: { id: true, eventId: true }
    });
    const regToEvent = new Map(registrationsWithEvent.map((r) => [r.id, r.eventId]));

    const eventTicketCountMap: Record<string, number> = {};
    for (const t of ticketGroup) {
      const eId = regToEvent.get(t.registrationId);
      if (eId) {
        eventTicketCountMap[eId] = (eventTicketCountMap[eId] || 0) + t._count._all;
      }
    }

    const ticketsWithEvent = await this.prisma.ticket.findMany({
      where: { registration: { eventId: { in: eventIds } } },
      select: { id: true, registration: { select: { eventId: true } } }
    });
    const ticketToEvent = new Map(ticketsWithEvent.map((t) => [t.id, t.registration.eventId]));

    const eventCheckInCountMap: Record<string, number> = {};
    for (const c of checkInGroup) {
      const eId = ticketToEvent.get(c.ticketId);
      if (eId) {
        eventCheckInCountMap[eId] = (eventCheckInCountMap[eId] || 0) + c._count._all;
      }
    }

    const eventAnalyticsList = events.map((evt) => {
      const totalRegs = regMap.get(evt.id) || 0;
      const confRegs = confRegMap.get(evt.id) || 0;
      const ticketsIssued = eventTicketCountMap[evt.id] || 0;
      const checkedIn = eventCheckInCountMap[evt.id] || 0;
      const checkInRate =
        ticketsIssued > 0 ? Math.round((checkedIn / ticketsIssued) * 1000) / 10 : 0;
      const revenue = revenueMap[evt.id] || 0;
      const teams = teamMap.get(evt.id) || 0;
      const certificatesIssued = certMap.get(evt.id) || 0;

      return {
        eventId: evt.id,
        eventName: evt.title,
        status: evt.status,
        capacity: evt.capacity,
        registrations: totalRegs,
        confirmedRegistrations: confRegs,
        ticketsIssued,
        checkedIn,
        checkInRate,
        revenue,
        teams,
        certificatesIssued
      };
    });

    return { events: eventAnalyticsList };
  }

  /**
   * Event-Specific Organizer Analytics (ADMIN or Event ORGANIZER)
   */
  async getEventAnalytics(
    eventId: string,
    userId: string,
    userRole: UserRole,
    query: AnalyticsQueryDto
  ): Promise<any> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: {
        id: true,
        title: true,
        organizerId: true,
        status: true,
        capacity: true,
        eventType: true
      }
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    // Strict Authorization check (IDOR protection)
    if (
      userRole !== UserRole.ADMIN &&
      (userRole !== UserRole.ORGANIZER || event.organizerId !== userId)
    ) {
      throw new ForbiddenException('You do not have permission to view analytics for this event');
    }

    const dateWhere = this.buildDateWhere(query.startDate, query.endDate);

    const [
      registrationsByStatusRaw,
      totalRegistrations,
      ticketsByStatusRaw,
      checkInCount,
      recentScansCount,
      paymentsAggregate,
      failedPaymentsCount,
      refundedPaymentsAggregate,
      teamsRaw,
      judgingJudgesCount,
      scoresRaw,
      resultsFinalizedCount,
      certificatesByTypeRaw,
      revokedCertificatesCount,
      recentRegs
    ] = await Promise.all([
      this.prisma.registration.groupBy({
        by: ['status'],
        where: { eventId, ...dateWhere },
        _count: { _all: true }
      }),
      this.prisma.registration.count({ where: { eventId, ...dateWhere } }),
      this.prisma.ticket.groupBy({
        by: ['status'],
        where: { registration: { eventId }, ...dateWhere },
        _count: { _all: true }
      }),
      this.prisma.checkIn.count({
        where: { ticket: { registration: { eventId } } }
      }),
      this.prisma.checkIn.count({
        where: {
          ticket: { registration: { eventId } },
          scannedAt: { gte: new Date(Date.now() - 60 * 60 * 1000) }
        }
      }),
      this.prisma.payment.aggregate({
        where: { status: PaymentStatus.SUCCESS, registration: { eventId }, ...dateWhere },
        _sum: { amount: true },
        _count: { _all: true }
      }),
      this.prisma.payment.count({
        where: { status: PaymentStatus.FAILED, registration: { eventId }, ...dateWhere }
      }),
      this.prisma.payment.aggregate({
        where: { status: PaymentStatus.REFUNDED, registration: { eventId }, ...dateWhere },
        _sum: { amount: true },
        _count: { _all: true }
      }),
      this.prisma.team.findMany({
        where: { eventId },
        select: { id: true, _count: { select: { members: true } } }
      }),
      this.prisma.judge.count({ where: { eventId } }),
      this.prisma.judgingScore.count({ where: { criteria: { eventId } } }),
      this.prisma.eventResult.count({ where: { eventId } }),
      this.prisma.certificate.groupBy({
        by: ['type'],
        where: { eventId, ...dateWhere },
        _count: { _all: true }
      }),
      this.prisma.certificate.count({
        where: { eventId, status: CertificateStatus.REVOKED, ...dateWhere }
      }),
      this.prisma.registration.findMany({
        where: { eventId, ...dateWhere },
        select: { createdAt: true },
        orderBy: { createdAt: 'asc' },
        take: 2000
      })
    ]);

    const regByStatus = registrationsByStatusRaw.reduce(
      (acc, curr) => {
        acc[curr.status] = curr._count._all;
        return acc;
      },
      {} as Record<string, number>
    );

    const confirmed = regByStatus[RegistrationStatus.CONFIRMED] || 0;
    const pending = regByStatus[RegistrationStatus.PENDING] || 0;
    const waitlisted = regByStatus[RegistrationStatus.WAITLISTED] || 0;
    const cancelled = regByStatus[RegistrationStatus.CANCELLED] || 0;

    const ticketsByStatus = ticketsByStatusRaw.reduce(
      (acc, curr) => {
        acc[curr.status] = curr._count._all;
        return acc;
      },
      {} as Record<string, number>
    );

    const totalTicketsIssued = Object.values(ticketsByStatus).reduce((a, b) => a + b, 0);
    const activeTickets = ticketsByStatus[TicketStatus.ACTIVE] || 0;
    const usedTickets = ticketsByStatus[TicketStatus.USED] || 0;
    const cancelledTickets = ticketsByStatus[TicketStatus.CANCELLED] || 0;
    const expiredTickets = ticketsByStatus[TicketStatus.EXPIRED] || 0;

    const capacityOccupancyRate =
      event.capacity && event.capacity > 0
        ? Math.round((confirmed / event.capacity) * 1000) / 10
        : 0;

    const totalCheckedIn = checkInCount;
    const checkInRate =
      totalTicketsIssued > 0 ? Math.round((totalCheckedIn / totalTicketsIssued) * 1000) / 10 : 0;
    const pendingCheckIns = Math.max(0, totalTicketsIssued - totalCheckedIn);

    const successfulRevenue = Number(paymentsAggregate._sum.amount || 0);
    const successfulPayments = paymentsAggregate._count._all || 0;
    const failedPayments = failedPaymentsCount;
    const refundedPayments = refundedPaymentsAggregate._count._all || 0;
    const refundedAmount = Number(refundedPaymentsAggregate._sum.amount || 0);

    const totalTeams = teamsRaw.length;
    const totalTeamMembers = teamsRaw.reduce((acc, t) => acc + t._count.members, 0);
    const averageTeamSize =
      totalTeams > 0 ? Math.round((totalTeamMembers / totalTeams) * 10) / 10 : 0;

    const teamSizeDistributionMap: Record<number, number> = {};
    for (const t of teamsRaw) {
      const size = t._count.members;
      teamSizeDistributionMap[size] = (teamSizeDistributionMap[size] || 0) + 1;
    }

    const registrationTrendMap: Record<string, number> = {};
    for (const r of recentRegs) {
      const dateKey = r.createdAt.toISOString().split('T')[0];
      registrationTrendMap[dateKey] = (registrationTrendMap[dateKey] || 0) + 1;
    }
    const registrationTrend = Object.entries(registrationTrendMap).map(([date, count]) => ({
      date,
      count
    }));

    const certificatesByType = certificatesByTypeRaw.reduce(
      (acc, curr) => {
        acc[curr.type] = curr._count._all;
        return acc;
      },
      {} as Record<string, number>
    );

    const totalIssuedCertificates = Object.values(certificatesByType).reduce((a, b) => a + b, 0);

    return {
      event: {
        eventId: event.id,
        eventName: event.title,
        status: event.status,
        capacity: event.capacity,
        capacityOccupancyRate
      },
      registrations: {
        totalRegistrations,
        confirmed,
        pending,
        waitlisted,
        cancelled,
        registrationTrend
      },
      tickets: {
        totalTicketsIssued,
        activeTickets,
        usedTickets,
        cancelledTickets,
        expiredTickets
      },
      attendance: {
        totalCheckedIn,
        checkInRate,
        pendingCheckIns,
        scansInLastHour: recentScansCount
      },
      payments: {
        successfulRevenue,
        successfulPayments,
        failedPayments,
        refundedPayments,
        refundedAmount
      },
      teams: {
        totalTeams,
        averageTeamSize,
        teamSizeDistribution: teamSizeDistributionMap
      },
      judging: {
        judgesAssigned: judgingJudgesCount,
        scoresSubmitted: scoresRaw,
        scoresPending: 0,
        judgingCompletionRate: judgingJudgesCount > 0 && scoresRaw > 0 ? 100 : 0,
        finalizedResults: resultsFinalizedCount > 0
      },
      certificates: {
        totalIssued: totalIssuedCertificates,
        byType: certificatesByType,
        revokedCount: revokedCertificatesCount
      }
    };
  }

  /**
   * Export Platform Admin Analytics (JSON, CSV, or PDF Buffer)
   */
  async exportAdminAnalytics(query: AnalyticsExportDto): Promise<any> {
    const format = (query.format || '').toLowerCase();
    if (!['json', 'csv', 'pdf'].includes(format)) {
      throw new BadRequestException('Unsupported export format. Supported formats: json, csv, pdf');
    }

    const [overview, revenue] = await Promise.all([
      this.getAdminOverview(query),
      this.getAdminRevenue(query)
    ]);

    if (format === 'json') {
      return { overview, revenue };
    }

    if (format === 'csv') {
      return this.generateAdminCsv(overview, revenue, query);
    }

    if (format === 'pdf') {
      return this.generateAdminPdf(overview, revenue, query);
    }
  }

  /**
   * Export Single Event Analytics (JSON, CSV, or PDF Buffer)
   */
  async exportEventAnalytics(
    eventId: string,
    userId: string,
    userRole: UserRole,
    query: AnalyticsExportDto
  ): Promise<any> {
    const format = (query.format || '').toLowerCase();
    if (!['json', 'csv', 'pdf'].includes(format)) {
      throw new BadRequestException('Unsupported export format. Supported formats: json, csv, pdf');
    }

    const data = await this.getEventAnalytics(eventId, userId, userRole, query);

    if (format === 'json') {
      return data;
    }

    if (format === 'csv') {
      return this.generateEventCsv(data, query);
    }

    if (format === 'pdf') {
      return this.generateEventPdf(data, query);
    }
  }

  private generateAdminCsv(overview: any, revenue: any, query: AnalyticsQueryDto): string {
    const lines: string[] = [];

    const escapeCsv = (val: any): string => {
      if (val === null || val === undefined) return '';
      const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    lines.push('GDG ON CAMPUS - PLATFORM ANALYTICS REPORT');
    lines.push(`Generated At,${escapeCsv(new Date().toISOString())}`);
    lines.push(
      `Date Range,${escapeCsv(query.startDate || 'All Time')} to ${escapeCsv(query.endDate || 'All Time')}`
    );
    lines.push('');
    lines.push('SECTION,METRIC,VALUE');

    // Events
    lines.push(`Events,Total Events,${escapeCsv(overview.events?.totalEvents)}`);
    for (const [k, v] of Object.entries(overview.events?.eventsByStatus || {})) {
      lines.push(`Events,Status - ${escapeCsv(k)},${escapeCsv(v)}`);
    }
    for (const [k, v] of Object.entries(overview.events?.eventsByType || {})) {
      lines.push(`Events,Type - ${escapeCsv(k)},${escapeCsv(v)}`);
    }

    // Users
    lines.push(`Users,Total Users,${escapeCsv(overview.users?.totalUsers)}`);
    for (const [k, v] of Object.entries(overview.users?.usersByRole || {})) {
      lines.push(`Users,Role - ${escapeCsv(k)},${escapeCsv(v)}`);
    }

    // Registrations
    lines.push(
      `Registrations,Total Registrations,${escapeCsv(overview.registrations?.totalRegistrations)}`
    );
    for (const [k, v] of Object.entries(overview.registrations?.registrationsByStatus || {})) {
      lines.push(`Registrations,Status - ${escapeCsv(k)},${escapeCsv(v)}`);
    }

    // Tickets
    lines.push(`Tickets,Total Tickets,${escapeCsv(overview.tickets?.totalTickets)}`);
    for (const [k, v] of Object.entries(overview.tickets?.ticketsByStatus || {})) {
      lines.push(`Tickets,Status - ${escapeCsv(k)},${escapeCsv(v)}`);
    }

    // Attendance
    lines.push(`Attendance,Total Check-Ins,${escapeCsv(overview.checkIns?.totalCheckIns)}`);
    lines.push(`Attendance,Check-In Rate (%),${escapeCsv(overview.checkIns?.overallCheckInRate)}`);

    // Participants
    lines.push(
      `Participants,Unique Participants,${escapeCsv(overview.participants?.uniqueParticipants)}`
    );
    lines.push(
      `Participants,Repeat Participants,${escapeCsv(overview.participants?.repeatParticipants)}`
    );

    // Certificates
    lines.push(
      `Certificates,Total Certificates,${escapeCsv(overview.certificates?.totalCertificates)}`
    );
    lines.push(
      `Certificates,Revoked Certificates,${escapeCsv(overview.certificates?.revokedCertificates)}`
    );
    for (const [k, v] of Object.entries(overview.certificates?.certificatesByType || {})) {
      lines.push(`Certificates,Type - ${escapeCsv(k)},${escapeCsv(v)}`);
    }

    // Revenue
    lines.push(`Revenue,Successful Revenue,${escapeCsv(revenue.successfulRevenue)}`);
    lines.push(`Revenue,Successful Payments Count,${escapeCsv(revenue.successfulPaymentCount)}`);
    lines.push(`Revenue,Failed Payments Count,${escapeCsv(revenue.failedPaymentCount)}`);
    lines.push(`Revenue,Refunded Payments Count,${escapeCsv(revenue.refundedPaymentCount)}`);
    lines.push(`Revenue,Refunded Amount,${escapeCsv(revenue.refundedAmount)}`);
    lines.push(`Revenue,Average Successful Payment,${escapeCsv(revenue.averageSuccessfulPayment)}`);

    return lines.join('\n');
  }

  private generateEventCsv(data: any, query: AnalyticsQueryDto): string {
    const lines: string[] = [];

    const escapeCsv = (val: any): string => {
      if (val === null || val === undefined) return '';
      const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    lines.push('GDG ON CAMPUS - EVENT ANALYTICS REPORT');
    lines.push(`Event ID,${escapeCsv(data.event?.eventId)}`);
    lines.push(`Event Title,${escapeCsv(data.event?.eventName)}`);
    lines.push(`Status,${escapeCsv(data.event?.status)}`);
    lines.push(`Capacity,${escapeCsv(data.event?.capacity)}`);
    lines.push(`Capacity Occupancy Rate (%),${escapeCsv(data.event?.capacityOccupancyRate)}`);
    lines.push(`Generated At,${escapeCsv(new Date().toISOString())}`);
    lines.push(
      `Date Range,${escapeCsv(query.startDate || 'All Time')} to ${escapeCsv(query.endDate || 'All Time')}`
    );
    lines.push('');
    lines.push('SECTION,METRIC,VALUE');

    // Registrations
    lines.push(
      `Registrations,Total Registrations,${escapeCsv(data.registrations?.totalRegistrations)}`
    );
    lines.push(`Registrations,Confirmed,${escapeCsv(data.registrations?.confirmed)}`);
    lines.push(`Registrations,Pending,${escapeCsv(data.registrations?.pending)}`);
    lines.push(`Registrations,Waitlisted,${escapeCsv(data.registrations?.waitlisted)}`);
    lines.push(`Registrations,Cancelled,${escapeCsv(data.registrations?.cancelled)}`);

    // Tickets
    lines.push(`Tickets,Total Issued,${escapeCsv(data.tickets?.totalTicketsIssued)}`);
    lines.push(`Tickets,Active,${escapeCsv(data.tickets?.activeTickets)}`);
    lines.push(`Tickets,Used,${escapeCsv(data.tickets?.usedTickets)}`);
    lines.push(`Tickets,Cancelled,${escapeCsv(data.tickets?.cancelledTickets)}`);
    lines.push(`Tickets,Expired,${escapeCsv(data.tickets?.expiredTickets)}`);

    // Attendance
    lines.push(`Attendance,Total Checked-In,${escapeCsv(data.attendance?.totalCheckedIn)}`);
    lines.push(`Attendance,Check-In Rate (%),${escapeCsv(data.attendance?.checkInRate)}`);
    lines.push(`Attendance,Pending Check-Ins,${escapeCsv(data.attendance?.pendingCheckIns)}`);
    lines.push(`Attendance,Scans In Last Hour,${escapeCsv(data.attendance?.scansInLastHour)}`);

    // Payments
    lines.push(`Payments,Successful Revenue,${escapeCsv(data.payments?.successfulRevenue)}`);
    lines.push(`Payments,Successful Payments,${escapeCsv(data.payments?.successfulPayments)}`);
    lines.push(`Payments,Failed Payments,${escapeCsv(data.payments?.failedPayments)}`);
    lines.push(`Payments,Refunded Payments,${escapeCsv(data.payments?.refundedPayments)}`);
    lines.push(`Payments,Refunded Amount,${escapeCsv(data.payments?.refundedAmount)}`);

    // Teams
    lines.push(`Teams,Total Teams,${escapeCsv(data.teams?.totalTeams)}`);
    lines.push(`Teams,Average Team Size,${escapeCsv(data.teams?.averageTeamSize)}`);

    // Judging
    lines.push(`Judging,Judges Assigned,${escapeCsv(data.judging?.judgesAssigned)}`);
    lines.push(`Judging,Scores Submitted,${escapeCsv(data.judging?.scoresSubmitted)}`);
    lines.push(
      `Judging,Judging Completion Rate (%),${escapeCsv(data.judging?.judgingCompletionRate)}`
    );
    lines.push(`Judging,Finalized Results,${escapeCsv(data.judging?.finalizedResults)}`);

    // Certificates
    lines.push(`Certificates,Total Issued,${escapeCsv(data.certificates?.totalIssued)}`);
    lines.push(`Certificates,Revoked Count,${escapeCsv(data.certificates?.revokedCount)}`);

    return lines.join('\n');
  }

  private async createPdfBuffer(buildDoc: (doc: any) => void): Promise<Buffer> {
    return new Promise<Buffer>((resolve, reject) => {
      try {
        const doc = new PDFDocument({ size: 'A4', margin: 40 });
        const chunks: Buffer[] = [];
        doc.on('data', (chunk: Buffer) => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', (err: Error) => reject(err));

        buildDoc(doc);

        doc.end();
      } catch (err) {
        reject(err);
      }
    });
  }

  private async generateAdminPdf(
    overview: any,
    revenue: any,
    query: AnalyticsQueryDto
  ): Promise<Buffer> {
    return this.createPdfBuffer((doc) => {
      const primaryColor = '#1a73e8';
      const darkColor = '#202124';
      const mutedColor = '#5f6368';
      const borderColor = '#dadce0';

      doc
        .fillColor(primaryColor)
        .fontSize(20)
        .font('Helvetica-Bold')
        .text('GDG ON CAMPUS - PLATFORM ANALYTICS REPORT');
      doc.moveDown(0.2);
      doc
        .fillColor(darkColor)
        .fontSize(12)
        .font('Helvetica')
        .text('Aditya University Platform Summary');
      doc.moveDown(0.2);

      const dateRangeStr =
        query.startDate && query.endDate
          ? `Date Range: ${query.startDate} to ${query.endDate}`
          : 'Date Range: All Time';
      const genDateStr = `Generated: ${new Date().toISOString().split('T')[0]}`;
      doc.fillColor(mutedColor).fontSize(10).text(`${dateRangeStr}  |  ${genDateStr}`);
      doc.moveDown(0.5);

      doc.moveTo(40, doc.y).lineTo(555, doc.y).lineWidth(1).stroke(borderColor);
      doc.moveDown(0.8);

      const renderSection = (title: string, items: Array<{ label: string; value: any }>) => {
        if (doc.y > 700) {
          doc.addPage();
        }
        doc.fillColor(primaryColor).fontSize(13).font('Helvetica-Bold').text(title);
        doc.moveDown(0.3);

        doc.font('Helvetica').fontSize(10);
        for (const item of items) {
          if (doc.y > 740) {
            doc.addPage();
          }
          const valStr =
            typeof item.value === 'object' ? JSON.stringify(item.value) : String(item.value ?? 0);
          doc
            .fillColor(darkColor)
            .text(`•  ${item.label}: `, { continued: true })
            .fillColor(mutedColor)
            .text(valStr);
        }
        doc.moveDown(0.5);
      };

      renderSection('Platform Overview', [
        { label: 'Total Events', value: overview.events?.totalEvents },
        { label: 'Events by Status', value: overview.events?.eventsByStatus },
        { label: 'Events by Type', value: overview.events?.eventsByType },
        { label: 'Total Platform Users', value: overview.users?.totalUsers },
        { label: 'Users by Role', value: overview.users?.usersByRole },
        { label: 'Unique Participants', value: overview.participants?.uniqueParticipants },
        { label: 'Repeat Participants', value: overview.participants?.repeatParticipants }
      ]);

      renderSection('Registrations & Tickets', [
        { label: 'Total Registrations', value: overview.registrations?.totalRegistrations },
        { label: 'Registrations by Status', value: overview.registrations?.registrationsByStatus },
        { label: 'Total Tickets Issued', value: overview.tickets?.totalTickets },
        { label: 'Tickets by Status', value: overview.tickets?.ticketsByStatus },
        { label: 'Total Check-Ins', value: overview.checkIns?.totalCheckIns },
        { label: 'Overall Check-In Rate', value: `${overview.checkIns?.overallCheckInRate}%` }
      ]);

      renderSection('Revenue & Certificates', [
        { label: 'Successful Revenue (INR)', value: revenue.successfulRevenue },
        { label: 'Successful Payments Count', value: revenue.successfulPaymentCount },
        { label: 'Failed Payments Count', value: revenue.failedPaymentCount },
        { label: 'Refunded Payments Count', value: revenue.refundedPaymentCount },
        { label: 'Refunded Amount (INR)', value: revenue.refundedAmount },
        { label: 'Average Transaction Size', value: revenue.averageSuccessfulPayment },
        { label: 'Total Certificates Issued', value: overview.certificates?.totalCertificates },
        { label: 'Revoked Certificates', value: overview.certificates?.revokedCertificates }
      ]);
    });
  }

  private async generateEventPdf(data: any, query: AnalyticsQueryDto): Promise<Buffer> {
    return this.createPdfBuffer((doc) => {
      const primaryColor = '#1a73e8';
      const darkColor = '#202124';
      const mutedColor = '#5f6368';
      const borderColor = '#dadce0';

      doc
        .fillColor(primaryColor)
        .fontSize(20)
        .font('Helvetica-Bold')
        .text('GDG ON CAMPUS - EVENT ANALYTICS REPORT');
      doc.moveDown(0.2);
      doc
        .fillColor(darkColor)
        .fontSize(14)
        .font('Helvetica-Bold')
        .text(data.event?.eventName || 'Event Analytics');
      doc.moveDown(0.2);

      const metaStr = `Event ID: ${data.event?.eventId}  |  Status: ${data.event?.status}  |  Capacity: ${data.event?.capacity ?? 'N/A'}`;
      doc.fillColor(mutedColor).fontSize(10).font('Helvetica').text(metaStr);
      doc.moveDown(0.2);

      const dateRangeStr =
        query.startDate && query.endDate
          ? `Date Range: ${query.startDate} to ${query.endDate}`
          : 'Date Range: All Time';
      const genDateStr = `Generated: ${new Date().toISOString().split('T')[0]}`;
      doc.fillColor(mutedColor).fontSize(10).text(`${dateRangeStr}  |  ${genDateStr}`);
      doc.moveDown(0.5);

      doc.moveTo(40, doc.y).lineTo(555, doc.y).lineWidth(1).stroke(borderColor);
      doc.moveDown(0.8);

      const renderSection = (title: string, items: Array<{ label: string; value: any }>) => {
        if (doc.y > 700) {
          doc.addPage();
        }
        doc.fillColor(primaryColor).fontSize(13).font('Helvetica-Bold').text(title);
        doc.moveDown(0.3);

        doc.font('Helvetica').fontSize(10);
        for (const item of items) {
          if (doc.y > 740) {
            doc.addPage();
          }
          const valStr =
            typeof item.value === 'object' ? JSON.stringify(item.value) : String(item.value ?? 0);
          doc
            .fillColor(darkColor)
            .text(`•  ${item.label}: `, { continued: true })
            .fillColor(mutedColor)
            .text(valStr);
        }
        doc.moveDown(0.5);
      };

      renderSection('Registrations & Capacity', [
        { label: 'Total Registrations', value: data.registrations?.totalRegistrations },
        { label: 'Confirmed', value: data.registrations?.confirmed },
        { label: 'Pending', value: data.registrations?.pending },
        { label: 'Waitlisted', value: data.registrations?.waitlisted },
        { label: 'Cancelled', value: data.registrations?.cancelled },
        { label: 'Capacity Occupancy Rate', value: `${data.event?.capacityOccupancyRate}%` }
      ]);

      renderSection('Tickets & Attendance', [
        { label: 'Total Tickets Issued', value: data.tickets?.totalTicketsIssued },
        { label: 'Active Tickets', value: data.tickets?.activeTickets },
        { label: 'Used Tickets', value: data.tickets?.usedTickets },
        { label: 'Cancelled Tickets', value: data.tickets?.cancelledTickets },
        { label: 'Expired Tickets', value: data.tickets?.expiredTickets },
        { label: 'Total Checked-In', value: data.attendance?.totalCheckedIn },
        { label: 'Check-In Rate', value: `${data.attendance?.checkInRate}%` },
        { label: 'Scans In Last Hour', value: data.attendance?.scansInLastHour }
      ]);

      renderSection('Payments & Revenue', [
        { label: 'Successful Revenue (INR)', value: data.payments?.successfulRevenue },
        { label: 'Successful Payments', value: data.payments?.successfulPayments },
        { label: 'Failed Payments', value: data.payments?.failedPayments },
        { label: 'Refunded Payments', value: data.payments?.refundedPayments },
        { label: 'Refunded Amount (INR)', value: data.payments?.refundedAmount }
      ]);

      renderSection('Teams & Hackathon', [
        { label: 'Total Teams', value: data.teams?.totalTeams },
        { label: 'Average Team Size', value: data.teams?.averageTeamSize },
        { label: 'Team Size Distribution', value: data.teams?.teamSizeDistribution }
      ]);

      renderSection('Judging & Certificates', [
        { label: 'Judges Assigned', value: data.judging?.judgesAssigned },
        { label: 'Scores Submitted', value: data.judging?.scoresSubmitted },
        { label: 'Judging Completion Rate', value: `${data.judging?.judgingCompletionRate}%` },
        { label: 'Finalized Results', value: data.judging?.finalizedResults ? 'Yes' : 'No' },
        { label: 'Total Certificates Issued', value: data.certificates?.totalIssued },
        { label: 'Certificates by Type', value: data.certificates?.byType },
        { label: 'Revoked Certificates', value: data.certificates?.revokedCount }
      ]);
    });
  }
}
