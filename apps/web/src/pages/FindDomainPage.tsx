import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FindDomainHeader,
  DomainSearchHero,
  TldAvailabilityResults,
  RegistrarPriceCards,
  DomainLookupInspector,
  WatchlistSection,
  SearchEmptyState,
  SearchState,
  DomainAvailabilityStatus,
  TldAvailabilityItem,
  WatchlistItem,
  SUPPORTED_TLDS,
  FindDomainSummary,
} from '@/features/find-domain';
import {
  AVAILABILITY_PROVIDER_LABELS,
  formatMinorUnits,
  searchDomainAvailabilityAcrossTlds,
  type DomainAvailabilityResult,
} from '@/api/domain-search';
import { ApiError } from '@/api/client';
import { addRecentSearch, clearRecentSearches, readRecentSearches } from '@/lib/recentSearches';
import { usePreferences } from '@/preferences/PreferencesContext';
import { getActiveCurrency } from '@/lib/currency';

import { useSearchParams } from 'react-router-dom';
import { WhoisDetailsModal } from '@/components/whois/WhoisDetailsModal';
import { PlanUpgradeGate } from '@/components/billing/PlanUpgradeGate';
import { useBillingAccess } from '@/hooks/useBillingAccess';
import { lookupWhois } from '@/api/whois';
import type { NormalizedWhoisData } from '@/api/whois.types';

interface LiveRow {
  item: TldAvailabilityItem;
  results: DomainAvailabilityResult[];
  requestError: string | null;
}

function expandSearchDomains(input: string, tlds: string[]): string[] {
  const trimmed = input.trim().toLowerCase().replace(/\.$/u, '');
  if (trimmed.length === 0) return [];
  if (trimmed.includes('.')) {
    const lastDot = trimmed.lastIndexOf('.');
    const base = trimmed.slice(0, lastDot).replace(/[^a-z0-9-]/gu, '');
    const explicitTld = trimmed.slice(lastDot);
    if (!base) return [];
    const others = tlds.filter((tld) => tld !== explicitTld).map((tld) => `${base}${tld}`);
    return [`${base}${explicitTld}`, ...others];
  }
  const keyword = trimmed.replace(/[^a-z0-9-]/gu, '');
  if (keyword.length === 0) return [];
  return tlds.map((tld) => `${keyword}${tld}`);
}

function tldOf(domain: string): string {
  const dot = domain.lastIndexOf('.');
  return dot >= 0 ? domain.slice(dot) : '';
}

function aggregateStatus(results: DomainAvailabilityResult[]): DomainAvailabilityStatus {
  const states = new Set(results.map((result) => result.state));
  if (states.has('AVAILABLE') || states.has('PREMIUM')) return 'available';
  if (states.has('UNAVAILABLE')) return 'registered';
  return 'unknown';
}

function statusLabel(status: DomainAvailabilityStatus, premium: boolean): string {
  if (status === 'available') return premium ? 'Available · Premium' : 'Possibly available';
  if (status === 'registered') return 'Likely registered';
  return 'Unknown';
}

function pricedResult(results: DomainAvailabilityResult[]): DomainAvailabilityResult | undefined {
  const ordered = [...results].sort((a, b) => {
    const rank = (state: DomainAvailabilityResult['state']): number =>
      state === 'AVAILABLE' ? 0 : state === 'PREMIUM' ? 1 : 2;
    return rank(a.state) - rank(b.state);
  });
  return ordered.find(
    (result) =>
      (result.state === 'AVAILABLE' || result.state === 'PREMIUM') &&
      result.registrationPriceMinorUnits !== null,
  );
}

type SearchSort = 'availability' | 'price' | 'tld' | 'match';

const AVAILABILITY_RANK: Record<DomainAvailabilityStatus, number> = {
  available: 0,
  registered: 1,
  unknown: 2,
};

