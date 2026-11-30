import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  SupportTicketStatusSchema,
  UpdateSupportTicketRequestSchema,
} from '@domainpulse/contracts';

import { AccessTokenGuard } from '../auth/http/access-token.guard';
import type { AuthenticatedRequest } from '../auth/http/auth-request';
import { PlatformRoles } from '../auth/platform-role/platform-roles.decorator';
import { PlatformRolesGuard } from '../auth/platform-role/platform-roles.guard';
import { SupportService } from './support.service';

@Controller('admin/support')
@UseGuards(AccessTokenGuard, PlatformRolesGuard)
@PlatformRoles('SUPER_ADMIN', 'ADMIN')
export class AdminSupportController {
  constructor(
    @Inject(SupportService)
    private readonly supportService: SupportService,
  ) {}

  @Get('tickets')
  async listTickets(@Query('status') status?: string) {
    let validStatus;
    if (status && status !== 'all') {
      const parsed = SupportTicketStatusSchema.safeParse(status);
      if (!parsed.success) {
        throw new BadRequestException('Invalid ticket status filter');
      }
      validStatus = parsed.data;
    }
    return this.supportService.listAllTickets(validStatus);
  }

  @Patch('tickets/:id')
  async updateTicket(
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: AuthenticatedRequest,
  ) {
    const parsed = UpdateSupportTicketRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message || 'Invalid ticket update payload',
      );
    }
    return this.supportService.updateTicket(
      id,
      parsed.data,
      req.authPrincipal?.userId,
    );
  }

  @Get('notifications')
  async listNotifications(@Query('limit') limit?: string) {
    const parsedLimit = limit ? Math.min(Math.max(Number(limit) || 30, 1), 100) : 30;
    return this.supportService.listAdminNotifications(parsedLimit);
  }

  @Patch('notifications/:id/read')
  async markRead(@Param('id') id: string) {
    return this.supportService.markNotificationRead(id);
  }

  @Post('notifications/read-all')
  async markAllRead() {
    return this.supportService.markAllNotificationsRead();
  }
}

