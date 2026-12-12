'use client';

import React, { useMemo, useState } from 'react';
import { Ban, Coins, Crown, Diamond, Search, ShieldAlert } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { AdminProfile, ConfirmDialogState } from './adminTypes';

interface AdminUsersTabProps {
  profiles: AdminProfile[];
  onRefresh: () => Promise<void>;
  showToast: (msg: string) => void;
  onRequestConfirm: (cfg: Omit<ConfirmDialogState, 'open'>) => void;
}

export default function AdminUsersTab({
  profiles,
  onRefresh,
  showToast,
  onRequestConfirm,
}: AdminUsersTabProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'google' | 'guest' | 'vip' | 'banned'>('all');
  const [editingUser, setEditingUser] = useState<AdminProfile | null>(null);
  const [coinDelta, setCoinDelta] = useState('0');
  const [diamondDelta, setDiamondDelta] = useState('0');
  const [reason, setReason] = useState('Penyesuaian Admin');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return profiles.filter((p) => {
      if (filter === 'google' && !p.email) return false;
      if (filter === 'guest' && Boolean(p.email)) return false;
      if (filter === 'vip' && !p.is_vip) return false;
      if (filter === 'banned' && !p.is_banned) return false;
      if (!q) return true;
      return (
        (p.username || '').toLowerCase().includes(q) ||
        (p.email || '').toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
      );
    });
  }, [profiles, search, filter]);

  const handleSaveBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    const cDelta = parseInt(coinDelta || '0', 10);
    const dDelta = parseInt(diamondDelta || '0', 10);
    if (Number.isNaN(cDelta) && Number.isNaN(dDelta)) return;

    setSaving(true);
    try {
      if (!Number.isNaN(cDelta) && cDelta !== 0) {
        const { error } = await supabase.rpc('admin_adjust_coins', {
          p_user_id: editingUser.id,
          p_delta_coins: cDelta,
          p_note: reason.trim() || 'Penyesuaian Admin',
        });
        if (error) throw new Error(error.message);
      }

      if (!Number.isNaN(dDelta) && dDelta !== 0) {
        const nextDiamonds = Math.max(0, Number(editingUser.diamonds || 0) + dDelta);
        const { error } = await supabase
          .from('profiles')
          .update({ diamonds: nextDiamonds })
          .eq('id', editingUser.id);
        if (error) throw new Error(error.message);
      }

      showToast(`Saldo ${editingUser.username || editingUser.email || 'pemain'} diperbarui!`);
      setEditingUser(null);
      setCoinDelta('0');
      setDiamondDelta('0');
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah saldo.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleVip = async (p: AdminProfile) => {
    const nextVip = !p.is_vip;
    const { error } = await supabase.from('profiles').update({ is_vip: nextVip }).eq('id', p.id);
    if (error) {
      showToast(error.message);
      return;
    }
    showToast(`Status VIP ${p.username || 'pemain'} -> ${nextVip ? 'AKTIF' : 'NONAKTIF'}`);
    await onRefresh();
  };

  const handleToggleBan = (p: AdminProfile) => {
    const nextBan = !p.is_banned;
    onRequestConfirm({
      title: nextBan ? 'Blokir Akun Pemain?' : 'Pulihkan Akun Pemain?',
      message: nextBan
        ? `Pemain ${p.username || p.email || p.id.slice(0, 8)} akan diblokir dari Leaderboard dan Komunitas.`
        : `Akses akun ${p.username || p.email || p.id.slice(0, 8)} akan dipulihkan.`,
      confirmLabel: nextBan ? 'Ya, Blokir' : 'Pulihkan',
      variant: nextBan ? 'danger' : 'primary',
      onConfirm: async () => {
        const { error } = await supabase.from('profiles').update({ is_banned: nextBan }).eq('id', p.id);
        if (error) {
          showToast(error.message);
          return;
        }
        showToast(nextBan ? 'Akun berhasil diblokir.' : 'Akun berhasil dipulihkan.');
        await onRefresh();
      },
    });
  };

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama pemain, email Google, atau UUID..."
          className="w-full rounded-xl border border-[#174A52] bg-[#051417] py-2 pl-8 pr-3 text-xs text-white"
        />
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {(
          [
            ['all', 'Semua'],
            ['google', 'Google'],
            ['guest', 'Tamu'],
            ['vip', 'VIP'],
            ['banned', 'Diblokir'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`rounded-xl px-3 py-1.5 text-[11px] font-bold transition ${
              filter === key
                ? 'bg-[#64F7B8] text-[#05181B]'
                : 'border border-[#174A52] bg-[#07191C] text-zinc-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="space-y-2.5">
        {filtered.map((p) => (
          <div
            key={p.id}
            className="rounded-2xl border border-[#174A52] bg-[#07191C] p-3.5 text-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate font-bold text-white">
                    {p.username || (p.email ? p.email.split('@')[0] : 'Tamu #' + p.id.slice(0, 6))}
                  </span>
                  {p.is_vip && (
                    <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-black text-amber-300">
                      VIP
                    </span>
                  )}
                  {p.is_banned && (
                    <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-black text-rose-300">
                      BANNED
                    </span>
                  )}
                </div>
                <div className="truncate text-[11px] text-zinc-400">
                  {p.email || 'Sesi Tamu (Belum Taut Google)'}
                </div>
              </div>

              <div className="shrink-0 text-right font-black">
                <div className="text-[#64F7B8]">
                  {Number(p.coins || 0).toLocaleString('id-ID')} Koin
                </div>
                <div className="text-[11px] text-cyan-300">
                  {Number(p.diamonds || 0).toLocaleString('id-ID')} Berlian
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingUser(p);
                  setCoinDelta('0');
                  setDiamondDelta('0');
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-[#0D333A] px-2.5 py-1.5 text-[11px] font-bold text-[#64F7B8]"
              >
                <Coins className="h-3.5 w-3.5" />
                Atur Saldo
              </button>
              <button
                type="button"
                onClick={() => void handleToggleVip(p)}
                className="inline-flex items-center gap-1 rounded-xl border border-amber-400/30 bg-amber-400/10 px-2.5 py-1.5 text-[11px] font-bold text-amber-300"
              >
                <Crown className="h-3.5 w-3.5" />
                {p.is_vip ? 'Cabut VIP' : 'Beri VIP'}
              </button>
              <button
                type="button"
                onClick={() => handleToggleBan(p)}
                className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold text-rose-300"
              >
                {p.is_banned ? <ShieldAlert className="h-3.5 w-3.5" /> : <Ban className="h-3.5 w-3.5" />}
                {p.is_banned ? 'Unban' : 'Ban'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => void handleSaveBalance(e)}
            className="w-full max-w-sm space-y-3 rounded-2xl border border-[#1B525C] bg-[#07191C] p-4 text-xs text-white shadow-2xl"
          >
            <h3 className="text-sm font-black">
              Atur Saldo: {editingUser.username || editingUser.email || 'Pemain'}
            </h3>
            <p className="text-[11px] text-zinc-400">
              Gunakan angka positif (misal 100) untuk menambah, atau negatif (misal -50) untuk mengurangi.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-bold text-[#64F7B8]">
                  <Coins className="h-3 w-3" /> Delta Koin
                </label>
                <input
                  type="number"
                  value={coinDelta}
                  onChange={(e) => setCoinDelta(e.target.value)}
                  className="w-full rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-bold text-cyan-300">
                  <Diamond className="h-3 w-3" /> Delta Berlian
                </label>
                <input
                  type="number"
                  value={diamondDelta}
                  onChange={(e) => setDiamondDelta(e.target.value)}
                  className="w-full rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 text-white"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-zinc-300">Catatan / Alasan</label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 text-white"
              />
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="flex-1 rounded-xl border border-[#1B525C] bg-[#0A252A] py-2 font-bold text-zinc-300"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 rounded-xl bg-[#64F7B8] py-2 font-black text-[#05181B]"
              >
                {saving ? 'Menyimpan...' : 'Simpan Saldo'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
