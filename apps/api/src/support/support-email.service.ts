import { Injectable, Logger } from '@nestjs/common';
import type { SupportTicket } from '@domainpulse/database';
import nodemailer from 'nodemailer';

export interface EmailSendResult {
  sent: boolean;
  error?: string;
}

@Injectable()
export class SupportEmailService {
  private readonly logger = new Logger(SupportEmailService.name);

  getAdminSupportEmail(): string {
    return (
      process.env.SUPPORT_ADMIN_EMAIL?.trim() || 'domainexp.info@gmail.com'
    );
  }

  async sendTicketNotificationEmail(
    ticket: SupportTicket,
  ): Promise<EmailSendResult> {
    const adminEmail = this.getAdminSupportEmail();
    const host = process.env.SMTP_HOST?.trim();
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS?.trim();
    const port = Number(process.env.SMTP_PORT || 587);
    const secure =
      process.env.SMTP_SECURE === 'true' || port === 465;
    const from =
      process.env.SMTP_FROM?.trim() ||
      user ||
      'DomainExpert Support <no-reply@domainexprt.com>';

    if (!host || !user || !pass) {
      this.logger.warn(
        `SMTP credentials not configured (SMTP_HOST/SMTP_USER/SMTP_PASS). Skipping email for ticket ${ticket.ticketNumber} to ${adminEmail}.`,
      );
      return {
        sent: false,
        error: 'SMTP not configured on server',
      };
    }

    try {
      const transporter = nodemailer.createTransport({
        host,
        port: Number.isFinite(port) ? port : 587,
        secure,
        auth: { user, pass },
      });

      const priorityLabel = ticket.priority.toUpperCase();
      const subject = `[${ticket.ticketNumber}] [${priorityLabel}] ${ticket.subject}`;

      const textBody = [
        `New Support Ticket Raised (${ticket.ticketNumber})`,
        `==================================================`,
        `From: ${ticket.userName} (${ticket.userEmail})`,
        `Category: ${ticket.category}`,
        `Priority: ${priorityLabel}`,
        `Source: ${ticket.source}`,
        `Submitted At: ${ticket.createdAt.toISOString()}`,
        ``,
        `Subject: ${ticket.subject}`,
        ``,
        `Message:`,
        ticket.message,
      ].join('\n');

      const escapeHtml = (str: string) =>
        str
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');

      const htmlBody = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 640px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
          <div style="background: #0f172a; color: #ffffff; padding: 20px 24px;">
            <div style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; color: #38bdf8; font-weight: 700;">DomainExpert Support Ticket</div>
            <h2 style="margin: 6px 0 0; font-size: 18px;">${escapeHtml(ticket.ticketNumber)} — ${escapeHtml(ticket.subject)}</h2>
          </div>
          <div style="padding: 24px; background: #ffffff; color: #1e293b;">
            <table style="width: 100%; border-collapse: collapse; margin-bottom: 18px; font-size: 14px;">
              <tr>
                <td style="padding: 6px 0; color: #64748b; width: 130px;">Raised By:</td>
                <td style="padding: 6px 0; font-weight: 600;">${escapeHtml(ticket.userName)} &lt;${escapeHtml(ticket.userEmail)}&gt;</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #64748b;">Category:</td>
                <td style="padding: 6px 0; font-weight: 600;">${escapeHtml(ticket.category)}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #64748b;">Priority:</td>
                <td style="padding: 6px 0; font-weight: 700;">${escapeHtml(priorityLabel)}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #64748b;">Source:</td>
                <td style="padding: 6px 0;">${escapeHtml(ticket.source)}</td>
              </tr>
            </table>
            <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; white-space: pre-wrap; font-size: 14px; line-height: 1.6;">${escapeHtml(ticket.message)}</div>
          </div>
        </div>
      `;

      await transporter.sendMail({
        from,
        to: adminEmail,
        replyTo: ticket.userEmail,
        subject,
        text: textBody,
        html: htmlBody,
      });

      this.logger.log(
        `Support ticket email sent to ${adminEmail} for ${ticket.ticketNumber}`,
      );
      return { sent: true };
    } catch (err: any) {
      const msg = err?.message || 'Failed to send SMTP email';
      this.logger.error(
        `Failed to send support ticket email for ${ticket.ticketNumber}: ${msg}`,
      );
      return { sent: false, error: msg };
    }
  }

  async sendOptionalWebhookAlert(ticket: SupportTicket): Promise<void> {
    const webhookUrl = process.env.ADMIN_WEBHOOK_URL?.trim();
    if (!webhookUrl) return;

    try {
      await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: `🎫 New Support Ticket *${ticket.ticketNumber}* [${ticket.priority.toUpperCase()}]\n*From:* ${ticket.userName} (${ticket.userEmail})\n*Category:* ${ticket.category}\n*Subject:* ${ticket.subject}\n*Message:* ${ticket.message}`,
          ticket,
        }),
      });
    } catch (err: any) {
      this.logger.warn(
        `Optional ADMIN_WEBHOOK_URL notification failed: ${err?.message || err}`,
      );
    }
  }
}

