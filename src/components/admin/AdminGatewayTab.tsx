'use client';

import React, { useEffect, useState } from 'react';
import { Diamond, Plus, Save, Server, ShieldCheck, Trash2 } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';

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

interface ServerCfFormState {
  total_idr: number;
  supporter_count: number;
  target_idr: number;
  milestone_1_idr: number;
  milestone_1_label: string;
  milestone_2_idr: number;
  milestone_2_label: string;
  milestone_3_idr: number;
  milestone_3_label: string;
}

const DEFAULT_PACKAGES: EditableTopupPackage[] = [
  { id: 'pkg-50', coins: 50, bonus: 0, price: 'Rp10.000', tag: '50 Berlian' },
  { id: 'pkg-150', coins: 140, bonus: 15, price: 'Rp25.000', tag: '140 Berlian' },
  { id: 'pkg-400', coins: 300, bonus: 60, price: 'Rp50.000', tag: '300 Berlian' },
];

const DEFAULT_CF_FORM: ServerCfFormState = {
  total_idr: 856000,
  supporter_count: 55,
  target_idr: 6000000,
  milestone_1_idr: 500000,
  milestone_1_label: 'Server 1 Bulan',
  milestone_2_idr: 1500000,
  milestone_2_label: 'Server 3 Bulan',
  milestone_3_idr: 6000000,
  milestone_3_label: 'Server 1 Tahun',
};

