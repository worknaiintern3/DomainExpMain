import { Platform } from 'react-native';
import {
  API_CONFIG,
  getLocalApiCandidates,
  isPrivateOrLocalUrl,
} from '../constants/config';
import { getItem, setItem, deleteItem, STORAGE_KEYS } from './storage';

export class ApiError extends Error {
  readonly status: number;
  readonly title: string;

  constructor(status: number, title: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.title = title;
  }
}

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE' | 'HEAD' | 'OPTIONS';

export interface ApiRequestOptions {
  readonly method?: HttpMethod;
  readonly body?: unknown;
  readonly signal?: AbortSignal;
  readonly workspaceId?: string;
  readonly auth?: boolean;
  readonly retryOnUnauthorized?: boolean;
  readonly retryOnLocalDiscovery?: boolean;
}

let cachedAccessToken: string | null = null;
let cachedWorkspaceId: string | undefined;
let customApiUrl: string | null = null;
let verifiedLocalApiUrl: string | null = null;
let inflightRefresh: Promise<string | null> | null = null;
let inflightLocalDiscovery: Promise<string | null> | null = null;

export function setApiAccessToken(token: string | null): void {
  cachedAccessToken = token;
}

export function setApiWorkspaceId(id: string | undefined): void {
  cachedWorkspaceId = id;
}

export function resetApiState(): void {
  cachedAccessToken = null;
  cachedWorkspaceId = undefined;
}

export async function setCustomApiUrl(url: string | null): Promise<void> {
  customApiUrl = url;
  if (url) {
    await setItem(STORAGE_KEYS.API_URL, url);
  } else {
    await deleteItem(STORAGE_KEYS.API_URL);
  }
}

export async function resetToLiveApiUrl(): Promise<void> {
  verifiedLocalApiUrl = null;
  customApiUrl = API_CONFIG.PRODUCTION_API_URL;
  await deleteItem(STORAGE_KEYS.API_URL);
}

function decodeBase64(input: string): string {
  if (typeof atob === 'function') {
    return atob(input);
  }
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';
  let str = input.replace(/=+$/, '');
  let output = '';
  if (str.length % 4 === 1) {
    throw new Error('Invalid base64 string');
  }
  for (let bc = 0, bs = 0, buffer, idx = 0; (buffer = str.charAt(idx++)); ) {
    const charIndex = chars.indexOf(buffer);
    if (~charIndex) {
      bs = bc % 4 ? bs * 64 + charIndex : charIndex;
      if (bc++ % 4) {
        output += String.fromCharCode(255 & (bs >> ((-2 * bc) & 6)));
      }
    }
  }
  return output;
}

export function isJwtExpired(token: string | null | undefined): boolean {
  if (!token || typeof token !== 'string') return true;
  const parts = token.split('.');
  if (parts.length !== 3) return true;
  try {
    let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4) {
      base64 += '=';
    }
    const jsonStr = decodeBase64(base64);
    const parsed = JSON.parse(jsonStr) as { exp?: number };
    if (!parsed || typeof parsed.exp !== 'number') return true;
    const nowSeconds = Math.floor(Date.now() / 1000);
    return parsed.exp <= nowSeconds + 15;
  } catch {
    return true;
  }
}

export function getEffectiveApiUrl(): string {
  return (customApiUrl || verifiedLocalApiUrl || API_CONFIG.DEFAULT_API_URL).replace(/\/+$/, '');
}

async function probeLocalApiUrl(baseUrl: string): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch(`${baseUrl}/billing/plans`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (response.status < 500) {
      return baseUrl;
    }
    throw new Error(`HTTP ${response.status}`);
  } finally {
    clearTimeout(timeout);
  }
}

function firstResolved(promises: Promise<string>[]): Promise<string> {
  return new Promise((resolve, reject) => {
    if (promises.length === 0) {
      reject(new Error('No candidates'));
      return;
    }
    let settled = false;
    let failures = 0;
    for (const p of promises) {
      p.then(
        (val) => {
          if (!settled) {
            settled = true;
            resolve(val);
          }
        },
        () => {
          failures += 1;
          if (!settled && failures === promises.length) {
            reject(new Error('All local API candidates unreachable'));
          }
        },
      );
    }
  });
}

