'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getSupabaseBrowser } from '@/lib/supabaseBrowser';
import type { PortalNotificationItem } from './PortalV2Tabs';

export interface PushNotificationPayload {
  title: string;
  body: string;
  category?: 'topup' | 'game' | 'reward' | 'promo' | 'system';
}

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

function localNotifKey(uid: string) {
  return `nalarplay_local_notifications_${uid}`;
}

function readIdsKey(uid: string) {
  return `nalarplay_read_notif_ids_${uid}`;
}

function sanitizeNotifCopy(text: string): string {
  return text
    .replace(/pembayaran\s+midtrans/gi, 'Pembayaran')
    .replace(/\bmidtrans\b/gi, 'QRIS');
}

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

function getReadIds(uid: string): Set<string> {
  if (typeof window === 'undefined' || !uid) return new Set();
  try {
    const raw = window.localStorage.getItem(readIdsKey(uid));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function saveReadIds(uid: string, ids: Set<string>) {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(readIdsKey(uid), JSON.stringify(Array.from(ids).slice(-100)));
  } catch {
    // Abaikan quota error
  }
}

function getLocalCachedNotifications(uid: string): PortalNotificationItem[] {
  if (typeof window === 'undefined' || !uid) return [];
  try {
    const raw = window.localStorage.getItem(localNotifKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PortalNotificationItem[]) : [];
  } catch {
    return [];
  }
}

function saveLocalCachedNotifications(uid: string, items: PortalNotificationItem[]) {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(localNotifKey(uid), JSON.stringify(items.slice(0, 25)));
  } catch {
    // Abaikan quota error
  }
}

export function usePortalNotifications() {
  const activeUserIdRef = useRef<string>('');
  const [notifications, setNotifications] = useState<PortalNotificationItem[]>(DEFAULT_ANNOUNCEMENTS);

  const loadNotifications = useCallback(async (overrideUid?: string) => {
    try {
      const sb = getSupabaseBrowser();
      let uid = overrideUid || '';
      if (!uid) {
        const {
          data: { user },
        } = await sb.auth.getUser();
        uid = user?.id || '';
      }

      if (!uid) {
        activeUserIdRef.current = '';
        setNotifications(DEFAULT_ANNOUNCEMENTS);
        return;
      }

      activeUserIdRef.current = uid;
      const readSet = getReadIds(uid);
      const localItems = getLocalCachedNotifications(uid);

      const { data: rows, error } = await sb
        .from('portal_notifications')
        .select('id, title, body, is_read, created_at')
        .eq('user_id', uid)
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
          title: sanitizeNotifCopy(String(row.title || 'Notifikasi NalarPlay')),
          body: sanitizeNotifCopy(String(row.body || '')),
          time: formatRelativeTime(row.created_at ? String(row.created_at) : null),
          unread: !Boolean(row.is_read) && !readSet.has(id),
        };
      });

      const merged = [...cloudMapped, ...DEFAULT_ANNOUNCEMENTS];
      const deduped = new Map<string, PortalNotificationItem>();
      for (const item of merged) {
        if (!deduped.has(item.id)) {
          deduped.set(item.id, {
            ...item,
            unread: item.unread && !readSet.has(item.id),
          });
        }
      }
      setNotifications(Array.from(deduped.values()));
    } catch {
      setNotifications(DEFAULT_ANNOUNCEMENTS);
    }
  }, []);

  const pushNotification = useCallback(async (payload: PushNotificationPayload) => {
    const sb = getSupabaseBrowser();
    let uid = activeUserIdRef.current;
    if (!uid) {
      const {
        data: { user },
      } = await sb.auth.getUser();
      uid = user?.id || '';
      activeUserIdRef.current = uid;
    }

    const tempId = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newItem: PortalNotificationItem = {
      id: tempId,
      title: sanitizeNotifCopy(payload.title),
      body: sanitizeNotifCopy(payload.body),
      time: 'Baru saja',
      unread: true,
    };

    setNotifications((prev) => {
      const next = [newItem, ...prev].slice(0, 30);
      if (uid) saveLocalCachedNotifications(uid, next);
      return next;
    });

    if (!uid) return;

    try {
      const { data: inserted } = await sb
        .from('portal_notifications')
        .insert({
          user_id: uid,
          title: sanitizeNotifCopy(payload.title),
          body: sanitizeNotifCopy(payload.body),
          category: payload.category || 'system',
          is_read: false,
        })
        .select('id')
        .maybeSingle();

      if (inserted?.id) {
        const realId = String(inserted.id);
        setNotifications((prev) => {
          const next = prev.map((n) => (n.id === tempId ? { ...n, id: realId } : n));
          saveLocalCachedNotifications(uid, next);
          return next;
        });
      }
    } catch {
      // Tetap aman tersimpan di cache lokal per user_id
    }
  }, []);

  const markAllRead = useCallback(async () => {
    const uid = activeUserIdRef.current;
    const readSet = uid ? getReadIds(uid) : new Set<string>();

    setNotifications((prev) => {
      for (const item of prev) readSet.add(item.id);
      if (uid) saveReadIds(uid, readSet);
      const next = prev.map((n) => ({ ...n, unread: false }));
      if (uid) saveLocalCachedNotifications(uid, next);
      return next;
    });

    if (!uid) return;

    try {
      const sb = getSupabaseBrowser();
      await sb
        .from('portal_notifications')
        .update({ is_read: true })
        .eq('user_id', uid)
        .eq('is_read', false);
    } catch {
      // Abaikan jika offline
    }
  }, []);

  useEffect(() => {
    // Hapus cache lama yang tidak terikat user_id agar tidak bocor antar akun
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem('nalarplay_local_notifications');
        window.localStorage.removeItem('nalarplay_read_notif_ids');
      } catch {}
    }

    void loadNotifications();

    const sb = getSupabaseBrowser();
    const { data: authSub } = sb.auth.onAuthStateChange((_event, session) => {
      const nextUid = session?.user?.id || '';
      if (nextUid !== activeUserIdRef.current) {
        setNotifications(DEFAULT_ANNOUNCEMENTS);
        void loadNotifications(nextUid);
      }
    });

    const onExternalPush = (ev: Event) => {
      const detail = (ev as CustomEvent<PushNotificationPayload>).detail;
      if (detail?.title && detail?.body) {
        void pushNotification(detail);
      }
    };

    window.addEventListener('nalarplay:push-notification', onExternalPush);
    return () => {
      authSub.subscription.unsubscribe();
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
