import type {
  AdminNotificationDto,
  BillingPaywallConfigDto,
  BillingPlanDto,
  BillingSubscriptionDto,
  CreateBillingPlanRequest,
  SupportTicketDto,
  SupportTicketStatus,
  UpdateBillingPaywallConfigRequest,
  UpdateBillingPlanRequest,
  UpdateSupportTicketRequest,
  CreateMobileAnnouncementRequest,
  MobileAnnouncement,
  MobileAppConfig,
  MobileAppVersion,
  MobileAuditLogResponse,
  MobileFeatureFlag,
  MobileHomeSection,
  MobileNavigationItem,
  UpdateMobileAppConfigRequest,
  UpdateMobileAppVersionRequest,
  UpdateMobileFeatureFlagRequest,
} from '@domainpulse/contracts';
import type {
  PlatformStats,
  PlatformUser,
  WebDomainItem,
  WebServerItem,
} from '../types/admin.types';

const TOKEN_KEY = 'domainpulse_admin_token';
const ROLE_KEY = 'domainpulse_admin_role';
const EMAIL_KEY = 'domainpulse_admin_email';
const API_PREFIX = '/api/v1/admin';
export const ADMIN_SESSION_CHANGED_EVENT = 'domainpulse:admin-session-changed';

function storeToken(token: string | null, role?: string | null, email?: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
    if (role) localStorage.setItem(ROLE_KEY, role);
    if (email) localStorage.setItem(EMAIL_KEY, email);
  } else {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ROLE_KEY);
    localStorage.removeItem(EMAIL_KEY);
  }
  window.dispatchEvent(new Event(ADMIN_SESSION_CHANGED_EVENT));
}

// Clean up any legacy sandbox keys from previous versions
try {
  const legacyKeys = [
    'dp_admin_dev_users_v2',
    'dp_admin_dev_domains_v2',
    'dp_admin_dev_servers_v2',
    'dp_admin_dev_config',
    'dp_admin_dev_features',
    'dp_admin_dev_navigation',
    'dp_admin_dev_home',
    'dp_admin_dev_versions',
    'dp_admin_dev_announcements',
    'dp_admin_dev_audit_logs',
  ];
  legacyKeys.forEach((key) => localStorage.removeItem(key));
} catch {
  // ignore
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem(TOKEN_KEY);

  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(options.headers as Record<string, string>),
  };

  // Only send Content-Type header if there is an actual request body
  if (options.body !== undefined && options.body !== null) {
    headers["Content-Type"] = "application/json";
  }

  const usedStoredToken = Boolean(token && !headers.Authorization && !headers.authorization);
  if (usedStoredToken) {
    headers.Authorization = "Bearer " + token;
  }

  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 15_000);
  const abort = () => controller.abort(options.signal?.reason);
  if (options.signal?.aborted) abort();
  else options.signal?.addEventListener('abort', abort, { once: true });

  try {
    const response = await fetch(path, {
      ...options,
      headers,
      signal: controller.signal,
    });

    // Ignore a stale response if another request has already signed in again.
    if (response.status === 401 && usedStoredToken && localStorage.getItem(TOKEN_KEY) === token) {
      storeToken(null);
    }

    if (!response.ok) {
      let errorMsg = `HTTP Error ${response.status}: ${response.statusText}`;
      try {
        const errJson = await response.json();
        if (errJson?.detail) errorMsg = errJson.detail;
        else if (errJson?.message) errorMsg = errJson.message;
      } catch {
        // Keep the HTTP error if the server did not send JSON.
      }
      throw new Error(errorMsg);
    }

    if (response.status === 204) {
      return undefined as unknown as T;
    }

    const text = await response.text();
    if (!text || !text.trim()) {
      return undefined as unknown as T;
    }

    try {
      return JSON.parse(text) as T;
    } catch {
      return text as unknown as T;
    }
  } catch (error) {
    if (timedOut) throw new Error('The request timed out. Check your connection and try again.');
    throw error;
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener('abort', abort);
  }
}

