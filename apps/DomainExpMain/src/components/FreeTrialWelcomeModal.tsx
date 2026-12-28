import React from 'react';
// Temporarily disabled 7-day / 5-domain free trial welcome popup
// import { useEffect, useState } from 'react';
// import {
//   Alert,
//   Modal,
//   StyleSheet,
//   Text,
//   TouchableOpacity,
//   View,
// } from 'react-native';
// import AsyncStorage from '@react-native-async-storage/async-storage';
// import { Ionicons } from '@expo/vector-icons';
// import { useSafeAreaInsets } from 'react-native-safe-area-context';
//
// import { useAuth } from '../store/auth-context';
// import { useMobileBillingAccess } from '../services/billing';
// import { BillingPaywallView } from './BillingPaywallView';
// import { StylishAlertModal, type StylishAlertState } from './StylishAlertModal';
//
// const STORAGE_PREFIX = 'domainpulse_trial_welcome_seen_';

export const FreeTrialWelcomeModal: React.FC = () => {
  // Temporarily disabled 7-day / 5-domain free trial welcome popup
  return null;
  /*
  const insets = useSafeAreaInsets();
  const { user, isAuthenticated } = useAuth();
  const { billingState, hasActivePlan, loading } = useMobileBillingAccess();
  const [visible, setVisible] = useState(false);
  const [paywallVisible, setPaywallVisible] = useState(false);
  const [alertState, setAlertState] = useState<StylishAlertState | null>(null);

  const userId = user?.id ?? null;

  useEffect(() => {
    let mounted = true;
    if (!isAuthenticated || !userId || loading || !billingState || hasActivePlan) {
      setVisible(false);
      return;
    }

    AsyncStorage.getItem(`${STORAGE_PREFIX}${userId}`)
      .then((seen) => {
        if (mounted && !seen) {
          setVisible(true);
        }
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, [isAuthenticated, userId, loading, billingState, hasActivePlan]);

  const markSeen = () => {
    if (!userId) return;
    AsyncStorage.setItem(`${STORAGE_PREFIX}${userId}`, '1').catch(() => {});
  };

  const handleSkip = () => {
    markSeen();
    setVisible(false);
  };

  const handleUpgrade = () => {
    markSeen();
    setVisible(false);
    setPaywallVisible(true);
  };

  const daysRemaining = billingState?.freeTrial?.daysRemaining ?? 7;
  const expired = Boolean(billingState?.freeTrial?.expired);

  return (
    <>
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={handleSkip}
      >
        <View style={styles.backdrop}>
          <View style={styles.card}>
            <View style={styles.iconCircle}>
              <Ionicons name="diamond" size={26} color="#ffffff" />
            </View>

            <View style={styles.badge}>
              <Text style={styles.badgeText}>
                {expired ? '7-DAY FREE TRIAL ENDED' : `${daysRemaining}-DAY FREE TRIAL`}
              </Text>
            </View>

            <Text style={styles.title}>
              {expired
                ? 'Your 7-Day Free Trial Has Expired'
                : 'Welcome! 7-Day Free Trial Included'}
            </Text>

            <Text style={styles.description}>
              {expired
                ? 'Your 7-day free access for up to 5 domains & 5 servers has ended. Upgrade your plan to unlock all domain & server details.'
                : 'Explore full WHOIS, DNS, SSL & server details free for up to 5 domains and 5 servers for 7 days from account creation. After 7 days or 5 domains, upgrade to continue.'}
            </Text>

            <View style={styles.bulletsBox}>
              <View style={styles.bulletRow}>
                <Ionicons name="checkmark-circle" size={16} color="#34d399" />
                <Text style={styles.bulletText}>Full details for up to 5 domains &amp; 5 servers</Text>
              </View>
              <View style={styles.bulletRow}>
                <Ionicons name="checkmark-circle" size={16} color="#34d399" />
                <Text style={styles.bulletText}>Valid for 7 days from account creation</Text>
              </View>
              <View style={styles.bulletRow}>
                <Ionicons name="lock-open-outline" size={16} color="#60a5fa" />
                <Text style={styles.bulletText}>Upgrade anytime for unlimited access</Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.upgradeBtn}
              onPress={handleUpgrade}
              activeOpacity={0.88}
            >
              <Text style={styles.upgradeBtnText}>Upgrade Plan</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.skipBtn}
              onPress={handleSkip}
              activeOpacity={0.8}
            >
              <Text style={styles.skipBtnText}>Skip for Now</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={paywallVisible}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setPaywallVisible(false)}
      >
        <View style={styles.paywallBackdrop}>
          <TouchableOpacity
            style={{ flex: 1 }}
            activeOpacity={1}
            onPress={() => setPaywallVisible(false)}
          />
          <View style={[styles.paywallSheet, { paddingBottom: Math.max(insets.bottom, 20) }]}>
            <View style={styles.dragHandleWrap}>
              <View style={styles.dragHandle} />
            </View>
            <BillingPaywallView
              onClose={() => setPaywallVisible(false)}
              onNotify={(title, msg, type) =>
                setAlertState({
                  title,
                  message: msg,
                  type,
                  badgeText: type === 'success' ? 'PAYMENT CONFIRMED' : undefined,
                })
              }
            />
          </View>
        </View>
      </Modal>

      <StylishAlertModal alert={alertState} onClose={() => setAlertState(null)} />
    </>
  );
  */
};

/*
const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#13141B',
    borderRadius: 26,
    borderWidth: 1,
    borderColor: '#262938',
    padding: 24,
    alignItems: 'center',
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: '#2563eb',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  badge: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderColor: 'rgba(16, 185, 129, 0.35)',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginBottom: 10,
  },
  badgeText: {
    color: '#6ee7b7',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: '#F5F6FA',
    textAlign: 'center',
  },
  description: {
    marginTop: 8,
    fontSize: 13.5,
    lineHeight: 20,
    color: '#959CB0',
    textAlign: 'center',
  },
  bulletsBox: {
    width: '100%',
    marginTop: 16,
    backgroundColor: '#1A1C26',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#262938',
    padding: 12,
    gap: 8,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bulletText: {
    flex: 1,
    fontSize: 12.5,
    color: '#CBD5E1',
    fontWeight: '600',
  },
  upgradeBtn: {
    width: '100%',
    marginTop: 20,
    backgroundColor: '#2563eb',
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: 'center',
  },
  upgradeBtnText: {
    color: '#ffffff',
    fontSize: 14.5,
    fontWeight: '800',
  },
  skipBtn: {
    width: '100%',
    marginTop: 10,
    backgroundColor: '#1A1C26',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#2D3143',
    paddingVertical: 12,
    alignItems: 'center',
  },
  skipBtnText: {
    color: '#CBD5E1',
    fontSize: 14,
    fontWeight: '700',
  },
  paywallBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  paywallSheet: {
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
*/

