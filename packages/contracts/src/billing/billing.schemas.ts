import { z } from 'zod';

export const BillingPlanTypeSchema = z.enum(['subscription', 'one_time']);
export type BillingPlanTypeDto = z.infer<typeof BillingPlanTypeSchema>;

export const BillingCycleSchema = z.enum(['monthly', 'yearly', 'one_time']);
export type BillingCycleDto = z.infer<typeof BillingCycleSchema>;

export const BillingPlanSchema = z.object({
  id: z.string(),
  name: z.string(),
  subtitle: z.string(),
  badgeText: z.string().nullable().optional(),
  planType: BillingPlanTypeSchema,
  currencySymbol: z.string(),
  monthlyPrice: z.number().nullable().optional(),
  yearlyPrice: z.number().nullable().optional(),
  oneTimePrice: z.number().nullable().optional(),
  domainLimit: z.number().int().nullable().optional(),
  features: z.array(z.string()),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  isDefaultSelected: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type BillingPlanDto = z.infer<typeof BillingPlanSchema>;

export const CreateBillingPlanRequestSchema = z.object({
  name: z.string().trim().min(1, 'Plan name is required').max(80),
  subtitle: z.string().trim().min(1, 'Subtitle is required').max(180),
  badgeText: z.string().trim().max(32).nullable().optional(),
  planType: BillingPlanTypeSchema.default('subscription'),
  currencySymbol: z.string().trim().min(1).max(8).default('₹'),
  monthlyPrice: z.number().min(0).nullable().optional(),
  yearlyPrice: z.number().min(0).nullable().optional(),
  oneTimePrice: z.number().min(0).nullable().optional(),
  domainLimit: z.number().int().min(1).nullable().optional(),
  features: z.array(z.string().trim().min(1)).default([]),
  sortOrder: z.number().int().min(0).default(1),
  isActive: z.boolean().default(true),
  isDefaultSelected: z.boolean().default(false),
});
export type CreateBillingPlanRequest = z.infer<
  typeof CreateBillingPlanRequestSchema
>;

export const UpdateBillingPlanRequestSchema =
  CreateBillingPlanRequestSchema.partial();
export type UpdateBillingPlanRequest = z.infer<
  typeof UpdateBillingPlanRequestSchema
>;

export const BillingPaywallConfigSchema = z.object({
  id: z.string(),
  heading: z.string(),
  subtitle: z.string(),
  yearlyBadgeText: z.string(),
  oneTimeDividerText: z.string(),
  disclaimerText: z.string(),
  termsUrl: z.string().nullable().optional(),
  privacyUrl: z.string().nullable().optional(),
  razorpayKeyId: z.string().nullable().optional(),
  razorpaySecretConfigured: z.boolean().optional(),
  razorpaySource: z.enum(['env', 'database', 'none']).optional(),
  updatedAt: z.string(),
});
export type BillingPaywallConfigDto = z.infer<
  typeof BillingPaywallConfigSchema
>;

export const UpdateBillingPaywallConfigRequestSchema = z.object({
  heading: z.string().trim().min(1).max(120).optional(),
  subtitle: z.string().trim().min(1).max(240).optional(),
  yearlyBadgeText: z.string().trim().max(40).optional(),
  oneTimeDividerText: z.string().trim().max(60).optional(),
  disclaimerText: z.string().trim().max(1000).optional(),
  termsUrl: z.string().trim().max(500).nullable().optional(),
  privacyUrl: z.string().trim().max(500).nullable().optional(),
  razorpayKeyId: z.string().trim().max(120).nullable().optional(),
  razorpayKeySecret: z.string().trim().max(240).nullable().optional(),
});
export type UpdateBillingPaywallConfigRequest = z.infer<
  typeof UpdateBillingPaywallConfigRequestSchema
>;

export const SubscribePlanRequestSchema = z.object({
  planId: z.string().min(1),
  billingCycle: BillingCycleSchema,
});
export type SubscribePlanRequest = z.infer<typeof SubscribePlanRequestSchema>;

export const BillingSubscriptionDtoSchema = z.object({
  id: z.string(),
  userId: z.string(),
  userEmail: z.string(),
  userName: z.string(),
  planId: z.string(),
  planName: z.string(),
  billingCycle: BillingCycleSchema,
  currencySymbol: z.string(),
  amount: z.number(),
  status: z.enum(['active', 'cancelled', 'expired']),
  paymentProvider: z.enum(['razorpay', 'manual']).optional(),
  razorpayOrderId: z.string().nullable().optional(),
  razorpayPaymentId: z.string().nullable().optional(),
  startedAt: z.string(),
  expiresAt: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type BillingSubscriptionDto = z.infer<
  typeof BillingSubscriptionDtoSchema
>;

export const CreateRazorpayOrderRequestSchema = z.object({
  planId: z.string().min(1),
  billingCycle: BillingCycleSchema,
});
export type CreateRazorpayOrderRequest = z.infer<
  typeof CreateRazorpayOrderRequestSchema
>;

export const VerifyRazorpayPaymentRequestSchema = z.object({
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});
export type VerifyRazorpayPaymentRequest = z.infer<
  typeof VerifyRazorpayPaymentRequestSchema
>;

export const RazorpayOrderResponseSchema = z.object({
  orderId: z.string(),
  keyId: z.string(),
  amount: z.number().int(),
  currency: z.string(),
  planId: z.string(),
  planName: z.string(),
  billingCycle: BillingCycleSchema,
  checkoutToken: z.string(),
  prefill: z.object({
    name: z.string(),
    email: z.string(),
  }),
});
export type RazorpayOrderResponse = z.infer<typeof RazorpayOrderResponseSchema>;

