'use client';

import React, { useState } from 'react';
import { Edit3, Gamepad2, Plus, Save, Trash2, Upload, X } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import type { AdminGameItem, ConfirmDialogState } from './adminTypes';

interface AdminGamesTabProps {
  games: AdminGameItem[];
  onRefresh: () => Promise<void>;
  onMutateLocalGames?: React.Dispatch<React.SetStateAction<AdminGameItem[]>>;
  showToast: (msg: string) => void;
  onRequestConfirm: (cfg: Omit<ConfirmDialogState, 'open'>) => void;
}

function normalizeGameStatus(raw?: string | null): 'published' | 'coming_soon' | 'maintenance' {
  const s = (raw || '').toLowerCase();
  if (s === 'published' || s === 'rilis') return 'published';
  if (s === 'maintenance') return 'maintenance';
  return 'coming_soon';
}

async function updateGameViaApi(id: string, body: Record<string, unknown>) {
  try {
    return await apiFetch(`/api/admin/games/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('405') || msg.includes('method')) {
      return await apiFetch(`/api/admin/games/${id}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      });
    }
    throw err;
  }
}

export default function AdminGamesTab({
  games,
  onRefresh,
  onMutateLocalGames,
  showToast,
  onRequestConfirm,
}: AdminGamesTabProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [category, setCategory] = useState('Simulasi Bisnis');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<'published' | 'coming_soon' | 'maintenance'>('published');
  const [sortOrder, setSortOrder] = useState('0');
  const [coverUrl, setCoverUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setSlug('');
    setCategory('Simulasi Bisnis');
    setDescription('');
    setStatus('published');
    setSortOrder('0');
    setCoverUrl('');
  };

  const startEditGame = (g: AdminGameItem) => {
    setEditingId(g.id);
    setTitle(g.title || '');
    setSlug(g.slug || '');
    setCategory(g.category || 'Simulasi Bisnis');
    setDescription(g.description || '');
    setStatus(normalizeGameStatus(g.status));
    setSortOrder(String(g.sort_order ?? 0));
    setCoverUrl(g.cover_url || '');
  };

  const handleUploadCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const cleanSlug =
        slug.trim() ||
        (title.trim()
          ? title
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/(^-|-$)/g, '')
          : 'game');

      const signed = await apiFetch<{
        ok?: boolean;
        signedUrl?: string;
        publicUrl?: string;
        url?: string;
      }>('/api/admin/games/upload-cover-url', {
        method: 'POST',
        body: JSON.stringify({
          fileName: file.name,
          contentType: file.type || 'image/png',
          fileSize: file.size,
          gameSlug: cleanSlug,
        }),
      });

      if (!signed?.signedUrl) {
        throw new Error('Gagal mendapatkan signed URL cover game.');
      }

      const putRes = await fetch(signed.signedUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': file.type || 'image/png',
          'x-upsert': 'true',
        },
        body: file,
      });

      if (!putRes.ok) {
        throw new Error(`Gagal mengunggah cover ke storage (${putRes.status}).`);
      }

      const nextUrl = signed.publicUrl || signed.url || '';
      if (!nextUrl) {
        throw new Error('URL publik cover tidak ditemukan.');
      }
      setCoverUrl(nextUrl);
      showToast('Cover game berhasil diunggah!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal unggah cover.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitGame = async (e: React.FormEvent) => {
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
      const parsedSort = parseInt(sortOrder || '0', 10) || 0;
      const cleanCover = coverUrl.trim() || null;

      const payload = {
        title: title.trim(),
        slug: cleanSlug,
        category: category.trim() || 'Simulasi Bisnis',
        description: description.trim(),
        status,
        is_active: status === 'published',
        sortOrder: parsedSort,
        sort_order: parsedSort,
        coverUrl: cleanCover,
        cover_url: cleanCover,
      };

      if (editingId) {
        await updateGameViaApi(editingId, payload);
        if (onMutateLocalGames) {
          onMutateLocalGames((prev) =>
            prev.map((item) =>
              item.id === editingId
                ? {
                    ...item,
                    title: payload.title,
                    slug: payload.slug,
                    category: payload.category,
                    description: payload.description,
                    status: payload.status,
                    is_active: payload.is_active,
                    sort_order: parsedSort,
                    cover_url: cleanCover,
                  }
                : item
            )
          );
        } else {
          await onRefresh();
        }
        showToast(`Game "${payload.title}" berhasil diperbarui!`);
      } else {
        await apiFetch('/api/admin/games', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast(`Game baru "${payload.title}" ditambahkan ke katalog!`);
        await onRefresh();
      }

      resetForm();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan game.');
    } finally {
      setSaving(false);
    }
  };

  const handleApproveDevBuild = async (g: AdminGameItem, approve: boolean) => {
    const nextReview = approve ? 'approved' : 'rejected';
    const nextStatus = approve ? 'published' : 'coming_soon';
    try {
      await updateGameViaApi(g.id, {
        review_status: nextReview,
        reviewStatus: nextReview,
        status: nextStatus,
        is_active: approve,
      });
      if (onMutateLocalGames) {
        onMutateLocalGames((prev) =>
          prev.map((item) =>
            item.id === g.id
              ? { ...item, review_status: nextReview, status: nextStatus, is_active: approve }
              : item
          )
        );
      } else {
        await onRefresh();
      }
      showToast(
        approve
          ? `Game "${g.title}" disetujui & tayang di katalog Beranda!`
          : `Build "${g.title}" ditolak.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memproses status build.');
    }
  };

  const handleToggleStatus = async (g: AdminGameItem) => {
    const cur = normalizeGameStatus(g.status);
    const nextStatus = cur === 'published' ? 'coming_soon' : 'published';
    try {
      await updateGameViaApi(g.id, {
        status: nextStatus,
        is_active: nextStatus === 'published',
      });
      if (onMutateLocalGames) {
        onMutateLocalGames((prev) =>
          prev.map((item) =>
            item.id === g.id
              ? { ...item, status: nextStatus, is_active: nextStatus === 'published' }
              : item
          )
        );
      } else {
        await onRefresh();
      }
      showToast(`Status ${g.title} diubah ke ${nextStatus === 'published' ? 'RILIS' : 'SEGERA'}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah status game.');
    }
  };

  const handleDeleteGame = (g: AdminGameItem) => {
    onRequestConfirm({
      title: 'Hapus Game dari Katalog?',
      message: `Judul "${g.title}" akan dihapus permanen dari katalog portal.`,
      confirmLabel: 'Hapus Game',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await apiFetch(`/api/admin/games/${g.id}`, {
            method: 'DELETE',
          });
          if (editingId === g.id) resetForm();
          if (onMutateLocalGames) {
            onMutateLocalGames((prev) => prev.filter((item) => item.id !== g.id));
          } else {
            await onRefresh();
          }
          showToast('Game dihapus dari katalog.');
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Gagal menghapus game.');
        }
      },
    });
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={(e) => void handleSubmitGame(e)}
        className="space-y-2.5 rounded-2xl border border-[#174A52] bg-[#07191C] p-3.5 text-xs"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-black text-white">
            {editingId ? (
              <Edit3 className="h-4 w-4 text-amber-300" />
            ) : (
              <Plus className="h-4 w-4 text-[#64F7B8]" />
            )}
            <span>{editingId ? 'Edit Judul Simulasi' : 'Tambah Judul Simulasi Baru'}</span>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0D3036] px-2 py-1 text-[11px] font-bold text-zinc-300"
            >
              <X className="h-3 w-3" /> Batal Edit
            </button>
          )}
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
            placeholder="Slug (juragan-kost)"
            className="rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 text-white"
          />
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as 'published' | 'coming_soon' | 'maintenance')}
            className="rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 text-white"
          >
            <option value="published">RILIS (Published)</option>
            <option value="coming_soon">SEGERA (Coming Soon)</option>
            <option value="maintenance">MAINTENANCE</option>
          </select>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <input
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Kategori"
            className="col-span-2 rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 text-white"
          />
          <input
            type="number"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            placeholder="Urutan"
            title="Urutan Tampil"
            className="rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 text-white"
          />
        </div>

        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Deskripsi singkat gameplay..."
          className="w-full rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 text-white"
        />

        {coverUrl && (
          <div className="flex items-center gap-2 rounded-xl border border-[#143E45] bg-[#051417] p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={coverUrl} alt="Preview Cover" className="h-10 w-16 rounded-lg object-cover" />
            <span className="flex-1 truncate text-[10px] text-zinc-400">{coverUrl}</span>
            <button
              type="button"
              onClick={() => setCoverUrl('')}
              className="rounded bg-rose-500/15 px-2 py-1 text-[10px] font-bold text-rose-300"
            >
              Hapus
            </button>
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#1B525C] bg-[#0A292E] px-3 py-2 font-bold text-[#64F7B8]">
            <Upload className="h-3.5 w-3.5" />
            <span>{uploading ? 'Mengunggah...' : coverUrl ? 'Ganti Cover' : 'Unggah Cover'}</span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => void handleUploadCover(e)}
              className="hidden"
            />
          </label>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#64F7B8] px-4 py-2 font-black text-[#05181B]"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'Menyimpan...' : editingId ? 'Update Game' : 'Simpan Game'}</span>
          </button>
        </div>
      </form>

      <div className="space-y-2">
        {games.map((g) => {
          const st = normalizeGameStatus(g.status);
          return (
            <div
              key={g.id}
              className={`flex items-center justify-between gap-2 rounded-2xl border bg-[#07191C] p-3 text-xs ${
                editingId === g.id ? 'border-amber-400/60' : 'border-[#174A52]'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                {g.cover_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={g.cover_url}
                    alt={g.title}
                    className="h-10 w-10 shrink-0 rounded-xl object-cover ring-1 ring-[#1E5964]"
                  />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0D3238] text-[#64F7B8]">
                    <Gamepad2 className="h-4 w-4" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="truncate font-bold text-white">{g.title}</div>
                  <div className="truncate text-[11px] text-zinc-400">
                    {g.category || 'Simulasi'} • {g.developer_name ? `Dev: ${g.developer_name}` : (g.slug || g.id.slice(0, 8))}
                    {g.review_status === 'pending_review' && (
                      <span className="ml-1.5 rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-black text-amber-300">
                        PENDING REVIEW
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                {g.build_url && (
                  <a
                    href={g.build_url}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg bg-emerald-500/15 px-2 py-1 text-[10px] font-black text-emerald-300"
                    title="Buka pratinjau build WebGL"
                  >
                    Coba
                  </a>
                )}
                {g.review_status === 'pending_review' && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleApproveDevBuild(g, true)}
                      className="rounded-lg bg-[#64F7B8] px-2 py-1 text-[10px] font-black text-[#041417]"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleApproveDevBuild(g, false)}
                      className="rounded-lg bg-rose-500/20 px-2 py-1 text-[10px] font-black text-rose-300"
                    >
                      Tolak
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => void handleToggleStatus(g)}
                  className={`rounded-lg px-2 py-1 text-[10px] font-black uppercase ${
                    st === 'published'
                      ? 'bg-[#64F7B8]/20 text-[#64F7B8]'
                      : st === 'maintenance'
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-amber-400/20 text-amber-300'
                  }`}
                  title="Klik untuk ubah status Rilis / Segera"
                >
                  {st === 'published' ? 'RILIS' : st === 'maintenance' ? 'MAINT' : 'SEGERA'}
                </button>
                <button
                  type="button"
                  onClick={() => startEditGame(g)}
                  className="rounded-lg bg-cyan-400/15 p-1.5 text-cyan-300 hover:bg-cyan-400/25"
                  title="Edit game"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteGame(g)}
                  className="rounded-lg bg-rose-500/15 p-1.5 text-rose-400 hover:bg-rose-500/25"
                  title="Hapus game"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
