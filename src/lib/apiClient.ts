import { getSupabaseBrowser } from '@/lib/supabaseBrowser';

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL || 'https://api.nalarplay.tech'
).replace(/\/$/, '');

/**
 * Daftar prefix route yang sudah aktif di api.nalarplay.tech.
 * Tambahkan prefix di sini (misal: '/topup', '/donation', '/developer')
 * saat endpoint-nya selesai dibuat di backend Hono.
 */
const MIGRATED_PREFIXES: string[] = ['/topup', '/wallet'];

/**
 * Set true jika route di Hono tidak memakai awalan '/api'
 * (misal '/api/topup|/api/donation|/api/developer/create' di frontend -> 'https://api.nalarplay.tech/topup/create')
 */
const STRIP_API_PREFIX = true;

export function resolveApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  const withoutApi = normalized.replace(/^\/api(?=\/|$)/, '') || '/';

  const isMigrated = MIGRATED_PREFIXES.some(
    (prefix) => withoutApi === prefix || withoutApi.startsWith(`${prefix}/`)
  );

  if (!isMigrated) {
    return normalized;
  }

  const targetPath = STRIP_API_PREFIX ? withoutApi : normalized;
  return `${API_BASE_URL}${targetPath}`;
}

export async function apiFetch<T = unknown>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const url = resolveApiUrl(path);
  const headers = new Headers(init.headers || {});

  if (!headers.has('Content-Type') && init.body && !(init.body instanceof FormData)) {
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
      // Lanjutkan tanpa token jika sesi tamu/publik
    }
  }

  const res = await fetch(url, {
    ...init,
    headers,
  });

  const data = (await res.json().catch(() => ({}))) as T & {
    ok?: boolean;
    error?: string;
    message?: string;
  };

  if (!res.ok || data?.ok === false) {
    throw new Error(data?.error || data?.message || `Request gagal (HTTP ${res.status})`);
  }

  return data;
}