async function ensureReachableLocalApiUrl(force = false): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  const activeUrl = customApiUrl || verifiedLocalApiUrl || API_CONFIG.DEFAULT_API_URL;
  if (!isPrivateOrLocalUrl(activeUrl)) {
    return null;
  }
  if (!force && verifiedLocalApiUrl) {
    return verifiedLocalApiUrl;
  }
  if (inflightLocalDiscovery) {
    return inflightLocalDiscovery;
  }

  inflightLocalDiscovery = (async () => {
    try {
      const candidates = getLocalApiCandidates();
      const found = await firstResolved(candidates.map((url) => probeLocalApiUrl(url)));
      verifiedLocalApiUrl = found;
      return found;
    } catch {
      return null;
    } finally {
      inflightLocalDiscovery = null;
    }
  })();

  return inflightLocalDiscovery;
}

export async function bootstrapMobileSession(email?: string): Promise<boolean> {
  try {
    await ensureReachableLocalApiUrl();
    const baseUrl = getEffectiveApiUrl();
    const response = await fetch(`${baseUrl}/mobile/session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ email: email || 'vrindasaundade123@gmail.com' }),
    });

    if (!response.ok) {
      return false;
    }

    const data = (await response.json()) as {
      accessToken: string;
      accessTokenExpiresAt: string;
      refreshToken: string;
      workspaceId: string;
      user: { id: string; email: string; displayName: string | null };
    };

    if (data?.accessToken) {
      cachedAccessToken = data.accessToken;
      cachedWorkspaceId = data.workspaceId;
      await setItem(STORAGE_KEYS.ACCESS_TOKEN, data.accessToken);
      if (data.refreshToken) {
        await setItem(STORAGE_KEYS.REFRESH_TOKEN, data.refreshToken);
      }
      if (data.workspaceId) {
        await setItem(STORAGE_KEYS.WORKSPACE_ID, data.workspaceId);
      }
      if (data.user) {
        await setItem(STORAGE_KEYS.USER_DATA, JSON.stringify(data.user));
        const { setActiveUserId } = require('./storage');
        setActiveUserId(data.user.id);
      }
      return true;
    }
  } catch {
    // Network unreachable / offline
  }
  return false;
}

export async function initApiClient(): Promise<void> {
  // Always honor the build/env-configured API URL instead of stale stored overrides
  const savedUrl = await getItem(STORAGE_KEYS.API_URL);
  if (savedUrl) {
    await deleteItem(STORAGE_KEYS.API_URL);
  }
  customApiUrl = null;

  const token = await getItem(STORAGE_KEYS.ACCESS_TOKEN);
  if (token && !isJwtExpired(token)) {
    cachedAccessToken = token;
  } else {
    cachedAccessToken = null;
    await deleteItem(STORAGE_KEYS.ACCESS_TOKEN);
  }

  const wsId = await getItem(STORAGE_KEYS.WORKSPACE_ID);
  if (wsId) {
    cachedWorkspaceId = wsId;
  }

  void ensureReachableLocalApiUrl();
}

function resolveUrl(path: string): string {
  const baseUrl = getEffectiveApiUrl();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${baseUrl}${normalizedPath}`;
}

async function runSingleFlightRefresh(): Promise<string | null> {
  if (inflightRefresh !== null) {
    return inflightRefresh;
  }

  inflightRefresh = (async () => {
    try {
      const refreshToken = await getItem(STORAGE_KEYS.REFRESH_TOKEN);
      if (refreshToken) {
        await ensureReachableLocalApiUrl();
        const response = await fetch(resolveUrl('/auth/refresh'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({ refreshToken }),
        });

        if (response.ok) {
          const data = (await response.json()) as {
            accessToken: string;
            refreshToken: string;
          };
          cachedAccessToken = data.accessToken;
          await setItem(STORAGE_KEYS.ACCESS_TOKEN, data.accessToken);
          await setItem(STORAGE_KEYS.REFRESH_TOKEN, data.refreshToken);
          return data.accessToken;
        }
      }

      // Refresh token failed or expired -> clear tokens
      await deleteItem(STORAGE_KEYS.ACCESS_TOKEN);
      await deleteItem(STORAGE_KEYS.REFRESH_TOKEN);
      cachedAccessToken = null;
      return null;
    } catch {
      await deleteItem(STORAGE_KEYS.ACCESS_TOKEN);
      await deleteItem(STORAGE_KEYS.REFRESH_TOKEN);
      cachedAccessToken = null;
      return null;
    } finally {
      inflightRefresh = null;
    }
  })();

  return inflightRefresh;
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const method: HttpMethod = options.method ?? 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (options.body !== undefined && method !== 'GET' && method !== 'HEAD') {
    headers['Content-Type'] = 'application/json';
  }

  if (options.auth !== false) {
    if (!cachedAccessToken || isJwtExpired(cachedAccessToken)) {
      const stored = await getItem(STORAGE_KEYS.ACCESS_TOKEN);
      if (stored && !isJwtExpired(stored)) {
        cachedAccessToken = stored;
      } else {
        cachedAccessToken = null;
      }
    }
    if (cachedAccessToken) {
      headers['Authorization'] = `Bearer ${cachedAccessToken}`;
    }
  }

  const effectiveWorkspace = options.workspaceId ?? cachedWorkspaceId;
  if (effectiveWorkspace) {
    headers['X-Workspace-Id'] = effectiveWorkspace;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), API_CONFIG.TIMEOUT_MS);

  try {
    await ensureReachableLocalApiUrl();
    const response = await fetch(resolveUrl(path), {
      method,
      headers,
      body: options.body !== undefined && method !== 'GET' && method !== 'HEAD'
        ? JSON.stringify(options.body)
        : undefined,
      signal: options.signal ?? controller.signal,
    });

    clearTimeout(timeoutId);

    if (response.status === 204) {
      return null as T;
    }

    if (response.ok) {
      const text = await response.text();
      return text.length > 0 ? (JSON.parse(text) as T) : (null as T);
    }

    // Handle 401 refresh
    const canAttemptRefresh =
      response.status === 401 &&
      options.auth !== false &&
      options.retryOnUnauthorized !== false &&
      (method === 'GET' || method === 'HEAD' || method === 'OPTIONS');

    if (canAttemptRefresh) {
      const refreshedToken = await runSingleFlightRefresh();
      if (refreshedToken) {
        return apiRequest<T>(path, { ...options, retryOnUnauthorized: false });
      }
    }

    let errorData: { title?: string; detail?: string; message?: string } = {};
    try {
      errorData = (await response.json()) as typeof errorData;
    } catch {
      // ignore
    }

    const title = errorData.title ?? errorData.message ?? 'Request failed';
    const message = errorData.detail ?? errorData.message ?? `HTTP error ${response.status}`;

    throw new ApiError(response.status, title, message);
  } catch (error) {
    clearTimeout(timeoutId);
    if (error instanceof ApiError) {
      throw error;
    }
    const isAbort = (error as Error)?.name === 'AbortError';

    if (
      !isAbort &&
      Platform.OS !== 'web' &&
      options.retryOnLocalDiscovery !== false &&
      isPrivateOrLocalUrl(getEffectiveApiUrl())
    ) {
      verifiedLocalApiUrl = null;
      const rediscovered = await ensureReachableLocalApiUrl(true);
      if (rediscovered) {
        return apiRequest<T>(path, { ...options, retryOnLocalDiscovery: false });
      }
    }

    const effectiveUrl = getEffectiveApiUrl();
    const isLocal = isPrivateOrLocalUrl(effectiveUrl);

    throw new ApiError(
      isAbort ? 408 : 503,
      isAbort ? 'Timeout' : 'Network Error',
      isAbort
        ? 'Request timed out. Please check your network connection.'
        : isLocal
          ? `Unable to connect to DomainExpert API server (${effectiveUrl}). Ensure both devices are on the same Wi-Fi and API server is running on port 4000.`
          : `Unable to connect to DomainExpert API server (${effectiveUrl}). Please check your internet connection and try again.`,
    );
  }
}

export function apiGet<T>(path: string, options: Omit<ApiRequestOptions, 'method' | 'body'> = {}): Promise<T> {
  return apiRequest<T>(path, { ...options, method: 'GET' });
}

export function apiPost<T>(path: string, body?: unknown, options: Omit<ApiRequestOptions, 'method' | 'body'> = {}): Promise<T> {
  return apiRequest<T>(path, { ...options, method: 'POST', body });
}

export function apiPatch<T>(path: string, body?: unknown, options: Omit<ApiRequestOptions, 'method' | 'body'> = {}): Promise<T> {
  return apiRequest<T>(path, { ...options, method: 'PATCH', body });
}

export function apiDelete<T>(path: string, options: Omit<ApiRequestOptions, 'method' | 'body'> = {}): Promise<T> {
  return apiRequest<T>(path, { ...options, method: 'DELETE' });
}
