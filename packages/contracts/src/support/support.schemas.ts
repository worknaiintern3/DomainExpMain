import { z } from 'zod';

export const SupportTicketCategorySchema = z.enum([
  'general',
  'domain_dns',
  'server_hosting',
  'billing',
  'bug_report',
  'feature_request',
]);
export type SupportTicketCategory = z.infer<typeof SupportTicketCategorySchema>;

export const SupportTicketPrioritySchema = z.enum([
  'low',
  'medium',
  'high',
  'urgent',
]);
export type SupportTicketPriority = z.infer<typeof SupportTicketPrioritySchema>;

export const SupportTicketStatusSchema = z.enum([
  'open',
  'in_progress',
  'resolved',
  'closed',
]);
export type SupportTicketStatus = z.infer<typeof SupportTicketStatusSchema>;

export const CreateSupportTicketRequestSchema = z.object({
  contactEmail: z
    .string()
    .trim()
    .email('Please enter a valid email address')
    .max(200)
    .optional(),
  subject: z.string().trim().min(3, 'Subject must be at least 3 characters').max(200),
  category: SupportTicketCategorySchema.default('general'),
  priority: SupportTicketPrioritySchema.default('medium'),
  message: z.string().trim().min(5, 'Message must be at least 5 characters').max(5000),
  source: z.enum(['mobile', 'web']).default('mobile'),
});
export type CreateSupportTicketRequest = z.infer<
  typeof CreateSupportTicketRequestSchema
>;

export const UpdateSupportTicketRequestSchema = z.object({
  status: SupportTicketStatusSchema.optional(),
  adminReply: z.string().trim().max(5000).nullable().optional(),
});
export type UpdateSupportTicketRequest = z.infer<
  typeof UpdateSupportTicketRequestSchema
>;

export const SupportTicketSchema = z.object({
  id: z.string(),
  ticketNumber: z.string(),
  userId: z.string(),
  workspaceId: z.string().nullable().optional(),
  userEmail: z.string(),
  userName: z.string(),
  subject: z.string(),
  category: SupportTicketCategorySchema,
  priority: SupportTicketPrioritySchema,
  message: z.string(),
  status: SupportTicketStatusSchema,
  adminReply: z.string().nullable().optional(),
  adminRepliedBy: z.string().nullable().optional(),
  adminRepliedAt: z.string().nullable().optional(),
  emailSent: z.boolean(),
  emailError: z.string().nullable().optional(),
  source: z.enum(['mobile', 'web']),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type SupportTicketDto = z.infer<typeof SupportTicketSchema>;

export const AdminNotificationSchema = z.object({
  id: z.string(),
  type: z.enum(['support_ticket', 'system_alert']),
  title: z.string(),
  message: z.string(),
  ticketId: z.string().nullable().optional(),
  ticketNumber: z.string().nullable().optional(),
  priority: SupportTicketPrioritySchema.nullable().optional(),
  userId: z.string().nullable().optional(),
  userEmail: z.string().nullable().optional(),
  isRead: z.boolean(),
  readAt: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AdminNotificationDto = z.infer<typeof AdminNotificationSchema>;