/** Orders results by the user's default sort. Prices are never converted between currencies, so mixed-currency pairs keep availability order. */
function sortRows(rows: LiveRow[], sort: SearchSort): LiveRow[] {
  if (sort === 'match') return rows;
  const byAvailability = (a: LiveRow, b: LiveRow) =>
    AVAILABILITY_RANK[a.item.status] - AVAILABILITY_RANK[b.item.status];
  const copy = [...rows];
  if (sort === 'tld') return copy.sort((a, b) => a.item.tld.localeCompare(b.item.tld));
  if (sort === 'availability') return copy.sort(byAvailability);

  return copy.sort((a, b) => {
    const priceA = pricedResult(a.results);
    const priceB = pricedResult(b.results);
    if (!priceA && !priceB) return byAvailability(a, b);
    if (!priceA) return 1;
    if (!priceB) return -1;
    if (priceA.currency !== priceB.currency) return byAvailability(a, b);
    return (priceA.registrationPriceMinorUnits ?? 0) - (priceB.registrationPriceMinorUnits ?? 0);
  });
}

function buildRow(
  domain: string,
  results: DomainAvailabilityResult[],
  requestError: string | null,
  isSaved: boolean,
): LiveRow {
  const status = requestError ? 'unknown' : aggregateStatus(results);
  const priced = requestError ? undefined : pricedResult(results);
  const source = priced ? AVAILABILITY_PROVIDER_LABELS[priced.provider] : undefined;
  const firstYear = priced
    ? formatMinorUnits(priced.registrationPriceMinorUnits, priced.currency)
    : null;
  const renewal = priced
    ? formatMinorUnits(priced.renewalPriceMinorUnits, priced.currency)
    : null;
  const premium = results.some((result) => result.premium);
  const partial = results.some((result) => result.state === 'ERROR');
  return {
    item: {
      bestRegistrar: source,
      bestRegistrarBadge: premium ? '(Premium)' : partial ? '(Partial)' : undefined,
      domain,
      firstYearPriceFormatted: firstYear ?? undefined,
      id: `live-${domain}`,
      isSaved,
      renewalPriceFormatted: renewal ?? undefined,
      status,
      statusLabel: requestError ? 'Check failed' : statusLabel(status, premium),
      tld: tldOf(domain),
      topPickTag: premium ? 'Premium' : undefined,
    },
    requestError,
    results,
  };
}

