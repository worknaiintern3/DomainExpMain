import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { SubscribePlanRequestSchema } from '@domainpulse/contracts';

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

  @Post('restore')
  @UseGuards(AccessTokenGuard)
  async restore(@Req() req: AuthenticatedRequest) {
    return this.billingService.restorePurchase(req.authPrincipal!.userId);
  }
}

