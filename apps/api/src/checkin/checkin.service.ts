import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  Logger,
  Optional
} from '@nestjs/common';
import { NotificationCategory, RegistrationStatus, TicketStatus, UserRole } from '@gdg/types';
import { PostgresService } from '../database/postgres.service';
import { isUniqueViolation } from '../database/postgres.errors';
import { NotificationsService } from '../notifications/notifications.service';
import {
  ScanTicketDto,
  ManualCheckinDto,
  ValidateTicketDto,
  AttendeeQueryDto,
  AttendeeCheckInFilterStatus
} from './dto/checkin.dto';

@Injectable()
export class CheckinService {
  private readonly logger = new Logger(CheckinService.name);

  constructor(
    private readonly db: PostgresService,
    @Optional() private readonly notificationsService?: NotificationsService
  ) {}

  private safeNote(value?: string): string | null {
    return value ? value.replace(/[a-f0-9]{64}/gi, '[redacted]').slice(0, 500) : null;
  }

  async assertCanManageEvent(eventId: string, userId: string, userRole: UserRole): Promise<any> {
    const rows = await this.db.sql<
      Array<{
        id: string;
        title: string;
        slug: string;
        organizerId: string;
        capacity: number | null;
        status: string;
      }>
    >`
      SELECT id, title, slug, organizer_id AS "organizerId", capacity, status
      FROM events WHERE id = ${eventId} LIMIT 1
    `;
    const event = rows[0];
    if (!event) throw new NotFoundException('Event not found');

    if (
      userRole !== UserRole.SUPER_ADMIN &&
      (userRole !== UserRole.ORGANIZER || event.organizerId !== userId)
    ) {
      throw new ForbiddenException('You do not have permission to manage check-ins for this event');
    }
    return event;
  }

