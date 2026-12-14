'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, ChevronRight, CreditCard, Diamond, RefreshCw, X } from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabaseBrowser';
import { apiFetch } from '@/lib/apiClient';
import { isOrderSyncInFlight, runExclusiveOrderSync } from '@/lib/syncLock';

export interface TopupPackageItem {
  id: string;
  coins?: number;
  bonus?: number;
  price?: string;
  tag?: string;
  name?: string;
  diamonds?: number;
  bonusDiamonds?: number;
  priceIdr?: number;
  badge?: string;
  popular?: boolean;
  isActive?: boolean;
}

interface NormalizedPackage {
  id: string;
  diamonds: number;
  bonusDiamonds: number;
  priceIdr: number;
  priceLabel: string;
  badgeLabel: string;
  popular: boolean;
}

interface TopupCreateOrder {
  orderId: string;
  packageId: string;
  packageName: string;
  diamonds: number;
  bonusDiamonds: number;
  totalDiamonds: number;
  amountIdr: number;
  status: string;
  checkoutMode: 'qris' | 'snap' | string;
  qrString?: string | null;
  qrUrl?: string | null;
  snapToken?: string | null;
  redirectUrl?: string | null;
  expiresAt?: string | null;
}

interface MidtransSnapInstance {
  pay?: (
    token: string,
    callbacks?: {
      onSuccess?: (result?: unknown) => void;
      onPending?: (result?: unknown) => void;
      onError?: (result?: unknown) => void;
      onClose?: () => void;
    }
  ) => void;
}

interface DompetTopupSectionProps {
  packages: TopupPackageItem[];
  showToast: (msg: string) => void;
}

const FALLBACK_PACKAGES: TopupPackageItem[] = [
  { id: 'pkg-50', name: '50 Berlian', diamonds: 50, bonusDiamonds: 0, priceIdr: 10000, badge: '50 Berlian' },
  { id: 'pkg-150', name: '140 Berlian', diamonds: 140, bonusDiamonds: 15, priceIdr: 25000, badge: '140 Berlian', popular: true },
  { id: 'pkg-400', name: '300 Berlian', diamonds: 300, bonusDiamonds: 60, priceIdr: 50000, badge: '300 Berlian' },
];

const PENDING_TOPUP_KEY = 'nalarplay_pending_topup_order';

function getSnapInstance(): MidtransSnapInstance | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { snap?: MidtransSnapInstance }).snap;
}

function ensureMidtransSnapLoaded(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (typeof getSnapInstance()?.pay === 'function') return Promise.resolve(true);

  const clientKey = (process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY || '').trim();
  if (!clientKey) return Promise.resolve(false);

  const isSandbox =
    clientKey.startsWith('SB-Mid-') ||
    process.env.NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION !== 'true';
  const scriptSrc = isSandbox
    ? 'https://app.sandbox.midtrans.com/snap/snap.js'
    : 'https://app.midtrans.com/snap/snap.js';

  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-nalarplay-midtrans-snap="true"]'
    );
    if (existing) {
      if (typeof getSnapInstance()?.pay === 'function') {
        resolve(true);
        return;
      }
      existing.addEventListener('load', () => resolve(typeof getSnapInstance()?.pay === 'function'), {
        once: true,
      });
      existing.addEventListener('error', () => resolve(false), { once: true });
      window.setTimeout(() => resolve(typeof getSnapInstance()?.pay === 'function'), 6000);
      return;
    }

    const script = document.createElement('script');
    script.src = scriptSrc;
    script.async = true;
    script.setAttribute('data-client-key', clientKey);
    script.setAttribute('data-nalarplay-midtrans-snap', 'true');
    script.onload = () => resolve(typeof getSnapInstance()?.pay === 'function');
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
    window.setTimeout(() => resolve(typeof getSnapInstance()?.pay === 'function'), 6000);
  });
}

