import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  CreateBillingPlanRequestSchema,
  UpdateBillingPaywallConfigRequestSchema,
  UpdateBillingPlanRequestSchema,
} from '@domainpulse/contracts';

import { AccessTokenGuard } from '../auth/http/access-token.guard';
import { PlatformRoles } from '../auth/platform-role/platform-roles.decorator';
import { PlatformRolesGuard } from '../auth/platform-role/platform-roles.guard';
import { BillingService } from './billing.service';

@Controller('admin/billing')
@UseGuards(AccessTokenGuard, PlatformRolesGuard)
@PlatformRoles('SUPER_ADMIN', 'ADMIN')
export class AdminBillingController {
  constructor(
    @Inject(BillingService)
    private readonly billingService: BillingService,
  ) {}

  @Get('plans')
  async getOverview() {
    return this.billingService.adminGetBillingOverview();
  }

  @Put('config')
  async updateConfig(@Body() body: unknown) {
    const parsed = UpdateBillingPaywallConfigRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message || 'Invalid paywall config payload',
      );
    }
    return this.billingService.adminUpdateConfig(parsed.data);
  }

  @Post('plans')
  async createPlan(@Body() body: unknown) {
    const parsed = CreateBillingPlanRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message || 'Invalid billing plan payload',
      );
    }
    return this.billingService.adminCreatePlan(parsed.data);
  }

  @Patch('plans/:id')
  async updatePlan(@Param('id') id: string, @Body() body: unknown) {
    const parsed = UpdateBillingPlanRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message || 'Invalid billing plan update payload',
      );
    }
    return this.billingService.adminUpdatePlan(id, parsed.data);
  }

  @Delete('plans/:id')
  async deletePlan(@Param('id') id: string) {
    return this.billingService.adminDeletePlan(id);
  }

  @Get('subscriptions')
  async listSubscriptions(@Query('limit') limit?: string) {
    const parsedLimit = limit ? Math.min(Math.max(Number(limit) || 50, 1), 200) : 50;
    return this.billingService.adminListSubscriptions(parsedLimit);
  }
}

