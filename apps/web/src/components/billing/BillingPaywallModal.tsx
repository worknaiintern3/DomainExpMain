import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  type BillingCycle,
  type BillingPaywallConfig,
  type BillingPlan,
  type MyBillingStateResponse,
  createRazorpayOrder,
  emitBillingUpdated,
  fetchBillingPlans,
  fetchMyBillingState,
  restoreBillingPurchases,
} from '@/api/billing';
import { launchWebRazorpayCheckout } from '@/lib/razorpayCheckout';
import { BillingStatusModal, type BillingStatusModalState } from './BillingStatusModal';

const DEFAULT_CONFIG: BillingPaywallConfig = {
  id: 'default',
  heading: 'Choose your plan',
  subtitle: 'Monitor more domains and unlock every Premium tool.',
  yearlyBadgeText: 'SAVE UP TO 67%',
  oneTimeDividerText: 'OR PAY ONCE',
  disclaimerText:
    'Subscriptions renew automatically unless cancelled at least 24 hours before the end of the current period. Manage or cancel anytime in your account settings. Lifetime is a one-time purchase.',
  termsUrl: 'https://domainpulse.app/terms',
  privacyUrl: 'https://domainpulse.app/privacy',
  updatedAt: '',
};

export function formatBillingPrice(symbol: string, value: number | null | undefined): string {
  if (typeof value !== 'number' || Number.isNaN(value)) return '—';
  const fixed = value.toFixed(2);
  const [intPart, decPart] = fixed.split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${symbol}${formattedInt}.${decPart}`;
}

interface BillingPaywallModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: (message: string) => void;
}

export const BillingPaywallModal: React.FC<BillingPaywallModalProps> = ({
  open,
  onClose,
  onSuccess,
}) => {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [config, setConfig] = useState<BillingPaywallConfig>(DEFAULT_CONFIG);
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [billingState, setBillingState] = useState<MyBillingStateResponse | null>(null);

  const [cycleTab, setCycleTab] = useState<'monthly' | 'yearly'>('monthly');
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [statusModal, setStatusModal] = useState<BillingStatusModalState | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [paywallRes, myRes] = await Promise.all([
        fetchBillingPlans(),
        fetchMyBillingState().catch(() => null),
      ]);
      if (paywallRes.config) setConfig(paywallRes.config);
      const activePlans = (paywallRes.plans || []).filter((p) => p.isActive);
      setPlans(activePlans);
      if (myRes) setBillingState(myRes);

      setSelectedPlanId((prev) => {
        if (prev && activePlans.some((p) => p.id === prev)) return prev;
        const defaultPlan =
          activePlans.find((p) => p.isDefaultSelected) ||
          activePlans.find((p) => p.planType === 'subscription') ||
          activePlans[0];
        return defaultPlan?.id ?? '';
      });
    } catch (err: any) {
      setError(err?.detail || err?.message || 'Unable to load subscription plans.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setStatusMsg(null);
      setError(null);
      void load();
    }
  }, [open, load]);

  const subscriptionPlans = useMemo(
    () => plans.filter((p) => p.planType === 'subscription'),
    [plans],
  );
  const oneTimePlans = useMemo(
    () => plans.filter((p) => p.planType === 'one_time'),
    [plans],
  );

  const selectedPlan = useMemo(
    () =>
      plans.find((p) => p.id === selectedPlanId) ||
      subscriptionPlans[0] ||
      oneTimePlans[0] ||
      null,
    [plans, selectedPlanId, subscriptionPlans, oneTimePlans],
  );

  const ctaLabel = useMemo(() => {
    if (!selectedPlan) return 'Continue';
    if (selectedPlan.planType === 'one_time') {
      return `Continue — ${selectedPlan.name}, ${formatBillingPrice(selectedPlan.currencySymbol || '₹', selectedPlan.oneTimePrice)}`;
    }
    const price = cycleTab === 'yearly' ? selectedPlan.yearlyPrice : selectedPlan.monthlyPrice;
    const suffix = cycleTab === 'yearly' ? '/yr' : '/mo';
    return `Continue — ${selectedPlan.name}, ${formatBillingPrice(selectedPlan.currencySymbol || '₹', price)}${suffix}`;
  }, [selectedPlan, cycleTab]);

  if (!open) return null;

  const handlePayNow = async () => {
    if (!selectedPlan || submitting) return;
    const cycle: BillingCycle = selectedPlan.planType === 'one_time' ? 'one_time' : cycleTab;

    setSubmitting(true);
    setError(null);
    setStatusMsg('Creating Razorpay checkout...');
    try {
      const order = await createRazorpayOrder(selectedPlan.id, cycle);
      setStatusMsg('Waiting for Razorpay payment confirmation...');
      const result = await launchWebRazorpayCheckout(order);
      if (result.paid) {
        onSuccess?.(result.message);
        setStatusModal({
          title: 'Payment Successful',
          message: result.message || `${selectedPlan.name} is now active on your account.`,
          type: 'success',
          badgeText: 'PAYMENT CONFIRMED',
        });
      } else {
        setStatusMsg(result.message);
      }
    } catch (err: any) {
      setStatusMsg(null);
      setError(err?.detail || err?.message || 'Payment could not be completed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRestore = async () => {
    if (restoring) return;
    setRestoring(true);
    setError(null);
    try {
      const res = await restoreBillingPurchases();
      if (res.restored) {
        emitBillingUpdated();
        onSuccess?.(res.message);
        setStatusModal({
          title: 'Plan Restored',
          message: res.message,
          type: 'success',
          badgeText: 'PLAN ACTIVE',
        });
      } else {
        setStatusMsg(res.message);
      }
    } catch (err: any) {
      setError(err?.detail || err?.message || 'Unable to verify previous purchases.');
    } finally {
      setRestoring(false);
    }
  };

  const activeSub = billingState?.activeSubscription;

  const renderPlan = (plan: BillingPlan) => {
    const isSelected = selectedPlan?.id === plan.id;
    const isOneTime = plan.planType === 'one_time';
    const isCurrent =
      activeSub &&
      activeSub.status === 'active' &&
      activeSub.planId === plan.id &&
      (isOneTime || activeSub.billingCycle === cycleTab);

    const displayPrice = isOneTime
      ? plan.oneTimePrice
      : cycleTab === 'yearly'
        ? plan.yearlyPrice
        : plan.monthlyPrice;

    const subPriceText = isOneTime
      ? 'one-time'
      : cycleTab === 'yearly' && typeof plan.yearlyPrice === 'number'
        ? `${formatBillingPrice(plan.currencySymbol || '₹', plan.yearlyPrice / 12)}/mo`
        : '/month';

    return (
      <button
        key={plan.id}
        type="button"
        onClick={() => setSelectedPlanId(plan.id)}
        className={`w-full text-left rounded-2xl p-3.5 sm:p-4 flex items-center gap-3.5 transition-all cursor-pointer ${
          isSelected
            ? 'bg-[#1A1C26] border-2 border-white shadow-lg shadow-black/25'
            : 'bg-[#171922] border border-[#292C3A] hover:border-[#3D4257]'
        }`}
      >
        <span
          className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
            isSelected ? 'bg-white' : 'border-2 border-[#565D72] bg-transparent'
          }`}
        >
          {isSelected ? <span className="w-2.5 h-2.5 rounded-full bg-[#13141B]" /> : null}
        </span>

        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[16px] font-bold text-[#F5F6FA]">{plan.name}</span>
            {plan.badgeText ? (
              <span className="px-2 py-0.5 rounded-md bg-[#DE7746] text-white text-[10px] font-extrabold uppercase tracking-wider">
                {plan.badgeText}
              </span>
            ) : null}
            {isCurrent ? (
              <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[10px] font-extrabold uppercase tracking-wider">
                CURRENT
              </span>
            ) : null}
          </div>
          <p className="text-[12.5px] text-[#8F96AA] mt-0.5">{plan.subtitle}</p>
        </div>

        <div className="text-right shrink-0">
          <div className="text-[16px] font-bold text-[#F5F6FA]">
            {formatBillingPrice(plan.currencySymbol || '₹', displayPrice)}
          </div>
          <div className="text-[11.5px] text-[#8E95A9]">{subPriceText}</div>
        </div>
      </button>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="billing-paywall-heading"
    >
      <div className="relative w-full max-w-lg rounded-3xl bg-[#13141B] text-[#F5F6FA] border border-[#262938] p-6 sm:p-7 shadow-2xl my-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="billing-paywall-heading"
              className="text-[26px] leading-tight font-bold tracking-tight text-[#F5F6FA]"
            >
              {config.heading}
            </h2>
            <p className="text-[14px] text-[#959CB0] mt-1.5 leading-relaxed">{config.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upgrade modal"
            className="p-1.5 rounded-full text-[#959CB0] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[22px]">close</span>
          </button>
        </div>

        {/* Toggle */}
        <div className="mt-5 p-1 rounded-full bg-[#1D1F2A] flex items-center">
          <button
            type="button"
            onClick={() => setCycleTab('monthly')}
            className={`flex-1 py-2 rounded-full text-sm font-semibold transition-all cursor-pointer ${
              cycleTab === 'monthly'
                ? 'bg-[#13141B] text-[#F5F6FA] shadow'
                : 'text-[#8D94A8] hover:text-white'
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setCycleTab('yearly')}
            className={`flex-1 py-2 rounded-full text-sm font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              cycleTab === 'yearly'
                ? 'bg-[#13141B] text-[#F5F6FA] shadow'
                : 'text-[#8D94A8] hover:text-white'
            }`}
          >
            <span>Yearly</span>
            {config.yearlyBadgeText ? (
              <span className="text-[11px] font-extrabold text-[#EA7B4A] uppercase">
                {config.yearlyBadgeText}
              </span>
            ) : null}
          </button>
        </div>

        {loading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2.5 text-[#8E95A9] text-sm">
            <div className="w-6 h-6 rounded-full border-2 border-white/25 border-t-white animate-spin" />
            <span>Loading plans...</span>
          </div>
        ) : (
          <>
            <div className="mt-4 space-y-2.5">{subscriptionPlans.map(renderPlan)}</div>

            {oneTimePlans.length > 0 ? (
              <>
                <div className="my-4 flex items-center gap-3">
                  <div className="flex-1 h-px bg-[#262938]" />
                  <span className="text-[11px] font-bold tracking-wider uppercase text-[#8E95A9]">
                    {config.oneTimeDividerText}
                  </span>
                  <div className="flex-1 h-px bg-[#262938]" />
                </div>
                <div className="space-y-2.5">{oneTimePlans.map(renderPlan)}</div>
              </>
            ) : null}
          </>
        )}

        {billingState && billingState.razorpayConfigured === false ? (
          <div className="mt-4 rounded-xl bg-amber-500/15 border border-amber-500/35 px-3.5 py-2.5 text-xs text-amber-200 leading-relaxed">
            Razorpay payment gateway is not configured on the live API server yet. Add your{' '}
            <code className="font-mono">RAZORPAY_KEY_ID</code> &amp;{' '}
            <code className="font-mono">RAZORPAY_KEY_SECRET</code> in server env or Admin Panel → Subscription &amp; Billing.
          </div>
        ) : null}

        {error ? (
          <div className="mt-4 rounded-xl bg-red-500/15 border border-red-500/35 px-3.5 py-2.5 text-xs text-red-300">
            {error}
          </div>
        ) : null}
        {statusMsg && !error ? (
          <div className="mt-4 rounded-xl bg-blue-500/15 border border-blue-500/35 px-3.5 py-2.5 text-xs text-blue-200">
            {statusMsg}
          </div>
        ) : null}

        <button
          type="button"
          disabled={loading || !selectedPlan || submitting}
          onClick={() => void handlePayNow()}
          className="mt-5 w-full py-3.5 px-5 rounded-full bg-[#F3F4F6] hover:bg-white disabled:opacity-60 text-[#11131A] text-[15px] font-bold transition-all cursor-pointer"
        >
          {submitting ? 'Opening Razorpay Checkout...' : ctaLabel}
        </button>

        <div className="mt-3.5 flex items-center justify-center gap-2.5 text-[12.5px] text-[#8E95A9]">
          <button
            type="button"
            onClick={() => void handleRestore()}
            disabled={restoring}
            className="hover:text-white cursor-pointer"
          >
            {restoring ? 'Restoring...' : 'Restore'}
          </button>
          <span className="text-[#5C6378]">·</span>
          {config.termsUrl ? (
            <a href={config.termsUrl} target="_blank" rel="noreferrer" className="hover:text-white">
              Terms
            </a>
          ) : (
            <span>Terms</span>
          )}
          <span className="text-[#5C6378]">·</span>
          {config.privacyUrl ? (
            <a href={config.privacyUrl} target="_blank" rel="noreferrer" className="hover:text-white">
              Privacy
            </a>
          ) : (
            <span>Privacy</span>
          )}
        </div>

        <p className="mt-2.5 text-center text-[11px] leading-relaxed text-[#6E758C]">
          {config.disclaimerText}
        </p>
      </div>
      <BillingStatusModal
        status={statusModal}
        onClose={() => {
          const wasSuccess = statusModal?.type === 'success';
          setStatusModal(null);
          if (wasSuccess) {
            onClose();
          }
        }}
      />
    </div>
  );
};

