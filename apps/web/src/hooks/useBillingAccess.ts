import { useCallback, useEffect, useState } from 'react';
import {
  BILLING_UPDATED_EVENT,
  type MyBillingStateResponse,
  fetchMyBillingState,
} from '@/api/billing';
import { useOptionalAuth } from '@/auth/AuthContext';

const cachedBySession = new Map<string, MyBillingStateResponse>();

export function useBillingAccess() {
  const auth = useOptionalAuth();
  const user = auth?.user ?? null;
  const sessionScopeKey = auth?.sessionScopeKey ?? null;
  const cacheKey = sessionScopeKey || user?.id || 'anon';
  const [billingState, setBillingState] = useState<MyBillingStateResponse | null>(
    () => cachedBySession.get(cacheKey) ?? null,
  );
  const [loading, setLoading] = useState<boolean>(() => !cachedBySession.has(cacheKey));

  const refreshBillingAccess = useCallback(async () => {
    if (!user) {
      setBillingState(null);
      setLoading(false);
      return;
    }
    try {
      const next = await fetchMyBillingState();
      cachedBySession.set(cacheKey, next);
      setBillingState(next);
    } catch {
      // Keep previous cached entitlement state on transient failure
    } finally {
      setLoading(false);
    }
  }, [cacheKey, user]);

  useEffect(() => {
    setBillingState(cachedBySession.get(cacheKey) ?? null);
    setLoading(!cachedBySession.has(cacheKey));
    void refreshBillingAccess();
  }, [cacheKey, refreshBillingAccess]);

  useEffect(() => {
    const onUpdated = () => {
      void refreshBillingAccess();
    };
    window.addEventListener(BILLING_UPDATED_EVENT, onUpdated);
    window.addEventListener('focus', onUpdated);
    return () => {
      window.removeEventListener(BILLING_UPDATED_EVENT, onUpdated);
      window.removeEventListener('focus', onUpdated);
    };
  }, [refreshBillingAccess]);

  const hasActivePlan = Boolean(
    billingState?.hasActivePlan ||
      (billingState?.activeSubscription &&
        billingState.activeSubscription.status === 'active'),
  );

  return {
    billingState,
    hasActivePlan,
    loading,
    refreshBillingAccess,
  };
}

