import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException
} from '@nestjs/common';
import { CertificateStatus, RegistrationStatus, TicketStatus, UserRole } from '@gdg/types';
import { PostgresService } from '../database/postgres.service';
import { AnalyticsQueryDto, AnalyticsExportDto } from './dto/analytics.dto';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const PDFDocument = require('pdfkit');

@Injectable()
export class AnalyticsService {
  constructor(private readonly db: PostgresService) {}

  private parseDateRange(
    startDate?: string,
    endDate?: string
  ): { start: Date | null; end: Date | null } {
    let start: Date | null = null;
    let end: Date | null = null;
    if (startDate) {
      start = new Date(startDate);
      if (isNaN(start.getTime())) throw new BadRequestException('Invalid startDate format');
    }
    if (endDate) {
      end = new Date(endDate);
      if (isNaN(end.getTime())) throw new BadRequestException('Invalid endDate format');
    }
    if (start && end && start > end) {
      throw new BadRequestException('startDate must be less than or equal to endDate');
    }
    return { start, end };
  }

  private toCountMap(
    rows: Array<{ key: string | null; count: number }>,
    fallbackKey?: string
  ): Record<string, number> {
    const map: Record<string, number> = {};
    for (const r of rows) {
      const k = r.key || fallbackKey || 'UNKNOWN';
      map[k] = Number(r.count);
    }
    return map;
  }

