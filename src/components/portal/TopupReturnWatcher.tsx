'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Info, X } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { getSupabaseBrowser } from '@/lib/supabaseBrowser';

const PENDING_TOPUP_KEY = 'nalarplay_pending_topup_order';

interface TopupReturnWatcherProps {
  showToast: (msg: string) => void;
  onWalletSync?: (wallet: { diamonds?: number; coins?: number }) => void;
}

export default function TopupReturnWatcher({
  showToast,
  onWalletSync,
}: TopupReturnWatcherProps) {
  const inFlightRef = useRef(false);
  const errorCountRef = useRef(0);
  const [banner, setBanner] = useState<{ text: string; tone: 'success' | 'info' } | null>(null);

  const displayBanner = useCallback(
    (text: string, tone: 'success' | 'info' = 'success') => {
      setBanner({ text, tone });
      try {
        showToast(text);
      } catch {
        // Fallback jika parent toast belum siap
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (!banner) return;
    const t = window.setTimeout(() => setBanner(null), 6500);
    return () => window.clearTimeout(t);
  }, [banner]);

  const applyWalletUpdate = useCallback(
    (diamonds?: number, coins?: number) => {
      if (typeof window === 'undefined') return;
      if (typeof diamonds === 'number') {
        window.localStorage.setItem('nalarplay_diamonds', String(diamonds));
      }
      if (onWalletSync) {
        onWalletSync({ diamonds, coins });
      }
      window.dispatchEvent(
        new CustomEvent('nalarplay:wallet-updated', {
          detail: { diamonds, coins },
        })
      );
    },
    [onWalletSync]
  );

  const checkPendingTopup = useCallback(
    async (explicitOrderId?: string, notifyWhenPending = false) => {
      if (typeof window === 'undefined' || inFlightRef.current) return;
      if (!notifyWhenPending && errorCountRef.current >= 2) return;

      const targetOrderId =
        explicitOrderId || window.localStorage.getItem(PENDING_TOPUP_KEY) || '';
      if (!targetOrderId) return;

      try {
        const sb = getSupabaseBrowser();
        const {
          data: { session },
        } = await sb.auth.getSession();
        if (!session?.access_token) return;
      } catch {
        return;
      }

      inFlightRef.current = true;
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 10000);

      try {
        const res = await apiFetch<{
          ok: boolean;
          orderId: string;
          status: string;
          creditedDiamonds?: number;
          wallet?: { diamonds?: number; coins?: number };
        }>('/api/topup/sync', {
          method: 'POST',
          body: JSON.stringify({ orderId: targetOrderId }),
          signal: controller.signal,
        });

        errorCountRef.current = 0;
        if (res?.status === 'paid') {
          window.localStorage.removeItem(PENDING_TOPUP_KEY);

          const nextDiamonds =
            typeof res.wallet?.diamonds === 'number' ? res.wallet.diamonds : undefined;
          const nextCoins =
            typeof res.wallet?.coins === 'number' ? res.wallet.coins : undefined;
          const credited =
            typeof res.creditedDiamonds === 'number' && res.creditedDiamonds > 0
              ? res.creditedDiamonds
              : 0;

          applyWalletUpdate(nextDiamonds, nextCoins);

          const toastMsg =
            typeof nextDiamonds === 'number'
              ? `Top-Up berhasil${credited > 0 ? ` (+${credited.toLocaleString('id-ID')} Berlian)` : ''}! Saldo sekarang ${nextDiamonds.toLocaleString('id-ID')} Berlian.`
              : 'Pembayaran berhasil! Saldo Berlian telah ditambahkan.';

          window.dispatchEvent(
            new CustomEvent('nalarplay:topup-paid', {
              detail: {
                orderId: targetOrderId,
                creditedDiamonds: credited,
                wallet: res.wallet,
                message: toastMsg,
              },
            })
          );

          window.dispatchEvent(
            new CustomEvent('nalarplay:push-notification', {
              detail: {
                title: 'Top-Up Berlian Berhasil',
                body: toastMsg,
                category: 'topup',
              },
            })
          );

          displayBanner(toastMsg, 'success');
        } else if (notifyWhenPending) {
          displayBanner(
            `Memverifikasi pembayaran (${res?.status || 'pending'})...`,
            'info'
          );
        }
      } catch {
        errorCountRef.current += 1;
      } finally {
        window.clearTimeout(timeoutId);
        inFlightRef.current = false;
      }
    },
    [applyWalletUpdate, displayBanner]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const onGlobalToast = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          message?: string;
          tone?: 'success' | 'info';
          wallet?: { diamonds?: number; coins?: number };
        }>
      ).detail;
      if (detail?.wallet) {
        applyWalletUpdate(detail.wallet.diamonds, detail.wallet.coins);
      }
      if (detail?.message) {
        setBanner({ text: detail.message, tone: detail.tone || 'success' });
      }
    };

    window.addEventListener('nalarplay:topup-paid', onGlobalToast);
    window.addEventListener('nalarplay:show-banner-toast', onGlobalToast);

    const params = new URLSearchParams(window.location.search);
    const topupState = params.get('topup');
    const urlOrderId = params.get('order_id') || '';

    if (urlOrderId) {
      window.localStorage.setItem(PENDING_TOPUP_KEY, urlOrderId);
    }

    const storedOrderId = window.localStorage.getItem(PENDING_TOPUP_KEY) || '';

    if (topupState === 'finish' || urlOrderId) {
      void checkPendingTopup(urlOrderId || storedOrderId, true);
      params.delete('topup');
      params.delete('order_id');
      params.delete('status_code');
      params.delete('transaction_status');
      const cleanQs = params.toString();
      const nextUrl = window.location.pathname + (cleanQs ? `?${cleanQs}` : '');
      window.history.replaceState({}, '', nextUrl);
    } else if (storedOrderId) {
      void checkPendingTopup(storedOrderId, false);
    }

    const onResumePage = () => {
      if (document.visibilityState === 'hidden') return;
      errorCountRef.current = 0;
      const activeOrder = window.localStorage.getItem(PENDING_TOPUP_KEY) || '';
      if (activeOrder) {
        void checkPendingTopup(activeOrder, false);
      }
    };

    window.addEventListener('focus', onResumePage);
    window.addEventListener('pageshow', onResumePage);
    document.addEventListener('visibilitychange', onResumePage);

    const sb = getSupabaseBrowser();
    const {
      data: { subscription },
    } = sb.auth.onAuthStateChange((_event, session) => {
      if (session?.access_token) {
        const activeOrder = window.localStorage.getItem(PENDING_TOPUP_KEY) || '';
        if (activeOrder) {
          void checkPendingTopup(activeOrder, false);
        }
      }
    });

    const bgPoller = window.setInterval(() => {
      const activeOrder = window.localStorage.getItem(PENDING_TOPUP_KEY) || '';
      if (activeOrder) {
        void checkPendingTopup(activeOrder, false);
      }
    }, 2500);

    return () => {
      window.removeEventListener('nalarplay:topup-paid', onGlobalToast);
      window.removeEventListener('nalarplay:show-banner-toast', onGlobalToast);
      window.removeEventListener('focus', onResumePage);
      window.removeEventListener('pageshow', onResumePage);
      document.removeEventListener('visibilitychange', onResumePage);
      subscription.unsubscribe();
      window.clearInterval(bgPoller);
    };
  }, [applyWalletUpdate, checkPendingTopup]);

  if (!banner) return null;

  const isSuccess = banner.tone === 'success';

  return (
    <div className="fixed top-4 left-1/2 z-[9999] w-[92%] max-w-[430px] -translate-x-1/2">
      <div
        className={`flex items-center justify-between gap-2.5 rounded-2xl border px-4 py-3 text-xs font-bold text-white shadow-[0_12px_32px_rgba(0,0,0,0.8)] backdrop-blur-md ${
          isSuccess
            ? 'border-[#64F7B8]/70 bg-[#072227]/95'
            : 'border-amber-400/60 bg-[#1F1A09]/95'
        }`}
      >
        <div className="flex items-center gap-2.5">
          {isSuccess ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#64F7B8]" />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-amber-300" />
          )}
          <span className="leading-snug">{banner.text}</span>
        </div>
        <button
          type="button"
          onClick={() => setBanner(null)}
          className="rounded-lg bg-white/10 p-1 text-zinc-300 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
