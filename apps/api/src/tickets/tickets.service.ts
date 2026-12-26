import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  Logger,
  Optional
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TicketStatus, NotificationCategory } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { UserRole } from '@gdg/types';
import * as crypto from 'crypto';

@Injectable()
export class TicketsService {
  private readonly logger = new Logger(TicketsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly notificationsService?: NotificationsService
  ) {}

  /**
   * Generates a unique, human-readable ticket number.
   */
  private generateTicketNumber(prefix: string): string {
    const randomHex = crypto.randomBytes(4).toString('hex').toUpperCase();
    const timestamp = Date.now().toString(36).toUpperCase();
    return `TKT-${prefix}-${timestamp}-${randomHex}`;
  }

  /**
   * Generates a cryptographically secure QR token.
   */
  private generateQrToken(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Issue ticket for a confirmed registration with concurrency/duplicate protection.
   */
  async issueTicket(registrationId: string, userId: string, txClient?: any): Promise<any> {
    const execute = async (tx: any) => {
      // Serialize ticket creation for this registration using Postgres advisory lock
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`ticket-reg:${registrationId}`}))`;

      // Check if ticket already exists (duplicate prevention)
      const existingTicket = await tx.ticket.findFirst({
        where: {
          registrationId,
          status: { not: TicketStatus.CANCELLED }
        }
      });

      if (existingTicket) {
        this.logger.log(
          `Ticket already exists for registration ${registrationId}: ${existingTicket.ticketNumber}`
        );
        return existingTicket;
      }

      // Verify registration exists
      const registration = await tx.registration.findUnique({
        where: { id: registrationId },
        include: {
          event: {
            select: { id: true, slug: true, title: true }
          }
        }
      });

      if (!registration) {
        throw new NotFoundException('Registration not found for ticket issuance');
      }

      const eventPrefix = (registration.event?.slug || 'EVT').substring(0, 6).toUpperCase();
      const ticketNumber = this.generateTicketNumber(eventPrefix);
      const qrToken = this.generateQrToken();

      const newTicket = await tx.ticket.create({
        data: {
          ticketNumber,
          qrToken,
          status: TicketStatus.ACTIVE,
          registrationId,
          userId
        },
        include: {
          registration: {
            include: {
              event: {
                select: {
                  id: true,
                  title: true,
                  slug: true,
                  mode: true,
                  venueId: true
                }
              }
            }
          }
        }
      });

      this.logger.log(
        `Issued ticket ${ticketNumber} for registration ${registrationId} (user: ${userId})`
      );

      if (this.notificationsService) {
        void this.notificationsService
          .send({
            userId,
            title: 'Ticket Issued',
            message: `Your ticket (${ticketNumber}) for ${registration.event?.title || 'event'} has been issued.`,
            category: NotificationCategory.EVENTS,
            eventId: registration.eventId,
            actionUrl: `/events/${registration.eventId}/ticket`
          })
          .catch((err) =>
            this.logger.warn(`Failed to send ticket issuance notification: ${err.message}`)
          );
      }

      return newTicket;
    };

    if (txClient) {
      return execute(txClient);
    }

    return this.prisma.$transaction(execute, {
      isolationLevel: 'Serializable' as unknown as never,
      timeout: 10000
    });
  }

  /**
   * Cancel tickets for a registration (e.g. upon registration cancellation or refund).
   */
  async cancelTicketByRegistration(registrationId: string, txClient?: any): Promise<void> {
    const client = txClient || this.prisma;
    await client.ticket.updateMany({
      where: {
        registrationId,
        status: { in: [TicketStatus.ACTIVE, TicketStatus.EXPIRED] }
      },
      data: {
        status: TicketStatus.CANCELLED
      }
    });
  }

  /**
   * Retrieve all tickets belonging to the authenticated user.
   * qrToken is intentionally excluded from participant-facing responses.
   */
  async findMyTickets(userId: string): Promise<any[]> {
    return this.prisma.ticket.findMany({
      where: { userId },
      orderBy: { issuedAt: 'desc' },
      select: {
        id: true,
        ticketNumber: true,
        status: true,
        issuedAt: true,
        registration: {
          include: {
            event: {
              select: {
                id: true,
                title: true,
                slug: true,
                mode: true,
                eventType: true,
                coverImage: true,
                venue: true
              }
            },
            team: {
              select: {
                id: true,
                name: true
              }
            }
          }
        }
      }
    });
  }

  /**
   * Retrieve ticket for a specific registration, with ownership and organizer/admin verification.
   * qrToken is intentionally excluded from participant-facing responses.
   */
  async findByRegistration(
    registrationId: string,
    userId: string,
    userRole: UserRole
  ): Promise<any> {
    const safeQuery = {
      where: { registrationId },
      select: {
        id: true,
        ticketNumber: true,
        status: true,
        issuedAt: true,
        userId: true,
        registrationId: true,
        registration: {
          include: {
            event: {
              select: {
                id: true,
                title: true,
                slug: true,
                mode: true,
                organizerId: true,
                eventType: true,
                coverImage: true,
                venue: true
              }
            },
            team: {
              select: {
                id: true,
                name: true
              }
            }
          }
        }
      }
    } as const;
    let ticket = await this.prisma.ticket.findFirst(safeQuery);

    if (!ticket) {
      const reg = await this.prisma.registration.findUnique({
        where: { id: registrationId },
        include: { event: true }
      });
      if (
        reg &&
        reg.userId &&
        reg.status === 'CONFIRMED' &&
        (reg.userId === userId || userRole === UserRole.SUPER_ADMIN || reg.event?.organizerId === userId)
      ) {
        await this.issueTicket(registrationId, reg.userId);
        ticket = await this.prisma.ticket.findFirst(safeQuery);
      }
    }

    if (!ticket) {
      throw new NotFoundException('Ticket not found for this registration');
    }

    // Authorization: User owns the ticket, or is Admin, or is Event Organizer
    const isOwner = ticket.userId === userId;
    const isAdmin = userRole === UserRole.SUPER_ADMIN;
    const isOrganizer = ticket.registration?.event?.organizerId === userId;

    if (!isOwner && !isAdmin && !isOrganizer) {
      throw new ForbiddenException('You do not have permission to view this ticket');
    }

    return ticket;
  }

  /**
   * Retrieve ticket by ID.
   * qrToken is intentionally excluded from participant-facing responses.
   */
  async findOne(id: string, userId: string, userRole: UserRole): Promise<any> {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id },
      select: {
        id: true,
        ticketNumber: true,
        status: true,
        issuedAt: true,
        userId: true,
        registrationId: true,
        registration: {
          include: {
            event: {
              select: {
                id: true,
                title: true,
                slug: true,
                mode: true,
                organizerId: true,
                eventType: true,
                coverImage: true,
                venue: true
              }
            },
            team: {
              select: {
                id: true,
                name: true
              }
            }
          }
        }
      }
    });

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
