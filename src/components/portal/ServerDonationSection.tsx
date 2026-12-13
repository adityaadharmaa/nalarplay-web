'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Diamond, HeartHandshake, X } from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabaseBrowser';

interface ServerDonationSectionProps {
  playerName: string;
  showToast: (msg: string) => void;
}

const PRESET_AMOUNTS = [5000, 10000, 25000, 50000];
const PENDING_DONATION_KEY = 'nalarplay_pending_donation_order';

export default function ServerDonationSection({
  playerName,
  showToast,
}: ServerDonationSectionProps) {
  const [serverCf, setServerCf] = useState({
    total_idr: 856000,
    supporter_count: 55,
    target_idr: 6000000,
    milestone_1_idr: 500000,
    milestone_1_label: 'Server 1 Bulan',
    milestone_2_idr: 1500000,
    milestone_2_label: 'Server 3 Bulan',
    milestone_3_idr: 6000000,
    milestone_3_label: 'Server 1 Tahun',
  });
  const [loadingCf, setLoadingCf] = useState(true);

  const [donateModalOpen, setDonateModalOpen] = useState(false);
  const [amountIdr, setAmountIdr] = useState<number>(10000);
  const [customInput, setCustomInput] = useState<string>('10000');
  const [donateMsg, setDonateMsg] = useState('');
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [syncingOrder, setSyncingOrder] = useState(false);

  const [qrisModal, setQrisModal] = useState<{
    amount: string;
    bonusDiamonds: number;
    qrUrl: string;
    payUrl: string;
    orderId: string;
  } | null>(null);

  const [thankYouModal, setThankYouModal] = useState<{
    title: string;
    message: string;
  } | null>(null);

  const loadCrowdfunding = useCallback(async () => {
    try {
      const sb = getSupabaseBrowser();
      const { data, error } = await sb
        .from('server_crowdfunding')
        .select('*')
        .eq('id', 'main')
        .maybeSingle();

      if (!error && data) {
        setServerCf({
          total_idr: Number(data.total_idr || 0),
          supporter_count: Number(data.supporter_count || 0),
          target_idr: Number(data.target_idr || 6000000),
          milestone_1_idr: Number(data.milestone_1_idr || 500000),
          milestone_1_label: String(data.milestone_1_label || 'Server 1 Bulan'),
          milestone_2_idr: Number(data.milestone_2_idr || 1500000),
          milestone_2_label: String(data.milestone_2_label || 'Server 3 Bulan'),
          milestone_3_idr: Number(data.milestone_3_idr || 6000000),
          milestone_3_label: String(data.milestone_3_label || 'Server 1 Tahun'),
        });
      }
    } finally {
      setLoadingCf(false);
    }
  }, []);

  useEffect(() => {
    void loadCrowdfunding();
  }, [loadCrowdfunding]);

  const syncDonationStatus = useCallback(
    async (explicitOrderId?: string, silent = false) => {
      if (syncingOrder) return;
      const savedOrder =
        explicitOrderId ||
        qrisModal?.orderId ||
        (typeof window !== 'undefined' ? window.localStorage.getItem(PENDING_DONATION_KEY) || '' : '');

      if (!savedOrder) return;

      setSyncingOrder(true);
      try {
        const sb = getSupabaseBrowser();
        const {
          data: { user },
        } = await sb.auth.getUser();

        const res = await fetch('/api/donation/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderId: savedOrder,
            userId: user?.id || undefined,
          }),
        });
        const json = await res.json();

        if (json?.ok && json?.paid) {
          if (typeof window !== 'undefined') {
            window.localStorage.removeItem(PENDING_DONATION_KEY);
          }

          setServerCf((prev) => ({
            ...prev,
            total_idr: typeof json.total_idr === 'number' && json.total_idr > 0 ? json.total_idr : prev.total_idr,
            supporter_count:
              typeof json.supporter_count === 'number' && json.supporter_count > 0
                ? json.supporter_count
                : prev.supporter_count,
          }));

          if (typeof json.diamonds === 'number' && typeof window !== 'undefined') {
            window.localStorage.setItem('nalarplay_diamonds', String(json.diamonds));
            window.dispatchEvent(
              new CustomEvent('nalarplay:wallet-updated', {
                detail: { diamonds: json.diamonds },
              })
            );
          }

          setQrisModal(null);
          const bonusAmt = Number(json.bonusDiamonds || 0);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('nalarplay:push-notification', {
                detail: {
                  title: 'Donasi Server Berhasil',
                  body: `Terima kasih atas dukungan server NalarPlay! Bonus +${bonusAmt} Berlian telah masuk ke akunmu.`,
                  category: 'topup',
                },
              })
            );
          }
          setThankYouModal({
            title: 'Terima Kasih, Juragan!',
            message: `Donasi server telah terkonfirmasi dan tercatat di sistem. Bonus +${bonusAmt} Berlian telah ditambahkan ke akunmu!`,
          });
        } else if (!silent) {
          showToast(json?.error || `Status donasi: ${json?.status || 'menunggu pembayaran'}`);
        }
      } catch (err) {
        if (!silent) {
          showToast(err instanceof Error ? err.message : 'Gagal memeriksa status donasi.');
        }
      } finally {
        setSyncingOrder(false);
      }
    },
    [qrisModal?.orderId, showToast, syncingOrder]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const isFinish = params.get('donation') === 'finish';
    const urlOrderId = params.get('order_id') || '';
    const pendingOrder = window.localStorage.getItem(PENDING_DONATION_KEY) || '';

    if (isFinish || urlOrderId) {
      void syncDonationStatus(urlOrderId || pendingOrder, false);
      params.delete('donation');
      params.delete('order_id');
      const cleanQuery = params.toString();
      const nextUrl = window.location.pathname + (cleanQuery ? `?${cleanQuery}` : '');
      window.history.replaceState({}, '', nextUrl);
    } else if (pendingOrder) {
      void syncDonationStatus(pendingOrder, true);
    }

    const onReturnFocus = () => {
      const activeOrder = window.localStorage.getItem(PENDING_DONATION_KEY) || '';
      if (activeOrder) {
        void syncDonationStatus(activeOrder, true);
      }
    };
    window.addEventListener('focus', onReturnFocus);
    return () => window.removeEventListener('focus', onReturnFocus);
  }, [syncDonationStatus]);

  const handleSelectPreset = (val: number) => {
    setAmountIdr(val);
    setCustomInput(String(val));
  };

  const handleCustomAmountChange = (raw: string) => {
    const cleaned = raw.replace(/[^0-9]/g, '');
    setCustomInput(cleaned);
    setAmountIdr(Number(cleaned || 0));
  };

  const handleStartQrisDonation = async () => {
    if (creatingOrder) return;
    if (!amountIdr || amountIdr < 2000) {
      showToast('Nominal donasi minimal Rp2.000.');
      return;
    }

    setCreatingOrder(true);
    try {
      const sb = getSupabaseBrowser();
      const {
        data: { user },
      } = await sb.auth.getUser();

      const res = await fetch('/api/donation/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user?.id || '',
          userEmail: user?.email || '',
          donorName: playerName || 'Juragan NalarPlay',
          amountIdr,
          message: donateMsg.trim(),
        }),
      });

      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || 'Gagal membuat QRIS donasi.');
      }

      const payUrl = String(json.paymentUrl || '');
      const orderId = String(json.orderId || '');
      const bonusDiamonds = Number(json.bonusDiamonds || Math.floor(amountIdr / 1000));
      const qrImg = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(
        payUrl || orderId
      )}`;

      if (orderId && typeof window !== 'undefined') {
        window.localStorage.setItem(PENDING_DONATION_KEY, orderId);
      }

      setDonateModalOpen(false);
      setDonateMsg('');
      setQrisModal({
        amount: `Rp${amountIdr.toLocaleString('id-ID')}`,
        bonusDiamonds,
        qrUrl: qrImg,
        payUrl,
        orderId,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membuat pembayaran QRIS.');
    } finally {
      setCreatingOrder(false);
    }
  };

  const totalServerIdr = serverCf.total_idr;
  const supporterCount = serverCf.supporter_count;
  const serverProgressPct = Math.min(
    100,
    Math.max(0, Math.round((totalServerIdr / Math.max(1, serverCf.target_idr)) * 100))
  );
  const previewBonusDiamonds = Math.max(1, Math.floor(Math.max(0, amountIdr) / 1000));

  return (
    <>
      <div className="rounded-3xl border border-[#1B525C] bg-[#092024]/90 p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
              INFRASTRUKTUR CLOUD NALARPLAY
            </p>
            <h3 className="mt-0.5 text-sm font-black text-white">Dukung Biaya Server</h3>
            <p className="mt-0.5 text-xs text-zinc-300">
              {loadingCf ? (
                <span className="text-zinc-400">Memuat data server dari database...</span>
              ) : (
                <>
                  <span className="font-extrabold text-[#64F7B8]">
                    Rp{totalServerIdr.toLocaleString('id-ID')}
                  </span>{' '}
                  dari Rp{serverCf.target_idr.toLocaleString('id-ID')} · {supporterCount} pendukung
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDonateModalOpen(true)}
            className="rounded-xl bg-[#113A42] px-3.5 py-2 text-xs font-extrabold text-[#64F7B8] ring-1 ring-[#64F7B8]/40 transition hover:bg-[#174D57]"
          >
            Donasi
          </button>
        </div>

        <div className="mt-3.5">
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#051316] p-0.5 ring-1 ring-[#184B54]">
            <div
              style={{ width: `${serverProgressPct}%` }}
              className="h-full rounded-full bg-gradient-to-r from-[#64F7B8] to-sky-400 transition-all"
            />
          </div>
          <div className="mt-2.5 space-y-1.5 text-[11px]">
            <div
              className={`flex items-center justify-between ${
                totalServerIdr >= serverCf.milestone_1_idr ? 'text-[#64F7B8]' : 'text-zinc-400'
              }`}
            >
              <span className="flex items-center gap-1.5 font-bold">
                {totalServerIdr >= serverCf.milestone_1_idr && <CheckCircle2 className="h-3.5 w-3.5" />}
                <span>
                  Rp{serverCf.milestone_1_idr.toLocaleString('id-ID')} · {serverCf.milestone_1_label}
                </span>
              </span>
              <span className="font-extrabold">
                {totalServerIdr >= serverCf.milestone_1_idr ? 'Tercapai' : 'Target Berikutnya'}
              </span>
            </div>

            <div
              className={`flex items-center justify-between ${
                totalServerIdr >= serverCf.milestone_2_idr ? 'text-[#64F7B8]' : 'text-zinc-400'
              }`}
            >
              <span className="flex items-center gap-1.5 font-bold">
                {totalServerIdr >= serverCf.milestone_2_idr && <CheckCircle2 className="h-3.5 w-3.5" />}
                <span>
                  Rp{serverCf.milestone_2_idr.toLocaleString('id-ID')} · {serverCf.milestone_2_label}
                </span>
              </span>
              <span className="font-extrabold">
                {totalServerIdr >= serverCf.milestone_2_idr ? 'Tercapai' : 'Target Berikutnya'}
              </span>
            </div>

            <div
              className={`flex items-center justify-between ${
                totalServerIdr >= serverCf.milestone_3_idr ? 'text-[#64F7B8]' : 'text-zinc-500'
              }`}
            >
              <span className="flex items-center gap-1.5 font-bold">
                {totalServerIdr >= serverCf.milestone_3_idr && <CheckCircle2 className="h-3.5 w-3.5" />}
                <span>
                  Rp{serverCf.milestone_3_idr.toLocaleString('id-ID')} · {serverCf.milestone_3_label}
                </span>
              </span>
              <span className="font-extrabold">
                {totalServerIdr >= serverCf.milestone_3_idr ? 'Tercapai' : 'Terkunci'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Modal Nominal Donasi QRIS */}
      {donateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[420px] rounded-3xl border border-[#1E5964] bg-[#081E22] p-4 text-white">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <HeartHandshake className="h-4 w-4 text-[#64F7B8]" />
                <h3 className="text-sm font-black text-[#64F7B8]">Dukung Biaya Server (QRIS)</h3>
              </div>
              <button
                type="button"
                onClick={() => setDonateModalOpen(false)}
                className="rounded-lg bg-[#11373F] p-1.5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-3 text-xs">
              <p className="leading-relaxed text-zinc-300">
                Dukungan langsung via <strong className="text-white">QRIS</strong> untuk operasional cloud & database NalarPlay. Setiap Rp1.000 mendapat bonus{' '}
                <span className="font-black text-cyan-300">+1 Berlian</span>!
              </p>

              <div className="grid grid-cols-2 gap-2">
                {PRESET_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => handleSelectPreset(amt)}
                    className={`rounded-xl border py-2.5 text-center transition ${
                      amountIdr === amt
                        ? 'border-[#64F7B8] bg-[#64F7B8] text-[#05181B]'
                        : 'border-[#1B525C] bg-[#0F3138] text-zinc-200 hover:border-[#64F7B8]/50'
                    }`}
                  >
                    <div className="font-black">Rp{amt.toLocaleString('id-ID')}</div>
                    <div
                      className={`text-[10px] font-bold ${
                        amountIdr === amt ? 'text-[#05181B]/80' : 'text-cyan-300'
                      }`}
                    >
                      +{Math.floor(amt / 1000)} Berlian
                    </div>
                  </button>
                ))}
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-zinc-400">
                  Atau Nominal Lain (Rp, min. 2.000)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={customInput}
                  onChange={(e) => handleCustomAmountChange(e.target.value)}
                  placeholder="10000"
                  className="w-full rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 font-bold text-white"
                />
              </div>

              <input
                type="text"
                value={donateMsg}
                onChange={(e) => setDonateMsg(e.target.value)}
                placeholder="Pesan dukungan singkat (opsional)..."
                className="w-full rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 text-white"
              />

              <div className="flex items-center justify-between rounded-xl border border-[#16464F] bg-[#051417] px-3 py-2 text-[11px]">
                <span className="text-zinc-400">Bonus Apresiasi Donatur:</span>
                <span className="flex items-center gap-1 font-black text-cyan-300">
                  <Diamond className="h-3.5 w-3.5" />
                  <span>+{previewBonusDiamonds} Berlian</span>
                </span>
              </div>

              <button
                type="button"
                disabled={creatingOrder || amountIdr < 2000}
                onClick={() => void handleStartQrisDonation()}
                className="w-full rounded-xl bg-gradient-to-r from-[#64F7B8] to-[#34D399] py-2.5 font-black text-[#05181B] disabled:opacity-50"
              >
                {creatingOrder
                  ? 'Membuat Kode QRIS...'
                  : `Lanjut Bayar QRIS · Rp${Math.max(0, amountIdr).toLocaleString('id-ID')}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Scan QRIS Donasi */}
      {qrisModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[380px] rounded-3xl border border-[#1E5964] bg-[#081E22] p-5 text-center text-white">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-[#64F7B8]">Donasi Server NalarPlay</span>
              <button
                type="button"
                onClick={() => setQrisModal(null)}
                className="rounded-lg bg-[#11373F] p-1.5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-lg font-black text-amber-300">{qrisModal.amount}</p>
            <p className="text-[11px] font-bold text-cyan-300">
              Bonus +{qrisModal.bonusDiamonds} Berlian
            </p>
            <div className="mx-auto mt-3 flex h-52 w-52 items-center justify-center rounded-2xl bg-white p-2">
              <img
                src={qrisModal.qrUrl}
                alt="QRIS Donasi Server NalarPlay"
                className="h-full w-full object-contain"
              />
            </div>
            <p className="mt-2.5 text-[11px] text-zinc-300">
              Scan kode QRIS di atas atau buka halaman pembayaran. Progres server & bonus Berlian masuk otomatis setelah terbayar.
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
              onClick={() => void syncDonationStatus(qrisModal.orderId, false)}
              className="mt-2 w-full rounded-xl border border-[#64F7B8]/40 bg-[#0D2E34] py-2.5 text-xs font-extrabold text-[#64F7B8] transition hover:bg-[#13424B] disabled:opacity-50"
            >
              {syncingOrder ? 'Memeriksa Pembayaran...' : 'Cek Status & Konfirmasi Donasi'}
            </button>
          </div>
        </div>
      )}

      {/* Modal Ucapan Terima Kasih */}
      {thankYouModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[360px] rounded-3xl border border-[#1E5964] bg-[#081E22] p-5 text-center text-white shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#64F7B8]/40 bg-[#64F7B8]/15 text-[#64F7B8]">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-base font-black text-white">{thankYouModal.title}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">{thankYouModal.message}</p>
            <button
              type="button"
              onClick={() => setThankYouModal(null)}
              className="mt-4 w-full rounded-xl bg-[#64F7B8] py-2.5 text-xs font-black text-[#041417]"
            >
              Selesai
            </button>
          </div>
        </div>
      )}
    </>
  );
}
