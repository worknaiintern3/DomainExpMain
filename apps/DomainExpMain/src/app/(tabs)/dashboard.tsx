import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
  TouchableOpacity,
  Image,
  ImageBackground,
  Linking,
  Platform,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Radius, Spacing, Typography } from '../../constants/theme';
import { useTheme } from '../../store/theme-context';
import { useAuth } from '../../store/auth-context';
import { useRemoteConfig } from '../../store/remote-config-context';
import { fetchInventorySummary } from '../../services/monitoring';
import { fetchDomainsList } from '../../services/domains';
import { calculateDaysRemaining } from '../../services/liveDomainLookup';
import { fetchServersList } from '../../services/servers';
import { fetchApplicationsList } from '../../services/applications';
import { fetchWebsitesList } from '../../services/websites';
import { fetchProviderAccountsList } from '../../services/accounts';
import { fetchAlertsList, fetchActivitiesList, deleteActivity, clearAllActivities } from '../../services/monitoring';
import { syncAllConnectedProviders } from '../../services/providerSync';
import type { InventorySummary, DomainItem, ServerItem, ApplicationItem, AlertItem, WebsiteItem, ProviderAccount } from '../../types';

// Micro vertical bar-chart component matching the mockup UI
function MicroBarChart({ color = '#3b82f6' }: { color?: string }) {
  const bars = [0.35, 0.55, 0.75, 0.45, 0.95];
  return (
    <View style={styles.chartContainer}>
      {bars.map((heightFraction, idx) => (
        <View
          key={idx}
          style={[
            styles.chartBar,
            {
              height: 22 * heightFraction,
              backgroundColor: color,
              opacity: 0.3 + heightFraction * 0.7,
            },
          ]}
        />
      ))}
    </View>
  );
}

