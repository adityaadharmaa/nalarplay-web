'use client';

import React, { useState } from 'react';
import { Gamepad2, Plus, Trash2, Upload } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { AdminGameItem, ConfirmDialogState } from './adminTypes';

interface AdminGamesTabProps {
  games: AdminGameItem[];
  onRefresh: () => Promise<void>;
  showToast: (msg: string) => void;
  onRequestConfirm: (cfg: Omit<ConfirmDialogState, 'open'>) => void;
}

export default function AdminGamesTab({
  games,
  onRefresh,
  showToast,
  onRequestConfirm,
}: AdminGamesTabProps) {
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [category, setCategory] = useState('Simulasi Bisnis');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<'RILIS' | 'SEGERA'>('RILIS');
  const [coverUrl, setCoverUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleUploadCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const ext = file.name.split('.').pop() || 'png';
      const filePath = `covers/${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from('game-assets').upload(filePath, file, {
        upsert: true,
      });
      if (error) throw new Error(error.message);
      const { data } = supabase.storage.from('game-assets').getPublicUrl(filePath);
      setCoverUrl(data.publicUrl);
      showToast('Cover game berhasil diunggah!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal unggah cover.');
    } finally {
      setUploading(false);
    }
  };

  const handleAddGame = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const cleanSlug =
        slug.trim() ||
        title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '');
      const { error } = await supabase.from('games').insert({
        title: title.trim(),
        slug: cleanSlug,
        category,
        description: description.trim(),
        status,
        is_active: status === 'RILIS',
        cover_url: coverUrl || null,
      });
      if (error) throw new Error(error.message);
      setTitle('');
      setSlug('');
      setDescription('');
      setCoverUrl('');
      showToast('Game baru ditambahkan ke katalog!');
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menambahkan game.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (g: AdminGameItem) => {
    const nextStatus = g.status === 'RILIS' ? 'SEGERA' : 'RILIS';
    const { error } = await supabase
      .from('games')
      .update({ status: nextStatus, is_active: nextStatus === 'RILIS' })
      .eq('id', g.id);
    if (error) {
      showToast(error.message);
      return;
    }
    showToast(`Status ${g.title} diubah ke ${nextStatus}.`);
    await onRefresh();
  };

  const handleDeleteGame = (g: AdminGameItem) => {
    onRequestConfirm({
      title: 'Hapus Game dari Katalog?',
      message: `Judul "${g.title}" akan dihapus permanen dari katalog portal.`,
      confirmLabel: 'Hapus Game',
      variant: 'danger',
      onConfirm: async () => {
        const { error } = await supabase.from('games').delete().eq('id', g.id);
        if (error) {
          showToast(error.message);
          return;
        }
        showToast('Game dihapus dari katalog.');
        await onRefresh();
      },
    });
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={(e) => void handleAddGame(e)}
        className="space-y-2.5 rounded-2xl border border-[#174A52] bg-[#07191C] p-3.5 text-xs"
      >
        <div className="flex items-center gap-2 font-black text-white">
          <Plus className="h-4 w-4 text-[#64F7B8]" />
          <span>Tambah Judul Simulasi Baru</span>
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Judul Game (misal: Juragan Kost & Properti)"
          className="w-full rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 text-white"
          required
        />

        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="Slug (opsional)"
            className="rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 text-white"
          />
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as 'RILIS' | 'SEGERA')}
            className="rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 text-white"
          >
            <option value="RILIS">RILIS</option>
            <option value="SEGERA">SEGERA</option>
          </select>
        </div>

        <input
          type="text"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="Kategori (Simulasi Bisnis / Manajemen / Tycoon)"
          className="w-full rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 text-white"
        />

        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Deskripsi singkat gameplay..."
          className="w-full rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 text-white"
        />

        <div className="flex items-center justify-between gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#1B525C] bg-[#0A292E] px-3 py-2 font-bold text-[#64F7B8]">
            <Upload className="h-3.5 w-3.5" />
            <span>{uploading ? 'Mengunggah...' : coverUrl ? 'Cover Siap ✓' : 'Unggah Cover'}</span>
            <input type="file" accept="image/*" onChange={(e) => void handleUploadCover(e)} className="hidden" />
          </label>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-[#64F7B8] px-4 py-2 font-black text-[#05181B]"
          >
            {saving ? 'Menyimpan...' : 'Simpan Game'}
          </button>
        </div>
      </form>

      <div className="space-y-2">
        {games.map((g) => (
          <div
            key={g.id}
            className="flex items-center justify-between gap-2 rounded-2xl border border-[#174A52] bg-[#07191C] p-3 text-xs"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0D3238] text-[#64F7B8]">
                <Gamepad2 className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="truncate font-bold text-white">{g.title}</div>
                <div className="truncate text-[11px] text-zinc-400">
                  {g.category || 'Simulasi'} • {g.slug || g.id.slice(0, 8)}
                </div>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleToggleStatus(g)}
                className={`rounded-lg px-2.5 py-1 text-[10px] font-black ${
                  g.status === 'RILIS'
                    ? 'bg-[#64F7B8]/20 text-[#64F7B8]'
                    : 'bg-amber-400/20 text-amber-300'
                }`}
              >
                {g.status || 'RILIS'}
              </button>
              <button
                type="button"
                onClick={() => handleDeleteGame(g)}
                className="rounded-lg bg-rose-500/15 p-1.5 text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
