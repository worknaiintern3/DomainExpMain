export type SupportTicketCategory =
  | 'general'
  | 'domain_dns'
  | 'server_hosting'
  | 'billing'
  | 'bug_report'
  | 'feature_request';

export type SupportTicketPriority = 'low' | 'medium' | 'high' | 'urgent';

export type SupportTicketStatus =
  | 'open'
  | 'in_progress'
  | 'resolved'
  | 'closed';

export interface SupportTicket {
  id: string;
  ticketNumber: string;
  userId: string;
  workspaceId?: string | null;
  userEmail: string;
  userName: string;
  subject: string;
  category: SupportTicketCategory;
  priority: SupportTicketPriority;
  message: string;
  status: SupportTicketStatus;
  adminReply?: string | null;
  adminRepliedBy?: string | null;
  adminRepliedAt?: Date | null;
  emailSent: boolean;
  emailError?: string | null;
  source: 'mobile' | 'web';
  createdAt: Date;
  updatedAt: Date;
}

export type NewSupportTicket = Omit<SupportTicket, 'createdAt' | 'updatedAt'> & {
  createdAt?: Date;
  updatedAt?: Date;
};

export interface AdminNotification {
  id: string;
  type: 'support_ticket' | 'system_alert';
  title: string;
  message: string;
  ticketId?: string | null;
  ticketNumber?: string | null;
  priority?: SupportTicketPriority | null;
  userId?: string | null;
  userEmail?: string | null;
  isRead: boolean;
  readAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type NewAdminNotification = Omit<
  AdminNotification,
  'createdAt' | 'updatedAt'
> & {
  createdAt?: Date;
  updatedAt?: Date;
};

