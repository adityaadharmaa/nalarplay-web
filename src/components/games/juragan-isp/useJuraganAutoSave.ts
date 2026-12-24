'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch, resolveApiUrl } from '@/lib/apiClient';

export type AutoSaveStatus = 'saved' | 'saving' | 'dirty' | 'local_only';

export interface SaveEnvelope<T> {
  version: number;
  updatedAt: number;
  saveData: T;
}

function getSyncSupabaseToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith('sb-') && k.endsWith('-auth-token')) {
        const raw = window.localStorage.getItem(k);
        if (!raw) continue;
        const parsed = JSON.parse(raw) as { access_token?: string };
        if (parsed?.access_token) return parsed.access_token;
      }
    }
  } catch {
    /* abaikan */
  }
  return null;
}

export function writeLocalEnvelope<T>(localKey: string, state: T, updatedAt = Date.now()): number {
  if (typeof window === 'undefined') return updatedAt;
  try {
    const envelope: SaveEnvelope<T> = {
      version: 4,
      updatedAt,
      saveData: state,
    };
    window.localStorage.setItem(localKey, JSON.stringify(envelope));
  } catch {
    /* abaikan kuota penuh */
  }
  return updatedAt;
}

export function readLocalEnvelope<T>(localKey: string): { updatedAt: number; state: T } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(localKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed && typeof parsed === 'object' && 'saveData' in parsed && parsed.saveData) {
      return {
        updatedAt: Number(parsed.updatedAt ?? 0),
        state: parsed.saveData as T,
      };
    }
    return {
      updatedAt: Number(parsed?.updatedAt ?? 1),
      state: parsed as unknown as T,
    };
  } catch {
    return null;
  }
}

export function useJuraganAutoSave<T extends { company: unknown; updatedAt?: number }>({
  slug,
  localKey,
  gameState,
  loading,
  debounceMs = 20000,
}: {
  slug: string;
  localKey: string;
  gameState: T;
  loading: boolean;
  debounceMs?: number;
}) {
  const [autoSaveStatus, setAutoSaveStatus] = useState<AutoSaveStatus>('saved');
  const latestRef = useRef<T>(gameState);
  const lastSyncedUpdatedAtRef = useRef<number>(gameState.updatedAt ?? 0);
  const inFlightRef = useRef<boolean>(false);

  latestRef.current = gameState;

  useEffect(() => {
    if (loading || !gameState.company) return;
    const ts = gameState.updatedAt ?? Date.now();
    if (ts > lastSyncedUpdatedAtRef.current) {
      setAutoSaveStatus('dirty');
    }
  }, [gameState, loading]);

  const flushToCloud = useCallback(
    async (isExiting = false) => {
      const current = latestRef.current;
      if (!current?.company) return false;

      const currentTs = current.updatedAt ?? Date.now();
      writeLocalEnvelope(localKey, current, currentTs);

      if (!isExiting && inFlightRef.current) return false;
      if (!isExiting) {
        inFlightRef.current = true;
        setAutoSaveStatus('saving');
      }

      const payload = {
        saveData: {
          ...current,
          updatedAt: currentTs,
        },
        updatedAt: currentTs,
      };

      try {
        if (isExiting) {
          const token = getSyncSupabaseToken();
          const resolved = resolveApiUrl(`/api/games/${slug}/save`);
          const bodyStr = JSON.stringify(payload);
          const canKeepAlive = new Blob([bodyStr]).size < 62000;
          await fetch(resolved.url, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: bodyStr,
            keepalive: canKeepAlive,
          });
          lastSyncedUpdatedAtRef.current = currentTs;
          return true;
        }

        await apiFetch(`/api/games/${slug}/save`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        lastSyncedUpdatedAtRef.current = currentTs;
        setAutoSaveStatus('saved');
        return true;
      } catch {
        if (!isExiting) setAutoSaveStatus('local_only');
        return false;
      } finally {
        if (!isExiting) inFlightRef.current = false;
      }
    },
    [localKey, slug],
  );

  // Auto-sync periodik ke cloud tiap 20 detik
  useEffect(() => {
    if (loading || !gameState.company) return;
    const interval = setInterval(() => {
      const curTs = latestRef.current?.updatedAt ?? 0;
      if (curTs > lastSyncedUpdatedAtRef.current) {
        void flushToCloud(false);
      }
    }, debounceMs);
    return () => clearInterval(interval);
  }, [loading, gameState.company, debounceMs, flushToCloud]);

  // Flush instan saat pemain menutup tab / pindah aplikasi di HP
  useEffect(() => {
    if (loading) return;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void flushToCloud(true);
      }
    };
    const onPageHide = () => {
      void flushToCloud(true);
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [loading, flushToCloud]);

  const forceSaveNow = useCallback(() => flushToCloud(false), [flushToCloud]);
  const markSyncedTimestamp = useCallback((ts: number) => {
    lastSyncedUpdatedAtRef.current = Math.max(lastSyncedUpdatedAtRef.current, ts);
    setAutoSaveStatus('saved');
  }, []);

  return {
    autoSaveStatus,
    forceSaveNow,
    markSyncedTimestamp,
  };
}
