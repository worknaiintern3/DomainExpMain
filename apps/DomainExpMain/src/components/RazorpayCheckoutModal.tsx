import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { WebView, type WebViewNavigation } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';

import type { RazorpayOrderResponse } from '../services/billing';

export interface RazorpayCheckoutModalProps {
  order: RazorpayOrderResponse | null;
  checkoutUrl: string | null;
  redirectUrl: string | null;
  onComplete: (result: { cancelled: boolean; callbackUrl?: string }) => void;
}

const EXTERNAL_PAYMENT_SCHEMES = [
  'upi://',
  'tez://',
  'phonepe://',
  'paytmmp://',
  'credpay://',
  'bhim://',
  'intent://',
];

export const RazorpayCheckoutModal: React.FC<RazorpayCheckoutModalProps> = ({
  order,
  checkoutUrl,
  redirectUrl,
  onComplete,
}) => {
  const [loading, setLoading] = useState(true);
  const settledRef = useRef(false);

  useEffect(() => {
    settledRef.current = false;
    setLoading(true);
  }, [order?.orderId, checkoutUrl]);

  const finish = useCallback(
    (cancelled: boolean, callbackUrl?: string) => {
      if (settledRef.current) return;
      settledRef.current = true;
      onComplete({ cancelled, callbackUrl });
    },
    [onComplete],
  );

  const isCallbackUrl = useCallback(
    (url: string) => {
      if (!url) return false;
      if (redirectUrl && url.startsWith(redirectUrl)) return true;
      return url.includes('billing-callback');
    },
    [redirectUrl],
  );

  const handleShouldStartLoad = useCallback(
    (request: ShouldStartLoadRequest): boolean => {
      const url = request.url || '';
      if (isCallbackUrl(url)) {
        const isCancelled = url.includes('status=cancelled');
        finish(isCancelled, url);
        return false;
      }

      if (EXTERNAL_PAYMENT_SCHEMES.some((scheme) => url.toLowerCase().startsWith(scheme))) {
        void Linking.openURL(url).catch(() => undefined);
        return false;
      }

      return true;
    },
    [finish, isCallbackUrl],
  );

  const handleNavigationChange = useCallback(
    (navState: WebViewNavigation) => {
      const url = navState.url || '';
      if (isCallbackUrl(url)) {
        const isCancelled = url.includes('status=cancelled');
        finish(isCancelled, url);
      }
    },
    [finish, isCallbackUrl],
  );

  const visible = Boolean(order && checkoutUrl);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={() => finish(true)}
    >
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.lockBadge}>
              <Ionicons name="lock-closed" size={14} color="#65DCD5" />
            </View>
            <View style={styles.headerTextWrap}>
              <Text style={styles.headerTitle}>DomainExpert Checkout</Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {order ? `${order.planName} · Secure Razorpay` : 'Secure Razorpay'}
              </Text>
            </View>
          </View>
          <TouchableOpacity
            accessibilityLabel="Close payment checkout"
            onPress={() => finish(true)}
            style={styles.closeButton}
            activeOpacity={0.8}
          >
            <Ionicons name="close" size={20} color="#F5F6FA" />
          </TouchableOpacity>
        </View>

        <View style={styles.webviewWrap}>
          {checkoutUrl ? (
            <WebView
              source={{ uri: checkoutUrl }}
              style={styles.webview}
              originWhitelist={['*']}
              javaScriptEnabled
              domStorageEnabled
              thirdPartyCookiesEnabled
              sharedCookiesEnabled
              setSupportMultipleWindows={false}
              startInLoadingState={false}
              onLoadStart={() => setLoading(true)}
              onLoadEnd={() => setLoading(false)}
              onShouldStartLoadWithRequest={handleShouldStartLoad}
              onNavigationStateChange={handleNavigationChange}
            />
          ) : null}

          {loading ? (
            <View style={styles.loadingOverlay} pointerEvents="none">
              <ActivityIndicator size="large" color="#65DCD5" />
              <Text style={styles.loadingText}>Loading secure Razorpay checkout...</Text>
            </View>
          ) : null}
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#13141B',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#292C3A',
    backgroundColor: '#171923',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    marginRight: 12,
  },
  lockBadge: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: 'rgba(101, 220, 213, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(101, 220, 213, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextWrap: {
    flex: 1,
  },
  headerTitle: {
    color: '#F5F6FA',
    fontSize: 15,
    fontWeight: '700',
  },
  headerSubtitle: {
    color: '#959CB0',
    fontSize: 12,
    marginTop: 1,
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#232635',
    alignItems: 'center',
    justifyContent: 'center',
  },
  webviewWrap: {
    flex: 1,
    position: 'relative',
    backgroundColor: '#13141B',
  },
  webview: {
    flex: 1,
    backgroundColor: '#13141B',
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(19, 20, 27, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    color: '#D9FFF4',
    fontSize: 13,
    fontWeight: '600',
  },
});
