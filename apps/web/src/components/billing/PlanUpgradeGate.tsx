import React, { useState } from 'react';
import { emitBillingUpdated, renewFreeTrial, restoreBillingPurchases } from '@/api/billing';
import { BillingPaywallModal } from './BillingPaywallModal';

interface PlanUpgradeGateProps {
  locked: boolean;
  title?: string;
  description?: string;
  highlights?: string[];
  compact?: boolean;
  canRenewFreeTrial?: boolean;
  children: React.ReactNode;
}

export const PlanUpgradeGate: React.FC<PlanUpgradeGateProps> = ({
  locked,
  title = 'Upgrade Plan to See Full Details',
  description = 'You are previewing a summary view. Unlock complete live WHOIS, DNS records, server telemetry & full Play Store insights with an active plan.',
  highlights = ['Complete Live Details', 'Real-Time Probes & Records', 'All Play Store Apps'],
  compact = false,
  canRenewFreeTrial = false,
  children,
}) => {
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [renewing, setRenewing] = useState(false);
  const [restoreNote, setRestoreNote] = useState<string | null>(null);

  if (!locked) {
    return <>{children}</>;
  }

  const handleRenewFreeTrial = async () => {
    if (renewing) return;
    setRenewing(true);
    setRestoreNote(null);
    try {
      await renewFreeTrial();
      emitBillingUpdated();
    } catch (err: any) {
      setRestoreNote(err?.detail || err?.message || 'Could not renew 7-day free access.');
    } finally {
      setRenewing(false);
    }
  };

  const handleRestore = async () => {
    if (restoring) return;
    setRestoring(true);
    setRestoreNote(null);
    try {
      const res = await restoreBillingPurchases();
      if (res.restored) {
        emitBillingUpdated();
      } else {
        setRestoreNote(res.message);
      }
    } catch {
      setRestoreNote('Could not check existing plan right now.');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <>
      <div
        className={`relative overflow-hidden rounded-2xl border border-outline-variant/40 ${
          compact ? 'min-h-[260px] max-h-[340px]' : 'min-h-[340px] max-h-[460px]'
        }`}
      >
        {/* Blurred Preview Content */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none blur-[7px] opacity-55 scale-[0.99] transition-all duration-300"
        >
          {children}
        </div>

        {/* Modern Frosted Upgrade Overlay */}
        <div className="absolute inset-0 z-10 flex items-center justify-center p-4 sm:p-6 bg-gradient-to-t from-background/95 via-background/75 to-background/35 backdrop-blur-[3px]">
          <div className="w-full max-w-md rounded-2xl border border-primary/25 bg-surface-container-lowest/95 dark:bg-[#131724]/95 p-6 text-center shadow-2xl backdrop-blur-md">
            <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-600/30">
              <span className="material-symbols-outlined text-[24px]">workspace_premium</span>
            </div>

            <h3 className="font-headline-sm text-headline-sm font-bold text-on-surface">
              {title}
            </h3>
            <p className="mt-1.5 font-body-sm text-body-sm text-secondary leading-relaxed">
              {description}
            </p>

            {highlights.length > 0 ? (
              <div className="mt-3.5 flex flex-wrap items-center justify-center gap-1.5">
                {highlights.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1 rounded-full border border-outline-variant/40 bg-surface-container-low px-2.5 py-1 text-[11px] font-semibold text-on-surface"
                  >
                    <span className="material-symbols-outlined text-[13px] text-emerald-500">
                      check_circle
                    </span>
                    {item}
                  </span>
                ))}
              </div>
            ) : null}

            {canRenewFreeTrial ? (
              <button
                type="button"
                onClick={() => void handleRenewFreeTrial()}
                disabled={renewing}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 transition-all cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">autorenew</span>
                {renewing ? 'Renewing 7-Day Free Access…' : 'Renew 7-Day Free Access (5 Domains & Servers)'}
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setPaywallOpen(true)}
              className={`${canRenewFreeTrial ? 'mt-2.5' : 'mt-5'} inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition-all cursor-pointer`}
            >
              <span className="material-symbols-outlined text-[18px]">lock_open</span>
              Upgrade Plan to See More Info
            </button>

            <button
              type="button"
              onClick={() => void handleRestore()}
              disabled={restoring}
              className="mt-2.5 text-caption-xs font-medium text-secondary hover:text-primary transition-colors cursor-pointer"
            >
              {restoring ? 'Checking existing plan…' : 'Already upgraded? Restore access'}
            </button>

            {restoreNote ? (
              <p className="mt-1.5 text-caption-xs text-secondary">{restoreNote}</p>
            ) : null}
          </div>
        </div>
      </div>

      <BillingPaywallModal open={paywallOpen} onClose={() => setPaywallOpen(false)} />
    </>
  );
};

