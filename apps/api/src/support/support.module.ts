import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { PlatformRolesGuard } from '../auth/platform-role/platform-roles.guard';
import { AdminSupportController } from './admin-support.controller';
import { SupportEmailService } from './support-email.service';
import { SupportController } from './support.controller';
import { SupportService } from './support.service';

@Module({
  imports: [AuthModule],
  controllers: [SupportController, AdminSupportController],
  providers: [SupportService, SupportEmailService, PlatformRolesGuard],
  exports: [SupportService],
})
export class SupportModule {}

