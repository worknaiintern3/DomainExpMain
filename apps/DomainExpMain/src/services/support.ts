import { apiGet, apiPost } from './api';

export type TicketCategory =
  | 'general'
  | 'domain_dns'
  | 'server_hosting'
  | 'billing'
  | 'bug_report'
  | 'feature_request';

export type TicketPriority = 'low' | 'medium' | 'high' | 'urgent';

export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';

export interface SupportTicketItem {
  id: string;
  ticketNumber: string;
  userId: string;
  userEmail: string;
  userName: string;
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  message: string;
  status: TicketStatus;
  adminReply?: string | null;
  adminRepliedAt?: string | null;
  emailSent: boolean;
  source: 'mobile' | 'web';
  createdAt: string;
  updatedAt: string;
}

export interface CreateTicketPayload {
  contactEmail?: string;
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  message: string;
  source?: 'mobile' | 'web';
}

export async function createSupportTicket(
  payload: CreateTicketPayload,
): Promise<SupportTicketItem> {
  return apiPost<SupportTicketItem>('/support/tickets', {
    ...payload,
    source: payload.source ?? 'mobile',
  });
}

export async function fetchMySupportTickets(): Promise<SupportTicketItem[]> {
  const res = await apiGet<{ items: SupportTicketItem[] }>('/support/tickets');
  return Array.isArray(res?.items) ? res.items : [];
}

