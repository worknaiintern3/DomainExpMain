import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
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
  'gpay://',
];

function extractIntentFallbackUrl(intentUrl: string): string | null {
  const match = intentUrl.match(/S\.browser_fallback_url=([^;]+)/);
  if (match?.[1]) {
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return null;
    }
  }
  return null;
}

export const RazorpayCheckoutModal: React.FC<RazorpayCheckoutModalProps> = ({
  order,
  checkoutUrl,
  redirectUrl,
  onComplete,
}) => {
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const settledRef = useRef(false);
  const loadedOnceRef = useRef(false);

  const visible = Boolean(order && checkoutUrl);

  useEffect(() => {
    settledRef.current = false;
    loadedOnceRef.current = false;
    setInitialLoading(true);
    setLoadError(null);
  }, [order?.orderId, checkoutUrl]);

  const finish = useCallback(
    (cancelled: boolean, callbackUrl?: string) => {
      if (settledRef.current) return;
      settledRef.current = true;
      onComplete({ cancelled, callbackUrl });
    },
    [onComplete],
  );

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      finish(true);
      return true;
    });
    return () => sub.remove();
  }, [finish, visible]);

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

      const lower = url.toLowerCase();
      if (lower.startsWith('intent://')) {
        const fallback = extractIntentFallbackUrl(url);
        if (fallback) {
          void Linking.openURL(fallback).catch(() => undefined);
        }
        return false;
      }

      if (EXTERNAL_PAYMENT_SCHEMES.some((scheme) => lower.startsWith(scheme))) {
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

  if (!visible) {
    return null;
  }

  return (
    <View style={styles.overlay}>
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
            key={`${order?.orderId}-${reloadKey}`}
            source={{ uri: checkoutUrl }}
            style={styles.webview}
            originWhitelist={['*']}
            javaScriptEnabled
            domStorageEnabled
            thirdPartyCookiesEnabled
            sharedCookiesEnabled
            mixedContentMode="compatibility"
            setSupportMultipleWindows={false}
            onLoadStart={() => {
              if (!loadedOnceRef.current) {
                setInitialLoading(true);
              }
              setLoadError(null);
            }}
            onLoadEnd={() => {
              loadedOnceRef.current = true;
              setInitialLoading(false);
            }}
            onError={(event) => {
              setInitialLoading(false);
              setLoadError(
                event.nativeEvent.description || 'Could not load Razorpay checkout.',
              );
            }}
            onHttpError={(event) => {
              if (event.nativeEvent.statusCode >= 400) {
                setInitialLoading(false);
                setLoadError(
                  `Checkout page returned HTTP ${event.nativeEvent.statusCode}.`,
                );
              }
            }}
            onShouldStartLoadWithRequest={handleShouldStartLoad}
            onNavigationStateChange={handleNavigationChange}
          />
        ) : null}

        {initialLoading && !loadError ? (
          <View style={styles.loadingOverlay} pointerEvents="none">
            <ActivityIndicator size="large" color="#65DCD5" />
            <Text style={styles.loadingText}>Loading secure Razorpay checkout...</Text>
          </View>
        ) : null}

        {loadError ? (
          <View style={styles.errorOverlay}>
            <Ionicons name="alert-circle-outline" size={34} color="#FCA5A5" />
            <Text style={styles.errorTitle}>Checkout Failed to Load</Text>
            <Text style={styles.errorText}>{loadError}</Text>
            <View style={styles.errorActions}>
              <TouchableOpacity
                style={styles.retryButton}
                onPress={() => {
                  loadedOnceRef.current = false;
                  setLoadError(null);
                  setInitialLoading(true);
                  setReloadKey((k) => k + 1);
                }}
              >
                <Text style={styles.retryButtonText}>Try Again</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => finish(true)}
              >
                <Text style={styles.cancelButtonText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 100,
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
  errorOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#13141B',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 10,
  },
  errorTitle: {
    color: '#F5F6FA',
    fontSize: 16,
    fontWeight: '700',
  },
  errorText: {
    color: '#959CB0',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  errorActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  retryButton: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: '#65DCD5',
  },
  retryButtonText: {
    color: '#11131A',
    fontSize: 13,
    fontWeight: '700',
  },
  cancelButton: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#292C3A',
  },
  cancelButtonText: {
    color: '#F5F6FA',
    fontSize: 13,
    fontWeight: '600',
  },
});
