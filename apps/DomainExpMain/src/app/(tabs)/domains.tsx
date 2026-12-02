import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  ScrollView,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  Modal,
  Platform,
  Keyboard,
  KeyboardAvoidingView,
  useWindowDimensions,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Radius, Spacing, Typography } from '../../constants/theme';
import { useTheme } from '../../store/theme-context';
import { useAuth } from '../../store/auth-context';
import { fetchDomainsList, createDomain, deleteDomain } from '../../services/domains';
import { fetchServersList } from '../../services/servers';
import { syncAllConnectedProviders, isInfrastructureDomain } from '../../services/providerSync';
import { getDomainLogoUrl, calculateDaysRemaining, cleanDateStr, parseSafeDate } from '../../services/liveDomainLookup';
import { DomainLogoImage } from '../../components/ui/DomainLogoImage';
import type { DomainItem } from '../../types';

function formatExpiryDate(dateStr?: string): string {
  if (!dateStr) return 'Active Domain';
  const clean = cleanDateStr(dateStr);
  if (!clean || clean.toLowerCase() === 'not published' || clean.toLowerCase() === 'unknown') return 'Active Domain';
  const ts = parseSafeDate(clean);
  if (ts !== null) {
    const d = new Date(ts);
    return `Expires ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}`;
  }
  return dateStr;
}

