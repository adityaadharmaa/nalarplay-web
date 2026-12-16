'use client';

import React, { useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  ExternalLink,
  Film,
  Megaphone,
  Pin,
  RotateCcw,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type {
  AdminCommunityPost,
  AdminCreatorClip,
  AdminProfile,
  ConfirmDialogState,
} from './adminTypes';

interface AdminModerationPanelProps {
  adminUserId: string;
  clips: AdminCreatorClip[];
  posts: AdminCommunityPost[];
  profilesMap: Record<string, AdminProfile>;
  onRefresh: () => Promise<void>;
  showToast: (msg: string) => void;
  onRequestConfirm: (cfg: Omit<ConfirmDialogState, 'open'>) => void;
}

export default function AdminModerationPanel({
  adminUserId,
  clips,
  posts,
  profilesMap,
  onRefresh,
  showToast,
  onRequestConfirm,
}: AdminModerationPanelProps) {
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Umum');
  const [bodyText, setBodyText] = useState('');
  const [pinOnPublish, setPinOnPublish] = useState(true);
  const [posting, setPosting] = useState(false);

  const [busyClipId, setBusyClipId] = useState<string | null>(null);
  const [customRewards, setCustomRewards] = useState<Record<string, number>>({});

  const resetPostForm = () => {
    setEditingPostId(null);
    setTitle('');
    setCategory('Umum');
    setBodyText('');
    setPinOnPublish(true);
  };

  const startEditPost = (post: AdminCommunityPost) => {
    setEditingPostId(post.id);
    setTitle(post.title || '');
    setCategory(post.category || 'Umum');
    setBodyText(post.body || post.content || '');
    setPinOnPublish(Boolean(post.is_pinned));
  };

  const handleSavePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bodyText.trim() || !adminUserId) return;
    setPosting(true);
    try {
      const payload: Record<string, unknown> = {
        title: title.trim() || 'Pengumuman Resmi Tim NalarPlay',
        category,
        body: bodyText.trim(),
        is_pinned: pinOnPublish,
      };

      if (editingPostId) {
        const { error } = await supabase
          .from('community_posts')
          .update(payload)
          .eq('id', editingPostId);
        if (error) throw new Error(error.message);
        showToast('Postingan / pengumuman berhasil diperbarui!');
      } else {
        const adminProf = profilesMap[adminUserId];
        const adminAuthorName =
          adminProf?.display_name?.trim() ||
          adminProf?.username?.trim() ||
          'Admin NalarPlay';
        const { error } = await supabase.from('community_posts').insert({
          ...payload,
          user_id: adminUserId,
          author_name: adminAuthorName,
        });
        if (error) throw new Error(error.message);
        showToast('Pengumuman resmi berhasil diterbitkan ke Komunitas!');
      }

      resetPostForm();
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan pengumuman.');
    } finally {
      setPosting(false);
    }
  };

  const handleTogglePinPost = async (post: AdminCommunityPost) => {
    const nextPin = !post.is_pinned;
    const { error } = await supabase
      .from('community_posts')
      .update({ is_pinned: nextPin })
      .eq('id', post.id);
    if (error) {
      showToast(error.message);
      return;
    }
    showToast(nextPin ? 'Postingan disematkan di atas!' : 'Sematan postingan dilepas.');
    await onRefresh();
  };

  const handleApproveClip = async (clip: AdminCreatorClip) => {
    setBusyClipId(clip.id);
    try {
      const reward = Number(customRewards[clip.id] ?? clip.reward_coins ?? 50);
      const { error: upErr } = await supabase
        .from('creator_clips')
        .update({ status: 'approved', reward_coins: reward })
        .eq('id', clip.id);
      if (upErr) throw new Error(upErr.message);

      const { error: rpcErr } = await supabase.rpc('internal_add_user_coins', {
        p_user_id: clip.user_id,
        p_coins: reward,
        p_reason: 'Hadiah Klip Kreator Terverifikasi',
      });
      if (rpcErr) throw new Error(rpcErr.message);

      await supabase.from('user_notifications').insert({
        user_id: clip.user_id,
        title: 'Klip Kreator Disetujui!',
        body: `Klip gameplay kamu lolos verifikasi! +${reward} Koin telah masuk ke dompet.`,
        is_read: false,
      });

      showToast(`Klip disetujui & +${reward} Koin dicairkan!`);
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyetujui klip.');
    } finally {
      setBusyClipId(null);
    }
  };

  const handleUpdateClipStatus = async (clip: AdminCreatorClip, status: 'rejected' | 'pending') => {
    setBusyClipId(clip.id);
    try {
      const { error } = await supabase
        .from('creator_clips')
        .update({ status })
        .eq('id', clip.id);
      if (error) throw new Error(error.message);
      showToast(status === 'rejected' ? 'Klip kreator ditolak.' : 'Status klip dikembalikan ke pending.');
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah status klip.');
    } finally {
      setBusyClipId(null);
    }
  };

  const handleDeleteClip = (clip: AdminCreatorClip) => {
    onRequestConfirm({
      title: 'Hapus Pengajuan Klip?',
      message: 'Data pengajuan klip kreator ini akan dihapus permanen.',
      confirmLabel: 'Hapus Klip',
      variant: 'danger',
      onConfirm: async () => {
        const { error } = await supabase.from('creator_clips').delete().eq('id', clip.id);
        if (error) {
          showToast(error.message);
          return;
        }
        showToast('Pengajuan klip dihapus.');
        await onRefresh();
      },
    });
  };

  const handleDeletePost = (post: AdminCommunityPost) => {
    onRequestConfirm({
      title: 'Hapus Postingan Komunitas?',
      message: `Postingan "${post.title || 'Diskusi'}" akan dihapus permanen dari feed komunitas.`,
      confirmLabel: 'Hapus Postingan',
      variant: 'danger',
      onConfirm: async () => {
        const { error } = await supabase.from('community_posts').delete().eq('id', post.id);
        if (error) {
          showToast(error.message);
          return;
        }
        if (editingPostId === post.id) resetPostForm();
        showToast('Postingan berhasil dihapus.');
        await onRefresh();
      },
    });
  };

  return (
    <div className="space-y-4 text-xs">
      {/* 1. Form Pengumuman / Edit Postingan Komunitas */}
      <form
        onSubmit={(e) => void handleSavePost(e)}
        className="space-y-2.5 rounded-2xl border border-[#174A52] bg-[#07191C] p-3.5"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-black text-white">
            <Megaphone className="h-4 w-4 text-[#64F7B8]" />
            <span>
              {editingPostId ? 'Edit Postingan / Pengumuman' : 'Terbitkan Pengumuman Resmi Admin'}
            </span>
          </div>
          {editingPostId && (
            <button
              type="button"
              onClick={resetPostForm}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0D3036] px-2 py-1 text-[11px] font-bold text-zinc-300"
            >
              <X className="h-3 w-3" /> Batal
            </button>
          )}
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Judul Pengumuman..."
            className="flex-1 rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 text-white"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-xl border border-[#1B525C] bg-[#051417] px-2.5 py-2 text-white"
          >
            <option value="Umum">Umum</option>
            <option value="Saran Fitur">Update</option>
            <option value="Lapor Bug">Info</option>
          </select>
        </div>

        <textarea
          rows={2}
          value={bodyText}
          onChange={(e) => setBodyText(e.target.value)}
          placeholder="Tulis pengumuman resmi untuk semua pemain NalarPlay..."
          className="w-full rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 text-white"
          required
        />

        <label className="flex cursor-pointer items-center gap-2 text-[11px] text-zinc-300">
          <input
            type="checkbox"
            checked={pinOnPublish}
            onChange={(e) => setPinOnPublish(e.target.checked)}
            className="accent-[#64F7B8]"
          />
          <span>Sematkan (Pin) di urutan paling atas Komunitas</span>
        </label>

        <button
          type="submit"
          disabled={posting}
          className="w-full rounded-xl bg-[#64F7B8] py-2 font-black text-[#05181B]"
        >
          {posting
            ? 'Menyimpan...'
            : editingPostId
              ? 'Simpan Perubahan Postingan'
              : 'Terbitkan Pengumuman'}
        </button>
      </form>

      {/* 2. Verifikasi Klip Kreator (Full CRUD) */}
      <div className="space-y-2 rounded-2xl border border-[#174A52] bg-[#07191C] p-3.5">
        <div className="flex items-center gap-2 font-black text-white">
          <Film className="h-4 w-4 text-amber-300" />
          <span>Verifikasi Klip Kreator ({clips.length})</span>
        </div>

        {clips.length === 0 ? (
          <p className="text-[11px] text-zinc-400">Belum ada pengajuan klip kreator.</p>
        ) : (
          <div className="space-y-2">
            {clips.map((c) => {
              const prof = profilesMap[c.user_id];
              const url = c.clip_url || c.video_url || '#';
              const st = (c.status || 'pending').toLowerCase();
              const rewardVal = customRewards[c.id] ?? Number(c.reward_coins || 50);

              return (
                <div
                  key={c.id}
                  className="space-y-2 rounded-xl border border-[#143E45] bg-[#051417] p-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-white">
                        {prof?.display_name || prof?.username || prof?.email || c.user_id.slice(0, 8)}
                      </div>
                      <a
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-cyan-300 underline"
                      >
                        <span className="max-w-[200px] truncate">{url}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    </div>
                    <div className="flex items-center gap-1">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-black uppercase ${
                          st === 'approved'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : st === 'rejected'
                              ? 'bg-rose-500/20 text-rose-300'
                              : 'bg-amber-400/20 text-amber-300'
                        }`}
                      >
                        {st}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteClip(c)}
                        className="rounded bg-rose-500/15 p-1 text-rose-400"
                        title="Hapus klip"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {st === 'pending' ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1 rounded-lg border border-[#1B525C] bg-[#081E22] px-2 py-1">
                        <span className="text-[10px] text-zinc-400">Koin:</span>
                        <input
                          type="number"
                          min={5}
                          step={5}
                          value={rewardVal}
                          onChange={(e) =>
                            setCustomRewards((prev) => ({
                              ...prev,
                              [c.id]: Number(e.target.value) || 0,
                            }))
                          }
                          className="w-14 bg-transparent text-[11px] font-black text-[#64F7B8] outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={busyClipId === c.id}
                        onClick={() => void handleApproveClip(c)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#64F7B8] px-2.5 py-1 text-[11px] font-black text-[#05181B]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Setujui & Cairkan
                      </button>
                      <button
                        type="button"
                        disabled={busyClipId === c.id}
                        onClick={() => void handleUpdateClipStatus(c, 'rejected')}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-2.5 py-1 text-[11px] font-bold text-rose-300"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Tolak
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyClipId === c.id}
                        onClick={() => void handleUpdateClipStatus(c, 'pending')}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#1B525C] bg-[#081E22] px-2.5 py-1 text-[10px] font-bold text-zinc-300"
                      >
                        <RotateCcw className="h-3 w-3" /> Reset ke Pending
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Moderasi & Edit Postingan Komunitas */}
      <div className="space-y-2 rounded-2xl border border-[#174A52] bg-[#07191C] p-3.5">
        <div className="font-black text-white">Moderasi Postingan Komunitas ({posts.length})</div>
        <div className="space-y-2">
          {posts.slice(0, 20).map((post) => {
            const prof = profilesMap[post.user_id];
            return (
              <div
                key={post.id}
                className={`flex items-start justify-between gap-2 rounded-xl border bg-[#051417] p-2.5 ${
                  editingPostId === post.id ? 'border-amber-400/60' : 'border-[#143E45]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    {post.is_pinned && (
                      <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-black text-amber-300">
                        PINNED
                      </span>
                    )}
                    <span className="truncate font-bold text-white">
                      {post.title || 'Diskusi Tanpa Judul'}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-[11px] text-zinc-400">
                    {post.content || post.body || ''}
                  </p>
                  <div className="mt-1 text-[10px] text-zinc-500">
                    Oleh: {prof?.display_name || prof?.username || prof?.email || post.user_id.slice(0, 8)}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void handleTogglePinPost(post)}
                    className={`rounded-lg p-1.5 ${
                      post.is_pinned
                        ? 'bg-amber-400/20 text-amber-300'
                        : 'bg-[#0D3036] text-zinc-400'
                    }`}
                    title={post.is_pinned ? 'Lepas Pin' : 'Sematkan di atas'}
                  >
                    <Pin className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => startEditPost(post)}
                    className="rounded-lg bg-cyan-400/15 p-1.5 text-cyan-300"
                    title="Edit postingan"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeletePost(post)}
                    className="rounded-lg bg-rose-500/15 p-1.5 text-rose-400"
                    title="Hapus postingan"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
