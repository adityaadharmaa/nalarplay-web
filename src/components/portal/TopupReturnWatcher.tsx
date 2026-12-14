'use client';

import { useCallback, useEffect, useRef } from 'react';
import { apiFetch } from '@/lib/apiClient';

const PENDING_TOPUP_KEY = 'nalarplay_pending_topup_order';

interface TopupReturnWatcherProps {
  showToast: (msg: string) => void;
}

export default function TopupReturnWatcher({ showToast }: TopupReturnWatcherProps) {
  const inFlightRef = useRef(false);

  const checkPendingTopup = useCallback(
    async (explicitOrderId?: string, notifyWhenPending = false) => {
      if (typeof window === 'undefined' || inFlightRef.current) return;

      const targetOrderId =
        explicitOrderId || window.localStorage.getItem(PENDING_TOPUP_KEY) || '';
      if (!targetOrderId) return;

      inFlightRef.current = true;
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

          if (typeof nextDiamonds === 'number') {
            window.localStorage.setItem('nalarplay_diamonds', String(nextDiamonds));
          }

          window.dispatchEvent(
            new CustomEvent('nalarplay:wallet-updated', {
              detail: {
                diamonds: nextDiamonds,
                coins: nextCoins,
              },
            })
          );

          const toastMsg =
            typeof nextDiamonds === 'number'
              ? `Top-Up berhasil${credited > 0 ? ` (+${credited.toLocaleString('id-ID')} Berlian)` : ''}! Saldo sekarang ${nextDiamonds.toLocaleString('id-ID')} Berlian.`
              : 'Pembayaran berhasil! Saldo Berlian telah ditambahkan.';

          window.dispatchEvent(
            new CustomEvent('nalarplay:push-notification', {
              detail: {
                title: 'Top-Up Berlian Berhasil',
                body: toastMsg,
                category: 'topup',
              },
            })
          );

          showToast(toastMsg);
        } else if (notifyWhenPending) {
          showToast(`Status pembayaran: ${res?.status || 'menunggu konfirmasi'}`);
        }
      } catch {
        // Abaikan error jaringan sementara saat auto-sync latar belakang
      } finally {
        inFlightRef.current = false;
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;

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

    const onVisibleOrFocus = () => {
      if (document.visibilityState === 'hidden') return;
      const activeOrder = window.localStorage.getItem(PENDING_TOPUP_KEY) || '';
      if (activeOrder) {
        void checkPendingTopup(activeOrder, false);
      }
    };

    window.addEventListener('focus', onVisibleOrFocus);
    document.addEventListener('visibilitychange', onVisibleOrFocus);
    return () => {
      window.removeEventListener('focus', onVisibleOrFocus);
      document.removeEventListener('visibilitychange', onVisibleOrFocus);
    };
  }, [checkPendingTopup]);

  return null;
}