function mapDonationConfigToForm(
  cfg: Record<string, unknown>,
  prev: ServerCfFormState
): ServerCfFormState {
  const milestones = Array.isArray(cfg.milestones)
    ? (cfg.milestones as Array<{ amount?: unknown; label?: unknown }>)
    : [];

  return {
    total_idr: Number(cfg.currentAmount ?? cfg.current_amount ?? cfg.total_idr ?? prev.total_idr),
    supporter_count: Number(
      cfg.supporterCount ?? cfg.supporter_count ?? prev.supporter_count
    ),
    target_idr: Number(cfg.targetAmount ?? cfg.target_amount ?? cfg.target_idr ?? prev.target_idr),
    milestone_1_idr: Number(
      milestones[0]?.amount ?? cfg.milestone_1_idr ?? prev.milestone_1_idr
    ),
    milestone_1_label: String(
      milestones[0]?.label ?? cfg.milestone_1_label ?? prev.milestone_1_label
    ),
    milestone_2_idr: Number(
      milestones[1]?.amount ?? cfg.milestone_2_idr ?? prev.milestone_2_idr
    ),
    milestone_2_label: String(
      milestones[1]?.label ?? cfg.milestone_2_label ?? prev.milestone_2_label
    ),
    milestone_3_idr: Number(
      milestones[2]?.amount ?? cfg.milestone_3_idr ?? prev.milestone_3_idr
    ),
    milestone_3_label: String(
      milestones[2]?.label ?? cfg.milestone_3_label ?? prev.milestone_3_label
    ),
  };
}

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
  const [cfForm, setCfForm] = useState<ServerCfFormState>(DEFAULT_CF_FORM);
  const [savingCf, setSavingCf] = useState(false);

  useEffect(() => {
    apiFetch<{ ok?: boolean; config?: Record<string, unknown> }>('/api/donation/config', {
      cache: 'no-store',
    })
      .then((json) => {
        if (json?.ok && json?.config) {
          setCfForm((prev) => mapDonationConfigToForm(json.config!, prev));
        }
      })
      .catch(() => {});
  }, []);

  const handleSaveServerCf = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetAmount = Math.round(Number(cfForm.target_idr) || 0);
    if (targetAmount < 1000) {
      showToast('Target utama minimal Rp1.000.');
      return;
    }

    setSavingCf(true);
    try {
      const payload = {
        currentAmount: Math.max(0, Math.round(Number(cfForm.total_idr) || 0)),
        supporterCount: Math.max(0, Math.round(Number(cfForm.supporter_count) || 0)),
        targetAmount,
        milestones: [
          {
            amount: Math.max(0, Math.round(Number(cfForm.milestone_1_idr) || 0)),
            label: cfForm.milestone_1_label.trim() || 'Server 1 Bulan',
          },
          {
            amount: Math.max(0, Math.round(Number(cfForm.milestone_2_idr) || 0)),
            label: cfForm.milestone_2_label.trim() || 'Server 3 Bulan',
          },
          {
            amount: Math.max(0, Math.round(Number(cfForm.milestone_3_idr) || 0)),
            label: cfForm.milestone_3_label.trim() || 'Server 1 Tahun',
          },
        ],
      };

      const json = await apiFetch<{ ok?: boolean; config?: Record<string, unknown> }>(
        '/api/admin/donation/config',
        {
          method: 'POST',
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
          body: JSON.stringify(payload),
        }
      );

      if (json?.config) {
        setCfForm((prev) => mapDonationConfigToForm(json.config!, prev));
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('nalarplay:donation-paid'));
      }
      showToast('Pengaturan Dukung Biaya Server berhasil disimpan!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan biaya server.');
    } finally {
      setSavingCf(false);
    }
  };

  useEffect(() => {
    apiFetch<{ packages?: EditableTopupPackage[] }>('/api/topup/packages', {
      cache: 'no-store',
    })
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

  const handleAddPackage = () => {
    const nextNum = packages.length + 1;
    setPackages((prev) => [
      ...prev,
      {
        id: `pkg-${Date.now().toString().slice(-4)}`,
        coins: 650,
        bonus: 100,
        price: 'Rp100.000',
        tag: `Paket #${nextNum}`,
      },
    ]);
  };

  const handleRemovePackage = (idx: number) => {
    if (packages.length <= 1) {
      showToast('Minimal harus ada 1 paket top-up aktif.');
      return;
    }
    setPackages((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSavePackages = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPackages(true);
    try {
      const data = await apiFetch<{ packages?: EditableTopupPackage[] }>('/api/topup/packages', {
        method: 'POST',
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
        body: JSON.stringify({ packages }),
      });
      if (Array.isArray(data?.packages)) setPackages(data.packages);
      showToast('Paket Top-Up Berlian & harga berhasil disimpan!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan paket Berlian.');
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
      const data = await apiFetch<Record<string, unknown>>('/api/admin/topup/verify-gateway', {
        method: 'POST',
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
        body: JSON.stringify({ orderId: orderId.trim(), order_id: orderId.trim() }),
      });
      setResultJson(JSON.stringify(data, null, 2));
      showToast('Sinkronisasi gateway selesai!');
      await onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Verifikasi gagal.';
      setResultJson(JSON.stringify({ ok: false, error: msg }, null, 2));
      showToast(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {/* CRUD PAKET TOP-UP BERLIAN & HARGA */}
      <form
        onSubmit={handleSavePackages}
        className="space-y-3 rounded-2xl border border-[#174A52] bg-[#07191C] p-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-black text-white">
            <Diamond className="h-4 w-4 text-cyan-300" />
            <span>Atur Paket Top-Up Berlian</span>
          </div>
          <button
            type="button"
            onClick={handleAddPackage}
            className="inline-flex items-center gap-1 rounded-xl bg-[#0D3238] px-2.5 py-1.5 text-[11px] font-black text-[#64F7B8]"
          >
            <Plus className="h-3.5 w-3.5" /> Tambah Paket
          </button>
        </div>
        <p className="text-[11px] text-zinc-400">
          Tambah, ubah, atau hapus paket Berlian, bonus, label, dan harga Rupiah yang tampil di tab Dompet pemain.
        </p>

        <div className="space-y-2.5">
          {packages.map((pkg, idx) => (
            <div
              key={pkg.id || idx}
              className="space-y-2 rounded-xl border border-[#143F46] bg-[#051214] p-3"
            >
              <div className="flex items-center justify-between text-[11px] font-bold text-[#64F7B8]">
                <span>Paket #{idx + 1}</span>
                <div className="flex items-center gap-2">
                  <span className="text-zinc-500">{pkg.id}</span>
                  <button
                    type="button"
                    onClick={() => handleRemovePackage(idx)}
                    className="rounded bg-rose-500/15 p-1 text-rose-400 hover:bg-rose-500/25"
                    title="Hapus paket"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[10px] text-zinc-400">Jumlah Berlian</label>
                  <input
                    type="number"
                    min={1}
                    value={pkg.coins}
                    onChange={(e) => updatePkgField(idx, 'coins', Number(e.target.value))}
                    className="w-full rounded-lg border border-[#1B535D] bg-[#081E22] px-2.5 py-1.5 text-xs font-bold text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-zinc-400">Bonus Berlian</label>
                  <input
                    type="number"
                    min={0}
                    value={pkg.bonus}
                    onChange={(e) => updatePkgField(idx, 'bonus', Number(e.target.value))}
                    className="w-full rounded-lg border border-[#1B535D] bg-[#081E22] px-2.5 py-1.5 text-xs font-bold text-cyan-300"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-zinc-400">Harga (Rp)</label>
                  <input
                    type="text"
                    value={pkg.price}
                    onChange={(e) => updatePkgField(idx, 'price', e.target.value)}
                    placeholder="Rp10.000"
                    className="w-full rounded-lg border border-[#1B535D] bg-[#081E22] px-2.5 py-1.5 text-xs font-bold text-amber-300"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-zinc-400">Label Badge</label>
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
          <span>{savingPackages ? 'Menyimpan Paket...' : 'Simpan Semua Paket Top-Up'}</span>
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

      {/* Pengaturan Crowdfunding Dukung Biaya Server */}
      <form
        onSubmit={(e) => void handleSaveServerCf(e)}
        className="space-y-3 rounded-2xl border border-[#174A52] bg-[#07191C] p-4 text-xs"
      >
        <div className="flex items-center gap-2 font-black text-white">
          <Server className="h-4 w-4 text-sky-400" />
          <span>Pengaturan Dukung Biaya Server (Tab Komunitas)</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-[10px] font-bold text-zinc-400">Dana Terkumpul (Rp)</label>
            <input
              type="number"
              min={0}
              value={cfForm.total_idr}
              onChange={(e) => setCfForm({ ...cfForm, total_idr: Number(e.target.value) })}
              className="w-full rounded-xl border border-[#1B535D] bg-[#051214] px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-bold text-zinc-400">Jumlah Pendukung</label>
            <input
              type="number"
              min={0}
              value={cfForm.supporter_count}
              onChange={(e) => setCfForm({ ...cfForm, supporter_count: Number(e.target.value) })}
              className="w-full rounded-xl border border-[#1B535D] bg-[#051214] px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-bold text-zinc-400">Target Utama (Rp)</label>
            <input
              type="number"
              min={1000}
              value={cfForm.target_idr}
              onChange={(e) => setCfForm({ ...cfForm, target_idr: Number(e.target.value) })}
              className="w-full rounded-xl border border-[#1B535D] bg-[#051214] px-3 py-2 text-white"
            />
          </div>
          <div className="flex items-center rounded-xl border border-[#1B535D] bg-[#051214] px-3 py-2 text-[10px] text-zinc-400">
            Metode Donasi: QRIS Rupiah Otomatis (+1 Berlian / Rp1.000)
          </div>
        </div>

        <div className="space-y-2 border-t border-[#143E46] pt-2.5">
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={0}
              value={cfForm.milestone_1_idr}
              onChange={(e) => setCfForm({ ...cfForm, milestone_1_idr: Number(e.target.value) })}
              placeholder="Milestone 1 (Rp)"
              className="rounded-xl border border-[#1B535D] bg-[#051214] px-2.5 py-1.5 text-white"
            />
            <input
              type="text"
              value={cfForm.milestone_1_label}
              onChange={(e) => setCfForm({ ...cfForm, milestone_1_label: e.target.value })}
              placeholder="Label Milestone 1"
              className="rounded-xl border border-[#1B535D] bg-[#051214] px-2.5 py-1.5 text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={0}
              value={cfForm.milestone_2_idr}
              onChange={(e) => setCfForm({ ...cfForm, milestone_2_idr: Number(e.target.value) })}
              placeholder="Milestone 2 (Rp)"
              className="rounded-xl border border-[#1B535D] bg-[#051214] px-2.5 py-1.5 text-white"
            />
            <input
              type="text"
              value={cfForm.milestone_2_label}
              onChange={(e) => setCfForm({ ...cfForm, milestone_2_label: e.target.value })}
              placeholder="Label Milestone 2"
              className="rounded-xl border border-[#1B535D] bg-[#051214] px-2.5 py-1.5 text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={0}
              value={cfForm.milestone_3_idr}
              onChange={(e) => setCfForm({ ...cfForm, milestone_3_idr: Number(e.target.value) })}
              placeholder="Milestone 3 (Rp)"
              className="rounded-xl border border-[#1B535D] bg-[#051214] px-2.5 py-1.5 text-white"
            />
            <input
              type="text"
              value={cfForm.milestone_3_label}
              onChange={(e) => setCfForm({ ...cfForm, milestone_3_label: e.target.value })}
              placeholder="Label Milestone 3"
              className="rounded-xl border border-[#1B535D] bg-[#051214] px-2.5 py-1.5 text-white"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingCf}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-400 py-2.5 text-xs font-black text-[#041417] disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          <span>{savingCf ? 'Menyimpan...' : 'Simpan Pengaturan Biaya Server'}</span>
        </button>
      </form>
    </div>
  );
}
