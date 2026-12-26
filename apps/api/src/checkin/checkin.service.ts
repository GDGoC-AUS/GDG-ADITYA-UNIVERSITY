import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  Logger,
  Optional
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TicketStatus, UserRole, RegistrationStatus, NotificationCategory } from '@prisma/client';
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
    private readonly prisma: PrismaService,
    @Optional() private readonly notificationsService?: NotificationsService
  ) {}

  private safeNote(value?: string): string | null {
    return value ? value.replace(/[a-f0-9]{64}/gi, '[redacted]').slice(0, 500) : null;
  }

  /**
   * Helper to verify if user has permission to manage check-in for an event.
   */
  async assertCanManageEvent(eventId: string, userId: string, userRole: UserRole): Promise<any> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: {
        id: true,
        title: true,
        slug: true,
        organizerId: true,
        capacity: true,
        status: true
      }
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    if (
      userRole !== UserRole.SUPER_ADMIN &&
      (userRole !== UserRole.ORGANIZER || event.organizerId !== userId)
    ) {
      throw new ForbiddenException('You do not have permission to manage check-ins for this event');
    }

    return event;
  }

  /**
   * Validates a ticket against an event without executing a check-in.
   * Never exposes raw qrToken.
   */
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

    const ticket = await this.prisma.ticket.findFirst({
      where: {
        ...(qrToken ? { qrToken } : { ticketNumber }),
        registration: {
          eventId
        }
      },
      include: {
        registration: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                profilePhoto: true
              }
            },
            team: {
              select: {
                id: true,
                name: true
              }
            }
          }
        },
        checkIns: {
          take: 1,
          include: {
            scannedBy: {
              select: {
                id: true,
                name: true,
                email: true
              }
            }
          }
        }
      }
    });

    if (!ticket) {
      return {
        isValid: false,
        code: 'TICKET_NOT_FOUND',
        message: 'No matching ticket found for this token or number',
        ticket: null,
        checkIn: null
      };
    }

    const existingCheckIn = ticket.checkIns?.[0] || null;

    // Sanitize ticket (omit qrToken)
    const sanitizedTicket = {
      id: ticket.id,
      ticketNumber: ticket.ticketNumber,
      status: ticket.status,
      issuedAt: ticket.issuedAt,
      createdAt: ticket.createdAt,
      registrationId: ticket.registrationId,
      userId: ticket.userId,
      registration: ticket.registration
    };

    if (ticket.status === TicketStatus.USED || existingCheckIn) {
      return {
        isValid: false,
        code: 'ALREADY_CHECKED_IN',
        message: `Ticket already checked in at ${existingCheckIn?.scannedAt ? new Date(existingCheckIn.scannedAt).toLocaleTimeString() : 'earlier'}`,
        ticket: sanitizedTicket,
        checkIn: existingCheckIn
      };
    }

    if (
      ticket.status === TicketStatus.CANCELLED ||
      ticket.registration?.status === RegistrationStatus.CANCELLED
    ) {
      return {
        isValid: false,
        code: 'TICKET_CANCELLED',
        message: 'Ticket has been cancelled and is no longer valid',
        ticket: sanitizedTicket,
        checkIn: null
      };
    }

    if (ticket.status === TicketStatus.EXPIRED) {
      return {
        isValid: false,
        code: 'TICKET_EXPIRED',
        message: 'Ticket has expired',
        ticket: sanitizedTicket,
        checkIn: null
      };
    }

    if (
      ticket.status !== TicketStatus.ACTIVE ||
      ticket.registration?.status !== RegistrationStatus.CONFIRMED
    ) {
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

  /**
   * Internal shared atomic check-in execution.
   * Applies PostgreSQL advisory lock, validates event scope, handles duplicate prevention,
   * updates status to USED, creates CheckIn record, and records audit trail.
   */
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
      return await this.prisma.$transaction(
        async (tx) => {
          // Advisory lock on ticketId to guarantee deterministic concurrent execution
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`checkin-ticket:${ticketId}`}))`;

          // Fetch ticket within transaction to get latest committed state
          const ticket = await tx.ticket.findUnique({
            where: { id: ticketId },
            include: {
              registration: {
                include: {
                  user: {
                    select: {
                      id: true,
                      name: true,
                      email: true,
                      profilePhoto: true
                    }
                  },
                  team: {
                    select: {
                      id: true,
                      name: true
                    }
                  }
                }
              },
              checkIns: {
                take: 1,
                include: {
                  scannedBy: {
                    select: {
                      id: true,
                      name: true,
                      email: true
                    }
                  }
                }
              }
            }
          });

          if (!ticket) {
            throw new NotFoundException('Ticket not found');
          }

          if (ticket.registration?.eventId !== eventId) {
            throw new BadRequestException('Ticket does not belong to this event');
          }

          // Check for existing check-in (atomic duplicate prevention)
          const existingCheckIn = ticket.checkIns?.[0] || null;
          if (existingCheckIn || ticket.status === TicketStatus.USED) {
            const scannedAtFormatted = existingCheckIn?.scannedAt
              ? new Date(existingCheckIn.scannedAt).toLocaleString()
              : 'earlier';
            const scannerName = existingCheckIn?.scannedBy?.name || 'Organizer';

            throw new ConflictException({
              statusCode: 409,
              code: 'ALREADY_CHECKED_IN',
              message: `Ticket ${ticket.ticketNumber} is already checked in (scanned at ${scannedAtFormatted} by ${scannerName})`,
              ticketNumber: ticket.ticketNumber,
              checkIn: existingCheckIn || null
            });
          }

          if (
            ticket.status === TicketStatus.CANCELLED ||
            ticket.registration?.status === RegistrationStatus.CANCELLED
          ) {
            throw new BadRequestException('Cannot check in a cancelled ticket');
          }

          if (ticket.status === TicketStatus.EXPIRED) {
            throw new BadRequestException('Cannot check in an expired ticket');
          }

          if (
            ticket.status !== TicketStatus.ACTIVE ||
            ticket.registration?.status !== RegistrationStatus.CONFIRMED
          ) {
            throw new BadRequestException('Ticket is not eligible for check-in');
          }

          // Create CheckIn record
          const checkIn = await tx.checkIn.create({
            data: {
              ticketId: ticket.id,
              scannedById: scannerUserId,
              deviceInfo:
                this.safeNote(deviceInfo) || (isManual ? 'Manual Web Dashboard' : 'QR Scanner'),
              sessionInfo: this.safeNote(sessionInfo)
            },
            include: {
              scannedBy: {
                select: {
                  id: true,
                  name: true,
                  email: true
                }
              }
            }
          });

          // Flip Ticket status to USED
          const updatedTicket = await tx.ticket.update({
            where: { id: ticket.id },
            data: {
              status: TicketStatus.USED
            },
            include: {
              registration: {
                include: {
                  user: {
                    select: {
                      id: true,
                      name: true,
                      email: true,
                      profilePhoto: true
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

          // Record AuditLog for check-in action
          await tx.auditLog.create({
            data: {
              action: isManual ? 'MANUAL_CHECKIN_COMPLETED' : 'CHECKIN_COMPLETED',
              entityType: 'Ticket',
              entityId: ticket.id,
              userId: scannerUserId,
              metadata: {
                eventId,
                ticketNumber: ticket.ticketNumber,
                registrationId: ticket.registrationId,
                attendeeUserId: ticket.userId,
                attendeeName: ticket.registration?.user?.name,
                attendeeEmail: ticket.registration?.user?.email,
                isManual,
                reason:
                  this.safeNote(reason) ||
                  (isManual ? 'Manual verification' : 'QR scan validation'),
                checkInId: checkIn.id
              }
            }
          });

          this.logger.log(
            `Check-in recorded for ticket ${ticket.ticketNumber} (Event: ${eventId}, Scanner: ${scannerUserId}, Manual: ${isManual})`
          );

          if (this.notificationsService && ticket.userId) {
            void this.notificationsService
              .send({
                userId: ticket.userId,
                title: 'Check-in Confirmed',
                message: `You have successfully checked in to the event (Ticket #${ticket.ticketNumber}).`,
                category: NotificationCategory.EVENTS,
                eventId
              })
              .catch((err) =>
                this.logger.warn(`Failed to send check-in notification: ${err.message}`)
              );
          }

          // Sanitize returned ticket to omit qrToken
          const sanitizedUpdatedTicket = {
            id: updatedTicket.id,
            ticketNumber: updatedTicket.ticketNumber,
            status: updatedTicket.status,
            issuedAt: updatedTicket.issuedAt,
            createdAt: updatedTicket.createdAt,
            registrationId: updatedTicket.registrationId,
            userId: updatedTicket.userId,
            registration: updatedTicket.registration
          };

          return {
            success: true,
            code: 'CHECKIN_SUCCESS',
            message: `Check-in successful for ${ticket.registration?.user?.name || 'Attendee'} (${ticket.ticketNumber})`,
            ticket: sanitizedUpdatedTicket,
            checkIn
          };
        },
        {
          // READ COMMITTED takes a fresh snapshot after the advisory lock is acquired.
          // SERIALIZABLE can instead abort waiting scans with P2034 rather than return 409.
          isolationLevel: 'ReadCommitted' as unknown as never,
          timeout: 10000
        }
      );
    } catch (err: any) {
      if (
        err instanceof ConflictException ||
        err instanceof BadRequestException ||
        err instanceof NotFoundException ||
        err instanceof ForbiddenException
      ) {
        throw err;
      }

      if (
        err?.code === 'P2002' ||
        err?.message?.includes('Unique constraint') ||
        err?.message?.includes('check_ins_ticket_id_key')
      ) {
        throw new ConflictException({
          statusCode: 409,
          code: 'ALREADY_CHECKED_IN',
          message: 'Ticket is already checked in.'
        });
      }

      throw err;
    }
  }

  /**
   * Scan check-in (via QR token or ticket number).
   */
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

    const ticket = await this.prisma.ticket.findFirst({
      where: {
        ...(qrToken ? { qrToken } : { ticketNumber }),
        registration: {
          eventId
        }
      },
      orderBy: { issuedAt: 'desc' },
      select: {
        id: true,
        ticketNumber: true,
        registration: {
          select: {
            eventId: true
          }
        }
      }
    });

    if (!ticket) {
      throw new NotFoundException('Ticket not found for this event');
    }

    return this.executeAtomicCheckIn({
      eventId,
      ticketId: ticket.id,
      scannerUserId,
      isManual: false,
      deviceInfo,
      sessionInfo
    });
  }

  /**
   * Manual check-in (by ticketId, registrationId, or ticketNumber).
   * Shares the exact same concurrency protection and audit trail.
   */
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

    const ticket = await this.prisma.ticket.findFirst({
      where: {
        ...(ticketId ? { id: ticketId } : {}),
        ...(registrationId ? { registrationId } : {}),
        ...(ticketNumber ? { ticketNumber } : {}),
        registration: {
          eventId
        }
      },
      orderBy: { issuedAt: 'desc' },
      select: {
        id: true,
        ticketNumber: true,
        registration: {
          select: {
            eventId: true
          }
        }
      }
    });

    if (!ticket) {
      throw new NotFoundException('Ticket not found for this event');
    }

    return this.executeAtomicCheckIn({
      eventId,
      ticketId: ticket.id,
      scannerUserId,
      isManual: true,
      reason: reason || 'Manual attendee verification',
      deviceInfo,
      sessionInfo
    });
  }

  /**
   * Event check-in statistics and metrics.
   * Efficient database aggregate counts in a single batch.
   */
  async getEventStats(eventId: string, userId: string, userRole: UserRole): Promise<any> {
    const event = await this.assertCanManageEvent(eventId, userId, userRole);

    const [
      totalRegistrations,
      confirmedRegistrations,
      totalTicketsIssued,
      totalCheckedIn,
      recentCheckInsCount,
      pendingCheckIns
    ] = await this.prisma.$transaction([
      this.prisma.registration.count({
        where: { eventId, status: { not: 'CANCELLED' } }
      }),
      this.prisma.registration.count({
        where: { eventId, status: 'CONFIRMED' }
      }),
      this.prisma.ticket.count({
        where: {
          registration: { eventId }
        }
      }),
      this.prisma.checkIn.count({
        where: { ticket: { registration: { eventId } } }
      }),
      this.prisma.checkIn.count({
        where: {
          ticket: {
            registration: { eventId }
          },
          scannedAt: {
            gte: new Date(Date.now() - 60 * 60 * 1000) // Last 1 hour
          }
        }
      }),
      this.prisma.ticket.count({
        where: {
          status: TicketStatus.ACTIVE,
          registration: { eventId, status: RegistrationStatus.CONFIRMED },
          checkIns: { none: {} }
        }
      })
    ]);
    const checkInRate =
      totalTicketsIssued > 0 ? Math.round((totalCheckedIn / totalTicketsIssued) * 1000) / 10 : 0;
    const capacityOccupancyRate =
      event.capacity && event.capacity > 0
        ? Math.round((totalCheckedIn / event.capacity) * 1000) / 10
        : null;

    return {
      eventId: event.id,
      eventTitle: event.title,
      capacity: event.capacity,
      totalRegistrations,
      confirmedRegistrations,
      totalTicketsIssued,
      totalCheckedIn,
      pendingCheckIns,
      checkInRate,
      capacityOccupancyRate,
      scansInLastHour: recentCheckInsCount
    };
  }

  /**
   * Searchable and filterable attendee directory for event-day operations.
   * Never exposes raw qrToken.
   */
  async getAttendees(
    eventId: string,
    query: AttendeeQueryDto,
    userId: string,
    userRole: UserRole
  ): Promise<any> {
    await this.assertCanManageEvent(eventId, userId, userRole);

    const { search, status = AttendeeCheckInFilterStatus.ALL, page = 1, limit = 50 } = query;
    const skip = (page - 1) * limit;

    const where: any = {
      eventId
    };

    if (status === AttendeeCheckInFilterStatus.CHECKED_IN) {
      where.tickets = {
        some: {
          status: TicketStatus.USED,
          checkIns: { some: {} }
        }
      };
    } else if (status === AttendeeCheckInFilterStatus.PENDING) {
      where.status = RegistrationStatus.CONFIRMED;
      where.tickets = {
        some: {
          status: TicketStatus.ACTIVE,
          checkIns: { none: {} }
        }
      };
    } else if (status === AttendeeCheckInFilterStatus.CANCELLED) {
      where.status = 'CANCELLED';
    }

    if (search && search.trim().length > 0) {
      const term = search.trim();
      where.OR = [
        { registrationNumber: { contains: term, mode: 'insensitive' } },
        { user: { name: { contains: term, mode: 'insensitive' } } },
        { user: { email: { contains: term, mode: 'insensitive' } } },
        {
          tickets: {
            some: {
              ticketNumber: { contains: term, mode: 'insensitive' }
            }
          }
        },
        {
          team: {
            name: { contains: term, mode: 'insensitive' }
          }
        }
      ];
    }

    const [total, registrations] = await this.prisma.$transaction([
      this.prisma.registration.count({ where }),
      this.prisma.registration.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              profilePhoto: true
            }
          },
          team: {
            select: {
              id: true,
              name: true
            }
          },
          tickets: {
            orderBy: { issuedAt: 'desc' },
            take: 1,
            include: {
              checkIns: {
                take: 1,
                include: {
                  scannedBy: {
                    select: {
                      id: true,
                      name: true,
                      email: true
                    }
                  }
                }
              }
            }
          }
        }
      })
    ]);

    const attendees = registrations.map((reg) => {
      const ticket = reg.tickets?.[0] || null;
      const checkIn = ticket?.checkIns?.[0] || null;

      return {
        registrationId: reg.id,
        registrationNumber: reg.registrationNumber,
        registrationStatus: reg.status,
        user: reg.user,
        team: reg.team,
        ticket: ticket
          ? {
              id: ticket.id,
              ticketNumber: ticket.ticketNumber,
              status: ticket.status,
              issuedAt: ticket.issuedAt
            }
          : null,
        checkIn: checkIn
          ? {
              id: checkIn.id,
              scannedAt: checkIn.scannedAt,
              deviceInfo: checkIn.deviceInfo,
              scannedBy: checkIn.scannedBy
            }
          : null,
        isCheckedIn: Boolean(checkIn || ticket?.status === TicketStatus.USED)
      };
    });

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      attendees
    };
  }

  /**
   * Recent scans feed for live operations dashboard.
   * Never exposes raw qrToken.
   */
  async getRecentScans(
    eventId: string,
    limit: number = 20,
    userId: string,
    userRole: UserRole
  ): Promise<any> {
    await this.assertCanManageEvent(eventId, userId, userRole);

    if (!Number.isSafeInteger(limit) || limit < 1) {
      throw new BadRequestException('limit must be a positive integer');
    }
    const safeLimit = Math.min(limit, 100);

    const checkIns = await this.prisma.checkIn.findMany({
      where: {
        ticket: {
          registration: {
            eventId
          }
        }
      },
      take: safeLimit,
      orderBy: {
        scannedAt: 'desc'
      },
      include: {
        scannedBy: {
          select: {
            id: true,
            name: true,
            email: true
          }
        },
        ticket: {
          include: {
            registration: {
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                    email: true,
                    profilePhoto: true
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
        }
      }
    });

    return checkIns.map((ci) => ({
      id: ci.id,
      scannedAt: ci.scannedAt,
      deviceInfo: ci.deviceInfo,
      sessionInfo: ci.sessionInfo,
      scannedBy: ci.scannedBy,
      ticket: {
        id: ci.ticket?.id,
        ticketNumber: ci.ticket?.ticketNumber,
        status: ci.ticket?.status,
        registrationNumber: ci.ticket?.registration?.registrationNumber,
        attendee: ci.ticket?.registration?.user,
        team: ci.ticket?.registration?.team
      }
    }));
  }
}
