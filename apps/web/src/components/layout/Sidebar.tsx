import React, { useEffect, useState, useMemo } from 'react';

import { getMobileAdminConfig } from '@/api/mobile-admin';
import { useAuth } from '@/auth/AuthContext';
import {
  loadAppearancePreferences,
  saveAppearancePreferences,
  setSidebarManuallyCollapsed,
  useSidebarCollapsed,
  useSidebarPreference,
} from '@/lib/appearance';
import { usePreferences } from '@/preferences/PreferencesContext';
import { NavItem } from '@/types';
import { SidebarItem } from './SidebarItem';
import { fetchPortfolioSummary } from '@/services/portfolioService';

const BASE_MAIN_NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', path: '/overview', icon: 'grid_view' },
  { id: 'domains', label: 'My Domains', path: '/domains', icon: 'language' },
  { id: 'servers', label: 'VPS & Servers', path: '/servers', icon: 'dns' },
  { id: 'websites', label: 'Websites & Apps', path: '/websites', icon: 'web' },
  { id: 'projects', label: 'Projects', path: '/projects', icon: 'workspaces' },
  { id: 'cloud-resources', label: 'Cloud Resources', path: '/cloud-resources', icon: 'cloud' },
  { id: 'accounts', label: 'Accounts & Emails', path: '/accounts', icon: 'alternate_email' },
  { id: 'find-domain', label: 'Find Domain', path: '/find-domain', icon: 'search' },
  { id: 'domain-intelligence', label: 'Domain Intelligence', path: '/domain-intelligence', icon: 'travel_explore' },
  { id: 'pricing', label: 'Price Comparison', path: '/pricing', icon: 'payments' },
  { id: 'play-store', label: 'Play Store Search', path: '/play-store', icon: { src: '/google-play.png', style: { filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.1))' } } },
  { id: 'alerts', label: 'Alerts & Monitoring', path: '/alerts', icon: 'notifications' },
  { id: 'activities', label: 'Recent Activity', path: '/activities', icon: 'history' },
  { id: 'notifications', label: 'Notifications', path: '/notifications', icon: 'notifications_active' },
  { id: 'infrastructure-map', label: 'Infrastructure Map', path: '/infrastructure-map', icon: 'hub' },
];

const BOTTOM_NAV_ITEMS: NavItem[] = [
  // Temporarily disabled payment / billing menu item
  // { id: 'billing', label: 'Subscription & Billing', path: '/billing', icon: 'credit_card' },
  { id: 'security', label: 'Security', path: '/security', icon: 'shield_person' },
  { id: 'settings', label: 'Settings', path: '/settings', icon: 'settings' },
  { id: 'support', label: 'Help & Support', path: '/help', icon: 'help' },
];

