import { apiRequest } from './client';

export type BillingPlanType = 'subscription' | 'one_time';
export type BillingCycle = 'monthly' | 'yearly' | 'one_time';

export const BILLING_UPDATED_EVENT = 'domainpulse:billing-updated';

export function emitBillingUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(BILLING_UPDATED_EVENT));
  }
}

export interface BillingPlan {
  id: string;
  name: string;
  subtitle: string;
  badgeText?: string | null;
  planType: BillingPlanType;
  currencySymbol: string;
  monthlyPrice?: number | null;
  yearlyPrice?: number | null;
  oneTimePrice?: number | null;
  domainLimit?: number | null;
  features: string[];
  sortOrder: number;
  isActive: boolean;
  isDefaultSelected: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BillingPaywallConfig {
  id: string;
  heading: string;
  subtitle: string;
  yearlyBadgeText: string;
  oneTimeDividerText: string;
  disclaimerText: string;
  termsUrl?: string | null;
  privacyUrl?: string | null;
  updatedAt: string;
}

export interface BillingSubscriptionItem {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  planId: string;
  planName: string;
  billingCycle: BillingCycle;
  currencySymbol: string;
  amount: number;
  status: 'active' | 'cancelled' | 'expired';
  paymentProvider?: 'razorpay' | 'manual';
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  startedAt: string;
  expiresAt?: string | null;
}

export interface BillingPaywallResponse {
  config: BillingPaywallConfig;
  plans: BillingPlan[];
}

export interface FreeTrialState {
  active: boolean;
  expired: boolean;
  startedAt: string;
  expiresAt: string;
  daysRemaining: number;
  domainLimit: number;
  serverLimit: number;
  freeDomainIds: string[];
  freeServerIds: string[];
  searchedDomains?: string[];
  canRenew: boolean;
}

export interface MyBillingStateResponse {
  billingEmail: string;
  stripeConfigured: boolean;
  razorpayConfigured?: boolean;
  razorpayKeyId?: string | null;
  hasActivePlan?: boolean;
  activeSubscription: BillingSubscriptionItem | null;
  activePlan: BillingPlan | null;
  freeTrial?: FreeTrialState;
  usage: {
    domainsCount: number;
    serversCount: number;
    workspacesCount: number;
  };
}

export interface RazorpayOrderResponse {
  orderId: string;
  keyId: string;
  amount: number;
  currency: string;
  planId: string;
  planName: string;
  billingCycle: BillingCycle;
  checkoutToken: string;
  prefill: {
    name: string;
    email: string;
  };
}

export function fetchBillingPlans(): Promise<BillingPaywallResponse> {
  return apiRequest<BillingPaywallResponse>('/billing/plans', { authenticated: false });
}

export function fetchMyBillingState(): Promise<MyBillingStateResponse> {
  return apiRequest<MyBillingStateResponse>('/billing/me', { cache: 'no-store' });
}

export function createRazorpayOrder(
  planId: string,
  billingCycle: BillingCycle,
): Promise<RazorpayOrderResponse> {
  return apiRequest<RazorpayOrderResponse>('/billing/razorpay/order', {
    method: 'POST',
    body: { planId, billingCycle },
  });
}

export function verifyRazorpayPayment(payload: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}): Promise<{
  verified: boolean;
  subscription: BillingSubscriptionItem;
  plan: BillingPlan;
  message: string;
}> {
  return apiRequest('/billing/razorpay/verify', {
    method: 'POST',
    body: payload,
  });
}

export function subscribeToBillingPlan(
  planId: string,
  billingCycle: BillingCycle,
): Promise<{
  subscription: BillingSubscriptionItem;
  plan: BillingPlan;
  message: string;
}> {
  return apiRequest('/billing/subscribe', {
    method: 'POST',
    body: { planId, billingCycle },
  });
}

export function restoreBillingPurchases(): Promise<{
  restored: boolean;
  subscription: BillingSubscriptionItem | null;
  message: string;
}> {
  return apiRequest('/billing/restore', {
    method: 'POST',
    body: {},
  });
}

export function renewFreeTrial(): Promise<MyBillingStateResponse> {
  return apiRequest<MyBillingStateResponse>('/billing/free-trial/renew', {
    method: 'POST',
    body: {},
  });
}

export function recordFreeTrialDomainLookup(domainName: string): Promise<MyBillingStateResponse> {
  return apiRequest<MyBillingStateResponse>('/billing/free-trial/record-lookup', {
    method: 'POST',
    body: { domainName },
  });
}
