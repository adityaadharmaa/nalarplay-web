import { getSupabaseBrowser } from '@/lib/supabaseBrowser';

const DEFAULT_API_BASE_URL = 'https://api.nalarplay.tech';

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL || DEFAULT_API_BASE_URL
)
  .trim()
  .replace(/\/+$/, '');

const DECOUPLED_PREFIXES = [
  '/api/topup',
  '/api/wallet',
  '/api/donation',
  '/api/developer',
  '/api/admin',
  '/api/missions',
  '/api/games',
  '/api/profile',
  '/api/portal-games',
  '/api/leaderboard',
  '/api/community',
  '/api/dm',
];

export function resolveApiUrl(path: string): { url: string; isDecoupled: boolean } {
  if (/^https?:\/\//i.test(path)) {
    return { url: path, isDecoupled: path.startsWith(API_BASE_URL) };
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (normalizedPath === '/api/portal-games' || normalizedPath.startsWith('/api/portal-games?')) {
    const suffix = normalizedPath.slice('/api/portal-games'.length);
    return { url: `${API_BASE_URL}/games${suffix}`, isDecoupled: true };
  }

  const matched = DECOUPLED_PREFIXES.some(
    (prefix) =>
      normalizedPath === prefix ||
      normalizedPath.startsWith(`${prefix}/`) ||
      normalizedPath.startsWith(`${prefix}?`)
  );

  if (matched) {
    const backendPath = normalizedPath.replace(/^\/api(?=\/|$|\?)/, '') || '/';
    return { url: `${API_BASE_URL}${backendPath}`, isDecoupled: true };
  }

  return { url: normalizedPath, isDecoupled: false };
}

export async function apiFetch<T = unknown>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const { url } = resolveApiUrl(path);
  const headers = new Headers(init.headers || {});

  if (
    init.body &&
    typeof init.body === 'string' &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  if (!headers.has('Authorization') && typeof window !== 'undefined') {
    try {
      const sb = getSupabaseBrowser();
      const {
        data: { session },
      } = await sb.auth.getSession();
      if (session?.access_token) {
        headers.set('Authorization', `Bearer ${session.access_token}`);
      }
    } catch {
      // Abaikan jika sesi belum tersedia
    }
  }

  const response = await fetch(url, {
    ...init,
    headers,
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errMessage =
      (payload && typeof payload === 'object' && ('error' in payload || 'message' in payload)
        ? String((payload as { error?: string; message?: string }).error || (payload as { message?: string }).message)
        : '') || `Request gagal (${response.status})`;
    throw new Error(errMessage);
  }

  return payload as T;
}