export class AdminClient {
  hasToken(): boolean {
    return Boolean(localStorage.getItem(TOKEN_KEY));
  }

  getToken(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  getRole(): string {
    return localStorage.getItem(ROLE_KEY) || 'SUPER_ADMIN';
  }

  getAdminEmail(): string | null {
    const stored = localStorage.getItem(EMAIL_KEY);
    if (stored) return stored;

    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) return null;
    try {
      const parts = token.split('.');
      if (parts.length < 2) return null;
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
      const payload = JSON.parse(atob(padded)) as { email?: string };
      return payload.email || null;
    } catch {
      return null;
    }
  }

  setToken(token: string, role?: string | null, email?: string | null): void {
    storeToken(token, role, email);
  }

  clearToken(): void {
    storeToken(null);
  }

  async login(email: string, password: string): Promise<{ accessToken: string; user: any }> {
    const res = await request<{ accessToken: string; user: any }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (!res?.accessToken) {
      throw new Error('Authentication failed. No access token was returned.');
    }

    const reportedRole = typeof res.user?.platformRole === 'string'
      ? res.user.platformRole.toUpperCase()
      : null;

    if (reportedRole && reportedRole !== 'ADMIN' && reportedRole !== 'SUPER_ADMIN') {
      throw new Error(
        `Forbidden: Requires platform role SUPER_ADMIN or ADMIN. "${res.user?.email || email}" currently has role "${reportedRole}".`,
      );
    }

    try {
      await request<PlatformStats>(`${API_PREFIX}/platform/stats`, {
        headers: { Authorization: `Bearer ${res.accessToken}` },
      });
    } catch (err: any) {
      const msg = err?.message || 'Forbidden: Requires platform role SUPER_ADMIN or ADMIN';
      if (msg.includes('Requires platform role') || msg.includes('403')) {
        throw new Error(
          `Forbidden: Requires platform role SUPER_ADMIN or ADMIN. "${res.user?.email || email}" does not have administrator access.`,
        );
      }
      throw err;
    }

    this.setToken(res.accessToken, reportedRole || 'ADMIN', res.user?.email || email);
    return res;
  }

  /* ---------------- PLATFORM & STATS ---------------- */
  async getPlatformStats(): Promise<PlatformStats> {
    return request<PlatformStats>(`${API_PREFIX}/platform/stats`);
  }

  /* ---------------- USERS MANAGEMENT ---------------- */
  async getUsers(filter?: {
    type?: 'all' | 'web' | 'mobile';
    search?: string;
    status?: string;
    role?: string;
  }): Promise<PlatformUser[]> {
    const params = new URLSearchParams();
    if (filter?.type && filter.type !== 'all') params.set('type', filter.type);
    if (filter?.search) params.set('search', filter.search);
    if (filter?.status && filter.status !== 'all') params.set('status', filter.status);
    if (filter?.role && filter.role !== 'all') params.set('role', filter.role);

    const queryString = params.toString();
    const url = queryString ? `${API_PREFIX}/users?${queryString}` : `${API_PREFIX}/users`;
    return request<PlatformUser[]>(url);
  }

  async getUserById(id: string): Promise<PlatformUser> {
    return request<PlatformUser>(`${API_PREFIX}/users/${id}`);
  }

  async getUserDetail(id: string): Promise<PlatformUser> {
    return this.getUserById(id);
  }

