import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PlatformRolesGuard } from '../auth/platform-role/platform-roles.guard';
import { DatabaseModule } from '../database/database.module';
import { GooglePlayModule } from '../google-play/google-play.module';
import { AdminBillingController } from './admin-billing.controller';
import { BillingPlansController } from './billing-plans.controller';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';

@Module({
  imports: [DatabaseModule, AuthModule, GooglePlayModule],
  controllers: [BillingController, BillingPlansController, AdminBillingController],
  providers: [BillingService, PlatformRolesGuard],
  exports: [BillingService],
})
export class BillingModule {}
