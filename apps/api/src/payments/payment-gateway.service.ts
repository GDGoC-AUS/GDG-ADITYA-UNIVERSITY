import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

export interface CreateOrderParams {
  orderId: string;
  amount: number;
  currency: string;
  customerId: string;
  customerEmail: string;
  customerPhone?: string;
  customerName: string;
  returnUrl?: string;
}

export interface GatewayOrderResult {
  orderId: string;
  paymentSessionId: string;
  orderStatus: string;
  raw?: any;
}

export interface GatewayVerificationResult {
  isSuccess: boolean;
  isFailed: boolean;
  paymentId?: string;
  status: string;
  raw?: any;
  failureReason?: string;
}

@Injectable()
export class PaymentGatewayService {
  private readonly logger = new Logger(PaymentGatewayService.name);

  private readonly appId?: string;
  private readonly secretKey?: string;
  private readonly apiVersion: string;
  private readonly env: string;
  private readonly webhookSecret?: string;
  private readonly baseUrl: string;

  constructor(private readonly configService: ConfigService) {
    this.appId = this.configService.get<string>('cashfree.appId');
    this.secretKey = this.configService.get<string>('cashfree.secretKey');
    this.apiVersion = this.configService.get<string>('cashfree.apiVersion', '2023-08-01');
    this.env = this.configService.get<string>('cashfree.env', 'TEST');
    this.webhookSecret = this.configService.get<string>('cashfree.webhookSecret') || this.secretKey;

    this.baseUrl =
      this.env.toUpperCase() === 'PROD' || this.env.toUpperCase() === 'PRODUCTION'
        ? 'https://api.cashfree.com/pg'
        : 'https://sandbox.cashfree.com/pg';
  }

  get isConfigured(): boolean {
    return Boolean(this.appId && this.secretKey);
  }

  get effectiveWebhookSecret(): string {
    return this.webhookSecret || this.secretKey || 'default-test-webhook-secret-key-32b!';
  }