function normalizePackages(rawList: TopupPackageItem[]): NormalizedPackage[] {
  return rawList
    .filter((item) => item && item.isActive !== false)
    .map((item, idx) => {
      const diamonds = Math.max(1, Math.round(Number(item.diamonds ?? item.coins ?? 50)));
      const bonusDiamonds = Math.max(0, Math.round(Number(item.bonusDiamonds ?? item.bonus ?? 0)));
      const parsedPrice =
        typeof item.priceIdr === 'number' && item.priceIdr > 0
          ? Math.round(item.priceIdr)
          : Number(String(item.price || '').replace(/[^0-9]/g, '')) || 10000;
      const priceLabel = `Rp${parsedPrice.toLocaleString('id-ID')}`;
      const badgeLabel =
        String(item.badge || item.name || item.tag || `${diamonds} Berlian`).trim() ||
        `${diamonds} Berlian`;
      return {
        id: String(item.id || `pkg-${idx + 1}`),
        diamonds,
        bonusDiamonds,
        priceIdr: parsedPrice,
        priceLabel,
        badgeLabel,
        popular: typeof item.popular === 'boolean' ? item.popular : idx === 1,
      };
    });
}

export default function DompetTopupSection({
  packages,
  showToast,
}: DompetTopupSectionProps) {
  const [expanded, setExpanded] = useState(true);
  const [remotePackages, setRemotePackages] = useState<TopupPackageItem[] | null>(null);
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [syncingOrder, setSyncingOrder] = useState(false);
  const [modalNotice, setModalNotice] = useState<string | null>(null);
  const silentLockRef = useRef(false);

  const [checkoutModal, setCheckoutModal] = useState<{
    title: string;
    amount: string;
    orderId: string;
    checkoutMode: string;
    snapToken?: string;
    payUrl?: string;
    qrUrl?: string;
  } | null>(null);

  const [successModal, setSuccessModal] = useState<{
    title: string;
    message: string;
    isError?: boolean;
  } | null>(null);

  useEffect(() => {
    void ensureMidtransSnapLoaded();
  }, []);

  useEffect(() => {
    let alive = true;
    apiFetch<{ ok: boolean; packages?: TopupPackageItem[] }>('/api/topup/packages', {
      cache: 'no-store',
    })
      .then((res) => {
        if (alive && Array.isArray(res?.packages) && res.packages.length > 0) {
          setRemotePackages(res.packages);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const broadcastLiveWallet = useCallback(
    async (explicitDiamonds?: number, explicitCoins?: number) => {
      if (typeof window === 'undefined') {
        return { diamonds: explicitDiamonds, coins: explicitCoins };
      }

      let finalDiamonds = explicitDiamonds;
      let finalCoins = explicitCoins;

      if (typeof finalDiamonds !== 'number') {
        try {
          const walletRes = await apiFetch<{
            ok: boolean;
            wallet?: { diamonds?: number; coins?: number; is_vip?: boolean };
          }>('/api/wallet', { cache: 'no-store' });

          if (typeof walletRes?.wallet?.diamonds === 'number') {
            finalDiamonds = walletRes.wallet.diamonds;
          }
          if (typeof walletRes?.wallet?.coins === 'number') {
            finalCoins = walletRes.wallet.coins;
          }
        } catch {
          // Abaikan jika sesi belum tersedia
        }
      }

      if (typeof finalDiamonds === 'number') {
        window.localStorage.setItem('nalarplay_diamonds', String(finalDiamonds));
      }

      window.dispatchEvent(
        new CustomEvent('nalarplay:wallet-updated', {
          detail: {
            diamonds: finalDiamonds,
            coins: finalCoins,
          },
        })
      );

      return { diamonds: finalDiamonds, coins: finalCoins };
    },
    []
  );

  const emitBannerToast = useCallback(
    (message: string, tone: 'success' | 'info' = 'success') => {
      showToast(message);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('nalarplay:show-banner-toast', {
            detail: { message, tone },
          })
        );
      }
    },
    [showToast]
  );

  const syncTopupStatus = useCallback(
    async (explicitOrderId?: string, silent = false) => {
      // Hanya cegah tumpang tindih antar polling diam-diam; klik manual selalu dieksekusi
      if (silent && silentLockRef.current) return;
      if (!silent && syncingOrder) return;

      const savedOrder =
        explicitOrderId ||
        checkoutModal?.orderId ||
        (typeof window !== 'undefined' ? window.localStorage.getItem(PENDING_TOPUP_KEY) || '' : '');

      if (savedOrder && isOrderSyncInFlight(savedOrder)) return;
      if (!savedOrder) {
        if (!silent) {
          setModalNotice('ID pesanan tidak ditemukan.');
        }
        return;
      }

      if (silent) {
        silentLockRef.current = true;
      } else {
        setSyncingOrder(true);
        setModalNotice(null);
      }

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 10000);

      try {
        const json = await runExclusiveOrderSync(
          savedOrder,
          () =>
            apiFetch<{
              ok: boolean;
              orderId: string;
              status: string;
              alreadyCredited?: boolean;
              creditedDiamonds?: number;
              wallet?: { diamonds?: number; coins?: number };
            }>('/api/topup/sync', {
              method: 'POST',
              body: JSON.stringify({ orderId: savedOrder }),
              signal: controller.signal,
            }),
          silent ? 3500 : 0
        );

        if (!json) return;

        if (json?.status === 'paid') {
          if (typeof window !== 'undefined') {
            window.localStorage.removeItem(PENDING_TOPUP_KEY);
          }

          const apiDiamonds =
            typeof json.wallet?.diamonds === 'number' ? json.wallet.diamonds : undefined;
          const apiCoins =
            typeof json.wallet?.coins === 'number' ? json.wallet.coins : undefined;

          const liveWallet = await broadcastLiveWallet(apiDiamonds, apiCoins);
          const nextDiamonds = liveWallet?.diamonds;
          const creditedAmt =
            typeof json.creditedDiamonds === 'number' && json.creditedDiamonds > 0
              ? json.creditedDiamonds
              : 0;

          const statusText =
            typeof nextDiamonds === 'number'
              ? `Pembayaran terkonfirmasi${creditedAmt > 0 ? ` (+${creditedAmt.toLocaleString('id-ID')} Berlian)` : ''}! Saldo aktifmu sekarang ${nextDiamonds.toLocaleString('id-ID')} Berlian.`
              : 'Pembayaran telah terkonfirmasi dan Berlian telah masuk ke akunmu.';

          setCheckoutModal(null);
          setModalNotice(null);

          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('nalarplay:topup-paid', {
                detail: {
                  orderId: savedOrder,
                  creditedDiamonds: creditedAmt,
                  wallet: { diamonds: nextDiamonds, coins: liveWallet?.coins },
                  message: statusText,
                },
              })
            );
            window.dispatchEvent(
              new CustomEvent('nalarplay:push-notification', {
                detail: {
                  title: 'Top-Up Berlian Berhasil',
                  body: statusText,
                  category: 'topup',
                },
              })
            );
          }

          emitBannerToast(statusText, 'success');
          setSuccessModal({
            title: 'Top-Up Berhasil!',
            message: statusText,
          });
        } else if (!silent) {
          const msg = `Status saat ini: "${json?.status || 'pending'}". Selesaikan pembayaran di Midtrans lalu ketuk Cek Status kembali.`;
          setModalNotice(msg);
          emitBannerToast(msg, 'info');
        }
      } catch (err) {
        if (!silent) {
          const errMsg =
            err instanceof Error && err.name === 'AbortError'
              ? 'Koneksi lambat, silakan ketuk Cek Status & Klaim lagi.'
              : err instanceof Error
                ? err.message
                : 'Gagal memeriksa status pembayaran.';
          setModalNotice(errMsg);
          emitBannerToast(errMsg, 'info');
        }
      } finally {
        window.clearTimeout(timeoutId);
        if (silent) {
          silentLockRef.current = false;
        } else {
          setSyncingOrder(false);
        }
      }
    },
    [broadcastLiveWallet, checkoutModal?.orderId, emitBannerToast, syncingOrder]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onTopupPaid = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          orderId?: string;
          message?: string;
        }>
      ).detail;
      setCheckoutModal(null);
      setModalNotice(null);
      setSyncingOrder(false);
      setSuccessModal({
        title: 'Top-Up Berhasil!',
        message:
          detail?.message ||
          'Pembayaran terkonfirmasi dan saldo Berlian berhasil ditambahkan ke akunmu!',
      });
    };
    window.addEventListener('nalarplay:topup-paid', onTopupPaid);
    return () => window.removeEventListener('nalarplay:topup-paid', onTopupPaid);
  }, []);

  const openSnapPopup = useCallback(
    async (snapToken?: string, payUrl?: string, orderId?: string) => {
      if (snapToken) {
        const ready = await ensureMidtransSnapLoaded();
        const snap = getSnapInstance();
        if (ready && typeof snap?.pay === 'function') {
          snap.pay(snapToken, {
            onSuccess: () => {
              if (orderId) void syncTopupStatus(orderId, false);
            },
            onPending: () => {
              setModalNotice('Pembayaran tertunda. Selesaikan transfer lalu ketuk Cek Status.');
              if (orderId) void syncTopupStatus(orderId, true);
            },
            onError: () => {
              setModalNotice('Pembayaran gagal atau dibatalkan.');
            },
            onClose: () => {
              if (orderId) void syncTopupStatus(orderId, true);
            },
          });
          return;
        }
      }

      if (payUrl && typeof window !== 'undefined') {
        window.location.assign(payUrl);
      }
    },
    [syncTopupStatus]
  );

  const startTopupCheckout = useCallback(
    async (pkgId: string, fallbackLabel: string, fallbackPriceLabel: string) => {
      if (creatingOrder) return;
      setCreatingOrder(true);
      setModalNotice(null);
      try {
        const sb = getSupabaseBrowser();
        const {
          data: { user },
        } = await sb.auth.getUser();
        if (!user?.id) {
          throw new Error('Sesi akun belum siap. Muat ulang halaman lalu coba kembali.');
        }

        const displayName =
          String(
            user.user_metadata?.full_name ||
              user.user_metadata?.name ||
              user.email?.split('@')[0] ||
              ''
          ).trim() || undefined;

        const res = await apiFetch<{
          ok: boolean;
          order: TopupCreateOrder;
          orderId?: string;
          checkoutMode?: string;
          snapToken?: string | null;
          redirectUrl?: string | null;
          paymentUrl?: string | null;
        }>('/api/topup/create', {
          method: 'POST',
          body: JSON.stringify({
            packageId: pkgId,
            customerName: displayName,
            customerEmail: user.email || undefined,
          }),
        });

        const order = res.order;
        const resolvedOrderId = order?.orderId || res.orderId || '';
        if (!resolvedOrderId) {
          throw new Error('Respons order dari server tidak valid.');
        }

        if (typeof window !== 'undefined') {
          window.localStorage.setItem(PENDING_TOPUP_KEY, resolvedOrderId);
        }

        const amountLabel =
          typeof order?.amountIdr === 'number' && order.amountIdr > 0
            ? `Rp${order.amountIdr.toLocaleString('id-ID')}`
            : fallbackPriceLabel;
        const titleLabel =
          order?.packageName ||
          (order?.totalDiamonds ? `${order.totalDiamonds} Berlian` : fallbackLabel);

        const resolvedMode = order?.checkoutMode || res.checkoutMode || 'snap';
        const resolvedSnapToken = order?.snapToken || res.snapToken || undefined;
        const resolvedPayUrl =
          order?.redirectUrl || res.redirectUrl || res.paymentUrl || undefined;
        const resolvedQrUrl = order?.qrUrl ? String(order.qrUrl) : undefined;

        setCheckoutModal({
          title: titleLabel,
          amount: amountLabel,
          orderId: resolvedOrderId,
          checkoutMode: resolvedMode,
          snapToken: resolvedSnapToken,
          payUrl: resolvedPayUrl,
          qrUrl: resolvedQrUrl,
        });

        if (resolvedMode === 'snap') {
          await openSnapPopup(resolvedSnapToken, resolvedPayUrl, resolvedOrderId);
        }
      } catch (e) {
        setSuccessModal({
          title: 'Terjadi Kendala',
          message: e instanceof Error ? e.message : 'Gagal membuat transaksi pembayaran.',
          isError: true,
        });
      } finally {
        setCreatingOrder(false);
      }
    },
    [creatingOrder, openSnapPopup]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onExternalCheckout = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          pkgId: string;
          label?: string;
          priceLabel?: string;
        }>
      ).detail;
      if (!detail?.pkgId) return;
      void startTopupCheckout(
        detail.pkgId,
        detail.label || 'Paket Berlian',
        detail.priceLabel || ''
      );
    };
    window.addEventListener('nalarplay:start-checkout', onExternalCheckout);
    return () => window.removeEventListener('nalarplay:start-checkout', onExternalCheckout);
  }, [startTopupCheckout]);

  const handleCloseSuccessModal = () => {
    setSuccessModal(null);
    void broadcastLiveWallet();
  };

  const activePackages = useMemo(() => {
    const sourceList =
      remotePackages && remotePackages.length > 0
        ? remotePackages
        : packages && packages.length > 0
          ? packages
          : FALLBACK_PACKAGES;
    return normalizePackages(sourceList);
  }, [packages, remotePackages]);

  return (
    <>
      <div className="rounded-2xl border border-[#184B54] bg-[#081E22] p-3.5">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex w-full items-center justify-between text-left"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#64F7B8]/15 text-[#64F7B8]">
              <Diamond className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-extrabold text-white">Top-Up Berlian (Diamond)</p>
              <p className="text-[11px] text-zinc-400">
                Mendukung Transfer Bank (VA), E-Wallet, QRIS, & Kartu Kredit.
              </p>
            </div>
          </div>
          <ChevronRight
            className={`h-4 w-4 text-zinc-400 transition-transform ${expanded ? 'rotate-90' : ''}`}
          />
        </button>

        {expanded && (
          <div className="mt-3 grid grid-cols-3 gap-2">
            {activePackages.map((pkg) => {
              const fullLabel =
                pkg.bonusDiamonds > 0
                  ? `${pkg.diamonds} Berlian (+${pkg.bonusDiamonds} Bonus)`
                  : `${pkg.diamonds} Berlian`;
              return (
                <button
                  key={pkg.id}
                  type="button"
                  disabled={creatingOrder}
                  onClick={() => void startTopupCheckout(pkg.id, fullLabel, pkg.priceLabel)}
                  className={`flex flex-col items-center justify-between rounded-2xl border p-2.5 text-center transition hover:border-[#64F7B8] active:scale-95 cursor-pointer disabled:opacity-60 ${
                    pkg.popular
                      ? 'border-[#64F7B8]/40 bg-[#0A262B]'
                      : 'border-[#174A52] bg-[#06181B]'
                  }`}
                >
                  <span className="rounded-full bg-[#64F7B8]/15 px-2 py-0.5 text-[9px] font-bold text-[#64F7B8]">
                    {pkg.badgeLabel}
                  </span>
                  <div className="my-2 flex flex-col items-center">
                    <div className="flex items-center gap-1 text-base font-black text-white">
                      <Diamond className="h-3.5 w-3.5 text-cyan-300" />
                      <span>{pkg.diamonds}</span>
                    </div>
                    {pkg.bonusDiamonds > 0 ? (
                      <span className="mt-0.5 text-[9px] font-bold text-cyan-300">
                        +{pkg.bonusDiamonds} Bonus
                      </span>
                    ) : (
                      <span className="mt-0.5 text-[9px] text-transparent select-none">-</span>
                    )}
                  </div>
                  <span className="w-full rounded-xl bg-[#64F7B8] py-1 text-[10px] font-black text-[#041417]">
                    {pkg.priceLabel}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {checkoutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[380px] rounded-3xl border border-[#1E5964] bg-[#081E22] p-5 text-center text-white shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-[#64F7B8]">{checkoutModal.title}</span>
              <button
                type="button"
                onClick={() => {
                  setCheckoutModal(null);
                  setModalNotice(null);
                }}
                className="rounded-lg bg-[#11373F] p-1.5 text-zinc-300 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2 text-xl font-black text-amber-300">{checkoutModal.amount}</p>
            <p className="mt-0.5 font-mono text-[10px] text-zinc-400">{checkoutModal.orderId}</p>

            {checkoutModal.qrUrl ? (
              <div className="mx-auto mt-3 flex h-52 w-52 items-center justify-center rounded-2xl bg-white p-2">
                <img
                  src={checkoutModal.qrUrl}
                  alt="Kode Pembayaran NalarPlay"
                  className="h-full w-full object-contain"
                />
              </div>
            ) : (
              <div className="mt-3 rounded-2xl border border-[#184B54] bg-[#06171A] p-4">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#64F7B8]/15 text-[#64F7B8]">
                  <CreditCard className="h-5 w-5" />
                </div>
                <p className="mt-2.5 text-xs font-bold text-white">
                  Menunggu Penyelesaian Pembayaran
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                  Pilih metode Bank (Virtual Account), GoPay, ShopeePay, QRIS, atau Kartu Kredit pada jendela pembayaran. Saldo Berlian otomatis masuk setelah lunas.
                </p>
              </div>
            )}

            {modalNotice && (
              <div className="mt-2.5 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-[11px] font-medium text-amber-200">
                {modalNotice}
              </div>
            )}

            <button
              type="button"
              onClick={() =>
                void openSnapPopup(
                  checkoutModal.snapToken,
                  checkoutModal.payUrl,
                  checkoutModal.orderId
                )
              }
              className="mt-3.5 block w-full rounded-xl bg-[#64F7B8] py-2.5 text-xs font-black text-[#041417] transition hover:brightness-105"
            >
              Pilih Metode & Bayar Sekarang
            </button>

            <button
              type="button"
              disabled={syncingOrder}
              onClick={() => void syncTopupStatus(checkoutModal.orderId, false)}
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#64F7B8]/40 bg-[#0D2E34] py-2.5 text-xs font-extrabold text-[#64F7B8] transition hover:bg-[#13424B] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncingOrder ? 'animate-spin' : ''}`} />
              <span>{syncingOrder ? 'Memeriksa Pembayaran...' : 'Cek Status & Klaim Berlian'}</span>
            </button>
          </div>
        </div>
      )}

      {successModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[360px] rounded-3xl border border-[#1E5964] bg-[#081E22] p-5 text-center text-white shadow-2xl">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleCloseSuccessModal}
                className="rounded-full bg-[#11373F] p-1.5 text-zinc-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div
              className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border ${
                successModal.isError
                  ? 'border-rose-400/40 bg-rose-500/15 text-rose-300'
                  : 'border-[#64F7B8]/40 bg-[#64F7B8]/15 text-[#64F7B8]'
              }`}
            >
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <span
              className={`mt-3 inline-block rounded-full px-3 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                successModal.isError
                  ? 'bg-rose-500/20 text-rose-300'
                  : 'bg-[#64F7B8]/20 text-[#64F7B8]'
              }`}
            >
              {successModal.isError ? 'PERHATIAN' : 'BERHASIL'}
            </span>
            <h3 className="mt-2 text-base font-black text-white">{successModal.title}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">{successModal.message}</p>
            <button
              type="button"
              onClick={handleCloseSuccessModal}
              className={`mt-4 w-full rounded-xl py-2.5 text-xs font-black ${
                successModal.isError
                  ? 'bg-rose-500 text-white'
                  : 'bg-[#64F7B8] text-[#041417]'
              }`}
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
}