  async getAdminOverview(query: AnalyticsQueryDto): Promise<any> {
    const { start, end } = this.parseDateRange(query.startDate, query.endDate);

    const [
      totalsRows,
      eventsByStatusRows,
      eventsByTypeRows,
      usersByRoleRows,
      regsByStatusRows,
      ticketsByStatusRows,
      certsByTypeRows,
      participantRows,
      trendRows
    ] = await Promise.all([
      this.db.sql<
        Array<{
          totalEvents: number;
          totalUsers: number;
          totalRegistrations: number;
          totalTickets: number;
          totalCheckIns: number;
          totalCertificates: number;
          revokedCertificates: number;
        }>
      >`
        SELECT
          (SELECT COUNT(*)::int FROM events WHERE (${start}::timestamptz IS NULL OR created_at >= ${start}) AND (${end}::timestamptz IS NULL OR created_at <= ${end})) AS "totalEvents",
          (SELECT COUNT(*)::int FROM users WHERE (${start}::timestamptz IS NULL OR created_at >= ${start}) AND (${end}::timestamptz IS NULL OR created_at <= ${end})) AS "totalUsers",
          (SELECT COUNT(*)::int FROM registrations WHERE (${start}::timestamptz IS NULL OR created_at >= ${start}) AND (${end}::timestamptz IS NULL OR created_at <= ${end})) AS "totalRegistrations",
          (SELECT COUNT(*)::int FROM tickets WHERE (${start}::timestamptz IS NULL OR created_at >= ${start}) AND (${end}::timestamptz IS NULL OR created_at <= ${end})) AS "totalTickets",
          (SELECT COUNT(*)::int FROM check_ins WHERE (${start}::timestamptz IS NULL OR scanned_at >= ${start}) AND (${end}::timestamptz IS NULL OR scanned_at <= ${end})) AS "totalCheckIns",
          (SELECT COUNT(*)::int FROM certificates WHERE (${start}::timestamptz IS NULL OR created_at >= ${start}) AND (${end}::timestamptz IS NULL OR created_at <= ${end})) AS "totalCertificates",
          (SELECT COUNT(*)::int FROM certificates WHERE status::text = ${CertificateStatus.REVOKED} AND (${start}::timestamptz IS NULL OR created_at >= ${start}) AND (${end}::timestamptz IS NULL OR created_at <= ${end})) AS "revokedCertificates"
      `,
      this.db.sql<Array<{ key: string; count: number }>>`
        SELECT status::text AS key, COUNT(*)::int AS count FROM events
        WHERE (${start}::timestamptz IS NULL OR created_at >= ${start}) AND (${end}::timestamptz IS NULL OR created_at <= ${end})
        GROUP BY status
      `,
      this.db.sql<Array<{ key: string | null; count: number }>>`
        SELECT event_type AS key, COUNT(*)::int AS count FROM events
        WHERE (${start}::timestamptz IS NULL OR created_at >= ${start}) AND (${end}::timestamptz IS NULL OR created_at <= ${end})
        GROUP BY event_type
      `,
      this.db.sql<Array<{ key: string; count: number }>>`
        SELECT role::text AS key, COUNT(*)::int AS count FROM users
        WHERE (${start}::timestamptz IS NULL OR created_at >= ${start}) AND (${end}::timestamptz IS NULL OR created_at <= ${end})
        GROUP BY role
      `,
      this.db.sql<Array<{ key: string; count: number }>>`
        SELECT status::text AS key, COUNT(*)::int AS count FROM registrations
        WHERE (${start}::timestamptz IS NULL OR created_at >= ${start}) AND (${end}::timestamptz IS NULL OR created_at <= ${end})
        GROUP BY status
      `,
      this.db.sql<Array<{ key: string; count: number }>>`
        SELECT status::text AS key, COUNT(*)::int AS count FROM tickets
        WHERE (${start}::timestamptz IS NULL OR created_at >= ${start}) AND (${end}::timestamptz IS NULL OR created_at <= ${end})
        GROUP BY status
      `,
      this.db.sql<Array<{ key: string; count: number }>>`
        SELECT type::text AS key, COUNT(*)::int AS count FROM certificates
        WHERE (${start}::timestamptz IS NULL OR created_at >= ${start}) AND (${end}::timestamptz IS NULL OR created_at <= ${end})
        GROUP BY type
      `,
      this.db.sql<Array<{ uniqueParticipants: number; repeatParticipants: number }>>`
        SELECT
          COUNT(*)::int AS "uniqueParticipants",
          COUNT(*) FILTER (WHERE cnt > 1)::int AS "repeatParticipants"
        FROM (
          SELECT user_id, COUNT(*)::int AS cnt FROM registrations
          WHERE (${start}::timestamptz IS NULL OR created_at >= ${start}) AND (${end}::timestamptz IS NULL OR created_at <= ${end})
          GROUP BY user_id
        ) sub
      `,
      this.db.sql<Array<{ date: string; count: number }>>`
        SELECT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS date, COUNT(*)::int AS count
        FROM registrations
        WHERE (${start}::timestamptz IS NULL OR created_at >= ${start}) AND (${end}::timestamptz IS NULL OR created_at <= ${end})
        GROUP BY date
        ORDER BY date ASC
      `
    ]);

    const t = totalsRows[0];
    const overallCheckInRate =
      t.totalTickets > 0 ? Math.round((t.totalCheckIns / t.totalTickets) * 1000) / 10 : 0;

    return {
      events: {
        totalEvents: t.totalEvents,
        eventsByStatus: this.toCountMap(eventsByStatusRows),
        eventsByType: this.toCountMap(eventsByTypeRows, 'UNCATEGORIZED')
      },
      users: {
        totalUsers: t.totalUsers,
        usersByRole: this.toCountMap(usersByRoleRows)
      },
      registrations: {
        totalRegistrations: t.totalRegistrations,
        registrationsByStatus: this.toCountMap(regsByStatusRows),
        registrationTrend: trendRows
      },
      tickets: {
        totalTickets: t.totalTickets,
        ticketsByStatus: this.toCountMap(ticketsByStatusRows)
      },
      checkIns: {
        totalCheckIns: t.totalCheckIns,
        overallCheckInRate
      },
      certificates: {
        totalCertificates: t.totalCertificates,
        certificatesByType: this.toCountMap(certsByTypeRows),
        revokedCertificates: t.revokedCertificates
      },
      participants: {
        uniqueParticipants: participantRows[0]?.uniqueParticipants ?? 0,
        repeatParticipants: participantRows[0]?.repeatParticipants ?? 0
      }
    };
  }

