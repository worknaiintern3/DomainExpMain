import { useCallback, useEffect, useState } from 'react';
import { NativeModules, Platform, TurboModuleRegistry } from 'react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

import { apiGet, apiPost, getEffectiveApiUrl } from './api';
import { getActiveUserId } from './storage';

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

type BillingListener = () => void;
const listeners = new Set<BillingListener>();
const cachedStateByUser = new Map<string, MyBillingStateResponse>();
let lastActiveUserKey = 'default';

export function subscribeBillingUpdates(listener: BillingListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyBillingUpdated(): void {
  cachedStateByUser.clear();
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Ignore individual subscriber errors
    }
  }
}

export async function fetchBillingPlans(): Promise<BillingPaywallResponse> {
  return apiGet<BillingPaywallResponse>('/billing/plans');
}

export async function fetchMyBillingState(): Promise<MyBillingStateResponse> {
  const res = await apiGet<MyBillingStateResponse>('/billing/me');
  const userKey = (await getActiveUserId()) || 'default';
  lastActiveUserKey = userKey;
  cachedStateByUser.set(userKey, res);
  return res;
}

export async function createRazorpayOrder(
  planId: string,
  billingCycle: BillingCycle,
): Promise<RazorpayOrderResponse> {
  return apiPost<RazorpayOrderResponse>('/billing/razorpay/order', {
    planId,
    billingCycle,
  });
}

export async function verifyRazorpayPayment(payload: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}): Promise<{
  verified: boolean;
  subscription: BillingSubscriptionItem;
  plan: BillingPlan;
  message: string;
}> {
  const res = await apiPost<any>('/billing/razorpay/verify', payload);
  notifyBillingUpdated();
  return res;
}

export async function getRazorpayOrderStatus(orderId: string): Promise<{
  orderId: string;
  status: 'created' | 'paid' | 'failed';
  paymentId: string | null;
  hasActivePlan: boolean;
}> {
  return apiGet(`/billing/razorpay/order-status/${encodeURIComponent(orderId)}`);
}

export function hasNativeRazorpaySdk(): boolean {
  if (Platform.OS === 'web') return false;
  try {
    if (TurboModuleRegistry?.get?.('RNRazorpayCheckout')) {
      return true;
    }
  } catch {}
  return Boolean(NativeModules?.RNRazorpayCheckout);
}

export async function startNativeRazorpaySdkCheckout(
  order: RazorpayOrderResponse,
): Promise<{
  paid: boolean;
  cancelled?: boolean;
  message: string;
}> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require('react-native-razorpay');
  const RazorpayCheckout = mod?.default ?? mod;
  if (!RazorpayCheckout?.open) {
    throw new Error('Razorpay native SDK is unavailable in this build.');
  }

  try {
    const data = await RazorpayCheckout.open({
      key: order.keyId,
      amount: String(order.amount),
      currency: order.currency,
      name: 'DomainExpert',
      description: `${order.planName} Plan`,
      order_id: order.orderId,
      prefill: {
        name: order.prefill?.name || 'DomainExpert User',
        email: order.prefill?.email || '',
      },
      theme: { color: '#65DCD5' },
    });

    const verified = await verifyRazorpayPayment({
      razorpay_order_id: data.razorpay_order_id || order.orderId,
      razorpay_payment_id: data.razorpay_payment_id,
      razorpay_signature: data.razorpay_signature,
    });
    return {
      paid: true,
      message: verified.message || `Activated ${order.planName}.`,
    };
  } catch (err: any) {
    const statusCheck = await getRazorpayOrderStatus(order.orderId).catch(() => null);
    if (statusCheck?.hasActivePlan || statusCheck?.status === 'paid') {
      notifyBillingUpdated();
      return {
        paid: true,
        message: `Payment verified! ${order.planName} plan is now active.`,
      };
    }

    const code = err?.code;
    const rawDesc =
      typeof err?.description === 'string'
        ? err.description
        : typeof err?.message === 'string'
          ? err.message
          : '';
    const isCancelled =
      code === 0 ||
      code === 2 ||
      /cancel|dismiss|back/i.test(rawDesc);

    if (isCancelled) {
      return {
        paid: false,
        cancelled: true,
        message: 'Payment checkout was cancelled.',
      };
    }

    throw new Error(rawDesc || 'Razorpay payment failed. Please try again.');
  }
}

export function buildMobileRazorpayCheckoutSession(order: RazorpayOrderResponse): {
  checkoutPageUrl: string;
  redirectUrl: string;
} {
  const apiBase = getEffectiveApiUrl();
  const redirectUrl = Linking.createURL('billing-callback');
  const checkoutPageUrl =
    `${apiBase}/billing/razorpay/checkout-page` +
    `?orderId=${encodeURIComponent(order.orderId)}` +
    `&token=${encodeURIComponent(order.checkoutToken)}` +
    `&redirectUrl=${encodeURIComponent(redirectUrl)}`;
  return { checkoutPageUrl, redirectUrl };
}