  async updateUser(id: string, updates: Partial<PlatformUser> & Record<string, any>): Promise<PlatformUser> {
    return request<PlatformUser>(`${API_PREFIX}/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
  }

  async toggleUserStatus(id: string, status: 'active' | 'suspended', reason?: string): Promise<PlatformUser> {
    return this.updateUser(id, {
      status,
      suspendReason: status === 'suspended' ? reason || 'Administrative suspension' : null,
    });
  }

  async updateUserRole(id: string, role: string): Promise<PlatformUser> {
    return this.updateUser(id, {
      platformRole: role as any,
    });
  }

  async revokeUserSessions(id: string): Promise<{ success: boolean; message: string }> {
    return request<{ success: boolean; message: string }>(`${API_PREFIX}/users/${encodeURIComponent(id)}/revoke-sessions`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  async sendUserNotification(
    id: string,
    payload: { title: string; message: string; channel?: string },
  ): Promise<{ success: boolean; sentCount?: number; failureCount?: number; devicesCount?: number; error?: string }> {
    return request<{ success: boolean; sentCount?: number; failureCount?: number; devicesCount?: number; error?: string }>(`${API_PREFIX}/users/${encodeURIComponent(id)}/notify`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async broadcastNotification(payload: {
    title: string;
    message: string;
    platform?: string;
  }): Promise<{ success: boolean; recipientsCount?: number; devicesCount?: number; sentCount?: number; failureCount?: number }> {
    return request<{ success: boolean; recipientsCount?: number; devicesCount?: number; sentCount?: number; failureCount?: number }>(
      `${API_PREFIX}/users/broadcast`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  }

  async deleteUser(id: string): Promise<{ success: boolean }> {
    return request<{ success: boolean }>(`${API_PREFIX}/users/${id}`, {
      method: 'DELETE',
    });
  }

  /* ---------------- PLATFORM INVENTORY: DOMAINS & SERVERS ---------------- */
  async getAllDomains(search?: string): Promise<WebDomainItem[]> {
    const query = search ? `?search=${encodeURIComponent(search)}` : '';
    return request<WebDomainItem[]>(`${API_PREFIX}/platform/domains${query}`);
  }

  async getAllServers(search?: string): Promise<WebServerItem[]> {
    const query = search ? `?search=${encodeURIComponent(search)}` : '';
    return request<WebServerItem[]>(`${API_PREFIX}/platform/servers${query}`);
  }

  /* ---------------- MOBILE APP CONFIGURATION & CONTROL ---------------- */
  async getConfig(): Promise<MobileAppConfig> {
    return request<MobileAppConfig>(`${API_PREFIX}/mobile/config`);
  }

  async updateConfig(input: UpdateMobileAppConfigRequest): Promise<MobileAppConfig> {
    return request<MobileAppConfig>(`${API_PREFIX}/mobile/config`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  async getFeatures(): Promise<MobileFeatureFlag[]> {
    return request<MobileFeatureFlag[]>(`${API_PREFIX}/mobile/features`);
  }

  async updateFeature(key: string, input: UpdateMobileFeatureFlagRequest): Promise<MobileFeatureFlag> {
    return request<MobileFeatureFlag>(`${API_PREFIX}/mobile/features/${key}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  async getNavigation(): Promise<MobileNavigationItem[]> {
    return request<MobileNavigationItem[]>(`${API_PREFIX}/mobile/navigation`);
  }

  async updateNavigation(items: MobileNavigationItem[]): Promise<MobileNavigationItem[]> {
    return request<MobileNavigationItem[]>(`${API_PREFIX}/mobile/navigation`, {
      method: 'PUT',
      body: JSON.stringify({ items }),
    });
  }

  async getHome(): Promise<MobileHomeSection[]> {
    return request<MobileHomeSection[]>(`${API_PREFIX}/mobile/home`);
  }

  async updateHome(sections: MobileHomeSection[]): Promise<MobileHomeSection[]> {
    return request<MobileHomeSection[]>(`${API_PREFIX}/mobile/home`, {
      method: 'PUT',
      body: JSON.stringify({ sections }),
    });
  }

  async getVersions(): Promise<MobileAppVersion[]> {
    return request<MobileAppVersion[]>(`${API_PREFIX}/mobile/versions`);
  }

  async updateVersion(platform: string, input: UpdateMobileAppVersionRequest): Promise<MobileAppVersion> {
    return request<MobileAppVersion>(`${API_PREFIX}/mobile/versions/${platform}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  }

  async getAnnouncements(): Promise<MobileAnnouncement[]> {
    return request<MobileAnnouncement[]>(`${API_PREFIX}/mobile/announcements`);
  }

  async createAnnouncement(input: CreateMobileAnnouncementRequest): Promise<MobileAnnouncement> {
    return request<MobileAnnouncement>(`${API_PREFIX}/mobile/announcements`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  async updateAnnouncement(id: string, input: Partial<CreateMobileAnnouncementRequest>): Promise<MobileAnnouncement> {
    return request<MobileAnnouncement>(`${API_PREFIX}/mobile/announcements/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  async deleteAnnouncement(id: string): Promise<void> {
    await request(`${API_PREFIX}/mobile/announcements/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  async getAuditLogs(): Promise<MobileAuditLogResponse[]> {
    return request<MobileAuditLogResponse[]>(`${API_PREFIX}/mobile/audit-logs`);
  }
  async getSupportTickets(status?: SupportTicketStatus | 'all'): Promise<{ items: SupportTicketDto[]; counts: { total: number; open: number; inProgress: number; resolved: number; closed: number }; }> {
    const query = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
    return request(`${API_PREFIX}/support/tickets${query}`);
  }
  async updateSupportTicket(id: string, input: UpdateSupportTicketRequest): Promise<SupportTicketDto> {
    return request<SupportTicketDto>(`${API_PREFIX}/support/tickets/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(input) });
  }
  async getAdminNotifications(limit = 30): Promise<{ items: AdminNotificationDto[]; unreadCount: number; }> {
    return request(`${API_PREFIX}/support/notifications?limit=${limit}`);
  }
  async markAdminNotificationRead(id: string): Promise<{ success: boolean }> {
    return request(`${API_PREFIX}/support/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' });
  }
  async markAllAdminNotificationsRead(): Promise<{ success: boolean }> {
    return request(`${API_PREFIX}/support/notifications/read-all`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  // Subscription & Billing Plans
  async getBillingOverview(): Promise<{
    config: BillingPaywallConfigDto;
    plans: BillingPlanDto[];
    stats: {
      totalPlans: number;
      activePlans: number;
      activeSubscribers: number;
      lifetimeHolders: number;
    };
  }> {
    return request(`${API_PREFIX}/billing/plans`);
  }

  async updateBillingConfig(
    data: UpdateBillingPaywallConfigRequest,
  ): Promise<BillingPaywallConfigDto> {
    return request(`${API_PREFIX}/billing/config`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async createBillingPlan(data: CreateBillingPlanRequest): Promise<BillingPlanDto> {
    return request(`${API_PREFIX}/billing/plans`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateBillingPlan(
    id: string,
    data: UpdateBillingPlanRequest,
  ): Promise<BillingPlanDto> {
    return request(`${API_PREFIX}/billing/plans/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  async deleteBillingPlan(id: string): Promise<{ deleted: boolean; id: string }> {
    return request(`${API_PREFIX}/billing/plans/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  async getBillingSubscriptions(limit = 50): Promise<{
    items: BillingSubscriptionDto[];
    total: number;
  }> {
    return request(`${API_PREFIX}/billing/subscriptions?limit=${limit}`);
  }

  clearAdminCache(): void {
    localStorage.removeItem(TOKEN_KEY);
    const legacyKeys = [
      'dp_admin_dev_users_v2',
      'dp_admin_dev_domains_v2',
      'dp_admin_dev_servers_v2',
      'dp_admin_dev_config',
      'dp_admin_dev_features',
      'dp_admin_dev_navigation',
      'dp_admin_dev_home',
      'dp_admin_dev_versions',
      'dp_admin_dev_announcements',
      'dp_admin_dev_audit_logs',
    ];
    legacyKeys.forEach((key) => localStorage.removeItem(key));
  }
}

export const adminClient = new AdminClient();
export const mobileAdminClient = adminClient;
