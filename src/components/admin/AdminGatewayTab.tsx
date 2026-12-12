'use client';

import React, { useState } from 'react';
import { CheckCircle2, KeyRound, ShieldCheck } from 'lucide-react';

interface AdminGatewayTabProps {
  accessToken: string;
  onRefresh: () => Promise<void>;
  showToast: (msg: string) => void;
}

export default function AdminGatewayTab({
  accessToken,
  onRefresh,
  showToast,
}: AdminGatewayTabProps) {
  const [orderId, setOrderId] = useState('');
  const [busy, setBusy] = useState(false);
  const [resultJson, setResultJson] = useState<string | null>(null);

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
        body: JSON.stringify({ order_id: orderId.trim() }),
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
    <div className="space-y-3 text-xs">
      <div className="rounded-2xl border border-[#174A52] bg-[#07191C] p-4">
        <div className="flex items-center gap-2 font-black text-white">
          <ShieldCheck className="h-4 w-4 text-[#64F7B8]" />
          <span>Verifikasi & Rekonsiliasi Payment Gateway</span>
        </div>
        <p className="mt-1 text-[11px] text-zinc-400">
          Gunakan alat ini untuk mengecek status pembayaran QRIS/VA di gateway dan mencairkan Berlian/Koin secara otomatis jika webhook tertunda.
        </p>

        <form onSubmit={(e) => void handleManualVerify(e)} className="mt-3 flex gap-2">
          <input
            type="text"
            value={orderId}
            onChange={(e) => setOrderId(e.target.value)}
            placeholder="Masukkan Order ID (misal: NP-1734...)"
            className="flex-1 rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 font-mono text-white"
          />
          <button
            type="submit"
            disabled={busy || !orderId.trim()}
            className="rounded-xl bg-[#64F7B8] px-4 py-2 font-black text-[#05181B] disabled:opacity-50"
          >
            {busy ? 'Cek...' : 'Verifikasi'}
          </button>
        </form>

        {resultJson && (
          <pre className="mt-3 overflow-x-auto rounded-xl border border-[#154249] bg-[#051417] p-3 font-mono text-[10px] text-cyan-300">
            {resultJson}
          </pre>
        )}
      </div>

      <div className="rounded-2xl border border-[#174A52] bg-[#07191C] p-4 space-y-2">
        <div className="flex items-center gap-2 font-black text-white">
          <KeyRound className="h-4 w-4 text-cyan-300" />
          <span>Status Keamanan Endpoint Admin</span>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>Bearer JWT Session aktif diteruskan ke /api/admin/topup/verify-gateway</span>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>Mutasi saldo terkunci via RPC Security Definer & RLS</span>
        </div>
      </div>
    </div>
  );
}