export async function verifyMobileRazorpayOrderResult(
  order: RazorpayOrderResponse,
  options?: { cancelled?: boolean; callbackUrl?: string },
): Promise<{
  paid: boolean;
  cancelled?: boolean;
  message: string;
}> {
  // Always check authoritative backend order status once checkout closes
  const statusCheck = await getRazorpayOrderStatus(order.orderId).catch(() => null);
  if (statusCheck?.hasActivePlan || statusCheck?.status === 'paid') {
    notifyBillingUpdated();
    return {
      paid: true,
      message: `Payment verified! ${order.planName} plan is now active.`,
    };
  }

  if (options?.cancelled || options?.callbackUrl?.includes('status=cancelled')) {
    return {
      paid: false,
      cancelled: true,
      message: 'Payment checkout was cancelled.',
    };
  }

  return {
    paid: false,
    message: 'Payment was not completed. Please try again.',
  };
}

export async function startMobileRazorpayCheckout(
  order: RazorpayOrderResponse,
): Promise<{
  paid: boolean;
  cancelled?: boolean;
  message: string;
}> {
  const { checkoutPageUrl, redirectUrl } = buildMobileRazorpayCheckoutSession(order);

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const scriptId = 'razorpay-checkout-js';
    await new Promise<void>((resolve, reject) => {
      if ((window as any).Razorpay) {
        resolve();
        return;
      }
      const existing = document.getElementById(scriptId) as HTMLScriptElement | null;
      if (existing) {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => reject(new Error('Failed to load Razorpay')), {
          once: true,
        });
        return;
      }
      const script = document.createElement('script');
      script.id = scriptId;
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Failed to load Razorpay Checkout script.'));
      document.head.appendChild(script);
    });

    const RazorpayCtor = (window as any).Razorpay;
    return new Promise((resolve, reject) => {
      let settled = false;
      const rzp = new RazorpayCtor({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: 'DomainExpert',
        description: `${order.planName} Plan`,
        order_id: order.orderId,
        prefill: order.prefill,
        theme: { color: '#2563EB' },
        handler: async (resp: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          if (settled) return;
          settled = true;
          try {
            const verified = await verifyRazorpayPayment(resp);
            resolve({
              paid: true,
              message: verified.message || `Activated ${order.planName}.`,
            });
          } catch (err: any) {
            reject(err);
          }
        },
        modal: {
          ondismiss: () => {
            if (settled) return;
            settled = true;
            resolve({
              paid: false,
              cancelled: true,
              message: 'Payment checkout was closed.',
            });
          },
        },
      });
      rzp.on('payment.failed', (failure: any) => {
        if (settled) return;
        settled = true;
        reject(new Error(failure?.error?.description || 'Razorpay payment failed.'));
      });
      rzp.open();
    });
  }

  const authResult = await WebBrowser.openAuthSessionAsync(
    checkoutPageUrl,
    redirectUrl,
  );

  // Always check authoritative backend order status once browser closes
  const statusCheck = await getRazorpayOrderStatus(order.orderId).catch(() => null);
  if (statusCheck?.hasActivePlan || statusCheck?.status === 'paid') {
    notifyBillingUpdated();
    return {
      paid: true,
      message: `Payment verified! ${order.planName} plan is now active.`,
    };
  }

  if (
    authResult.type === 'cancel' ||
    authResult.type === 'dismiss' ||
    (authResult.type === 'success' && authResult.url?.includes('status=cancelled'))
  ) {
    return {
      paid: false,
      cancelled: true,
      message: 'Payment checkout was cancelled.',
    };
  }

  return {
    paid: false,
    message: 'Payment was not completed. Please try again.',
  };
}

export async function subscribeToBillingPlan(
  planId: string,
  billingCycle: BillingCycle,
): Promise<{
  subscription: BillingSubscriptionItem;
  plan: BillingPlan;
  message: string;
}> {
  const res = await apiPost<any>('/billing/subscribe', { planId, billingCycle });
  notifyBillingUpdated();
  return res;
}

export async function restoreBillingPurchases(): Promise<{
  restored: boolean;
  subscription: BillingSubscriptionItem | null;
  message: string;
}> {
  const res = await apiPost<{
    restored: boolean;
    subscription: BillingSubscriptionItem | null;
    message: string;
  }>('/billing/restore', {});
  if (res.restored) {
    notifyBillingUpdated();
  }
  return res;
}

