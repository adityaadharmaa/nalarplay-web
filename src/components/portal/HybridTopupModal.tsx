'use client';

import { useEffect, useState } from 'react';
import { Coins, CreditCard, ExternalLink, ShieldCheck, X } from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabaseBrowser';

interface HybridTopupModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  userEmail?: string;
}

const COIN_PACKAGES = [
  { id: 'pkg-10', name: 'Starter Pack', amountIdr: 10000, coins: 100, bonus: 0 },
  { id: 'pkg-25', name: 'Gamer Pack', amountIdr: 25000, coins: 250, bonus: 25 },
  { id: 'pkg-50', name: 'Juragan Pack', amountIdr: 50000, coins: 500, bonus: 75 },
  { id: 'pkg-100', name: 'Sultan Pack', amountIdr: 100000, coins: 1000, bonus: 200 },
];

export function HybridTopupModal({ isOpen, onClose, userId, userEmail = '' }: HybridTopupModalProps) {
  const [selectedPkg, setSelectedPkg] = useState(COIN_PACKAGES[1]);
  const [provider, setProvider] = useState<'midtrans' | 'xendit'>('midtrans');
  const [midtransEnabled, setMidtransEnabled] = useState(true);
  const [xenditEnabled, setXenditEnabled] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const supabase = getSupabaseBrowser();
    void supabase
      .from('payment_gateway_configs')
      .select('*')
      .eq('id', 1)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          const mOn = Boolean(data.midtrans_enabled);
          const xOn = Boolean(data.xendit_enabled);
          setMidtransEnabled(mOn);
          setXenditEnabled(xOn);
          if (!mOn && xOn) setProvider('xendit');
          if (mOn && !xOn) setProvider('midtrans');
        }
      });
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCheckout = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/topup/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          userEmail,
          provider,
          packageName: selectedPkg.name,
          amountIdr: selectedPkg.amountIdr,
          coinsAmount: selectedPkg.coins,
          bonusCoins: selectedPkg.bonus,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok || !json.paymentUrl) {
        setErrorMsg(json.error || 'Gagal membuat link pembayaran.');
        setLoading(false);
        return;
      }
      window.location.href = json.paymentUrl;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Koneksi gagal.');
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-3 sm:items-center">
      <div className="w-full max-w-[440px] rounded-2xl border border-[#164A52] bg-[#0B2327] p-4 text-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Coins className="h-5 w-5 text-[#64F7B8]" />
            <h3 className="text-sm font-black">Top-Up Berlian (Diamond) NalarPlay</h3>
          </div>
          <button onClick={onClose} className="rounded-lg bg-[#11373F] p-1.5 text-zinc-300">
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1 text-[11px] text-zinc-400">
          Pilih nominal paket koin dan gateway pembayaran instan favoritmu.
        </p>

        <div className="mt-3 grid grid-cols-2 gap-2">
          {COIN_PACKAGES.map((pkg) => {
            const active = selectedPkg.id === pkg.id;
            return (
              <button
                key={pkg.id}
                onClick={() => setSelectedPkg(pkg)}
                className={`rounded-xl border p-3 text-left transition ${
                  active
                    ? 'border-[#64F7B8] bg-[#11373F]'
                    : 'border-[#164A52] bg-[#07191C]'
                }`}
              >
                <p className="text-[10px] font-bold text-zinc-400">{pkg.name}</p>
                <p className="mt-0.5 text-sm font-black text-[#64F7B8]">
                  {pkg.coins + pkg.bonus} Koin
                </p>
                {pkg.bonus > 0 && (
                  <span className="inline-block rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-300">
                    +{pkg.bonus} Bonus
                  </span>
                )}
                <p className="mt-1.5 text-xs font-extrabold text-white">
                  Rp{pkg.amountIdr.toLocaleString('id-ID')}
                </p>
              </button>
            );
          })}
        </div>

        <div className="mt-3">
          <p className="text-[10px] font-extrabold uppercase text-zinc-400">Metode Pembayaran (Hybrid)</p>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {midtransEnabled && (
              <button
                onClick={() => setProvider('midtrans')}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold ${
                  provider === 'midtrans'
                    ? 'bg-sky-400 text-zinc-950'
                    : 'bg-[#07191C] text-zinc-300 ring-1 ring-[#164A52]'
                }`}
              >
                <CreditCard className="h-3.5 w-3.5" />
                <span>Midtrans (QRIS/VA)</span>
              </button>
            )}
            {xenditEnabled && (
              <button
                onClick={() => setProvider('xendit')}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold ${
                  provider === 'xendit'
                    ? 'bg-[#64F7B8] text-[#07191C]'
                    : 'bg-[#07191C] text-zinc-300 ring-1 ring-[#164A52]'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Xendit (E-Wallet/VA)</span>
              </button>
            )}
          </div>
        </div>

        {errorMsg && (
          <p className="mt-2.5 rounded-xl bg-rose-500/15 p-2.5 text-[11px] font-semibold text-rose-300">
            {errorMsg}
          </p>
        )}

        <button
          onClick={handleCheckout}
          disabled={loading}
          className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#64F7B8] py-3 text-xs font-black text-[#07191C] disabled:opacity-50"
        >
          <span>{loading ? 'Memproses Pembayaran...' : `Bayar Rp${selectedPkg.amountIdr.toLocaleString('id-ID')}`}</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