function initialsFor(label: string): string {
  return label
    .split(/\s+|@/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'DP';
}

export const Sidebar: React.FC<{ mobileOpen?: boolean; onClose?: () => void }> = ({ mobileOpen = false, onClose }) => {
  const { logout, user } = useAuth();
  const [mobileAdmin, setMobileAdmin] = useState(false);
  useEffect(() => {
    let active = true;
    setMobileAdmin(false);
    const role = user?.platformRole?.toUpperCase();
    if (role === 'ADMIN' || role === 'SUPER_ADMIN') {
      void getMobileAdminConfig().then(() => { if (active) setMobileAdmin(true); }).catch(() => undefined);
    }
    return () => { active = false; };
  }, [user?.id, user?.platformRole]);
  const { general, status: preferencesStatus } = usePreferences();
  const collapsed = useSidebarCollapsed();
  const compact = collapsed && !mobileOpen;
  const savedName = preferencesStatus === 'ready' ? general.displayName?.trim() : undefined;
  const userLabel = savedName || user?.displayName?.trim() || user?.email || 'Signed-in user';
  const workspaceLabel = preferencesStatus === 'ready' ? general.workspaceName : 'Personal workspace';
  const sidebarPref = useSidebarPreference();

  const toggleSidebar = () => {
    const nextCollapsed = !collapsed;
    if (sidebarPref !== 'remember') {
      saveAppearancePreferences({
        ...loadAppearancePreferences(),
        sidebar: 'remember',
      });
    }
    setSidebarManuallyCollapsed(nextCollapsed);
  };

  const [counts, setCounts] = useState<{
    domains: number;
    servers: number;
    appsAndWebsites: number;
    providers: number;
    alerts: number;
  }>({
    domains: 0,
    servers: 0,
    appsAndWebsites: 0,
    providers: 0,
    alerts: 0,
  });

  const loadCounts = async (force = false) => {
    try {
      const summary = await fetchPortfolioSummary({ forceRefresh: force });
      setCounts({
        domains: summary.totalDomains,
        servers: summary.totalServers,
        appsAndWebsites: summary.totalWebsites + summary.totalApps,
        providers: summary.totalProviders,
        alerts: summary.totalAlerts,
      });
    } catch {}
  };

  useEffect(() => {
    void loadCounts();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onPortfolioUpdated = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        void loadCounts(true);
      }, 50);
    };
    window.addEventListener('domainpulse:portfolio-updated', onPortfolioUpdated);
    window.addEventListener('domainpulse:provider-connections-changed', onPortfolioUpdated);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('domainpulse:portfolio-updated', onPortfolioUpdated);
      window.removeEventListener('domainpulse:provider-connections-changed', onPortfolioUpdated);
    };
  }, []);

  const navItems = useMemo(() => {
    return BASE_MAIN_NAV_ITEMS.map((item) => {
      if (item.id === 'domains' && counts.domains > 0) {
        return { ...item, badge: counts.domains };
      }
      if (item.id === 'servers' && counts.servers > 0) {
        return { ...item, badge: counts.servers };
      }
      if (item.id === 'websites' && counts.appsAndWebsites > 0) {
        return { ...item, badge: counts.appsAndWebsites };
      }
      if (item.id === 'accounts' && counts.providers > 0) {
        return { ...item, badge: counts.providers };
      }
      if (item.id === 'alerts' && counts.alerts > 0) {
        return { ...item, badge: counts.alerts };
      }
      return item;
    });
  }, [counts]);

  return (
    <aside
      className={`fixed left-0 top-0 h-full text-[#D9FFF4] z-50 flex flex-col justify-between select-none border-r border-[#65DCD5]/20 shadow-[8px_0_32px_rgba(20,12,32,0.22)] transition-all duration-200 ${mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'} ${
        compact ? 'w-[min(20rem,86vw)] md:w-[4.5rem]' : 'w-[min(20rem,86vw)] md:w-sidebar-width'
      }`}
      style={{
        background: 'linear-gradient(180deg, #321E48 0%, #2B244B 52%, #24364E 100%)',
      }}
      aria-label="Sidebar navigation"
    >
      <div className="flex flex-col min-h-0 flex-1">
        <div className={`h-header-height flex items-center gap-unit-sm border-b border-[#65DCD5]/15 shrink-0 ${compact ? 'justify-center px-2' : 'justify-between px-unit-lg'}`}>
          <div className="flex items-center gap-unit-md min-w-0">
            <img
              src="/logo.png"
              alt="DomainPulse"
              className="w-8 h-8 rounded-xl object-cover shadow-micro shrink-0 border border-[#65DCD5]/35"
            />
            {!compact && (
              <span className="font-headline-sm text-headline-sm text-white tracking-tight font-semibold truncate">
                DomainExpert
              </span>
            )}
          </div>
          {!compact && (
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Close sidebar"
              title="Collapse sidebar"
              className="hidden md:flex w-8 h-8 rounded-lg text-[#D9FFF4]/70 hover:text-[#D9FFF4] hover:bg-white/10 border border-transparent hover:border-[#65DCD5]/25 items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">chevron_left</span>
            </button>
          )}
          {mobileOpen && (
            <button
              aria-label="Close navigation"
              className="ml-auto rounded-lg p-1.5 text-[#D9FFF4]/80 hover:bg-white/10 hover:text-white md:hidden"
              onClick={onClose}
              type="button"
            >
              <span className="material-symbols-outlined">close</span>
            </button>
          )}
        </div>

        {compact && (
          <div className="hidden md:flex justify-center pt-2.5 pb-1">
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Open sidebar"
              title="Expand sidebar"
              className="w-9 h-9 rounded-xl bg-white/[0.06] text-[#65DCD5] hover:bg-[#65DCD5]/20 hover:text-[#D9FFF4] border border-[#65DCD5]/25 flex items-center justify-center transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">chevron_right</span>
            </button>
          </div>
        )}

        {!compact && (
        <div className="px-unit-md pt-unit-sm pb-unit-2xs">
          <div className="flex items-center justify-between px-unit-sm py-2 rounded-xl bg-white/[0.06] border border-[#65DCD5]/20 backdrop-blur-sm">
            <div className="flex items-center gap-unit-xs min-w-0">
              <span className="material-symbols-outlined text-[18px] text-[#65DCD5]">person</span>
              <span className="font-label-md text-label-md text-[#D9FFF4] font-medium truncate">{workspaceLabel}</span>
            </div>
            <span className="w-2 h-2 rounded-full bg-[#65DCD5] shadow-[0_0_8px_#65DCD5] shrink-0" />
          </div>
        </div>
        )}

        <nav className={`flex flex-col gap-1 mt-unit-xs overflow-y-auto flex-1 py-1.5 ${compact ? 'px-unit-xs items-center' : 'px-unit-md'}`} aria-label="Main navigation">
          {navItems.map((item) => <SidebarItem key={item.id} item={item} collapsed={compact} onNavigate={onClose} />)}
        </nav>
      </div>

      <div className={`flex flex-col gap-1 pb-unit-md pt-unit-xs border-t border-[#65DCD5]/15 bg-[#1F1A36]/60 backdrop-blur-sm shrink-0 ${compact ? 'px-unit-xs items-center' : 'px-unit-md'}`}>
        <nav className={`flex flex-col gap-1 ${compact ? 'items-center' : ''}`} aria-label="Secondary navigation">
          {mobileAdmin && <SidebarItem item={{ id: 'mobile-admin', label: 'Mobile App Admin', path: '/mobile-admin', icon: 'admin_panel_settings' }} collapsed={compact} onNavigate={onClose} />}
          {BOTTOM_NAV_ITEMS.map((item) => <SidebarItem key={item.id} item={item} collapsed={compact} onNavigate={onClose} />)}
        </nav>

        <div className={`flex items-center rounded-xl bg-white/[0.06] mt-unit-xs border border-[#65DCD5]/20 ${compact ? 'flex-col gap-unit-2xs p-unit-xs' : 'justify-between p-2.5'}`}>
          <div className="flex items-center gap-unit-sm min-w-0">
            <div className="w-8 h-8 rounded-full bg-[#65DCD5]/20 border border-[#65DCD5]/40 flex items-center justify-center shrink-0 text-[#D9FFF4] font-mono text-caption-xs font-semibold shadow-micro">{initialsFor(userLabel)}</div>
            {!compact && (
            <div className="flex flex-col min-w-0">
              <span className="font-label-md text-label-md text-white font-semibold truncate">{userLabel}</span>
              <span className="font-caption-xs text-caption-xs text-[#D9FFF4]/65 truncate">{workspaceLabel}</span>
            </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="w-8 h-8 rounded-lg text-[#D9FFF4]/70 hover:text-[#D9FFF4] hover:bg-white/10 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            aria-label="Sign out"
            title="Sign out"
          >
            <span className="material-symbols-outlined text-[18px]">logout</span>
          </button>
        </div>
      </div>
    </aside>
  );
};