function formatRelativeTime(dateStr?: string): string {
  if (!dateStr) return 'Just now';
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export default function DashboardScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { user } = useAuth();
  const {
    appBranding,
    announcements,
    homeSections,
    isFeatureEnabled,
    refreshConfig,
  } = useRemoteConfig();

  const [summary, setSummary] = useState<InventorySummary | null>(null);
  const [domains, setDomains] = useState<DomainItem[]>([]);
  const [servers, setServers] = useState<ServerItem[]>([]);
  const [apps, setApps] = useState<ApplicationItem[]>([]);
  const [websites, setWebsites] = useState<WebsiteItem[]>([]);
  const [providers, setProviders] = useState<ProviderAccount[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async (isRefresh = false) => {
    try {
      const [sumData, domList, srvList, appList, webList, provList, altList] = await Promise.all([
        fetchInventorySummary({ forceRefresh: isRefresh }),
        fetchDomainsList({ forceRefresh: isRefresh }),
        fetchServersList({ forceRefresh: isRefresh }),
        fetchApplicationsList({ forceRefresh: isRefresh }),
        fetchWebsitesList({ forceRefresh: isRefresh }),
        fetchProviderAccountsList({ forceRefresh: isRefresh }),
        fetchActivitiesList({ forceRefresh: isRefresh }),
      ]);

      setSummary(sumData);
      setDomains(domList);
      setServers(srvList);
      setApps(appList);
      setWebsites(webList);
      setProviders(provList);
      setAlerts(altList);
    } catch {
      // API fallback handles offline gracefully
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData(false);
      refreshConfig();
    }, [loadData, refreshConfig])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.allSettled([
        syncAllConnectedProviders(),
        refreshConfig(),
      ]);
    } catch {}
    await loadData(true);
    setRefreshing(false);
  };

  const handleDeleteActivity = async (id: string) => {
    await deleteActivity(id);
    setAlerts((prev) => prev.filter((a) => a.id !== id));
  };

  // Time-aware greeting
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return { text: 'Good Morning', icon: '☀️' };
    if (hour >= 12 && hour < 18) return { text: 'Good Afternoon', icon: '🌤️' };
    return { text: 'Good Evening', icon: '🌙' };
  }, []);

  // Real metric counts strictly matching real list lengths
  const totalDomains = domains.length;
  const totalServers = servers.length;
  const totalApps = apps.length;
  const totalWebsites = websites.length;
  const totalProviders = providers.length;
  const totalAlerts = alerts.length;

  // Active unread alerts count
  const unreadAlertsCount = useMemo(() => {
    return alerts.filter(
      (a) => (a.severity === 'critical' || a.severity === 'warning') && a.status === 'active'
    ).length;
  }, [alerts]);

  // Live system status calculation
  const systemStatus = useMemo(() => {
    const hasCritical = alerts.some((a) => a.severity === 'critical');
    const hasWarning = alerts.some((a) => a.severity === 'warning') || servers.some((s) => s.status === 'warning');
    const hasOffline = servers.some((s) => s.status === 'offline');

    if (hasCritical || hasOffline) {
      return { text: 'Critical Issues Detected', color: '#ef4444' };
    }
    if (hasWarning) {
      return { text: 'System Warnings Active', color: '#f59e0b' };
    }
    if (servers.length > 0 || domains.length > 0) {
      return { text: 'All Systems Operational', color: '#10b981' };
    }
    return { text: 'Systems Synchronized', color: '#10b981' };
  }, [alerts, servers, domains]);

  // Sort home sections by admin-persisted order and filter visible ones
  const sortedSections = useMemo(() => {
    return [...homeSections]
      .filter((sec) => sec.enabled !== false && (sec as any).isVisible !== false)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }, [homeSections]);

  const heroSection = useMemo(() => {
    return homeSections.find((s) => s.sectionKey === 'hero');
  }, [homeSections]);

  const bannerSection = useMemo(() => {
    return homeSections.find((s) => s.sectionKey === 'banner' || s.sectionKey === 'announcements');
  }, [homeSections]);

  const isHeroEnabled = useMemo(() => {
    if (!heroSection) return true;
    return heroSection.enabled !== false && (heroSection as any).isVisible !== false;
  }, [heroSection]);

  const isBannerEnabled = useMemo(() => {
    if (!bannerSection) return true;
    return bannerSection.enabled !== false && (bannerSection as any).isVisible !== false;
  }, [bannerSection]);

  const renderAnnouncements = (sectionTitle?: string) => {
    const list = Array.isArray(announcements)
      ? announcements.filter((a) => a && typeof a === 'object')
      : [];
    if (list.length === 0) return null;

    return (
      <View key="sec_announcements" style={{ marginBottom: Spacing.md, gap: 10 }}>
        {list.map((ann, idx) => {
          const isCrit = ann.type === 'critical';
          const isWarn = ann.type === 'warning';
          const isPromo = ann.type === 'promo';

          const bannerBg = isCrit
            ? (isDark ? 'rgba(239, 68, 68, 0.15)' : '#fef2f2')
            : isWarn
            ? (isDark ? 'rgba(245, 158, 11, 0.15)' : '#fffbeb')
            : isPromo
            ? (isDark ? 'rgba(168, 85, 247, 0.15)' : '#faf5ff')
            : (isDark ? 'rgba(56, 189, 248, 0.15)' : '#eff6ff');

          const bannerBorder = isCrit
            ? (isDark ? '#ef4444' : '#fecaca')
            : isWarn
            ? (isDark ? '#f59e0b' : '#fde68a')
            : isPromo
            ? (isDark ? '#a855f7' : '#e9d5ff')
            : (isDark ? '#38bdf8' : '#bfdbfe');

          const bannerTextColor = isCrit
            ? '#ef4444'
            : isWarn
            ? '#f59e0b'
            : isPromo
            ? '#a855f7'
            : (isDark ? '#38bdf8' : '#0284c7');

          const iconName = isCrit
            ? 'alert-circle'
            : isWarn
            ? 'warning'
            : isPromo
            ? 'sparkles'
            : 'information-circle';

          const actionLabel = typeof ann.actionLabel === 'string'
            ? ann.actionLabel
            : typeof (ann as any).actionText === 'string'
            ? (ann as any).actionText
            : null;

          const actionUrl = typeof ann.actionUrl === 'string' ? ann.actionUrl : null;
          const id = ann.id || `announcement_${idx}`;
          const title = typeof ann.title === 'string' ? ann.title : String(ann.title ?? '');
          const message = typeof ann.message === 'string' ? ann.message : String(ann.message ?? '');

          return (
            <View
              key={id}
              style={[
                styles.announcementCard,
                { backgroundColor: bannerBg, borderColor: bannerBorder },
              ]}
            >
              <View style={styles.announcementHeader}>
                <Ionicons name={iconName as any} size={20} color={bannerTextColor} />
                <Text style={[styles.announcementTitle, { color: bannerTextColor }]}>
                  {title}
                </Text>
              </View>
              {message ? (
                <Text style={[styles.announcementMessage, { color: colors.textSecondary }]}>
                  {message}
                </Text>
              ) : null}
              {Boolean(actionUrl && actionLabel) && (
                <TouchableOpacity
                  style={[styles.announcementBtn, { backgroundColor: bannerTextColor }]}
                  onPress={() => {
                    if (actionUrl?.startsWith('http')) {
                      Linking.openURL(actionUrl).catch(() => {});
                    } else if (actionUrl?.startsWith('/')) {
                      router.push(actionUrl as any);
                    }
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={styles.announcementBtnText}>{actionLabel}</Text>
                </TouchableOpacity>
              )}
            </View>
          );
        })}
      </View>
    );
  };

  const renderHeroCard = (customTitle?: string) => (
    <ImageBackground
      key="hero_card"
      source={require('../../../assets/images/hero-card-bg.png')}
      style={[
        styles.heroCard,
        {
          backgroundColor: isDark ? '#111726' : '#f0f9ff',
          borderColor: isDark ? colors.border : '#bae6fd',
        },
      ]}
      imageStyle={[styles.heroCardImage, isDark && { opacity: 0.15 }]}
      resizeMode="cover"
    >
      <View style={styles.heroLeft}>
        <Text style={[styles.greetingTitle, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
          {customTitle &&
          customTitle !== 'Announcements' &&
          customTitle !== 'Banner' &&
          customTitle !== 'Greeting & Status' &&
          customTitle !== 'Welcome Hero Card' &&
          customTitle !== 'Greeting'
            ? customTitle
            : `${greeting.text} ${greeting.icon}`}
        </Text>
        <Text style={[styles.heroSubtitle, { color: isDark ? '#94a3b8' : '#334155' }]}>
          {totalDomains > 0 || totalServers > 0 || totalWebsites > 0
            ? `${totalDomains} domains, ${totalServers} servers & ${totalWebsites} websites active`
            : 'All infrastructure nodes and domain portfolios are currently synchronized.'}
        </Text>

        <TouchableOpacity
          style={[
            styles.statusPill,
            {
              backgroundColor: isDark ? 'rgba(24, 32, 50, 0.92)' : 'rgba(255, 255, 255, 0.95)',
              borderColor: isDark ? 'rgba(56, 189, 248, 0.3)' : 'rgba(255, 255, 255, 0.8)',
            },
          ]}
          onPress={() => router.push('/alerts' as any)}
          activeOpacity={0.8}
        >
          <View style={[styles.greenPulseDot, { backgroundColor: systemStatus.color }]} />
          <Text style={[styles.statusPillText, { color: isDark ? '#f8fafc' : '#0f172a' }]}>
            {systemStatus.text}
          </Text>
          <Text style={[styles.statusPillChevron, { color: isDark ? colors.primary : '#64748b' }]}>›</Text>
        </TouchableOpacity>
      </View>
    </ImageBackground>
  );

  const renderStatsSection = (title?: string) => (
    <View key="sec_stats" style={{ marginBottom: Spacing.xl }}>
      <View style={[styles.sectionHeader, { marginBottom: 10 }]}>
        <View style={styles.sectionHeaderLeft}>
          <Text style={styles.sectionIcon}>📊</Text>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>{title || 'Overview Metrics'}</Text>
        </View>
        <TouchableOpacity onPress={() => router.push('/(tabs)/domains')} activeOpacity={0.7}>
          <Text style={[styles.viewAllLink, { color: colors.primary }]}>View All →</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.statsGrid}>
        {/* Card 1: Domains */}
        {isFeatureEnabled('domains') && (
          <TouchableOpacity
            style={[styles.statCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => router.push('/(tabs)/domains')}
            activeOpacity={0.85}
          >
            <View style={styles.statCardHeader}>
              <View style={[styles.iconBadge, { backgroundColor: isDark ? 'rgba(56, 189, 248, 0.15)' : '#e0f2fe' }]}>
                <Text style={styles.iconGlyph}>🌐</Text>
              </View>
              <View style={[styles.arrowCircle, { backgroundColor: isDark ? 'rgba(56, 189, 248, 0.15)' : '#f0f9ff' }]}>
                <Text style={[styles.arrowCircleText, { color: '#0284c7' }]}>→</Text>
              </View>
            </View>

            <View style={styles.statCardBottom}>
              <View>
                <Text style={[styles.statNumber, { color: colors.text }]}>{totalDomains}</Text>
                <Text style={[styles.statSublabel, { color: colors.textSecondary }]}>Total Domains</Text>
              </View>
              <MicroBarChart color="#0284c7" />
            </View>
          </TouchableOpacity>
        )}

        {/* Card 2: Servers */}
        {isFeatureEnabled('servers') && (
          <TouchableOpacity
            style={[styles.statCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => router.push('/(tabs)/servers')}
            activeOpacity={0.85}
          >
            <View style={styles.statCardHeader}>
              <View style={[styles.iconBadge, { backgroundColor: isDark ? 'rgba(147, 51, 234, 0.15)' : '#f3e8ff' }]}>
                <Text style={styles.iconGlyph}>🖥️</Text>
              </View>
              <View style={[styles.arrowCircle, { backgroundColor: isDark ? 'rgba(147, 51, 234, 0.15)' : '#faf5ff' }]}>
                <Text style={[styles.arrowCircleText, { color: '#9333ea' }]}>→</Text>
              </View>
            </View>

            <View style={styles.statCardBottom}>
              <View>
                <Text style={[styles.statNumber, { color: colors.text }]}>{totalServers}</Text>
                <Text style={[styles.statSublabel, { color: colors.textSecondary }]}>Active Servers</Text>
              </View>
              <MicroBarChart color="#9333ea" />
            </View>
          </TouchableOpacity>
        )}

        {/* Card 3: Websites */}
        {isFeatureEnabled('websites') && (
          <TouchableOpacity
            style={[styles.statCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => router.push('/(tabs)/applications?section=websites' as any)}
            activeOpacity={0.85}
          >
            <View style={styles.statCardHeader}>
              <View style={[styles.iconBadge, { backgroundColor: isDark ? 'rgba(16, 185, 129, 0.15)' : '#d1fae5' }]}>
                <Text style={styles.iconGlyph}>💻</Text>
              </View>
              <View style={[styles.arrowCircle, { backgroundColor: isDark ? 'rgba(16, 185, 129, 0.15)' : '#ecfdf5' }]}>
                <Text style={[styles.arrowCircleText, { color: '#10b981' }]}>→</Text>
              </View>
            </View>

            <View style={styles.statCardBottom}>
              <View>
                <Text style={[styles.statNumber, { color: colors.text }]}>{totalWebsites}</Text>
                <Text style={[styles.statSublabel, { color: colors.textSecondary }]}>Live Websites</Text>
              </View>
              <MicroBarChart color="#10b981" />
            </View>
          </TouchableOpacity>
        )}

        {/* Card 4: Applications */}
        <TouchableOpacity
          style={[styles.statCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
          onPress={() => router.push('/(tabs)/applications?section=apps' as any)}
          activeOpacity={0.85}
        >
          <View style={styles.statCardHeader}>
            <View style={[styles.iconBadge, { backgroundColor: isDark ? 'rgba(217, 119, 6, 0.15)' : '#fef3c7' }]}>
              <Text style={styles.iconGlyph}>📦</Text>
            </View>
            <View style={[styles.arrowCircle, { backgroundColor: isDark ? 'rgba(217, 119, 6, 0.15)' : '#fffbeb' }]}>
              <Text style={[styles.arrowCircleText, { color: '#d97706' }]}>→</Text>
            </View>
          </View>

          <View style={styles.statCardBottom}>
            <View>
              <Text style={[styles.statNumber, { color: colors.text }]}>{totalApps}</Text>
              <Text style={[styles.statSublabel, { color: colors.textSecondary }]}>Total Apps</Text>
            </View>
            <MicroBarChart color="#d97706" />
          </View>
        </TouchableOpacity>

        {/* Card 5: Cloud Accounts */}
        {isFeatureEnabled('providers') && (
          <TouchableOpacity
            style={[styles.statCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => router.push({ pathname: '/(tabs)/more', params: { modal: 'providers' } } as any)}
            activeOpacity={0.85}
          >
            <View style={styles.statCardHeader}>
              <View style={[styles.iconBadge, { backgroundColor: isDark ? 'rgba(14, 165, 233, 0.15)' : '#e0f2fe' }]}>
                <Text style={styles.iconGlyph}>☁️</Text>
              </View>
              <View style={[styles.arrowCircle, { backgroundColor: isDark ? 'rgba(14, 165, 233, 0.15)' : '#f0f9ff' }]}>
                <Text style={[styles.arrowCircleText, { color: '#0284c7' }]}>→</Text>
              </View>
            </View>

            <View style={styles.statCardBottom}>
              <View>
                <Text style={[styles.statNumber, { color: colors.text }]}>{totalProviders}</Text>
                <Text style={[styles.statSublabel, { color: colors.textSecondary }]}>Cloud Accounts</Text>
              </View>
              <MicroBarChart color="#0284c7" />
            </View>
          </TouchableOpacity>
        )}

        {/* Card 6: Alerts */}
        {isFeatureEnabled('alerts') && (
          <TouchableOpacity
            style={[styles.statCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => router.push('/alerts' as any)}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            activeOpacity={0.85}
          >
            <View style={styles.statCardHeader}>
              <View style={[styles.iconBadge, { backgroundColor: isDark ? 'rgba(244, 63, 94, 0.15)' : '#ffe4e6' }]}>
                <Text style={styles.iconGlyph}>🔔</Text>
              </View>
              <View style={[styles.arrowCircle, { backgroundColor: isDark ? 'rgba(244, 63, 94, 0.15)' : '#fff1f2' }]}>
                <Text style={[styles.arrowCircleText, { color: '#e11d48' }]}>→</Text>
              </View>
            </View>

            <View style={styles.statCardBottom}>
              <View>
                <Text style={[styles.statNumber, { color: colors.text }]}>{totalAlerts}</Text>
                <Text style={[styles.statSublabel, { color: colors.textSecondary }]}>Open Alerts</Text>
              </View>
              <MicroBarChart color="#e11d48" />
            </View>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  const renderQuickConnectSection = (title?: string) => (
    <View key="sec_quickActions" style={{ marginBottom: Spacing.xl }}>
      <View style={[styles.sectionHeader, { marginBottom: 10 }]}>
        <View style={styles.sectionHeaderLeft}>
          <Text style={styles.sectionIcon}>🔗</Text>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>{title || 'Quick Connect'}</Text>
        </View>
        <TouchableOpacity onPress={() => router.push('/(tabs)/more')} activeOpacity={0.7}>
          <Text style={[styles.viewAllLink, { color: colors.primary }]}>Manage →</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 2, paddingBottom: 4, gap: 10 }}
      >
        {/* Card 1: Google Play Console → Applications (Android/Web only) */}
        {Platform.OS !== 'ios' && (
          <TouchableOpacity
            style={[
              styles.quickConnectCard,
              { backgroundColor: isDark ? '#0a1628' : '#f0fdf4', borderColor: isDark ? '#1a2e4a' : '#bbf7d0' },
            ]}
            onPress={() => router.push('/(tabs)/applications')}
            activeOpacity={0.82}
          >
            <View style={[styles.quickConnectIconBox, { backgroundColor: isDark ? '#112240' : '#dcfce7' }]}>
              <Text style={{ fontSize: 20 }}>▶</Text>
            </View>
            <Text style={[styles.quickConnectTitle, { color: colors.text }]}>Play Console</Text>
            <Text style={[styles.quickConnectSubtitle, { color: colors.textSecondary }]}>
              Sync Android apps from your Google developer console
            </Text>
            <View style={[styles.quickConnectBtn, { backgroundColor: '#16a34a' }]}>
              <Text style={styles.quickConnectBtnText}>Connect →</Text>
            </View>
          </TouchableOpacity>
        )}

        {/* Card 2: Domain Registrar → Domains */}
        {(isFeatureEnabled('domains') || isFeatureEnabled('providers')) && (
          <TouchableOpacity
            style={[
              styles.quickConnectCard,
              { backgroundColor: isDark ? '#0a1628' : '#eff6ff', borderColor: isDark ? '#1a2e4a' : '#bfdbfe' },
            ]}
            onPress={() => router.push('/(tabs)/domains')}
            activeOpacity={0.82}
          >
            <View style={[styles.quickConnectIconBox, { backgroundColor: isDark ? '#112240' : '#dbeafe' }]}>
              <Text style={{ fontSize: 20 }}>🌐</Text>
            </View>
            <Text style={[styles.quickConnectTitle, { color: colors.text }]}>Domain Registrar</Text>
            <Text style={[styles.quickConnectSubtitle, { color: colors.textSecondary }]}>
              Connect Cloudflare, GoDaddy, Namecheap or Hostinger
            </Text>
            <View style={[styles.quickConnectBtn, { backgroundColor: '#0284c7' }]}>
              <Text style={styles.quickConnectBtnText}>Connect →</Text>
            </View>
          </TouchableOpacity>
        )}

        {/* Card 3: Cloud Servers → Servers */}
        {(isFeatureEnabled('servers') || isFeatureEnabled('providers')) && (
          <TouchableOpacity
            style={[
              styles.quickConnectCard,
              { backgroundColor: isDark ? '#0a1628' : '#fdf4ff', borderColor: isDark ? '#1a2e4a' : '#e9d5ff' },
            ]}
            onPress={() => router.push('/(tabs)/servers')}
            activeOpacity={0.82}
          >
            <View style={[styles.quickConnectIconBox, { backgroundColor: isDark ? '#112240' : '#f3e8ff' }]}>
              <Text style={{ fontSize: 20 }}>☁️</Text>
            </View>
            <Text style={[styles.quickConnectTitle, { color: colors.text }]}>Cloud Servers</Text>
            <Text style={[styles.quickConnectSubtitle, { color: colors.textSecondary }]}>
              Import nodes from AWS, DigitalOcean, Hetzner or Hostinger
            </Text>
            <View style={[styles.quickConnectBtn, { backgroundColor: '#7c3aed' }]}>
              <Text style={styles.quickConnectBtnText}>Connect →</Text>
            </View>
          </TouchableOpacity>
        )}
      </ScrollView>
    </View>
  );

  const renderActivitySection = (title?: string) => {
    if (!isFeatureEnabled('alerts')) return null;

    return (
      <View key="sec_alerts" style={{ marginBottom: Spacing.xl }}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionHeaderLeft}>
            <Text style={styles.sectionIcon}>📈</Text>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{title || 'Recent Activity'}</Text>
            {alerts.length > 0 && (
              <View style={[styles.activityBadge, { backgroundColor: colors.primaryMuted }]}>
                <Text style={[styles.activityBadgeText, { color: colors.primary }]}>{alerts.length}</Text>
              </View>
            )}
          </View>
          <TouchableOpacity onPress={() => router.push('/activities' as any)} activeOpacity={0.7}>
            <Text style={[styles.viewAllLink, { color: colors.primary }]}>
              View All →
            </Text>
          </TouchableOpacity>
        </View>

        {alerts.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.emptyIconBox, { backgroundColor: '#f0fdf4' }]}>
              <Text style={styles.emptyIcon}>⚡</Text>
            </View>
            <View style={styles.emptyTextBox}>
              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                No recent activity recorded.
              </Text>
              <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
                Infrastructure events and system alerts will appear here in real-time.
              </Text>
            </View>
          </View>
        ) : (
          <View style={[styles.activityCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {alerts.slice(0, 5).map((item, idx) => {
              const handleActivityPress = () => {
                if (item.domainId) {
                  router.push({ pathname: '/domain/[id]', params: { id: item.domainId } });
                } else if (item.id.includes('app')) {
                  router.push('/(tabs)/applications');
                } else if (item.id.includes('srv')) {
                  router.push('/(tabs)/servers');
                } else {
                  router.push('/alerts' as any);
                }
              };

              const isCritical = item.severity === 'critical';
              const isWarning = item.severity === 'warning';
              const iconColor = isCritical ? '#ef4444' : isWarning ? '#f59e0b' : '#0284c7';
              const iconBg = isCritical
                ? 'rgba(239, 68, 68, 0.12)'
                : isWarning
                ? 'rgba(245, 158, 11, 0.12)'
                : isDark
                ? 'rgba(56, 189, 248, 0.12)'
                : '#f0f9ff';

              return (
                <React.Fragment key={item.id}>
                  {idx > 0 && <View style={[styles.activityDivider, { backgroundColor: colors.borderSubtle }]} />}
                  <TouchableOpacity
                    style={styles.activityItem}
                    onPress={handleActivityPress}
                    onLongPress={() => handleDeleteActivity(item.id)}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.activityIconBox, { backgroundColor: iconBg }]}>
                      <Ionicons
                        name={
                          isCritical
                            ? 'alert-circle'
                            : isWarning
                            ? 'warning-outline'
                            : item.id.includes('dom')
                            ? 'globe-outline'
                            : item.id.includes('app')
                            ? 'apps-outline'
                            : 'notifications-outline'
                        }
                        size={18}
                        color={iconColor}
                      />
                    </View>
                    <View style={styles.activityCenter}>
                      <Text style={[styles.activityTitle, { color: colors.text }]} numberOfLines={1}>
                        {item.title}
                      </Text>
                      {item.detail ? (
                        <Text style={[styles.activitySubtitle, { color: colors.textSecondary }]} numberOfLines={1}>
                          {item.detail}
                        </Text>
                      ) : null}
                    </View>
                    <View style={{ alignItems: 'flex-end', justifyContent: 'center', gap: 4 }}>
                      <TouchableOpacity
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: 10,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.05)',
                        }}
                        onPress={(e) => {
                          e.stopPropagation();
                          handleDeleteActivity(item.id);
                        }}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        activeOpacity={0.6}
                      >
                        <Ionicons name="close" size={12} color={colors.textMuted} />
                      </TouchableOpacity>
                      <Text style={[styles.activityTime, { color: colors.textMuted }]}>
                        {formatRelativeTime(item.createdAt)}
                      </Text>
                    </View>
                  </TouchableOpacity>
                </React.Fragment>
              );
            })}
            {alerts.length > 5 && (
              <TouchableOpacity
                style={[
                  styles.seeAllActivitiesBtn,
                  { borderTopColor: isDark ? colors.borderSubtle : '#f1f5f9' },
                ]}
                onPress={() => router.push('/activities' as any)}
                activeOpacity={0.7}
              >
                <Text style={[styles.seeAllActivitiesText, { color: colors.primary }]}>
                  View all {alerts.length} activities & event stream →
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
    );
  };

  const renderDomainsSection = (title?: string) => {
    if (!isFeatureEnabled('domains')) return null;

    const expiringSoon = domains
      .filter((d) => {
        const days = calculateDaysRemaining(d.expiresAt) ?? d.daysRemaining;
        return days !== undefined && days <= 30;
      })
      .sort((a, b) => {
        const daysA = calculateDaysRemaining(a.expiresAt) ?? a.daysRemaining ?? 9999;
        const daysB = calculateDaysRemaining(b.expiresAt) ?? b.daysRemaining ?? 9999;
        return daysA - daysB;
      });

    const displayList = expiringSoon.length > 0 ? expiringSoon.slice(0, 4) : domains.slice(0, 4);

    return (
      <View key="sec_domains" style={{ marginBottom: Spacing.xl }}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionHeaderLeft}>
            <Text style={styles.sectionIcon}>🌐</Text>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{title || 'Expiring Domains'}</Text>
            {domains.length > 0 && (
              <View style={[styles.activityBadge, { backgroundColor: colors.primaryMuted }]}>
                <Text style={[styles.activityBadgeText, { color: colors.primary }]}>{domains.length}</Text>
              </View>
            )}
          </View>
          <TouchableOpacity onPress={() => router.push('/(tabs)/domains')} activeOpacity={0.7}>
            <Text style={[styles.viewAllLink, { color: colors.primary }]}>View All →</Text>
          </TouchableOpacity>
        </View>

        {displayList.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.emptyIconBox, { backgroundColor: isDark ? 'rgba(56, 189, 248, 0.12)' : '#e0f2fe' }]}>
              <Ionicons name="globe-outline" size={24} color={colors.primary} />
            </View>
            <View style={styles.emptyTextBox}>
              <Text style={[styles.emptyTitle, { color: colors.text }]}>No domains registered yet</Text>
              <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>Add your domains in Domains tab to monitor expiry & DNS.</Text>
            </View>
          </View>
        ) : (
          <View style={[styles.activityCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {displayList.map((domain, idx) => {
              const days = calculateDaysRemaining(domain.expiresAt) ?? domain.daysRemaining;
              const isUrgent = days !== undefined && days <= 10;

              return (
                <React.Fragment key={domain.id}>
                  {idx > 0 && <View style={[styles.activityDivider, { backgroundColor: colors.borderSubtle }]} />}
                  <TouchableOpacity
                    style={styles.activityItem}
                    onPress={() => {
                      const target = domain.id || domain.name;
                      if (target) {
                        router.push({ pathname: '/domain/[id]', params: { id: target } });
                      }
                    }}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.activityIconBox, { backgroundColor: isUrgent ? 'rgba(239, 68, 68, 0.12)' : isDark ? 'rgba(56, 189, 248, 0.12)' : '#e0f2fe' }]}>
                      <Ionicons
                        name="globe-outline"
                        size={18}
                        color={isUrgent ? '#ef4444' : colors.primary}
                      />
                    </View>
                    <View style={styles.activityCenter}>
                      <Text style={[styles.activityTitle, { color: colors.text }]} numberOfLines={1}>
                        {domain.name}
                      </Text>
                      <Text style={[styles.activitySubtitle, { color: colors.textSecondary }]} numberOfLines={1}>
                        {domain.registrar || 'Authoritative Registry'} • {days === undefined ? 'Active' : days <= 0 ? 'Expired' : `${days}d remaining`}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', justifyContent: 'center' }}>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: isUrgent ? '#ef4444' : '#10b981' }}>
                        {isUrgent ? 'EXPIRING' : 'ACTIVE'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                </React.Fragment>
              );
            })}
          </View>
        )}
      </View>
    );
  };

  const renderServersSection = (title?: string) => {
    if (!isFeatureEnabled('servers')) return null;

    const displayList = servers.slice(0, 4);

    return (
      <View key="sec_servers" style={{ marginBottom: Spacing.xl }}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionHeaderLeft}>
            <Text style={styles.sectionIcon}>🖥️</Text>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{title || 'Monitored Infrastructure'}</Text>
            {servers.length > 0 && (
              <View style={[styles.activityBadge, { backgroundColor: colors.primaryMuted }]}>
                <Text style={[styles.activityBadgeText, { color: colors.primary }]}>{servers.length}</Text>
              </View>
            )}
          </View>
          <TouchableOpacity onPress={() => router.push('/(tabs)/servers')} activeOpacity={0.7}>
            <Text style={[styles.viewAllLink, { color: colors.primary }]}>View All →</Text>
          </TouchableOpacity>
        </View>

        {displayList.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.emptyIconBox, { backgroundColor: isDark ? 'rgba(56, 189, 248, 0.12)' : '#e0f2fe' }]}>
              <Ionicons name="server-outline" size={24} color={colors.primary} />
            </View>
            <View style={styles.emptyTextBox}>
              <Text style={[styles.emptyTitle, { color: colors.text }]}>No servers monitored</Text>
              <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>Add cloud instances or VPS nodes in Servers tab.</Text>
            </View>
          </View>
        ) : (
          <View style={[styles.activityCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {displayList.map((server, idx) => {
              const isHealthy = server.status === 'healthy';

              return (
                <React.Fragment key={server.id}>
                  {idx > 0 && <View style={[styles.activityDivider, { backgroundColor: colors.borderSubtle }]} />}
                  <TouchableOpacity
                    style={styles.activityItem}
                    onPress={() => router.push(`/server/${server.id}` as any)}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.activityIconBox, { backgroundColor: isHealthy ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)' }]}>
                      <Ionicons
                        name="server-outline"
                        size={18}
                        color={isHealthy ? '#10b981' : '#ef4444'}
                      />
                    </View>
                    <View style={styles.activityCenter}>
                      <Text style={[styles.activityTitle, { color: colors.text }]} numberOfLines={1}>
                        {server.name}
                      </Text>
                      <Text style={[styles.activitySubtitle, { color: colors.textSecondary }]} numberOfLines={1}>
                        {server.provider || 'Cloud VPS'} • {server.ipAddress || '127.0.0.1'}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', justifyContent: 'center' }}>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: isHealthy ? '#10b981' : '#ef4444' }}>
                        {isHealthy ? 'ONLINE' : 'DEGRADED'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                </React.Fragment>
              );
            })}
          </View>
        )}
      </View>
    );
  };

  const renderSectionByKey = (section: (typeof homeSections)[0]) => {
    switch (section.sectionKey) {
      case 'hero':
        if (!isHeroEnabled) return null;
        return renderHeroCard(section.title);
      case 'banner':
      case 'announcements':
        if (!isBannerEnabled) return null;
        return renderAnnouncements(section.title);
      case 'stats':
        return renderStatsSection(section.title);
      case 'quickActions':
        return renderQuickConnectSection(section.title);
      case 'alerts':
        return renderActivitySection(section.title);
      case 'domains':
        return renderDomainsSection(section.title);
      case 'servers':
        return renderServersSection(section.title);
      default:
        return null;
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <View style={[styles.headerBar, { borderBottomColor: colors.borderSubtle }]}>
        <View style={styles.headerLeft}>
          <Image
            source={require('../../../assets/images/icon.png')}
            style={{ width: 26, height: 26, borderRadius: 6 }}
            resizeMode="contain"
          />
          <Text style={[styles.brandText, { color: colors.text }]}>{appBranding.appName || 'DomainExpert'}</Text>
        </View>

        <View style={styles.headerRight}>
          <TouchableOpacity
            style={[styles.bellButton, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}
            onPress={() => router.push('/alerts' as any)}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            activeOpacity={0.7}
            accessibilityLabel="Alerts"
          >
            <Ionicons name="notifications-outline" size={17} color={colors.textSecondary} />
            {unreadAlertsCount > 0 && (
              <View style={[styles.unreadDot, { borderColor: colors.surfaceElevated }]} />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.avatarButton, { backgroundColor: colors.primaryMuted, borderColor: colors.primary }]}
            onPress={() => router.push('/(tabs)/more')}
            activeOpacity={0.7}
            accessibilityLabel="Settings"
          >
            <Ionicons name="settings-outline" size={18} color={colors.primary} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
        }
        showsVerticalScrollIndicator={false}
      >
        {!heroSection && isHeroEnabled && renderHeroCard()}
        {sortedSections.map((section) => (
          <React.Fragment key={section.sectionKey}>
            {renderSectionByKey(section)}
          </React.Fragment>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingLeft: Spacing.lg,
    paddingRight: Spacing.lg + 4,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandText: {
    ...Typography.titleMedium,
    fontWeight: '800',
    fontSize: 21,
    letterSpacing: -0.4,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  bellButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  bellIcon: {
    fontSize: 16,
  },
  unreadDot: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#ef4444',
    borderWidth: 1.5,
  },
  avatarButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    ...Typography.caption,
    color: '#0284c7',
    fontWeight: '800',
    fontSize: 12,
  },
  scrollContent: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxxl + 120,
  },
  heroCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#bae6fd',
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
    minHeight: 145,
    overflow: 'hidden',
    justifyContent: 'center',
    shadowColor: '#38bdf8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 3,
  },
  heroCardImage: {
    borderRadius: 20,
  },
  heroLeft: {
    maxWidth: '65%',
    zIndex: 2,
  },
  greetingTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.3,
  },
  heroSubtitle: {
    fontSize: 13,
    color: '#334155',
    lineHeight: 18,
    marginTop: 6,
    marginBottom: 14,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.8)',
    gap: 6,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  greenPulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10b981',
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0f172a',
  },
  statusPillChevron: {
    fontSize: 14,
    color: '#64748b',
    fontWeight: '700',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
    marginBottom: Spacing.xl,
  },
  statCard: {
    width: '47.5%',
    borderRadius: 18,
    borderWidth: 1,
    padding: Spacing.md,
    justifyContent: 'space-between',
    minHeight: 115,
  },
  statCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  iconBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconGlyph: {
    fontSize: 19,
  },
  arrowCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowCircleText: {
    fontSize: 13,
    fontWeight: '800',
  },
  statCardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: Spacing.md,
  },
  statNumber: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  statSublabel: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  chartContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2.5,
    paddingBottom: 2,
  },
  chartBar: {
    width: 3.5,
    borderRadius: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  sectionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionIcon: {
    fontSize: 18,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  viewAllLink: {
    fontSize: 13,
    fontWeight: '700',
  },
  clearActLink: {
    fontSize: 13,
    fontWeight: '600',
  },
  emptyCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  emptyIconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyIcon: {
    fontSize: 24,
  },
  emptyTextBox: {
    flex: 1,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  emptySubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  activityCard: {
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: Spacing.xs,
  },
  activityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 12,
    gap: Spacing.md,
  },
  activityIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityGlyph: {
    fontSize: 16,
  },
  activityCenter: {
    flex: 1,
    minWidth: 0,
  },
  activityTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  activitySubtitle: {
    fontSize: 11,
    marginTop: 1,
  },
  activityTime: {
    fontSize: 11,
    fontWeight: '500',
    flexShrink: 0,
  },
  activityDivider: {
    height: 1,
    marginHorizontal: Spacing.lg,
  },
  deleteActBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
  quickConnectCard: {
    width: 200,
    borderRadius: 18,
    borderWidth: 1,
    padding: Spacing.md,
    justifyContent: 'space-between',
    gap: 8,
  },
  quickConnectIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickConnectTitle: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  quickConnectSubtitle: {
    fontSize: 12,
    lineHeight: 16,
    flexShrink: 1,
  },
  quickConnectBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  quickConnectBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ffffff',
  },
  activityBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  activityBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  seeAllActivitiesBtn: {
    borderTopWidth: 1,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seeAllActivitiesText: {
    fontSize: 13,
    fontWeight: '700',
  },
  announcementCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: Spacing.md,
    gap: 6,
  },
  announcementHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  announcementTitle: {
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
  },
  announcementMessage: {
    fontSize: 13,
    lineHeight: 18,
  },
  announcementBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  announcementBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
});