  async validateTicket(
    eventId: string,
    dto: ValidateTicketDto,
    userId: string,
    userRole: UserRole
  ): Promise<any> {
    await this.assertCanManageEvent(eventId, userId, userRole);

    const { qrToken, ticketNumber } = dto;
    if (!qrToken && !ticketNumber) {
      throw new BadRequestException('Either qrToken or ticketNumber must be provided');
    }

    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        t.id, t.ticket_number AS "ticketNumber", t.status, t.issued_at AS "issuedAt",
        t.created_at AS "createdAt", t.registration_id AS "registrationId", t.user_id AS "userId",
        r.status AS "reg__status", r.registration_number AS "reg__number",
        u.id AS "user__id", u.name AS "user__name", u.email AS "user__email", u.profile_photo AS "user__profilePhoto",
        tm.id AS "team__id", tm.name AS "team__name",
        ci.id AS "ci__id", ci.scanned_at AS "ci__scannedAt", ci.device_info AS "ci__deviceInfo",
        sb.id AS "sb__id", sb.name AS "sb__name", sb.email AS "sb__email"
      FROM tickets t
      JOIN registrations r ON r.id = t.registration_id
      LEFT JOIN users u ON u.id = r.user_id
      LEFT JOIN teams tm ON tm.id = r.team_id
      LEFT JOIN check_ins ci ON ci.ticket_id = t.id
      LEFT JOIN users sb ON sb.id = ci.scanned_by_id
      WHERE r.event_id = ${eventId}
        AND (
          (${qrToken ?? null}::text IS NOT NULL AND t.qr_token = ${qrToken ?? null})
          OR (${qrToken ?? null}::text IS NULL AND t.ticket_number = ${ticketNumber ?? null})
        )
      LIMIT 1
    `;
    const r = rows[0];
    if (!r) {
      return {
        isValid: false,
        code: 'TICKET_NOT_FOUND',
        message: 'No matching ticket found for this token or number',
        ticket: null,
        checkIn: null
      };
    }

    const existingCheckIn = r.ci__id
      ? {
          id: r.ci__id,
          scannedAt: r.ci__scannedAt,
          deviceInfo: r.ci__deviceInfo,
          scannedBy: r.sb__id ? { id: r.sb__id, name: r.sb__name, email: r.sb__email } : null
        }
      : null;

    const sanitizedTicket = {
      id: r.id,
      ticketNumber: r.ticketNumber,
      status: r.status,
      issuedAt: r.issuedAt,
      createdAt: r.createdAt,
      registrationId: r.registrationId,
      userId: r.userId,
      registration: {
        id: r.registrationId,
        status: r.reg__status,
        registrationNumber: r.reg__number,
        user: r.user__id
          ? {
              id: r.user__id,
              name: r.user__name,
              email: r.user__email,
              profilePhoto: r.user__profilePhoto
            }
          : null,
        team: r.team__id ? { id: r.team__id, name: r.team__name } : null
      }
    };

    if (r.status === TicketStatus.USED || existingCheckIn) {
      return {
        isValid: false,
        code: 'ALREADY_CHECKED_IN',
        message: `Ticket already checked in at ${existingCheckIn?.scannedAt ? new Date(existingCheckIn.scannedAt as string).toLocaleTimeString() : 'earlier'}`,
        ticket: sanitizedTicket,
        checkIn: existingCheckIn
      };
    }
    if (r.status === TicketStatus.CANCELLED || r.reg__status === RegistrationStatus.CANCELLED) {
      return {
        isValid: false,
        code: 'TICKET_CANCELLED',
        message: 'Ticket has been cancelled and is no longer valid',
        ticket: sanitizedTicket,
        checkIn: null
      };
    }
    if (r.status === TicketStatus.EXPIRED) {
      return {
        isValid: false,
        code: 'TICKET_EXPIRED',
        message: 'Ticket has expired',
        ticket: sanitizedTicket,
        checkIn: null
      };
    }
    if (r.status !== TicketStatus.ACTIVE || r.reg__status !== RegistrationStatus.CONFIRMED) {
      return {
        isValid: false,
        code: 'TICKET_INVALID',
        message: 'Ticket is not eligible for check-in',
        ticket: sanitizedTicket,
        checkIn: null
      };
    }

    return {
      isValid: true,
      code: 'VALID',
      message: 'Ticket is valid for check-in',
      ticket: sanitizedTicket,
      checkIn: null
    };
  }

  private async executeAtomicCheckIn(params: {
    eventId: string;
    ticketId: string;
    scannerUserId: string;
    isManual: boolean;
    reason?: string;
    deviceInfo?: string;
    sessionInfo?: string;
  }): Promise<any> {
    const { eventId, ticketId, scannerUserId, isManual, reason, deviceInfo, sessionInfo } = params;

    try {
      return await this.db.withTransaction(async (tx) => {
        await tx`SELECT pg_advisory_xact_lock(hashtext(${`checkin-ticket:${ticketId}`}))`;

        const rows = await tx<Record<string, unknown>[]>`
          SELECT
            t.id, t.ticket_number AS "ticketNumber", t.status, t.issued_at AS "issuedAt",
            t.created_at AS "createdAt", t.registration_id AS "registrationId", t.user_id AS "userId",
            r.event_id AS "eventId", r.status AS "reg__status",
            u.id AS "user__id", u.name AS "user__name", u.email AS "user__email", u.profile_photo AS "user__profilePhoto",
            tm.id AS "team__id", tm.name AS "team__name",
            ci.id AS "ci__id", ci.scanned_at AS "ci__scannedAt",
            sb.name AS "sb__name"
          FROM tickets t
          JOIN registrations r ON r.id = t.registration_id
          LEFT JOIN users u ON u.id = r.user_id
          LEFT JOIN teams tm ON tm.id = r.team_id
          LEFT JOIN check_ins ci ON ci.ticket_id = t.id
          LEFT JOIN users sb ON sb.id = ci.scanned_by_id
          WHERE t.id = ${ticketId}
          LIMIT 1
        `;
        const ticket = rows[0];
        if (!ticket) throw new NotFoundException('Ticket not found');
        if (ticket.eventId !== eventId) {
          throw new BadRequestException('Ticket does not belong to this event');
        }

        if (ticket.ci__id || ticket.status === TicketStatus.USED) {
          const scannedAtFormatted = ticket.ci__scannedAt
            ? new Date(ticket.ci__scannedAt as string).toLocaleString()
            : 'earlier';
          const scannerName = (ticket.sb__name as string) || 'Organizer';
          throw new ConflictException({
            statusCode: 409,
            code: 'ALREADY_CHECKED_IN',
            message: `Ticket ${ticket.ticketNumber} is already checked in (scanned at ${scannedAtFormatted} by ${scannerName})`,
            ticketNumber: ticket.ticketNumber,
            checkIn: ticket.ci__id ? { id: ticket.ci__id, scannedAt: ticket.ci__scannedAt } : null
          });
        }

        if (
          ticket.status === TicketStatus.CANCELLED ||
          ticket.reg__status === RegistrationStatus.CANCELLED
        ) {
          throw new BadRequestException('Cannot check in a cancelled ticket');
        }
        if (ticket.status === TicketStatus.EXPIRED) {
          throw new BadRequestException('Cannot check in an expired ticket');
        }
        if (
          ticket.status !== TicketStatus.ACTIVE ||
          ticket.reg__status !== RegistrationStatus.CONFIRMED
        ) {
          throw new BadRequestException('Ticket is not eligible for check-in');
        }

        const [checkIn] = await tx<Record<string, unknown>[]>`
          INSERT INTO check_ins (id, ticket_id, scanned_by_id, device_info, session_info, scanned_at)
          VALUES (
            gen_random_uuid(),
            ${ticketId},
            ${scannerUserId},
            ${this.safeNote(deviceInfo) || (isManual ? 'Manual Web Dashboard' : 'QR Scanner')},
            ${this.safeNote(sessionInfo)},
            NOW()
          )
          RETURNING id, ticket_id AS "ticketId", scanned_by_id AS "scannedById",
                    device_info AS "deviceInfo", session_info AS "sessionInfo", scanned_at AS "scannedAt"
        `;

        const [scanner] =
          await tx`SELECT id, name, email FROM users WHERE id = ${scannerUserId} LIMIT 1`;

        await tx`UPDATE tickets SET status = ${TicketStatus.USED}, updated_at = NOW() WHERE id = ${ticketId}`;

        await tx`
          INSERT INTO audit_logs (id, action, entity_type, entity_id, user_id, metadata, occurred_at)
          VALUES (
            gen_random_uuid(),
            ${isManual ? 'MANUAL_CHECKIN_COMPLETED' : 'CHECKIN_COMPLETED'},
            'Ticket',
            ${ticketId},
            ${scannerUserId},
            ${tx.json({
              eventId,
              ticketNumber: String(ticket.ticketNumber ?? ''),
              registrationId: String(ticket.registrationId ?? ''),
              attendeeUserId: ticket.userId ? String(ticket.userId) : null,
              attendeeName: ticket.user__name ? String(ticket.user__name) : null,
              attendeeEmail: ticket.user__email ? String(ticket.user__email) : null,
              isManual,
              reason:
                this.safeNote(reason) || (isManual ? 'Manual verification' : 'QR scan validation'),
              checkInId: String(checkIn.id ?? '')
            })},
            NOW()
          )
        `;

        this.logger.log(
          `Check-in recorded for ticket ${ticket.ticketNumber} (Event: ${eventId}, Scanner: ${scannerUserId}, Manual: ${isManual})`
        );

        if (this.notificationsService && ticket.userId) {
          void this.notificationsService
            .send({
              userId: String(ticket.userId),
              title: 'Check-in Confirmed',
              message: `You have successfully checked in to the event (Ticket #${ticket.ticketNumber}).`,
              category: NotificationCategory.EVENTS,
              eventId
            })
            .catch((err) =>
              this.logger.warn(`Failed to send check-in notification: ${err.message}`)
            );
        }

        return {
          success: true,
          code: 'CHECKIN_SUCCESS',
          message: `Check-in successful for ${ticket.user__name || 'Attendee'} (${ticket.ticketNumber})`,
          ticket: {
            id: ticket.id,
            ticketNumber: ticket.ticketNumber,
            status: TicketStatus.USED,
            issuedAt: ticket.issuedAt,
            createdAt: ticket.createdAt,
            registrationId: ticket.registrationId,
            userId: ticket.userId,
            registration: {
              id: ticket.registrationId,
              eventId: ticket.eventId,
              user: ticket.user__id
                ? {
                    id: ticket.user__id,
                    name: ticket.user__name,
                    email: ticket.user__email,
                    profilePhoto: ticket.user__profilePhoto
                  }
                : null,
              team: ticket.team__id ? { id: ticket.team__id, name: ticket.team__name } : null
            }
          },
          checkIn: { ...checkIn, scannedBy: scanner ?? null }
        };
      });
    } catch (err: any) {
      if (
        err instanceof ConflictException ||
        err instanceof BadRequestException ||
        err instanceof NotFoundException ||
        err instanceof ForbiddenException
      ) {
        throw err;
      }
      if (isUniqueViolation(err)) {
        throw new ConflictException({
          statusCode: 409,
          code: 'ALREADY_CHECKED_IN',
          message: 'Ticket is already checked in.'
        });
      }
      throw err;
    }
  }

  async scanCheckIn(
    eventId: string,
    scannerUserId: string,
    userRole: UserRole,
    dto: ScanTicketDto
  ): Promise<any> {
    await this.assertCanManageEvent(eventId, scannerUserId, userRole);
    const { qrToken, ticketNumber, deviceInfo, sessionInfo } = dto;
    if (!qrToken && !ticketNumber) {
      throw new BadRequestException('Either qrToken or ticketNumber must be provided');
    }

    const rows = await this.db.sql<Array<{ id: string }>>`
      SELECT t.id
      FROM tickets t
      JOIN registrations r ON r.id = t.registration_id
      WHERE r.event_id = ${eventId}
        AND (
          (${qrToken ?? null}::text IS NOT NULL AND t.qr_token = ${qrToken ?? null})
          OR (${qrToken ?? null}::text IS NULL AND t.ticket_number = ${ticketNumber ?? null})
        )
      ORDER BY t.issued_at DESC
      LIMIT 1
    `;
    if (!rows[0]) throw new NotFoundException('Ticket not found for this event');

    return this.executeAtomicCheckIn({
      eventId,
      ticketId: rows[0].id,
      scannerUserId,
      isManual: false,
      deviceInfo,
      sessionInfo
    });
  }

  async manualCheckIn(
    eventId: string,
    scannerUserId: string,
    userRole: UserRole,
    dto: ManualCheckinDto
  ): Promise<any> {
    await this.assertCanManageEvent(eventId, scannerUserId, userRole);
    const { ticketId, registrationId, ticketNumber, reason, deviceInfo, sessionInfo } = dto;
    if (!ticketId && !registrationId && !ticketNumber) {
      throw new BadRequestException(
        'One of ticketId, registrationId, or ticketNumber must be provided'
      );
    }

    const rows = await this.db.sql<Array<{ id: string }>>`
      SELECT t.id
      FROM tickets t
      JOIN registrations r ON r.id = t.registration_id
      WHERE r.event_id = ${eventId}
        AND (${ticketId ?? null}::text IS NULL OR t.id = ${ticketId ?? null}::text)
        AND (${registrationId ?? null}::text IS NULL OR t.registration_id = ${registrationId ?? null}::text)
        AND (${ticketNumber ?? null}::text IS NULL OR t.ticket_number = ${ticketNumber ?? null})
      ORDER BY t.issued_at DESC
      LIMIT 1
    `;
    if (!rows[0]) throw new NotFoundException('Ticket not found for this event');

    return this.executeAtomicCheckIn({
      eventId,
      ticketId: rows[0].id,
      scannerUserId,
      isManual: true,
      reason: reason || 'Manual attendee verification',
      deviceInfo,
      sessionInfo
    });
  }

  async getEventStats(eventId: string, userId: string, userRole: UserRole): Promise<any> {
    const event = await this.assertCanManageEvent(eventId, userId, userRole);

    const [stats] = await this.db.sql<
      Array<{
        totalRegistrations: number;
        confirmedRegistrations: number;
        totalTicketsIssued: number;
        totalCheckedIn: number;
        scansInLastHour: number;
        pendingCheckIns: number;
      }>
    >`
      SELECT
        (SELECT COUNT(*)::int FROM registrations WHERE event_id = ${eventId} AND status::text <> 'CANCELLED') AS "totalRegistrations",
        (SELECT COUNT(*)::int FROM registrations WHERE event_id = ${eventId} AND status::text = 'CONFIRMED') AS "confirmedRegistrations",
        (SELECT COUNT(*)::int FROM tickets t JOIN registrations r ON r.id = t.registration_id WHERE r.event_id = ${eventId}) AS "totalTicketsIssued",
        (SELECT COUNT(*)::int FROM check_ins ci JOIN tickets t ON t.id = ci.ticket_id JOIN registrations r ON r.id = t.registration_id WHERE r.event_id = ${eventId}) AS "totalCheckedIn",
        (SELECT COUNT(*)::int FROM check_ins ci JOIN tickets t ON t.id = ci.ticket_id JOIN registrations r ON r.id = t.registration_id WHERE r.event_id = ${eventId} AND ci.scanned_at >= NOW() - INTERVAL '1 hour') AS "scansInLastHour",
        (SELECT COUNT(*)::int FROM tickets t JOIN registrations r ON r.id = t.registration_id LEFT JOIN check_ins ci ON ci.ticket_id = t.id WHERE r.event_id = ${eventId} AND r.status::text = 'CONFIRMED' AND t.status::text = 'ACTIVE' AND ci.id IS NULL) AS "pendingCheckIns"
    `;

    const checkInRate =
      stats.totalTicketsIssued > 0
        ? Math.round((stats.totalCheckedIn / stats.totalTicketsIssued) * 1000) / 10
        : 0;
    const capacityOccupancyRate =
      event.capacity && event.capacity > 0
        ? Math.round((stats.totalCheckedIn / event.capacity) * 1000) / 10
        : null;

    return {
      eventId: event.id,
      eventTitle: event.title,
      capacity: event.capacity,
      ...stats,
      checkInRate,
      capacityOccupancyRate
    };
  }

  async getAttendees(
    eventId: string,
    query: AttendeeQueryDto,
    userId: string,
    userRole: UserRole
  ): Promise<any> {
    await this.assertCanManageEvent(eventId, userId, userRole);

    const { search, status = AttendeeCheckInFilterStatus.ALL, page = 1, limit = 50 } = query;
    const skip = (page - 1) * limit;
    const pattern = search?.trim() ? `%${search.trim()}%` : null;

    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        r.id AS "registrationId",
        r.registration_number AS "registrationNumber",
        r.status AS "registrationStatus",
        u.id AS "user__id", u.name AS "user__name", u.email AS "user__email", u.profile_photo AS "user__profilePhoto",
        tm.id AS "team__id", tm.name AS "team__name",
        t.id AS "ticket__id", t.ticket_number AS "ticket__ticketNumber", t.status AS "ticket__status", t.issued_at AS "ticket__issuedAt",
        ci.id AS "ci__id", ci.scanned_at AS "ci__scannedAt", ci.device_info AS "ci__deviceInfo",
        sb.id AS "sb__id", sb.name AS "sb__name", sb.email AS "sb__email",
        COUNT(*) OVER()::int AS "totalCount"
      FROM registrations r
      LEFT JOIN users u ON u.id = r.user_id
      LEFT JOIN teams tm ON tm.id = r.team_id
      LEFT JOIN LATERAL (
        SELECT * FROM tickets t2 WHERE t2.registration_id = r.id ORDER BY t2.issued_at DESC LIMIT 1
      ) t ON TRUE
      LEFT JOIN check_ins ci ON ci.ticket_id = t.id
      LEFT JOIN users sb ON sb.id = ci.scanned_by_id
      WHERE r.event_id = ${eventId}
        AND (
          ${status}::text = ${AttendeeCheckInFilterStatus.ALL}
          OR (${status}::text = ${AttendeeCheckInFilterStatus.CHECKED_IN} AND (t.status::text = 'USED' OR ci.id IS NOT NULL))
          OR (${status}::text = ${AttendeeCheckInFilterStatus.PENDING} AND r.status::text = 'CONFIRMED' AND t.status::text = 'ACTIVE' AND ci.id IS NULL)
          OR (${status}::text = ${AttendeeCheckInFilterStatus.CANCELLED} AND r.status::text = 'CANCELLED')
        )
        AND (
          ${pattern}::text IS NULL
          OR r.registration_number ILIKE ${pattern}
          OR u.name ILIKE ${pattern}
          OR u.email ILIKE ${pattern}
          OR t.ticket_number ILIKE ${pattern}
          OR tm.name ILIKE ${pattern}
        )
      ORDER BY r.created_at DESC
      OFFSET ${skip}
      LIMIT ${limit}
    `;

    const total = rows[0] ? Number(rows[0].totalCount) : 0;
    const attendees = rows.map((r) => ({
      registrationId: r.registrationId,
      registrationNumber: r.registrationNumber,
      registrationStatus: r.registrationStatus,
      user: r.user__id
        ? {
            id: r.user__id,
            name: r.user__name,
            email: r.user__email,
            profilePhoto: r.user__profilePhoto
          }
        : null,
      team: r.team__id ? { id: r.team__id, name: r.team__name } : null,
      ticket: r.ticket__id
        ? {
            id: r.ticket__id,
            ticketNumber: r.ticket__ticketNumber,
            status: r.ticket__status,
            issuedAt: r.ticket__issuedAt
          }
        : null,
      checkIn: r.ci__id
        ? {
            id: r.ci__id,
            scannedAt: r.ci__scannedAt,
            deviceInfo: r.ci__deviceInfo,
            scannedBy: r.sb__id ? { id: r.sb__id, name: r.sb__name, email: r.sb__email } : null
          }
        : null,
      isCheckedIn: Boolean(r.ci__id || r.ticket__status === TicketStatus.USED)
    }));

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      attendees
    };
  }

  async getRecentScans(
    eventId: string,
    limit = 20,
    userId: string,
    userRole: UserRole
  ): Promise<any> {
    await this.assertCanManageEvent(eventId, userId, userRole);
    if (!Number.isSafeInteger(limit) || limit < 1) {
      throw new BadRequestException('limit must be a positive integer');
    }
    const safeLimit = Math.min(limit, 100);

    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        ci.id, ci.scanned_at AS "scannedAt", ci.device_info AS "deviceInfo", ci.session_info AS "sessionInfo",
        sb.id AS "sb__id", sb.name AS "sb__name", sb.email AS "sb__email",
        t.id AS "ticket__id", t.ticket_number AS "ticket__ticketNumber", t.status AS "ticket__status",
        r.registration_number AS "registrationNumber",
        u.id AS "user__id", u.name AS "user__name", u.email AS "user__email", u.profile_photo AS "user__profilePhoto",
        tm.id AS "team__id", tm.name AS "team__name"
      FROM check_ins ci
      JOIN tickets t ON t.id = ci.ticket_id
      JOIN registrations r ON r.id = t.registration_id
      LEFT JOIN users sb ON sb.id = ci.scanned_by_id
      LEFT JOIN users u ON u.id = r.user_id
      LEFT JOIN teams tm ON tm.id = r.team_id
      WHERE r.event_id = ${eventId}
      ORDER BY ci.scanned_at DESC
      LIMIT ${safeLimit}
    `;

    return rows.map((r) => ({
      id: r.id,
      scannedAt: r.scannedAt,
      deviceInfo: r.deviceInfo,
      sessionInfo: r.sessionInfo,
      scannedBy: r.sb__id ? { id: r.sb__id, name: r.sb__name, email: r.sb__email } : null,
      ticket: {
        id: r.ticket__id,
        ticketNumber: r.ticket__ticketNumber,
        status: r.ticket__status,
        registrationNumber: r.registrationNumber,
        attendee: r.user__id
          ? {
              id: r.user__id,
              name: r.user__name,
              email: r.user__email,
              profilePhoto: r.user__profilePhoto
            }
          : null,
        team: r.team__id ? { id: r.team__id, name: r.team__name } : null
      }
    }));
  }
}
