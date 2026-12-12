'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Film,
  Megaphone,
  MessageSquareWarning,
  RefreshCw,
  Send,
  Trash2,
  XCircle,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';

interface CreatorClipRow {
  id: string;
  user_id: string;
  platform: string;
  video_url: string;
  views_claimed: number;
  status: string;
  coins_awarded?: number;
  created_at: string;
}

interface CommunityPostRow {
  id: string;
  user_id: string;
  author_name?: string;
  category?: string;
  tag?: string;
  title?: string;
  body?: string;
  content?: string;
  message?: string;
  created_at: string;
}

export default function AdminModerationPanel() {
  const [clips, setClips] = useState<CreatorClipRow[]>([]);
  const [posts, setPosts] = useState<CommunityPostRow[]>([]);
  const [verifiedViews, setVerifiedViews] = useState<Record<string, string>>({});
  const [newPostTitle, setNewPostTitle] = useState('');
  const [newPostCategory, setNewPostCategory] = useState('Pengumuman');
  const [newPostContent, setNewPostContent] = useState('');
  const [postingAdmin, setPostingAdmin] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    const [clipRes, postRes] = await Promise.all([
      supabase.from('creator_clips').select('*').order('created_at', { ascending: false }).limit(30),
      supabase.from('community_posts').select('*').order('created_at', { ascending: false }).limit(25),
    ]);

    if (Array.isArray(clipRes.data)) {
      const rows = clipRes.data as CreatorClipRow[];
      setClips(rows);
      setVerifiedViews((prev) => {
        const next = { ...prev };
        for (const r of rows) {
          if (!next[r.id]) next[r.id] = String(r.views_claimed || 1000);
        }
        return next;
      });
    }
    if (Array.isArray(postRes.data)) {
      setPosts(postRes.data as CommunityPostRow[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateOfficialPost = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = newPostContent.trim();
    if (!text) {
      setFeedback('Isi pengumuman komunitas tidak boleh kosong.');
      return;
    }

    setPostingAdmin(true);
    setFeedback(null);
    try {
      const { data: authData } = await supabase.auth.getUser();
      const uid = authData.user?.id;
      if (!uid) throw new Error('Sesi admin tidak ditemukan.');

      const combinedText = newPostTitle.trim()
        ? `[${newPostTitle.trim()}] ${text}`
        : text;

      const payload: Record<string, unknown> = {
        user_id: uid,
        author_name: 'Tim NalarPlay',
        category: newPostCategory,
        body: text,
      };
      payload.title = newPostTitle.trim() || 'Pengumuman Resmi NalarPlay';

      const { error } = await supabase.from('community_posts').insert(payload);
      if (error) throw new Error(error.message);

      setNewPostTitle('');
      setNewPostContent('');
      setFeedback('Pengumuman resmi berhasil diterbitkan ke Komunitas!');
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Gagal menerbitkan pengumuman.');
    } finally {
      setPostingAdmin(false);
    }
  };

  const handleApproveClip = async (clip: CreatorClipRow) => {
    const views = Math.max(0, Number(verifiedViews[clip.id] || clip.views_claimed || 0));
    const rewardCoins = Math.floor((views / 1000) * 10);
    if (rewardCoins <= 0) {
      setFeedback('Minimal 1.000 views terverifikasi untuk mencairkan 10 Koin.');
      return;
    }

    setBusyId(clip.id);
    setFeedback(null);
    try {
      const { error: coinErr } = await supabase.rpc('internal_add_user_coins', {
        p_user_id: clip.user_id,
        p_coins: rewardCoins,
      });
      if (coinErr) throw new Error(coinErr.message);

      await supabase
        .from('creator_clips')
        .update({
          status: 'approved',
          views_claimed: views,
          coins_awarded: rewardCoins,
        })
        .eq('id', clip.id);

      await supabase.from('user_notifications').insert({
        user_id: clip.user_id,
        title: 'Klip Kreator Disetujui!',
        body: `Selamat! Klip ${clip.platform} kamu (${views.toLocaleString('id-ID')} views) mendapat +${rewardCoins} Koin NalarPlay.`,
        is_read: false,
      });

      setFeedback(`Klip disetujui! +${rewardCoins} Koin dikirim ke kreator.`);
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Gagal menyetujui klip.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectClip = async (clip: CreatorClipRow) => {
    setBusyId(clip.id);
    setFeedback(null);
    try {
      await supabase.from('creator_clips').update({ status: 'rejected' }).eq('id', clip.id);
      await supabase.from('user_notifications').insert({
        user_id: clip.user_id,
        title: 'Pengajuan Klip Ditolak',
        body: `Link klip ${clip.platform} belum memenuhi syarat (pastikan tag #NalarPlay tercantum dan video publik).`,
        is_read: false,
      });
      setFeedback('Pengajuan klip ditolak & notifikasi dikirim.');
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Gagal menolak klip.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeletePost = async (postId: string) => {
    setBusyId(postId);
    setFeedback(null);
    try {
      const { error } = await supabase.from('community_posts').delete().eq('id', postId);
      if (error) throw new Error(error.message);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      setFeedback('Postingan komunitas berhasil dihapus.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Gagal menghapus postingan.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="mt-6 rounded-2xl border border-[#174A52] bg-[#07191C] p-4 text-white">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-widest text-[#64F7B8]">
            Moderasi & CRUD V2
          </span>
          <h2 className="text-base font-black">Klip Kreator & Forum Komunitas</h2>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#1B525C] bg-[#0A252A] px-3 py-1.5 text-xs font-bold text-[#64F7B8]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Segarkan
        </button>
      </div>

      {feedback && (
        <div className="mb-4 rounded-xl border border-[#64F7B8]/40 bg-[#64F7B8]/10 px-3 py-2 text-xs text-[#64F7B8]">
          {feedback}
        </div>
      )}

      <form
        onSubmit={(e) => void handleCreateOfficialPost(e)}
        className="mb-6 space-y-2.5 rounded-xl border border-[#154249] bg-[#051417] p-3 text-xs"
      >
        <div className="flex items-center gap-2 font-bold text-[#64F7B8]">
          <Megaphone className="h-4 w-4" />
          <span>Buat Postingan / Pengumuman Resmi Komunitas</span>
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={newPostTitle}
            onChange={(e) => setNewPostTitle(e.target.value)}
            placeholder="Judul pengumuman..."
            className="flex-1 rounded-lg border border-[#1B525C] bg-[#081E22] px-2.5 py-1.5 text-xs text-white"
          />
          <select
            value={newPostCategory}
            onChange={(e) => setNewPostCategory(e.target.value)}
            className="rounded-lg border border-[#1B525C] bg-[#081E22] px-2 py-1.5 text-xs text-white"
          >
            <option value="Pengumuman">Pengumuman</option>
            <option value="Update Game">Update Game</option>
            <option value="Event">Event</option>
            <option value="Umum">Umum</option>
          </select>
        </div>
        <textarea
          rows={2}
          value={newPostContent}
          onChange={(e) => setNewPostContent(e.target.value)}
          placeholder="Tulis info update, event, atau pengumuman untuk seluruh pemain..."
          className="w-full rounded-lg border border-[#1B525C] bg-[#081E22] px-2.5 py-1.5 text-xs text-white"
        />
        <button
          type="submit"
          disabled={postingAdmin}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#64F7B8] px-3 py-1.5 font-black text-[#05181B] disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          {postingAdmin ? 'Menerbitkan...' : 'Terbitkan ke Komunitas'}
        </button>
      </form>

      <div className="mb-6">
        <div className="mb-2 flex items-center gap-2 text-xs font-bold text-zinc-300">
          <Film className="h-4 w-4 text-[#64F7B8]" />
          <span>Pengajuan Klip Kreator ({clips.length})</span>
        </div>

        {clips.length === 0 ? (
          <p className="rounded-xl border border-[#133A40] bg-[#051417] p-3 text-xs text-zinc-400">
            Belum ada pengajuan klip kreator.
          </p>
        ) : (
          <div className="space-y-2.5">
            {clips.map((clip) => {
              const estViews = Math.max(0, Number(verifiedViews[clip.id] || clip.views_claimed || 0));
              const estCoins = Math.floor((estViews / 1000) * 10);
              return (
                <div
                  key={clip.id}
                  className="rounded-xl border border-[#154249] bg-[#051417] p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-[#0D3036] px-2 py-0.5 font-bold uppercase text-[#64F7B8]">
                      {clip.platform}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                        clip.status === 'approved'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : clip.status === 'rejected'
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {clip.status}
                    </span>
                  </div>

                  <a
                    href={clip.video_url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1 break-all text-[#64F7B8] underline"
                  >
                    <span>{clip.video_url}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>

                  {clip.status === 'pending' && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={verifiedViews[clip.id] ?? ''}
                        onChange={(e) =>
                          setVerifiedViews((prev) => ({ ...prev, [clip.id]: e.target.value }))
                        }
                        className="w-28 rounded-lg border border-[#1B525C] bg-[#081E22] px-2.5 py-1 text-xs text-white"
                        placeholder="Views"
                      />
                      <span className="text-[11px] font-bold text-amber-300">
                        = +{estCoins} Koin
                      </span>
                      <button
                        type="button"
                        disabled={busyId === clip.id}
                        onClick={() => void handleApproveClip(clip)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#64F7B8] px-2.5 py-1 font-black text-[#05181B] disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Cairkan
                      </button>
                      <button
                        type="button"
                        disabled={busyId === clip.id}
                        onClick={() => void handleRejectClip(clip)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 font-bold text-rose-300 disabled:opacity-50"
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

      <div>
        <div className="mb-2 flex items-center gap-2 text-xs font-bold text-zinc-300">
          <MessageSquareWarning className="h-4 w-4 text-amber-400" />
          <span>Postingan Komunitas Terbaru ({posts.length})</span>
        </div>

        {posts.length === 0 ? (
          <p className="rounded-xl border border-[#133A40] bg-[#051417] p-3 text-xs text-zinc-400">
            Belum ada postingan komunitas.
          </p>
        ) : (
          <div className="space-y-2">
            {posts.map((post) => {
              const postText = post.body || post.content || post.message || '';
              const postCat = post.category || post.tag || '';
              return (
                <div
                  key={post.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-[#154249] bg-[#051417] p-3 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-[#64F7B8]">
                      {post.author_name || 'Pemain'}{' '}
                      {postCat ? <span className="text-zinc-400">• {postCat}</span> : null}
                    </div>
                    {post.title && <div className="mt-0.5 font-bold text-white">{post.title}</div>}
                    <p className="mt-0.5 line-clamp-2 text-zinc-300">{postText}</p>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === post.id}
                    onClick={() => void handleDeletePost(post.id)}
                    className="shrink-0 rounded-lg border border-rose-500/40 bg-rose-500/15 p-1.5 text-rose-300 hover:bg-rose-500/25 disabled:opacity-50"
                    title="Hapus postingan"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
