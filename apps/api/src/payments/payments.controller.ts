import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  UseGuards,
  Req,
  HttpCode,
  HttpStatus
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { UserRole } from '@gdg/types';
import { PaymentsService } from './payments.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { VerifyPaymentDto } from './dto/verify-payment.dto';
import { RefundPaymentDto } from './dto/refund-payment.dto';

@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  /**
   * Initiate a payment order for a registration.
   */
  @Post('create-order')
  @UseGuards(AuthGuard)
  async createOrder(@Body() dto: CreatePaymentDto, @CurrentUser('id') userId: string) {
    return this.paymentsService.createOrder(dto, userId);
  }

  /**
   * Verify payment status directly with the gateway.
   */
  @Post('verify')
  @UseGuards(AuthGuard)
  async verifyPayment(
    @Body() dto: VerifyPaymentDto,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.paymentsService.verifyPayment(dto, userId, userRole);
  }

  /**
   * Webhook endpoint called by payment gateway (Cashfree).
   * Unauthenticated via JWT — verified cryptographically using HMAC signatures.
   */
  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  async handleWebhook(@Req() req: any) {
    const rawBody =
      req.rawBody || (typeof req.body === 'string' ? req.body : JSON.stringify(req.body));
    return this.paymentsService.handleWebhook(rawBody, req.headers || {});
  }

  /**
   * Retrieve all payments for an event (Admin / Event Organizer).
   */
  @Get('event/:eventId')
  @UseGuards(AuthGuard)
  async getPaymentsByEvent(
    @Param('eventId') eventId: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.paymentsService.findByEvent(eventId, userId, userRole);
  }

  /**
   * Retrieve a single payment record by ID.
   */
  @Get(':id')
  @UseGuards(AuthGuard)
  async getPaymentById(
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.paymentsService.findOne(id, userId, userRole);
  }

  /**
   * Process refund for a payment (Admin / Event Organizer).
   */
  @Post(':id/refund')
  @UseGuards(AuthGuard)
  async refundPayment(
    @Param('id') id: string,
    @Body() dto: RefundPaymentDto,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') userRole: UserRole
  ) {
    return this.paymentsService.refundPayment(id, dto.reason, userId, userRole);
  }
}
