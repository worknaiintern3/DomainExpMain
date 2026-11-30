import Constants from 'expo-constants';
import { Platform } from 'react-native';

const PRODUCTION_API_URL = 'https://app.domainexprt.com/api/v1';
const LOCAL_BACKEND_URL = 'http://192.168.1.3:4000/api/v1';

function isPrivateIpv4(host: string): boolean {
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
  const match = host.match(/^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  if (match) {
    const second = Number(match[1]);
    return second >= 16 && second <= 31;
  }
  return false;
}

function extractHost(urlOrHost: string): string {
  const withoutScheme = urlOrHost.trim().replace(/^[a-zA-Z+.-]+:\/\//, '');
  const authority = withoutScheme.split('/')[0] || '';
  return authority.split(':')[0] || '';
}

export function isPrivateOrLocalUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const host = extractHost(url);
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '10.0.2.2' ||
    isPrivateIpv4(host)
  );
}

export function getExpoDevHostIp(): string | null {
  const constantsAny = Constants as unknown as {
    expoConfig?: { hostUri?: string };
    manifest2?: { extra?: { expoGo?: { debuggerHost?: string } } };
    manifest?: { debuggerHost?: string };
    linkingUri?: string;
  };

  const candidates = [
    constantsAny.expoConfig?.hostUri,
    constantsAny.manifest2?.extra?.expoGo?.debuggerHost,
    constantsAny.manifest?.debuggerHost,
    constantsAny.linkingUri,
  ];

  for (const candidate of candidates) {
    if (typeof candidate !== 'string' || !candidate) continue;
    const host = extractHost(candidate);
    if (isPrivateIpv4(host) && host !== '10.0.2.2') {
      return host;
    }
  }
  return null;
}

function replaceUrlHost(url: string, newHost: string): string {
  return url.replace(
    /^(https?:\/\/)([^/:]+)(:\d+)?(\/.*)?$/,
    (_match, proto: string, _host: string, port = ':4000', path = '/api/v1') =>
      `${proto}${newHost}${port}${path}`,
  );
}

const getInitialApiUrl = (): string => {
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim();

  if (Platform.OS === 'web') {
    if (envUrl) return envUrl;
    if (
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ) {
      return 'http://localhost:4000/api/v1';
    }
    return PRODUCTION_API_URL;
  }

  const liveDevIp = getExpoDevHostIp();

  if (envUrl) {
    if (isPrivateOrLocalUrl(envUrl) && liveDevIp && extractHost(envUrl) !== '10.0.2.2') {
      return replaceUrlHost(envUrl, liveDevIp);
    }
    return envUrl;
  }

  if (liveDevIp) {
    return `http://${liveDevIp}:4000/api/v1`;
  }

  return PRODUCTION_API_URL;
};

export function getLocalApiCandidates(): string[] {
  const liveDevIp = getExpoDevHostIp();
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim();

  const raw = [
    liveDevIp ? `http://${liveDevIp}:4000/api/v1` : '',
    LOCAL_BACKEND_URL,
    envUrl && isPrivateOrLocalUrl(envUrl) ? envUrl : '',
    Platform.OS === 'android' ? 'http://10.0.2.2:4000/api/v1' : 'http://localhost:4000/api/v1',
    'http://localhost:4000/api/v1',
  ];

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const item of raw) {
    const normalized = item.trim().replace(/\/+$/, '');
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      unique.push(normalized);
    }
  }
  return unique;
}

export const API_CONFIG = {
  DEFAULT_API_URL: getInitialApiUrl(),
  PRODUCTION_API_URL: PRODUCTION_API_URL,
  FALLBACK_LOCALHOST: 'http://localhost:4000/api/v1',
  WIFI_IP_URL: LOCAL_BACKEND_URL,
  ANDROID_EMULATOR_URL: 'http://10.0.2.2:4000/api/v1',
  TIMEOUT_MS: 15000,
  APP_NAME: 'DomainExpert',
  VERSION: '1.0.2',
  RATE_LIMIT: {
    MAX_REQUESTS: 5000,
    WINDOW_MINUTES: 15,
    WINDOW_MS: 15 * 60 * 1000,
  },
};

export const SUPPORTED_TLDS = [
  '.com',
  '.in',
  '.co.in',
  '.ai',
  '.io',
  '.org',
  '.net',
  '.co',
  '.tech',
  '.app',
  '.dev',
  '.xyz',
] as const;

export type SupportedTld = (typeof SUPPORTED_TLDS)[number];
