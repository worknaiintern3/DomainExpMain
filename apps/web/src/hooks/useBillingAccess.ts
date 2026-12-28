import { useCallback } from 'react';
import type { MyBillingStateResponse } from '@/api/billing';
// Temporarily disabled payment / billing enforcement
// import { useEffect, useState } from 'react';
// import {
//   BILLING_UPDATED_EVENT,
//   fetchMyBillingState,
//   recordFreeTrialDomainLookup,
// } from '@/api/billing';
// import { useOptionalAuth } from '@/auth/AuthContext';
//
// const cachedBySession = new Map<string, MyBillingStateResponse>();

export function useBillingAccess() {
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
      const clean = domainName?.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '') || '';
      if (!clean) return searched.length < freeTrial.domainLimit;
      if (searched.includes(clean)) return true;
      return searched.length < freeTrial.domainLimit;
    },
    [hasActivePlan, freeTrial],
  );

  const recordDomainLookup = useCallback(
    async (domainName: string) => {
      if (!user || hasActivePlan) return;
      try {
        const next = await recordFreeTrialDomainLookup(domainName);
        cachedBySession.set(cacheKey, next);
        setBillingState(next);
      } catch {
        // Non-fatal
      }
    },
    [user, hasActivePlan, cacheKey],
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
    refreshBillingAccess,
  };
  */
}

