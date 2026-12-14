'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, ChevronRight, Copy, Diamond, ExternalLink, X } from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabaseBrowser';
import { apiFetch } from '@/lib/apiClient';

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
  const syncLockRef = useRef(false);

  const [qrisModal, setQrisModal] = useState<{
    title: string;
    amount: string;
    qrUrl: string;
    rawQrCopyValue: string;
    isSandboxQris: boolean;
    payUrl?: string;
    orderId: string;
  } | null>(null);

  const [successModal, setSuccessModal] = useState<{
    title: string;
    message: string;
    isError?: boolean;
  } | null>(null);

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

  const syncTopupStatus = useCallback(
    async (explicitOrderId?: string, silent = false) => {
      if (syncLockRef.current) return;
      const savedOrder =
        explicitOrderId ||
        qrisModal?.orderId ||
        (typeof window !== 'undefined' ? window.localStorage.getItem(PENDING_TOPUP_KEY) || '' : '');

      if (!savedOrder) return;

      syncLockRef.current = true;
      if (!silent) setSyncingOrder(true);

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 10000);

      try {
        const json = await apiFetch<{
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
        });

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

          setQrisModal(null);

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

          showToast(statusText);
          setSuccessModal({
            title: 'Top-Up Berhasil!',
            message: statusText,
          });
        } else if (!silent) {
          showToast(`Status transaksi: ${json?.status || 'menunggu pembayaran'}`);
        }
      } catch (err) {
        if (!silent) {
          showToast(
            err instanceof Error && err.name === 'AbortError'
              ? 'Koneksi lambat, silakan coba ketuk Cek Status lagi.'
              : err instanceof Error
                ? err.message
                : 'Gagal memeriksa status pembayaran.'
          );
        }
      } finally {
        window.clearTimeout(timeoutId);
        syncLockRef.current = false;
        setSyncingOrder(false);
      }
    },
    [broadcastLiveWallet, qrisModal?.orderId, showToast]
  );

  // Dengarkan sinyal lunas dari TopupReturnWatcher agar modal QRIS langsung tertutup & modal sukses muncul
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onTopupPaid = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          orderId?: string;
          message?: string;
        }>
      ).detail;
      setQrisModal(null);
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

  // Auto-polling setiap 3 detik selama modal QRIS terbuka
  useEffect(() => {
    if (!qrisModal?.orderId) return;
    const timer = window.setInterval(() => {
      void syncTopupStatus(qrisModal.orderId, true);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [qrisModal?.orderId, syncTopupStatus]);

  const startQrisCheckout = useCallback(
    async (pkgId: string, fallbackLabel: string, fallbackPriceLabel: string) => {
      if (creatingOrder) return;
      setCreatingOrder(true);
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
        }>('/api/topup/create', {
          method: 'POST',
          body: JSON.stringify({
            packageId: pkgId,
            customerName: displayName,
            customerEmail: user.email || undefined,
          }),
        });

        const order = res.order;
        if (!order?.orderId) {
          throw new Error('Respons order dari server tidak valid.');
        }

        if (typeof window !== 'undefined') {
          window.localStorage.setItem(PENDING_TOPUP_KEY, order.orderId);
        }

        const amountLabel =
          typeof order.amountIdr === 'number' && order.amountIdr > 0
            ? `Rp${order.amountIdr.toLocaleString('id-ID')}`
            : fallbackPriceLabel;
        const titleLabel =
          order.packageName ||
          (order.totalDiamonds ? `${order.totalDiamonds} Berlian` : fallbackLabel);

        const qrImg = order.qrUrl
          ? String(order.qrUrl)
          : `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(
              String(order.qrString || order.redirectUrl || order.orderId)
            )}`;

        const rawQrCopy = String(order.qrUrl || order.qrString || order.redirectUrl || order.orderId);
        const isSandboxQris =
          order.checkoutMode === 'qris' &&
          (String(order.qrUrl || '').includes('sandbox.midtrans.com') ||
            (process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY || '').startsWith('SB-Mid-'));

        setQrisModal({
          title: titleLabel,
          amount: amountLabel,
          qrUrl: qrImg,
          rawQrCopyValue: rawQrCopy,
          isSandboxQris,
          payUrl: order.redirectUrl || undefined,
          orderId: order.orderId,
        });

        if (order.checkoutMode === 'snap' && order.snapToken && typeof window !== 'undefined') {
          const snapObj = (
            window as unknown as {
              snap?: {
                pay?: (
                  token: string,
                  callbacks?: {
                    onSuccess?: () => void;
                    onPending?: () => void;
                    onClose?: () => void;
                  }
                ) => void;
              };
            }
          ).snap;
          if (typeof snapObj?.pay === 'function') {
            snapObj.pay(order.snapToken, {
              onSuccess: () => void syncTopupStatus(order.orderId, false),
              onPending: () => void syncTopupStatus(order.orderId, true),
              onClose: () => void syncTopupStatus(order.orderId, true),
            });
          }
        }
      } catch (e) {
        setSuccessModal({
          title: 'Terjadi Kendala',
          message: e instanceof Error ? e.message : 'Gagal membuat kode pembayaran QRIS.',
          isError: true,
        });
      } finally {
        setCreatingOrder(false);
      }
    },
    [creatingOrder, syncTopupStatus]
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
      void startQrisCheckout(
        detail.pkgId,
        detail.label || 'Paket Berlian',
        detail.priceLabel || ''
      );
    };
    window.addEventListener('nalarplay:start-checkout', onExternalCheckout);
    return () => window.removeEventListener('nalarplay:start-checkout', onExternalCheckout);
  }, [startQrisCheckout]);

  const handleCloseSuccessModal = () => {
    setSuccessModal(null);
    void broadcastLiveWallet();
  };

  const handleCopyQrData = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      showToast('URL/Kode QRIS berhasil disalin!');
    } catch {
      showToast('Gagal menyalin kode QRIS.');
    }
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
                Berlian eksklusif untuk aktivasi VIP, tukar Koin, & fitur premium.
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
                  onClick={() => void startQrisCheckout(pkg.id, fullLabel, pkg.priceLabel)}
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

      {qrisModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[380px] rounded-3xl border border-[#1E5964] bg-[#081E22] p-5 text-center text-white">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-[#64F7B8]">{qrisModal.title}</span>
              <button
                type="button"
                onClick={() => setQrisModal(null)}
                className="rounded-lg bg-[#11373F] p-1.5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-lg font-black text-amber-300">{qrisModal.amount}</p>
            <div className="mx-auto mt-3 flex h-52 w-52 items-center justify-center rounded-2xl bg-white p-2">
              <img
                src={qrisModal.qrUrl}
                alt="QRIS NalarPlay"
                className="h-full w-full object-contain"
              />
            </div>
            <p className="mt-2.5 text-[11px] text-zinc-300">
              Scan kode QRIS di atas dengan e-wallet/m-banking. Saldo Berlian masuk otomatis setelah terbayar.
            </p>

            {qrisModal.payUrl && (
              <button
                type="button"
                onClick={() => {
                  if (qrisModal.payUrl) {
                    window.location.assign(qrisModal.payUrl);
                  }
                }}
                className="mt-3 block w-full rounded-xl bg-[#64F7B8] py-2.5 text-xs font-black text-[#041417]"
              >
                Buka Halaman Pembayaran
              </button>
            )}

            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => void handleCopyQrData(qrisModal.rawQrCopyValue)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#1E5964] bg-[#0A252A] py-2 text-[11px] font-bold text-zinc-200 hover:border-[#64F7B8]/50"
              >
                <Copy className="h-3.5 w-3.5 text-[#64F7B8]" />
                <span>Salin URL QRIS</span>
              </button>
              {qrisModal.isSandboxQris && (
                <a
                  href="https://simulator.sandbox.midtrans.com/v2/qris/index"
                  target="_blank"
                  rel="noreferrer"
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 py-2 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Simulator QRIS</span>
                </a>
              )}
            </div>

            <button
              type="button"
              disabled={syncingOrder}
              onClick={() => void syncTopupStatus(qrisModal.orderId, false)}
              className="mt-2 w-full rounded-xl border border-[#64F7B8]/40 bg-[#0D2E34] py-2.5 text-xs font-extrabold text-[#64F7B8] transition hover:bg-[#13424B] disabled:opacity-50"
            >
              {syncingOrder ? 'Memeriksa Pembayaran...' : 'Cek Status & Klaim Berlian'}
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
