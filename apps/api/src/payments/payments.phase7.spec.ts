import { Test } from '@nestjs/testing';
import { PaymentsService } from './payments.service';
import { PaymentGatewayService } from './payment-gateway.service';
import { TicketsService } from '../tickets/tickets.service';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../auth/email.service';
import { ConfigService } from '@nestjs/config';
import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { PaymentStatus, RegistrationStatus, TicketStatus } from '@prisma/client';
import { UserRole } from '@gdg/types';
import * as crypto from 'crypto';

describe('Payments & Ticketing Phase 7 End-to-End Suite', () => {
  let paymentsService: PaymentsService;
  let ticketsService: TicketsService;
  let prisma: any;
  const webhookSecret = 'test-secret-key-phase7-gdg-123456';

  beforeEach(async () => {
    prisma = {
      $transaction: jest.fn().mockImplementation((fn: any) => fn(prisma)),
      $executeRaw: jest.fn().mockResolvedValue(1),
      payment: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn()
      },
      paymentEvent: {
        create: jest.fn()
      },
      registration: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn()
      },
      ticket: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn()
      },
      event: {
        findUnique: jest.fn()
      },
      user: {
        findUnique: jest.fn()
      }
    };

    const mockConfigService = {
      get: jest.fn((key: string, defaultValue?: any) => {
        if (key === 'cashfree.webhookSecret') {
          return webhookSecret;
        }
        if (key === 'cashfree.env') return 'TEST';
        if (key === 'cashfree.apiVersion') return '2023-08-01';
        return defaultValue;
      })
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        PaymentsService,
        TicketsService,
        PaymentGatewayService,
        { provide: PrismaService, useValue: prisma },
        { provide: ConfigService, useValue: mockConfigService },
        {
          provide: EmailService,
          useValue: { sendRegistrationConfirmation: jest.fn().mockResolvedValue(undefined) }
        }
      ]
    }).compile();

    paymentsService = moduleRef.get<PaymentsService>(PaymentsService);
    ticketsService = moduleRef.get<TicketsService>(TicketsService);
  });

  describe('1. Payment Creation', () => {
    it('should successfully create a pending payment order for a valid registration', async () => {
      prisma.registration.findUnique.mockResolvedValue({
        id: 'reg-1',
        userId: 'user-1',
        status: RegistrationStatus.PENDING,
        registrationNumber: 'REG-001',
        event: { id: 'evt-1', fee: '500.00', currency: 'INR', slug: 'hackathon' },
        user: { id: 'user-1', name: 'John Doe', email: 'john@example.com' },
        payments: []
      });

      prisma.payment.create.mockImplementation(({ data }: any) => ({
        id: 'pay-1',
        ...data
      }));

      const result = await paymentsService.createOrder({ registrationId: 'reg-1' }, 'user-1');

      expect(result).toBeDefined();
      expect(result.orderId).toContain('ORDER_HACKATHO');
      expect(result.amount).toBe(500);
      expect(prisma.payment.create).toHaveBeenCalled();
      expect(prisma.paymentEvent.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            toStatus: PaymentStatus.PAYMENT_PENDING
          })
        })
      );
    });

    it('should reject payment creation when event has no fee (free event)', async () => {
      prisma.registration.findUnique.mockResolvedValue({
        id: 'reg-free',
        userId: 'user-1',
        status: RegistrationStatus.PENDING,
        event: { id: 'evt-free', fee: 0, currency: 'INR' },
        user: { id: 'user-1', name: 'Jane' },
        payments: []
      });

      await expect(
        paymentsService.createOrder({ registrationId: 'reg-free' }, 'user-1')
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject payment creation when registration does not belong to caller', async () => {
      prisma.registration.findUnique.mockResolvedValue({
        id: 'reg-other',
        userId: 'user-other',
        status: RegistrationStatus.PENDING,
        event: { id: 'evt-1', fee: 100 },
        user: { id: 'user-other' },
        payments: []
      });

      await expect(
        paymentsService.createOrder({ registrationId: 'reg-other' }, 'user-attacker')
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('2. Unauthorized Payment Access', () => {
    it('should forbid unauthorized user from verifying a payment order', async () => {
      prisma.payment.findFirst.mockResolvedValue({
        id: 'pay-1',
        gatewayOrderId: 'order-123',
        userId: 'user-victim',
        status: PaymentStatus.PAYMENT_PENDING,
        registration: {
          event: { organizerId: 'organizer-1' }
        }
      });

      await expect(
        paymentsService.verifyPayment(
          { orderId: 'order-123' },
          'user-attacker',
          UserRole.PARTICIPANT
        )
      ).rejects.toThrow(ForbiddenException);
    });

    it('should forbid non-organizer from viewing event payments', async () => {
      prisma.event.findUnique.mockResolvedValue({
        id: 'evt-1',
        organizerId: 'organizer-owner'
      });

      await expect(
        paymentsService.findByEvent('evt-1', 'attacker-user', UserRole.PARTICIPANT)
      ).rejects.toThrow(ForbiddenException);
    });

    it('should forbid unauthorized user from refunding a payment', async () => {
      prisma.payment.findUnique.mockResolvedValue({
        id: 'pay-1',
        status: PaymentStatus.SUCCESS,
        event: { organizerId: 'organizer-owner' }
      });

      await expect(
        paymentsService.refundPayment('pay-1', 'reason', 'regular-user', UserRole.PARTICIPANT)
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('3. Duplicate Payment Protection', () => {
    it('should reject creating a payment if registration already has a SUCCESS payment', async () => {
      prisma.registration.findUnique.mockResolvedValue({
        id: 'reg-1',
        userId: 'user-1',
        status: RegistrationStatus.CONFIRMED,
        event: { id: 'evt-1', fee: 500 },
        user: { id: 'user-1' },
        payments: [{ id: 'pay-done', status: PaymentStatus.SUCCESS }]
      });

      await expect(
        paymentsService.createOrder({ registrationId: 'reg-1' }, 'user-1')
      ).rejects.toThrow(ConflictException);
    });

    it('should return existing order when same idempotency key is submitted', async () => {
      const existingPayment = {
        id: 'pay-idem',
        gatewayOrderId: 'order-idem-1',
        idempotencyKey: 'idem-key-1',
        userId: 'user-1',
        status: PaymentStatus.PAYMENT_PENDING
      };

      prisma.payment.findUnique.mockResolvedValue(existingPayment);

      const result = await paymentsService.createOrder(
        { registrationId: 'reg-1', idempotencyKey: 'idem-key-1' },
        'user-1'
      );

      expect(result.idempotent).toBe(true);
      expect(result.orderId).toBe('order-idem-1');
      expect(prisma.payment.create).not.toHaveBeenCalled();
    });
  });

  describe('4. Secure Payment Verification', () => {
    it('should transition payment to SUCCESS, confirm registration, and issue ticket when gateway verifies payment', async () => {
      prisma.payment.findFirst.mockResolvedValue({
        id: 'pay-1',
        gatewayOrderId: 'order-success-1',
        userId: 'user-1',
        registrationId: 'reg-1',
        status: PaymentStatus.PAYMENT_PENDING,
        registration: {
          id: 'reg-1',
          event: { id: 'evt-1', title: 'Tech Summit', slug: 'tech' },
          user: { id: 'user-1', email: 'user@example.com', name: 'User' }
        }
      });

      prisma.payment.findUnique.mockResolvedValue({
        id: 'pay-1',
        gatewayOrderId: 'order-success-1',
        status: PaymentStatus.PAYMENT_PENDING,
        registrationId: 'reg-1',
        userId: 'user-1',
        registration: {
          id: 'reg-1',
          event: { id: 'evt-1', title: 'Tech Summit', slug: 'tech' },
          user: { id: 'user-1', email: 'user@example.com', name: 'User' }
        }
      });

      prisma.registration.findUnique.mockResolvedValue({
        id: 'reg-1',
        event: { id: 'evt-1', slug: 'tech', title: 'Tech Summit' }
      });

      prisma.payment.update.mockResolvedValue({
        id: 'pay-1',
        status: PaymentStatus.SUCCESS
      });

      prisma.registration.update.mockResolvedValue({
        id: 'reg-1',
        status: RegistrationStatus.CONFIRMED
      });

      prisma.ticket.findFirst.mockResolvedValue(null);
      prisma.ticket.create.mockResolvedValue({
        id: 'tkt-1',
        ticketNumber: 'TKT-TECH-12345',
        qrToken: 'qr-token-abc',
        status: TicketStatus.ACTIVE
      });

      const result = await paymentsService.verifyPayment({ orderId: 'order-success-1' }, 'user-1');

      expect(result.success).toBe(true);
      expect(prisma.payment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: PaymentStatus.SUCCESS })
        })
      );
      expect(prisma.registration.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: RegistrationStatus.CONFIRMED })
        })
      );
      expect(result.ticket).toBeDefined();
      expect(result.ticket.qrToken).toBeUndefined();
    });

    it('should return alreadyProcessed idempotently if payment is already marked SUCCESS', async () => {
      prisma.payment.findFirst.mockResolvedValue({
        id: 'pay-done',
        gatewayOrderId: 'order-done',
        userId: 'user-1',
        status: PaymentStatus.SUCCESS,
        registrationId: 'reg-1'
      });

      prisma.ticket.findFirst.mockResolvedValue({
        id: 'tkt-existing',
        ticketNumber: 'TKT-EXISTING',
        qrToken: 'secret-credential'
      });

      const result = await paymentsService.verifyPayment({ orderId: 'order-done' }, 'user-1');

      expect(result.alreadyProcessed).toBe(true);
      expect(result.success).toBe(true);
      expect(result.ticket.qrToken).toBeUndefined();
      expect(prisma.payment.update).not.toHaveBeenCalled();
    });
  });

  describe('5. Webhook Security & Idempotency', () => {
    function generateValidSignature(payload: string, timestamp: number, secret: string) {
      const hmac = crypto.createHmac('sha256', secret);
      hmac.update(`${timestamp}${payload}`);
      return hmac.digest('base64');
    }

    it('should reject webhook with invalid signature', async () => {
      const payload = JSON.stringify({ event: 'PAYMENT_SUCCESS_WEBHOOK' });
      const timestamp = Math.floor(Date.now() / 1000);

      await expect(
        paymentsService.handleWebhook(payload, {
          'x-webhook-signature': 'invalid-signature-value',
          'x-webhook-timestamp': String(timestamp)
        })
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject replayed webhook with expired timestamp (> 300s drift)', async () => {
      const payload = JSON.stringify({ event: 'PAYMENT_SUCCESS_WEBHOOK' });
      // 10 minutes ago
      const expiredTimestamp = Math.floor((Date.now() - 600_000) / 1000);
      const signature = generateValidSignature(payload, expiredTimestamp, webhookSecret);

      await expect(
        paymentsService.handleWebhook(payload, {
          'x-webhook-signature': signature,
          'x-webhook-timestamp': String(expiredTimestamp)
        })
      ).rejects.toThrow(BadRequestException);
    });

    it('should successfully process a valid signature webhook and issue ticket', async () => {
      const timestamp = Math.floor(Date.now() / 1000);
      const payloadObj = {
        type: 'PAYMENT_SUCCESS_WEBHOOK',
        data: {
          order: { order_id: 'ORDER_WH_1' },
          payment: { cf_payment_id: 'CF_PAY_1', payment_status: 'SUCCESS' }
        }
      };
      const rawPayload = JSON.stringify(payloadObj);
      const signature = generateValidSignature(rawPayload, timestamp, webhookSecret);

      prisma.payment.findUnique.mockResolvedValue({
        id: 'pay-wh-1',
        gatewayOrderId: 'ORDER_WH_1',
        status: PaymentStatus.PAYMENT_PENDING,
        registrationId: 'reg-wh-1',
        userId: 'user-wh',
        registration: {
          id: 'reg-wh-1',
          event: { id: 'evt-1', slug: 'gdg', title: 'GDG Event' },
          user: { email: 'test@example.com', name: 'Test' }
        }
      });

      prisma.registration.findUnique.mockResolvedValue({
        id: 'reg-wh-1',
        event: { id: 'evt-1', slug: 'gdg', title: 'GDG Event' }
      });
      prisma.payment.update.mockResolvedValue({ id: 'pay-wh-1', status: PaymentStatus.SUCCESS });
      prisma.registration.update.mockResolvedValue({
        id: 'reg-wh-1',
        status: RegistrationStatus.CONFIRMED
      });
      prisma.ticket.findFirst.mockResolvedValue(null);
      prisma.ticket.create.mockResolvedValue({
        id: 'tkt-wh-1',
        ticketNumber: 'TKT-GDG-WH',
        status: TicketStatus.ACTIVE
      });

      const result = await paymentsService.handleWebhook(rawPayload, {
        'x-webhook-signature': signature,
        'x-webhook-timestamp': String(timestamp)
      });

      expect(result.processed).toBe(true);
      expect(result.status).toBe('success');
      expect(prisma.payment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: PaymentStatus.SUCCESS })
        })
      );
    });

    it('should handle duplicate webhook idempotently without duplicate side-effects', async () => {
      const timestamp = Math.floor(Date.now() / 1000);
      const payloadObj = {
        type: 'PAYMENT_SUCCESS_WEBHOOK',
        data: {
          order: { order_id: 'ORDER_WH_DUP' },
          payment: { payment_status: 'SUCCESS' }
        }
      };
      const rawPayload = JSON.stringify(payloadObj);
      const signature = generateValidSignature(rawPayload, timestamp, webhookSecret);

      prisma.payment.findUnique.mockResolvedValue({
        id: 'pay-wh-dup',
        gatewayOrderId: 'ORDER_WH_DUP',
        status: PaymentStatus.SUCCESS // Already success!
      });

      const result = await paymentsService.handleWebhook(rawPayload, {
        'x-webhook-signature': signature,
        'x-webhook-timestamp': String(timestamp)
      });

      expect(result.idempotent).toBe(true);
      expect(prisma.payment.update).not.toHaveBeenCalled();
      expect(prisma.registration.update).not.toHaveBeenCalled();
    });
  });

  describe('6. Ticket Issuance & Duplicate Prevention', () => {
    it('should generate an active ticket with secure qrToken and formatted number', async () => {
      prisma.ticket.findFirst.mockResolvedValue(null);
      prisma.registration.findUnique.mockResolvedValue({
        id: 'reg-ticket-1',
        userId: 'user-1',
        event: { id: 'evt-1', slug: 'ai-summit' }
      });
      prisma.ticket.create.mockImplementation(({ data }: any) => ({
        id: 'tkt-new',
        ...data
      }));

      const ticket = await ticketsService.issueTicket('reg-ticket-1', 'user-1');

      expect(ticket).toBeDefined();
      expect(ticket.ticketNumber).toMatch(/^TKT-AI-SUM-[A-Z0-9]+-[A-F0-9]+$/);
      expect(ticket.qrToken).toBeDefined();
      expect(ticket.qrToken.length).toBe(64); // 32 bytes hex
      expect(ticket.status).toBe(TicketStatus.ACTIVE);
    });

    it('should return existing ticket and NOT create a new one on duplicate call (duplicate ticket prevention)', async () => {
      const existing = {
        id: 'tkt-existing',
        ticketNumber: 'TKT-ORIGINAL-01',
        status: TicketStatus.ACTIVE
      };
      prisma.ticket.findFirst.mockResolvedValue(existing);

      const ticket = await ticketsService.issueTicket('reg-ticket-1', 'user-1');

      expect(ticket).toBe(existing);
      expect(prisma.ticket.create).not.toHaveBeenCalled();
    });

    it('should prevent cross-user ticket access', async () => {
      prisma.ticket.findUnique.mockResolvedValue({
        id: 'tkt-1',
        userId: 'user-owner',
        registration: {
          event: { organizerId: 'organizer-1' }
        }
      });

      await expect(
        ticketsService.findOne('tkt-1', 'attacker-user', UserRole.PARTICIPANT)
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('7. Failed Payment & Refund Handling', () => {
    it('should transition payment to FAILED when payment verification fails', async () => {
      prisma.payment.findFirst.mockResolvedValue({
        id: 'pay-fail',
        gatewayOrderId: 'order-fail-test',
        userId: 'user-1',
        status: PaymentStatus.PAYMENT_PENDING
      });

      prisma.payment.findUnique.mockResolvedValue({
        id: 'pay-fail',
        gatewayOrderId: 'order-fail-test',
        status: PaymentStatus.PAYMENT_PENDING,
        registrationId: 'reg-fail'
      });

      prisma.payment.update.mockResolvedValue({
        id: 'pay-fail',
        status: PaymentStatus.FAILED
      });

      const result = await paymentsService.verifyPayment({ orderId: 'order-fail-test' }, 'user-1');

      expect(result.success).toBe(false);
      expect(prisma.payment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: PaymentStatus.FAILED })
        })
      );
    });

    it('should successfully process a refund, cancel registration, and cancel tickets', async () => {
      prisma.payment.findUnique.mockResolvedValue({
        id: 'pay-refund-1',
        status: PaymentStatus.SUCCESS,
        registrationId: 'reg-ref-1',
        event: { organizerId: 'organizer-1' }
      });

      prisma.payment.update.mockResolvedValue({
        id: 'pay-refund-1',
        status: PaymentStatus.REFUNDED
      });

      const result = await paymentsService.refundPayment(
        'pay-refund-1',
        'User requested refund',
        'organizer-1',
        UserRole.ORGANIZER
      );

      expect(result.status).toBe(PaymentStatus.REFUNDED);
      expect(prisma.registration.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'reg-ref-1' },
          data: expect.objectContaining({ status: RegistrationStatus.CANCELLED })
        })
      );
      expect(prisma.ticket.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ registrationId: 'reg-ref-1' }),
          data: expect.objectContaining({ status: TicketStatus.CANCELLED })
        })
      );
    });
  });
});
