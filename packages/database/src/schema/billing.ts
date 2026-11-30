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
  createdAt: Date;
  updatedAt: Date;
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
  updatedAt: Date;
}

export interface BillingSubscriptionRecord {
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
  startedAt: Date;
  expiresAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