  async getAdminEvents(query: AnalyticsQueryDto): Promise<any> {
    const { start, end } = this.parseDateRange(query.startDate, query.endDate);

    const rows = await this.db.sql<
      Array<{
        eventId: string;
        eventName: string;
        status: string;
        capacity: number | null;
        registrations: number;
        confirmedRegistrations: number;
        ticketsIssued: number;
        checkedIn: number;
        teams: number;
        certificatesIssued: number;
      }>
    >`
      SELECT
        e.id AS "eventId",
        e.title AS "eventName",
        e.status,
        e.capacity,
        (SELECT COUNT(*)::int FROM registrations r WHERE r.event_id = e.id) AS registrations,
        (SELECT COUNT(*)::int FROM registrations r WHERE r.event_id = e.id AND r.status::text = ${RegistrationStatus.CONFIRMED}) AS "confirmedRegistrations",
        (SELECT COUNT(*)::int FROM tickets t JOIN registrations r ON r.id = t.registration_id WHERE r.event_id = e.id) AS "ticketsIssued",
        (SELECT COUNT(*)::int FROM check_ins ci JOIN tickets t ON t.id = ci.ticket_id JOIN registrations r ON r.id = t.registration_id WHERE r.event_id = e.id) AS "checkedIn",
        (SELECT COUNT(*)::int FROM teams tm WHERE tm.event_id = e.id) AS teams,
        (SELECT COUNT(*)::int FROM certificates c WHERE c.event_id = e.id) AS "certificatesIssued"
      FROM events e
      WHERE (${start}::timestamptz IS NULL OR e.created_at >= ${start})
        AND (${end}::timestamptz IS NULL OR e.created_at <= ${end})
      ORDER BY e.created_at DESC
      LIMIT 100
    `;

    return {
      events: rows.map((evt) => ({
        ...evt,
        checkInRate:
          evt.ticketsIssued > 0 ? Math.round((evt.checkedIn / evt.ticketsIssued) * 1000) / 10 : 0,
        revenue: 0
      }))
    };
  }