  /**
   * Create an order with the payment gateway.
   */
  async createOrder(params: CreateOrderParams): Promise<GatewayOrderResult> {
    if (!this.isConfigured) {
      this.logger.warn(
        `Cashfree credentials not configured; generating simulated gateway order for ${params.orderId}`
      );
      return {
        orderId: params.orderId,
        paymentSessionId: `session_${params.orderId}_simulated`,
        orderStatus: 'ACTIVE',
        raw: { simulated: true }
      };
    }

    try {
      const response = await fetch(`${this.baseUrl}/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-client-id': this.appId!,
          'x-client-secret': this.secretKey!,
          'x-api-version': this.apiVersion
        },
        body: JSON.stringify({
          order_id: params.orderId,
          order_amount: params.amount,
          order_currency: params.currency,
          customer_details: {
            customer_id: params.customerId,
            customer_email: params.customerEmail,
            customer_phone: params.customerPhone || '9999999999',
            customer_name: params.customerName
          },
          order_meta: {
            return_url: params.returnUrl
          }
        })
      });

      if (!response.ok) {
        const errorBody = await response.text();
        this.logger.error(`Cashfree createOrder failed (${response.status}): ${errorBody}`);
        throw new BadRequestException('Failed to create payment gateway order');
      }

      const data = await response.json();
      return {
        orderId: data.order_id,
        paymentSessionId: data.payment_session_id,
        orderStatus: data.order_status,
        raw: data
      };
    } catch (err: any) {
      if (err instanceof BadRequestException) throw err;
      this.logger.error(`Exception communicating with Cashfree: ${err.message}`);
      throw new BadRequestException('Payment gateway service unavailable');
    }
  }

  /**
   * Fetch authoritative payment verification from the gateway.
   * NEVER trust client-provided payment status!
   */
  async verifyPayment(orderId: string): Promise<GatewayVerificationResult> {
    if (!this.isConfigured) {
      this.logger.warn(`Cashfree not configured; simulated verification for order ${orderId}`);
      // In test/dev simulation, check if orderId indicates failure or success
      const isFailedOrder = orderId.includes('fail') || orderId.includes('FAIL');
      return {
        isSuccess: !isFailedOrder,
        isFailed: isFailedOrder,
        paymentId: `pay_${orderId}_simulated`,
        status: isFailedOrder ? 'FAILED' : 'SUCCESS',
        failureReason: isFailedOrder ? 'Simulated payment failure' : undefined,
        raw: { simulated: true }
      };
    }

    try {
      const response = await fetch(`${this.baseUrl}/orders/${orderId}/payments`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'x-client-id': this.appId!,
          'x-client-secret': this.secretKey!,
          'x-api-version': this.apiVersion
        }
      });

      if (!response.ok) {
        const errText = await response.text();
        this.logger.error(`Cashfree verifyPayment failed (${response.status}): ${errText}`);
        return {
          isSuccess: false,
          isFailed: true,
          status: 'NOT_FOUND',
          failureReason: 'Order not found in payment gateway'
        };
      }

      const payments = await response.json();
      if (!Array.isArray(payments) || payments.length === 0) {
        return {
          isSuccess: false,
          isFailed: false,
          status: 'PENDING',
          failureReason: 'No payment transaction recorded yet'
        };
      }

      const successfulPayment = payments.find(
        (p: any) => p.payment_status === 'SUCCESS' || p.payment_status === 'PAID'
      );

      if (successfulPayment) {
        return {
          isSuccess: true,
          isFailed: false,
          paymentId: String(successfulPayment.cf_payment_id || successfulPayment.payment_id),
          status: 'SUCCESS',
          raw: successfulPayment
        };
      }

      const failedPayment = payments.find(
        (p: any) => p.payment_status === 'FAILED' || p.payment_status === 'USER_DROPPED'
      );

      if (failedPayment) {
        return {
          isSuccess: false,
          isFailed: true,
          paymentId: String(failedPayment.cf_payment_id || failedPayment.payment_id),
          status: 'FAILED',
          failureReason: failedPayment.payment_message || 'Payment transaction failed',
          raw: failedPayment
        };
      }

      return {
        isSuccess: false,
        isFailed: false,
        status: 'PENDING',
        raw: payments[0]
      };
    } catch (err: any) {
      this.logger.error(`Exception verifying Cashfree order ${orderId}: ${err.message}`);
      throw new BadRequestException('Unable to verify payment with gateway');
    }
  }

  /**
   * Verify Cashfree webhook signature using timingSafeEqual and replay protection.
   */
  verifyWebhookSignature(
    rawBody: string | Buffer,
    timestamp: string | number,
    signature: string
  ): { valid: boolean; reason?: string } {
    if (!signature || !timestamp) {
      return { valid: false, reason: 'Missing signature or timestamp' };
    }

    // 1. Replay attack protection: reject requests older or newer than 300 seconds (5 minutes)
    const tsNumber = typeof timestamp === 'string' ? Number(timestamp) : timestamp;
    if (isNaN(tsNumber)) {
      return { valid: false, reason: 'Invalid timestamp format' };
    }

    // Normalize seconds vs milliseconds
    const webhookTimeMs = tsNumber > 1e11 ? tsNumber : tsNumber * 1000;
    const nowMs = Date.now();
    const driftSeconds = Math.abs(nowMs - webhookTimeMs) / 1000;

    if (driftSeconds > 300) {
      return { valid: false, reason: `Timestamp expired (drift: ${Math.round(driftSeconds)}s)` };
    }

    // 2. Compute expected HMAC-SHA256 signature
    const bodyStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody);
    const payload = `${timestamp}${bodyStr}`;
    const secret = this.effectiveWebhookSecret;

    const hmac = crypto.createHmac('sha256', secret);
    hmac.update(payload);
    const expectedBase64 = hmac.digest('base64');

    // Also support hex encoding in case gateway variant passes hex
    const hmacHex = crypto.createHmac('sha256', secret);
    hmacHex.update(payload);
    const expectedHex = hmacHex.digest('hex');

    const cleanSignature = signature.trim();

    // Check Base64 signature
    if (Buffer.byteLength(cleanSignature) === Buffer.byteLength(expectedBase64)) {
      if (crypto.timingSafeEqual(Buffer.from(cleanSignature), Buffer.from(expectedBase64))) {
        return { valid: true };
      }
    }

    // Check Hex signature
    if (Buffer.byteLength(cleanSignature) === Buffer.byteLength(expectedHex)) {
      if (crypto.timingSafeEqual(Buffer.from(cleanSignature), Buffer.from(expectedHex))) {
        return { valid: true };
      }
    }

    return { valid: false, reason: 'Signature mismatch' };
  }
}
