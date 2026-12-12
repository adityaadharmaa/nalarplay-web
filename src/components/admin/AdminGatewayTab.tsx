'use client';

import React, { useEffect, useState } from 'react';
import { Diamond, Save, ShieldCheck } from 'lucide-react';

interface AdminGatewayTabProps {
  accessToken: string;
  onRefresh: () => Promise<void>;
  showToast: (msg: string) => void;
}

interface EditableTopupPackage {
  id: string;
  coins: number;
  bonus: number;
  price: string;
  tag: string;
}

const DEFAULT_PACKAGES: EditableTopupPackage[] = [
  { id: 'pkg-50', coins: 50, bonus: 0, price: 'Rp10.000', tag: '50 Berlian' },
  { id: 'pkg-150', coins: 140, bonus: 15, price: 'Rp25.000', tag: '140 Berlian' },
  { id: 'pkg-400', coins: 300, bonus: 60, price: 'Rp50.000', tag: '300 Berlian' },
];

export default function AdminGatewayTab({
  accessToken,
  onRefresh,
  showToast,
}: AdminGatewayTabProps) {
  const [orderId, setOrderId] = useState('');
  const [busy, setBusy] = useState(false);
  const [resultJson, setResultJson] = useState<string | null>(null);

  const [packages, setPackages] = useState<EditableTopupPackage[]>(DEFAULT_PACKAGES);
  const [savingPackages, setSavingPackages] = useState(false);

  useEffect(() => {
    fetch('/api/topup/packages', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data?.packages) && data.packages.length > 0) {
          setPackages(data.packages);
        }
      })
      .catch(() => {});
  }, []);

  const updatePkgField = (idx: number, field: keyof EditableTopupPackage, value: string | number) => {
    setPackages((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item))
    );
  };

  const handleSavePackages = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPackages(true);
    try {
      const res = await fetch('/api/topup/packages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({ packages }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || 'Gagal menyimpan paket Berlian.');
      } else {
        if (Array.isArray(data?.packages)) setPackages(data.packages);
        showToast('Paket Top-Up Berlian & harga berhasil disimpan!');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghubungi server.');
    } finally {
      setSavingPackages(false);
    }
  };

  const handleManualVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderId.trim()) return;
    setBusy(true);
    setResultJson(null);
    try {
      const res = await fetch('/api/admin/topup/verify-gateway', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({ orderId: orderId.trim(), order_id: orderId.trim() }),
      });
      const data = await res.json();
      setResultJson(JSON.stringify(data, null, 2));
      if (!res.ok) {
        showToast(data?.error || 'Verifikasi gagal.');
      } else {
        showToast('Sinkronisasi gateway selesai!');
        await onRefresh();
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghubungi server.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {/* EDITOR PAKET TOP-UP BERLIAN & HARGA */}
      <form onSubmit={handleSavePackages} className="rounded-2xl border border-[#174A52] bg-[#07191C] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-black text-white">
            <Diamond className="h-4 w-4 text-cyan-300" />
            <span>Atur Paket Top-Up Berlian & Harga</span>
          </div>
          <span className="rounded-full bg-[#64F7B8]/15 px-2 py-0.5 text-[10px] font-bold text-[#64F7B8]">
            Live Sync
          </span>
        </div>
        <p className="text-[11px] text-zinc-400">
          Ubah jumlah Berlian, bonus, label, dan harga Rupiah yang tampil di tab Dompet pengguna.
        </p>

        <div className="space-y-2.5">
          {packages.map((pkg, idx) => (
            <div key={pkg.id || idx} className="rounded-xl border border-[#143F46] bg-[#051214] p-3 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#64F7B8]">
                <span>Paket #{idx + 1}</span>
                <span className="text-zinc-500">{pkg.id}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-zinc-400 mb-1">Jumlah Berlian</label>
                  <input
                    type="number"
                    min={1}
                    value={pkg.coins}
                    onChange={(e) => updatePkgField(idx, 'coins', Number(e.target.value))}
                    className="w-full rounded-lg border border-[#1B535D] bg-[#081E22] px-2.5 py-1.5 text-xs font-bold text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-zinc-400 mb-1">Bonus Berlian</label>
                  <input
                    type="number"
                    min={0}
                    value={pkg.bonus}
                    onChange={(e) => updatePkgField(idx, 'bonus', Number(e.target.value))}
                    className="w-full rounded-lg border border-[#1B535D] bg-[#081E22] px-2.5 py-1.5 text-xs font-bold text-cyan-300"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-zinc-400 mb-1">Harga (Rp)</label>
                  <input
                    type="text"
                    value={pkg.price}
                    onChange={(e) => updatePkgField(idx, 'price', e.target.value)}
                    placeholder="Rp10.000"
                    className="w-full rounded-lg border border-[#1B535D] bg-[#081E22] px-2.5 py-1.5 text-xs font-bold text-amber-300"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-zinc-400 mb-1">Label Badge</label>
                  <input
                    type="text"
                    value={pkg.tag}
                    onChange={(e) => updatePkgField(idx, 'tag', e.target.value)}
                    placeholder="50 Berlian"
                    className="w-full rounded-lg border border-[#1B535D] bg-[#081E22] px-2.5 py-1.5 text-xs font-bold text-white"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        <button
          type="submit"
          disabled={savingPackages}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#64F7B8] py-2.5 text-xs font-black text-[#041417] transition hover:brightness-105 disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          <span>{savingPackages ? 'Menyimpan Paket...' : 'Simpan Paket Top-Up'}</span>
        </button>
      </form>

      {/* VERIFIKASI & REKONSILIASI PAYMENT GATEWAY */}
      <div className="rounded-2xl border border-[#174A52] bg-[#07191C] p-4">
        <div className="flex items-center gap-2 font-black text-white">
          <ShieldCheck className="h-4 w-4 text-[#64F7B8]" />
          <span>Verifikasi & Rekonsiliasi Payment Gateway</span>
        </div>
        <p className="mt-1 text-[11px] text-zinc-400">
          Masukkan Order ID (contoh: NP-MID-...) untuk menyinkronkan status dari Midtrans dan mengkreditkan saldo secara manual.
        </p>

        <form onSubmit={handleManualVerify} className="mt-3 flex gap-2">
          <input
            type="text"
            value={orderId}
            onChange={(e) => setOrderId(e.target.value)}
            placeholder="NP-MID-..."
            className="flex-1 rounded-xl border border-[#1B535D] bg-[#051214] px-3 py-2 text-xs text-white placeholder:text-zinc-500"
          />
          <button
            type="submit"
            disabled={busy || !orderId.trim()}
            className="rounded-xl bg-[#64F7B8] px-4 py-2 text-xs font-black text-[#041417] disabled:opacity-50"
          >
            {busy ? 'Cek...' : 'Verifikasi'}
          </button>
        </form>

        {resultJson && (
          <pre className="mt-3 max-h-48 overflow-auto rounded-xl border border-[#143F46] bg-[#051214] p-2.5 text-[10px] text-zinc-300">
            {resultJson}
          </pre>
        )}
      </div>
    </div>
  );
}
