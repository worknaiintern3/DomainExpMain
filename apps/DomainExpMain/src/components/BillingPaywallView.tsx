import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import {
  type BillingCycle,
  type BillingPaywallConfig,
  type BillingPlan,
  type BillingSubscriptionItem,
  type FreeTrialState,
  type RazorpayOrderResponse,
  buildMobileRazorpayCheckoutSession,
  createRazorpayOrder,
  fetchBillingPlans,
  fetchMyBillingState,
  hasNativeRazorpaySdk,
  notifyBillingUpdated,
  renewFreeTrial,
  restoreBillingPurchases,
  startMobileRazorpayCheckout,
  startNativeRazorpaySdkCheckout,
  verifyMobileRazorpayOrderResult,
} from '../services/billing';
import { resetToLiveApiUrl } from '../services/api';
import { RazorpayCheckoutModal } from './RazorpayCheckoutModal';

interface BillingPaywallViewProps {
  onClose: () => void;
  onNotify: (title: string, message: string, type: 'success' | 'error' | 'info') => void;
  onSubscriptionChanged?: (sub: BillingSubscriptionItem | null) => void;
}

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
  // Format integer part using standard thousands/lakhs separator matching ₹1,900.00 / ₹3,850.00
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${symbol}${formattedInt}.${decPart}`;
}

export const BillingPaywallView: React.FC<BillingPaywallViewProps> = ({
  onClose,
  onNotify,
  onSubscriptionChanged,
}) => {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const [config, setConfig] = useState<BillingPaywallConfig>(DEFAULT_CONFIG);
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [activeSub, setActiveSub] = useState<BillingSubscriptionItem | null>(null);
  const [freeTrial, setFreeTrial] = useState<FreeTrialState | null>(null);
  const [renewingTrial, setRenewingTrial] = useState(false);

  const [billingCycleTab, setBillingCycleTab] = useState<'monthly' | 'yearly'>('monthly');
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [razorpayConfigured, setRazorpayConfigured] = useState<boolean | null>(null);
  const [checkoutSession, setCheckoutSession] = useState<{
    order: RazorpayOrderResponse;
    checkoutUrl: string;
    redirectUrl: string;
    planName: string;
  } | null>(null);

  const loadPaywallData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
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

      if (typeof myRes?.razorpayConfigured === 'boolean') {
        setRazorpayConfigured(myRes.razorpayConfigured);
      }

      if (myRes?.activeSubscription) {
        setActiveSub(myRes.activeSubscription);
        onSubscriptionChanged?.(myRes.activeSubscription);
      }
      if (myRes?.freeTrial) {
        setFreeTrial(myRes.freeTrial);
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
      setLoadError(err?.message || 'Unable to load subscription plans. Check server connection.');
    } finally {
      setLoading(false);
    }
  }, [onSubscriptionChanged]);

  useEffect(() => {
    void loadPaywallData();
  }, [loadPaywallData]);

  const subscriptionPlans = useMemo(
    () => plans.filter((p) => p.planType === 'subscription'),
    [plans],
  );
  const oneTimePlans = useMemo(
    () => plans.filter((p) => p.planType === 'one_time'),
    [plans],
  );

  const selectedPlan = useMemo(
    () => plans.find((p) => p.id === selectedPlanId) || subscriptionPlans[0] || oneTimePlans[0] || null,
    [plans, selectedPlanId, subscriptionPlans, oneTimePlans],
  );

  const ctaLabel = useMemo(() => {
    if (!selectedPlan) return 'Continue';
    if (selectedPlan.planType === 'one_time') {
      return `Continue — ${selectedPlan.name}, ${formatPrice(selectedPlan.currencySymbol, selectedPlan.oneTimePrice)}`;
    }
    const price =
      billingCycleTab === 'yearly' ? selectedPlan.yearlyPrice : selectedPlan.monthlyPrice;
    const suffix = billingCycleTab === 'yearly' ? '/yr' : '/mo';
    return `Continue — ${selectedPlan.name}, ${formatPrice(selectedPlan.currencySymbol, price)}${suffix}`;
  }, [selectedPlan, billingCycleTab]);

  const handleCheckoutResult = useCallback(
    async (
      result: { paid: boolean; cancelled?: boolean; message: string },
      planName: string,
    ) => {
      if (result.paid) {
        const refreshed = await fetchMyBillingState().catch(() => null);
        if (refreshed?.activeSubscription) {
          setActiveSub(refreshed.activeSubscription);
          onSubscriptionChanged?.(refreshed.activeSubscription);
        }
        notifyBillingUpdated();
        onNotify(
          'Payment Successful',
          result.message || `Activated ${planName} plan.`,
          'success',
        );
        onClose();
      } else {
        onNotify(
          result.cancelled ? 'Payment Cancelled' : 'Payment Incomplete',
          result.message || 'Payment checkout was closed.',
          'info',
        );
      }
    },
    [onClose, onNotify, onSubscriptionChanged],
  );

  const handleContinue = async () => {
    if (!selectedPlan || submitting) return;
    const cycle: BillingCycle =
      selectedPlan.planType === 'one_time' ? 'one_time' : billingCycleTab;

    setSubmitting(true);
    try {
      const order = await createRazorpayOrder(selectedPlan.id, cycle);
      if (Platform.OS === 'web') {
        const result = await startMobileRazorpayCheckout(order);
        await handleCheckoutResult(result, selectedPlan.name);
        setSubmitting(false);
        return;
      }

      if (hasNativeRazorpaySdk()) {
        const result = await startNativeRazorpaySdkCheckout(order);
        await handleCheckoutResult(result, selectedPlan.name);
        setSubmitting(false);
        return;
      }

      const { checkoutPageUrl, redirectUrl } = buildMobileRazorpayCheckoutSession(order);
      setCheckoutSession({
        order,
        checkoutUrl: checkoutPageUrl,
        redirectUrl,
        planName: selectedPlan.name,
      });
    } catch (err: any) {
      setSubmitting(false);
      onNotify(
        'Payment Error',
        err?.message || 'Could not start Razorpay checkout. Please try again.',
        'error',
      );
    }
  };

  const handleInAppCheckoutComplete = useCallback(
    async ({ cancelled, callbackUrl }: { cancelled: boolean; callbackUrl?: string }) => {
      const session = checkoutSession;
      setCheckoutSession(null);
      if (!session) {
        setSubmitting(false);
        return;
      }
      try {
        const result = await verifyMobileRazorpayOrderResult(session.order, {
          cancelled,
          callbackUrl,
        });
        await handleCheckoutResult(result, session.planName);
      } catch (err: any) {
        onNotify(
          'Payment Error',
          err?.message || 'Unable to verify payment status. Please try again.',
          'error',
        );
      } finally {
        setSubmitting(false);
      }
    },
    [checkoutSession, handleCheckoutResult, onNotify],
  );

  const handleRestore = async () => {
    if (restoring) return;
    setRestoring(true);
    try {
      const res = await restoreBillingPurchases();
      if (res.restored && res.subscription) {
        setActiveSub(res.subscription);
        onSubscriptionChanged?.(res.subscription);
        onNotify('Purchases Restored', res.message, 'success');
      } else {
        onNotify('Nothing to Restore', res.message, 'info');
      }
    } catch (err: any) {
      onNotify('Restore Failed', err?.message || 'Unable to verify previous purchases.', 'error');
    } finally {
      setRestoring(false);
    }
  };

  const handleOpenLink = async (url?: string | null, label?: string) => {
    if (!url) {
      onNotify(label || 'Link Unavailable', `${label || 'Document'} URL is not configured yet.`, 'info');
      return;
    }
    try {
      const can = await Linking.canOpenURL(url);
      if (can) {
        await Linking.openURL(url);
      }
    } catch {
      onNotify('Cannot Open Link', url, 'info');
    }
  };

  const renderPlanCard = (plan: BillingPlan) => {
    const isSelected = selectedPlan?.id === plan.id;
    const isOneTime = plan.planType === 'one_time';
    const isCurrentActive =
      activeSub &&
      activeSub.status === 'active' &&
      activeSub.planId === plan.id &&
      (isOneTime || activeSub.billingCycle === billingCycleTab);

    const displayPrice = isOneTime
      ? plan.oneTimePrice
      : billingCycleTab === 'yearly'
        ? plan.yearlyPrice
        : plan.monthlyPrice;

    const subPriceText = isOneTime
      ? 'one-time'
      : billingCycleTab === 'yearly' && typeof plan.yearlyPrice === 'number'
        ? `${formatPrice(plan.currencySymbol, plan.yearlyPrice / 12)}/mo`
        : '/month';

    return (
      <TouchableOpacity
        key={plan.id}
        activeOpacity={0.85}
        onPress={() => setSelectedPlanId(plan.id)}
        style={[
          paywallStyles.planCard,
          isSelected ? paywallStyles.planCardSelected : paywallStyles.planCardUnselected,
        ]}
      >
        {/* Radio circle */}
        <View
          style={[
            paywallStyles.radioOuter,
            isSelected ? paywallStyles.radioOuterSelected : paywallStyles.radioOuterUnselected,
          ]}
        >
          {isSelected ? <View style={paywallStyles.radioInnerDot} /> : null}
        </View>

        {/* Title & Subtitle */}
        <View style={{ flex: 1, paddingRight: 8 }}>
          <View style={paywallStyles.titleRow}>
            <Text style={paywallStyles.planName}>{plan.name}</Text>
            {plan.badgeText ? (
              <View style={paywallStyles.popularBadge}>
                <Text style={paywallStyles.popularBadgeText}>{plan.badgeText}</Text>
              </View>
            ) : null}
            {isCurrentActive ? (
              <View style={paywallStyles.currentBadge}>
                <Text style={paywallStyles.currentBadgeText}>CURRENT</Text>
              </View>
            ) : null}
          </View>
          <Text style={paywallStyles.planSubtitle}>{plan.subtitle}</Text>
        </View>

        {/* Right Price Stack */}
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={paywallStyles.planPrice}>
            {formatPrice(plan.currencySymbol || '₹', displayPrice)}
          </Text>
          <Text style={paywallStyles.planPriceSub}>{subPriceText}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={paywallStyles.container}>
      {/* Top Close Button Row */}
      <View style={paywallStyles.topBar}>
        {activeSub ? (
          <View style={paywallStyles.activePill}>
            <View style={paywallStyles.activeDot} />
            <Text style={paywallStyles.activePillText}>
              Active: {activeSub.planName} ({activeSub.billingCycle === 'one_time' ? 'Lifetime' : activeSub.billingCycle})
            </Text>
          </View>
        ) : (
          <View />
        )}
        <TouchableOpacity
          onPress={onClose}
          hitSlop={{ top: 12, right: 12, bottom: 12, left: 12 }}
          activeOpacity={0.7}
          style={paywallStyles.closeButton}
        >
          <Ionicons name="close" size={26} color="#9BA2B8" />
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={paywallStyles.scrollContent}
      >
        <Text style={paywallStyles.heading}>{config.heading}</Text>
        <Text style={paywallStyles.subtitle}>{config.subtitle}</Text>

        {!activeSub && freeTrial ? (
          <View
            style={{
              marginTop: 14,
              borderRadius: 16,
              padding: 14,
              backgroundColor: freeTrial.active ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.14)',
              borderWidth: 1,
              borderColor: freeTrial.active ? 'rgba(16, 185, 129, 0.32)' : 'rgba(245, 158, 11, 0.38)',
            }}
          >
            <Text
              style={{
                fontSize: 12,
                fontWeight: '800',
                color: freeTrial.active ? '#6ee7b7' : '#fcd34d',
                textTransform: 'uppercase',
                letterSpacing: 0.4,
              }}
            >
              {freeTrial.active
                ? `7-Day Free Access Active · ${freeTrial.daysRemaining}d left`
                : '7-Day Free Access Expired'}
            </Text>
            <Text style={{ fontSize: 12.5, color: '#cbd5e1', marginTop: 4, lineHeight: 18 }}>
              {freeTrial.active
                ? `All details are unlocked free for up to ${freeTrial.domainLimit} domains and ${freeTrial.serverLimit} servers.`
                : `Renew your 7-day free access (5 domains & 5 servers) or choose a paid plan below.`}
            </Text>
            {freeTrial.canRenew ? (
              <TouchableOpacity
                activeOpacity={0.85}
                disabled={renewingTrial}
                onPress={async () => {
                  if (renewingTrial) return;
                  setRenewingTrial(true);
                  try {
                    const next = await renewFreeTrial();
                    if (next.freeTrial) setFreeTrial(next.freeTrial);
                    onNotify(
                      'Free Access Renewed',
                      'Your 7-day free access for up to 5 domains and 5 servers is active again.',
                      'success',
                    );
                  } catch (err: any) {
                    onNotify('Renewal Failed', err?.message || 'Unable to renew free access.', 'error');
                  } finally {
                    setRenewingTrial(false);
                  }
                }}
                style={{
                  marginTop: 10,
                  borderRadius: 999,
                  paddingVertical: 9,
                  paddingHorizontal: 14,
                  backgroundColor: '#059669',
                  alignItems: 'center',
                }}
              >
                <Text style={{ color: '#ffffff', fontSize: 12.5, fontWeight: '800' }}>
                  {renewingTrial ? 'Renewing...' : 'Renew 7-Day Free Access'}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}

        {/* Monthly / Yearly Toggle */}
        <View style={paywallStyles.segmentedTrack}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => setBillingCycleTab('monthly')}
            style={[
              paywallStyles.segmentBtn,
              billingCycleTab === 'monthly' && paywallStyles.segmentBtnActive,
            ]}
          >
            <Text
              style={[
                paywallStyles.segmentText,
                billingCycleTab === 'monthly' && paywallStyles.segmentTextActive,
              ]}
            >
              Monthly
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => setBillingCycleTab('yearly')}
            style={[
              paywallStyles.segmentBtn,
              billingCycleTab === 'yearly' && paywallStyles.segmentBtnActive,
            ]}
          >
            <Text
              style={[
                paywallStyles.segmentText,
                billingCycleTab === 'yearly' && paywallStyles.segmentTextActive,
              ]}
            >
              Yearly{' '}
              {config.yearlyBadgeText ? (
                <Text style={paywallStyles.discountText}>{config.yearlyBadgeText}</Text>
              ) : null}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Loading / Error / Plans List */}
        {loading ? (
          <View style={paywallStyles.centerState}>
            <ActivityIndicator size="large" color="#FFFFFF" />
            <Text style={paywallStyles.loadingLabel}>Loading billing plans...</Text>
          </View>
        ) : loadError ? (
          <View style={paywallStyles.errorBox}>
            <Text style={paywallStyles.errorText}>{loadError}</Text>
            <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <TouchableOpacity onPress={() => void loadPaywallData()} style={paywallStyles.retryBtn}>
                <Text style={paywallStyles.retryBtnText}>Try Again</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={async () => {
                  await resetToLiveApiUrl();
                  void loadPaywallData();
                }}
                style={[paywallStyles.retryBtn, { backgroundColor: '#2563EB' }]}
              >
                <Text style={paywallStyles.retryBtnText}>Use Live Server</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <>
            <View style={paywallStyles.cardsStack}>
              {subscriptionPlans.map(renderPlanCard)}
            </View>

            {oneTimePlans.length > 0 ? (
              <>
                <View style={paywallStyles.dividerRow}>
                  <View style={paywallStyles.dividerLine} />
                  <Text style={paywallStyles.dividerLabel}>{config.oneTimeDividerText}</Text>
                  <View style={paywallStyles.dividerLine} />
                </View>

                <View style={paywallStyles.cardsStack}>
                  {oneTimePlans.map(renderPlanCard)}
                </View>
              </>
            ) : null}
          </>
        )}

        {Platform.OS !== 'ios' && razorpayConfigured === false ? (
          <View style={paywallStyles.warningBox}>
            <Text style={paywallStyles.warningText}>
              Razorpay payment gateway is not configured on this API server yet. Configure it in Admin Panel → Subscription & Billing or server env.
            </Text>
          </View>
        ) : null}

        {/* Continue CTA Button (Android & Web) / Account Sync (iOS) */}
        {Platform.OS === 'ios' ? (
          <>
            <View
              style={{
                backgroundColor: 'rgba(101, 220, 213, 0.08)',
                borderWidth: 1,
                borderColor: 'rgba(101, 220, 213, 0.25)',
                borderRadius: 14,
                padding: 14,
                marginTop: 14,
                marginBottom: 8,
              }}
            >
              <Text style={{ color: '#D9FFF4', fontSize: 13, fontWeight: '600', textAlign: 'center', lineHeight: 19 }}>
                Your workspace plan and free trial status are synced automatically with your DomainExpert account.
              </Text>
            </View>
            <TouchableOpacity
              activeOpacity={0.9}
              disabled={loading || restoring}
              onPress={() => void handleRestore()}
              style={[
                paywallStyles.ctaButton,
                (loading || restoring) && { opacity: 0.65 },
              ]}
            >
              {restoring ? (
                <ActivityIndicator size="small" color="#11131A" />
              ) : (
                <Text style={paywallStyles.ctaButtonText}>Refresh Account Plan</Text>
              )}
            </TouchableOpacity>
          </>
        ) : (
          <TouchableOpacity
            activeOpacity={0.9}
            disabled={loading || !selectedPlan || submitting}
            onPress={() => void handleContinue()}
            style={[
              paywallStyles.ctaButton,
              (loading || !selectedPlan || submitting) && { opacity: 0.65 },
            ]}
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#11131A" />
            ) : (
              <Text style={paywallStyles.ctaButtonText}>{ctaLabel}</Text>
            )}
          </TouchableOpacity>
        )}

        {/* Restore . Terms . Privacy */}
        <View style={paywallStyles.footerLinksRow}>
          <TouchableOpacity onPress={() => void handleRestore()} disabled={restoring}>
            <Text style={paywallStyles.footerLinkText}>
              {restoring ? 'Restoring...' : 'Restore'}
            </Text>
          </TouchableOpacity>
          <Text style={paywallStyles.footerDot}>·</Text>
          <TouchableOpacity onPress={() => void handleOpenLink(config.termsUrl, 'Terms')}>
            <Text style={paywallStyles.footerLinkText}>Terms</Text>
          </TouchableOpacity>
          <Text style={paywallStyles.footerDot}>·</Text>
          <TouchableOpacity onPress={() => void handleOpenLink(config.privacyUrl, 'Privacy')}>
            <Text style={paywallStyles.footerLinkText}>Privacy</Text>
          </TouchableOpacity>
        </View>

        {/* Legal Disclaimer */}
        <Text style={paywallStyles.disclaimerText}>{config.disclaimerText}</Text>
      </ScrollView>

      <RazorpayCheckoutModal
        order={checkoutSession?.order ?? null}
        checkoutUrl={checkoutSession?.checkoutUrl ?? null}
        redirectUrl={checkoutSession?.redirectUrl ?? null}
        onComplete={(res) => void handleInAppCheckoutComplete(res)}
      />
    </View>
  );
};

const paywallStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#13141B',
    paddingHorizontal: 18,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
    paddingBottom: 8,
  },
  activePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderColor: 'rgba(16, 185, 129, 0.35)',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  activeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#34d399',
  },
  activePillText: {
    color: '#6ee7b7',
    fontSize: 11,
    fontWeight: '700',
  },
  closeButton: {
    padding: 4,
  },
  scrollContent: {
    paddingBottom: 24,
  },
  heading: {
    fontSize: 29,
    fontWeight: '700',
    color: '#F5F6FA',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 15,
    color: '#959CB0',
    lineHeight: 21,
    marginTop: 8,
  },
  segmentedTrack: {
    marginTop: 22,
    backgroundColor: '#1D1F2A',
    borderRadius: 999,
    padding: 4,
    flexDirection: 'row',
    alignItems: 'center',
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnActive: {
    backgroundColor: '#13141B',
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#8D94A8',
  },
  segmentTextActive: {
    color: '#F5F6FA',
  },
  discountText: {
    color: '#EA7B4A',
    fontSize: 12,
    fontWeight: '800',
  },
  centerState: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 12,
  },
  loadingLabel: {
    fontSize: 13,
    color: '#8E95A9',
  },
  errorBox: {
    marginTop: 20,
    padding: 16,
    borderRadius: 14,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    alignItems: 'center',
    gap: 10,
  },
  errorText: {
    color: '#FCA5A5',
    fontSize: 13,
    textAlign: 'center',
  },
  warningBox: {
    marginTop: 16,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  warningText: {
    color: '#FCD34D',
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
  },
  retryBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#262938',
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  cardsStack: {
    marginTop: 18,
    gap: 11,
  },
  planCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  planCardSelected: {
    backgroundColor: '#1A1C26',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  planCardUnselected: {
    backgroundColor: '#171922',
    borderWidth: 1,
    borderColor: '#292C3A',
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    marginRight: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterSelected: {
    backgroundColor: '#FFFFFF',
  },
  radioOuterUnselected: {
    borderWidth: 1.8,
    borderColor: '#565D72',
    backgroundColor: 'transparent',
  },
  radioInnerDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#13141B',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 7,
  },
  planName: {
    fontSize: 17,
    fontWeight: '700',
    color: '#F5F6FA',
  },
  popularBadge: {
    backgroundColor: '#DE7746',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  popularBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  currentBadge: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  currentBadgeText: {
    color: '#34d399',
    fontSize: 9.5,
    fontWeight: '800',
  },
  planSubtitle: {
    fontSize: 13.5,
    color: '#8F96AA',
    marginTop: 2,
    lineHeight: 18,
  },
  planPrice: {
    fontSize: 17,
    fontWeight: '700',
    color: '#F5F6FA',
  },
  planPriceSub: {
    fontSize: 12.5,
    color: '#8E95A9',
    marginTop: 1,
  },
  dividerRow: {
    marginTop: 18,
    marginBottom: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#262938',
  },
  dividerLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: '#8E95A9',
  },
  ctaButton: {
    marginTop: 24,
    backgroundColor: '#F3F4F6',
    borderRadius: 999,
    paddingVertical: 16,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaButtonText: {
    color: '#11131A',
    fontSize: 16,
    fontWeight: '700',
  },
  footerLinksRow: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  footerLinkText: {
    fontSize: 13,
    color: '#8E95A9',
    fontWeight: '500',
  },
  footerDot: {
    fontSize: 13,
    color: '#5C6378',
  },
  disclaimerText: {
    marginTop: 12,
    textAlign: 'center',
    fontSize: 11.5,
    lineHeight: 16,
    color: '#6E758C',
    paddingHorizontal: 8,
  },
});