export async function renewFreeTrial(): Promise<MyBillingStateResponse> {
  const res = await apiPost<MyBillingStateResponse>('/billing/free-trial/renew', {});
  const userKey = (await getActiveUserId()) || 'default';
  lastActiveUserKey = userKey;
  cachedStateByUser.set(userKey, res);
  notifyBillingUpdated();
  return res;
}

export async function recordFreeTrialDomainLookup(
  domainName: string,
): Promise<MyBillingStateResponse> {
  const res = await apiPost<MyBillingStateResponse>('/billing/free-trial/record-lookup', {
    domainName,
  });
  const userKey = (await getActiveUserId()) || 'default';
  lastActiveUserKey = userKey;
  cachedStateByUser.set(userKey, res);
  notifyBillingUpdated();
  return res;
}

export function useMobileBillingAccess() {
  // Temporarily disabled payment / billing enforcement — grant full access without billing API calls
  const canAccessDomainDetails = useCallback((_domainId?: string | null): boolean => true, []);
  const canAccessServerDetails = useCallback((_serverId?: string | null): boolean => true, []);
  const canAccessDomainLookup = useCallback((_domainName?: string | null): boolean => true, []);
  const recordDomainLookup = useCallback(async (_domainName: string) => {}, []);
  const refreshBillingAccess = useCallback(async () => {}, []);

  return {
    billingState: null as MyBillingStateResponse | null,
    hasActivePlan: true,
    freeTrial: null as MyBillingStateResponse['freeTrial'] | null,
    freeTrialExpired: false,
    canAccessDomainDetails,
    canAccessServerDetails,
    canAccessDomainLookup,
    recordDomainLookup,
    loading: false,
    refreshBillingAccess,
  };

  /*
  const [billingState, setBillingState] = useState<MyBillingStateResponse | null>(
    () => cachedStateByUser.get(lastActiveUserKey) ?? null,
  );
  const [loading, setLoading] = useState<boolean>(
    () => !cachedStateByUser.has(lastActiveUserKey),
  );

  const refresh = useCallback(async () => {
    try {
      const currentUserKey = (await getActiveUserId()) || 'default';
      if (currentUserKey !== lastActiveUserKey) {
        lastActiveUserKey = currentUserKey;
        setBillingState(cachedStateByUser.get(currentUserKey) ?? null);
      }
      const next = await fetchMyBillingState();
      setBillingState(next);
    } catch {
      // Preserve last known state cleanly
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    return subscribeBillingUpdates(() => {
      void refresh();
    });
  }, [refresh]);

  const hasActivePlan = Boolean(
    billingState?.hasActivePlan ||
      (billingState?.activeSubscription &&
        billingState.activeSubscription.status === 'active'),
  );

  const freeTrial = billingState?.freeTrial ?? null;
  const freeTrialExpired = Boolean(freeTrial?.expired && !hasActivePlan);

  const canAccessDomainDetails = useCallback(
    (domainId?: string | null): boolean => {
      if (hasActivePlan) return true;
      if (!freeTrial?.active) return false;
      if (!domainId) return freeTrial.freeDomainIds.length < freeTrial.domainLimit;
      if (freeTrial.freeDomainIds.includes(domainId)) return true;
      return freeTrial.freeDomainIds.length < freeTrial.domainLimit;
    },
    [hasActivePlan, freeTrial],
  );

  const canAccessServerDetails = useCallback(
    (serverId?: string | null): boolean => {
      if (hasActivePlan) return true;
      if (!freeTrial?.active) return false;
      if (!serverId) return freeTrial.freeServerIds.length < freeTrial.serverLimit;
      if (freeTrial.freeServerIds.includes(serverId)) return true;
      return freeTrial.freeServerIds.length < freeTrial.serverLimit;
    },
    [hasActivePlan, freeTrial],
  );

  const canAccessDomainLookup = useCallback(
    (domainName?: string | null): boolean => {
      if (hasActivePlan) return true;
      if (!freeTrial?.active) return false;
      const searched = freeTrial.searchedDomains ?? [];
      const clean =
        domainName?.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '') || '';
      if (!clean) return searched.length < freeTrial.domainLimit;
      if (searched.includes(clean)) return true;
      return searched.length < freeTrial.domainLimit;
    },
    [hasActivePlan, freeTrial],
  );

  const recordDomainLookup = useCallback(
    async (domainName: string) => {
      if (hasActivePlan) return;
      try {
        const next = await recordFreeTrialDomainLookup(domainName);
        setBillingState(next);
      } catch {
        // Non-fatal
      }
    },
    [hasActivePlan],
  );

  return {
    billingState,
    hasActivePlan,
    freeTrial,
    freeTrialExpired,
    canAccessDomainDetails,
    canAccessServerDetails,
    canAccessDomainLookup,
    recordDomainLookup,
    loading,
    refreshBillingAccess: refresh,
  };
  */
}
