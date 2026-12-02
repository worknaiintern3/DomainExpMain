import React, { useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../store/theme-context';
import { notifyBillingUpdated, renewFreeTrial, restoreBillingPurchases } from '../services/billing';
import { BillingPaywallView } from './BillingPaywallView';
import { StylishAlertModal, type StylishAlertState } from './StylishAlertModal';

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
  title = 'Upgrade Plan to View Full Details',
  description = 'You are seeing a basic summary. Unlock complete live DNS, WHOIS, server metrics & full Play Store data.',
  highlights = ['Live WHOIS & DNS', 'Full Server Metrics', 'All Play Store Apps'],
  compact = false,
  canRenewFreeTrial = false,
  children,
}) => {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [paywallVisible, setPaywallVisible] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [renewing, setRenewing] = useState(false);
  const [alertState, setAlertState] = useState<StylishAlertState | null>(null);

  if (!locked && !alertState) {
    return <>{children}</>;
  }

  const handleRenewFreeTrial = async () => {
    if (renewing) return;
    setRenewing(true);
    try {
      await renewFreeTrial();
      setAlertState({
        title: 'Free Access Renewed',
        message: 'Your 7-day free access for up to 5 domains and 5 servers is active again.',
        type: 'success',
        badgeText: '7-DAY ACCESS ACTIVE',
      });
    } catch (err: any) {
      setAlertState({
        title: 'Renewal Failed',
        message: err?.message || 'Could not renew 7-day free access.',
        type: 'error',
      });
    } finally {
      setRenewing(false);
    }
  };

  const handleRestore = async () => {
    if (restoring) return;
    setRestoring(true);
    try {
      const res = await restoreBillingPurchases();
      if (res.restored) {
        notifyBillingUpdated();
        setAlertState({
          title: 'Plan Restored',
          message: res.message,
          type: 'success',
          badgeText: 'PLAN ACTIVE',
        });
      } else {
        setAlertState({
          title: 'No Active Plan Found',
          message: res.message,
          type: 'info',
        });
      }
    } catch (err: any) {
      setAlertState({
        title: 'Restore Failed',
        message: err?.message || 'Could not verify previous purchases.',
        type: 'error',
      });
    } finally {
      setRestoring(false);
    }
  };

  const handleNotify = (
    alertTitle: string,
    message: string,
    type: 'success' | 'error' | 'info' = 'info',
  ) => {
    setAlertState({
      title: alertTitle,
      message,
      type,
      badgeText: type === 'success' ? 'PAYMENT CONFIRMED' : undefined,
    });
  };

  return (
    <>
      <View
        style={[
          gateStyles.container,
          {
            minHeight: compact ? 250 : 340,
            maxHeight: compact ? 300 : 410,
            borderColor: isDark ? 'rgba(99, 102, 241, 0.25)' : '#dbeafe',
            backgroundColor: isDark ? '#0d1324' : '#f8fafc',
          },
        ]}
      >
        {/* Blurred / Obscured Underlying Content */}
        <View
          pointerEvents="none"
          style={[
            gateStyles.blurredContent,
            Platform.OS === 'web'
              ? ({ filter: 'blur(7px)', opacity: 0.5 } as any)
              : { opacity: 0.16 },
          ]}
        >
          {children}
        </View>

        {/* Soft Frosted Veil Over Obscured Preview */}
        <View
          style={[
            gateStyles.frostedVeil,
            {
              backgroundColor: isDark
                ? 'rgba(11, 16, 30, 0.78)'
                : 'rgba(241, 245, 249, 0.82)',
            },
          ]}
        >
          <View
            style={[
              gateStyles.card,
              {
                backgroundColor: isDark ? '#15192B' : '#ffffff',
                borderColor: isDark ? 'rgba(99, 102, 241, 0.35)' : '#bfdbfe',
              },
            ]}
          >
            <View style={gateStyles.iconCircle}>
              <Ionicons name="diamond" size={22} color="#ffffff" />
            </View>

            <Text style={[gateStyles.title, { color: colors.text }]}>{title}</Text>
            <Text style={[gateStyles.description, { color: colors.textSecondary }]}>
              {description}
            </Text>

            {highlights.length > 0 ? (
              <View style={gateStyles.chipsRow}>
                {highlights.map((item) => (
                  <View
                    key={item}
                    style={[
                      gateStyles.chip,
                      {
                        backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#eff6ff',
                        borderColor: isDark ? 'rgba(255,255,255,0.1)' : '#dbeafe',
                      },
                    ]}
                  >
                    <Ionicons name="checkmark-circle" size={12} color="#10b981" />
                    <Text style={[gateStyles.chipText, { color: colors.text }]}>{item}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {canRenewFreeTrial ? (
              <TouchableOpacity
                style={[
                  gateStyles.upgradeBtn,
                  { backgroundColor: '#059669', shadowColor: '#059669', marginBottom: 10 },
                  renewing && { opacity: 0.65 },
                ]}
                onPress={() => void handleRenewFreeTrial()}
                disabled={renewing}
                activeOpacity={0.88}
              >
                <Ionicons name="refresh-outline" size={17} color="#ffffff" />
                <Text style={gateStyles.upgradeBtnText}>
                  {renewing ? 'Renewing 7-Day Free Access...' : 'Renew 7-Day Free Access'}
                </Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              style={gateStyles.upgradeBtn}
              onPress={() => setPaywallVisible(true)}
              activeOpacity={0.88}
            >
              <Ionicons name="lock-open-outline" size={17} color="#ffffff" />
              <Text style={gateStyles.upgradeBtnText}>Upgrade Plan to See More Info</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => void handleRestore()}
              disabled={restoring}
              hitSlop={{ top: 8, bottom: 8, left: 12, right: 12 }}
              style={{ marginTop: 10 }}
            >
              <Text style={[gateStyles.restoreText, { color: colors.textMuted }]}>
                {restoring ? 'Checking purchases...' : 'Already upgraded? Restore access'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <Modal
        visible={paywallVisible}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setPaywallVisible(false)}
      >
        <View style={gateStyles.modalBackdrop}>
          <TouchableOpacity
            style={gateStyles.modalDismissArea}
            activeOpacity={1}
            onPress={() => setPaywallVisible(false)}
          />
          <View
            style={[
              gateStyles.modalSheet,
              { paddingBottom: Math.max(insets.bottom, 20) },
            ]}
          >
            <View style={gateStyles.dragHandleWrap}>
              <View style={gateStyles.dragHandle} />
            </View>
            <BillingPaywallView
              onClose={() => setPaywallVisible(false)}
              onNotify={handleNotify}
            />
          </View>
        </View>
      </Modal>

      <StylishAlertModal alert={alertState} onClose={() => setAlertState(null)} />
    </>
  );
};

const gateStyles = StyleSheet.create({
  container: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 20,
    borderWidth: 1,
    marginTop: 12,
    marginBottom: 12,
  },
  blurredContent: {
    width: '100%',
  },
  frostedVeil: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 20,
    borderWidth: 1.5,
    paddingVertical: 20,
    paddingHorizontal: 18,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.2,
    shadowRadius: 24,
    elevation: 8,
  },
  iconCircle: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: '#2563eb',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    shadowColor: '#2563eb',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 5,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  description: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 6,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
    marginTop: 12,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  chipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  upgradeBtn: {
    marginTop: 16,
    width: '100%',
    borderRadius: 999,
    backgroundColor: '#2563eb',
    paddingVertical: 13,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#2563eb',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 4,
  },
  upgradeBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  restoreText: {
    fontSize: 12,
    fontWeight: '600',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  modalDismissArea: {
    flex: 1,
  },
  modalSheet: {
    height: '92%',
    backgroundColor: '#13141B',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
  },
  dragHandleWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 2,
  },
  dragHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#2A2D3D',
  },
});

