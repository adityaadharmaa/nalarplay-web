'use client';

import React, { useMemo, useState } from 'react';
import {
  Ban,
  Coins,
  Crown,
  Diamond,
  Edit3,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import type { AdminProfile, ConfirmDialogState } from './adminTypes';

interface AdminUsersTabProps {
  profiles: AdminProfile[];
  onRefresh: () => Promise<void>;
  onMutateLocalProfiles?: React.Dispatch<React.SetStateAction<AdminProfile[]>>;
  showToast: (msg: string) => void;
  onRequestConfirm: (cfg: Omit<ConfirmDialogState, 'open'>) => void;
}

async function mutatePlayer(id: string, body: Record<string, unknown>) {
  try {
    return await apiFetch(`/api/admin/players/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('404') || msg.includes('405') || msg.includes('not found')) {
      return await apiFetch(`/api/admin/players/${id}`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
    }
    throw err;
  }
}

export default function AdminUsersTab({
  profiles,
  onRefresh,
  onMutateLocalProfiles,
  showToast,
  onRequestConfirm,
}: AdminUsersTabProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'google' | 'guest' | 'vip' | 'banned'>('all');
  const [editingUser, setEditingUser] = useState<AdminProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [exactCoins, setExactCoins] = useState('0');
  const [exactDiamonds, setExactDiamonds] = useState('0');
  const [editVip, setEditVip] = useState(false);
  const [editBanned, setEditBanned] = useState(false);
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
        (p.display_name || '').toLowerCase().includes(q) ||
        (p.email || '').toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
      );
    });
  }, [profiles, search, filter]);

  const openEditUser = (p: AdminProfile) => {
    setEditingUser(p);
    setEditName(p.display_name || p.username || '');
    setExactCoins(String(Number(p.coins || 0)));
    setExactDiamonds(String(Number(p.diamonds || 0)));
    setEditVip(Boolean(p.is_vip));
    setEditBanned(Boolean(p.is_banned));
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    const nextCoins = Math.max(0, parseInt(exactCoins || '0', 10) || 0);
    const nextDiamonds = Math.max(0, parseInt(exactDiamonds || '0', 10) || 0);
    const cleanName = editName.trim();

    setSaving(true);
    try {
      const updatePayload: Record<string, unknown> = {
        coins: nextCoins,
        diamonds: nextDiamonds,
        is_vip: editVip,
        is_banned: editBanned,
      };
      if (cleanName) {
        updatePayload.username = cleanName;
        updatePayload.full_name = cleanName;
        updatePayload.display_name = cleanName;
      }

      await mutatePlayer(editingUser.id, updatePayload);
      if (onMutateLocalProfiles) {
        onMutateLocalProfiles((prev) =>
          prev.map((item) =>
            item.id === editingUser.id
              ? {
                  ...item,
                  coins: nextCoins,
                  diamonds: nextDiamonds,
                  is_vip: editVip,
                  is_banned: editBanned,
                  ...(cleanName ? { username: cleanName, display_name: cleanName } : {}),
                }
              : item
          )
        );
      } else {
        await onRefresh();
      }
      showToast(`Data & saldo ${cleanName || editingUser.email || 'pemain'} berhasil disimpan!`);
      setEditingUser(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan perubahan pemain.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleVip = async (p: AdminProfile) => {
    const nextVip = !p.is_vip;
    try {
      await mutatePlayer(p.id, { is_vip: nextVip });
      if (onMutateLocalProfiles) {
        onMutateLocalProfiles((prev) =>
          prev.map((item) => (item.id === p.id ? { ...item, is_vip: nextVip } : item))
        );
      } else {
        await onRefresh();
      }
      showToast(`Status VIP ${p.display_name || p.username || 'pemain'} -> ${nextVip ? 'AKTIF' : 'NONAKTIF'}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah status VIP.');
    }
  };

  const handleToggleBan = (p: AdminProfile) => {
    const nextBan = !p.is_banned;
    onRequestConfirm({
      title: nextBan ? 'Blokir Akun Pemain?' : 'Pulihkan Akun Pemain?',
      message: nextBan
        ? `Pemain ${p.display_name || p.username || p.email || p.id.slice(0, 8)} akan diblokir dari Leaderboard dan Komunitas.`
        : `Akses akun ${p.display_name || p.username || p.email || p.id.slice(0, 8)} akan dipulihkan.`,
      confirmLabel: nextBan ? 'Ya, Blokir' : 'Pulihkan',
      variant: nextBan ? 'danger' : 'primary',
      onConfirm: async () => {
        try {
          await mutatePlayer(p.id, { is_banned: nextBan });
          if (onMutateLocalProfiles) {
            onMutateLocalProfiles((prev) =>
              prev.map((item) => (item.id === p.id ? { ...item, is_banned: nextBan } : item))
            );
          } else {
            await onRefresh();
          }
          showToast(nextBan ? 'Akun berhasil diblokir.' : 'Akun berhasil dipulihkan.');
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Gagal mengubah status blokir.');
        }
      },
    });
  };

  const handleDeleteProfile = (p: AdminProfile) => {
    onRequestConfirm({
      title: 'Hapus Akun Pemain?',
      message: `Akun ${p.display_name || p.username || p.email || p.id.slice(0, 8)} akan dihapus permanen dari sistem.`,
      confirmLabel: 'Hapus Akun',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await apiFetch(`/api/admin/players/${p.id}`, {
            method: 'DELETE',
          });
          if (onMutateLocalProfiles) {
            onMutateLocalProfiles((prev) => prev.filter((item) => item.id !== p.id));
          } else {
            await onRefresh();
          }
          showToast('Akun pemain berhasil dihapus.');
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Gagal menghapus akun pemain.');
        }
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
        {filtered.map((p) => {
          const shownName =
            p.display_name ||
            p.username ||
            (p.email ? p.email.split('@')[0] : 'Tamu #' + p.id.slice(0, 6));
          return (
            <div
              key={p.id}
              className="rounded-2xl border border-[#174A52] bg-[#07191C] p-3.5 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  {p.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.avatar_url}
                      alt={shownName}
                      className="h-9 w-9 shrink-0 rounded-xl object-cover ring-1 ring-[#1E5964]"
                    />
                  ) : (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0D333A] font-black text-[#64F7B8]">
                      {shownName.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-bold text-white">{shownName}</span>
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

              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openEditUser(p)}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#0D333A] px-2.5 py-1.5 text-[11px] font-bold text-[#64F7B8]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit & Saldo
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
                <button
                  type="button"
                  onClick={() => handleDeleteProfile(p)}
                  className="ml-auto rounded-xl bg-rose-500/15 p-1.5 text-rose-400 hover:bg-rose-500/25"
                  title="Hapus akun pemain"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => void handleSaveUser(e)}
            className="w-full max-w-sm space-y-3 rounded-2xl border border-[#1B525C] bg-[#07191C] p-4 text-xs text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-[#64F7B8]">Edit Profil & Saldo Pemain</h3>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="rounded-lg bg-[#0D3036] p-1 text-zinc-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-zinc-300">Nama Tampilan</label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Nama pemain..."
                className="w-full rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-bold text-[#64F7B8]">
                  <Coins className="h-3 w-3" /> Total Koin
                </label>
                <input
                  type="number"
                  min={0}
                  value={exactCoins}
                  onChange={(e) => setExactCoins(e.target.value)}
                  className="w-full rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 font-bold text-white"
                />
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-bold text-cyan-300">
                  <Diamond className="h-3 w-3" /> Total Berlian
                </label>
                <input
                  type="number"
                  min={0}
                  value={exactDiamonds}
                  onChange={(e) => setExactDiamonds(e.target.value)}
                  className="w-full rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 font-bold text-white"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEditVip(!editVip)}
                className={`flex-1 rounded-xl border py-2 font-bold ${
                  editVip
                    ? 'border-amber-400 bg-amber-400/20 text-amber-300'
                    : 'border-[#1B525C] bg-[#051417] text-zinc-400'
                }`}
              >
                {editVip ? '★ Status VIP: AKTIF' : 'Status VIP: Nonaktif'}
              </button>
              <button
                type="button"
                onClick={() => setEditBanned(!editBanned)}
                className={`flex-1 rounded-xl border py-2 font-bold ${
                  editBanned
                    ? 'border-rose-500 bg-rose-500/20 text-rose-300'
                    : 'border-[#1B525C] bg-[#051417] text-zinc-400'
                }`}
              >
                {editBanned ? '⛔ Diblokir' : 'Akses Normal'}
              </button>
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
                {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
