import React from 'react';
// Temporarily disabled 7-day / 5-domain free trial welcome popup
// import { useEffect, useState } from 'react';
// import { useOptionalAuth } from '@/auth/AuthContext';
// import { useBillingAccess } from '@/hooks/useBillingAccess';
// import { BillingPaywallModal } from './BillingPaywallModal';
//
// const STORAGE_PREFIX = 'domainpulse_trial_welcome_seen_';

export const FreeTrialWelcomeModal: React.FC = () => {
  // Temporarily disabled 7-day / 5-domain free trial welcome popup
  return null;
  /*
  const auth = useOptionalAuth();
  const userId = auth?.user?.id ?? null;
  const { billingState, hasActivePlan, loading } = useBillingAccess();
  const [open, setOpen] = useState(false);
  const [paywallOpen, setPaywallOpen] = useState(false);

  useEffect(() => {
    if (!userId || loading || !billingState || hasActivePlan) {
      setOpen(false);
      return;
    }
    try {
      const seen = localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
      if (!seen) {
        setOpen(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, [userId, loading, billingState, hasActivePlan]);

  const markSeen = () => {
    if (!userId) return;
    try {
      localStorage.setItem(`${STORAGE_PREFIX}${userId}`, '1');
    } catch {
      // Ignore storage errors
    }
  };

  const handleSkip = () => {
    markSeen();
    setOpen(false);
  };

  const handleUpgrade = () => {
    markSeen();
    setOpen(false);
    setPaywallOpen(true);
  };

  const daysRemaining = billingState?.freeTrial?.daysRemaining ?? 7;
  const expired = Boolean(billingState?.freeTrial?.expired);

  return (
    <>
      {open ? (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="free-trial-welcome-title"
        >
          <div className="w-full max-w-md rounded-3xl border border-slate-700/70 bg-[#13141B] text-[#F5F6FA] p-6 sm:p-7 shadow-2xl">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-600/30">
              <span className="material-symbols-outlined text-[28px]">workspace_premium</span>
            </div>

            <div className="text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                {expired ? '7-Day Free Trial Ended' : `${daysRemaining}-Day Free Trial`}
              </span>
              <h2
                id="free-trial-welcome-title"
                className="mt-3 text-xl font-bold tracking-tight text-white"
              >
                {expired ? 'Your 7-Day Free Trial Has Expired' : 'Welcome! 7-Day Free Trial Included'}
              </h2>
              <p className="mt-2 text-sm text-[#959CB0] leading-relaxed">
                {expired
                  ? 'Your 7-day free access for up to 5 domains & 5 servers has ended. Upgrade your plan to unlock all domain & server details.'
                  : 'Explore full WHOIS, DNS, SSL & server details free for up to 5 domains and 5 servers for 7 days from account creation. After 7 days or 5 domains, upgrade to continue.'}
              </p>
            </div>

            <div className="mt-5 rounded-2xl border border-[#262938] bg-[#1A1C26] p-3.5 space-y-2 text-xs text-[#CBD5E1]">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[16px] text-emerald-400">check_circle</span>
                <span>Full details for up to 5 domains &amp; 5 servers</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[16px] text-emerald-400">check_circle</span>
                <span>Valid for 7 days from account creation</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[16px] text-blue-400">lock_open</span>
                <span>Upgrade anytime for unlimited domains &amp; servers</span>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleUpgrade}
                className="w-full rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 py-3 px-5 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition-all cursor-pointer"
              >
                Upgrade Plan
              </button>
              <button
                type="button"
                onClick={handleSkip}
                className="w-full rounded-full border border-[#2D3143] bg-[#1A1C26] hover:bg-[#232635] py-2.5 px-5 text-sm font-semibold text-[#CBD5E1] transition-colors cursor-pointer"
              >
                Skip for Now
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <BillingPaywallModal open={paywallOpen} onClose={() => setPaywallOpen(false)} />
    </>
  );
  */
};

