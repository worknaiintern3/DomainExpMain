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
import { CreateSupportTicketRequestSchema } from '@domainpulse/contracts';

import { AccessTokenGuard } from '../auth/http/access-token.guard';
import type { AuthenticatedRequest } from '../auth/http/auth-request';
import { SupportService } from './support.service';

@Controller('support/tickets')
@UseGuards(AccessTokenGuard)
export class SupportController {
  constructor(
    @Inject(SupportService)
    private readonly supportService: SupportService,
  ) {}

  @Post()
  async createTicket(
    @Body() body: unknown,
    @Req() req: AuthenticatedRequest,
  ) {
    const parsed = CreateSupportTicketRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message || 'Invalid support ticket payload',
      );
    }

    const userId = req.authPrincipal!.userId;
    const workspaceId = req.headers['x-workspace-id'] as string | undefined;

    return this.supportService.createTicket(userId, workspaceId, parsed.data);
  }

  @Get()
  async listMyTickets(@Req() req: AuthenticatedRequest) {
    const userId = req.authPrincipal!.userId;
    const items = await this.supportService.listUserTickets(userId);
    return { items };
  }
}

