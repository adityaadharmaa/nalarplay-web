'use client';

import React, { useMemo, useState } from 'react';
import { CheckCircle2, RefreshCw, Search, ShieldCheck, Trash2, XCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { AdminProfile, AdminTopupTx, ConfirmDialogState } from './adminTypes';

interface AdminTopupTabProps {
  transactions: AdminTopupTx[];
  profilesMap: Record<string, AdminProfile>;
  accessToken: string;
  onRefresh: () => Promise<void>;
  showToast: (msg: string) => void;
  onRequestConfirm: (cfg: Omit<ConfirmDialogState, 'open'>) => void;
}

export default function AdminTopupTab({
  transactions,
  profilesMap,
  accessToken,
  onRefresh,
  showToast,
  onRequestConfirm,
}: AdminTopupTabProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'credited' | 'rejected'>('all');
  const [busyOrder, setBusyOrder] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      const st = (tx.status || 'pending').toLowerCase();
      if (statusFilter === 'pending' && !['pending', 'paid', 'waiting'].includes(st)) return false;
      if (statusFilter === 'credited' && !['credited', 'settlement'].includes(st)) return false;
      if (statusFilter === 'rejected' && !['rejected', 'expired', 'failed', 'cancelled'].includes(st)) {
        return false;
      }
      if (!q) return true;
      const prof = profilesMap[tx.user_id];
      return (
        tx.order_id.toLowerCase().includes(q) ||
        (tx.package_name || '').toLowerCase().includes(q) ||
        (prof?.email || '').toLowerCase().includes(q) ||
        (prof?.username || '').toLowerCase().includes(q)
      );
    });
  }, [transactions, profilesMap, search, statusFilter]);

  const handleCreditTx = async (tx: AdminTopupTx) => {
    setBusyOrder(tx.order_id);
    try {
      const { error } = await supabase.rpc('credit_topup_by_order_id', {
        p_order_id: tx.order_id,
      });
      if (error) throw new Error(error.message);
      showToast(`Top-up ${tx.order_id} berhasil dicairkan!`);
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mencairkan top-up.');
    } finally {
      setBusyOrder(null);
    }
  };

  const handleVerifyGateway = async (tx: AdminTopupTx) => {
    setBusyOrder(tx.order_id);
    try {
      const res = await fetch('/api/admin/topup/verify-gateway', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({ orderId: tx.order_id, order_id: tx.order_id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Verifikasi gateway gagal.');
      showToast(data?.message || `Status gateway ${tx.order_id}: ${data?.status || 'terverifikasi'}`);
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal cek gateway.');
    } finally {
      setBusyOrder(null);
    }
  };

  const handleRejectTx = (tx: AdminTopupTx) => {
    onRequestConfirm({
      title: 'Tolak Transaksi Top-Up?',
      message: `Transaksi ${tx.order_id} (${tx.package_name || 'Paket'}) akan ditandai ditolak tanpa menambah saldo.`,
      confirmLabel: 'Ya, Tolak',
      variant: 'danger',
      onConfirm: async () => {
        const { error } = await supabase
          .from('topup_transactions')
          .update({ status: 'rejected' })
          .eq('id', tx.id);
        if (error) {
          showToast(error.message);
          return;
        }
        showToast(`Transaksi ${tx.order_id} ditolak.`);
        await onRefresh();
      },
    });
  };

  const handleDeleteTx = (tx: AdminTopupTx) => {
    onRequestConfirm({
      title: 'Hapus Riwayat Transaksi?',
      message: `Catatan order ${tx.order_id} akan dihapus permanen dari log database.`,
      confirmLabel: 'Hapus Permanen',
      variant: 'danger',
      onConfirm: async () => {
        const { error } = await supabase.from('topup_transactions').delete().eq('id', tx.id);
        if (error) {
          showToast(error.message);
          return;
        }
        showToast(`Catatan ${tx.order_id} dihapus.`);
        await onRefresh();
      },
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari Order ID, paket, atau email..."
            className="w-full rounded-xl border border-[#174A52] bg-[#051417] py-2 pl-8 pr-3 text-xs text-white"
          />
        </div>
        <button
          type="button"
          onClick={() => void onRefresh()}
          className="rounded-xl border border-[#174A52] bg-[#07191C] px-3 text-[#64F7B8]"
          title="Muat ulang transaksi"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {(
          [
            ['all', 'Semua'],
            ['pending', 'Pending'],
            ['credited', 'Selesai'],
            ['rejected', 'Ditolak'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setStatusFilter(key)}
            className={`rounded-xl px-3 py-1.5 text-[11px] font-bold transition ${
              statusFilter === key
                ? 'bg-[#64F7B8] text-[#05181B]'
                : 'border border-[#174A52] bg-[#07191C] text-zinc-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#174A52] bg-[#07191C] p-6 text-center text-xs text-zinc-400">
          Tidak ada transaksi top-up yang cocok.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((tx) => {
            const prof = profilesMap[tx.user_id];
            const st = (tx.status || 'pending').toLowerCase();
            const isCredited = ['credited', 'settlement'].includes(st);
            const isRejected = ['rejected', 'expired', 'failed', 'cancelled'].includes(st);

            return (
              <div
                key={tx.id}
                className="rounded-2xl border border-[#174A52] bg-[#07191C] p-3.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-[11px] font-bold text-cyan-300">{tx.order_id}</div>
                    <div className="mt-0.5 font-bold text-white">
                      {tx.package_name || 'Paket Top-Up'} •{' '}
                      <span className="text-[#64F7B8]">
                        Rp{Number(tx.amount_idr || 0).toLocaleString('id-ID')}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-zinc-400">
                      {prof?.display_name || prof?.username || prof?.email || tx.user_id.slice(0, 8)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded-lg px-2 py-0.5 text-[10px] font-black uppercase ${
                        isCredited
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : isRejected
                            ? 'bg-rose-500/15 text-rose-300'
                            : 'bg-amber-400/15 text-amber-300'
                      }`}
                    >
                      {st}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteTx(tx)}
                      className="rounded-lg bg-rose-500/15 p-1 text-rose-400 hover:bg-rose-500/25"
                      title="Hapus catatan order"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {!isCredited && !isRejected && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyOrder === tx.order_id}
                      onClick={() => void handleCreditTx(tx)}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#64F7B8] px-3 py-1.5 text-[11px] font-black text-[#05181B] disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Setujui & Cairkan
                    </button>
                    <button
                      type="button"
                      disabled={busyOrder === tx.order_id}
                      onClick={() => void handleVerifyGateway(tx)}
                      className="inline-flex items-center gap-1 rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-2.5 py-1.5 text-[11px] font-bold text-cyan-300 disabled:opacity-50"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Cek Gateway
                    </button>
                    <button
                      type="button"
                      disabled={busyOrder === tx.order_id}
                      onClick={() => handleRejectTx(tx)}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold text-rose-300 disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Tolak
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