  async getEventAnalytics(
    eventId: string,
    userId: string,
    userRole: UserRole,
    query: AnalyticsQueryDto
  ): Promise<any> {
    const eventRows = await this.db.sql<
      Array<{
        id: string;
        title: string;
        organizerId: string;
        status: string;
        capacity: number | null;
        eventType: string;
      }>
    >`
      SELECT id, title, organizer_id AS "organizerId", status, capacity, event_type AS "eventType"
      FROM events WHERE id = ${eventId} LIMIT 1
    `;
    const event = eventRows[0];
    if (!event) throw new NotFoundException('Event not found');

    if (
      userRole !== UserRole.SUPER_ADMIN &&
      (userRole !== UserRole.ORGANIZER || event.organizerId !== userId)
    ) {
      throw new ForbiddenException('You do not have permission to view analytics for this event');
    }

    const { start, end } = this.parseDateRange(query.startDate, query.endDate);

    const [
      regByStatusRows,
      ticketByStatusRows,
      certsByTypeRows,
      countsRows,
      teamStatsRows,
      trendRows
    ] = await Promise.all([
      this.db.sql<Array<{ key: string; count: number }>>`
        SELECT status::text AS key, COUNT(*)::int AS count FROM registrations
        WHERE event_id = ${eventId}
          AND (${start}::timestamptz IS NULL OR created_at >= ${start})
          AND (${end}::timestamptz IS NULL OR created_at <= ${end})
        GROUP BY status
      `,
      this.db.sql<Array<{ key: string; count: number }>>`
        SELECT t.status::text AS key, COUNT(*)::int AS count
        FROM tickets t JOIN registrations r ON r.id = t.registration_id
        WHERE r.event_id = ${eventId}
          AND (${start}::timestamptz IS NULL OR t.created_at >= ${start})
          AND (${end}::timestamptz IS NULL OR t.created_at <= ${end})
        GROUP BY t.status
      `,
      this.db.sql<Array<{ key: string; count: number }>>`
        SELECT type::text AS key, COUNT(*)::int AS count FROM certificates
        WHERE event_id = ${eventId}
          AND (${start}::timestamptz IS NULL OR created_at >= ${start})
          AND (${end}::timestamptz IS NULL OR created_at <= ${end})
        GROUP BY type
      `,
      this.db.sql<
        Array<{
          totalRegistrations: number;
          checkInCount: number;
          recentScansCount: number;
          judgesAssigned: number;
          scoresSubmitted: number;
          resultsFinalizedCount: number;
          revokedCertificates: number;
        }>
      >`
        SELECT
          (SELECT COUNT(*)::int FROM registrations WHERE event_id = ${eventId} AND (${start}::timestamptz IS NULL OR created_at >= ${start}) AND (${end}::timestamptz IS NULL OR created_at <= ${end})) AS "totalRegistrations",
          (SELECT COUNT(*)::int FROM check_ins ci JOIN tickets t ON t.id = ci.ticket_id JOIN registrations r ON r.id = t.registration_id WHERE r.event_id = ${eventId}) AS "checkInCount",
          (SELECT COUNT(*)::int FROM check_ins ci JOIN tickets t ON t.id = ci.ticket_id JOIN registrations r ON r.id = t.registration_id WHERE r.event_id = ${eventId} AND ci.scanned_at >= NOW() - INTERVAL '1 hour') AS "recentScansCount",
          (SELECT COUNT(*)::int FROM judges WHERE event_id = ${eventId}) AS "judgesAssigned",
          (SELECT COUNT(*)::int FROM judging_scores js JOIN judging_criteria c ON c.id = js.criteria_id WHERE c.event_id = ${eventId}) AS "scoresSubmitted",
          (SELECT COUNT(*)::int FROM event_results WHERE event_id = ${eventId}) AS "resultsFinalizedCount",
          (SELECT COUNT(*)::int FROM certificates WHERE event_id = ${eventId} AND status::text = ${CertificateStatus.REVOKED} AND (${start}::timestamptz IS NULL OR created_at >= ${start}) AND (${end}::timestamptz IS NULL OR created_at <= ${end})) AS "revokedCertificates"
      `,
      this.db.sql<Array<{ memberCount: number }>>`
        SELECT COUNT(tm.id)::int AS "memberCount"
        FROM teams t LEFT JOIN team_members tm ON tm.team_id = t.id
        WHERE t.event_id = ${eventId}
        GROUP BY t.id
      `,
      this.db.sql<Array<{ date: string; count: number }>>`
        SELECT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS date, COUNT(*)::int AS count
        FROM registrations
        WHERE event_id = ${eventId}
          AND (${start}::timestamptz IS NULL OR created_at >= ${start})
          AND (${end}::timestamptz IS NULL OR created_at <= ${end})
        GROUP BY date
        ORDER BY date ASC
      `
    ]);

    const c = countsRows[0];
    const regByStatus = this.toCountMap(regByStatusRows);
    const confirmed = regByStatus[RegistrationStatus.CONFIRMED] || 0;
    const ticketsByStatus = this.toCountMap(ticketByStatusRows);
    const totalTicketsIssued = Object.values(ticketsByStatus).reduce((a, b) => a + b, 0);
    const certificatesByType = this.toCountMap(certsByTypeRows);
    const totalIssuedCertificates = Object.values(certificatesByType).reduce((a, b) => a + b, 0);

    const totalTeams = teamStatsRows.length;
    const totalTeamMembers = teamStatsRows.reduce((acc, row) => acc + Number(row.memberCount), 0);
    const teamSizeDistribution: Record<number, number> = {};
    for (const row of teamStatsRows) {
      const sz = Number(row.memberCount);
      teamSizeDistribution[sz] = (teamSizeDistribution[sz] || 0) + 1;
    }

    return {
      event: {
        eventId: event.id,
        eventName: event.title,
        status: event.status,
        capacity: event.capacity,
        capacityOccupancyRate:
          event.capacity && event.capacity > 0
            ? Math.round((confirmed / event.capacity) * 1000) / 10
            : 0
      },
      registrations: {
        totalRegistrations: c.totalRegistrations,
        confirmed,
        pending: regByStatus[RegistrationStatus.PENDING] || 0,
        waitlisted: regByStatus[RegistrationStatus.WAITLISTED] || 0,
        cancelled: regByStatus[RegistrationStatus.CANCELLED] || 0,
        registrationTrend: trendRows
      },
      tickets: {
        totalTicketsIssued,
        activeTickets: ticketsByStatus[TicketStatus.ACTIVE] || 0,
        usedTickets: ticketsByStatus[TicketStatus.USED] || 0,
        cancelledTickets: ticketsByStatus[TicketStatus.CANCELLED] || 0,
        expiredTickets: ticketsByStatus[TicketStatus.EXPIRED] || 0
      },
      attendance: {
        totalCheckedIn: c.checkInCount,
        checkInRate:
          totalTicketsIssued > 0
            ? Math.round((c.checkInCount / totalTicketsIssued) * 1000) / 10
            : 0,
        pendingCheckIns: Math.max(0, totalTicketsIssued - c.checkInCount),
        scansInLastHour: c.recentScansCount
      },
      payments: {
        successfulRevenue: 0,
        successfulPayments: 0,
        failedPayments: 0,
        refundedPayments: 0,
        refundedAmount: 0
      },
      teams: {
        totalTeams,
        averageTeamSize: totalTeams > 0 ? Math.round((totalTeamMembers / totalTeams) * 10) / 10 : 0,
        teamSizeDistribution
      },
      judging: {
        judgesAssigned: c.judgesAssigned,
        scoresSubmitted: c.scoresSubmitted,
        scoresPending: 0,
        judgingCompletionRate: c.judgesAssigned > 0 && c.scoresSubmitted > 0 ? 100 : 0,
        finalizedResults: c.resultsFinalizedCount > 0
      },
      certificates: {
        totalIssued: totalIssuedCertificates,
        byType: certificatesByType,
        revokedCount: c.revokedCertificates
      }
    };
  }

