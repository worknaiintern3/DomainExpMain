import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { AdminNotificationDto } from '@domainpulse/contracts';
import { adminClient, ADMIN_SESSION_CHANGED_EVENT } from '../api/admin.client';
import { useTheme } from '../context/ThemeContext';
import {
  IconActivity,
  IconApple,
  IconBell,
  IconCreditCard,
  IconFlag,
  IconGitBranch,
  IconGlobe,
  IconHistory,
  IconKey,
  IconLayout,
  IconLogOut,
  IconMegaphone,
  IconMoon,
  IconNavigation,
  IconPalette,
  IconSearch,
  IconServer,
  IconSettings,
  IconShield,
  IconSmartphone,
  IconSun,
  IconTicket,
  IconUsers,
} from './Icons';

interface Props {
  children: React.ReactNode;
}

export const AdminLayout: React.FC<Props> = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { toggleTheme, actualTheme } = useTheme();

  const [hasToken, setHasToken] = useState(adminClient.hasToken());
  const [adminEmail, setAdminEmail] = useState<string | null>(() => adminClient.getAdminEmail());
  const [adminRole, setAdminRole] = useState<string>(() => adminClient.getRole());
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showSessionModal, setShowSessionModal] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<AdminNotificationDto[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifDropdown, setShowNotifDropdown] = useState(false);

  const loadNotifications = React.useCallback(async () => {
    if (!adminClient.hasToken()) return;
    try {
      const res = await adminClient.getAdminNotifications(20);
      setNotifications(res.items);
      setUnreadCount(res.unreadCount);
    } catch {
      // Non-fatal
    }
  }, []);

  React.useEffect(() => {
    if (!hasToken) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    const initialTimer = setTimeout(() => {
      void loadNotifications();
    }, 1500);
    const pollTimer = setInterval(() => {
      void loadNotifications();
    }, 30_000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(pollTimer);
    };
  }, [hasToken, loadNotifications]);

  React.useEffect(() => {
    const updateSession = () => {
      setHasToken(adminClient.hasToken());
      setAdminEmail(adminClient.getAdminEmail());
      setAdminRole(adminClient.getRole());
    };
    window.addEventListener(ADMIN_SESSION_CHANGED_EVENT, updateSession);
    window.addEventListener('storage', updateSession);
    return () => {
      window.removeEventListener(ADMIN_SESSION_CHANGED_EVENT, updateSession);
      window.removeEventListener('storage', updateSession);
    };
  }, []);

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, target: string) => {
    if (!hasToken) {
      e.preventDefault();
      navigate('/login', { state: { from: target } });
    }
  };

  // Global search modal (Ctrl+K)
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Handle Ctrl+K shortcut
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setShowSearchModal((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setLoading(true);
    try {
      await adminClient.login(email.trim(), password);
      setHasToken(true);
      setShowAuthModal(false);
      if (location.pathname === '/login') {
        navigate('/', { replace: true });
      } else {
        window.location.reload();
      }
    } catch (err: any) {
      setAuthError(err?.message || 'Authentication failed. Please verify credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = () => {
    adminClient.clearToken();
    setHasToken(false);
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* SIDEBAR NAVIGATION */}
      <aside className="w-64 border-r border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/60 p-4 flex flex-col justify-between backdrop-blur-md sticky top-0 h-screen overflow-y-auto">
        <div className="space-y-6">
          {/* Logo & Platform Badge */}
          <div className="flex items-center gap-3 px-2 py-2 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-cyan-500 via-blue-600 to-indigo-600 p-0.5 shadow-lg shadow-blue-500/20 flex-shrink-0">
              <div className="w-full h-full bg-white dark:bg-slate-900 rounded-[14px] flex items-center justify-center font-black text-sm text-blue-600 dark:text-cyan-400">
                DP
              </div>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-sm tracking-tight text-slate-900 dark:text-white">
             DomainExpert    
                </span>
                <span className="text-[10px] font-black uppercase px-1.5 py-0.2 rounded bg-blue-600 text-white">
                  Admin
                </span>
              </div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Web & Mobile Center
              </p>
            </div>
          </div>

          {/* SECTION: COMMAND CENTER */}
          <div className="space-y-1">
            <div className="px-3 pb-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Command Center
            </div>

            <Link
              to="/"
              onClick={(e) => handleNavClick(e, '/')}
              className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                location.pathname === '/'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <IconActivity size={16} />
              <span>Platform Overview</span>
            </Link>

            <Link
              to="/users?tab=all"
              onClick={(e) => handleNavClick(e, '/users?tab=all')}
              className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                location.pathname === '/users' && (!location.search || location.search.includes('tab=all'))
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <div className="flex items-center gap-3">
                <IconUsers size={16} />
                <span>All Users Hub</span>
              </div>
              <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                location.pathname === '/users' && (!location.search || location.search.includes('tab=all'))
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
              }`}>
                All
              </span>
            </Link>
          </div>

          {/* SECTION: WEBSITE PLATFORM */}
          <div className="space-y-1">
            <div className="px-3 pb-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
              <span>Website Platform</span>
              <IconGlobe size={12} className="text-blue-500" />
            </div>

            <Link
              to="/users?tab=web"
              onClick={(e) => handleNavClick(e, '/users?tab=web')}
              className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                location.pathname === '/users' && location.search.includes('tab=web')
                  ? 'bg-blue-50 dark:bg-blue-950/80 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <IconGlobe size={16} className="text-blue-500" />
              <span>Website Users</span>
            </Link>

            <Link
              to="/domains"
              onClick={(e) => handleNavClick(e, '/domains')}
              className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                location.pathname === '/domains'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <IconShield size={16} />
              <span>All Domains & SSL</span>
            </Link>

            <Link
              to="/servers"
              onClick={(e) => handleNavClick(e, '/servers')}
              className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                location.pathname === '/servers'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <IconServer size={16} />
              <span>Infrastructure Nodes</span>
            </Link>
          </div>

          {/* SECTION: MOBILE APPLICATION */}
          <div className="space-y-1">
            <div className="px-3 pb-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
              <span>Mobile Application</span>
              <IconSmartphone size={12} className="text-indigo-500" />
            </div>

            <Link
              to="/users?tab=mobile"
              onClick={(e) => handleNavClick(e, '/users?tab=mobile')}
              className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                location.pathname === '/users' && location.search.includes('tab=mobile')
                  ? 'bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/30'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <IconSmartphone size={16} className="text-indigo-500" />
              <span>Mobile Users</span>
            </Link>

            <Link
              to="/mobile-fleet"
              onClick={(e) => handleNavClick(e, '/mobile-fleet')}
              className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                location.pathname === '/mobile-fleet'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <IconApple size={16} />
              <span>Device Fleet & Push</span>
            </Link>

            <Link
              to="/appearance"
              onClick={(e) => handleNavClick(e, '/appearance')}
              className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                location.pathname === '/appearance'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <IconPalette size={16} />
              <span>Branding & Theme</span>
            </Link>

            <Link
              to="/features"
              onClick={(e) => handleNavClick(e, '/features')}
              className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                location.pathname === '/features'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <IconFlag size={16} />
              <span>Feature Flags</span>
            </Link>

            <Link
              to="/home-layout"
              onClick={(e) => handleNavClick(e, '/home-layout')}
              className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                location.pathname === '/home-layout'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <IconLayout size={16} />
              <span>Home Screen Layout</span>
            </Link>

            <Link
              to="/navigation"
              onClick={(e) => handleNavClick(e, '/navigation')}
              className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                location.pathname === '/navigation'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <IconNavigation size={16} />
              <span>Navigation Tabs</span>
            </Link>

            <Link
              to="/announcements"
              onClick={(e) => handleNavClick(e, '/announcements')}
              className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                location.pathname === '/announcements'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <IconMegaphone size={16} />
              <span>Announcements</span>
            </Link>

            <Link
              to="/versions"
              onClick={(e) => handleNavClick(e, '/versions')}
              className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                location.pathname === '/versions'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <IconGitBranch size={16} />
              <span>App Versions & Updates</span>
            </Link>
          </div>

          {/* SECTION: SYSTEM & AUDIT */}
          <div className="space-y-1">
            <div className="px-3 pb-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              System & Operations
            </div>

            <Link
              to="/billing"
              onClick={(e) => handleNavClick(e, '/billing')}
              className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                location.pathname === '/billing'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <IconCreditCard size={16} />
              <span>Subscription & Billing</span>
            </Link>

            <Link
              to="/tickets"
              onClick={(e) => handleNavClick(e, '/tickets')}
              className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                location.pathname === '/tickets'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <div className="flex items-center gap-3">
                <IconTicket size={16} />
                <span>Support Tickets</span>
              </div>
              {unreadCount > 0 ? (
                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-rose-500 text-white">
                  {unreadCount}
                </span>
              ) : null}
            </Link>

            <Link
              to="/audit-logs"
              onClick={(e) => handleNavClick(e, '/audit-logs')}
              className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                location.pathname === '/audit-logs'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <IconHistory size={16} />
              <span>Audit Logs</span>
            </Link>

            <Link
              to="/settings"
              onClick={(e) => handleNavClick(e, '/settings')}
              className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                location.pathname === '/settings'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <IconSettings size={16} />
              <span>Preferences & API</span>
            </Link>
          </div>
        </div>

        {/* SIDEBAR ADMIN SESSION FOOTER */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 px-2 space-y-2.5">
          {hasToken ? (
            <>
              <div className="rounded-xl bg-slate-100/80 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Admin Mail ID
                  </span>
                  <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30">
                    {adminRole}
                  </span>
                </div>
                <p
                  className="mt-1 text-xs font-semibold text-slate-800 dark:text-slate-100 truncate"
                  title={adminEmail || 'Super Admin'}
                >
                  {adminEmail || 'Super Admin'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/30 hover:bg-rose-100 dark:hover:bg-rose-950/70 transition-colors cursor-pointer"
              >
                <IconLogOut size={15} />
                <span>Logout</span>
              </button>
            </>
          ) : (
            <div className="text-xs text-slate-500 dark:text-slate-400 px-1 py-1">
              Not signed in
            </div>
          )}
        </div>
      </aside>

      {/* MAIN VIEWPORT */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* HEADER BAR */}
        <header className="h-16 border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/60 px-8 flex items-center justify-between backdrop-blur-md sticky top-0 z-40">
          {/* Quick Search Trigger */}
          <button
            onClick={() => setShowSearchModal(true)}
            className="flex items-center gap-3 px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-950/60 text-xs text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700 transition-all w-64 justify-between"
          >
            <div className="flex items-center gap-2">
              <IconSearch size={14} />
              <span>Quick Search...</span>
            </div>
            <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-mono">
              Ctrl+K
            </kbd>
          </button>

          {/* Right Action Icons */}
          <div className="flex items-center gap-3">
            {/* Admin Notification Bell */}
            {hasToken ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowNotifDropdown((prev) => !prev);
                    void loadNotifications();
                  }}
                  className="relative p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-all cursor-pointer"
                  title="Support & System Notifications"
                >
                  <IconBell size={18} />
                  {unreadCount > 0 ? (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  ) : null}
                </button>

                {showNotifDropdown ? (
                  <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl z-50 overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        Notifications ({unreadCount} unread)
                      </span>
                      {unreadCount > 0 ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await adminClient.markAllAdminNotificationsRead();
                            void loadNotifications();
                          }}
                          className="text-[11px] font-semibold text-blue-600 dark:text-cyan-400 hover:underline cursor-pointer"
                        >
                          Mark all read
                        </button>
                      ) : null}
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                      {notifications.length === 0 ? (
                        <div className="p-4 text-center text-xs text-slate-500">
                          No notifications yet.
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={async () => {
                              if (!n.isRead) {
                                await adminClient.markAdminNotificationRead(n.id);
                              }
                              setShowNotifDropdown(false);
                              void loadNotifications();
                              navigate('/tickets');
                            }}
                            className={`w-full text-left p-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer ${
                              !n.isRead ? 'bg-blue-50/50 dark:bg-blue-950/20' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {n.title}
                              </span>
                              {!n.isRead ? <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" /> : null}
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                              {n.message}
                            </p>
                            <div className="text-[10px] text-slate-400 mt-1">
                              {new Date(n.createdAt).toLocaleString()}
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Theme Toggle Button */}
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-all"
              title={`Switch Theme (currently ${actualTheme})`}
            >
              {actualTheme === 'dark' ? <IconSun size={18} className="text-amber-400" /> : <IconMoon size={18} className="text-blue-600" />}
            </button>

            {/* Auth / Manage Token Button */}
            <button
              onClick={() => {
                if (hasToken) {
                  setShowSessionModal(true);
                } else if (location.pathname !== '/login') {
                  navigate('/login');
                } else {
                  setShowAuthModal(true);
                }
              }}
              className={`text-xs px-3.5 py-1.5 rounded-xl border font-semibold transition-all flex items-center gap-1.5 ${
                hasToken
                  ? 'bg-slate-100 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800'
                  : 'bg-blue-600 text-white hover:bg-blue-500 shadow-sm shadow-blue-500/20'
              }`}
            >
              <IconKey size={13} />
              <span>{hasToken ? 'Super Admin (Connected)' : '🔑 Sign In'}</span>
            </button>

            {hasToken ? (
              <button
                onClick={handleSignOut}
                className="text-xs text-rose-500 hover:text-rose-600 dark:hover:text-rose-400 font-semibold transition-colors"
              >
                Sign Out
              </button>
            ) : null}

            <div className="h-4 w-px bg-slate-200 dark:bg-slate-800" />

            {/* Web App Link */}
            <a
              href="http://localhost:5173"
              target="_blank"
              rel="noreferrer"
              className="text-xs text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 flex items-center gap-1.5 transition-colors font-medium"
            >
              <IconGlobe size={14} />
              <span>Open Web App</span>
            </a>
          </div>
        </header>

        {/* MAIN BODY */}
        <main className="flex-1 p-8 overflow-y-auto">
          <div className="max-w-7xl mx-auto">
            {hasToken || location.pathname === '/login' ? children : (
              <section className="mx-auto my-12 max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4" aria-labelledby="admin-sign-in-heading">
                <IconShield size={28} className="text-blue-500" />
                <h1 id="admin-sign-in-heading" className="text-xl font-bold text-slate-900 dark:text-white">Sign in to Admin Center</h1>
                <p className="text-sm text-slate-500 dark:text-slate-400" role="status">Sign in with your administrator account to view live data. If your session expired, sign in again.</p>
                <button type="button" onClick={() => setShowAuthModal(true)} className="cursor-pointer rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500">Sign in</button>
              </section>
            )}
          </div>
        </main>
      </div>

      {/* AUTH MODAL */}
      {showAuthModal ? (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-md shadow-2xl space-y-5 animate-fadeIn">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <IconShield size={18} className="text-blue-500" />
                Admin Authentication & Live Backend Link
              </h2>
              <button
                onClick={() => setShowAuthModal(false)}
                className="text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                ✕
              </button>
            </div>

            {authError ? (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs">
                {authError}
              </div>
            ) : null}

            <form onSubmit={handleLogin} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Admin Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="v@gmail.com"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs transition-all disabled:opacity-50"
                >
                  {loading ? 'Authenticating...' : 'Sign In with Backend'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* ACTIVE SESSION STATUS MODAL */}
      {showSessionModal ? (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-md shadow-2xl space-y-5 animate-fadeIn">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <IconShield size={18} className="text-emerald-500" />
                Super Admin Session
              </h2>
              <button
                onClick={() => setShowSessionModal(false)}
                className="text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/40 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">Status</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 border border-emerald-300 dark:border-emerald-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Connected & Active
                </span>
              </div>
              <p className="text-xs text-emerald-700 dark:text-emerald-400">
                Your administrator session is active. You have full administrative access to all website users, domain portfolio, and mobile fleet features.
              </p>
            </div>

            <div className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="font-medium">Assigned Role:</span>
                <span className="font-bold text-slate-900 dark:text-white">{adminClient.getRole()}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="font-medium">Backend Sync:</span>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">Operational</span>
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSessionModal(false)}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs transition-all shadow-sm shadow-blue-500/20 cursor-pointer"
              >
                Maintain Current Session
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* QUICK COMMAND PALETTE MODAL (Ctrl+K) */}
      {showSearchModal ? (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-start justify-center pt-24 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden animate-fadeIn">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
              <IconSearch size={18} className="text-blue-500" />
              <input
                type="text"
                autoFocus
                placeholder="Search across Website users, Mobile fleet, Feature flags..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
              />
              <button onClick={() => setShowSearchModal(false)} className="text-slate-400 hover:text-white text-xs">
                ESC
              </button>
            </div>

            <div className="p-3 max-h-80 overflow-y-auto space-y-1 text-xs">
              <Link
                to="/users?tab=web"
                onClick={() => setShowSearchModal(false)}
                className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <IconGlobe size={16} className="text-blue-500" />
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">Website Users Tab</div>
                  <div className="text-[11px] text-slate-500">View domains, monitored servers, web sessions</div>
                </div>
              </Link>

              <Link
                to="/users?tab=mobile"
                onClick={() => setShowSearchModal(false)}
                className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <IconSmartphone size={16} className="text-indigo-500" />
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">Mobile Users Tab</div>
                  <div className="text-[11px] text-slate-500">View registered devices, push tokens, mobile sessions</div>
                </div>
              </Link>

              <Link
                to="/mobile-fleet"
                onClick={() => setShowSearchModal(false)}
                className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <IconApple size={16} className="text-slate-700 dark:text-slate-300" />
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">Mobile Fleet & Broadcast</div>
                  <div className="text-[11px] text-slate-500">Inspect iOS and Android device fleet & push campaigns</div>
                </div>
              </Link>

              <Link
                to="/features"
                onClick={() => setShowSearchModal(false)}
                className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <IconFlag size={16} className="text-emerald-500" />
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">Mobile Feature Flags</div>
                  <div className="text-[11px] text-slate-500">Enable/disable mobile capabilities & min version</div>
                </div>
              </Link>

              <Link
                to="/domains"
                onClick={() => setShowSearchModal(false)}
                className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <IconShield size={16} className="text-cyan-500" />
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">All Monitored Domains</div>
                  <div className="text-[11px] text-slate-500">Global DNS, WHOIS, and SSL expiry health</div>
                </div>
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};




