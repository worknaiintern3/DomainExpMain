import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import {
  type BillingCycle,
  type BillingPaywallConfig,
  type BillingPlan,
  type MyBillingStateResponse,
  createRazorpayOrder,
  emitBillingUpdated,
  fetchBillingPlans,
  fetchMyBillingState,
  renewFreeTrial,
  restoreBillingPurchases,
} from '@/api/billing';
import { launchWebRazorpayCheckout } from '@/lib/razorpayCheckout';

const DEFAULT_CONFIG: BillingPaywallConfig = {
  id: 'default',
  heading: 'Choose your plan',
  subtitle: 'Monitor more domains and unlock every Premium tool.',
  yearlyBadgeText: 'SAVE UP TO 67%',
  oneTimeDividerText: 'OR PAY ONCE',
  disclaimerText:
    'Subscriptions renew automatically unless cancelled at least 24 hours before the end of the current period. Manage or cancel anytime in your store account settings. Lifetime is a one-time purchase.',
  termsUrl: 'https://domainpulse.app/terms',
  privacyUrl: 'https://domainpulse.app/privacy',
  updatedAt: '',
};

function formatPrice(symbol: string, value: number | null | undefined): string {
  if (typeof value !== 'number' || Number.isNaN(value)) return '—';
  const fixed = value.toFixed(2);
  const [intPart, decPart] = fixed.split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${symbol}${formattedInt}.${decPart}`;
}

export const BillingPage: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(
    null,
  );

  const [config, setConfig] = useState<BillingPaywallConfig>(DEFAULT_CONFIG);
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [billingState, setBillingState] = useState<MyBillingStateResponse | null>(null);

  const [cycleTab, setCycleTab] = useState<'monthly' | 'yearly'>('monthly');
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');

  const loadBillingData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [paywallRes, myRes] = await Promise.all([
        fetchBillingPlans(),
        fetchMyBillingState().catch(() => null),
      ]);

      if (paywallRes.config) {
        setConfig(paywallRes.config);
      }

      const activePlans = (paywallRes.plans || []).filter((p) => p.isActive);
      setPlans(activePlans);
      if (myRes) {
        setBillingState(myRes);
      }

      setSelectedPlanId((prev) => {
        if (prev && activePlans.some((p) => p.id === prev)) return prev;
        const defaultPlan =
          activePlans.find((p) => p.isDefaultSelected) ||
          activePlans.find((p) => p.planType === 'subscription') ||
          activePlans[0];
        return defaultPlan?.id ?? '';
      });
    } catch (err: any) {
      setError(
        err?.detail ||
          err?.message ||
          'Unable to connect to DomainExpert API server. Please ensure the API is running.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBillingData();
  }, [loadBillingData]);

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
      return `Continue — ${selectedPlan.name}, ${formatPrice(selectedPlan.currencySymbol || '₹', selectedPlan.oneTimePrice)}`;
    }
    const price = cycleTab === 'yearly' ? selectedPlan.yearlyPrice : selectedPlan.monthlyPrice;
    const suffix = cycleTab === 'yearly' ? '/yr' : '/mo';
    return `Continue — ${selectedPlan.name}, ${formatPrice(selectedPlan.currencySymbol || '₹', price)}${suffix}`;
  }, [selectedPlan, cycleTab]);

  const handleSubscribe = async () => {
    if (!selectedPlan || submitting) return;
    const cycle: BillingCycle = selectedPlan.planType === 'one_time' ? 'one_time' : cycleTab;

    setSubmitting(true);
    setNotice(null);
    try {
      const order = await createRazorpayOrder(selectedPlan.id, cycle);
      const result = await launchWebRazorpayCheckout(order);
      if (result.paid) {
        setNotice({
          type: 'success',
          text: result.message || `Activated ${selectedPlan.name} plan.`,
        });
        await loadBillingData();
      } else {
        setNotice({
          type: 'info',
          text: result.message || 'Payment checkout closed.',
        });
      }
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err?.detail || err?.message || 'Could not complete Razorpay payment.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRestore = async () => {
    if (restoring) return;
    setRestoring(true);
    setNotice(null);
    try {
      const res = await restoreBillingPurchases();
      setNotice({
        type: res.restored ? 'success' : 'info',
        text: res.message,
      });
      if (res.restored) {
        emitBillingUpdated();
        await loadBillingData();
      }
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err?.detail || err?.message || 'Unable to verify existing purchases.',
      });
    } finally {
      setRestoring(false);
    }
  };

  const activeSub = billingState?.activeSubscription;
  const activeLimit = billingState?.activePlan?.domainLimit ?? selectedPlan?.domainLimit ?? null;
  const domainsCount = billingState?.usage?.domainsCount ?? 0;

  const renderPlanRow = (plan: BillingPlan) => {
    const isSelected = selectedPlan?.id === plan.id;
    const isOneTime = plan.planType === 'one_time';
    const isCurrentActive =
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
        ? `${formatPrice(plan.currencySymbol || '₹', plan.yearlyPrice / 12)}/mo`
        : '/month';

    return (
      <button
        key={plan.id}
        type="button"
        onClick={() => setSelectedPlanId(plan.id)}
        className={`w-full text-left rounded-2xl p-4 flex items-center gap-3.5 transition-all cursor-pointer ${
          isSelected
            ? 'bg-[#321E48]/90 border-2 border-[#65DCD5] shadow-lg shadow-[#321E48]/40'
            : 'bg-[#321E48]/45 border border-[#65DCD5]/20 hover:border-[#65DCD5]/55'
        }`}
      >
        <span
          className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
            isSelected ? 'bg-[#65DCD5]' : 'border-2 border-[#65DCD5]/45 bg-transparent'
          }`}
        >
          {isSelected ? <span className="w-2.5 h-2.5 rounded-full bg-[#321E48]" /> : null}
        </span>

        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[17px] font-bold text-[#D9FFF4]">{plan.name}</span>
            {plan.badgeText ? (
              <span className="px-2.5 py-0.5 rounded-full bg-[#65DCD5] text-[#321E48] text-[10px] font-extrabold uppercase tracking-wider">
                {plan.badgeText}
              </span>
            ) : null}
            {isCurrentActive ? (
              <span className="px-2.5 py-0.5 rounded-full bg-[#D9FFF4]/20 border border-[#65DCD5]/40 text-[#D9FFF4] text-[10px] font-extrabold uppercase tracking-wider">
                CURRENT
              </span>
            ) : null}
          </div>
          <p className="text-[13px] text-[#D9FFF4]/75 mt-0.5">{plan.subtitle}</p>
        </div>

        <div className="text-right shrink-0">
          <div className="text-[17px] font-bold text-[#D9FFF4]">
            {formatPrice(plan.currencySymbol || '₹', displayPrice)}
          </div>
          <div className="text-[12px] text-[#65DCD5]">{subPriceText}</div>
        </div>
      </button>
    );
  };

  return (
    <div className="max-w-6xl mx-auto pb-12">
      <PageHeader
        title="Subscription & Billing"
        description="Dynamic pricing plans managed from the Admin Panel and synced across web and mobile."
        actions={
          <button
            type="button"
            onClick={() => void loadBillingData()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-label-md font-medium border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer"
          >
            <span className={`material-symbols-outlined text-[18px] ${loading ? 'animate-spin' : ''}`}>
              refresh
            </span>
            Refresh Plans
          </button>
        }
      />

      {notice ? (
        <div
          className={`mb-5 rounded-xl px-4 py-3 text-body-sm font-medium border flex items-center justify-between gap-3 ${
            notice.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-300'
              : notice.type === 'error'
                ? 'bg-error/10 border-error/30 text-error'
                : 'bg-primary/10 border-primary/30 text-primary'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs opacity-75 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {!billingState?.activeSubscription && billingState?.freeTrial ? (
        <div
          className={`mb-6 rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 ${
            billingState.freeTrial.active
              ? 'border-emerald-500/30 bg-emerald-500/5'
              : 'border-amber-500/35 bg-amber-500/10'
          }`}
        >
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                  billingState.freeTrial.active
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                    : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                }`}
              >
                {billingState.freeTrial.active ? '7-Day Free Access Active' : '7-Day Free Access Expired'}
              </span>
              {billingState.freeTrial.active ? (
                <span className="text-xs font-semibold text-secondary">
                  {billingState.freeTrial.daysRemaining} day{billingState.freeTrial.daysRemaining === 1 ? '' : 's'} remaining
                </span>
              ) : null}
            </div>
            <p className="mt-1.5 text-body-sm text-on-surface font-medium">
              {billingState.freeTrial.active
                ? `Full details are unlocked free for up to ${billingState.freeTrial.domainLimit} domains and ${billingState.freeTrial.serverLimit} servers until ${new Date(billingState.freeTrial.expiresAt).toLocaleDateString()}.`
                : `Your 7-day free access for ${billingState.freeTrial.domainLimit} domains and ${billingState.freeTrial.serverLimit} servers has expired. Renew your 7-day free access or upgrade to a paid plan below.`}
            </p>
          </div>
          {billingState.freeTrial.canRenew ? (
            <button
              type="button"
              disabled={submitting}
              onClick={async () => {
                setSubmitting(true);
                setNotice(null);
                try {
                  const nextState = await renewFreeTrial();
                  setBillingState(nextState);
                  emitBillingUpdated();
                  setNotice({
                    type: 'success',
                    text: '7-day free access renewed for up to 5 domains and 5 servers.',
                  });
                } catch (err: any) {
                  setNotice({
                    type: 'error',
                    text: err?.detail || err?.message || 'Unable to renew 7-day free access.',
                  });
                } finally {
                  setSubmitting(false);
                }
              }}
              className="shrink-0 inline-flex items-center justify-center gap-2 rounded-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-5 py-2.5 text-sm font-bold text-white shadow-md transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">autorenew</span>
              Renew 7-Day Free Access
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 cols: Website-Themed Plan Selector (#321E48 -> #43637E) */}
        <div className="lg:col-span-7 relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#321E48] via-[#3a2a5c] to-[#43637E] text-[#D9FFF4] border border-[#65DCD5]/35 p-6 sm:p-8 shadow-2xl">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-[28px] leading-tight font-bold tracking-tight text-[#D9FFF4]">
                {config.heading}
              </h2>
              <p className="text-[15px] text-[#D9FFF4]/80 mt-2 leading-relaxed">{config.subtitle}</p>
            </div>
            {activeSub ? (
              <span className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#65DCD5]/20 border border-[#65DCD5]/40 text-[#D9FFF4] text-xs font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-[#65DCD5]" />
                {activeSub.planName}
              </span>
            ) : null}
          </div>

          {/* Monthly / Yearly Toggle */}
          <div className="mt-6 p-1 rounded-full bg-[#321E48]/70 border border-[#65DCD5]/25 flex items-center">
            <button
              type="button"
              onClick={() => setCycleTab('monthly')}
              className={`flex-1 py-2.5 rounded-full text-sm font-bold transition-all cursor-pointer ${
                cycleTab === 'monthly'
                  ? 'bg-[#65DCD5] text-[#321E48] shadow'
                  : 'text-[#D9FFF4]/75 hover:text-[#D9FFF4]'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setCycleTab('yearly')}
              className={`flex-1 py-2.5 rounded-full text-sm font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                cycleTab === 'yearly'
                  ? 'bg-[#65DCD5] text-[#321E48] shadow'
                  : 'text-[#D9FFF4]/75 hover:text-[#D9FFF4]'
              }`}
            >
              <span>Yearly</span>
              {config.yearlyBadgeText ? (
                <span
                  className={`text-[11px] font-extrabold uppercase ${
                    cycleTab === 'yearly' ? 'text-[#321E48]' : 'text-[#65DCD5]'
                  }`}
                >
                  {config.yearlyBadgeText}
                </span>
              ) : null}
            </button>
          </div>

          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-[#D9FFF4]/80 text-sm">
              <div className="w-7 h-7 rounded-full border-2 border-[#65DCD5]/30 border-t-[#65DCD5] animate-spin" />
              <span>Loading subscription plans...</span>
            </div>
          ) : error ? (
            <div className="mt-6 rounded-2xl bg-[#321E48]/60 border border-[#65DCD5]/35 p-5 text-center space-y-3">
              <p className="text-sm text-[#D9FFF4]">{error}</p>
              <button
                type="button"
                onClick={() => void loadBillingData()}
                className="px-4 py-2 rounded-full bg-[#65DCD5] hover:bg-[#D9FFF4] text-[#321E48] text-xs font-bold cursor-pointer"
              >
                Try Again
              </button>
            </div>
          ) : (
            <>
              <div className="mt-5 space-y-3">{subscriptionPlans.map(renderPlanRow)}</div>

              {oneTimePlans.length > 0 ? (
                <>
                  <div className="my-5 flex items-center gap-3">
                    <div className="flex-1 h-px bg-[#65DCD5]/25" />
                    <span className="text-[11px] font-bold tracking-wider uppercase text-[#65DCD5]">
                      {config.oneTimeDividerText}
                    </span>
                    <div className="flex-1 h-px bg-[#65DCD5]/25" />
                  </div>

                  <div className="space-y-3">{oneTimePlans.map(renderPlanRow)}</div>
                </>
              ) : null}
            </>
          )}

          {billingState && billingState.razorpayConfigured === false ? (
            <div className="mt-5 rounded-xl bg-[#321E48]/70 border border-[#65DCD5]/35 px-4 py-3 text-xs text-[#D9FFF4]/90 leading-relaxed">
              Razorpay payment gateway is not configured on the live API server yet. Add your{' '}
              <code className="font-mono text-[#65DCD5]">RAZORPAY_KEY_ID</code> and{' '}
              <code className="font-mono text-[#65DCD5]">RAZORPAY_KEY_SECRET</code> in the server environment or{' '}
              <strong>Admin Panel → Subscription &amp; Billing</strong>.
            </div>
          ) : null}

          {/* Continue Pill CTA */}
          <button
            type="button"
            disabled={loading || !selectedPlan || submitting}
            onClick={() => void handleSubscribe()}
            className="mt-6 w-full py-4 px-5 rounded-full bg-[#65DCD5] hover:bg-[#D9FFF4] disabled:opacity-60 text-[#321E48] text-[16px] font-extrabold shadow-lg transition-all cursor-pointer"
          >
            {submitting ? 'Activating Plan...' : ctaLabel}
          </button>

          {/* Footer Links */}
          <div className="mt-4 flex items-center justify-center gap-2.5 text-[13px] text-[#D9FFF4]/80">
            <button
              type="button"
              onClick={() => void handleRestore()}
              disabled={restoring}
              className="hover:text-[#65DCD5] cursor-pointer"
            >
              {restoring ? 'Restoring...' : 'Restore'}
            </button>
            <span className="text-[#65DCD5]/50">·</span>
            {config.termsUrl ? (
              <a
                href={config.termsUrl}
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#65DCD5]"
              >
                Terms
              </a>
            ) : (
              <span>Terms</span>
            )}
            <span className="text-[#65DCD5]/50">·</span>
            {config.privacyUrl ? (
              <a
                href={config.privacyUrl}
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#65DCD5]"
              >
                Privacy
              </a>
            ) : (
              <span>Privacy</span>
            )}
          </div>

          <p className="mt-3 text-center text-[11.5px] leading-relaxed text-[#D9FFF4]/65 px-2">
            {config.disclaimerText}
          </p>
        </div>

        {/* Right 5 cols: Active Subscription & Plan Details */}
        <div className="lg:col-span-5 space-y-5">
          {/* Active Subscription Card */}
          <div className="rounded-3xl border border-[#43637E]/25 bg-white p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-headline-sm text-headline-sm font-bold text-[#321E48]">
                Current Subscription
              </h3>
              <span
                className={`px-3 py-1 rounded-full text-[11px] font-bold uppercase border ${
                  activeSub?.status === 'active'
                    ? 'bg-[#D9FFF4] text-[#321E48] border-[#65DCD5]/55'
                    : 'bg-[#43637E]/10 text-[#43637E] border-[#43637E]/20'
                }`}
              >
                {activeSub?.status === 'active' ? 'Active' : 'Free Tier'}
              </span>
            </div>

            {activeSub ? (
              <div className="space-y-2.5 text-body-sm">
                <div className="flex justify-between">
                  <span className="text-[#43637E]">Plan</span>
                  <span className="font-bold text-[#321E48]">{activeSub.planName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#43637E]">Billing Cycle</span>
                  <span className="font-semibold text-[#321E48] capitalize">
                    {activeSub.billingCycle === 'one_time' ? 'Lifetime (One-time)' : activeSub.billingCycle}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#43637E]">Price</span>
                  <span className="font-bold text-[#321E48]">
                    {formatPrice(activeSub.currencySymbol || '₹', activeSub.amount)}
                  </span>
                </div>
                {activeSub.expiresAt ? (
                  <div className="flex justify-between">
                    <span className="text-[#43637E]">Renews / Expires</span>
                    <span className="font-semibold text-[#321E48]">
                      {new Date(activeSub.expiresAt).toLocaleDateString()}
                    </span>
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="text-body-sm text-[#43637E]">
                Select any plan on the left and click Continue to activate or upgrade your account.
              </p>
            )}
          </div>

          {/* Workspace Usage Card */}
          {billingState?.usage ? (
            <div className="rounded-3xl border border-[#43637E]/25 bg-white p-6 shadow-sm space-y-3.5">
              <h3 className="font-headline-sm text-headline-sm font-bold text-[#321E48]">
                Workspace Usage
              </h3>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-2xl bg-[#D9FFF4]/45 p-3.5 border border-[#65DCD5]/40">
                  <div className="text-headline-sm font-bold text-[#321E48]">{domainsCount}</div>
                  <div className="text-caption-xs text-[#43637E] font-medium mt-0.5">
                    Domains{activeLimit ? ` / ${activeLimit}` : ''}
                  </div>
                </div>
                <div className="rounded-2xl bg-[#D9FFF4]/45 p-3.5 border border-[#65DCD5]/40">
                  <div className="text-headline-sm font-bold text-[#321E48]">
                    {billingState.usage.serversCount}
                  </div>
                  <div className="text-caption-xs text-[#43637E] font-medium mt-0.5">Servers</div>
                </div>
                <div className="rounded-2xl bg-[#D9FFF4]/45 p-3.5 border border-[#65DCD5]/40">
                  <div className="text-headline-sm font-bold text-[#321E48]">
                    {billingState.usage.workspacesCount}
                  </div>
                  <div className="text-caption-xs text-[#43637E] font-medium mt-0.5">Workspaces</div>
                </div>
              </div>
            </div>
          ) : null}

          {/* Selected Plan Features */}
          {selectedPlan ? (
            <div className="rounded-3xl border border-[#43637E]/25 bg-white p-6 shadow-sm space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-headline-sm text-headline-sm font-bold text-[#321E48]">
                  Included in {selectedPlan.name}
                </h3>
                {selectedPlan.domainLimit ? (
                  <span className="rounded-full bg-[#D9FFF4] border border-[#65DCD5]/45 px-2.5 py-0.5 text-caption-xs font-mono font-bold text-[#321E48]">
                    Up to {selectedPlan.domainLimit} domains
                  </span>
                ) : null}
              </div>

              {selectedPlan.features && selectedPlan.features.length > 0 ? (
                <ul className="space-y-2.5">
                  {selectedPlan.features.map((feat, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-body-sm text-[#43637E]">
                      <span className="material-symbols-outlined text-[18px] text-[#321E48] shrink-0 mt-0.5">
                        check_circle
                      </span>
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-body-sm text-[#43637E]">{selectedPlan.subtitle}</p>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

