import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  CreateRazorpayOrderRequestSchema,
  SubscribePlanRequestSchema,
  VerifyRazorpayPaymentRequestSchema,
} from '@domainpulse/contracts';
import type { FastifyReply } from 'fastify';

import { AccessTokenGuard } from '../auth/http/access-token.guard';
import type { AuthenticatedRequest } from '../auth/http/auth-request';
import { BillingService } from './billing.service';

@Controller('billing')
export class BillingPlansController {
  constructor(
    @Inject(BillingService)
    private readonly billingService: BillingService,
  ) {}

  @Get('plans')
  async getPublicPlans() {
    return this.billingService.getPublicPaywall(true);
  }

  @Get('me')
  @UseGuards(AccessTokenGuard)
  async getMyBillingState(@Req() req: AuthenticatedRequest) {
    return this.billingService.getUserBillingState(req.authPrincipal!.userId);
  }

  @Post('free-trial/renew')
  @UseGuards(AccessTokenGuard)
  async renewFreeTrial(@Req() req: AuthenticatedRequest) {
    return this.billingService.renewFreeTrial(req.authPrincipal!.userId);
  }

  @Post('free-trial/record-lookup')
  @UseGuards(AccessTokenGuard)
  async recordFreeTrialDomainLookup(
    @Body() body: { domainName?: string },
    @Req() req: AuthenticatedRequest,
  ) {
    return this.billingService.recordFreeTrialDomainLookup(
      req.authPrincipal!.userId,
      typeof body?.domainName === 'string' ? body.domainName : '',
    );
  }

  @Post('subscribe')
  @UseGuards(AccessTokenGuard)
  async subscribe(
    @Body() body: unknown,
    @Req() req: AuthenticatedRequest,
  ) {
    const parsed = SubscribePlanRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message || 'Invalid subscription request',
      );
    }
    return this.billingService.subscribeToPlan(req.authPrincipal!.userId, parsed.data);
  }

  @Post('razorpay/order')
  @UseGuards(AccessTokenGuard)
  async createRazorpayOrder(
    @Body() body: unknown,
    @Req() req: AuthenticatedRequest,
  ) {
    const parsed = CreateRazorpayOrderRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message || 'Invalid Razorpay order request',
      );
    }
    return this.billingService.createRazorpayOrder(
      req.authPrincipal!.userId,
      parsed.data,
    );
  }

  @Post('razorpay/verify')
  @UseGuards(AccessTokenGuard)
  async verifyRazorpayPayment(
    @Body() body: unknown,
    @Req() req: AuthenticatedRequest,
  ) {
    const parsed = VerifyRazorpayPaymentRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message || 'Invalid Razorpay verification payload',
      );
    }
    return this.billingService.verifyRazorpayPayment(
      parsed.data,
      req.authPrincipal!.userId,
    );
  }

  @Get('razorpay/order-status/:orderId')
  @UseGuards(AccessTokenGuard)
  async getRazorpayOrderStatus(
    @Param('orderId') orderId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.billingService.getRazorpayOrderStatus(
      req.authPrincipal!.userId,
      orderId,
    );
  }

  @Get('razorpay/checkout-page')
  async getMobileCheckoutPage(
    @Query('orderId') orderId: string,
    @Query('token') token: string,
    @Query('redirectUrl') redirectUrl: string | undefined,
    @Res() reply: FastifyReply,
  ) {
    if (!orderId || !token) {
      throw new BadRequestException('orderId and token are required.');
    }
    const html = await this.billingService.renderMobileRazorpayCheckoutHtml(
      orderId,
      token,
      redirectUrl,
    );
    reply.type('text/html; charset=utf-8').send(html);
  }

  @Post('razorpay/complete-browser')
  async completeBrowserCheckout(@Body() body: unknown) {
    const record =
      body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    const checkoutToken =
      typeof record.checkoutToken === 'string' ? record.checkoutToken : '';
    const parsed = VerifyRazorpayPaymentRequestSchema.safeParse(body);
    if (!checkoutToken || !parsed.success) {
      throw new BadRequestException('Invalid Razorpay browser verification payload.');
    }
    return this.billingService.verifyRazorpayBrowserCallback(
      parsed.data.razorpay_order_id,
      checkoutToken,
      parsed.data,
    );
  }

  @Post('restore')
  @UseGuards(AccessTokenGuard)
  async restore(@Req() req: AuthenticatedRequest) {
    return this.billingService.restorePurchase(req.authPrincipal!.userId);
  }
}
