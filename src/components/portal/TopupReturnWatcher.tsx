'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Info, X } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { getSupabaseBrowser } from '@/lib/supabaseBrowser';
import { isOrderSyncInFlight, runExclusiveOrderSync } from '@/lib/syncLock';

const PENDING_TOPUP_KEY = 'nalarplay_pending_topup_order';
const PENDING_DONATION_KEY = 'nalarplay_pending_donation_order';

interface TopupReturnWatcherProps {
  showToast: (msg: string) => void;
  onWalletSync?: (wallet: { diamonds?: number; coins?: number }) => void;
}

export default function TopupReturnWatcher({
  showToast,
  onWalletSync,
}: TopupReturnWatcherProps) {
  const topupInFlightRef = useRef(false);
  const topupErrorCountRef = useRef(0);
  const donationInFlightRef = useRef(false);
  const donationErrorCountRef = useRef(0);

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
      if (typeof window === 'undefined' || topupInFlightRef.current) return;
      if (!notifyWhenPending && topupErrorCountRef.current >= 2) return;

      const targetOrderId =
        explicitOrderId || window.localStorage.getItem(PENDING_TOPUP_KEY) || '';
      if (!targetOrderId || isOrderSyncInFlight(targetOrderId)) return;

      try {
        const sb = getSupabaseBrowser();
        const {
          data: { session },
        } = await sb.auth.getSession();
        if (!session?.access_token) return;
      } catch {
        return;
      }

      topupInFlightRef.current = true;
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 10000);

      try {
        const res = await runExclusiveOrderSync(
          targetOrderId,
          () =>
            apiFetch<{
              ok: boolean;
              orderId: string;
              status: string;
              creditedDiamonds?: number;
              wallet?: { diamonds?: number; coins?: number };
            }>('/api/topup/sync', {
              method: 'POST',
              body: JSON.stringify({ orderId: targetOrderId }),
              signal: controller.signal,
            }),
          notifyWhenPending ? 0 : 3500
        );

        if (!res) return;
        topupErrorCountRef.current = 0;

        if (res.status === 'paid') {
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
            `Memverifikasi pembayaran top-up (${res.status || 'pending'})...`,
            'info'
          );
        }
      } catch {
        topupErrorCountRef.current += 1;
      } finally {
        window.clearTimeout(timeoutId);
        topupInFlightRef.current = false;
      }
    },
    [applyWalletUpdate, displayBanner]
  );

  const checkPendingDonation = useCallback(
    async (explicitOrderId?: string, notifyWhenPending = false) => {
      if (typeof window === 'undefined' || donationInFlightRef.current) return;
      if (!notifyWhenPending && donationErrorCountRef.current >= 2) return;

      const targetOrderId =
        explicitOrderId || window.localStorage.getItem(PENDING_DONATION_KEY) || '';
      if (!targetOrderId || isOrderSyncInFlight(targetOrderId)) return;

      donationInFlightRef.current = true;
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 10000);

      try {
        const res = await runExclusiveOrderSync(
          targetOrderId,
          () =>
            apiFetch<{
              ok: boolean;
              orderId: string;
              status: string;
              amountIdr?: number;
              bonusDiamonds?: number;
              config?: {
                currentAmount?: number;
                targetAmount?: number;
                supporterCount?: number;
                percentage?: number;
              };
              wallet?: { diamonds?: number; coins?: number };
            }>('/api/donation/sync', {
              method: 'POST',
              body: JSON.stringify({ orderId: targetOrderId }),
              signal: controller.signal,
            }),
          notifyWhenPending ? 0 : 3500
        );

        if (!res) return;
        donationErrorCountRef.current = 0;

        if (res.status === 'paid') {
          window.localStorage.removeItem(PENDING_DONATION_KEY);

          const nextDiamonds =
            typeof res.wallet?.diamonds === 'number' ? res.wallet.diamonds : undefined;
          const nextCoins =
            typeof res.wallet?.coins === 'number' ? res.wallet.coins : undefined;
          const bonus =
            typeof res.bonusDiamonds === 'number' && res.bonusDiamonds > 0
              ? res.bonusDiamonds
              : 0;

          if (typeof nextDiamonds === 'number' || typeof nextCoins === 'number') {
            applyWalletUpdate(nextDiamonds, nextCoins);
          }

          const toastMsg =
            bonus > 0
              ? `Terima kasih atas donasi server! Bonus +${bonus.toLocaleString('id-ID')} Berlian telah ditambahkan.`
              : 'Terima kasih! Donasi biaya server telah terkonfirmasi.';

          window.dispatchEvent(
            new CustomEvent('nalarplay:donation-paid', {
              detail: {
                orderId: targetOrderId,
                amountIdr: res.amountIdr,
                bonusDiamonds: bonus,
                config: res.config,
                wallet: res.wallet,
                message: toastMsg,
              },
            })
          );

          window.dispatchEvent(
            new CustomEvent('nalarplay:push-notification', {
              detail: {
                title: 'Donasi Biaya Server Diterima',
                body: toastMsg,
                category: 'system',
              },
            })
          );

          displayBanner(toastMsg, 'success');
        } else if (notifyWhenPending) {
          displayBanner(
            `Memverifikasi donasi server (${res.status || 'pending'})...`,
            'info'
          );
        }
      } catch {
        donationErrorCountRef.current += 1;
      } finally {
        window.clearTimeout(timeoutId);
        donationInFlightRef.current = false;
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
    window.addEventListener('nalarplay:donation-paid', onGlobalToast);
    window.addEventListener('nalarplay:show-banner-toast', onGlobalToast);

    const params = new URLSearchParams(window.location.search);
    const topupState = params.get('topup');
    const donationState = params.get('donation');
    const urlOrderId = params.get('order_id') || '';

    const isDonationUrl =
      donationState === 'finish' || urlOrderId.startsWith('NP-DON-');
    const isTopupUrl =
      topupState === 'finish' || urlOrderId.startsWith('NP-MID-');

    if (urlOrderId) {
      if (isDonationUrl) {
        window.localStorage.setItem(PENDING_DONATION_KEY, urlOrderId);
      } else {
        window.localStorage.setItem(PENDING_TOPUP_KEY, urlOrderId);
      }
    }

    const storedTopupId = window.localStorage.getItem(PENDING_TOPUP_KEY) || '';
    const storedDonationId = window.localStorage.getItem(PENDING_DONATION_KEY) || '';

    if (isTopupUrl || isDonationUrl || urlOrderId) {
      if (isDonationUrl) {
        void checkPendingDonation(urlOrderId || storedDonationId, true);
      } else {
        void checkPendingTopup(urlOrderId || storedTopupId, true);
      }

      params.delete('topup');
      params.delete('donation');
      params.delete('order_id');
      params.delete('status_code');
      params.delete('transaction_status');
      const cleanQs = params.toString();
      const nextUrl = window.location.pathname + (cleanQs ? `?${cleanQs}` : '');
      window.history.replaceState({}, '', nextUrl);
    } else {
      if (storedTopupId) void checkPendingTopup(storedTopupId, false);
      if (storedDonationId) void checkPendingDonation(storedDonationId, false);
    }

    const onResumePage = () => {
      if (document.visibilityState === 'hidden') return;
      topupErrorCountRef.current = 0;
      donationErrorCountRef.current = 0;
      const activeTopup = window.localStorage.getItem(PENDING_TOPUP_KEY) || '';
      const activeDonation = window.localStorage.getItem(PENDING_DONATION_KEY) || '';
      if (activeTopup) void checkPendingTopup(activeTopup, false);
      if (activeDonation) void checkPendingDonation(activeDonation, false);
    };

    window.addEventListener('focus', onResumePage);
    window.addEventListener('pageshow', onResumePage);
    document.addEventListener('visibilitychange', onResumePage);

    const sb = getSupabaseBrowser();
    const {
      data: { subscription },
    } = sb.auth.onAuthStateChange((_event, session) => {
      if (session?.access_token) {
        const activeTopup = window.localStorage.getItem(PENDING_TOPUP_KEY) || '';
        const activeDonation = window.localStorage.getItem(PENDING_DONATION_KEY) || '';
        if (activeTopup) void checkPendingTopup(activeTopup, false);
        if (activeDonation) void checkPendingDonation(activeDonation, false);
      }
    });

    const bgPoller = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      const activeTopup = window.localStorage.getItem(PENDING_TOPUP_KEY) || '';
      const activeDonation = window.localStorage.getItem(PENDING_DONATION_KEY) || '';
      if (activeTopup) void checkPendingTopup(activeTopup, false);
      if (activeDonation) void checkPendingDonation(activeDonation, false);
    }, 5000);

    return () => {
      window.removeEventListener('nalarplay:topup-paid', onGlobalToast);
      window.removeEventListener('nalarplay:donation-paid', onGlobalToast);
      window.removeEventListener('nalarplay:show-banner-toast', onGlobalToast);
      window.removeEventListener('focus', onResumePage);
      window.removeEventListener('pageshow', onResumePage);
      document.removeEventListener('visibilitychange', onResumePage);
      subscription.unsubscribe();
      window.clearInterval(bgPoller);
    };
  }, [applyWalletUpdate, checkPendingDonation, checkPendingTopup]);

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
