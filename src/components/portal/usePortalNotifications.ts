'use client';

import { useCallback, useEffect, useState } from 'react';
import { getSupabaseBrowser } from '@/lib/supabaseBrowser';
import type { PortalNotificationItem } from './PortalV2Tabs';

export interface PushNotificationPayload {
  title: string;
  body: string;
  category?: 'topup' | 'game' | 'reward' | 'promo' | 'system';
}

const LOCAL_NOTIF_KEY = 'nalarplay_local_notifications';
const READ_IDS_KEY = 'nalarplay_read_notif_ids';

const DEFAULT_ANNOUNCEMENTS: PortalNotificationItem[] = [
  {
    id: 'welcome-v2',
    title: 'Selamat Datang di NalarPlay V2',
    body: 'Nikmati tampilan Cyber-Teal baru, tab Komunitas Kreator, dan Dompet Dual-Currency.',
    time: 'Info Sistem',
    unread: true,
  },
  {
    id: 'diamond-perks-v1',
    title: 'Fitur Eksklusif Berlian Aktif!',
    body: 'Gunakan Berlian di tab Akun game Juragan Ojol & Rental untuk Tarif Sultan +30%, Prioritas Order +35%, & Subsidi 75%.',
    time: 'Update Game',
    unread: true,
  },
];

function formatRelativeTime(iso?: string | null): string {
  if (!iso) return 'Baru saja';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return 'Baru saja';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Baru saja';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay === 1) return 'Kemarin';
  if (diffDay < 7) return `${diffDay} hari lalu`;
  return new Date(ts).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
}

function getReadIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(READ_IDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function saveReadIds(ids: Set<string>) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(READ_IDS_KEY, JSON.stringify(Array.from(ids).slice(-100)));
  } catch {
    // Abaikan quota error
  }
}

function getLocalCachedNotifications(): PortalNotificationItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_NOTIF_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PortalNotificationItem[]) : [];
  } catch {
    return [];
  }
}

function saveLocalCachedNotifications(items: PortalNotificationItem[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_NOTIF_KEY, JSON.stringify(items.slice(0, 25)));
  } catch {
    // Abaikan quota error
  }
}

export function usePortalNotifications() {
  const [notifications, setNotifications] = useState<PortalNotificationItem[]>(() => {
    const readSet = getReadIds();
    const cached = getLocalCachedNotifications();
    const base = cached.length > 0 ? cached : DEFAULT_ANNOUNCEMENTS;
    return base.map((item) => ({
      ...item,
      unread: item.unread && !readSet.has(item.id),
    }));
  });

  const loadNotifications = useCallback(async () => {
    const readSet = getReadIds();
    const localItems = getLocalCachedNotifications();

    try {
      const sb = getSupabaseBrowser();
      const {
        data: { user },
      } = await sb.auth.getUser();

      const { data: rows, error } = await sb
        .from('portal_notifications')
        .select('id, title, body, is_read, created_at')
        .order('created_at', { ascending: false })
        .limit(30);

      if (error || !Array.isArray(rows) || rows.length === 0) {
        const mergedFallback = [...localItems, ...DEFAULT_ANNOUNCEMENTS];
        const uniqueMap = new Map<string, PortalNotificationItem>();
        for (const item of mergedFallback) {
          if (!uniqueMap.has(item.id)) {
            uniqueMap.set(item.id, {
              ...item,
              unread: item.unread && !readSet.has(item.id),
            });
          }
        }
        setNotifications(Array.from(uniqueMap.values()));
        return;
      }

      const cloudMapped: PortalNotificationItem[] = rows.map((row) => {
        const id = String(row.id);
        return {
          id,
          title: String(row.title || 'Notifikasi NalarPlay'),
          body: String(row.body || ''),
          time: formatRelativeTime(row.created_at ? String(row.created_at) : null),
          unread: !Boolean(row.is_read) && !readSet.has(id),
        };
      });

      // Gabungkan jika ada log lokal yang belum masuk cloud
      const merged = user?.id ? cloudMapped : [...localItems, ...cloudMapped];
      const deduped = new Map<string, PortalNotificationItem>();
      for (const item of merged) {
        if (!deduped.has(item.id)) deduped.set(item.id, item);
      }
      setNotifications(Array.from(deduped.values()));
    } catch {
      const mergedFallback = [...localItems, ...DEFAULT_ANNOUNCEMENTS].map((item) => ({
        ...item,
        unread: item.unread && !readSet.has(item.id),
      }));
      setNotifications(mergedFallback);
    }
  }, []);

  const pushNotification = useCallback(async (payload: PushNotificationPayload) => {
    const tempId = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newItem: PortalNotificationItem = {
      id: tempId,
      title: payload.title,
      body: payload.body,
      time: 'Baru saja',
      unread: true,
    };

    setNotifications((prev) => {
      const next = [newItem, ...prev].slice(0, 30);
      saveLocalCachedNotifications(next);
      return next;
    });

    try {
      const sb = getSupabaseBrowser();
      const {
        data: { user },
      } = await sb.auth.getUser();
      if (!user?.id) return;

      const { data: inserted } = await sb
        .from('portal_notifications')
        .insert({
          user_id: user.id,
          title: payload.title,
          body: payload.body,
          category: payload.category || 'system',
          is_read: false,
        })
        .select('id')
        .maybeSingle();

      if (inserted?.id) {
        const realId = String(inserted.id);
        setNotifications((prev) => {
          const next = prev.map((n) => (n.id === tempId ? { ...n, id: realId } : n));
          saveLocalCachedNotifications(next);
          return next;
        });
      }
    } catch {
      // Tetap aman tersimpan di cache lokal jika tabel SQL belum dijalankan
    }
  }, []);

  const markAllRead = useCallback(async () => {
    const readSet = getReadIds();
    setNotifications((prev) => {
      for (const item of prev) readSet.add(item.id);
      saveReadIds(readSet);
      const next = prev.map((n) => ({ ...n, unread: false }));
      saveLocalCachedNotifications(next);
      return next;
    });

    try {
      const sb = getSupabaseBrowser();
      const {
        data: { user },
      } = await sb.auth.getUser();
      if (!user?.id) return;

      await sb
        .from('portal_notifications')
        .update({ is_read: true })
        .eq('user_id', user.id)
        .eq('is_read', false);
    } catch {
      // Abaikan jika offline
    }
  }, []);

  useEffect(() => {
    void loadNotifications();

    const onExternalPush = (ev: Event) => {
      const detail = (ev as CustomEvent<PushNotificationPayload>).detail;
      if (detail?.title && detail?.body) {
        void pushNotification(detail);
      }
    };

    window.addEventListener('nalarplay:push-notification', onExternalPush);
    return () => {
      window.removeEventListener('nalarplay:push-notification', onExternalPush);
    };
  }, [loadNotifications, pushNotification]);

  return {
    notifications,
    pushNotification,
    markAllRead,
    reloadNotifications: loadNotifications,
  };
}