  async exportAdminAnalytics(query: AnalyticsExportDto): Promise<any> {
    const format = (query.format || '').toLowerCase();
    if (!['json', 'csv', 'pdf'].includes(format)) {
      throw new BadRequestException('Unsupported export format. Supported formats: json, csv, pdf');
    }

    const overview = await this.getAdminOverview(query);
    const revenue = {
      totalGrossRevenue: 0,
      successfulRevenue: 0,
      successfulPaymentCount: 0,
      failedPaymentCount: 0,
      refundedPaymentCount: 0,
      refundedAmount: 0,
      averageSuccessfulPayment: 0,
      revenueByEvent: [],
      revenueTrend: []
    };

    if (format === 'json') return { overview, revenue };
    if (format === 'csv') return this.generateAdminCsv(overview, revenue, query);
    return this.generateAdminPdf(overview, revenue, query);
  }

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
    if (format === 'json') return data;
    if (format === 'csv') return this.generateEventCsv(data, query);
    return this.generateEventPdf(data, query);
  }

  private escapeCsv(val: any): string {
    if (val === null || val === undefined) return '';
    const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
    return str.includes(',') || str.includes('"') || str.includes('\n')
      ? `"${str.replace(/"/g, '""')}"`
      : str;
  }

  private generateAdminCsv(overview: any, revenue: any, query: AnalyticsQueryDto): string {
    const lines: string[] = [
      'GDG ON CAMPUS - PLATFORM ANALYTICS REPORT',
      `Generated At,${this.escapeCsv(new Date().toISOString())}`,
      `Date Range,${this.escapeCsv(query.startDate || 'All Time')} to ${this.escapeCsv(query.endDate || 'All Time')}`,
      '',
      'SECTION,METRIC,VALUE',
      `Events,Total Events,${this.escapeCsv(overview.events?.totalEvents)}`
    ];
    for (const [k, v] of Object.entries(overview.events?.eventsByStatus || {})) {
      lines.push(`Events,Status - ${this.escapeCsv(k)},${this.escapeCsv(v)}`);
    }
    for (const [k, v] of Object.entries(overview.events?.eventsByType || {})) {
      lines.push(`Events,Type - ${this.escapeCsv(k)},${this.escapeCsv(v)}`);
    }
    lines.push(`Users,Total Users,${this.escapeCsv(overview.users?.totalUsers)}`);
    for (const [k, v] of Object.entries(overview.users?.usersByRole || {})) {
      lines.push(`Users,Role - ${this.escapeCsv(k)},${this.escapeCsv(v)}`);
    }
    lines.push(
      `Registrations,Total Registrations,${this.escapeCsv(overview.registrations?.totalRegistrations)}`
    );
    for (const [k, v] of Object.entries(overview.registrations?.registrationsByStatus || {})) {
      lines.push(`Registrations,Status - ${this.escapeCsv(k)},${this.escapeCsv(v)}`);
    }
    lines.push(`Tickets,Total Tickets,${this.escapeCsv(overview.tickets?.totalTickets)}`);
    for (const [k, v] of Object.entries(overview.tickets?.ticketsByStatus || {})) {
      lines.push(`Tickets,Status - ${this.escapeCsv(k)},${this.escapeCsv(v)}`);
    }
    lines.push(`Attendance,Total Check-Ins,${this.escapeCsv(overview.checkIns?.totalCheckIns)}`);
    lines.push(
      `Attendance,Check-In Rate (%),${this.escapeCsv(overview.checkIns?.overallCheckInRate)}`
    );
    lines.push(
      `Participants,Unique Participants,${this.escapeCsv(overview.participants?.uniqueParticipants)}`
    );
    lines.push(
      `Participants,Repeat Participants,${this.escapeCsv(overview.participants?.repeatParticipants)}`
    );
    lines.push(
      `Certificates,Total Certificates,${this.escapeCsv(overview.certificates?.totalCertificates)}`
    );
    lines.push(
      `Certificates,Revoked Certificates,${this.escapeCsv(overview.certificates?.revokedCertificates)}`
    );
    for (const [k, v] of Object.entries(overview.certificates?.certificatesByType || {})) {
      lines.push(`Certificates,Type - ${this.escapeCsv(k)},${this.escapeCsv(v)}`);
    }
    lines.push(`Revenue,Successful Revenue,${this.escapeCsv(revenue.successfulRevenue)}`);
    lines.push(
      `Revenue,Successful Payments Count,${this.escapeCsv(revenue.successfulPaymentCount)}`
    );
    lines.push(`Revenue,Failed Payments Count,${this.escapeCsv(revenue.failedPaymentCount)}`);
    lines.push(`Revenue,Refunded Payments Count,${this.escapeCsv(revenue.refundedPaymentCount)}`);
    lines.push(`Revenue,Refunded Amount,${this.escapeCsv(revenue.refundedAmount)}`);
    lines.push(
      `Revenue,Average Successful Payment,${this.escapeCsv(revenue.averageSuccessfulPayment)}`
    );
    return lines.join('\n');
  }

  private generateEventCsv(data: any, query: AnalyticsQueryDto): string {
    return [
      'GDG ON CAMPUS - EVENT ANALYTICS REPORT',
      `Event ID,${this.escapeCsv(data.event?.eventId)}`,
      `Event Title,${this.escapeCsv(data.event?.eventName)}`,
      `Status,${this.escapeCsv(data.event?.status)}`,
      `Capacity,${this.escapeCsv(data.event?.capacity)}`,
      `Capacity Occupancy Rate (%),${this.escapeCsv(data.event?.capacityOccupancyRate)}`,
      `Generated At,${this.escapeCsv(new Date().toISOString())}`,
      `Date Range,${this.escapeCsv(query.startDate || 'All Time')} to ${this.escapeCsv(query.endDate || 'All Time')}`,
      '',
      'SECTION,METRIC,VALUE',
      `Registrations,Total Registrations,${this.escapeCsv(data.registrations?.totalRegistrations)}`,
      `Registrations,Confirmed,${this.escapeCsv(data.registrations?.confirmed)}`,
      `Registrations,Pending,${this.escapeCsv(data.registrations?.pending)}`,
      `Registrations,Waitlisted,${this.escapeCsv(data.registrations?.waitlisted)}`,
      `Registrations,Cancelled,${this.escapeCsv(data.registrations?.cancelled)}`,
      `Tickets,Total Issued,${this.escapeCsv(data.tickets?.totalTicketsIssued)}`,
      `Tickets,Active,${this.escapeCsv(data.tickets?.activeTickets)}`,
      `Tickets,Used,${this.escapeCsv(data.tickets?.usedTickets)}`,
      `Tickets,Cancelled,${this.escapeCsv(data.tickets?.cancelledTickets)}`,
      `Tickets,Expired,${this.escapeCsv(data.tickets?.expiredTickets)}`,
      `Attendance,Total Checked-In,${this.escapeCsv(data.attendance?.totalCheckedIn)}`,
      `Attendance,Check-In Rate (%),${this.escapeCsv(data.attendance?.checkInRate)}`,
      `Attendance,Pending Check-Ins,${this.escapeCsv(data.attendance?.pendingCheckIns)}`,
      `Attendance,Scans In Last Hour,${this.escapeCsv(data.attendance?.scansInLastHour)}`,
      `Payments,Successful Revenue,${this.escapeCsv(data.payments?.successfulRevenue)}`,
      `Payments,Successful Payments,${this.escapeCsv(data.payments?.successfulPayments)}`,
      `Payments,Failed Payments,${this.escapeCsv(data.payments?.failedPayments)}`,
      `Payments,Refunded Payments,${this.escapeCsv(data.payments?.refundedPayments)}`,
      `Payments,Refunded Amount,${this.escapeCsv(data.payments?.refundedAmount)}`,
      `Teams,Total Teams,${this.escapeCsv(data.teams?.totalTeams)}`,
      `Teams,Average Team Size,${this.escapeCsv(data.teams?.averageTeamSize)}`,
      `Judging,Judges Assigned,${this.escapeCsv(data.judging?.judgesAssigned)}`,
      `Judging,Scores Submitted,${this.escapeCsv(data.judging?.scoresSubmitted)}`,
      `Judging,Judging Completion Rate (%),${this.escapeCsv(data.judging?.judgingCompletionRate)}`,
      `Judging,Finalized Results,${this.escapeCsv(data.judging?.finalizedResults)}`,
      `Certificates,Total Issued,${this.escapeCsv(data.certificates?.totalIssued)}`,
      `Certificates,Revoked Count,${this.escapeCsv(data.certificates?.revokedCount)}`
    ].join('\n');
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
      doc
        .fillColor('#1a73e8')
        .fontSize(20)
        .font('Helvetica-Bold')
        .text('GDG ON CAMPUS - PLATFORM ANALYTICS REPORT');
      doc
        .moveDown(0.2)
        .fillColor('#202124')
        .fontSize(12)
        .font('Helvetica')
        .text('Aditya University Platform Summary');
      const dateRangeStr =
        query.startDate && query.endDate
          ? `Date Range: ${query.startDate} to ${query.endDate}`
          : 'Date Range: All Time';
      doc
        .moveDown(0.2)
        .fillColor('#5f6368')
        .fontSize(10)
        .text(`${dateRangeStr}  |  Generated: ${new Date().toISOString().split('T')[0]}`);
      doc
        .moveDown(0.5)
        .moveTo(40, doc.y)
        .lineTo(555, doc.y)
        .lineWidth(1)
        .stroke('#dadce0')
        .moveDown(0.8);

      const renderSection = (title: string, items: Array<{ label: string; value: any }>) => {
        if (doc.y > 700) doc.addPage();
        doc
          .fillColor('#1a73e8')
          .fontSize(13)
          .font('Helvetica-Bold')
          .text(title)
          .moveDown(0.3)
          .font('Helvetica')
          .fontSize(10);
        for (const item of items) {
          if (doc.y > 740) doc.addPage();
          const valStr =
            typeof item.value === 'object' ? JSON.stringify(item.value) : String(item.value ?? 0);
          doc
            .fillColor('#202124')
            .text(`•  ${item.label}: `, { continued: true })
            .fillColor('#5f6368')
            .text(valStr);
        }
        doc.moveDown(0.5);
      };

      renderSection('Platform Overview', [
        { label: 'Total Events', value: overview.events?.totalEvents },
        { label: 'Total Platform Users', value: overview.users?.totalUsers },
        { label: 'Unique Participants', value: overview.participants?.uniqueParticipants },
        { label: 'Repeat Participants', value: overview.participants?.repeatParticipants }
      ]);
      renderSection('Registrations & Tickets', [
        { label: 'Total Registrations', value: overview.registrations?.totalRegistrations },
        { label: 'Total Tickets Issued', value: overview.tickets?.totalTickets },
        { label: 'Total Check-Ins', value: overview.checkIns?.totalCheckIns },
        { label: 'Overall Check-In Rate', value: `${overview.checkIns?.overallCheckInRate}%` }
      ]);
      renderSection('Revenue & Certificates', [
        { label: 'Successful Revenue (INR)', value: revenue.successfulRevenue },
        { label: 'Total Certificates Issued', value: overview.certificates?.totalCertificates },
        { label: 'Revoked Certificates', value: overview.certificates?.revokedCertificates }
      ]);
    });
  }

  private async generateEventPdf(data: any, query: AnalyticsQueryDto): Promise<Buffer> {
    return this.createPdfBuffer((doc) => {
      doc
        .fillColor('#1a73e8')
        .fontSize(20)
        .font('Helvetica-Bold')
        .text('GDG ON CAMPUS - EVENT ANALYTICS REPORT');
      doc
        .moveDown(0.2)
        .fillColor('#202124')
        .fontSize(14)
        .font('Helvetica-Bold')
        .text(data.event?.eventName || 'Event Analytics');
      const dateRangeStr =
        query.startDate && query.endDate
          ? `Date Range: ${query.startDate} to ${query.endDate}`
          : 'Date Range: All Time';
      doc
        .moveDown(0.2)
        .fillColor('#5f6368')
        .fontSize(10)
        .font('Helvetica')
        .text(`${dateRangeStr}  |  Generated: ${new Date().toISOString().split('T')[0]}`);
      doc
        .moveDown(0.5)
        .moveTo(40, doc.y)
        .lineTo(555, doc.y)
        .lineWidth(1)
        .stroke('#dadce0')
        .moveDown(0.8);

      const renderSection = (title: string, items: Array<{ label: string; value: any }>) => {
        if (doc.y > 700) doc.addPage();
        doc
          .fillColor('#1a73e8')
          .fontSize(13)
          .font('Helvetica-Bold')
          .text(title)
          .moveDown(0.3)
          .font('Helvetica')
          .fontSize(10);
        for (const item of items) {
          if (doc.y > 740) doc.addPage();
          const valStr =
            typeof item.value === 'object' ? JSON.stringify(item.value) : String(item.value ?? 0);
          doc
            .fillColor('#202124')
            .text(`•  ${item.label}: `, { continued: true })
            .fillColor('#5f6368')
            .text(valStr);
        }
        doc.moveDown(0.5);
      };

      renderSection('Registrations & Attendance', [
        { label: 'Total Registrations', value: data.registrations?.totalRegistrations },
        { label: 'Confirmed', value: data.registrations?.confirmed },
        { label: 'Total Tickets Issued', value: data.tickets?.totalTicketsIssued },
        { label: 'Total Checked-In', value: data.attendance?.totalCheckedIn },
        { label: 'Check-In Rate', value: `${data.attendance?.checkInRate}%` }
      ]);
      renderSection('Teams, Judging & Certificates', [
        { label: 'Total Teams', value: data.teams?.totalTeams },
        { label: 'Judges Assigned', value: data.judging?.judgesAssigned },
        { label: 'Scores Submitted', value: data.judging?.scoresSubmitted },
        { label: 'Total Certificates Issued', value: data.certificates?.totalIssued }
      ]);
    });
  }
}
