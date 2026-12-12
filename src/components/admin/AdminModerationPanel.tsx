'use client';

import React, { useState } from 'react';
import { CheckCircle2, ExternalLink, Film, Megaphone, Trash2, XCircle } from 'lucide-react';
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
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Umum');
  const [bodyText, setBodyText] = useState('');
  const [posting, setPosting] = useState(false);
  const [busyClipId, setBusyClipId] = useState<string | null>(null);

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bodyText.trim() || !adminUserId) return;
    setPosting(true);
    try {
      const payload: Record<string, unknown> = {
        user_id: adminUserId,
        title: title.trim() || 'Pengumuman Resmi Tim NalarPlay',
        category,
        body: bodyText.trim(),
      };
      const { error } = await supabase.from('community_posts').insert(payload);
      if (error) throw new Error(error.message);
      setTitle('');
      setBodyText('');
      showToast('Pengumuman resmi berhasil diterbitkan ke Komunitas!');
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menerbitkan pengumuman.');
    } finally {
      setPosting(false);
    }
  };

  const handleApproveClip = async (clip: AdminCreatorClip) => {
    setBusyClipId(clip.id);
    try {
      const reward = Number(clip.reward_coins || 50);
      const { error: upErr } = await supabase
        .from('creator_clips')
        .update({ status: 'approved' })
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

  const handleRejectClip = async (clip: AdminCreatorClip) => {
    setBusyClipId(clip.id);
    try {
      const { error } = await supabase
        .from('creator_clips')
        .update({ status: 'rejected' })
        .eq('id', clip.id);
      if (error) throw new Error(error.message);
      showToast('Klip kreator ditolak.');
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menolak klip.');
    } finally {
      setBusyClipId(null);
    }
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
        showToast('Postingan berhasil dihapus.');
        await onRefresh();
      },
    });
  };

  return (
    <div className="space-y-4 text-xs">
      {/* 1. Form Pengumuman Resmi Admin */}
      <form
        onSubmit={(e) => void handlePublishAnnouncement(e)}
        className="space-y-2.5 rounded-2xl border border-[#174A52] bg-[#07191C] p-3.5"
      >
        <div className="flex items-center gap-2 font-black text-white">
          <Megaphone className="h-4 w-4 text-[#64F7B8]" />
          <span>Terbitkan Pengumuman Resmi Admin</span>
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
        <button
          type="submit"
          disabled={posting}
          className="w-full rounded-xl bg-[#64F7B8] py-2 font-black text-[#05181B]"
        >
          {posting ? 'Menerbitkan...' : 'Terbitkan Pengumuman'}
        </button>
      </form>

      {/* 2. Verifikasi Klip Kreator */}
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
              return (
                <div
                  key={c.id}
                  className="rounded-xl border border-[#143E45] bg-[#051417] p-2.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-white">
                        {prof?.username || prof?.email || c.user_id.slice(0, 8)}
                      </div>
                      <a
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-cyan-300 underline"
                      >
                        <span className="truncate max-w-[210px]">{url}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    </div>
                    <span className="rounded bg-[#0D3238] px-2 py-0.5 text-[10px] font-black uppercase text-[#64F7B8]">
                      {st}
                    </span>
                  </div>

                  {st === 'pending' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busyClipId === c.id}
                        onClick={() => void handleApproveClip(c)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#64F7B8] px-2.5 py-1 text-[11px] font-black text-[#05181B]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Setujui & Cairkan Koin
                      </button>
                      <button
                        type="button"
                        disabled={busyClipId === c.id}
                        onClick={() => void handleRejectClip(c)}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-2.5 py-1 text-[11px] font-bold text-rose-300"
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

      {/* 3. Moderasi Postingan Komunitas */}
      <div className="space-y-2 rounded-2xl border border-[#174A52] bg-[#07191C] p-3.5">
        <div className="font-black text-white">Moderasi Postingan Komunitas ({posts.length})</div>
        <div className="space-y-2">
          {posts.slice(0, 15).map((post) => {
            const prof = profilesMap[post.user_id];
            return (
              <div
                key={post.id}
                className="flex items-start justify-between gap-2 rounded-xl border border-[#143E45] bg-[#051417] p-2.5"
              >
                <div className="min-w-0">
                  <div className="truncate font-bold text-white">
                    {post.title || 'Diskusi Tanpa Judul'}
                  </div>
                  <p className="line-clamp-2 text-[11px] text-zinc-400">
                    {post.content || post.body || ''}
                  </p>
                  <div className="mt-1 text-[10px] text-zinc-500">
                    Oleh: {prof?.username || prof?.email || post.user_id.slice(0, 8)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeletePost(post)}
                  className="shrink-0 rounded-lg bg-rose-500/15 p-1.5 text-rose-400"
                  title="Hapus postingan"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