export const FindDomainPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialQueryFromUrl = searchParams.get('q') || '';
  const [query, setQuery] = useState(initialQueryFromUrl);
  const { discovery, status: preferencesStatus } = usePreferences();
  const [selectedTlds, setSelectedTlds] = useState<string[]>(SUPPORTED_TLDS);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => readRecentSearches());
  const lastAppliedTldsRef = useRef<string>('');

  // Synchronize with the user's saved default TLDs from Preferences
  useEffect(() => {
    if (preferencesStatus !== 'ready') return;
    const currentKey = discovery.defaultCheckedTlds.join(',');
    if (lastAppliedTldsRef.current !== currentKey) {
      lastAppliedTldsRef.current = currentKey;
      const wanted = discovery.defaultCheckedTlds.filter((tld) => SUPPORTED_TLDS.includes(tld));
      if (wanted.length > 0) setSelectedTlds(wanted);
    }
  }, [preferencesStatus, discovery.defaultCheckedTlds]);

  // Real-time synchronization event from Settings Domain Discovery tab
  useEffect(() => {
    const handleDiscoveryChanged = (e: Event) => {
      const customEvent = e as CustomEvent<{ defaultCheckedTlds?: string[] }>;
      if (customEvent.detail?.defaultCheckedTlds) {
        const wanted = customEvent.detail.defaultCheckedTlds.filter((tld) =>
          SUPPORTED_TLDS.includes(tld),
        );
        if (wanted.length > 0) setSelectedTlds(wanted);
      }
    };
    window.addEventListener('domainpulse:discovery-settings-changed', handleDiscoveryChanged);
    return () => {
      window.removeEventListener('domainpulse:discovery-settings-changed', handleDiscoveryChanged);
    };
  }, []);

  const [searchState, setSearchState] = useState<SearchState>('empty');
  const [rows, setRows] = useState<LiveRow[]>([]);
  const [selectedDomain, setSelectedDomain] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>(() => {
    try {
      const saved = localStorage.getItem('domainpulse_find_domain_watchlist');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('domainpulse_find_domain_watchlist', JSON.stringify(watchlist));
    } catch {}
  }, [watchlist]);

  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const feedbackTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const showFeedback = (msg: string) => {
    if (feedbackTimeoutRef.current) clearTimeout(feedbackTimeoutRef.current);
    setActionFeedback(msg);
    feedbackTimeoutRef.current = setTimeout(() => setActionFeedback(null), 3000);
  };
  const { canAccessDomainLookup, recordDomainLookup, freeTrial, freeTrialExpired } = useBillingAccess();
  const [whoisModalDomain, setWhoisModalDomain] = useState<string | null>(null);
  const [whoisData, setWhoisData] = useState<NormalizedWhoisData | null>(null);
  const [whoisLoading, setWhoisLoading] = useState(false);
  const [whoisError, setWhoisError] = useState<string | null>(null);

  const handleOpenWhois = async (domainName: string) => {
    setWhoisModalDomain(domainName);
    setWhoisData(null);
    setWhoisError(null);
    if (!canAccessDomainLookup(domainName)) {
      setWhoisLoading(false);
      return;
    }
    void recordDomainLookup(domainName);
    setWhoisLoading(true);
    try {
      const data = await lookupWhois(domainName);
      setWhoisData(data);
    } catch (err: any) {
      setWhoisError(err?.message || 'Failed to fetch WHOIS record');
    } finally {
      setWhoisLoading(false);
    }
  };
  const requestIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const initialSearchTriggeredRef = useRef(false);

  // Derived set of saved domain names
  const savedSet = useMemo(() => new Set(watchlist.map((w) => w.domain)), [watchlist]);

  const items = useMemo(
    () =>
      sortRows(rows, discovery.defaultSearchSort).map((row) => ({
        ...row.item,
        isSaved: savedSet.has(row.item.domain),
      })),
    [rows, savedSet, discovery.defaultSearchSort],
  );

  const summary = useMemo<FindDomainSummary>(() => {
    const availableCount = rows.filter((row) => row.item.status === 'available').length;
    const registeredCount = rows.filter((row) => row.item.status === 'registered').length;
    const priced = rows.flatMap((row) =>
      row.results
        .filter(
          (result) =>
            (result.state === 'AVAILABLE' || result.state === 'PREMIUM') &&
            result.registrationPriceMinorUnits !== null &&
            result.currency !== null,
        )
        .map((result) => ({ domain: row.item.domain, result })),
    );
    const activeCurrency = getActiveCurrency();
    const preferredPriced = priced.filter((entry) => entry.result.currency === activeCurrency);
    const pool = preferredPriced.length > 0 ? preferredPriced : priced;
    const lowest =
      pool.length > 0
        ? pool.reduce((min, curr) =>
            (curr.result.registrationPriceMinorUnits ?? Number.MAX_SAFE_INTEGER) <
            (min.result.registrationPriceMinorUnits ?? Number.MAX_SAFE_INTEGER)
              ? curr
              : min,
          )
        : null;
    const lowestFormatted =
      lowest && lowest.result.registrationPriceMinorUnits !== null && lowest.result.currency
        ? formatMinorUnits(lowest.result.registrationPriceMinorUnits, lowest.result.currency)
        : null;
    return {
      activeQuery: query,
      availableCount,
      extensionsCheckedCount: rows.length,
      lowestRegDetails:
        lowest && lowestFormatted
          ? `(${lowest.domain} ${AVAILABILITY_PROVIDER_LABELS[lowest.result.provider]})`
          : '',
      lowestRegPriceFormatted: lowestFormatted ? `${lowestFormatted}/yr` : '—',
      registeredCount,
    };
  }, [rows, query]);

  const selectedRow = selectedDomain ? rows.find((row) => row.item.domain === selectedDomain) ?? null : null;
  const inspectorDomain = selectedRow?.item.domain ?? rows[0]?.item.domain ?? '';
  const inspectorResults = selectedRow?.results ?? rows[0]?.results ?? [];
  const inspectorError = selectedRow?.requestError ?? (rows[0]?.requestError ?? null);
  const inspectorStatus = selectedRow?.item.status ?? rows[0]?.item.status ?? 'unknown';
  const inspectorAvailable = inspectorStatus === 'available';

  const allUnconfigured =
    rows.length > 0 &&
    rows.every((row) => row.results.length > 0 && row.results.every((r) => r.state === 'UNCONFIGURED'));
  const partialFailures = rows.filter((row) =>
    row.results.some((result) => result.state === 'ERROR'),
  ).length;

  const handleSearch = async (newQuery: string) => {
    const tlds = discovery.availabilityCheckMode === 'all' ? SUPPORTED_TLDS : selectedTlds;
    const domains = expandSearchDomains(newQuery, tlds);
    setQuery(newQuery.trim());
    if (domains.length > 0 && discovery.savedSearchHistory) {
      setRecentSearches(addRecentSearch(newQuery));
    }
    if (domains.length === 0) {
      abortRef.current?.abort();
      setRows([]);
      setSelectedDomain(null);
      setSearchError(null);
      setSearchState('empty');
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setSearchState('loading');
    setSearchError(null);

    let nextRows: LiveRow[];
    try {
      const firstDomain = domains[0] as string;
      const base = firstDomain.slice(0, firstDomain.lastIndexOf('.'));
      const results = await searchDomainAvailabilityAcrossTlds(
        base,
        domains.map(tldOf),
        controller.signal,
      );
      if (controller.signal.aborted || requestIdRef.current !== requestId) return;
      const byDomain = new Map(results.map((result) => [result.domain, result]));
      nextRows = domains.map((domain) => {
        const result = byDomain.get(domain);
        return buildRow(domain, result?.results ?? [], result ? null : 'No availability result was returned.', savedSet.has(domain));
      });
    } catch (error) {
      if (controller.signal.aborted || requestIdRef.current !== requestId) return;
      const reason = error instanceof ApiError
        ? error.status === 404
          ? 'Domain availability is not available on this backend.'
          : error.detail
        : 'The availability check could not be completed.';
      nextRows = domains.map((domain) => buildRow(domain, [], reason, savedSet.has(domain)));
    }

    setRows(nextRows);
    setSelectedDomain(nextRows[0]?.item.domain ?? null);
    if (nextRows.length > 0 && nextRows.every((row) => row.requestError)) {
      setSearchError(nextRows[0]?.requestError ?? 'The availability check could not be completed.');
      setSearchState('error');
    } else {
      setSearchState('results');
    }
  };

  useEffect(() => {
    if (initialQueryFromUrl && !initialSearchTriggeredRef.current && preferencesStatus === 'ready') {
      initialSearchTriggeredRef.current = true;
      void handleSearch(initialQueryFromUrl);
    }
  }, [initialQueryFromUrl, preferencesStatus]);

  const handleToggleTld = (tld: string) => {
    setSelectedTlds((prev) =>
      prev.includes(tld) ? prev.filter((t) => t !== tld) : [...prev, tld],
    );
  };

  const handleSelectAllTlds = () => {
    if (selectedTlds.length === SUPPORTED_TLDS.length) {
      setSelectedTlds(['.com', '.in']);
    } else {
      setSelectedTlds(SUPPORTED_TLDS);
    }
  };

  const handleSelectDomain = (domain: string) => {
    setSelectedDomain(domain);
  };

  const handleCompareRegistrars = (domain: string) => {
    setSelectedDomain(domain);
    const el = document.getElementById('registrar-price-cards');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const watchlistPriceFor = (domain: string): { price: string; registrar: string; status: DomainAvailabilityStatus } => {
    const row = rows.find((candidate) => candidate.item.domain === domain);
    const priced = row ? pricedResult(row.results) : undefined;
    const formatted = priced
      ? formatMinorUnits(priced.registrationPriceMinorUnits, priced.currency)
      : null;
    return {
      price: formatted ? `${formatted}/yr` : 'Price unavailable',
      registrar: priced ? AVAILABILITY_PROVIDER_LABELS[priced.provider] : 'Live check',
      status: row?.item.status ?? 'unknown',
    };
  };

  const handleToggleWatchlist = (
    item: TldAvailabilityItem | { domain: string; priceFormatted: string; registrarHint?: string },
  ) => {
    if (savedSet.has(item.domain)) {
      setWatchlist((prev) => prev.filter((w) => w.domain !== item.domain));
      showFeedback(`Removed ${item.domain} from Watchlist`);
      return;
    }
    const live = watchlistPriceFor(item.domain);
    const newItem: WatchlistItem = {
      domain: item.domain,
      id: `watch-${Date.now()}-${item.domain}`,
      priceFormatted: live.price,
      registrarNote: live.registrar,
      status: live.status,
    };
    setWatchlist((prev) => [newItem, ...prev]);
    showFeedback(`Saved ${item.domain} to Watchlist`);
  };

  const handleToggleWatchlistFromInspector = (domain: string) => {
    if (savedSet.has(domain)) {
      setWatchlist((prev) => prev.filter((w) => w.domain !== domain));
      showFeedback(`Removed ${domain} from Watchlist`);
    } else {
      const live = watchlistPriceFor(domain);
      const newItem: WatchlistItem = {
        domain,
        id: `watch-${Date.now()}-${domain}`,
        priceFormatted: live.price,
        registrarNote: live.registrar,
        status: live.status,
      };
      setWatchlist((prev) => [newItem, ...prev]);
      showFeedback(`Saved ${domain} to Watchlist`);
    }
  };

  const handleRemoveWatchlist = (id: string) => {
    setWatchlist((prev) => prev.filter((w) => w.id !== id));
  };

  const handleClearWatchlist = () => {
    setWatchlist([]);
  };

  const handleScrollToWatchlist = () => {
    const el = document.getElementById('saved-watchlist-widget');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
      el.classList.add('ring-2', 'ring-primary');
      setTimeout(() => el.classList.remove('ring-2', 'ring-primary'), 600);
    }
  };

  return (
    <div className="flex flex-col gap-unit-md w-full pb-unit-2xl">
      {/* Header with Title and Watchlist Button */}
      <FindDomainHeader watchlistCount={watchlist.length} onOpenWatchlist={handleScrollToWatchlist} />

      {/* Primary Search Hero with TLD filters & metrics */}
      <DomainSearchHero
        query={query}
        onQueryChange={setQuery}
        onSearch={handleSearch}
        selectedTlds={selectedTlds}
        onToggleTld={handleToggleTld}
        onSelectAllTlds={handleSelectAllTlds}
        summary={summary}
        showSummary={searchState === 'results'}
      />

      {discovery.savedSearchHistory && recentSearches.length > 0 && (
        <div className="flex flex-wrap items-center gap-unit-xs" aria-label="Recent searches">
          <span className="text-caption-xs font-semibold uppercase tracking-wider text-secondary">Recent</span>
          {recentSearches.map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => {
                setQuery(term);
                void handleSearch(term);
              }}
              className="rounded-full border border-outline-variant/50 bg-surface-container-lowest px-3 py-1 text-label-md text-on-surface hover:bg-surface-container-low"
            >
              {term}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              clearRecentSearches();
              setRecentSearches([]);
            }}
            className="text-label-md text-secondary underline-offset-2 hover:underline"
          >
            Clear
          </button>
        </div>
      )}

      {allUnconfigured && searchState === 'results' && (
        <aside
          className="rounded-lg border border-amber-200/50 bg-amber-50 px-unit-base py-unit-sm text-body-sm text-amber-900"
          role="note"
        >
          <strong>Live registrar search isn&apos;t configured.</strong> DomainPulse&apos;s registrar
          lookup service has no provider credentials set up yet, so live availability checks can&apos;t
          run. You don&apos;t need to connect your own account.
        </aside>
      )}

      {partialFailures > 0 && searchState === 'results' && (
        <aside
          className="rounded-lg border border-amber-200/50 bg-amber-50 px-unit-base py-unit-sm text-body-sm text-amber-900"
          role="note"
        >
          <strong>Partial results.</strong> {partialFailures} of {rows.length} domains had at
          least one provider check fail. Successful provider results are unaffected.
        </aside>
      )}

      {/* Main Content Area depending on SearchState */}
      {searchState === 'results' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-unit-lg items-start">
          {/* Left Column (8 cols): TLD Availability Table */}
          <div className="xl:col-span-8 flex flex-col gap-unit-base min-w-0">
            <TldAvailabilityResults
              items={items}
              selectedDomain={inspectorDomain}
              onSelectDomain={handleSelectDomain}
              onToggleWatchlist={handleToggleWatchlist}
              onCompareRegistrars={handleCompareRegistrars}
              onOpenWhois={handleOpenWhois}
            />
          </div>

          {/* Right Column (4 cols): Provider Breakdown, Registrar Pricing & Watchlist */}
          <div className="xl:col-span-4 flex flex-col gap-unit-base">
            {inspectorDomain && (
              <div id="domain-lookup-inspector">
                <DomainLookupInspector
                  domain={inspectorDomain}
                  status={inspectorStatus}
                  results={inspectorResults}
                  requestError={inspectorError}
                  onToggleWatchlist={handleToggleWatchlistFromInspector}
                  isSaved={savedSet.has(inspectorDomain)}
                  onOpenWhois={handleOpenWhois}
                />
              </div>
            )}

            {inspectorDomain && (
              <div id="registrar-price-cards">
                <RegistrarPriceCards
                  domain={inspectorDomain}
                  isAvailable={inspectorAvailable}
                  results={inspectorResults}
                />
              </div>
            )}

            <WatchlistSection
              watchlist={watchlist}
              onInspect={(domain, status) => {
                setSelectedDomain(domain);
                void status;
              }}
              onRemove={handleRemoveWatchlist}
              onClearAll={handleClearWatchlist}
            />
          </div>
        </div>
      )}

      {/* State 2: Checking / Loading State */}
      {searchState === 'loading' && (
        <div className="flex flex-col items-center justify-center p-unit-2xl bg-surface-container-lowest rounded-xl shadow-sm text-center border border-outline-variant/30">
          <div className="w-16 h-16 relative flex items-center justify-center mb-unit-md">
            <div className="absolute inset-0 rounded-full border-4 border-surface-container-highest border-t-primary animate-spin"></div>
            <span className="material-symbols-outlined text-primary text-[28px]">dns</span>
          </div>
          <h3 className="font-headline-md text-headline-md text-on-surface mb-unit-xs font-semibold">
            Checking selected domain extensions...
          </h3>
          <p className="font-body-md text-body-md text-secondary max-w-md mb-unit-lg">
            Running live availability checks for query &quot;{query}&quot;
          </p>
          <div className="w-full max-w-lg bg-surface-container-low rounded-lg p-unit-md flex flex-col gap-2 font-caption-xs text-caption-xs border border-outline-variant/20">
            <div className="flex items-center justify-between text-secondary">
              <span>Checking extensions status</span>
              <span className="text-primary font-semibold font-label-mono animate-pulse">
                Evaluating...
              </span>
            </div>
            <div className="w-full bg-surface-container h-1.5 rounded-full overflow-hidden">
              <div className="bg-primary h-full rounded-full w-4/5 animate-pulse"></div>
            </div>
            <p className="text-center text-outline text-[11px] pt-1">
              The backend checks domain availability; results are estimates until confirmed by a registrar.
            </p>
          </div>
        </div>
      )}

      {/* State 3: Empty State */}
      {searchState === 'empty' && <SearchEmptyState onSelectPrompt={handleSearch} />}

      {whoisModalDomain && !canAccessDomainLookup(whoisModalDomain) ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl bg-surface-container-lowest border border-outline-variant/40 p-4 shadow-2xl">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-bold text-on-surface">{whoisModalDomain}</span>
              <button
                type="button"
                onClick={() => setWhoisModalDomain(null)}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-secondary hover:bg-surface-container cursor-pointer"
              >
                Close
              </button>
            </div>
            <PlanUpgradeGate
              locked={true}
              canRenewFreeTrial={Boolean(freeTrial?.canRenew)}
              compact
              title={
                freeTrialExpired
                  ? '7-Day Free Trial Expired — Upgrade Plan'
                  : 'Free 5-Domain Limit Reached — Upgrade Plan'
              }
              description={
                freeTrialExpired
                  ? 'Your 7-day free trial has expired. Upgrade your plan or renew to inspect full domain details.'
                  : 'You have already viewed 5 domains on your 7-day free trial. Upgrade your plan to unlock details for more domains.'
              }
              highlights={['Unlimited Domain Details', 'Live WHOIS & RDAP', 'DNS & SSL Records']}
            >
              <div className="p-6 space-y-3">
                <div className="h-5 w-40 rounded bg-slate-500/20" />
                <div className="h-4 w-full rounded bg-slate-500/20" />
                <div className="h-4 w-3/4 rounded bg-slate-500/20" />
              </div>
            </PlanUpgradeGate>
          </div>
        </div>
      ) : whoisModalDomain ? (
        <WhoisDetailsModal
          data={whoisData}
          domainName={whoisModalDomain}
          isOpen={Boolean(whoisModalDomain)}
          onClose={() => {
            setWhoisModalDomain(null);
            setWhoisData(null);
            setWhoisError(null);
          }}
          loading={whoisLoading}
          error={whoisError}
          onRefresh={() => whoisModalDomain && void handleOpenWhois(whoisModalDomain)}
          onAddToPortfolio={(domain) => handleToggleWatchlistFromInspector(domain)}
        />
      ) : null}

      {actionFeedback && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900/95 text-white shadow-2xl border border-slate-700/60 text-body-sm font-medium backdrop-blur-md animate-in fade-in slide-in-from-bottom-2 duration-150"
        >
          <span className="material-symbols-outlined text-[18px] text-emerald-400">check_circle</span>
          <span>{actionFeedback}</span>
        </div>
      )}

      {/* State 4: Error State */}
      {searchState === 'error' && (
        <div className="flex flex-col items-center justify-center p-unit-2xl bg-surface-container-lowest rounded-xl shadow-sm text-center border border-outline-variant/30">
          <div className="w-16 h-16 rounded-full bg-rose-50 flex items-center justify-center text-rose-700 mb-unit-md border border-rose-200/50">
            <span className="material-symbols-outlined text-[32px]">error</span>
          </div>
          <h3 className="font-headline-md text-headline-md text-on-surface mb-unit-xs font-semibold">
            Availability check failed
          </h3>
          <p className="font-body-md text-body-md text-secondary max-w-md mb-unit-lg">
            {searchError ?? 'The availability check could not be completed.'}
          </p>
          <button
            type="button"
            onClick={() => handleSearch(query)}
            className="h-9 px-unit-md rounded-lg bg-primary text-on-primary font-label-md text-label-md hover:bg-tertiary transition-colors cursor-pointer"
          >
            Retry search
          </button>
        </div>
      )}
    </div>
  );
};

export default FindDomainPage;
