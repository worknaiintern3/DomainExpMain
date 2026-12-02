import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { useAuth } from '@/auth/AuthContext';
import {
  fetchPortfolioSummary,
  fetchDomainsList,
  fetchServersList,
  fetchApplicationsList,
  syncAllProviders,
  type DomainItem,
  type ServerItem,
  type ApplicationItem,
  type PortfolioSummary,
  PROVIDER_LOGOS,
  formatRegistrarName,
} from '@/services/portfolioService';

export const OverviewPage: React.FC = () => {
  const { user } = useAuth();
  const [summary, setSummary] = useState<PortfolioSummary | null>(null);
  const [domains, setDomains] = useState<DomainItem[]>([]);
  const [servers, setServers] = useState<ServerItem[]>([]);
  const [apps, setApps] = useState<ApplicationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);

  const loadData = async (force = false) => {
    try {
      const [sum, domList, srvList, appList] = await Promise.all([
        fetchPortfolioSummary({ forceRefresh: force }),
        fetchDomainsList({ forceRefresh: force }),
        fetchServersList({ forceRefresh: force }),
        fetchApplicationsList({ forceRefresh: force }),
      ]);
      setSummary(sum);
      setDomains(domList);
      setServers(srvList);
      setApps(appList);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleSyncAll = async () => {
    setIsSyncing(true);
    try {
      const res = await syncAllProviders();
      await loadData(true);
      setSyncFeedback(res.message);
    } catch {
      setSyncFeedback('Failed to sync provider resources.');
    } finally {
      setIsSyncing(false);
    }
  };

  const greeting = user?.displayName?.trim() || user?.email?.split('@')[0] || 'DomainExpert Admin';

  const criticalDomains = domains.filter((d) => (d.daysRemaining || 999) <= 14);

  return (
    <div className="flex w-full flex-col gap-unit-lg pb-unit-2xl">
      {/* Sync Success Modal */}
      {syncFeedback && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
                <span className="material-symbols-outlined text-[24px]">verified</span>
              </div>
              <div>
                <h3 className="text-title-md font-bold text-on-surface">Portfolio Synced</h3>
                <p className="text-caption-xs text-secondary">All connected providers updated</p>
              </div>
            </div>
            <p className="mt-4 text-body-sm text-secondary leading-relaxed">{syncFeedback}</p>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setSyncFeedback(null)}
                className="rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary transition hover:bg-primary/90 shadow-sm"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Stylish Website-Style Hero Banner (#321E48 -> #43637E with #65DCD5 & #D9FFF4 accents) */}
      <section className="relative overflow-hidden rounded-3xl border border-[#65DCD5]/30 bg-gradient-to-br from-[#321E48] via-[#3a2a5c] to-[#43637E] p-6 sm:p-8 text-[#D9FFF4] shadow-xl">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[#65DCD5]/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 left-1/3 h-56 w-56 rounded-full bg-[#D9FFF4]/15 blur-3xl"
        />

        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#65DCD5]/40 bg-[#65DCD5]/15 px-3.5 py-1 text-xs font-bold tracking-wide text-[#D9FFF4]">
              <span className="h-2 w-2 rounded-full bg-[#65DCD5] animate-pulse" />
              Live Workspace
            </div>
            <h1 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight text-[#D9FFF4]">
              Welcome back, {greeting}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#D9FFF4]/80">
              Your domains, cloud servers, websites, and connected providers — curated in one modern command view.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleSyncAll}
              disabled={isSyncing}
              className="inline-flex items-center gap-2 rounded-full border border-[#65DCD5]/45 bg-[#321E48]/50 px-5 py-2.5 text-sm font-semibold text-[#D9FFF4] backdrop-blur-sm transition hover:bg-[#43637E]/70 disabled:opacity-50 cursor-pointer"
            >
              <span className={`material-symbols-outlined text-[18px] text-[#65DCD5] ${isSyncing ? 'animate-spin' : ''}`}>
                sync
              </span>
              <span>{isSyncing ? 'Syncing Portfolio…' : 'Sync All Providers'}</span>
            </button>

            <Link
              to="/domains"
              className="inline-flex items-center gap-2 rounded-full bg-[#65DCD5] px-5 py-2.5 text-sm font-bold text-[#321E48] shadow-md transition hover:bg-[#D9FFF4]"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Add Domain</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Critical Expiration Banner if any domain is critical */}
      {criticalDomains.length > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-[#65DCD5]/40 bg-[#321E48] p-5 text-[#D9FFF4] shadow-md md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#65DCD5] text-[#321E48] shadow-sm">
              <span className="material-symbols-outlined text-[22px]">warning</span>
            </div>
            <div>
              <p className="text-body-md font-bold text-[#D9FFF4]">
                {criticalDomains.length} domain{criticalDomains.length > 1 ? 's require' : ' requires'} immediate renewal action
              </p>
              <p className="text-caption-xs text-[#D9FFF4]/80">
                {criticalDomains.map((d) => `${d.name} (${d.daysRemaining}d left)`).join(', ')}
              </p>
            </div>
          </div>
          <Link
            to="/domains"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#65DCD5] px-4 py-2 text-xs font-bold text-[#321E48] shadow-sm transition hover:bg-[#D9FFF4] shrink-0"
          >
            <span>Review &amp; Renew</span>
            <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
          </Link>
        </div>
      )}

      {/* Editorial Metric Tiles */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6" aria-label="Portfolio Metric Counters">
        {/* Total Domains */}
        <Link
          to="/domains"
          className="group relative overflow-hidden rounded-3xl border border-[#43637E]/25 bg-white p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#65DCD5] hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#43637E]">My Domains</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#D9FFF4] text-[#321E48] border border-[#65DCD5]/40 group-hover:scale-105 transition-transform">
              <span className="material-symbols-outlined text-[19px]">language</span>
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold tracking-tight text-[#321E48]">
            {loading ? '—' : summary?.totalDomains ?? domains.length}
          </p>
          <div className="mt-2 flex items-center gap-2 text-caption-xs text-[#43637E]">
            <span className="inline-flex items-center gap-1 font-semibold text-[#321E48]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#65DCD5]" />
              {summary?.safeDomains ?? 0} Safe
            </span>
            <span>·</span>
            <span className="font-semibold text-[#43637E]">
              {summary?.criticalDomains ?? 0} Critical
            </span>
          </div>
        </Link>

        {/* VPS & Servers */}
        <Link
          to="/servers"
          className="group relative overflow-hidden rounded-3xl border border-[#43637E]/25 bg-white p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#65DCD5] hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#43637E]">VPS &amp; Servers</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#D9FFF4] text-[#321E48] border border-[#65DCD5]/40 group-hover:scale-105 transition-transform">
              <span className="material-symbols-outlined text-[19px]">dns</span>
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold tracking-tight text-[#321E48]">
            {loading ? '—' : summary?.totalServers ?? servers.length}
          </p>
          <p className="mt-2 text-caption-xs font-medium text-[#43637E]">
            100% Operational · 99.9% Uptime
          </p>
        </Link>

        {/* Mobile Apps */}
        <Link
          to="/websites"
          className="group relative overflow-hidden rounded-3xl border border-[#43637E]/25 bg-white p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#65DCD5] hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#43637E]">Mobile Apps</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#D9FFF4] text-[#321E48] border border-[#65DCD5]/40 group-hover:scale-105 transition-transform">
              <span className="material-symbols-outlined text-[19px]">smartphone</span>
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold tracking-tight text-[#321E48]">
            {loading ? '—' : summary?.totalApps ?? apps.length}
          </p>
          <p className="mt-2 text-caption-xs text-[#43637E]">
            Tracked Applications
          </p>
        </Link>

        {/* Websites */}
        <Link
          to="/websites"
          className="group relative overflow-hidden rounded-3xl border border-[#43637E]/25 bg-white p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#65DCD5] hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#43637E]">Websites</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#D9FFF4] text-[#321E48] border border-[#65DCD5]/40 group-hover:scale-105 transition-transform">
              <span className="material-symbols-outlined text-[19px]">web</span>
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold tracking-tight text-[#321E48]">
            {loading ? '—' : summary?.totalWebsites ?? 6}
          </p>
          <p className="mt-2 text-caption-xs font-medium text-[#43637E]">
            SSL Active · 24/7 Probed
          </p>
        </Link>

        {/* Connected Providers */}
        <Link
          to="/accounts"
          className="group relative overflow-hidden rounded-3xl border border-[#43637E]/25 bg-white p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#65DCD5] hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#43637E]">Connected Providers</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#D9FFF4] text-[#321E48] border border-[#65DCD5]/40 group-hover:scale-105 transition-transform">
              <span className="material-symbols-outlined text-[19px]">hub</span>
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold tracking-tight text-[#321E48]">
            {loading ? '—' : summary?.totalProviders ?? 6}
          </p>
          <p className="mt-2 text-caption-xs text-[#43637E]">
            Hostinger, AWS, Hetzner, DO…
          </p>
        </Link>

        {/* Annual Renewals */}
        <div className="relative overflow-hidden rounded-3xl border border-[#65DCD5]/40 bg-gradient-to-br from-[#321E48] to-[#43637E] p-5 shadow-md text-[#D9FFF4]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#65DCD5]">Annual Renewals</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#65DCD5] text-[#321E48]">
              <span className="material-symbols-outlined text-[19px]">payments</span>
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold tracking-tight text-[#D9FFF4]">
            ₹{loading ? '—' : (summary?.estimatedRenewalCost ?? 8990).toLocaleString()}
          </p>
          <p className="mt-2 text-caption-xs font-medium text-[#D9FFF4]/80">
            Estimated portfolio cost
          </p>
        </div>
      </section>

      {/* Main Content Two-Column Showcase */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Domain Portfolio Showcase Cards (2 Columns) */}
        <div className="flex flex-col gap-4 lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#321E48]">Domain Portfolio</h2>
              <p className="text-caption-xs text-[#43637E]">Active registrations and upcoming renewal deadlines</p>
            </div>
            <Link
              to="/domains"
              className="inline-flex items-center gap-1 rounded-full border border-[#43637E]/30 bg-[#D9FFF4]/70 px-3.5 py-1.5 text-xs font-semibold text-[#321E48] transition hover:bg-[#65DCD5]/40"
            >
              <span>View all {domains.length} domains</span>
              <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {domains.slice(0, 6).map((d) => {
              const isCrit = (d.daysRemaining || 999) <= 14;
              const isWarn = (d.daysRemaining || 999) > 14 && (d.daysRemaining || 999) <= 30;

              return (
                <div
                  key={d.id}
                  className="group flex flex-col justify-between rounded-3xl border border-[#43637E]/25 bg-white p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#65DCD5] hover:shadow-md"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={d.logoUrl || `https://www.google.com/s2/favicons?domain=${d.name}&sz=64`}
                        alt={d.name}
                        className="h-10 w-10 shrink-0 rounded-2xl object-contain bg-[#D9FFF4]/60 border border-[#65DCD5]/35 p-1"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = '/logo.png';
                        }}
                      />
                      <div className="min-w-0">
                        <Link
                          to={`/domains/${d.id}`}
                          className="block truncate text-base font-bold text-[#321E48] hover:text-[#43637E] hover:underline"
                        >
                          {d.name}
                        </Link>
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#43637E]">
                          <span className="rounded-md bg-[#D9FFF4] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#321E48]">
                            {d.tld}
                          </span>
                          <span>·</span>
                          <span className="font-medium text-[#43637E]">SSL Active</span>
                        </div>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold border ${
                        isCrit
                          ? 'bg-[#321E48] text-[#D9FFF4] border-[#321E48]'
                          : isWarn
                            ? 'bg-[#43637E] text-[#D9FFF4] border-[#43637E]'
                            : 'bg-[#D9FFF4] text-[#321E48] border-[#65DCD5]/50'
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${isCrit || isWarn ? 'bg-[#65DCD5]' : 'bg-[#321E48]'}`} />
                      {d.daysRemaining}d left
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#43637E]/15 pt-3.5 text-xs">
                    <div className="flex items-center gap-2 text-[#43637E]">
                      <span className="rounded-full bg-[#D9FFF4]/70 px-2.5 py-0.5 font-semibold text-[#321E48] border border-[#65DCD5]/35">
                        {formatRegistrarName(d.registrar)}
                      </span>
                      <span className="font-bold text-[#321E48]">₹{d.renewalPrice || 899}</span>
                      <span className="text-[#43637E]/60">·</span>
                      <span className="font-medium text-[#43637E]">
                        {d.autoRenew ? 'Auto-Renew' : 'Manual'}
                      </span>
                    </div>

                    <Link
                      to={`/domains/${d.id}`}
                      className="inline-flex items-center gap-1 rounded-full bg-[#321E48] px-3 py-1 text-[11px] font-semibold text-[#D9FFF4] transition hover:bg-[#65DCD5] hover:text-[#321E48]"
                    >
                      <span>Explore</span>
                      <span className="material-symbols-outlined text-[13px]">arrow_forward</span>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* VPS Servers & Infrastructure Status (1 Column) */}
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#321E48]">VPS Servers</h2>
              <p className="text-caption-xs text-[#43637E]">Live host telemetry &amp; node health</p>
            </div>
            <Link
              to="/servers"
              className="inline-flex items-center gap-1 rounded-full border border-[#43637E]/30 bg-[#D9FFF4]/70 px-3 py-1.5 text-xs font-semibold text-[#321E48] transition hover:bg-[#65DCD5]/40"
            >
              <span>View all ({servers.length})</span>
              <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            </Link>
          </div>

          <div className="flex flex-col gap-3.5">
            {servers.slice(0, 4).map((s) => {
              const provKey = (s.providerKey || s.provider || 'hostinger').toLowerCase();
              const logo = PROVIDER_LOGOS[provKey] || '/images/providers/hostinger.png';

              return (
                <div
                  key={s.id}
                  className="rounded-3xl border border-[#43637E]/25 bg-white p-4 shadow-sm transition hover:border-[#65DCD5] hover:shadow-md"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={logo}
                        alt={s.provider}
                        className="h-9 w-9 shrink-0 rounded-2xl object-contain bg-[#D9FFF4]/60 border border-[#65DCD5]/35 p-1.5"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = '/logo.png';
                        }}
                      />
                      <div className="min-w-0">
                        <Link to={`/servers/${s.id}`} className="block truncate font-bold text-[#321E48] hover:text-[#43637E] hover:underline text-sm">
                          {s.name}
                        </Link>
                        <p className="text-caption-xs font-mono text-[#43637E]">{s.ipAddress}</p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                        s.status === 'warning'
                          ? 'bg-[#321E48] text-[#D9FFF4] border-[#321E48]'
                          : 'bg-[#D9FFF4] text-[#321E48] border-[#65DCD5]/50'
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${s.status === 'warning' ? 'bg-[#65DCD5]' : 'bg-[#321E48]'}`} />
                      {s.status === 'warning' ? 'Suspended' : s.uptime || '99.9%'}
                    </span>
                  </div>

                  {(() => {
                    const cpuVal = s.cpuUsagePercent ?? 0;
                    const ramVal = s.memoryUsagePercent ?? 0;
                    const diskVal = s.diskUsagePercent ?? 0;
                    const isSuspended = s.status === 'warning' || s.status === 'offline' || (cpuVal === 0 && ramVal === 0);

                    const getBarColor = (defaultColor: string) => {
                      if (isSuspended) return 'bg-[#43637E]/30';
                      return defaultColor;
                    };

                    return (
                      <>
                        <div className="mt-3 grid grid-cols-3 gap-2.5 border-t border-[#43637E]/15 pt-3 text-caption-xs text-[#43637E]">
                          <div>
                            <p className="font-semibold text-[#321E48] text-[11px]">CPU {cpuVal}%</p>
                            <div className="mt-1 h-1.5 w-full rounded-full bg-[#D9FFF4] overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${getBarColor('bg-[#65DCD5]')}`}
                                style={{ width: `${Math.min(100, Math.max(0, cpuVal))}%` }}
                              />
                            </div>
                          </div>
                          <div>
                            <p className="font-semibold text-[#321E48] text-[11px]">RAM {ramVal}%</p>
                            <div className="mt-1 h-1.5 w-full rounded-full bg-[#D9FFF4] overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${getBarColor('bg-[#43637E]')}`}
                                style={{ width: `${Math.min(100, Math.max(0, ramVal))}%` }}
                              />
                            </div>
                          </div>
                          <div>
                            <p className="font-semibold text-[#321E48] text-[11px]">Disk {diskVal}%</p>
                            <div className="mt-1 h-1.5 w-full rounded-full bg-[#D9FFF4] overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${getBarColor('bg-[#321E48]')}`}
                                style={{ width: `${Math.min(100, Math.max(0, diskVal))}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        {s.connectedDomains && s.connectedDomains.length > 0 && (
                          <div className="mt-2.5 flex items-center gap-1.5 overflow-hidden text-caption-xs text-[#43637E] border-t border-[#43637E]/15 pt-2">
                            <span className="material-symbols-outlined text-[13px] text-[#321E48]">dns</span>
                            <span className="font-mono text-[11px] truncate text-[#43637E]">
                              {s.connectedDomains.slice(0, 2).join(', ')}
                              {s.connectedDomains.length > 2 ? ` +${s.connectedDomains.length - 2} more` : ''}
                            </span>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
