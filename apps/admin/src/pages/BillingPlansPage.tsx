import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  BillingPaywallConfigDto,
  BillingPlanDto,
  BillingPlanTypeDto,
  BillingSubscriptionDto,
  CreateBillingPlanRequest,
} from '@domainpulse/contracts';
import { adminClient } from '../api/admin.client';
import {
  IconCheck,
  IconCreditCard,
  IconPlus,
  IconRefresh,
  IconTrash,
} from '../components/Icons';

type TabMode = 'plans' | 'paywall' | 'subscribers';

interface PlanFormState {
  name: string;
  subtitle: string;
  badgeText: string;
  planType: BillingPlanTypeDto;
  currencySymbol: string;
  monthlyPrice: string;
  yearlyPrice: string;
  oneTimePrice: string;
  domainLimit: string;
  featuresText: string;
  sortOrder: string;
  isActive: boolean;
  isDefaultSelected: boolean;
}

const EMPTY_PLAN_FORM: PlanFormState = {
  name: '',
  subtitle: '',
  badgeText: '',
  planType: 'subscription',
  currencySymbol: '₹',
  monthlyPrice: '',
  yearlyPrice: '',
  oneTimePrice: '',
  domainLimit: '',
  featuresText: '',
  sortOrder: '5',
  isActive: true,
  isDefaultSelected: false,
};

