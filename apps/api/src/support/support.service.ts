import { randomUUID } from 'node:crypto';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreateSupportTicketRequest,
  UpdateSupportTicketRequest,
} from '@domainpulse/contracts';
import type {
  AdminNotification,
  SupportTicket,
  SupportTicketStatus,
} from '@domainpulse/database';

import { DatabaseService } from '../database/database.service';
import { SupportEmailService } from './support-email.service';

@Injectable()
export class SupportService {
  constructor(
    @Inject(DatabaseService)
    private readonly database: DatabaseService,
    @Inject(SupportEmailService)
    private readonly emailService: SupportEmailService,
  ) {}

  private generateTicketNumber(): string {
    const num = Math.floor(100000 + Math.random() * 900000);
    return `TKT-${num}`;
  }

  private serializeTicket(t: SupportTicket) {
    return {
      id: t.id,
      ticketNumber: t.ticketNumber,
      userId: t.userId,
      workspaceId: t.workspaceId ?? null,
      userEmail: t.userEmail,
      userName: t.userName,
      subject: t.subject,
      category: t.category,
      priority: t.priority,
      message: t.message,
      status: t.status,
      adminReply: t.adminReply ?? null,
      adminRepliedBy: t.adminRepliedBy ?? null,
      adminRepliedAt: t.adminRepliedAt ? new Date(t.adminRepliedAt).toISOString() : null,
      emailSent: Boolean(t.emailSent),
      emailError: t.emailError ?? null,
      source: t.source ?? 'mobile',
      createdAt: new Date(t.createdAt).toISOString(),
      updatedAt: new Date(t.updatedAt).toISOString(),
    };
  }

  private serializeNotification(n: AdminNotification) {
    return {
      id: n.id,
      type: n.type,
      title: n.title,
      message: n.message,
      ticketId: n.ticketId ?? null,
      ticketNumber: n.ticketNumber ?? null,
      priority: n.priority ?? null,
      userId: n.userId ?? null,
      userEmail: n.userEmail ?? null,
      isRead: Boolean(n.isRead),
      readAt: n.readAt ? new Date(n.readAt).toISOString() : null,
      createdAt: new Date(n.createdAt).toISOString(),
      updatedAt: new Date(n.updatedAt).toISOString(),
    };
  }

  async createTicket(
    userId: string,
    workspaceId: string | undefined,
    input: CreateSupportTicketRequest,
  ) {
    const cols = this.database.collections;
    const user = await cols.users.findOne({ id: userId });

    const now = new Date();
    const ticketId = randomUUID();
    const ticketNumber = this.generateTicketNumber();
    const userEmail =
      input.contactEmail?.trim() || user?.email || 'unknown@user';
    const userName = user?.displayName ?? userEmail.split('@')[0] ?? 'User';

    const ticket: SupportTicket = {
      id: ticketId,
      ticketNumber,
      userId,
      workspaceId: workspaceId ?? null,
      userEmail,
      userName,
      subject: input.subject.trim(),
      category: input.category,
      priority: input.priority,
      message: input.message.trim(),
      status: 'open',
      adminReply: null,
      adminRepliedBy: null,
      adminRepliedAt: null,
      emailSent: false,
      emailError: null,
      source: input.source ?? 'mobile',
      createdAt: now,
      updatedAt: now,
    };

    await cols.supportTickets.insertOne(ticket as any);

    const notification: AdminNotification = {
      id: randomUUID(),
      type: 'support_ticket',
      title: `New Ticket ${ticketNumber}: ${ticket.subject}`,
      message: `${userName} (${userEmail}) raised a ${ticket.priority} priority ${ticket.category.replace('_', ' ')} ticket.`,
      ticketId,
      ticketNumber,
      priority: ticket.priority,
      userId,
      userEmail,
      isRead: false,
      readAt: null,
      createdAt: now,
      updatedAt: now,
    };

    await cols.adminNotifications.insertOne(notification as any);

    // Send email to domainexp.info@gmail.com + optional webhook
    const emailResult = await this.emailService.sendTicketNotificationEmail(ticket);
    await cols.supportTickets.updateOne(
      { id: ticketId },
      {
        $set: {
          emailSent: emailResult.sent,
          emailError: emailResult.error ?? null,
          updatedAt: new Date(),
        },
      },
    );

    void this.emailService.sendOptionalWebhookAlert(ticket);

    return this.serializeTicket({
      ...ticket,
      emailSent: emailResult.sent,
      emailError: emailResult.error ?? null,
    });
  }

  async listUserTickets(userId: string) {
    const items = await this.database.collections.supportTickets
      .find({ userId })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray();
    return items.map((item) => this.serializeTicket(item));
  }

  async listAllTickets(status?: SupportTicketStatus) {
    const cols = this.database.collections;
    const query: Record<string, any> = {};
    if (status) {
      query.status = status;
    }

    const [items, openCount, inProgressCount, resolvedCount, closedCount] =
      await Promise.all([
        cols.supportTickets
          .find(query)
          .sort({ createdAt: -1 })
          .limit(200)
          .toArray(),
        cols.supportTickets.countDocuments({ status: 'open' }),
        cols.supportTickets.countDocuments({ status: 'in_progress' }),
        cols.supportTickets.countDocuments({ status: 'resolved' }),
        cols.supportTickets.countDocuments({ status: 'closed' }),
      ]);

    return {
      items: items.map((item) => this.serializeTicket(item)),
      counts: {
        total: openCount + inProgressCount + resolvedCount + closedCount,
        open: openCount,
        inProgress: inProgressCount,
        resolved: resolvedCount,
        closed: closedCount,
      },
    };
  }

  async updateTicket(
    id: string,
    input: UpdateSupportTicketRequest,
    adminUserId?: string,
  ) {
    const cols = this.database.collections;
    const existing = await cols.supportTickets.findOne({ id });
    if (!existing) {
      throw new NotFoundException(`Support ticket ${id} not found`);
    }

    const now = new Date();
    const updates: Record<string, any> = {
      updatedAt: now,
    };
    if (input.status !== undefined) {
      updates.status = input.status;
    }
    if (input.adminReply !== undefined) {
      updates.adminReply = input.adminReply;
      updates.adminRepliedBy = adminUserId ?? null;
      updates.adminRepliedAt = input.adminReply ? now : null;
    }

    const updated = await cols.supportTickets.findOneAndUpdate(
      { id },
      { $set: updates },
      { returnDocument: 'after' },
    );

    if (!updated) {
      throw new NotFoundException(`Support ticket ${id} not found`);
    }

    return this.serializeTicket(updated as SupportTicket);
  }

  async listAdminNotifications(limit = 30) {
    const cols = this.database.collections;
    const [items, unreadCount] = await Promise.all([
      cols.adminNotifications
        .find({})
        .sort({ createdAt: -1 })
        .limit(limit)
        .toArray(),
      cols.adminNotifications.countDocuments({ isRead: false }),
    ]);

    return {
      items: items.map((item) => this.serializeNotification(item)),
      unreadCount,
    };
  }

  async markNotificationRead(id: string) {
    const now = new Date();
    await this.database.collections.adminNotifications.updateOne(
      { id },
      { $set: { isRead: true, readAt: now, updatedAt: now } },
    );
    return { success: true };
  }

  async markAllNotificationsRead() {
    const now = new Date();
    await this.database.collections.adminNotifications.updateMany(
      { isRead: false },
      { $set: { isRead: true, readAt: now, updatedAt: now } },
    );
    return { success: true };
  }
}

