import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  Logger,
  Optional
} from '@nestjs/common';
import { TicketStatus, NotificationCategory, UserRole } from '@gdg/types';
import { PostgresService, PostgresTransaction } from '../database/postgres.service';
import { NotificationsService } from '../notifications/notifications.service';
import * as crypto from 'crypto';

@Injectable()
export class TicketsService {
  private readonly logger = new Logger(TicketsService.name);

  constructor(
    private readonly db: PostgresService,
    @Optional() private readonly notificationsService?: NotificationsService
  ) {}

  private generateTicketNumber(prefix: string): string {
    const randomHex = crypto.randomBytes(4).toString('hex').toUpperCase();
    const timestamp = Date.now().toString(36).toUpperCase();
    return `TKT-${prefix}-${timestamp}-${randomHex}`;
  }

  private generateQrToken(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  async issueTicket(
    registrationId: string,
    userId: string,
    txClient?: PostgresTransaction
  ): Promise<any> {
    const execute = async (tx: PostgresTransaction) => {
      await tx`SELECT pg_advisory_xact_lock(hashtext(${`ticket-reg:${registrationId}`}))`;

      const existingRows = await tx<Record<string, unknown>[]>`
        SELECT
          id, ticket_number AS "ticketNumber", qr_token AS "qrToken",
          status, issued_at AS "issuedAt", registration_id AS "registrationId",
          user_id AS "userId", created_at AS "createdAt", updated_at AS "updatedAt"
        FROM tickets
        WHERE registration_id = ${registrationId}
          AND status::text <> ${TicketStatus.CANCELLED}
        LIMIT 1
      `;

      if (existingRows[0]) {
        this.logger.log(
          `Ticket already exists for registration ${registrationId}: ${existingRows[0].ticketNumber}`
        );
        return existingRows[0];
      }

      const regRows = await tx<
        Array<{
          id: string;
          eventId: string;
          eventSlug: string | null;
          eventTitle: string | null;
          eventMode: string | null;
          venueId: string | null;
        }>
      >`
        SELECT
          r.id, r.event_id AS "eventId",
          e.slug AS "eventSlug", e.title AS "eventTitle",
          e.mode AS "eventMode", e.venue_id AS "venueId"
        FROM registrations r
        LEFT JOIN events e ON e.id = r.event_id
        WHERE r.id = ${registrationId}
        LIMIT 1
      `;
      const registration = regRows[0];

      if (!registration) {
        throw new NotFoundException('Registration not found for ticket issuance');
      }

      const eventPrefix = (registration.eventSlug || 'EVT').substring(0, 6).toUpperCase();
      const ticketNumber = this.generateTicketNumber(eventPrefix);
      const qrToken = this.generateQrToken();

      const [newTicket] = await tx<Record<string, unknown>[]>`
        INSERT INTO tickets (
          id, ticket_number, qr_token, status, issued_at,
          registration_id, user_id, created_at, updated_at
        )
        VALUES (
          gen_random_uuid(),
          ${ticketNumber},
          ${qrToken},
          ${TicketStatus.ACTIVE},
          NOW(),
          ${registrationId},
          ${userId},
          NOW(),
          NOW()
        )
        RETURNING
          id, ticket_number AS "ticketNumber", qr_token AS "qrToken",
          status, issued_at AS "issuedAt", registration_id AS "registrationId",
          user_id AS "userId", created_at AS "createdAt", updated_at AS "updatedAt"
      `;

      this.logger.log(
        `Issued ticket ${ticketNumber} for registration ${registrationId} (user: ${userId})`
      );

      if (this.notificationsService) {
        void this.notificationsService
          .send({
            userId,
            title: 'Ticket Issued',
            message: `Your ticket (${ticketNumber}) for ${registration.eventTitle || 'event'} has been issued.`,
            category: NotificationCategory.EVENTS,
            eventId: registration.eventId,
            actionUrl: `/events/${registration.eventId}/ticket`
          })
          .catch((err) =>
            this.logger.warn(`Failed to send ticket issuance notification: ${err.message}`)
          );
      }

      return {
        ...newTicket,
        registration: {
          id: registration.id,
          eventId: registration.eventId,
          event: {
            id: registration.eventId,
            title: registration.eventTitle,
            slug: registration.eventSlug,
            mode: registration.eventMode,
            venueId: registration.venueId
          }
        }
      };
    };

    if (txClient) {
      return execute(txClient);
    }

    return this.db.withTransaction(execute);
  }

  async cancelTicketByRegistration(
    registrationId: string,
    txClient?: PostgresTransaction
  ): Promise<void> {
    const q = txClient ?? this.db.sql;
    await q`
      UPDATE tickets
      SET status = ${TicketStatus.CANCELLED}, updated_at = NOW()
      WHERE registration_id = ${registrationId}
        AND status::text = ANY(${[TicketStatus.ACTIVE, TicketStatus.EXPIRED]})
    `;
  }

  private mapTicketRow(r: Record<string, unknown>) {
    return {
      id: r.id,
      ticketNumber: r.ticketNumber,
      status: r.status,
      issuedAt: r.issuedAt,
      userId: r.userId,
      registrationId: r.registrationId,
      registration: r.registrationId
        ? {
            id: r.registrationId,
            eventId: r.eventId,
            event: r.eventId
              ? {
                  id: r.eventId,
                  title: r.eventTitle,
                  slug: r.eventSlug,
                  mode: r.eventMode,
                  organizerId: r.eventOrganizerId,
                  eventType: r.eventType,
                  coverImage: r.eventCoverImage,
                  venue: r.venueId ? { id: r.venueId, name: r.venueName } : null
                }
              : null,
            team: r.teamId ? { id: r.teamId, name: r.teamName } : null
          }
        : null
    };
  }

  async findMyTickets(userId: string): Promise<any[]> {
    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        t.id, t.ticket_number AS "ticketNumber", t.status, t.issued_at AS "issuedAt",
        t.user_id AS "userId", t.registration_id AS "registrationId",
        e.id AS "eventId", e.title AS "eventTitle", e.slug AS "eventSlug",
        e.mode AS "eventMode", e.organizer_id AS "eventOrganizerId",
        e.event_type AS "eventType", e.cover_image AS "eventCoverImage",
        v.id AS "venueId", v.name AS "venueName",
        tm.id AS "teamId", tm.name AS "teamName"
      FROM tickets t
      LEFT JOIN registrations r ON r.id = t.registration_id
      LEFT JOIN events e ON e.id = r.event_id
      LEFT JOIN venues v ON v.id = e.venue_id
      LEFT JOIN teams tm ON tm.id = r.team_id
      WHERE t.user_id = ${userId}
      ORDER BY t.issued_at DESC
    `;
    return rows.map((r) => this.mapTicketRow(r));
  }

  private async queryTicketByRegistrationId(registrationId: string) {
    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        t.id, t.ticket_number AS "ticketNumber", t.status, t.issued_at AS "issuedAt",
        t.user_id AS "userId", t.registration_id AS "registrationId",
        e.id AS "eventId", e.title AS "eventTitle", e.slug AS "eventSlug",
        e.mode AS "eventMode", e.organizer_id AS "eventOrganizerId",
        e.event_type AS "eventType", e.cover_image AS "eventCoverImage",
        v.id AS "venueId", v.name AS "venueName",
        tm.id AS "teamId", tm.name AS "teamName"
      FROM tickets t
      LEFT JOIN registrations r ON r.id = t.registration_id
      LEFT JOIN events e ON e.id = r.event_id
      LEFT JOIN venues v ON v.id = e.venue_id
      LEFT JOIN teams tm ON tm.id = r.team_id
      WHERE t.registration_id = ${registrationId}
      LIMIT 1
    `;
    return rows[0] ? this.mapTicketRow(rows[0]) : null;
  }

  async findByRegistration(
    registrationId: string,
    userId: string,
    userRole: UserRole
  ): Promise<any> {
    let ticket = await this.queryTicketByRegistrationId(registrationId);

    if (!ticket) {
      const regRows = await this.db.sql<
        Array<{ userId: string | null; status: string; organizerId: string | null }>
      >`
        SELECT r.user_id AS "userId", r.status, e.organizer_id AS "organizerId"
        FROM registrations r
        LEFT JOIN events e ON e.id = r.event_id
        WHERE r.id = ${registrationId}
        LIMIT 1
      `;
      const reg = regRows[0];
      if (
        reg &&
        reg.userId &&
        reg.status === 'CONFIRMED' &&
        (reg.userId === userId ||
          userRole === UserRole.SUPER_ADMIN ||
          reg.organizerId === userId)
      ) {
        await this.issueTicket(registrationId, reg.userId);
        ticket = await this.queryTicketByRegistrationId(registrationId);
      }
    }

    if (!ticket) {
      throw new NotFoundException('Ticket not found for this registration');
    }

    const isOwner = ticket.userId === userId;
    const isAdmin = userRole === UserRole.SUPER_ADMIN;
    const isOrganizer = ticket.registration?.event?.organizerId === userId;

    if (!isOwner && !isAdmin && !isOrganizer) {
      throw new ForbiddenException('You do not have permission to view this ticket');
    }

    return ticket;
  }

  async findOne(id: string, userId: string, userRole: UserRole): Promise<any> {
    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        t.id, t.ticket_number AS "ticketNumber", t.status, t.issued_at AS "issuedAt",
        t.user_id AS "userId", t.registration_id AS "registrationId",
        e.id AS "eventId", e.title AS "eventTitle", e.slug AS "eventSlug",
        e.mode AS "eventMode", e.organizer_id AS "eventOrganizerId",
        e.event_type AS "eventType", e.cover_image AS "eventCoverImage",
        v.id AS "venueId", v.name AS "venueName",
        tm.id AS "teamId", tm.name AS "teamName"
      FROM tickets t
      LEFT JOIN registrations r ON r.id = t.registration_id
      LEFT JOIN events e ON e.id = r.event_id
      LEFT JOIN venues v ON v.id = e.venue_id
      LEFT JOIN teams tm ON tm.id = r.team_id
      WHERE t.id = ${id}
      LIMIT 1
    `;
    const ticket = rows[0] ? this.mapTicketRow(rows[0]) : null;

    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }

    const isOwner = ticket.userId === userId;
    const isAdmin = userRole === UserRole.SUPER_ADMIN;
    const isOrganizer = ticket.registration?.event?.organizerId === userId;

    if (!isOwner && !isAdmin && !isOrganizer) {
      throw new ForbiddenException('You do not have permission to view this ticket');
    }

    return ticket;
  }
}
