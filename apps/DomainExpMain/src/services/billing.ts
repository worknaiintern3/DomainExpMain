import { apiGet, apiPost } from './api';

export type BillingPlanType = 'subscription' | 'one_time';
export type BillingCycle = 'monthly' | 'yearly' | 'one_time';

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
  startedAt: string;
  expiresAt?: string | null;
}

export interface BillingPaywallResponse {
  config: BillingPaywallConfig;
  plans: BillingPlan[];
}

export interface MyBillingStateResponse {
  billingEmail: string;
  stripeConfigured: boolean;
  activeSubscription: BillingSubscriptionItem | null;
  activePlan: BillingPlan | null;
  usage: {
    domainsCount: number;
    serversCount: number;
    workspacesCount: number;
  };
}

export async function fetchBillingPlans(): Promise<BillingPaywallResponse> {
  return apiGet<BillingPaywallResponse>('/billing/plans');
}

export async function fetchMyBillingState(): Promise<MyBillingStateResponse> {
  return apiGet<MyBillingStateResponse>('/billing/me');
}

export async function subscribeToBillingPlan(
  planId: string,
  billingCycle: BillingCycle,
): Promise<{
  subscription: BillingSubscriptionItem;
  plan: BillingPlan;
  message: string;
}> {
  return apiPost('/billing/subscribe', { planId, billingCycle });
}

export async function restoreBillingPurchases(): Promise<{
  restored: boolean;
  subscription: BillingSubscriptionItem | null;
  message: string;
}> {
  return apiPost('/billing/restore', {});
}

