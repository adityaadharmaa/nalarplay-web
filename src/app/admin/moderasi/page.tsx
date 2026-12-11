'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Coins, Film, MessageSquare, Pin, Trash2 } from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabaseBrowser';

interface ClipAdminRow {
  id: string;
  user_id: string;
  author_name: string;
  game_title: string;
  video_url: string;
  views_count: number;
  reward_coins: number;
  status: string;
  created_at: string;
}

interface PostAdminRow {
  id: string;
  author_name: string;
  category: string;
  title: string;
  body: string;
  is_pinned: boolean;
  likes_count: number;
}

export default function AdminModerasiPage() {
  const [clips, setClips] = useState<ClipAdminRow[]>([]);
  const [posts, setPosts] = useState<PostAdminRow[]>([]);
  const [viewsInput, setViewsInput] = useState<Record<string, number>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const sb = getSupabaseBrowser();
    const [{ data: clipData }, { data: postData }] = await Promise.all([
      sb.from('creator_clips').select('*').order('created_at', { ascending: false }).limit(40),
      sb
        .from('community_posts')
        .select('*')
        .order('is_pinned', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(40),
    ]);

    if (Array.isArray(clipData)) {
      setClips(
        clipData.map((c) => ({
          id: String(c.id),
          user_id: String(c.user_id || ''),
          author_name: String(c.author_name || 'Kreator'),
          game_title: String(c.game_title || ''),
          video_url: String(c.video_url || ''),
          views_count: Number(c.views_count || 0),
          reward_coins: Number(c.reward_coins || 0),
          status: String(c.status || 'pending'),
          created_at: String(c.created_at || ''),
        }))
      );
    }

    if (Array.isArray(postData)) {
      setPosts(
        postData.map((p) => ({
          id: String(p.id),
          author_name: String(p.author_name || 'Pemain'),
          category: String(p.category || 'Umum'),
          title: String(p.title || ''),
          body: String(p.body || ''),
          is_pinned: Boolean(p.is_pinned),
          likes_count: Number(p.likes_count || 0),
        }))
      );
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const approveClipReward = async (clip: ClipAdminRow) => {
    if (busyId) return;
    const views = Math.max(1000, Number(viewsInput[clip.id] ?? (clip.views_count || 1000)));
    const reward = Math.max(10, Math.floor(views / 1000) * 10);
    setBusyId(clip.id);
    try {
      const sb = getSupabaseBrowser();
      const { error: updErr } = await sb
        .from('creator_clips')
        .update({ views_count: views, reward_coins: reward, status: 'approved' })
        .eq('id', clip.id);
      if (updErr) throw updErr;

      if (clip.user_id) {
        await sb.rpc('internal_add_user_coins', {
          p_user_id: clip.user_id,
          p_coins: reward,
        });
        await sb.from('user_notifications').insert({
          user_id: clip.user_id,
          title: 'Hadiah Klip Kreator Cair!',
          body: `Klip "${clip.game_title}" terverifikasi ${views.toLocaleString('id-ID')} views (+${reward} Koin).`,
        });
      }
      setNotice(`Klip ${clip.author_name} disetujui (+${reward} Koin).`);
      await loadAll();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Gagal mencairkan hadiah klip.');
    } finally {
      setBusyId(null);
    }
  };

  const togglePinPost = async (post: PostAdminRow) => {
    const sb = getSupabaseBrowser();
    await sb.from('community_posts').update({ is_pinned: !post.is_pinned }).eq('id', post.id);
    await loadAll();
  };

  const deletePost = async (postId: string) => {
    const sb = getSupabaseBrowser();
    await sb.from('community_posts').delete().eq('id', postId);
    setNotice('Postingan forum dihapus.');
    await loadAll();
  };

  return (
    <div className="mx-auto min-h-screen max-w-[640px] bg-[#041012] p-4 pb-16 text-white">
      <div className="flex items-center justify-between border-b border-[#184B54] pb-3">
        <div>
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#64F7B8]">
            NalarPlay Admin V2
          </p>
          <h1 className="text-lg font-black">Moderasi Kreator & Komunitas</h1>
        </div>
        <Link
          href="/admin"
          className="flex items-center gap-1.5 rounded-xl bg-[#0D2E34] px-3 py-2 text-xs font-bold text-[#64F7B8]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Kembali ke Admin</span>
        </Link>
      </div>

      {notice && (
        <div className="mt-3 rounded-2xl border border-[#64F7B8]/40 bg-[#0B2D33] px-3.5 py-2.5 text-xs font-bold text-[#64F7B8]">
          {notice}
        </div>
      )}

      {/* Bagian 1: Klip Kreator */}
      <section className="mt-5 space-y-2.5">
        <div className="flex items-center gap-2">
          <Film className="h-4 w-4 text-[#64F7B8]" />
          <h2 className="text-sm font-black">Antrean Klip Kreator ({clips.length})</h2>
        </div>

        {clips.length === 0 ? (
          <div className="rounded-2xl border border-[#184B54] bg-[#081E22] p-5 text-center text-xs text-zinc-400">
            Belum ada klip yang dikirim pemain.
          </div>
        ) : (
          clips.map((c) => {
            const v = viewsInput[c.id] ?? (c.views_count || 1000);
            const estCoins = Math.max(10, Math.floor(v / 1000) * 10);
            return (
              <div
                key={c.id}
                className="rounded-2xl border border-[#184B54] bg-[#081E22] p-3.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-white">
                    {c.author_name} · {c.game_title}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                      c.status === 'approved'
                        ? 'bg-[#64F7B8]/20 text-[#64F7B8]'
                        : 'bg-amber-400/20 text-amber-300'
                    }`}
                  >
                    {c.status}
                  </span>
                </div>
                <a
                  href={c.video_url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 block truncate text-sky-300 underline"
                >
                  {c.video_url}
                </a>

                {c.status !== 'approved' ? (
                  <div className="mt-3 flex items-center gap-2">
                    <input
                      type="number"
                      min={1000}
                      step={1000}
                      value={v}
                      onChange={(e) =>
                        setViewsInput((prev) => ({ ...prev, [c.id]: Number(e.target.value) }))
                      }
                      className="w-28 rounded-xl border border-[#1B525C] bg-[#051417] px-2.5 py-1.5 text-white"
                    />
                    <span className="text-zinc-400">views →</span>
                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() => void approveClipReward(c)}
                      className="ml-auto flex items-center gap-1 rounded-xl bg-[#64F7B8] px-3 py-2 font-black text-[#05181B]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Setujui (+{estCoins} Koin)</span>
                    </button>
                  </div>
                ) : (
                  <p className="mt-2 flex items-center gap-1 font-bold text-[#64F7B8]">
                    <Coins className="h-3.5 w-3.5" />
                    <span>
                      Dicairkan: {c.reward_coins} Koin ({c.views_count.toLocaleString('id-ID')} views)
                    </span>
                  </p>
                )}
              </div>
            );
          })
        )}
      </section>

      {/* Bagian 2: Moderasi Forum Komunitas */}
      <section className="mt-6 space-y-2.5">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-sky-300" />
          <h2 className="text-sm font-black">Postingan Forum Komunitas ({posts.length})</h2>
        </div>

        {posts.map((p) => (
          <div
            key={p.id}
            className="rounded-2xl border border-[#184B54] bg-[#081E22] p-3.5 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="font-extrabold text-white">{p.title}</span>
                <p className="text-[11px] text-zinc-400">
                  oleh {p.author_name} · [{p.category}] · {p.likes_count} suka
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void togglePinPost(p)}
                  className={`rounded-lg p-2 ${
                    p.is_pinned ? 'bg-[#64F7B8] text-[#05181B]' : 'bg-[#0F3138] text-zinc-300'
                  }`}
                  title="Sematkan"
                >
                  <Pin className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void deletePost(p.id)}
                  className="rounded-lg bg-rose-500/20 p-2 text-rose-300"
                  title="Hapus"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <p className="mt-1.5 text-zinc-300">{p.body}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