export default function DomainsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { user } = useAuth();

  const [domains, setDomains] = useState<DomainItem[]>([]);
  const [serversCount, setServersCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<'All' | 'Expiring' | 'Healthy' | 'Issues'>('All');
  const [refreshing, setRefreshing] = useState(false);

  // Add Domain Modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newDomainName, setNewDomainName] = useState('');
  const [newRegistrar, setNewRegistrar] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [domainError, setDomainError] = useState<string | null>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const { height: windowHeight } = useWindowDimensions();

  const availableSheetHeight = useMemo(() => {
    if (keyboardHeight > 0) {
      return Math.max(windowHeight - keyboardHeight - insets.top - 16, 260);
    }
    return Math.min(windowHeight * 0.85, 540);
  }, [keyboardHeight, windowHeight, insets.top]);

  const [isSyncing, setIsSyncing] = useState(false);

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      (e) => setKeyboardHeight(e.endCoordinates.height)
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardHeight(0)
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const loadDomains = useCallback(async (isRefresh = false) => {
    const list = await fetchDomainsList({ forceRefresh: isRefresh });
    setDomains(list);
    try {
      const srvs = await fetchServersList({ forceRefresh: isRefresh });
      setServersCount(srvs.length);
    } catch {}

    // Non-blocking background sync if portfolio is currently empty
    if (list.length === 0) {
      syncAllConnectedProviders()
        .then(() => fetchDomainsList({ forceRefresh: true }))
        .then((fresh) => {
          if (fresh.length > 0) setDomains(fresh);
        })
        .catch(() => {});
    }
  }, []);

  const handleSyncProviders = async () => {
    setIsSyncing(true);
    try {
      await syncAllConnectedProviders();
    } catch {}
    await loadDomains(true);
    setIsSyncing(false);
  };

  useEffect(() => {
    loadDomains(false);
  }, [loadDomains]);

  useFocusEffect(
    useCallback(() => {
      loadDomains(false);
    }, [loadDomains])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await syncAllConnectedProviders();
    } catch {}
    await loadDomains(true);
    setRefreshing(false);
  };

  const filteredDomains = useMemo(() => {
    const query = (searchQuery || '').trim().toLowerCase();
    return domains.filter((d) => {
      if (!d || !d.name || isInfrastructureDomain(d.name)) return false;
      const domName = (d.name || '').toLowerCase();
      const domRegistrar = (d.registrar || '').toLowerCase();
      const matchesSearch = !query || domName.includes(query) || domRegistrar.includes(query);

      const days = d.daysRemaining !== undefined ? d.daysRemaining : calculateDaysRemaining(d.expiresAt);
      const effectiveDays = days !== undefined ? days : 99;

      if (selectedFilter === 'Expiring') return matchesSearch && effectiveDays <= 10;
      if (selectedFilter === 'Healthy') return matchesSearch && effectiveDays > 10;
      if (selectedFilter === 'Issues') return matchesSearch && (d.status === 'critical' || effectiveDays <= 10);
      return matchesSearch;
    });
  }, [domains, searchQuery, selectedFilter]);

  const handleOpenAddModal = () => {
    setNewDomainName('');
    setNewRegistrar('');
    setDomainError(null);
    setIsAddModalOpen(true);
  };

  const handleCloseAddModal = () => {
    Keyboard.dismiss();
    setNewDomainName('');
    setNewRegistrar('');
    setDomainError(null);
    setIsAddModalOpen(false);
  };

  const handleAddDomain = async () => {
    const clean = newDomainName.trim().toLowerCase().replace(/^https?:\/\//i, '').split('/')[0];
    if (!clean) {
      setDomainError('Please enter a domain name.');
      return;
    }
    // Strict domain validation regex: labels separated by dots, minimum 2-char TLD
    const domainRegex = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i;
    if (!domainRegex.test(clean) || clean.split('.').pop()!.length < 2 || isInfrastructureDomain(clean)) {
      setDomainError('Please enter a valid domain format (e.g. mycompany.com or webapp.io).');
      return;
    }
    if (domains.some((d) => d.name.toLowerCase() === clean)) {
      setDomainError(`Domain "${clean}" is already in your portfolio.`);
      return;
    }

    setDomainError(null);
    setIsAdding(true);
    try {
      const created = await createDomain({
        name: clean,
        registrar: newRegistrar.trim() ? newRegistrar.trim() : undefined,
        autoRenew: true,
      });
      setDomains((prev) => [created, ...prev]);
      handleCloseAddModal();
    } catch (err: any) {
      setDomainError(err?.message || 'Failed to add domain. Please try again.');
    } finally {
      setIsAdding(false);
    }
  };

  const handleDeleteDomain = async (id: string) => {
    setDomains((prev) => prev.filter((d) => d.id !== id));
    try {
      await deleteDomain(id);
    } catch {}
  };

  return (
    <View style={[styles.container, { backgroundColor: isDark ? '#0b0f19' : '#f8fafc', paddingTop: insets.top }]}>
      {/* Header Bar */}
      <View style={styles.headerBar}>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Domains</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity
            style={[
              styles.finderButton,
              {
                backgroundColor: isDark ? '#111827' : '#f8fafc',
                borderColor: isDark ? '#1f2937' : '#e2e8f0',
              },
            ]}
            onPress={handleSyncProviders}
            disabled={isSyncing}
            activeOpacity={0.75}
          >
            <Ionicons name="sync-outline" size={19} color={colors.primary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.finderButton,
              {
                backgroundColor: isDark ? '#111827' : '#f8fafc',
                borderColor: isDark ? '#1f2937' : '#e2e8f0',
              },
            ]}
            onPress={() => router.push('/finder')}
            activeOpacity={0.75}
          >
            <Ionicons name="search-outline" size={19} color={colors.primary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.addButtonSquare, { backgroundColor: colors.primary }]}
            onPress={handleOpenAddModal}
            activeOpacity={0.8}
          >
            <Ionicons name="add" size={22} color="#ffffff" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Search Input */}
      <View style={styles.searchSection}>
        <View
          style={[
            styles.searchBox,
            {
              backgroundColor: isDark ? '#111827' : '#ffffff',
              borderColor: isDark ? '#1f2937' : '#f1f5f9',
            },
          ]}
        >
          <Ionicons name="search-outline" size={20} color={colors.textSecondary} style={{ marginRight: 8 }} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Search domains..."
            placeholderTextColor={colors.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoCapitalize="none"
            returnKeyType="search"
            disableFullscreenUI={true}
            onSubmitEditing={() => {
              if (searchQuery.trim() && filteredDomains.length === 0) {
                router.push({ pathname: '/finder', params: { q: searchQuery.trim() } } as any);
              }
            }}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Filter Pills Row */}
      <View style={styles.filtersSection}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
          {(['All', 'Expiring', 'Healthy', 'Issues'] as const).map((filter) => {
            const isSelected = selectedFilter === filter;
            return (
              <TouchableOpacity
                key={filter}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: isSelected
                      ? (isDark ? 'rgba(56, 189, 248, 0.15)' : '#e0f2fe')
                      : (isDark ? '#111827' : '#ffffff'),
                    borderColor: isSelected ? (isDark ? '#38bdf8' : '#0284c7') : (isDark ? '#1f2937' : '#e2e8f0'),
                  },
                ]}
                onPress={() => setSelectedFilter(filter)}
                activeOpacity={0.75}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    {
                      color: isSelected ? (isDark ? '#38bdf8' : '#0284c7') : colors.textSecondary,
                      fontWeight: isSelected ? '700' : '500',
                    },
                  ]}
                >
                  {filter}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Domain Cards List */}
      <FlatList
        data={filteredDomains}
        keyExtractor={(item) => item.id}
        renderItem={({ item: domain }) => {
          const logoUri = domain.logoUrl || getDomainLogoUrl(domain.name);
          const expDays = calculateDaysRemaining(domain.expiresAt);
          const daysCount = expDays !== undefined
            ? expDays
            : domain.expiresAt && domain.daysRemaining !== undefined
            ? domain.daysRemaining
            : undefined;

          return (
            <TouchableOpacity
              key={domain.id}
              style={[
                styles.domainCard,
                {
                  backgroundColor: isDark ? '#111827' : '#ffffff',
                  borderColor: isDark ? '#1f2937' : '#f1f5f9',
                },
              ]}
              onPress={() => {
                const targetId = domain.id || domain.name;
                if (targetId) {
                  router.push({ pathname: '/domain/[id]', params: { id: targetId } });
                }
              }}
              activeOpacity={0.8}
            >
              <DomainLogoImage
                domainName={domain.name}
                logoUrl={logoUri}
                size={48}
                borderRadius={14}
              />

              <View style={styles.domainInfoCol}>
                <Text style={[styles.domainName, { color: colors.text }]} numberOfLines={1}>
                  {domain.name}
                </Text>
                <Text style={[styles.registrarLabel, { color: colors.textSecondary }]} numberOfLines={1}>
                  ● {domain.registrar || 'Authoritative Registry'}
                </Text>
                <View style={styles.expiryRow}>
                  <Ionicons name="calendar-outline" size={13} color={colors.textSecondary} style={{ marginRight: 4 }} />
                  <Text style={[styles.expiryDateText, { color: colors.textSecondary }]}>
                    {formatExpiryDate(domain.expiresAt)}
                  </Text>
                </View>
              </View>

              <View style={{ alignItems: 'flex-end', justifyContent: 'space-between', minHeight: 48 }}>
                <TouchableOpacity
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 11,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.05)',
                  }}
                  onPress={(e) => {
                    e.stopPropagation();
                    handleDeleteDomain(domain.id);
                  }}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  activeOpacity={0.6}
                >
                  <Ionicons name="close" size={13} color={colors.textMuted} />
                </TouchableOpacity>

                <View style={styles.daysBadgePill}>
                  <View
                    style={[
                      styles.daysBadgeDot,
                      daysCount !== undefined && daysCount <= 14
                        ? { backgroundColor: '#ef4444' }
                        : daysCount !== undefined && daysCount <= 30
                        ? { backgroundColor: '#f59e0b' }
                        : { backgroundColor: '#10b981' },
                    ]}
                  />
                  <Text
                    style={[
                      styles.daysBadgePillText,
                      daysCount !== undefined && daysCount <= 14
                        ? { color: '#dc2626' }
                        : daysCount !== undefined && daysCount <= 30
                        ? { color: '#d97706' }
                        : { color: '#059669' },
                    ]}
                  >
                    {daysCount !== undefined
                      ? daysCount > 0
                        ? `${daysCount}d`
                        : daysCount === 0
                        ? 'Today'
                        : 'Expired'
                      : 'Active'}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <View
            style={[
              styles.emptyCard,
              {
                backgroundColor: isDark ? '#111827' : '#ffffff',
                borderColor: isDark ? '#1f2937' : '#f1f5f9',
              },
            ]}
          >
            <Text style={[styles.emptyTitle, { color: colors.text }]}>No domains found</Text>
            <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
              {searchQuery
                ? `No matches for "${searchQuery}" in your portfolio.`
                : serversCount > 0
                ? `You have ${serversCount} connected server(s) in the Servers tab. Pull down to refresh or map domains from your VPS nodes.`
                : 'Track or register your first domain.'}
            </Text>
            {serversCount > 0 && !searchQuery && (
              <TouchableOpacity
                style={{
                  marginTop: 14,
                  backgroundColor: '#0284c7',
                  paddingHorizontal: 16,
                  paddingVertical: 10,
                  borderRadius: 8,
                }}
                onPress={() => router.push('/(tabs)/servers' as any)}
              >
                <Text style={{ color: '#ffffff', fontWeight: '700', fontSize: 13 }}>
                  View Connected Servers ({serversCount}) →
                </Text>
              </TouchableOpacity>
            )}
          </View>
        }
        contentContainerStyle={[styles.scrollList, { paddingBottom: Spacing.xxxl + 120 }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
        }
        showsVerticalScrollIndicator={false}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'}
      />

      {/* Add Domain Modal */}
      <Modal
        visible={isAddModalOpen}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={handleCloseAddModal}
      >
        <View
          style={[
            styles.modalOverlay,
            { paddingBottom: keyboardHeight },
          ]}
        >
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={handleCloseAddModal}
          />
          <View
            style={[
              styles.modalContent,
              {
                backgroundColor: isDark ? '#111827' : '#ffffff',
                borderColor: isDark ? '#1f2937' : '#e2e8f0',
                maxHeight: availableSheetHeight,
                paddingBottom: keyboardHeight > 0 ? 16 : Math.max(insets.bottom, 24),
              },
            ]}
          >
            <ScrollView
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ paddingBottom: keyboardHeight > 0 ? 20 : 8 }}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="none"
              showsVerticalScrollIndicator={false}
              bounces={false}
            >
                <View style={styles.modalHeader}>
                  <Text style={[styles.modalTitle, { color: colors.text }]}>Add New Domain</Text>
                  <TouchableOpacity onPress={handleCloseAddModal} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                    <Ionicons name="close" size={22} color={colors.textSecondary} />
                  </TouchableOpacity>
                </View>

                {domainError ? (
                  <View style={styles.errorBanner}>
                    <Ionicons name="alert-circle" size={18} color="#ef4444" style={{ marginRight: 8 }} />
                    <Text style={styles.errorText}>{domainError}</Text>
                  </View>
                ) : null}

                <View style={styles.modalForm}>
                  <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
                    Domain Name <Text style={{ color: '#ef4444' }}>*</Text>
                  </Text>
                  <TextInput
                    style={[
                      styles.modalInput,
                      {
                        backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                        color: colors.text,
                        borderColor: domainError ? '#ef4444' : (isDark ? '#334155' : '#e2e8f0'),
                      },
                    ]}
                    placeholder="e.g. mycompany.com"
                    placeholderTextColor={colors.textMuted}
                    value={newDomainName}
                    onChangeText={(val) => {
                      setNewDomainName(val);
                      if (domainError) setDomainError(null);
                    }}
                    autoCapitalize="none"
                    autoCorrect={false}
                    disableFullscreenUI={true}
                  />

                  <Text style={[styles.inputLabel, { color: colors.textSecondary, marginTop: 12 }]}>
                    Registrar (Optional)
                  </Text>
                  <TextInput
                    style={[
                      styles.modalInput,
                      {
                        backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                        color: colors.text,
                        borderColor: isDark ? '#334155' : '#e2e8f0',
                      },
                    ]}
                    placeholder="e.g. GoDaddy, Cloudflare, Namecheap"
                    placeholderTextColor={colors.textMuted}
                    value={newRegistrar}
                    onChangeText={setNewRegistrar}
                    autoCapitalize="words"
                    disableFullscreenUI={true}
                  />

                  <TouchableOpacity
                    style={[
                      styles.submitButton,
                      {
                        backgroundColor: colors.primary,
                        opacity: !newDomainName.trim() || isAdding ? 0.6 : 1,
                      },
                    ]}
                    onPress={handleAddDomain}
                    disabled={!newDomainName.trim() || isAdding}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.submitButtonText}>
                      {isAdding ? 'Adding...' : 'Add Domain'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.sm,
  },
  headerTitle: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  finderButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonSquare: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0284c7',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  searchSection: {
    paddingHorizontal: Spacing.lg,
    marginTop: 6,
    marginBottom: 12,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    height: 48,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
  },
  filtersSection: {
    marginBottom: 14,
  },
  filterScroll: {
    paddingHorizontal: Spacing.lg,
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 18,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.02,
    shadowRadius: 2,
    elevation: 1,
  },
  filterPillText: {
    fontSize: 13,
  },
  scrollList: {
    paddingHorizontal: Spacing.lg,
    gap: 12,
  },
  domainCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  domainInfoCol: {
    flex: 1,
    marginLeft: 14,
    marginRight: 8,
    justifyContent: 'center',
  },
  domainName: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.2,
    marginBottom: 2,
  },
  registrarLabel: {
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 4,
  },
  expiryRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  expiryDateText: {
    fontSize: 12,
    fontWeight: '500',
  },
  daysBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
    gap: 5,
    flexShrink: 0,
  },
  daysBadgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10b981',
  },
  daysBadgePillText: {
    color: '#059669',
    fontSize: 12,
    fontWeight: '800',
  },
  emptyCard: {
    padding: Spacing.xxl,
    borderRadius: Radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    marginTop: Spacing.lg,
  },
  emptyTitle: {
    ...Typography.titleSmall,
    fontWeight: '700',
  },
  emptySubtitle: {
    ...Typography.bodyMedium,
    marginTop: 4,
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    width: '100%',
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    padding: Spacing.xl,
    borderWidth: 1,
    zIndex: 10,
    elevation: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  modalTitle: {
    ...Typography.titleMedium,
    fontWeight: '700',
  },
  modalForm: {
    gap: Spacing.sm,
  },
  inputLabel: {
    ...Typography.bodySmall,
    fontWeight: '600',
  },
  modalInput: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    height: 48,
    fontSize: 15,
  },
  submitButton: {
    borderRadius: Radius.md,
    padding: Spacing.md,
    alignItems: 'center',
    marginTop: Spacing.md,
  },
  submitButtonText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 15,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  errorText: {
    ...Typography.bodySmall,
    color: '#dc2626',
    flex: 1,
    fontWeight: '500',
  },
});