function formatCurrency(symbol: string, value: number | null | undefined): string {
  if (typeof value !== 'number' || Number.isNaN(value)) return '—';
  return `${symbol}${value.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const BillingPlansPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabMode>('plans');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [plans, setPlans] = useState<BillingPlanDto[]>([]);
  const [config, setConfig] = useState<BillingPaywallConfigDto | null>(null);
  const [stats, setStats] = useState({
    totalPlans: 0,
    activePlans: 0,
    activeSubscribers: 0,
    lifetimeHolders: 0,
  });
  const [subscriptions, setSubscriptions] = useState<BillingSubscriptionDto[]>([]);
  const [subscriberSearch, setSubscriberSearch] = useState<string>('');
  const [subscriberStatusFilter, setSubscriberStatusFilter] = useState<'all' | 'active' | 'expired' | 'cancelled'>('all');

  // Live preview state
  const [previewCycle, setPreviewCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [previewSelectedId, setPreviewSelectedId] = useState<string>('');

  // Modal state for Create / Edit plan
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<BillingPlanDto | null>(null);
  const [form, setForm] = useState<PlanFormState>(EMPTY_PLAN_FORM);

  // Paywall copy form state
  const [paywallForm, setPaywallForm] = useState({
    heading: '',
    subtitle: '',
    yearlyBadgeText: '',
    oneTimeDividerText: '',
    disclaimerText: '',
    termsUrl: '',
    privacyUrl: '',
    razorpayKeyId: '',
    razorpayKeySecret: '',
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [overview, subRes] = await Promise.all([
        adminClient.getBillingOverview(),
        adminClient.getBillingSubscriptions(100),
      ]);
      setPlans(overview.plans);
      setConfig(overview.config);
      setStats(overview.stats);
      setSubscriptions(subRes.items);

      setPaywallForm({
        heading: overview.config.heading,
        subtitle: overview.config.subtitle,
        yearlyBadgeText: overview.config.yearlyBadgeText,
        oneTimeDividerText: overview.config.oneTimeDividerText,
        disclaimerText: overview.config.disclaimerText,
        termsUrl: overview.config.termsUrl ?? '',
        privacyUrl: overview.config.privacyUrl ?? '',
        razorpayKeyId: overview.config.razorpayKeyId ?? '',
        razorpayKeySecret: '',
      });

      const activePlans = overview.plans.filter((p) => p.isActive);
      const defaultPlan = activePlans.find((p) => p.isDefaultSelected) || activePlans[0];
      if (defaultPlan) {
        setPreviewSelectedId(defaultPlan.id);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load billing plans.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const subscriptionPlans = useMemo(
    () => plans.filter((p) => p.isActive && p.planType === 'subscription'),
    [plans],
  );
  const oneTimePlans = useMemo(
    () => plans.filter((p) => p.isActive && p.planType === 'one_time'),
    [plans],
  );

  const openCreateModal = () => {
    setEditingPlan(null);
    setForm({
      ...EMPTY_PLAN_FORM,
      sortOrder: String(plans.length + 1),
    });
    setModalOpen(true);
  };

  const openEditModal = (plan: BillingPlanDto) => {
    setEditingPlan(plan);
    setForm({
      name: plan.name,
      subtitle: plan.subtitle,
      badgeText: plan.badgeText ?? '',
      planType: plan.planType,
      currencySymbol: plan.currencySymbol || '₹',
      monthlyPrice: plan.monthlyPrice != null ? String(plan.monthlyPrice) : '',
      yearlyPrice: plan.yearlyPrice != null ? String(plan.yearlyPrice) : '',
      oneTimePrice: plan.oneTimePrice != null ? String(plan.oneTimePrice) : '',
      domainLimit: plan.domainLimit != null ? String(plan.domainLimit) : '',
      featuresText: (plan.features || []).join('\n'),
      sortOrder: String(plan.sortOrder ?? 0),
      isActive: plan.isActive,
      isDefaultSelected: plan.isDefaultSelected,
    });
    setModalOpen(true);
  };

  const parseOptionalNum = (val: string): number | null => {
    const trimmed = val.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.subtitle.trim()) {
      setError('Plan name and subtitle are required.');
      return;
    }

    const monthlyPrice = parseOptionalNum(form.monthlyPrice);
    const yearlyPrice = parseOptionalNum(form.yearlyPrice);
    const oneTimePrice = parseOptionalNum(form.oneTimePrice);

    if (form.planType === 'subscription' && monthlyPrice == null && yearlyPrice == null) {
      setError('Enter at least a Monthly or Yearly price for subscription plans.');
      return;
    }
    if (form.planType === 'one_time' && oneTimePrice == null) {
      setError('Enter a One-Time price for lifetime / one-time plans.');
      return;
    }

    const payload: CreateBillingPlanRequest = {
      name: form.name.trim(),
      subtitle: form.subtitle.trim(),
      badgeText: form.badgeText.trim() || null,
      planType: form.planType,
      currencySymbol: form.currencySymbol.trim() || '₹',
      monthlyPrice: form.planType === 'subscription' ? monthlyPrice : null,
      yearlyPrice: form.planType === 'subscription' ? yearlyPrice : null,
      oneTimePrice: form.planType === 'one_time' ? oneTimePrice : null,
      domainLimit: parseOptionalNum(form.domainLimit),
      features: form.featuresText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
      sortOrder: Number.isFinite(Number(form.sortOrder)) ? Number(form.sortOrder) : 0,
      isActive: form.isActive,
      isDefaultSelected: form.isDefaultSelected,
    };

    setSaving(true);
    setError(null);
    try {
      if (editingPlan) {
        await adminClient.updateBillingPlan(editingPlan.id, payload);
        showToast(`Updated "${payload.name}" plan.`);
      } else {
        await adminClient.createBillingPlan(payload);
        showToast(`Created "${payload.name}" plan.`);
      }
      setModalOpen(false);
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed to save billing plan.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (plan: BillingPlanDto) => {
    try {
      await adminClient.updateBillingPlan(plan.id, { isActive: !plan.isActive });
      showToast(`${plan.name} is now ${!plan.isActive ? 'visible' : 'hidden'} in mobile app.`);
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed to toggle plan status.');
    }
  };

  const handleSetDefault = async (plan: BillingPlanDto) => {
    try {
      await adminClient.updateBillingPlan(plan.id, { isDefaultSelected: true });
      showToast(`"${plan.name}" set as default highlighted plan.`);
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed to set default plan.');
    }
  };

  const handleDeletePlan = async (plan: BillingPlanDto) => {
    if (!window.confirm(`Delete plan "${plan.name}"? This cannot be undone.`)) return;
    try {
      await adminClient.deleteBillingPlan(plan.id);
      showToast(`Deleted "${plan.name}" plan.`);
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed to delete plan.');
    }
  };

  const handleSavePaywallConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const updated = await adminClient.updateBillingConfig({
        heading: paywallForm.heading.trim(),
        subtitle: paywallForm.subtitle.trim(),
        yearlyBadgeText: paywallForm.yearlyBadgeText.trim(),
        oneTimeDividerText: paywallForm.oneTimeDividerText.trim(),
        disclaimerText: paywallForm.disclaimerText.trim(),
        termsUrl: paywallForm.termsUrl.trim() || null,
        privacyUrl: paywallForm.privacyUrl.trim() || null,
        razorpayKeyId: paywallForm.razorpayKeyId.trim() || null,
        ...(paywallForm.razorpayKeySecret.trim()
          ? { razorpayKeySecret: paywallForm.razorpayKeySecret.trim() }
          : {}),
      });
      setConfig(updated);
      setPaywallForm((prev) => ({
        ...prev,
        razorpayKeyId: updated.razorpayKeyId ?? prev.razorpayKeyId,
        razorpayKeySecret: '',
      }));
      showToast('Paywall copy & Razorpay settings updated.');
    } catch (err: any) {
      setError(err?.message || 'Failed to save paywall settings.');
    } finally {
      setSaving(false);
    }
  };

  const previewPlan =
    plans.find((p) => p.id === previewSelectedId) ||
    subscriptionPlans.find((p) => p.isDefaultSelected) ||
    subscriptionPlans[0] ||
    oneTimePlans[0];

  const previewCtaText = useMemo(() => {
    if (!previewPlan) return 'Continue';
    if (previewPlan.planType === 'one_time') {
      return `Continue — ${previewPlan.name}, ${formatCurrency(previewPlan.currencySymbol, previewPlan.oneTimePrice)}`;
    }
    const price =
      previewCycle === 'yearly'
        ? formatCurrency(previewPlan.currencySymbol, previewPlan.yearlyPrice)
        : formatCurrency(previewPlan.currencySymbol, previewPlan.monthlyPrice);
    const suffix = previewCycle === 'yearly' ? '/yr' : '/mo';
    return `Continue — ${previewPlan.name}, ${price}${suffix}`;
  }, [previewPlan, previewCycle]);

  const filteredSubscriptions = useMemo(() => {
    const q = subscriberSearch.trim().toLowerCase();
    return subscriptions.filter((sub) => {
      if (subscriberStatusFilter !== 'all' && sub.status !== subscriberStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        sub.userName.toLowerCase().includes(q) ||
        sub.userEmail.toLowerCase().includes(q) ||
        sub.userId.toLowerCase().includes(q) ||
        sub.planName.toLowerCase().includes(q) ||
        (sub.razorpayPaymentId || '').toLowerCase().includes(q) ||
        (sub.razorpayOrderId || '').toLowerCase().includes(q)
      );
    });
  }, [subscriptions, subscriberSearch, subscriberStatusFilter]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
            <IconCreditCard size={24} className="text-blue-600 dark:text-cyan-400" />
            Subscription & Billing Plans
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Configure dynamic mobile & web pricing plans, badges, and paywall messaging synced directly to the mobile app.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <IconRefresh size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-600/20 transition-colors"
          >
            <IconPlus size={15} />
            Add Billing Plan
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {toast ? (
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <IconCheck size={16} />
          <span>{toast}</span>
        </div>
      ) : null}

      {error ? (
        <div className="rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
          {error}
        </div>
      ) : null}

      {/* Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Plans', value: stats.totalPlans, accent: 'text-slate-900 dark:text-white' },
          { label: 'Active in App', value: stats.activePlans, accent: 'text-blue-600 dark:text-cyan-400' },
          { label: 'Active Subscribers', value: stats.activeSubscribers, accent: 'text-emerald-600 dark:text-emerald-400' },
          { label: 'Lifetime Holders', value: stats.lifetimeHolders, accent: 'text-amber-600 dark:text-amber-400' },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4"
          >
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{card.label}</div>
            <div className={`text-2xl font-bold mt-1 ${card.accent}`}>{card.value}</div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {[
          { id: 'plans' as TabMode, label: `Pricing Plans (${plans.length})` },
          { id: 'paywall' as TabMode, label: 'Paywall Copy & Legal Links' },
          { id: 'subscribers' as TabMode, label: `Subscribers & Payments (${subscriptions.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === tab.id
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'plans' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left 7 cols: Manageable Plans */}
          <div className="xl:col-span-7 space-y-3">
            {loading && plans.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-10 text-center text-sm text-slate-500">
                Loading billing plans...
              </div>
            ) : plans.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-500">
                No plans configured yet. Click "Add Billing Plan" to create your first tier.
              </div>
            ) : (
              plans.map((plan) => (
                <div
                  key={plan.id}
                  className={`rounded-2xl border p-4 transition-all bg-white dark:bg-slate-900/80 ${
                    plan.isDefaultSelected
                      ? 'border-blue-500/70 ring-1 ring-blue-500/20'
                      : 'border-slate-200 dark:border-slate-800'
                  } ${!plan.isActive ? 'opacity-65' : ''}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-bold text-slate-900 dark:text-white">
                          {plan.name}
                        </span>
                        {plan.badgeText ? (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-orange-500/90 text-white">
                            {plan.badgeText}
                          </span>
                        ) : null}
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                            plan.planType === 'one_time'
                              ? 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300'
                              : 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                          }`}
                        >
                          {plan.planType === 'one_time' ? 'One-Time / Lifetime' : 'Recurring'}
                        </span>
                        {plan.isDefaultSelected ? (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            Default Selected
                          </span>
                        ) : null}
                        {!plan.isActive ? (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                            Hidden
                          </span>
                        ) : null}
                      </div>

                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {plan.subtitle} · Order #{plan.sortOrder}
                        {plan.domainLimit != null ? ` · Limit: ${plan.domainLimit} domains` : ''}
                      </p>
                    </div>

                    <div className="text-right">
                      {plan.planType === 'one_time' ? (
                        <div>
                          <div className="text-base font-bold text-slate-900 dark:text-white">
                            {formatCurrency(plan.currencySymbol, plan.oneTimePrice)}
                          </div>
                          <div className="text-[11px] text-slate-500">one-time</div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-4 text-right">
                          <div>
                            <div className="text-sm font-bold text-slate-900 dark:text-white">
                              {formatCurrency(plan.currencySymbol, plan.monthlyPrice)}
                            </div>
                            <div className="text-[10px] text-slate-500">/month</div>
                          </div>
                          <div>
                            <div className="text-sm font-bold text-cyan-600 dark:text-cyan-400">
                              {formatCurrency(plan.currencySymbol, plan.yearlyPrice)}
                            </div>
                            <div className="text-[10px] text-slate-500">/year</div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(plan)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
                      >
                        Edit Plan
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(plan)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                      >
                        {plan.isActive ? 'Hide Plan' : 'Show Plan'}
                      </button>
                      {!plan.isDefaultSelected && plan.isActive ? (
                        <button
                          type="button"
                          onClick={() => void handleSetDefault(plan)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-blue-600 dark:text-cyan-400 hover:bg-blue-50 dark:hover:bg-cyan-950/40 transition-colors"
                        >
                          Make Default
                        </button>
                      ) : null}
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleDeletePlan(plan)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                    >
                      <IconTrash size={13} />
                      Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Right 5 cols: Live Mobile Paywall Preview */}
          <div className="xl:col-span-5">
            <div className="sticky top-6 rounded-3xl border border-slate-800 bg-[#12141B] text-white p-6 shadow-2xl">
              <div className="flex items-center justify-between mb-4">
                <span className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
                  Live Mobile App Preview
                </span>
                <span className="h-7 w-7 rounded-full flex items-center justify-center text-slate-400 hover:text-white text-lg">
                  ×
                </span>
              </div>

              <h2 className="text-2xl font-bold tracking-tight text-white">
                {config?.heading || 'Choose your plan'}
              </h2>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                {config?.subtitle || 'Monitor more domains and unlock every Premium tool.'}
              </p>

              {/* Segmented Toggle */}
              <div className="mt-5 p-1 rounded-full bg-[#1C1F2A] flex items-center">
                <button
                  type="button"
                  onClick={() => setPreviewCycle('monthly')}
                  className={`flex-1 py-2 rounded-full text-xs font-semibold transition-all ${
                    previewCycle === 'monthly'
                      ? 'bg-[#12141B] text-white shadow'
                      : 'text-slate-400'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewCycle('yearly')}
                  className={`flex-1 py-2 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    previewCycle === 'yearly'
                      ? 'bg-[#12141B] text-white shadow'
                      : 'text-slate-400'
                  }`}
                >
                  <span className={previewCycle === 'yearly' ? 'text-white' : 'text-slate-300'}>
                    Yearly
                  </span>
                  {config?.yearlyBadgeText ? (
                    <span className="text-[10px] font-extrabold text-[#F08650] uppercase">
                      {config.yearlyBadgeText}
                    </span>
                  ) : null}
                </button>
              </div>

              {/* Subscription Plan Cards */}
              <div className="mt-4 space-y-2.5">
                {subscriptionPlans.map((plan) => {
                  const isSelected = previewPlan?.id === plan.id;
                  const price =
                    previewCycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice;
                  const perMonth =
                    previewCycle === 'yearly' && typeof plan.yearlyPrice === 'number'
                      ? `${formatCurrency(plan.currencySymbol, plan.yearlyPrice / 12)}/mo`
                      : '/month';

                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setPreviewSelectedId(plan.id)}
                      className={`w-full text-left rounded-2xl p-3.5 flex items-center gap-3 border transition-all ${
                        isSelected
                          ? 'bg-[#1A1D26] border-white'
                          : 'bg-[#171A23] border-[#262A36] hover:border-[#3A4052]'
                      }`}
                    >
                      <span
                        className={`h-5 w-5 rounded-full flex items-center justify-center border-2 shrink-0 ${
                          isSelected
                            ? 'border-white bg-white'
                            : 'border-slate-500 bg-transparent'
                        }`}
                      >
                        {isSelected ? (
                          <span className="h-2 w-2 rounded-full bg-[#12141B]" />
                        ) : null}
                      </span>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-white truncate">
                            {plan.name}
                          </span>
                          {plan.badgeText ? (
                            <span className="px-1.5 py-0.5 rounded-md bg-[#E07A4D] text-white text-[9px] font-extrabold uppercase tracking-wide">
                              {plan.badgeText}
                            </span>
                          ) : null}
                        </div>
                        <div className="text-xs text-slate-400 truncate mt-0.5">
                          {plan.subtitle}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-sm font-bold text-white">
                          {formatCurrency(plan.currencySymbol, price)}
                        </div>
                        <div className="text-[11px] text-slate-400">{perMonth}</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* OR PAY ONCE Divider & One-Time Plans */}
              {oneTimePlans.length > 0 ? (
                <>
                  <div className="my-4 flex items-center gap-3">
                    <div className="flex-1 h-px bg-[#262A36]" />
                    <span className="text-[10px] font-bold tracking-wider uppercase text-slate-400">
                      {config?.oneTimeDividerText || 'OR PAY ONCE'}
                    </span>
                    <div className="flex-1 h-px bg-[#262A36]" />
                  </div>

                  <div className="space-y-2.5">
                    {oneTimePlans.map((plan) => {
                      const isSelected = previewPlan?.id === plan.id;
                      return (
                        <button
                          key={plan.id}
                          type="button"
                          onClick={() => setPreviewSelectedId(plan.id)}
                          className={`w-full text-left rounded-2xl p-3.5 flex items-center gap-3 border transition-all ${
                            isSelected
                              ? 'bg-[#1A1D26] border-white'
                              : 'bg-[#171A23] border-[#262A36] hover:border-[#3A4052]'
                          }`}
                        >
                          <span
                            className={`h-5 w-5 rounded-full flex items-center justify-center border-2 shrink-0 ${
                              isSelected
                                ? 'border-white bg-white'
                                : 'border-slate-500 bg-transparent'
                            }`}
                          >
                            {isSelected ? (
                              <span className="h-2 w-2 rounded-full bg-[#12141B]" />
                            ) : null}
                          </span>

                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-bold text-white">{plan.name}</div>
                            <div className="text-xs text-slate-400 mt-0.5 leading-snug">
                              {plan.subtitle}
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-sm font-bold text-white">
                              {formatCurrency(plan.currencySymbol, plan.oneTimePrice)}
                            </div>
                            <div className="text-[11px] text-slate-400">one-time</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : null}

              {/* Bottom Pill CTA */}
              <div className="mt-5">
                <div className="w-full py-3.5 px-4 rounded-full bg-white text-[#12141B] text-center text-sm font-bold">
                  {previewCtaText}
                </div>
                <div className="text-center text-[11px] text-slate-400 mt-3">
                  Restore &nbsp;·&nbsp; Terms &nbsp;·&nbsp; Privacy
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {activeTab === 'paywall' ? (
        <form
          onSubmit={(e) => void handleSavePaywallConfig(e)}
          className="max-w-3xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-6 space-y-4"
        >
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Paywall Header, Badges & Legal Copy
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Heading
              </label>
              <input
                type="text"
                value={paywallForm.heading}
                onChange={(e) => setPaywallForm({ ...paywallForm, heading: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Yearly Discount Badge Text
              </label>
              <input
                type="text"
                value={paywallForm.yearlyBadgeText}
                onChange={(e) =>
                  setPaywallForm({ ...paywallForm, yearlyBadgeText: e.target.value })
                }
                placeholder="SAVE UP TO 67%"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Subtitle
            </label>
            <input
              type="text"
              value={paywallForm.subtitle}
              onChange={(e) => setPaywallForm({ ...paywallForm, subtitle: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              One-Time Divider Label
            </label>
            <input
              type="text"
              value={paywallForm.oneTimeDividerText}
              onChange={(e) =>
                setPaywallForm({ ...paywallForm, oneTimeDividerText: e.target.value })
              }
              placeholder="OR PAY ONCE"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              required
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Terms URL
              </label>
              <input
                type="url"
                value={paywallForm.termsUrl}
                onChange={(e) => setPaywallForm({ ...paywallForm, termsUrl: e.target.value })}
                placeholder="https://domainpulse.app/terms"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Privacy URL
              </label>
              <input
                type="url"
                value={paywallForm.privacyUrl}
                onChange={(e) => setPaywallForm({ ...paywallForm, privacyUrl: e.target.value })}
                placeholder="https://domainpulse.app/privacy"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Bottom Subscription Disclaimer
            </label>
            <textarea
              rows={3}
              value={paywallForm.disclaimerText}
              onChange={(e) =>
                setPaywallForm({ ...paywallForm, disclaimerText: e.target.value })
              }
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              required
            />
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Razorpay Payment Gateway
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Fallback gateway credentials stored encrypted in MongoDB when not supplied via server environment variables.
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                  config?.razorpaySecretConfigured && config?.razorpayKeyId
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                }`}
              >
                {config?.razorpaySource === 'env'
                  ? 'Active via Server Env'
                  : config?.razorpaySource === 'database'
                    ? 'Active via Admin Config'
                    : 'Not Configured'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Razorpay Key ID
                </label>
                <input
                  type="text"
                  value={paywallForm.razorpayKeyId}
                  onChange={(e) =>
                    setPaywallForm({ ...paywallForm, razorpayKeyId: e.target.value })
                  }
                  placeholder="rzp_test_... or rzp_live_..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Razorpay Key Secret
                </label>
                <input
                  type="password"
                  value={paywallForm.razorpayKeySecret}
                  onChange={(e) =>
                    setPaywallForm({ ...paywallForm, razorpayKeySecret: e.target.value })
                  }
                  placeholder={
                    config?.razorpaySecretConfigured
                      ? 'Saved securely (leave blank to keep)'
                      : 'Enter Razorpay key secret'
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold shadow-md shadow-blue-600/20"
            >
              {saving ? 'Saving Settings...' : 'Save Paywall Settings'}
            </button>
          </div>
        </form>
      ) : null}

      {activeTab === 'subscribers' ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
              <input
                type="text"
                value={subscriberSearch}
                onChange={(e) => setSubscriberSearch(e.target.value)}
                placeholder="Search user email, name, plan, pay_... or order_..."
                className="w-full sm:w-80 px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              />
              <select
                value={subscriberStatusFilter}
                onChange={(e) =>
                  setSubscriberStatusFilter(
                    e.target.value as 'all' | 'active' | 'expired' | 'cancelled',
                  )
                }
                className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active Only</option>
                <option value="expired">Expired</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Showing {filteredSubscriptions.length} of {subscriptions.length}
            </span>
          </div>

          {subscriptions.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No plan activations recorded yet. When users pay via Razorpay in the mobile app or website, they appear here.
            </div>
          ) : filteredSubscriptions.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No subscribers match your search or status filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4 font-semibold">User</th>
                    <th className="py-3 px-4 font-semibold">Plan</th>
                    <th className="py-3 px-4 font-semibold">Cycle</th>
                    <th className="py-3 px-4 font-semibold">Amount</th>
                    <th className="py-3 px-4 font-semibold">Gateway & Payment ID</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold">Started / Expires</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {filteredSubscriptions.map((sub) => (
                    <tr key={sub.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {sub.userName}
                        </div>
                        <div className="text-slate-500">{sub.userEmail || sub.userId}</div>
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                        {sub.planName}
                      </td>
                      <td className="py-3 px-4 uppercase text-slate-500">
                        {sub.billingCycle === 'one_time' ? 'Lifetime' : sub.billingCycle}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                        {formatCurrency(sub.currencySymbol, sub.amount)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              sub.paymentProvider === 'razorpay'
                                ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {sub.paymentProvider === 'razorpay' ? 'Razorpay' : 'Manual'}
                          </span>
                          {sub.razorpayPaymentId ? (
                            <span className="font-mono text-[11px] text-slate-700 dark:text-slate-200">
                              {sub.razorpayPaymentId}
                            </span>
                          ) : null}
                        </div>
                        {sub.razorpayOrderId ? (
                          <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                            {sub.razorpayOrderId}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            sub.status === 'active'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {sub.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-500">
                        <div>{new Date(sub.startedAt).toLocaleDateString()}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {sub.expiresAt
                            ? `Exp: ${new Date(sub.expiresAt).toLocaleDateString()}`
                            : 'Lifetime'}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {/* Create / Edit Plan Modal */}
      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {editingPlan ? `Edit Plan: ${editingPlan.name}` : 'Create Billing Plan'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white text-xl leading-none"
              >
                ×
              </button>
            </div>

            <form onSubmit={(e) => void handleSavePlan(e)} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Plan Name *
                  </label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Pro"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Plan Type
                  </label>
                  <select
                    value={form.planType}
                    onChange={(e) =>
                      setForm({ ...form, planType: e.target.value as BillingPlanTypeDto })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="subscription">Recurring (Monthly / Yearly)</option>
                    <option value="one_time">One-Time / Lifetime</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Subtitle *
                </label>
                <input
                  type="text"
                  value={form.subtitle}
                  onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                  placeholder="e.g. Up to 200 domains"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  required
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Badge Text
                  </label>
                  <input
                    type="text"
                    value={form.badgeText}
                    onChange={(e) => setForm({ ...form, badgeText: e.target.value })}
                    placeholder="POPULAR"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Currency
                  </label>
                  <input
                    type="text"
                    value={form.currencySymbol}
                    onChange={(e) => setForm({ ...form, currencySymbol: e.target.value })}
                    placeholder="₹"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Domain Limit
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.domainLimit}
                    onChange={(e) => setForm({ ...form, domainLimit: e.target.value })}
                    placeholder="200"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {form.planType === 'subscription' ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Monthly Price
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={form.monthlyPrice}
                      onChange={(e) => setForm({ ...form, monthlyPrice: e.target.value })}
                      placeholder="380"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Yearly Price
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={form.yearlyPrice}
                      onChange={(e) => setForm({ ...form, yearlyPrice: e.target.value })}
                      placeholder="1900"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    One-Time Price *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={form.oneTimePrice}
                    onChange={(e) => setForm({ ...form, oneTimePrice: e.target.value })}
                    placeholder="3850"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Display Sort Order
                  </label>
                  <input
                    type="number"
                    value={form.sortOrder}
                    onChange={(e) => setForm({ ...form, sortOrder: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div className="flex items-center gap-4 pb-2">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                      className="rounded border-slate-300"
                    />
                    Visible in App
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isDefaultSelected}
                      onChange={(e) =>
                        setForm({ ...form, isDefaultSelected: e.target.checked })
                      }
                      className="rounded border-slate-300"
                    />
                    Default Selected
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Included Features (one per line)
                </label>
                <textarea
                  rows={3}
                  value={form.featuresText}
                  onChange={(e) => setForm({ ...form, featuresText: e.target.value })}
                  placeholder="Up to 200 domains&#10;Every Premium tool&#10;Priority support"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingPlan ? 'Save Changes' : 'Create Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
};

