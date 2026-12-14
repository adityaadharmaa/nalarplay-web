'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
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
  const [bannerToast, setBannerToast] = useState<string | null>(null);

  const triggerGlobalToast = useCallback(
    (msg: string) => {
      setBannerToast(msg);
      try {
        showToast(msg);
      } catch {
        // Fallback jika parent toast belum siap
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (!bannerToast) return;
    const t = window.setTimeout(() => setBannerToast(null), 6500);
    return () => window.clearTimeout(t);
  }, [bannerToast]);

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

      const targetOrderId =
        explicitOrderId || window.localStorage.getItem(PENDING_TOPUP_KEY) || '';
      if (!targetOrderId) return;

      // Pastikan token Supabase siap sebelum memanggil /topup/sync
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

          triggerGlobalToast(toastMsg);
        } else if (notifyWhenPending) {
          triggerGlobalToast(`Status pembayaran: ${res?.status || 'menunggu konfirmasi'}`);
        }
      } catch {
        // Akan dicoba ulang otomatis oleh listener fokus / poller berikutnya
      } finally {
        window.clearTimeout(timeoutId);
        inFlightRef.current = false;
      }
    },
    [applyWalletUpdate, triggerGlobalToast]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const onPaidFromChild = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          message?: string;
          wallet?: { diamonds?: number; coins?: number };
        }>
      ).detail;
      if (detail?.wallet) {
        applyWalletUpdate(detail.wallet.diamonds, detail.wallet.coins);
      }
      if (detail?.message) {
        setBannerToast(detail.message);
      }
    };
    window.addEventListener('nalarplay:topup-paid', onPaidFromChild);

    const params = new URLSearchParams(window.location.search);
    const topupState = params.get('topup');
    const urlOrderId = params.get('order_id') || '';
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
    }, 3000);

    return () => {
      window.removeEventListener('nalarplay:topup-paid', onPaidFromChild);
      window.removeEventListener('focus', onResumePage);
      window.removeEventListener('pageshow', onResumePage);
      document.removeEventListener('visibilitychange', onResumePage);
      subscription.unsubscribe();
      window.clearInterval(bgPoller);
    };
  }, [applyWalletUpdate, checkPendingTopup]);

  if (!bannerToast) return null;

  return (
    <div className="fixed top-4 left-1/2 z-[9999] w-[92%] max-w-[430px] -translate-x-1/2">
      <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-[#64F7B8]/60 bg-[#072227]/95 px-4 py-3 text-xs font-bold text-white shadow-[0_12px_32px_rgba(0,0,0,0.75)] backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#64F7B8]" />
          <span className="leading-snug">{bannerToast}</span>
        </div>
        <button
          type="button"
          onClick={() => setBannerToast(null)}
          className="rounded-lg bg-white/10 p-1 text-zinc-300 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
