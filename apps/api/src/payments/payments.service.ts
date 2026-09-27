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
import { PaymentGatewayService } from './payment-gateway.service';
import { TicketsService } from '../tickets/tickets.service';
import { EmailService } from '../auth/email.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { VerifyPaymentDto } from './dto/verify-payment.dto';
import {
  PaymentStatus,
  RegistrationStatus,
  TicketStatus,
  NotificationCategory
} from '@prisma/client';
import { UserRole } from '@gdg/types';
import * as crypto from 'crypto';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  // Allowed state machine transitions
  private readonly VALID_TRANSITIONS: Record<PaymentStatus, PaymentStatus[]> = {
    [PaymentStatus.CREATED]: [PaymentStatus.PAYMENT_PENDING, PaymentStatus.FAILED],
    [PaymentStatus.PAYMENT_PENDING]: [PaymentStatus.SUCCESS, PaymentStatus.FAILED],
    [PaymentStatus.SUCCESS]: [PaymentStatus.REFUND_PENDING, PaymentStatus.REFUNDED],
    [PaymentStatus.FAILED]: [PaymentStatus.PAYMENT_PENDING], // Allow retry on failed payment
    [PaymentStatus.REFUND_PENDING]: [PaymentStatus.REFUNDED, PaymentStatus.SUCCESS],
    [PaymentStatus.REFUNDED]: [] // Terminal
  };

  // Payment verification is participant-facing; never return the scanner credential.
  private safeTicket(ticket: any): any {
    if (!ticket) return ticket;
    const { qrToken: _credential, ...safe } = ticket;
    return safe;
  }

  constructor(
    private readonly prisma: PrismaService,
    private readonly gatewayService: PaymentGatewayService,
    private readonly ticketsService: TicketsService,
    private readonly emailService: EmailService,
    @Optional() private readonly notificationsService?: NotificationsService
  ) {}

  /**
   * Validate that a state machine transition is allowed.
   */
  private assertValidTransition(from: PaymentStatus, to: PaymentStatus): void {
    if (from === to) return; // No-op idempotent transition
    const allowed = this.VALID_TRANSITIONS[from];
    if (!allowed || !allowed.includes(to)) {
      throw new BadRequestException(`Invalid payment status transition from ${from} to ${to}`);
    }
  }

  /**
   * Initiates payment order creation with strict concurrency and duplicate protection.
   */
  async createOrder(dto: CreatePaymentDto, userId: string): Promise<any> {
    return this.prisma.$transaction(
      async (tx: any) => {
        // Concurrency lock for this registration
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`payment-reg:${dto.registrationId}`}))`;

        // 1. Check idempotency key if provided
        if (dto.idempotencyKey) {
          const existingByIdempotency = await tx.payment.findUnique({
            where: { idempotencyKey: dto.idempotencyKey }
          });
          if (existingByIdempotency) {
            if (existingByIdempotency.userId !== userId) {
              throw new ForbiddenException('Idempotency key belongs to another user');
            }
            this.logger.log(`Idempotent order request matched for key ${dto.idempotencyKey}`);
            return {
              payment: existingByIdempotency,
              orderId: existingByIdempotency.gatewayOrderId,
              idempotent: true
            };
          }
        }

        // 2. Fetch registration and check ownership
        const registration = await tx.registration.findUnique({
          where: { id: dto.registrationId },
          include: {
            event: true,
            user: { select: { id: true, name: true, email: true, phone: true } },
            payments: {
              orderBy: { createdAt: 'desc' }
            }
          }
        });

        if (!registration) {
          throw new NotFoundException('Registration not found');
        }

        if (registration.userId !== userId) {
          throw new ForbiddenException('You do not own this registration');
        }

        // 3. Duplicate payment protection: check if registration is already paid / confirmed
        const successfulPayment = registration.payments.find(
          (p: any) => p.status === PaymentStatus.SUCCESS
        );
        if (successfulPayment || registration.status === RegistrationStatus.CONFIRMED) {
          throw new ConflictException('This registration has already been paid and confirmed');
        }

        if (
          registration.status === RegistrationStatus.CANCELLED ||
          registration.status === RegistrationStatus.REJECTED
        ) {
          throw new BadRequestException(
            `Cannot initiate payment for a ${registration.status.toLowerCase()} registration`
          );
        }

        const fee = Number(registration.event.fee || 0);
        if (fee <= 0) {
          throw new BadRequestException('This event is free; no payment is required');
        }

        // 4. Check if an active pending payment order already exists
        const pendingPayment = registration.payments.find(
          (p: any) => p.status === PaymentStatus.PAYMENT_PENDING
        );

        if (pendingPayment && pendingPayment.gatewayOrderId) {
          // Re-use active pending order if created within the last 20 minutes
          const ageMs = Date.now() - new Date(pendingPayment.createdAt).getTime();
          if (ageMs < 20 * 60 * 1000) {
            return {
              payment: pendingPayment,
              orderId: pendingPayment.gatewayOrderId,
              amount: Number(pendingPayment.amount),
              currency: pendingPayment.currency
            };
          }
        }

        // 5. Create new gateway order
        const safePrefix = (registration.event.slug || 'EVT').substring(0, 8).toUpperCase();
        const randomSuffix = crypto.randomBytes(4).toString('hex');
        const gatewayOrderId = `ORDER_${safePrefix}_${Date.now()}_${randomSuffix}`;

        const gatewayResult = await this.gatewayService.createOrder({
          orderId: gatewayOrderId,
          amount: fee,
          currency: registration.event.currency || 'INR',
          customerId: userId,
          customerEmail: registration.user.email,
          customerPhone: registration.user.phone || undefined,
          customerName: registration.user.name
        });

        // 6. Record payment and event in database
        const payment = await tx.payment.create({
          data: {
            amount: fee,
            currency: registration.event.currency || 'INR',
            status: PaymentStatus.PAYMENT_PENDING,
            gateway: 'cashfree',
            gatewayOrderId: gatewayResult.orderId,
            idempotencyKey: dto.idempotencyKey || null,
            registrationId: registration.id,
            eventId: registration.eventId,
            userId,
            gatewayResponse: gatewayResult.raw || null
          }
        });

        await tx.paymentEvent.create({
          data: {
            paymentId: payment.id,
            fromStatus: null,
            toStatus: PaymentStatus.PAYMENT_PENDING,
            metadata: {
              gatewayOrderId: gatewayResult.orderId,
              session: gatewayResult.paymentSessionId
            }
          }
        });

        return {
          payment,
          orderId: gatewayResult.orderId,
          paymentSessionId: gatewayResult.paymentSessionId,
          amount: fee,
          currency: registration.event.currency || 'INR'
        };
      },
      {
        isolationLevel: 'Serializable' as unknown as never,
        timeout: 15000
      }
    );
  }

  /**
   * Authoritatively verifies a payment directly with the gateway.
   * Never trusts client input or client-sent success flags.
   */
  async verifyPayment(dto: VerifyPaymentDto, userId: string, userRole?: UserRole): Promise<any> {
    const payment = await this.prisma.payment.findFirst({
      where: { gatewayOrderId: dto.orderId },
      include: {
        registration: {
          include: {
            event: true,
            user: true
          }
        }
      }
    });

    if (!payment) {
      throw new NotFoundException('Payment order not found');
    }

    // Check authorization: buyer, admin, or event organizer
    const isOwner = payment.userId === userId;
    const isAdmin = userRole === UserRole.ADMIN;
    const isOrganizer = payment.registration?.event?.organizerId === userId;

    if (!isOwner && !isAdmin && !isOrganizer) {
      throw new ForbiddenException('You do not have permission to verify this payment');
    }

    // Idempotent shortcut: if already marked SUCCESS, return existing ticket and payment
    if (payment.status === PaymentStatus.SUCCESS) {
      const ticket = await this.prisma.ticket.findFirst({
        where: {
          registrationId: payment.registrationId,
          status: { not: TicketStatus.CANCELLED }
        }
      });
      return {
        success: true,
        alreadyProcessed: true,
        payment,
        ticket: this.safeTicket(ticket)
      };
    }

    // Query gateway directly for the authoritative status
    const verification = await this.gatewayService.verifyPayment(dto.orderId);

    return this.prisma.$transaction(
      async (tx: any) => {
        // Concurrency lock on this payment order
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`payment-order:${dto.orderId}`}))`;

        const freshPayment = await tx.payment.findUnique({
          where: { id: payment.id }
        });

        if (freshPayment.status === PaymentStatus.SUCCESS) {
          const ticket = await tx.ticket.findFirst({
            where: {
              registrationId: payment.registrationId,
              status: { not: TicketStatus.CANCELLED }
            }
          });
          return {
            success: true,
            alreadyProcessed: true,
            payment: freshPayment,
            ticket: this.safeTicket(ticket)
          };
        }

        if (verification.isSuccess) {
          this.assertValidTransition(freshPayment.status, PaymentStatus.SUCCESS);

          const updatedPayment = await tx.payment.update({
            where: { id: payment.id },
            data: {
              status: PaymentStatus.SUCCESS,
              gatewayPaymentId: verification.paymentId || dto.paymentId || null,
              gatewaySignature: dto.signature || null,
              gatewayResponse: verification.raw || freshPayment.gatewayResponse,
              paidAt: new Date()
            }
          });

          await tx.paymentEvent.create({
            data: {
              paymentId: payment.id,
              fromStatus: freshPayment.status,
              toStatus: PaymentStatus.SUCCESS,
              metadata: {
                verificationSource: 'api_verify',
                paymentId: verification.paymentId
              }
            }
          });

          // Confirm registration
          await tx.registration.update({
            where: { id: payment.registrationId },
            data: {
              status: RegistrationStatus.CONFIRMED,
              confirmedAt: new Date()
            }
          });

          // Issue ticket (duplicate-safe)
          const ticket = await this.ticketsService.issueTicket(
            payment.registrationId,
            payment.userId,
            tx
          );

          // Send confirmation email asynchronously (outside of transaction rollback)
          if (payment.registration?.user?.email) {
            void this.emailService
              .sendRegistrationConfirmation(
                payment.registration.user.email,
                payment.registration.user.name,
                payment.registration.event.title,
                payment.registration.registrationNumber || ''
              )
              .catch((err) =>
                this.logger.warn(`Failed to send confirmation email: ${err.message}`)
              );
          }

          if (this.notificationsService) {
            void this.notificationsService
              .send({
                userId: payment.userId,
                title: 'Payment Successful',
                message: `Payment of ${updatedPayment.amount} ${updatedPayment.currency} completed successfully.`,
                category: NotificationCategory.EVENTS,
                eventId: payment.registration?.eventId
              })
              .catch((err) =>
                this.logger.warn(`Failed to send payment notification: ${err.message}`)
              );
          }

          return {
            success: true,
            payment: updatedPayment,
            ticket: this.safeTicket(ticket)
          };
        } else if (verification.isFailed) {
          this.assertValidTransition(freshPayment.status, PaymentStatus.FAILED);

          const updatedPayment = await tx.payment.update({
            where: { id: payment.id },
            data: {
              status: PaymentStatus.FAILED,
              failureReason: verification.failureReason || 'Payment failed at gateway',
              gatewayResponse: verification.raw || freshPayment.gatewayResponse
            }
          });

          await tx.paymentEvent.create({
            data: {
              paymentId: payment.id,
              fromStatus: freshPayment.status,
              toStatus: PaymentStatus.FAILED,
              metadata: {
                failureReason: verification.failureReason
              }
            }
          });

          return {
            success: false,
            payment: updatedPayment,
            reason: verification.failureReason
          };
        }

        // Still pending
        return {
          success: false,
          pending: true,
          payment: freshPayment
        };
      },
      {
        isolationLevel: 'Serializable' as unknown as never,
        timeout: 15000
      }
    );
  }

  /**
   * Idempotent webhook handler with signature verification and replay protection.
   */
  async handleWebhook(
    rawBody: string | Buffer,
    headers: Record<string, string | string[] | undefined>
  ): Promise<{ status: string; processed: boolean; idempotent?: boolean }> {
    const signature =
      (headers['x-webhook-signature'] as string) || (headers['x-cf-signature'] as string) || '';
    const timestamp =
      (headers['x-webhook-timestamp'] as string) || (headers['x-cf-timestamp'] as string) || '';

    // 1. Verify signature and timestamp drift
    const verification = this.gatewayService.verifyWebhookSignature(rawBody, timestamp, signature);

    if (!verification.valid) {
      this.logger.warn(`Rejected webhook: ${verification.reason}`);
      throw new BadRequestException(`Webhook verification failed: ${verification.reason}`);
    }

    // 2. Parse payload
    let payload: any;
    try {
      const bodyStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody);
      payload = JSON.parse(bodyStr);
    } catch {
      throw new BadRequestException('Malformed webhook JSON payload');
    }

    const eventType = payload.type || payload.event || '';
    const orderData = payload.data?.order || payload.order || {};
    const paymentData = payload.data?.payment || payload.payment || {};
    const gatewayOrderId = orderData.order_id || payload.data?.order_id || payload.order_id;
    const gatewayPaymentId = String(
      paymentData.cf_payment_id || paymentData.payment_id || payload.payment_id || ''
    );
    const paymentStatus = paymentData.payment_status || payload.payment_status || '';

    if (!gatewayOrderId) {
      this.logger.warn('Webhook payload missing order_id; acknowledging without action');
      return { status: 'acknowledged_missing_order_id', processed: false };
    }

    return this.prisma.$transaction(
      async (tx: any) => {
        // Concurrency lock on this payment order
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`payment-order:${gatewayOrderId}`}))`;

        const payment = await tx.payment.findUnique({
          where: { gatewayOrderId },
          include: {
            registration: {
              include: {
                event: true,
                user: true
              }
            }
          }
        });

        if (!payment) {
          this.logger.warn(`Webhook order ${gatewayOrderId} not found in database`);
          return { status: 'order_not_found', processed: false };
        }

        const isSuccessEvent =
          eventType === 'PAYMENT_SUCCESS_WEBHOOK' ||
          eventType === 'ORDER_PAID' ||
          paymentStatus === 'SUCCESS';

        const isFailureEvent =
          eventType === 'PAYMENT_FAILED_WEBHOOK' ||
          eventType === 'PAYMENT_USER_DROPPED_WEBHOOK' ||
          paymentStatus === 'FAILED' ||
          paymentStatus === 'USER_DROPPED';

        // 3. Idempotent check
        if (isSuccessEvent && payment.status === PaymentStatus.SUCCESS) {
          this.logger.log(`Webhook for order ${gatewayOrderId} already processed (idempotent)`);
          return { status: 'already_processed', processed: true, idempotent: true };
        }

        if (isFailureEvent && payment.status === PaymentStatus.FAILED) {
          return { status: 'already_processed', processed: true, idempotent: true };
        }

        if (isSuccessEvent) {
          this.assertValidTransition(payment.status, PaymentStatus.SUCCESS);

          await tx.payment.update({
            where: { id: payment.id },
            data: {
              status: PaymentStatus.SUCCESS,
              gatewayPaymentId: gatewayPaymentId || payment.gatewayPaymentId,
              gatewayResponse: payload,
              paidAt: new Date()
            }
          });

          await tx.paymentEvent.create({
            data: {
              paymentId: payment.id,
              fromStatus: payment.status,
              toStatus: PaymentStatus.SUCCESS,
              metadata: {
                eventType,
                webhookTimestamp: timestamp,
                gatewayPaymentId
              }
            }
          });

          await tx.registration.update({
            where: { id: payment.registrationId },
            data: {
              status: RegistrationStatus.CONFIRMED,
              confirmedAt: new Date()
            }
          });

          await this.ticketsService.issueTicket(payment.registrationId, payment.userId, tx);

          if (payment.registration?.user?.email) {
            void this.emailService
              .sendRegistrationConfirmation(
                payment.registration.user.email,
                payment.registration.user.name,
                payment.registration.event.title,
                payment.registration.registrationNumber || ''
              )
              .catch(() => undefined);
          }

          this.logger.log(`Webhook successfully processed order ${gatewayOrderId}`);
          return { status: 'success', processed: true };
        } else if (isFailureEvent) {
          this.assertValidTransition(payment.status, PaymentStatus.FAILED);

          await tx.payment.update({
            where: { id: payment.id },
            data: {
              status: PaymentStatus.FAILED,
              failureReason: paymentData.payment_message || 'Payment failed (webhook)',
              gatewayResponse: payload
            }
          });

          await tx.paymentEvent.create({
            data: {
              paymentId: payment.id,
              fromStatus: payment.status,
              toStatus: PaymentStatus.FAILED,
              metadata: {
                eventType,
                reason: paymentData.payment_message
              }
            }
          });

          return { status: 'failed', processed: true };
        }

        return { status: 'unhandled_event', processed: false };
      },
      {
        isolationLevel: 'Serializable' as unknown as never,
        timeout: 15000
      }
    );
  }

  /**
   * Retrieve all payments for an event (Admin / Event Organizer only).
   */
  async findByEvent(eventId: string, userId: string, userRole: UserRole): Promise<any[]> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: { id: true, organizerId: true }
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    if (userRole !== UserRole.ADMIN && event.organizerId !== userId) {
      throw new ForbiddenException('You do not have permission to view payments for this event');
    }

    return this.prisma.payment.findMany({
      where: { eventId },
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true
          }
        },
        registration: {
          select: {
            id: true,
            registrationNumber: true,
            status: true
          }
        },
        events: {
          orderBy: { occurredAt: 'asc' }
        }
      }
    });
  }

  /**
   * Retrieve single payment by ID with authorization.
   */
  async findOne(id: string, userId: string, userRole: UserRole): Promise<any> {
    const payment = await this.prisma.payment.findUnique({
      where: { id },
      include: {
        event: {
          select: {
            id: true,
            title: true,
            organizerId: true
          }
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true
          }
        },
        registration: {
          select: {
            id: true,
            registrationNumber: true,
            status: true
          }
        },
        events: {
          orderBy: { occurredAt: 'asc' }
        }
      }
    });

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    const isOwner = payment.userId === userId;
    const isAdmin = userRole === UserRole.ADMIN;
    const isOrganizer = payment.event?.organizerId === userId;

    if (!isOwner && !isAdmin && !isOrganizer) {
      throw new ForbiddenException('You do not have permission to view this payment');
    }

    return payment;
  }

  /**
   * Process refund for a payment (Admin / Event Organizer only).
   */
  async refundPayment(
    paymentId: string,
    reason: string = 'Requested by admin/organizer',
    userId: string,
    userRole: UserRole
  ): Promise<any> {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        event: {
          select: { id: true, organizerId: true }
        }
      }
    });

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    if (userRole !== UserRole.ADMIN && payment.event?.organizerId !== userId) {
      throw new ForbiddenException('You do not have permission to refund this payment');
    }

    if (payment.status !== PaymentStatus.SUCCESS) {
      throw new BadRequestException(
        `Cannot refund payment in status ${payment.status}. Only successful payments can be refunded.`
      );
    }

    return this.prisma.$transaction(
      async (tx: any) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`payment-order:${payment.gatewayOrderId || payment.id}`}))`;

        this.assertValidTransition(payment.status, PaymentStatus.REFUNDED);

        const refundId = `REF_${Date.now()}_${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

        const updatedPayment = await tx.payment.update({
          where: { id: paymentId },
          data: {
            status: PaymentStatus.REFUNDED,
            refundId,
            refundedAt: new Date(),
            failureReason: reason
          }
        });

        await tx.paymentEvent.create({
          data: {
            paymentId: payment.id,
            fromStatus: payment.status,
            toStatus: PaymentStatus.REFUNDED,
            metadata: {
              refundId,
              reason,
              initiatedBy: userId
            }
          }
        });

        // Cancel registration upon refund
        await tx.registration.update({
          where: { id: payment.registrationId },
          data: {
            status: RegistrationStatus.CANCELLED,
            cancelledAt: new Date()
          }
        });

        // Cancel issued ticket
        await this.ticketsService.cancelTicketByRegistration(payment.registrationId, tx);

        this.logger.log(`Refund processed for payment ${paymentId} (refundId: ${refundId})`);
        return updatedPayment;
      },
      {
        isolationLevel: 'Serializable' as unknown as never,
        timeout: 15000
      }
    );
  }
}
