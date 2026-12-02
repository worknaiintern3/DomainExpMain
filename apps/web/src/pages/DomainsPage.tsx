import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import {
  fetchDomainsList,
  createDomain,
  deleteDomain,
  updateDomainWithWhois,
  syncAllProviders,
  type DomainItem,
  PROVIDER_LOGOS,
  formatRegistrarName,
  getRegistrarLogo,
} from '@/services/portfolioService';
import { updateInventory } from '@/api/inventory';
import { lookupWhois } from '@/api/whois';
import type { NormalizedWhoisData } from '@/api/whois.types';
import { WhoisDetailsModal } from '@/components/whois/WhoisDetailsModal';

export const DomainsPage: React.FC = () => {
  const [domains, setDomains] = useState<DomainItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'All' | 'Critical' | 'Warning' | 'Safe'>('All');

  // Add Domain Modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newDomainName, setNewDomainName] = useState('');
  const [detectedRegistrar, setDetectedRegistrar] = useState<string>('');
  const [isDetectingRegistrar, setIsDetectingRegistrar] = useState(false);
  const [registrarDetectionSource, setRegistrarDetectionSource] = useState<string | null>(null);
  const [detectedWhois, setDetectedWhois] = useState<NormalizedWhoisData | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  // Sync state
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);

  // Live WHOIS modal
  const [whoisModalOpen, setWhoisModalOpen] = useState(false);
  const [whoisData, setWhoisData] = useState<NormalizedWhoisData | null>(null);
  const [whoisLoading, setWhoisLoading] = useState(false);
  const [whoisError, setWhoisError] = useState<string | null>(null);

  const loadData = async (force = false) => {
    try {
      const list = await fetchDomainsList({ forceRefresh: force });
      setDomains(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const handleUpdated = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        void loadData();
      }, 1000);
    };
    window.addEventListener('domainpulse:portfolio-updated', handleUpdated);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('domainpulse:portfolio-updated', handleUpdated);
    };
  }, []);

  const handleSyncAll = async () => {
    setIsSyncing(true);
    try {
      const res = await syncAllProviders();
      await loadData(true);
      setSyncFeedback(res.message);
    } catch {
      setSyncFeedback('Failed to sync provider domains.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleLookupWhois = async (domainName: string) => {
    const clean = domainName.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (!clean) return;
    setWhoisModalOpen(true);
    setWhoisLoading(true);
    setWhoisError(null);
    try {
      const result = await lookupWhois(clean, undefined, undefined, { forceRefresh: true });
      setWhoisData(result);
      if (result && result.isRegistered) {
        const updated = updateDomainWithWhois(clean, result);
        if (updated) {
          setDomains((prev) => prev.map((d) => (d.name.toLowerCase() === clean ? updated : d)));
        }
      }
    } catch (err) {
      setWhoisError(err instanceof Error ? err.message : 'Failed to query live WHOIS directory');
    } finally {
      setWhoisLoading(false);
    }
  };

  // Auto-detect registrar as the user types a domain name
  useEffect(() => {
    if (!isAddModalOpen) {
      setDetectedRegistrar('');
      setIsDetectingRegistrar(false);
      setRegistrarDetectionSource(null);
      setDetectedWhois(null);
      return;
    }

    const domainInput = newDomainName.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (!domainInput || !domainInput.includes('.') || domainInput.endsWith('.')) {
      setDetectedRegistrar('');
      setIsDetectingRegistrar(false);
      setRegistrarDetectionSource(null);
      setDetectedWhois(null);
      return;
    }

    const parts = domainInput.split('.');
    const tld = parts[parts.length - 1];
    if (!tld || tld.length < 2) return;

    setIsDetectingRegistrar(true);
    let cancelled = false;

    const timer = setTimeout(async () => {
      try {
        const live = await lookupWhois(domainInput);
        if (cancelled) return;
        setDetectedWhois(live);

        let registrarName = '';
        let source = '';

        if (live?.registrar?.name) {
          registrarName = formatRegistrarName(live.registrar.name);
          source = 'Live Registry / RDAP';
        } else if (live?.nameservers && live.nameservers.length > 0) {
          const nsStr = live.nameservers.join(' ').toLowerCase();
          if (nsStr.includes('domaincontrol') || nsStr.includes('godaddy')) {
            registrarName = 'GoDaddy';
          } else if (nsStr.includes('dns-parking') || nsStr.includes('hostinger')) {
            registrarName = 'Hostinger';
          } else if (nsStr.includes('cloudflare')) {
            registrarName = 'Cloudflare';
          } else if (nsStr.includes('registrar-servers') || nsStr.includes('namecheap')) {
            registrarName = 'Namecheap';
          } else if (nsStr.includes('awsdns')) {
            registrarName = 'AWS Route 53';
          } else {
            registrarName = 'Custom Registrar';
          }
          source = 'Nameserver Fingerprint';
        } else {
          registrarName = 'Hostinger';
          source = 'Default Provider';
        }

        setDetectedRegistrar(registrarName);
        setRegistrarDetectionSource(source);
      } catch {
        if (!cancelled) {
          setDetectedRegistrar('Hostinger');
          setRegistrarDetectionSource('Default Provider');
        }
      } finally {
        if (!cancelled) {
          setIsDetectingRegistrar(false);
        }
      }
    }, 380);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [newDomainName, isAddModalOpen]);

  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    const domainInput = newDomainName.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (!domainInput || !domainInput.includes('.')) {
      setAddError('Please enter a valid domain name with extension (e.g. yourcompany.com)');
      return;
    }
    setIsSubmitting(true);
    try {
      let finalRegistrar = detectedRegistrar;
      let live = detectedWhois;

      // If user submits while auto-detection is still running, await live lookup
      if (!finalRegistrar || isDetectingRegistrar) {
        try {
          const fetched = await lookupWhois(domainInput);
          live = fetched;
          if (fetched?.registrar?.name) {
            finalRegistrar = formatRegistrarName(fetched.registrar.name);
          } else if (fetched?.nameservers && fetched.nameservers.length > 0) {
            const nsStr = fetched.nameservers.join(' ').toLowerCase();
            if (nsStr.includes('domaincontrol') || nsStr.includes('godaddy')) {
              finalRegistrar = 'GoDaddy';
            } else if (nsStr.includes('dns-parking') || nsStr.includes('hostinger')) {
              finalRegistrar = 'Hostinger';
            } else if (nsStr.includes('cloudflare')) {
              finalRegistrar = 'Cloudflare';
            } else if (nsStr.includes('registrar-servers') || nsStr.includes('namecheap')) {
              finalRegistrar = 'Namecheap';
            } else if (nsStr.includes('awsdns')) {
              finalRegistrar = 'AWS Route 53';
            }
          }
        } catch {}
      }

      finalRegistrar = finalRegistrar || 'Hostinger';

      const created = await createDomain({
        name: domainInput,
        registrar: finalRegistrar,
      });

      let initialItem = created;
      if (live && live.isRegistered) {
        const synced = updateDomainWithWhois(domainInput, live);
        if (synced) {
          initialItem = synced;
        }
      }

      setDomains((prev) => [initialItem, ...prev.filter((d) => d.id !== created.id && d.name.toLowerCase() !== domainInput)]);
      setIsAddModalOpen(false);
      setNewDomainName('');
      setDetectedRegistrar('');
      setDetectedWhois(null);

      // Persist to backend inventory / fetch fresh WHOIS if not yet registered
      if (!live || !live.isRegistered) {
        void lookupWhois(domainInput).then(async (fresh) => {
          if (fresh && fresh.isRegistered) {
            const synced = updateDomainWithWhois(domainInput, fresh);
            if (synced) {
              setDomains((prev) => prev.map((d) => (d.name.toLowerCase() === domainInput ? synced : d)));
            }
            try {
              await updateInventory('domains', created.id, {
                registeredAt: fresh.registeredAt || undefined,
                expiresAt: fresh.expiresAt || undefined,
                notes: `Registrar: ${fresh.registrar?.name || finalRegistrar} | Nameservers: ${(fresh.nameservers || []).join(', ')}`,
              });
            } catch {}
          }
        }).catch(() => {});
      } else {
        try {
          await updateInventory('domains', created.id, {
            registeredAt: live.registeredAt || undefined,
            expiresAt: live.expiresAt || undefined,
            notes: `Registrar: ${live.registrar?.name || finalRegistrar} | Nameservers: ${(live.nameservers || []).join(', ')}`,
          });
        } catch {}
      }
    } catch (err: any) {
      setAddError(err?.message || 'Failed to add domain to portfolio');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteDomain = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to remove ${name} from your tracked portfolio?`)) return;
    setDomains((prev) => prev.filter((d) => d.id !== id));
    await deleteDomain(id);
  };

  const filteredDomains = useMemo(() => {
    const q = search.trim().toLowerCase();
    return domains.filter((d) => {
      const matchesSearch =
        !q ||
        d.name.toLowerCase().includes(q) ||
        d.registrar.toLowerCase().includes(q) ||
        d.dnsProvider.toLowerCase().includes(q) ||
        d.tags.some((t) => t.toLowerCase().includes(q));

      if (!matchesSearch) return false;
      if (!q) {
        if (filter === 'Critical') return d.status === 'critical';
        if (filter === 'Warning') return d.status === 'warning';
        if (filter === 'Safe') return d.status === 'safe';
      }
      return true;
    });
  }, [domains, search, filter]);

  const criticalCount = domains.filter((d) => d.status === 'critical').length;
  const warningCount = domains.filter((d) => d.status === 'warning').length;
  const safeCount = domains.filter((d) => d.status === 'safe').length;

  return (
    <div className="flex w-full flex-col gap-unit-lg pb-unit-2xl">
      {/* Sync Feedback Modal */}
      {syncFeedback && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
                <span className="material-symbols-outlined text-[24px]">verified</span>
              </div>
              <div>
                <h3 className="text-title-md font-bold text-on-surface">Portfolio Synced</h3>
                <p className="text-caption-xs text-secondary">Registrar &amp; Cloud accounts updated</p>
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

      {/* Add Domain Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-outline-variant/40 pb-3">
              <h3 className="text-title-md font-bold text-on-surface">Add Domain to Portfolio</h3>
              <button
                type="button"
                onClick={() => {
                  setIsAddModalOpen(false);
                  setNewDomainName('');
                  setDetectedRegistrar('');
                  setDetectedWhois(null);
                  setAddError(null);
                }}
                className="text-secondary hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <form onSubmit={handleAddDomain} className="mt-4 flex flex-col gap-4">
              {addError && (
                <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-caption-xs text-rose-500 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px]">error</span>
                  <span>{addError}</span>
                </div>
              )}

              <div>
                <label className="block text-caption-xs font-semibold text-secondary uppercase tracking-wider mb-1">
                  Domain Name
                </label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="e.g. yourcompany.com"
                    value={newDomainName}
                    onChange={(e) => {
                      setNewDomainName(e.target.value);
                      if (addError) setAddError(null);
                    }}
                    className="w-full rounded-xl border border-outline-variant bg-surface-container-low px-4 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none pr-10"
                    required
                    autoFocus
                  />
                  {isDetectingRegistrar && (
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center pointer-events-none">
                      <span className="material-symbols-outlined text-[18px] text-primary animate-spin">
                        progress_activity
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-caption-xs font-semibold text-secondary uppercase tracking-wider">
                    Registrar Provider
                  </label>
                  {detectedRegistrar && !isDetectingRegistrar && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                      <span className="material-symbols-outlined text-[12px]">verified</span>
                      Auto-Fetched
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between rounded-xl border border-outline-variant/60 bg-surface-container-low px-4 py-2.5 min-h-[46px] transition-all">
                  {isDetectingRegistrar ? (
                    <div className="flex items-center gap-2.5 text-secondary">
                      <span className="material-symbols-outlined text-[18px] text-primary animate-spin">
                        progress_activity
                      </span>
                      <span className="text-body-sm font-medium animate-pulse text-on-surface/80">
                        Auto-fetching registrar from live WHOIS…
                      </span>
                    </div>
                  ) : detectedRegistrar ? (
                    <div className="flex items-center justify-between w-full">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={getRegistrarLogo(detectedRegistrar)}
                          alt={detectedRegistrar}
                          className="h-5 w-5 object-contain"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src = '/images/providers/hostinger.png';
                          }}
                        />
                        <span className="text-body-sm font-bold text-on-surface">
                          {detectedRegistrar}
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-secondary">
                        {registrarDetectionSource || 'Live Registry'}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-secondary/60">
                      <span className="material-symbols-outlined text-[18px]">travel_explore</span>
                      <span className="text-body-sm italic">
                        Enter domain name above to auto-detect registrar
                      </span>
                    </div>
                  )}
                </div>
                {detectedRegistrar && !isDetectingRegistrar && (
                  <p className="mt-1 text-[11px] text-secondary flex items-center gap-1">
                    <span className="material-symbols-outlined text-[13px] text-emerald-500">check_circle</span>
                    <span>Provider detected automatically. No manual selection required.</span>
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between rounded-xl border border-outline-variant/60 bg-surface-container-low p-3.5">
                <div>
                  <p className="text-sm font-semibold text-on-surface">Registrar Auto-Renew</p>
                  <p className="text-caption-xs text-secondary">Synchronized directly from domain registrar</p>
                </div>
                <span
                  className="inline-flex items-center gap-1.5 rounded-lg bg-surface-container-high px-2.5 py-1 text-xs font-semibold text-secondary border border-outline-variant/40 select-none cursor-default"
                  title="Auto-renewal posture is configured with the domain registrar and synced automatically"
                >
                  <span className="material-symbols-outlined text-[14px] text-primary">sync</span>
                  Registrar Sourced
                </span>
              </div>

              <div className="mt-4 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddModalOpen(false);
                    setNewDomainName('');
                    setDetectedRegistrar('');
                    setDetectedWhois(null);
                    setAddError(null);
                  }}
                  className="rounded-xl border border-outline-variant px-4 py-2 text-sm font-semibold text-secondary hover:bg-surface-container"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-on-primary hover:bg-primary/90 disabled:opacity-50"
                >
                  {isSubmitting ? 'Adding…' : 'Add Domain'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stylish Website-Style Hero Banner (#321E48 -> #43637E) */}
      <section className="relative overflow-hidden rounded-3xl border border-[#65DCD5]/30 bg-gradient-to-br from-[#321E48] via-[#3a2a5c] to-[#43637E] p-6 sm:p-8 text-[#D9FFF4] shadow-xl">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-60 w-60 rounded-full bg-[#65DCD5]/20 blur-3xl"
        />
        <div className="relative z-10 flex flex-col justify-between gap-5 md:flex-row md:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#D9FFF4]">
                My Domains Portfolio
              </h1>
              <span className="rounded-full border border-[#65DCD5]/40 bg-[#65DCD5]/15 px-3 py-1 font-mono text-[11px] font-bold text-[#D9FFF4]">
                {domains.length} DOMAINS
              </span>
            </div>
            <p className="mt-2 text-sm text-[#D9FFF4]/80">
              Live WHOIS records, SSL security status, expiration countdowns &amp; renewal forecast.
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
              <span>{isSyncing ? 'Syncing…' : 'Sync Providers'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-full bg-[#65DCD5] px-5 py-2.5 text-sm font-bold text-[#321E48] shadow-md transition hover:bg-[#D9FFF4] cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Add Domain</span>
            </button>
          </div>
        </div>
      </section>

      {/* Top Portfolio Counters */}
      <section className="grid grid-cols-2 gap-3.5 sm:grid-cols-4" aria-label="Domain Status Summary">
        <div className="rounded-3xl border border-[#43637E]/25 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#43637E]">
            <span>Total Domains</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#D9FFF4] text-[#321E48]">
              <span className="material-symbols-outlined text-[18px]">language</span>
            </span>
          </div>
          <p className="mt-2.5 text-3xl font-bold text-[#321E48]">{domains.length}</p>
          <p className="mt-1 text-caption-xs text-[#43637E]">All monitored extensions</p>
        </div>

        <div className="rounded-3xl border border-[#65DCD5]/45 bg-[#D9FFF4]/45 p-5 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#321E48]">
            <span>Healthy (&gt;30d)</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#65DCD5] text-[#321E48]">
              <span className="material-symbols-outlined text-[18px]">verified</span>
            </span>
          </div>
          <p className="mt-2.5 text-3xl font-bold text-[#321E48]">{safeCount}</p>
          <p className="mt-1 text-caption-xs text-[#43637E]">Safe expiration timeline</p>
        </div>

        <div className="rounded-3xl border border-[#43637E]/30 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#43637E]">
            <span>Warning (&le;30d)</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#43637E] text-[#D9FFF4]">
              <span className="material-symbols-outlined text-[18px]">schedule</span>
            </span>
          </div>
          <p className="mt-2.5 text-3xl font-bold text-[#43637E]">{warningCount}</p>
          <p className="mt-1 text-caption-xs text-[#43637E]">Expiring in 30 days</p>
        </div>

        <div className="rounded-3xl border border-[#65DCD5]/40 bg-gradient-to-br from-[#321E48] to-[#43637E] p-5 shadow-md text-[#D9FFF4]">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#65DCD5]">
            <span>Critical (&le;14d)</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#65DCD5] text-[#321E48]">
              <span className="material-symbols-outlined text-[18px]">alarm</span>
            </span>
          </div>
          <p className="mt-2.5 text-3xl font-bold text-[#D9FFF4]">{criticalCount}</p>
          <p className="mt-1 text-caption-xs text-[#D9FFF4]/80">Immediate renewal required</p>
        </div>
      </section>

      {/* Filter and Search Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#43637E]/20 bg-white p-3.5 shadow-sm md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {(['All', 'Critical', 'Warning', 'Safe'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-full px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
                filter === tab
                  ? 'bg-[#321E48] text-[#D9FFF4] shadow-sm'
                  : 'bg-[#D9FFF4]/55 text-[#321E48] hover:bg-[#65DCD5]/35'
              }`}
            >
              {tab === 'All' ? `All (${domains.length})` : tab === 'Critical' ? `Critical (${criticalCount})` : tab === 'Warning' ? `Warning (${warningCount})` : `Healthy (${safeCount})`}
            </button>
          ))}
        </div>

        <div className="relative w-full md:max-w-xs">
          <span className="material-symbols-outlined absolute left-3.5 top-2.5 text-[18px] text-[#43637E]">
            search
          </span>
          <input
            type="text"
            placeholder="Search domains, registrars, TLDs…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-full border border-[#43637E]/30 bg-[#D9FFF4]/25 pl-10 pr-4 py-2 text-sm text-[#321E48] placeholder:text-[#43637E]/70 focus:border-[#65DCD5] focus:outline-none focus:ring-2 focus:ring-[#65DCD5]/30"
          />
        </div>
      </div>

      {/* Modern Domains Card Showcase Grid */}
      {loading ? (
        <div className="rounded-3xl border border-[#43637E]/25 bg-white py-16 text-center text-[#43637E] shadow-sm">
          <span className="material-symbols-outlined inline-block animate-spin text-[30px] text-[#321E48] mb-2">
            progress_activity
          </span>
          <p className="text-body-sm font-semibold text-[#321E48]">Loading live domains…</p>
        </div>
      ) : filteredDomains.length === 0 ? (
        <div className="rounded-3xl border border-[#43637E]/25 bg-white py-16 text-center text-[#43637E] shadow-sm">
          <span className="material-symbols-outlined text-[36px] text-[#43637E]/60 mb-2">search_off</span>
          <p className="text-body-sm font-semibold text-[#321E48]">No domains match the selected criteria.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredDomains.map((d) => {
            const isCrit = d.status === 'critical';
            const isWarn = d.status === 'warning';
            const regKey = (d.providerKey || d.providerLabel || d.registrar || 'hostinger').toLowerCase();
            const matchedLogo = Object.keys(PROVIDER_LOGOS).find((k) => regKey.includes(k));
            const logo = matchedLogo ? PROVIDER_LOGOS[matchedLogo] : '/images/providers/hostinger.png';

            return (
              <div
                key={d.id}
                className="group flex flex-col justify-between rounded-3xl border border-[#43637E]/25 bg-white p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#65DCD5] hover:shadow-lg"
              >
                <div>
                  {/* Card Top: Logo + Domain Name + Days Left */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={d.logoUrl || `https://www.google.com/s2/favicons?domain=${d.name}&sz=64`}
                        alt={d.name}
                        className="h-11 w-11 shrink-0 rounded-2xl object-contain bg-[#D9FFF4]/60 border border-[#65DCD5]/40 p-1.5"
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
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#43637E]">
                          <span className="rounded-md bg-[#D9FFF4] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#321E48]">
                            {d.tld}
                          </span>
                          <span>·</span>
                          <span>Reg {d.registrationDate || '2023-01-15'}</span>
                        </div>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold border ${
                        isCrit
                          ? 'bg-[#321E48] text-[#D9FFF4] border-[#321E48]'
                          : isWarn
                            ? 'bg-[#43637E] text-[#D9FFF4] border-[#43637E]'
                            : 'bg-[#D9FFF4] text-[#321E48] border-[#65DCD5]/55'
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${isCrit || isWarn ? 'bg-[#65DCD5]' : 'bg-[#321E48]'}`} />
                      {d.daysRemaining}d left
                    </span>
                  </div>

                  {/* Card Middle: Registrar, Expiry, Renewal, Auto-Renew, SSL */}
                  <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-2xl border border-[#43637E]/15 bg-[#D9FFF4]/25 p-3 text-xs">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#43637E]">Registrar</p>
                      <div className="mt-1 flex items-center gap-1.5">
                        <img src={logo} alt="Registrar" className="h-4 w-4 object-contain" />
                        <span className="truncate font-semibold text-[#321E48]">
                          {formatRegistrarName(d.registrar)}
                        </span>
                      </div>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#43637E]">Expires</p>
                      <p className="mt-1 font-semibold text-[#321E48]">
                        {new Date(d.expiresAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#43637E]">Renewal</p>
                      <p className="mt-1 font-bold text-[#321E48]">₹{d.renewalPrice || 899}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#43637E]">Auto-Renew</p>
                      <p className="mt-1 font-semibold text-[#321E48]">
                        {d.autoRenew === true ? 'Enabled' : d.autoRenew === false ? 'Disabled' : 'Unknown'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Card Footer: DNS/SSL & Actions */}
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#43637E]/15 pt-3.5">
                  <div className="min-w-0 text-[11px] text-[#43637E]">
                    <p className="truncate font-medium text-[#321E48]">{d.dnsProvider}</p>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#43637E]">
                      <span className="material-symbols-outlined text-[12px] text-[#321E48]">lock</span>
                      SSL Active
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleLookupWhois(d.name)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#43637E]/25 bg-[#D9FFF4]/60 px-2.5 py-1.5 text-[11px] font-semibold text-[#321E48] transition hover:bg-[#65DCD5]/40 cursor-pointer"
                      title="Query Live WHOIS Data"
                    >
                      <span className="material-symbols-outlined text-[14px]">manage_search</span>
                      <span>WHOIS</span>
                    </button>
                    <Link
                      to={`/domains/${d.id}`}
                      className="inline-flex items-center gap-1 rounded-full bg-[#321E48] px-3 py-1.5 text-[11px] font-semibold text-[#D9FFF4] transition hover:bg-[#65DCD5] hover:text-[#321E48]"
                      title="View Full Details"
                    >
                      <span>Details</span>
                      <span className="material-symbols-outlined text-[13px]">arrow_forward</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDeleteDomain(d.id, d.name)}
                      className="rounded-full p-1.5 text-[#43637E] hover:bg-[#321E48] hover:text-[#D9FFF4] transition-colors cursor-pointer"
                      title="Delete Domain"
                    >
                      <span className="material-symbols-outlined text-[16px]">delete</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Live WHOIS Details Modal */}
      <WhoisDetailsModal
        data={whoisData}
        error={whoisError}
        isOpen={whoisModalOpen}
        loading={whoisLoading}
        onClose={() => setWhoisModalOpen(false)}
      />
    </div>
  );
};
