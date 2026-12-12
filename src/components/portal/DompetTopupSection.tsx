'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ChevronRight, Diamond, X } from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabaseBrowser';

export interface TopupPackageItem {
  id: string;
  coins: number;
  bonus: number;
  price: string;
  tag?: string;
}

interface DompetTopupSectionProps {
  packages: TopupPackageItem[];
  showToast: (msg: string) => void;
}

const FALLBACK_PACKAGES: TopupPackageItem[] = [
  { id: 'pkg-50', coins: 50, bonus: 0, price: 'Rp10.000', tag: '50 Berlian' },
  { id: 'pkg-150', coins: 140, bonus: 15, price: 'Rp25.000', tag: '140 Berlian' },
  { id: 'pkg-400', coins: 300, bonus: 60, price: 'Rp50.000', tag: '300 Berlian' },
];

export default function DompetTopupSection({
  packages,
  showToast,
}: DompetTopupSectionProps) {
  const [expanded, setExpanded] = useState(true);
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [syncingOrder, setSyncingOrder] = useState(false);
  const [qrisModal, setQrisModal] = useState<{
    title: string;
    amount: string;
    qrUrl: string;
    payUrl?: string;
    orderId?: string;
  } | null>(null);
  const [successModal, setSuccessModal] = useState<{
    title: string;
    message: string;
    isError?: boolean;
  } | null>(null);

  const broadcastLiveWallet = useCallback(async (explicitDiamonds?: number, explicitCoins?: number) => {
    if (typeof window === 'undefined') return;
    let finalDiamonds = explicitDiamonds;
    let finalCoins = explicitCoins;

    try {
      const sb = getSupabaseBrowser();
      const { data: { user } } = await sb.auth.getUser();
      if (user?.id) {
        const { data: prof } = await sb
          .from('profiles')
          .select('diamonds, coins')
          .eq('id', user.id)
          .maybeSingle();
        if (typeof prof?.diamonds === 'number') finalDiamonds = prof.diamonds;
        if (typeof prof?.coins === 'number') finalCoins = prof.coins;
      }
    } catch {
      // Gunakan nilai explicit dari API sync jika query client tertunda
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
  }, []);

  const syncTopupStatus = useCallback(
    async (explicitOrderId?: string, silent = false) => {
      if (syncingOrder) return;
      const savedOrder =
        explicitOrderId ||
        qrisModal?.orderId ||
        (typeof window !== 'undefined' ? window.localStorage.getItem('nalarplay_pending_topup_order') || '' : '');

      setSyncingOrder(true);
      try {
        const sb = getSupabaseBrowser();
        const { data: { user } } = await sb.auth.getUser();
        if (!savedOrder && !user?.id) return;

        const res = await fetch('/api/topup/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderId: savedOrder || undefined,
            userId: user?.id || undefined,
          }),
        });
        const json = await res.json();

        if (json?.ok && json?.credited) {
          if (typeof window !== 'undefined') {
            window.localStorage.removeItem('nalarplay_pending_topup_order');
          }
          await broadcastLiveWallet(
            typeof json.diamonds === 'number' ? json.diamonds : undefined,
            typeof json.coins === 'number' ? json.coins : undefined
          );
          setQrisModal(null);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('nalarplay:push-notification', {
                detail: {
                  title: 'Top-Up Berlian Berhasil',
                  body:
                    typeof json.diamonds === 'number'
                      ? `Pembayaran terkonfirmasi! Saldo aktifmu sekarang ${json.diamonds} Berlian.`
                      : 'Pembayaran Midtrans terkonfirmasi dan Berlian telah masuk ke akunmu.',
                  category: 'topup',
                },
              })
            );
          }
          setSuccessModal({
            title: 'Top-Up Berhasil!',
            message:
              typeof json.diamonds === 'number'
                ? `Pembayaran terkonfirmasi! Saldo kamu sekarang ${json.diamonds} Berlian.`
                : 'Pembayaran terkonfirmasi dan saldo berhasil ditambahkan ke akunmu!',
          });
        } else if (!silent) {
          showToast(json?.error || `Status transaksi: ${json?.status || 'menunggu pembayaran'}`);
        }
      } catch (err) {
        if (!silent) {
          showToast(err instanceof Error ? err.message : 'Gagal memeriksa status pembayaran.');
        }
      } finally {
        setSyncingOrder(false);
      }
    },
    [broadcastLiveWallet, qrisModal?.orderId, showToast, syncingOrder]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const isFinish = params.get('topup') === 'finish';
    const urlOrderId = params.get('order_id') || '';
    const pendingOrder = window.localStorage.getItem('nalarplay_pending_topup_order') || '';

    if (isFinish || urlOrderId) {
      void syncTopupStatus(urlOrderId || pendingOrder, false);
      params.delete('topup');
      params.delete('order_id');
      const cleanQuery = params.toString();
      const nextUrl = window.location.pathname + (cleanQuery ? `?${cleanQuery}` : '');
      window.history.replaceState({}, '', nextUrl);
    } else if (pendingOrder) {
      void syncTopupStatus(pendingOrder, true);
    }

    const onReturnFocus = () => {
      const activeOrder = window.localStorage.getItem('nalarplay_pending_topup_order') || '';
      if (activeOrder) {
        void syncTopupStatus(activeOrder, true);
      }
    };
    window.addEventListener('focus', onReturnFocus);
    return () => window.removeEventListener('focus', onReturnFocus);
  }, [syncTopupStatus]);

  const startQrisCheckout = useCallback(
    async (
      pkgId: string,
      label: string,
      priceLabel: string,
      coinsAmt: number,
      bonusAmt = 0
    ) => {
      const numericPrice = Number(String(priceLabel || '').replace(/[^0-9]/g, '')) || 10000;
      if (creatingOrder) return;
      setCreatingOrder(true);
      try {
        const sb = getSupabaseBrowser();
        const { data: { user } } = await sb.auth.getUser();
        if (!user?.id) {
          throw new Error('Sesi akun belum siap. Muat ulang halaman lalu coba kembali.');
        }

        const res = await fetch('/api/topup/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: user.id,
            userEmail: user.email || '',
            provider: 'midtrans',
            packageId: pkgId,
            packageName: label,
            amountIdr: numericPrice,
            coinsAmount: coinsAmt,
            bonusCoins: bonusAmt,
            currency: 'diamonds',
          }),
        });

        const json = await res.json();
        if (!res.ok || json?.ok === false) {
          throw new Error(json?.error || 'Gagal membuat transaksi pembayaran.');
        }

        const payload = json?.data && typeof json.data === 'object' ? json.data : json;
        const qrRaw =
          payload.paymentUrl ||
          payload.redirect_url ||
          payload.payment_url ||
          payload.qr_url ||
          payload.qr_string ||
          '';
        const payLink = payload.paymentUrl || payload.redirect_url || payload.payment_url || '';
        const qrImg =
          String(qrRaw).startsWith('http') && /\.(png|jpg|jpeg|svg|webp)/i.test(String(qrRaw))
            ? String(qrRaw)
            : `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(
                String(qrRaw || payLink || 'NALARPLAY-QRIS')
              )}`;

        const createdOrderId = String(payload.orderId || json.orderId || '');
        if (createdOrderId && typeof window !== 'undefined') {
          window.localStorage.setItem('nalarplay_pending_topup_order', createdOrderId);
        }

        setQrisModal({
          title: label,
          amount: priceLabel,
          qrUrl: qrImg,
          payUrl: payLink,
          orderId: createdOrderId,
        });
      } catch (e) {
        setSuccessModal({
          title: 'Terjadi Kendala',
          message: e instanceof Error ? e.message : 'Gagal membuat kode pembayaran Midtrans.',
          isError: true,
        });
      } finally {
        setCreatingOrder(false);
      }
    },
    [creatingOrder]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onExternalCheckout = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          pkgId: string;
          label: string;
          priceLabel: string;
          coinsAmt: number;
          bonusAmt?: number;
        }>
      ).detail;
      if (!detail?.pkgId) return;
      void startQrisCheckout(
        detail.pkgId,
        detail.label,
        detail.priceLabel,
        detail.coinsAmt,
        detail.bonusAmt ?? 0
      );
    };
    window.addEventListener('nalarplay:start-checkout', onExternalCheckout);
    return () => window.removeEventListener('nalarplay:start-checkout', onExternalCheckout);
  }, [startQrisCheckout]);

  const handleCloseSuccessModal = () => {
    setSuccessModal(null);
    void broadcastLiveWallet();
  };

  const activePackages = packages && packages.length > 0 ? packages : FALLBACK_PACKAGES;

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
            {activePackages.map((pkg, idx) => {
              const fullLabel =
                pkg.bonus > 0
                  ? `${pkg.coins} Berlian (+${pkg.bonus} Bonus)`
                  : `${pkg.coins} Berlian`;
              return (
                <button
                  key={pkg.id || idx}
                  type="button"
                  disabled={creatingOrder}
                  onClick={() =>
                    void startQrisCheckout(pkg.id, fullLabel, pkg.price, pkg.coins, pkg.bonus)
                  }
                  className={`flex flex-col items-center justify-between rounded-2xl border p-2.5 text-center transition hover:border-[#64F7B8] active:scale-95 cursor-pointer disabled:opacity-60 ${
                    idx === 1
                      ? 'border-[#64F7B8]/40 bg-[#0A262B]'
                      : 'border-[#174A52] bg-[#06181B]'
                  }`}
                >
                  <span className="rounded-full bg-[#64F7B8]/15 px-2 py-0.5 text-[9px] font-bold text-[#64F7B8]">
                    {pkg.tag || `${pkg.coins} Berlian`}
                  </span>
                  <div className="my-2 flex flex-col items-center">
                    <div className="flex items-center gap-1 text-base font-black text-white">
                      <Diamond className="h-3.5 w-3.5 text-cyan-300" />
                      <span>{pkg.coins}</span>
                    </div>
                    {pkg.bonus > 0 ? (
                      <span className="mt-0.5 text-[9px] font-bold text-cyan-300">
                        +{pkg.bonus} Bonus
                      </span>
                    ) : (
                      <span className="mt-0.5 text-[9px] text-transparent select-none">-</span>
                    )}
                  </div>
                  <span className="w-full rounded-xl bg-[#64F7B8] py-1 text-[10px] font-black text-[#041417]">
                    {pkg.price}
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
              Scan kode QRIS di atas atau buka halaman pembayaran Midtrans. Saldo Berlian masuk otomatis setelah terbayar.
            </p>
            {qrisModal.payUrl && (
              <a
                href={qrisModal.payUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-3 block w-full rounded-xl bg-[#64F7B8] py-2.5 text-xs font-black text-[#041417]"
              >
                Buka Halaman Pembayaran
              </a>
            )}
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
