'use client';
import ServerDonationSection from '@/components/portal/ServerDonationSection';
import DompetTopupSection from './DompetTopupSection';

function triggerTopupCheckout(
  pkgId: string,
  label: string,
  priceLabel: string,
  coinsAmt: number,
  bonusAmt = 0
) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('nalarplay:start-checkout', {
        detail: { pkgId, label, priceLabel, coinsAmt, bonusAmt },
      })
    );
  }
}

import NalarPlayNoticeModal, { type NalarPlayNoticeState } from '@/components/portal/NalarPlayNoticeModal';
import LeaderboardPanel from './LeaderboardPanel';
import ReferralMissionsCard from './ReferralMissionsCard';

import CommunityPostOwnerActions from './CommunityPostOwnerActions';

import { useCallback, useEffect, useState } from 'react';
import { Diamond, Award, Bell, Bookmark, CalendarCheck, Check, CheckCircle2, ChevronRight, Coins, Copy, Crown,
  Camera,
  ImagePlus,
  ShieldCheck,
  Trash2, Film, Flame, Gem, Gift, Heart, History, LogIn, LogOut, MessageCircle, MessageSquare, Plus, RefreshCw, Search, Send, Settings, Sparkles, Trophy, UserPlus, Video,
  Code2, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { apiFetch } from '@/lib/apiClient';
import { getSupabaseBrowser } from '@/lib/supabaseBrowser';
import { DeveloperApplyModal, fetchDeveloperStatus, type DeveloperStatusPayload } from '@/components/portal/DeveloperApplySection';
import { getCachedProfileMedia, saveProfileDisplayName, setCachedProfileMedia, uploadProfileImage } from '@/lib/profileMediaUpload';
import type { PortalGameMeta } from './GameDetailModal';

export interface TopupPkg {
  id: string;
  coins: number;
  bonus: number;
  price: string;
  tag: string;
}

export interface PortalNotificationItem {
  id: string;
  title: string;
  body: string;
  time: string;
  unread: boolean;
}

interface CommunityPostRow {
  id: string;
  user_id?: string | null;
  is_pinned: boolean;
  author_avatar_url?: string | null;
  author_name: string;
  category: 'Umum' | 'Saran Fitur' | 'Lapor Bug';
  title: string;
  body: string;
  likes_count: number;
  comments_count: number;
  created_at: string;
}

interface CommunityCommentRow {
  id: string;
  author_name: string;
  body: string;
  created_at: string;
}

interface CreatorClipRow {
  id: string;
  game_title: string;
  video_url: string;
  views_count: number;
  reward_coins: number;
  status: string;
}

const AVATAR_PRESETS = [
  { id: 'cyber-n', label: 'Nalar Mint', bg: 'from-[#64F7B8] to-[#0D9488]', icon: '⚡' },
  { id: 'ojol-pro', label: 'Juragan EV', bg: 'from-sky-400 to-cyan-700', icon: '🛵' },
  { id: 'gold-boss', label: 'Tycoon Gold', bg: 'from-amber-300 to-orange-600', icon: '👑' },
  { id: 'night-ops', label: 'Cyber Ops', bg: 'from-emerald-400 to-teal-900', icon: '🎮' },
];

const COVER_PRESETS = [
  { id: 'teal-grid', label: 'Abyssal Cyber', cls: 'from-[#0D3B43] via-[#09272D] to-[#051518]' },
  { id: 'mint-aurora', label: 'Mint Aurora', cls: 'from-[#114B46] via-[#0B2E34] to-[#06181C]' },
  { id: 'sunset-gold', label: 'Nusantara Gold', cls: 'from-[#3F2E14] via-[#132E33] to-[#061619]' },
];

function formatRelativeTime(iso?: string): string {
  if (!iso) return 'Baru saja';
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return 'Baru saja';
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  return `${Math.floor(diffHr / 24)} hr lalu`;
}


function useAccountVipStatus() {
  const [isVip, setIsVip] = useState(false);

  useEffect(() => {
    let active = true;
    supabase.auth.getUser().then(({ data }) => {
      const uid = data.user?.id;
      if (!uid || !active) return;
      supabase
        .from('profiles')
        .select('is_vip')
        .eq('id', uid)
        .maybeSingle()
        .then(({ data: prof }) => {
          if (active && prof) {
            setIsVip(Boolean((prof as { is_vip?: boolean }).is_vip));
          }
        });
    });
    return () => {
      active = false;
    };
  }, []);

  return isVip;
}

export function NotificationDrawer({
  open,
  notifications,
  onMarkAllRead,
  onClose,
}: {
  open: boolean;
  notifications: PortalNotificationItem[];
  onMarkAllRead: () => void;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-black/75 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-[480px] flex-col border-x border-[#1A4E58] bg-[#06181B] text-white">
        <div className="flex items-center justify-between border-b border-[#16454E] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#64F7B8]" />
            <h3 className="text-sm font-black">Pusat Notifikasi</h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onMarkAllRead}
              className="rounded-lg bg-[#0E2F35] px-2.5 py-1 text-[11px] font-bold text-[#64F7B8]"
            >
              Tandai Dibaca
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-[#0E2F35] p-1.5 text-zinc-300"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`rounded-2xl border p-3.5 ${
                n.unread
                  ? 'border-[#64F7B8]/40 bg-[#0B292E]'
                  : 'border-[#15414A] bg-[#081D21]/80'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-white">{n.title}</span>
                <span className="text-[10px] text-zinc-400">{n.time}</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-zinc-300">{n.body}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function KomunitasTabView({
  playerName,
  coins,
  onCoinsUpdated,
  showToast,
}: {
  playerName: string;
  coins: number;
  onCoinsUpdated?: (nextCoins: number) => void;
  showToast: (msg: string) => void;
}) {
  const [topicFilter, setTopicFilter] = useState<'Semua' | 'Umum' | 'Saran Fitur' | 'Lapor Bug'>('Semua');
  const [sortBy, setSortBy] = useState<'Terbaru' | 'Populer'>('Terbaru');
  const [searchTopic, setSearchTopic] = useState('');
  const [likedIds, setLikedIds] = useState<string[]>([]);
  const [posts, setPosts] = useState<CommunityPostRow[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(true);
  const [currentUid, setCurrentUid] = useState<string>('');

  // Server Crowdfunding State (100% dari Database Supabase)
  const [serverCf, setServerCf] = useState({
    total_idr: 0,
    supporter_count: 0,
    target_idr: 6000000,
    milestone_1_idr: 500000,
    milestone_1_label: 'Server 1 Bulan',
    milestone_2_idr: 1500000,
    milestone_2_label: 'Server 3 Bulan',
    milestone_3_idr: 6000000,
    milestone_3_label: 'Server 1 Tahun',
    coin_to_idr_rate: 200,
  });
  const [loadingServerCf, setLoadingServerCf] = useState(true);
  const [donateModalOpen, setDonateModalOpen] = useState(false);
  const [donateCoins, setDonateCoins] = useState(10);
  const [donateMsg, setDonateMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const totalServerIdr = serverCf.total_idr;
  const supporterCount = serverCf.supporter_count;

  useEffect(() => {
    let alive = true;
    const fetchServerCrowdfunding = async () => {
      try {
        const { data, error } = await supabase
          .from('server_crowdfunding')
          .select('*')
          .eq('id', 'main')
          .maybeSingle();
        if (!error && data && alive) {
          setServerCf({
            total_idr: Number(data.total_idr || 0),
            supporter_count: Number(data.supporter_count || 0),
            target_idr: Number(data.target_idr || 6000000),
            milestone_1_idr: Number(data.milestone_1_idr || 500000),
            milestone_1_label: String(data.milestone_1_label || 'Server 1 Bulan'),
            milestone_2_idr: Number(data.milestone_2_idr || 1500000),
            milestone_2_label: String(data.milestone_2_label || 'Server 3 Bulan'),
            milestone_3_idr: Number(data.milestone_3_idr || 6000000),
            milestone_3_label: String(data.milestone_3_label || 'Server 1 Tahun'),
            coin_to_idr_rate: Number(data.coin_to_idr_rate || 200),
          });
        }
      } finally {
        if (alive) setLoadingServerCf(false);
      }
    };
    void fetchServerCrowdfunding();
    return () => {
      alive = false;
    };
  }, []);

  // Creator Clip State
  const [clipModalOpen, setClipModalOpen] = useState(false);
  const [clipUrl, setClipUrl] = useState('');
  const [clipGame, setClipGame] = useState('Juragan Ojol & Rental');
  const [myClips, setMyClips] = useState<CreatorClipRow[]>([]);

  // New Post & Comments State
  const [postModalOpen, setPostModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newBody, setNewBody] = useState('');
  const [newCat, setNewCat] = useState<'Umum' | 'Saran Fitur' | 'Lapor Bug'>('Umum');
  const [activeCommentsPost, setActiveCommentsPost] = useState<CommunityPostRow | null>(null);
  const [commentsList, setCommentsList] = useState<CommunityCommentRow[]>([]);
  const [commentDraft, setCommentDraft] = useState('');

  const loadCommunityData = useCallback(async () => {
    try {
      const sb = supabase;
      const { data: postRows } = await sb
        .from('community_posts')
        .select('*')
        .order('is_pinned', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(40);

      const {
        data: { user: activeUser },
      } = await sb.auth.getUser();
      if (activeUser?.id) {
        setCurrentUid(activeUser.id);
      }

      if (Array.isArray(postRows)) {
        const userIds = Array.from(
          new Set(
            postRows
              .map((r) => (typeof r.user_id === 'string' ? r.user_id : ''))
              .filter(Boolean)
          )
        );
        const profMap: Record<string, { name?: string; avatar?: string }> = {};
        if (userIds.length > 0) {
          const { data: profRows } = await sb
            .from('profiles')
            .select('id, display_name, full_name, username, avatar_url')
            .in('id', userIds);
          if (Array.isArray(profRows)) {
            for (const pr of profRows) {
              const pName = String(pr.display_name || pr.full_name || pr.username || '').trim();
              profMap[String(pr.id)] = {
                name: pName || undefined,
                avatar: typeof pr.avatar_url === 'string' ? pr.avatar_url : undefined,
              };
            }
          }
        }

        setPosts(
          postRows.map((r) => {
            const uid = typeof r.user_id === 'string' ? r.user_id : null;
            const liveProf = uid ? profMap[uid] : undefined;
            const fallbackAuthor = String(r.author_name || 'Juragan Nalar');
            const resolvedAuthor =
              liveProf?.name ||
              (uid && activeUser?.id && uid === activeUser.id ? playerName : fallbackAuthor);
            return {
              id: String(r.id),
              user_id: uid,
              is_pinned: Boolean(r.is_pinned),
              author_name: resolvedAuthor,
              author_avatar_url: liveProf?.avatar || null,
              category: (['Umum', 'Saran Fitur', 'Lapor Bug'].includes(String(r.category))
                ? String(r.category)
                : 'Umum') as CommunityPostRow['category'],
              title: String(r.title || ''),
              body: String(r.body || ''),
              likes_count: Number(r.likes_count || 0),
              comments_count: Number(r.comments_count || 0),
              created_at: String(r.created_at || ''),
            };
          })
        );
      }

      const { data: donRows } = await sb.from('server_donations').select('amount_idr');
      if (Array.isArray(donRows) && donRows.length > 0) {
        const sum = donRows.reduce((acc, row) => acc + Number(row.amount_idr || 0), 0);
        void (sum);
        void (51 + donRows.length);
      }

      const {
        data: { user },
      } = await sb.auth.getUser();
      if (user) {
        const { data: likeRows } = await sb
          .from('community_post_likes')
          .select('post_id')
          .eq('user_id', user.id);
        if (Array.isArray(likeRows)) {
          setLikedIds(likeRows.map((l) => String(l.post_id)));
        }

        const { data: clipRows } = await sb
          .from('creator_clips')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false });
        if (Array.isArray(clipRows)) {
          setMyClips(
            clipRows.map((c) => ({
              id: String(c.id),
              game_title: String(c.game_title || ''),
              video_url: String(c.video_url || ''),
              views_count: Number(c.views_count || 0),
              reward_coins: Number(c.reward_coins || 0),
              status: String(c.status || 'pending'),
            }))
          );
        }
      }
    } catch {
      // Tetap aman jika tabel belum dimigrasi
    } finally {
      setLoadingPosts(false);
    }
  }, []);

  useEffect(() => {
    void loadCommunityData();
  }, [loadCommunityData]);

  const openPostComments = async (post: CommunityPostRow) => {
    setActiveCommentsPost(post);
    setCommentsList([]);
    try {
      const sb = getSupabaseBrowser();
      const { data } = await sb
        .from('community_comments')
        .select('*')
        .eq('post_id', post.id)
        .order('created_at', { ascending: true });
      if (Array.isArray(data)) {
        setCommentsList(
          data.map((c) => ({
            id: String(c.id),
            author_name: String(c.author_name || 'Juragan Nalar'),
            body: String(c.body || ''),
            created_at: String(c.created_at || ''),
          }))
        );
      }
    } catch {
      // Abaikan
    }
  };

  const submitComment = async () => {
    if (!activeCommentsPost || !commentDraft.trim() || submitting) return;
    setSubmitting(true);
    try {
      const sb = getSupabaseBrowser();
      const {
        data: { user },
      } = await sb.auth.getUser();
      const bodyText = commentDraft.trim();
      const { error } = await sb.from('community_comments').insert({
        post_id: activeCommentsPost.id,
        user_id: user?.id ?? null,
        author_name: playerName,
        body: bodyText,
      });
      if (error) throw error;
      setCommentDraft('');
      setPosts((prev) =>
        prev.map((p) =>
          p.id === activeCommentsPost.id ? { ...p, comments_count: p.comments_count + 1 } : p
        )
      );
      await openPostComments(activeCommentsPost);
      showToast('Balasan diskusi terkirim!');
    } catch {
      showToast('Gagal mengirim komentar. Pastikan SQL Fase 2 sudah dijalankan.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleLike = async (postId: string) => {
    const already = likedIds.includes(postId);
    setLikedIds((prev) => (already ? prev.filter((x) => x !== postId) : [...prev, postId]));
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId ? { ...p, likes_count: Math.max(0, p.likes_count + (already ? -1 : 1)) } : p
      )
    );

    try {
      const sb = getSupabaseBrowser();
      const { data, error } = await sb.rpc('toggle_community_like', { p_post_id: postId });
      if (!error && typeof data === 'number') {
        setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, likes_count: data } : p)));
      }
    } catch {
      // Abaikan
    }
  };

  const handleCreatePost = async () => {
    if (!newTitle.trim() || !newBody.trim() || submitting) {
      showToast('Judul dan isi diskusi wajib diisi.');
      return;
    }
    setSubmitting(true);
    try {
      const sb = getSupabaseBrowser();
      const {
        data: { user },
      } = await sb.auth.getUser();
      const { error } = await sb.from('community_posts').insert({
        user_id: user?.id ?? null,
        author_name: playerName,
        category: newCat,
        title: newTitle.trim(),
        body: newBody.trim(),
      });
      if (error) throw error;
      setNewTitle('');
      setNewBody('');
      setPostModalOpen(false);
      showToast('Topik diskusi berhasil dipublikasikan!');
      await loadCommunityData();
    } catch {
      showToast('Gagal menyimpan topik. Pastikan skema SQL Fase 2 sudah dijalankan.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitClip = async () => {
    if (!clipUrl.trim() || submitting) {
      showToast('Masukkan tautan video klip terlebih dahulu.');
      return;
    }
    setSubmitting(true);
    try {
      const sb = getSupabaseBrowser();
      const {
        data: { user },
      } = await sb.auth.getUser();
      if (!user) throw new Error('Sesi tidak ditemukan');
      const { error } = await sb.from('creator_clips').insert({
        user_id: user.id,
        author_name: playerName,
        game_title: clipGame.trim() || 'Juragan Ojol & Rental',
        video_url: clipUrl.trim(),
      });
      if (error) throw error;
      setClipUrl('');
      setClipModalOpen(false);
      showToast('Link klip berhasil dikirim ke database untuk ditinjau!');
      await loadCommunityData();
    } catch {
      showToast('Gagal mengirim klip. Pastikan SQL Fase 2 sudah dijalankan di Supabase.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleServerDonation = async () => {
    if (coins < donateCoins || submitting) {
      showToast('Saldo koin tidak mencukupi untuk nominal donasi ini.');
      return;
    }
    setSubmitting(true);
    try {
      const sb = getSupabaseBrowser();
      const { data, error } = await sb.rpc('donate_coins_to_server', {
        p_coins: donateCoins,
        p_donor_name: playerName,
        p_message: donateMsg.trim(),
      });
      if (error) throw error;
      const res = (data || {}) as { new_coins?: number; amount_idr?: number };
      if (typeof res.new_coins === 'number') {
        onCoinsUpdated?.(res.new_coins);
      }
      setDonateMsg('');
      setDonateModalOpen(false);
      showToast(`Terima kasih! Donasi ${donateCoins} Koin untuk server berhasil dicatat.`);
      await loadCommunityData();
    } catch {
      showToast('Donasi gagal diproses. Pastikan RPC Fase 2 sudah aktif di Supabase.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredPosts = posts
    .filter((p) => {
      const matchCat = topicFilter === 'Semua' || p.category === topicFilter;
      const q = searchTopic.trim().toLowerCase();
      const matchQ = !q || p.title.toLowerCase().includes(q) || p.body.toLowerCase().includes(q);
      return matchCat && matchQ;
    })
    .sort((a, b) => {
      if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
      if (sortBy === 'Populer') return b.likes_count - a.likes_count;
      return 0;
    });

  const serverProgressPct = Math.min(
    100,
    Math.max(0, Math.round((totalServerIdr / Math.max(1, serverCf.target_idr)) * 100))
  );

  return (
    <main className="space-y-4 px-4 pb-28 pt-4">
      <div>
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#64F7B8]">
          <Flame className="h-3.5 w-3.5" />
          <span>Arena Komunitas & Kreator</span>
        </div>
        <h1 className="mt-0.5 text-xl font-black text-white">Komunitas NalarPlay</h1>
        <p className="text-xs text-zinc-400">
          Diskusi strategi, usulan fitur baru, dan program klip berbayar koin.
        </p>
      </div>

      <LeaderboardPanel currentUserId={""} />

      {/* Creator Clip Promo Bento */}
      <div className="relative overflow-hidden rounded-3xl border border-[#64F7B8]/40 bg-gradient-to-br from-[#0F3C44] via-[#0B2A30] to-[#07191C] p-4 shadow-[0_12px_30px_rgba(0,0,0,0.45)]">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-300 ring-1 ring-amber-300/30">
              <Video className="h-3 w-3" />
              <span>10 KOIN / 1.000 VIEWS</span>
            </span>
            <h2 className="text-base font-black leading-snug text-white">
              Upload Klip Gameplay, Dapat Koin!
            </h2>
            <p className="text-xs leading-relaxed text-zinc-300">
              Rekam momen ekspansi armada atau strategi unikmu ke TikTok/Shorts dan klaim hadiah koin.
            </p>
          </div>
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#64F7B8]/15 text-[#64F7B8] ring-1 ring-[#64F7B8]/30">
            <Film className="h-6 w-6" />
          </div>
        </div>

        <div className="mt-3.5 flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-zinc-300">
            {myClips.length > 0
              ? `${myClips.length} klip kamu tercatat di sistem`
              : 'Gratis diikuti semua pemain'}
          </span>
          <button
            type="button"
            onClick={() => setClipModalOpen(true)}
            className="rounded-xl bg-gradient-to-r from-[#64F7B8] to-[#34D399] px-3.5 py-2 text-xs font-black text-[#05181B]"
          >
            Kirim Link Klip
          </button>
        </div>
      </div>

      {/* Server Support Crowdfunding Bento (QRIS Checkout) */}
      <ServerDonationSection playerName={playerName} showToast={showToast} />

      {/* Forum Search & Filter */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={searchTopic}
            onChange={(e) => setSearchTopic(e.target.value)}
            placeholder="Cari topik diskusi atau tips..."
            className="w-full rounded-2xl border border-[#194C56] bg-[#081E22] py-2.5 pl-10 pr-4 text-xs text-white placeholder:text-zinc-500 focus:border-[#64F7B8] focus:outline-none"
          />
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {(['Semua', 'Umum', 'Saran Fitur', 'Lapor Bug'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setTopicFilter(cat)}
              className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                topicFilter === cat
                  ? 'bg-[#64F7B8] text-[#05181B]'
                  : 'bg-[#0A2429] text-zinc-300 ring-1 ring-[#184B54]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between pt-1">
          <h3 className="text-sm font-extrabold text-white">Semua Postingan</h3>
          <div className="flex items-center gap-1 rounded-xl bg-[#081E22] p-1 ring-1 ring-[#184B54]">
            {(['Terbaru', 'Populer'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setSortBy(mode)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                  sortBy === mode ? 'bg-[#14434C] text-[#64F7B8]' : 'text-zinc-400'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Post List */}
      <div className="space-y-2.5">
        {loadingPosts && posts.length === 0 ? (
          <div className="rounded-2xl border border-[#184B54] bg-[#092024] p-6 text-center text-xs text-zinc-400">
            Memuat diskusi komunitas...
          </div>
        ) : filteredPosts.length === 0 ? (
          <div className="rounded-2xl border border-[#184B54] bg-[#092024] p-6 text-center text-xs text-zinc-400">
            Belum ada topik pada kategori ini. Jadilah yang pertama membuat diskusi!
          </div>
        ) : (
          filteredPosts.map((post) => {
            const isLiked = likedIds.includes(post.id);
            return (
              <div
                key={post.id}
                className="rounded-2xl border border-[#184B54] bg-[#092024]/90 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#13424B] text-[11px] font-black text-[#64F7B8]">
                      {post.author_avatar_url ? (
                        <img
                          src={post.author_avatar_url}
                          alt={post.author_name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        post.author_name.slice(0, 1).toUpperCase()
                      )}
                    </span>
                    <span className="text-xs font-bold text-zinc-200">{post.author_name}</span>
                    <span className="rounded-md bg-[#0F3138] px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                      {post.category}
                    </span>
                  </div>
                  <span className="text-[10px] text-zinc-400">
                    {post.is_pinned ? 'Disematkan' : formatRelativeTime(post.created_at)}
                  </span>
                </div>

                <h4 className="mt-2 text-sm font-extrabold leading-snug text-white">{post.title}</h4>
                <p className="mt-1 text-xs leading-relaxed text-zinc-300">{post.body}</p>

                <div className="mt-3 flex items-center gap-3 border-t border-[#143E46] pt-2.5 text-xs">
                  <button
                    type="button"
                    onClick={() => void handleToggleLike(post.id)}
                    className={`flex items-center gap-1 rounded-lg px-2 py-1 font-bold ${
                      isLiked ? 'bg-[#64F7B8]/15 text-[#64F7B8]' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Heart className={`h-3.5 w-3.5 ${isLiked ? 'fill-current' : ''}`} />
                    <span>{post.likes_count}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void openPostComments(post)}
                    className="flex items-center gap-1 rounded-lg px-2 py-1 text-zinc-300 hover:bg-[#10343B]"
                  >
                    <MessageCircle className="h-3.5 w-3.5 text-sky-300" />
                    <span>{post.comments_count} balasan</span>
                  </button>
                </div>
                {currentUid && post.user_id === currentUid && (
                  <div className="mt-2 border-t border-[#143D44] pt-2">
                    <CommunityPostOwnerActions
                      postId={post.id}
                      initialTitle={post.title}
                      initialContent={post.body}
                      onUpdated={loadCommunityData}
                      onNotify={showToast}
                    />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Floating New Topic Button */}
      <div className="sticky bottom-24 flex justify-end">
        <button
          type="button"
          onClick={() => setPostModalOpen(true)}
          className="flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#64F7B8] to-[#34D399] px-4 py-3 text-xs font-black text-[#05181B] shadow-[0_8px_24px_rgba(100,247,184,0.35)]"
        >
          <Plus className="h-4 w-4" />
          <span>Postingan Baru</span>
        </button>
      </div>

      {/* Modal Submit Klip */}
      {clipModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[420px] rounded-3xl border border-[#1E5964] bg-[#081E22] p-4 text-white">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-[#64F7B8]">Kirim Klip Gameplay</h3>
              <button onClick={() => setClipModalOpen(false)} className="rounded-lg bg-[#11373F] p-1.5">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 space-y-3 text-xs">
              <div>
                <label className="font-bold text-zinc-300">Pilih Game</label>
                <input
                  type="text"
                  value={clipGame}
                  onChange={(e) => setClipGame(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="font-bold text-zinc-300">Link Video TikTok / YouTube Shorts</label>
                <input
                  type="url"
                  value={clipUrl}
                  onChange={(e) => setClipUrl(e.target.value)}
                  placeholder="https://www.tiktok.com/@..."
                  className="mt-1 w-full rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 text-white"
                />
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmitClip()}
                className="w-full rounded-xl bg-[#64F7B8] py-2.5 font-black text-[#05181B]"
              >
                {submitting ? 'Mengirim...' : 'Kirim Klip Sekarang'}
              </button>

              {myClips.length > 0 && (
                <div className="border-t border-[#15424B] pt-2.5">
                  <p className="font-bold text-zinc-300">Riwayat Klip Terkirim:</p>
                  <div className="mt-1.5 max-h-28 space-y-1.5 overflow-y-auto">
                    {myClips.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between rounded-lg bg-[#061619] px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="truncate pr-2 text-zinc-300">{c.video_url}</span>
                        <span className="shrink-0 font-bold text-amber-300">{c.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Buat Postingan Baru */}
      {postModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[420px] rounded-3xl border border-[#1E5964] bg-[#081E22] p-4 text-white">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-[#64F7B8]">Buat Topik Diskusi</h3>
              <button onClick={() => setPostModalOpen(false)} className="rounded-lg bg-[#11373F] p-1.5">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 space-y-3 text-xs">
              <div className="flex gap-1.5">
                {(['Umum', 'Saran Fitur', 'Lapor Bug'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setNewCat(cat)}
                    className={`rounded-lg px-2.5 py-1.5 font-bold ${
                      newCat === cat ? 'bg-[#64F7B8] text-[#05181B]' : 'bg-[#0F3138] text-zinc-300'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Judul topik diskusi..."
                className="w-full rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 text-white"
              />
              <textarea
                rows={3}
                value={newBody}
                onChange={(e) => setNewBody(e.target.value)}
                placeholder="Tulis detail diskusi, masukan fitur, atau laporan bug..."
                className="w-full rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 text-white"
              />
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleCreatePost()}
                className="w-full rounded-xl bg-[#64F7B8] py-2.5 font-black text-[#05181B]"
              >
                {submitting ? 'Menyimpan...' : 'Publikasikan Topik'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Komentar Diskusi */}
      {activeCommentsPost && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-3 backdrop-blur-sm sm:items-center">
          <div className="flex max-h-[82vh] w-full max-w-[440px] flex-col rounded-3xl border border-[#1E5964] bg-[#081E22] p-4 text-white">
            <div className="flex items-center justify-between border-b border-[#15424B] pb-2.5">
              <h3 className="line-clamp-1 pr-2 text-xs font-black text-[#64F7B8]">
                {activeCommentsPost.title}
              </h3>
              <button
                onClick={() => setActiveCommentsPost(null)}
                className="rounded-lg bg-[#11373F] p-1.5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="my-3 flex-1 space-y-2 overflow-y-auto text-xs">
              {commentsList.length === 0 ? (
                <p className="py-6 text-center text-zinc-400">Belum ada balasan. Tulis komentar pertama!</p>
              ) : (
                commentsList.map((cm) => (
                  <div key={cm.id} className="rounded-2xl bg-[#061619] p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-[#64F7B8]">{cm.author_name}</span>
                      <span className="text-[10px] text-zinc-500">
                        {formatRelativeTime(cm.created_at)}
                      </span>
                    </div>
                    <p className="mt-1 text-zinc-200">{cm.body}</p>
                  </div>
                ))
              )}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={commentDraft}
                onChange={(e) => setCommentDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void submitComment();
                }}
                placeholder="Tulis balasan diskusi..."
                className="flex-1 rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 text-xs text-white"
              />
              <button
                type="button"
                disabled={submitting}
                onClick={() => void submitComment()}
                className="flex items-center justify-center rounded-xl bg-[#64F7B8] px-3.5 text-[#05181B]"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

interface PlayerDirectoryItem {
  id: string;
  name: string;
  coins: number;
}

interface DmMessageRow {
  id: string;
  sender_id: string;
  sender_name: string;
  recipient_id: string;
  recipient_name: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

export function PesanTabView({
  currentUserId,
  playerName,
  onUnreadCountChange,
  showToast,
}: {
  currentUserId: string;
  playerName: string;
  onUnreadCountChange?: (count: number) => void;
  showToast: (msg: string) => void;
}) {
  const [uid, setUid] = useState<string>(currentUserId);
  const [searchChat, setSearchChat] = useState('');
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [players, setPlayers] = useState<PlayerDirectoryItem[]>([]);
  const [messages, setMessages] = useState<DmMessageRow[]>([]);
  const [activePeer, setActivePeer] = useState<{ id: string; name: string } | null>(null);
  const [draftMsg, setDraftMsg] = useState('');
  const [sending, setSending] = useState(false);

  const loadPlayersAndMessages = useCallback(async () => {
    try {
      const sb = getSupabaseBrowser();
      let resolvedUid = currentUserId;
      if (!resolvedUid) {
        const {
          data: { user },
        } = await sb.auth.getUser();
        if (user?.id) {
          resolvedUid = user.id;
          setUid(user.id);
        }
      }

      const { data: profRows } = await sb
        .from('profiles')
        .select('*')
        .limit(30);

      if (Array.isArray(profRows)) {
        const mappedPlayers: PlayerDirectoryItem[] = profRows
          .filter((r) => String(r.id || '') !== resolvedUid)
          .map((r) => {
            const email = typeof r.email === 'string' ? r.email : '';
            const label =
              (typeof r.display_name === 'string' && r.display_name) ||
              (typeof r.full_name === 'string' && r.full_name) ||
              (typeof r.username === 'string' && r.username) ||
              (email ? email.split('@')[0] : `Juragan #${String(r.id).slice(0, 4).toUpperCase()}`);
            return {
              id: String(r.id),
              name: label,
              coins: Number(r.coins || 0),
            };
          });
        setPlayers(mappedPlayers);
      }

      if (!resolvedUid) return;

      const { data: msgRows } = await sb
        .from('dm_messages')
        .select('*')
        .or(`sender_id.eq.${resolvedUid},recipient_id.eq.${resolvedUid}`)
        .order('created_at', { ascending: true })
        .limit(150);

      if (Array.isArray(msgRows)) {
        const typed: DmMessageRow[] = msgRows.map((m) => ({
          id: String(m.id),
          sender_id: String(m.sender_id),
          sender_name: String(m.sender_name || 'Pemain'),
          recipient_id: String(m.recipient_id),
          recipient_name: String(m.recipient_name || 'Pemain'),
          body: String(m.body || ''),
          is_read: Boolean(m.is_read),
          created_at: String(m.created_at || ''),
        }));
        setMessages(typed);
        const unreadTotal = typed.filter(
          (m) => m.recipient_id === resolvedUid && !m.is_read
        ).length;
        onUnreadCountChange?.(unreadTotal);
      }
    } catch {
      // Aman jika tabel Fase 3 belum dibuat
    }
  }, [currentUserId, onUnreadCountChange]);

  useEffect(() => {
    void loadPlayersAndMessages();
    const timer = window.setInterval(() => {
      void loadPlayersAndMessages();
    }, 8000);
    return () => window.clearInterval(timer);
  }, [loadPlayersAndMessages]);

  useEffect(() => {
    if (!uid) return;
    let channel: ReturnType<ReturnType<typeof getSupabaseBrowser>['channel']> | null = null;
    try {
      const sb = getSupabaseBrowser();
      channel = sb
        .channel(`nalarplay-dm-${uid}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'dm_messages' },
          () => {
            void loadPlayersAndMessages();
          }
        )
        .subscribe();
    } catch {}
    return () => {
      if (channel) {
        try {
          void getSupabaseBrowser().removeChannel(channel);
        } catch {}
      }
    };
  }, [uid, loadPlayersAndMessages]);

  const openChatWithPeer = async (peer: { id: string; name: string }) => {
    setActivePeer(peer);
    setDirectoryOpen(false);
    if (!uid) return;
    try {
      const sb = getSupabaseBrowser();
      await sb
        .from('dm_messages')
        .update({ is_read: true })
        .eq('sender_id', peer.id)
        .eq('recipient_id', uid)
        .eq('is_read', false);
      void loadPlayersAndMessages();
    } catch {}
  };

  const sendMessage = async () => {
    if (!activePeer || !draftMsg.trim() || sending) return;
    setSending(true);
    try {
      const sb = getSupabaseBrowser();
      let senderUid = uid;
      if (!senderUid) {
        const {
          data: { user },
        } = await sb.auth.getUser();
        if (user?.id) {
          senderUid = user.id;
          setUid(user.id);
        }
      }
      if (!senderUid) throw new Error('Sesi belum siap');

      const { error } = await sb.from('dm_messages').insert({
        sender_id: senderUid,
        sender_name: playerName,
        recipient_id: activePeer.id,
        recipient_name: activePeer.name,
        body: draftMsg.trim(),
      });
      if (error) throw error;
      setDraftMsg('');
      await loadPlayersAndMessages();
    } catch {
      showToast('Gagal mengirim pesan. Jalankan SQL Fase 3 di Supabase terlebih dahulu.');
    } finally {
      setSending(false);
    }
  };

  const threadMap = new Map<
    string,
    { peerId: string; peerName: string; lastText: string; lastTime: string; unread: number }
  >();

  for (const m of messages) {
    const isSender = m.sender_id === uid;
    const peerId = isSender ? m.recipient_id : m.sender_id;
    const peerName = isSender ? m.recipient_name : m.sender_name;
    const prev = threadMap.get(peerId);
    const unreadInc = !isSender && !m.is_read ? 1 : 0;
    threadMap.set(peerId, {
      peerId,
      peerName,
      lastText: m.body,
      lastTime: formatRelativeTime(m.created_at),
      unread: (prev?.unread || 0) + unreadInc,
    });
  }

  const threadList = Array.from(threadMap.values()).filter((t) =>
    t.peerName.toLowerCase().includes(searchChat.trim().toLowerCase())
  );

  const activeConversation = activePeer
    ? messages.filter(
        (m) =>
          (m.sender_id === uid && m.recipient_id === activePeer.id) ||
          (m.sender_id === activePeer.id && m.recipient_id === uid)
      )
    : [];

  return (
    <main className="space-y-4 px-4 pb-28 pt-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black text-white">Pesan Pemain</h1>
          <p className="text-xs text-zinc-400">Direct Message real-time antar pemain NalarPlay.</p>
        </div>
        <button
          type="button"
          onClick={() => setDirectoryOpen(true)}
          className="flex items-center gap-1.5 rounded-xl bg-[#0F3138] px-3 py-2 text-xs font-extrabold text-[#64F7B8] ring-1 ring-[#64F7B8]/30"
        >
          <UserPlus className="h-3.5 w-3.5" />
          <span>Chat Baru</span>
        </button>
      </div>

      <div className="rounded-2xl border border-[#184B54] bg-[#081E22]/90 p-3">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-bold text-zinc-400">
            Pemain Terdaftar ({players.length})
          </p>
          <button
            type="button"
            onClick={() => setDirectoryOpen(true)}
            className="text-[11px] font-bold text-[#64F7B8]"
          >
            Lihat Semua
          </button>
        </div>
        <div className="mt-2.5 flex gap-3 overflow-x-auto pb-1">
          {players.length === 0 ? (
            <p className="text-xs text-zinc-400">
              Belum ada pemain lain yang terdaftar.
            </p>
          ) : (
            players.slice(0, 10).map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => void openChatWithPeer({ id: pl.id, name: pl.name })}
                className="flex shrink-0 flex-col items-center gap-1 text-center"
              >
                <div className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#164A54] to-[#0B262B] text-sm font-black text-[#64F7B8] ring-1 ring-[#256C79]">
                  <span>{pl.name.slice(0, 1).toUpperCase()}</span>
                  <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#081E22] bg-[#64F7B8]" />
                </div>
                <span className="max-w-[64px] truncate text-[11px] font-bold text-zinc-200">
                  {pl.name}
                </span>
              </button>
            ))
          )}
        </div>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
        <input
          type="text"
          value={searchChat}
          onChange={(e) => setSearchChat(e.target.value)}
          placeholder="Cari percakapan atau nama pemain..."
          className="w-full rounded-2xl border border-[#194C56] bg-[#081E22] py-2.5 pl-10 pr-4 text-xs text-white placeholder:text-zinc-500 focus:border-[#64F7B8] focus:outline-none"
        />
      </div>

      {activePeer ? (
        <div className="rounded-3xl border border-[#1E5964] bg-[#081E22] p-3.5">
          <div className="flex items-center justify-between border-b border-[#15424B] pb-2.5">
            <div>
              <p className="text-xs font-black text-white">{activePeer.name}</p>
              <p className="text-[10px] text-[#64F7B8]">Direct Message NalarPlay</p>
            </div>
            <button
              type="button"
              onClick={() => setActivePeer(null)}
              className="rounded-lg bg-[#10343B] px-2.5 py-1 text-[11px] font-bold text-zinc-300"
            >
              Kembali
            </button>
          </div>

          <div className="my-3 max-h-64 space-y-2 overflow-y-auto">
            {activeConversation.length === 0 ? (
              <p className="py-6 text-center text-xs text-zinc-400">
                Mulai sapa {activePeer.name} untuk bertukar strategi atau diskusi game.
              </p>
            ) : (
              activeConversation.map((m) => {
                const isMine = m.sender_id === uid;
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col rounded-2xl px-3 py-2 text-xs ${
                      isMine
                        ? 'ml-8 bg-[#64F7B8] font-semibold text-[#05181B]'
                        : 'mr-8 bg-[#10343B] text-white'
                    }`}
                  >
                    <span>{m.body}</span>
                    <span className="mt-0.5 text-[9px] opacity-70">
                      {formatRelativeTime(m.created_at)}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={draftMsg}
              onChange={(e) => setDraftMsg(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void sendMessage();
              }}
              placeholder={`Tulis pesan ke ${activePeer.name}...`}
              className="flex-1 rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 text-xs text-white focus:border-[#64F7B8] focus:outline-none"
            />
            <button
              type="button"
              disabled={sending}
              onClick={() => void sendMessage()}
              className="flex items-center justify-center rounded-xl bg-[#64F7B8] px-3.5 text-[#05181B]"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : threadList.length > 0 ? (
        <div className="space-y-2">
          {threadList.map((t) => (
            <button
              key={t.peerId}
              type="button"
              onClick={() => void openChatWithPeer({ id: t.peerId, name: t.peerName })}
              className="flex w-full items-center justify-between rounded-2xl border border-[#184B54] bg-[#092024] p-3.5 text-left"
            >
              <div className="min-w-0 pr-2">
                <p className="text-xs font-extrabold text-white">{t.peerName}</p>
                <p className="mt-0.5 line-clamp-1 text-xs text-zinc-400">{t.lastText}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="text-[10px] text-zinc-400">{t.lastTime}</span>
                {t.unread > 0 && (
                  <span className="rounded-full bg-[#64F7B8] px-2 py-0.5 text-[10px] font-black text-[#05181B]">
                    {t.unread}
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center rounded-3xl border border-[#184B54] bg-[#081E22]/70 px-6 py-12 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-[#64F7B8]/20 to-sky-400/10 text-[#64F7B8] ring-1 ring-[#64F7B8]/30">
            <MessageSquare className="h-8 w-8" />
          </div>
          <h3 className="mt-4 text-sm font-black text-white">Belum Ada Percakapan</h3>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            Ketuk tombol <span className="font-bold text-[#64F7B8]">Chat Baru</span> atau pilih
            pemain di atas untuk memulai obrolan.
          </p>
        </div>
      )}

      {directoryOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-3 backdrop-blur-sm sm:items-center">
          <div className="max-h-[80vh] w-full max-w-[440px] overflow-y-auto rounded-3xl border border-[#1E5964] bg-[#081E22] p-4 text-white">
            <div className="flex items-center justify-between border-b border-[#15424B] pb-3">
              <h3 className="text-sm font-black text-[#64F7B8]">Pilih Pemain Tujuan</h3>
              <button
                type="button"
                onClick={() => setDirectoryOpen(false)}
                className="rounded-lg bg-[#11373F] p-1.5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 space-y-2 text-xs">
              {players.length === 0 ? (
                <p className="py-6 text-center text-zinc-400">
                  Belum ada pemain lain yang terdaftar di database.
                </p>
              ) : (
                players.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => void openChatWithPeer({ id: pl.id, name: pl.name })}
                    className="flex w-full items-center justify-between rounded-2xl border border-[#184B54] bg-[#061619] p-3 text-left hover:border-[#64F7B8]"
                  >
                    <div>
                      <p className="font-extrabold text-white">{pl.name}</p>
                      <p className="text-[11px] text-zinc-400">Koleksi: {pl.coins} Koin</p>
                    </div>
                    <span className="rounded-xl bg-[#64F7B8] px-3 py-1.5 font-black text-[#05181B]">
                      Kirim Pesan
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}


export function DompetTabView({
  onOpenTopup,
  coins,
  diamonds,
  onConvertDiamonds,
  busy,
  onCheckin,
  packages,
  showToast,
}: {
  coins: number;
  diamonds: number;
  onConvertDiamonds: (diamondCount: number) => void;
  busy: boolean;
  onCheckin: () => void;
  packages: TopupPkg[];
  onOpenTopup?: () => void;
  showToast: (msg: string) => void;
}) {
  const [noticeModal, setNoticeModal] = useState<NalarPlayNoticeState | null>(null);
  const [vipModal, setVipModal] = useState<{ title: string; message: string; reload?: boolean } | null>(null);
  const isVipMember = useAccountVipStatus();
  const [sectionOpen, setSectionOpen] = useState<'none' | 'convert' | 'topup' | 'history' | 'pass'>('topup');
  const [convertAmount, setConvertAmount] = useState(5);
  const [walletHistory, setWalletHistory] = useState<Array<{
    id: string;
    type: string;
    title: string;
    deltaText: string;
    status: string;
    createdAt: string;
  }>>([]);

  useEffect(() => {
    let active = true;
    apiFetch<{
      ok?: boolean;
      history?: Array<{
        id: string;
        type: string;
        title: string;
        deltaText: string;
        status: string;
        createdAt: string;
      }>;
    }>('/api/wallet/history', { cache: 'no-store' })
      .then((res) => {
        if (active && Array.isArray(res?.history)) {
          setWalletHistory(res.history.slice(0, 12));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [coins, diamonds]);



  return (
    <main className="space-y-4 px-4 pb-28 pt-4">
      <div className="relative overflow-hidden rounded-3xl border border-[#64F7B8]/40 bg-gradient-to-br from-[#0F3F47] via-[#09262B] to-[#051417] p-5 shadow-[0_14px_34px_rgba(0,0,0,0.5)]">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#64F7B8]">
              SALDO DOMPET NALARPLAY
            </p>
            <div className="mt-2 flex items-baseline gap-2">
              <Coins className="h-6 w-6 text-amber-300" />
              <span className="text-4xl font-black tracking-tight text-white">{coins}</span>
              <span className="text-xs font-extrabold text-amber-300">Koin</span>
            </div>
            <p className="mt-1 text-[11px] text-zinc-300">
              Saldo Berlian: <span className="font-extrabold text-sky-300">{diamonds} Berlian</span>
            </p>
          </div>

          <button
            type="button"
            onClick={onCheckin}
            disabled={busy}
            className="flex items-center gap-1.5 rounded-2xl bg-[#071C20]/90 px-3.5 py-2.5 text-xs font-extrabold text-[#64F7B8] ring-1 ring-[#64F7B8]/40 transition hover:bg-[#0D2E34]"
          >
            <CalendarCheck className="h-4 w-4" />
            <span>Absen Harian</span>
          </button>
        </div>

        <p className="mt-3 border-t border-[#1C5560]/70 pt-2.5 text-[11px] leading-relaxed text-zinc-300">
          Koin digunakan untuk otomasi permanen, percepatan modal usaha, dan ekspansi fitur premium di dalam simulasi.
        </p>
      </div>

      <button
        type="button"
        onClick={() => setSectionOpen(sectionOpen === 'convert' ? 'none' : 'convert')}
        className="flex w-full items-center justify-between rounded-2xl border border-[#184B54] bg-[#081E22] p-3.5 text-left"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-400/15 text-sky-300 ring-1 ring-sky-400/30">
            <Gem className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-extrabold text-white">Tukar Berlian ke Koin</p>
            <p className="text-[11px] text-zinc-400">Kurs aktif: 1 Berlian = 100 Koin (Sync Cloud)</p>
          </div>
        </div>
        <ChevronRight className="h-4 w-4 text-zinc-400" />
      </button>

      {sectionOpen === 'convert' && (
        <div className="rounded-2xl border border-sky-400/30 bg-[#071B1F] p-3.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-zinc-300">Jumlah Berlian ditukar:</span>
            <div className="flex items-center gap-1.5">
              {[1, 5, 10].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setConvertAmount(val)}
                  className={`rounded-lg px-2.5 py-1 font-bold ${
                    convertAmount === val ? 'bg-sky-400 text-[#05181B]' : 'bg-[#0F3138] text-zinc-300'
                  }`}
                >
                  {val} 💎
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onConvertDiamonds(convertAmount)}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-400 py-2.5 font-black text-[#05181B]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>
              Tukar {convertAmount} Berlian → +{convertAmount * 100} Koin
            </span>
          </button>
        </div>
      )}

      <div className="space-y-2">
        <h2 className="text-sm font-extrabold text-white">Membership</h2>
        <button
          type="button"
          onClick={async () => {
              if (isVipMember) {
                setVipModal({
                  title: 'NalarPass VIP Aktif',
                  message: 'Status VIP sudah aktif di akun kamu. Lencana emas VIP tampil otomatis di Profil dan Global Leaderboard.',
                  reload: false,
                });
                return;
              }
              const { error } = await supabase.rpc('unlock_vip_with_diamonds');
              if (error) {
                setVipModal({ title: 'Aktivasi VIP Gagal', message: error.message || 'Saldo Berlian belum mencukupi (butuh 100 Berlian).', reload: false });
                return;
              }
              setVipModal({ title: 'Aktivasi VIP Berhasil!', message: 'Selamat! Status NalarPass VIP aktif & bonus +500 Koin langsung masuk ke dompetmu.', reload: true });
              window.location.reload();
            }}
          className="flex w-full items-center justify-between rounded-3xl border border-amber-400/35 bg-gradient-to-r from-[#1A2922] via-[#0B282C] to-[#081E22] p-4 text-left"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300 ring-1 ring-amber-300/40">
              <Crown className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-black text-white">{isVipMember ? 'NalarPass VIP • AKTIF' : 'NalarPass VIP • 100 Berlian'}</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-300">
                Lencana VIP di Leaderboard, bonus langsung +500 Koin, & akses fitur eksklusif.
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-amber-300" />
        </button>

        {sectionOpen === 'pass' && (
<div className="rounded-2xl border border-amber-400/30 bg-[#071A1D] p-3.5 text-xs text-zinc-300">
            <ul className="space-y-1.5">
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-[#64F7B8]" />
                <span>Bonus langsung +3.000 Koin & bingkai profil VIP</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-[#64F7B8]" />
                <span>Akses awal simulasi baru sebelum rilis publik</span>
              </li>
            </ul>
            <button
              type="button"
              onClick={() => onOpenTopup ? onOpenTopup() : void triggerTopupCheckout('nalarpass-vip', 'NalarPass VIP (Promo)', 'Rp19.000', 3000)}
              className="mt-3 w-full rounded-xl bg-amber-300 py-2.5 font-black text-[#05181B]"
            >
              Aktifkan NalarPass (Rp19.000 Promo Pertama)
            </button>
          </div>
        )}
      </div>

      <DompetTopupSection packages={packages} showToast={showToast} />

      <div className="space-y-2 rounded-2xl border border-[#184B54] bg-[#081E22] p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#64F7B8]" />
            <h3 className="text-xs font-black uppercase tracking-wider text-white">
              Riwayat Transaksi Dompet
            </h3>
          </div>
          <span className="text-[10px] text-zinc-400">Cloud Sync</span>
        </div>
        {walletHistory.length === 0 ? (
          <p className="text-[11px] text-zinc-400">Belum ada riwayat transaksi tercatat.</p>
        ) : (
          <div className="space-y-2 pt-1">
            {walletHistory.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#143E45] bg-[#051417] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-bold text-white">{item.title}</p>
                  <p className="text-[10px] text-zinc-400">{formatRelativeTime(item.createdAt)}</p>
                </div>
                <span className="shrink-0 font-black text-[#64F7B8]">{item.deltaText}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      
    
      {vipModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#040E10]/85 p-5 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-amber-400/40 bg-[#08191C] p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-400/15 text-amber-300">
              <Crown className="h-7 w-7" />
            </div>
            <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-amber-300">
              <Sparkles className="h-3 w-3" /> Membership Eksklusif
            </span>
            <h3 className="mt-2 text-lg font-black text-white">{vipModal.title}</h3>
            <p className="mt-2 text-xs leading-relaxed text-zinc-300">{vipModal.message}</p>
            <div className="mt-4 rounded-2xl border border-[#174A52] bg-[#051214] px-3.5 py-2.5 text-[11px] text-amber-200/90">
              Lencana VIP Leaderboard • Bonus +500 Koin • Fitur Eksklusif
            </div>
            <button
              type="button"
              onClick={() => {
                const shouldReload = Boolean(vipModal.reload);
                setVipModal(null);
                if (shouldReload) window.location.reload();
              }}
              className="mt-5 w-full rounded-2xl bg-[#64F7B8] py-3 text-xs font-black text-[#041417] transition hover:brightness-105 active:scale-95"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}

      <NalarPlayNoticeModal notice={noticeModal} onClose={() => setNoticeModal(null)} />
</main>
  );
}

export function ProfilTabView({
  playerName,
  playerEmail,
  isGoogleLinked,
  coins,
  gamesCount,
  favorites,
  allGames,
  onOpenGame,
  onSignInGoogle,
  onSignOut,
  onCheckin,
  busy,
  showToast,
}: {
  playerName: string;
  playerEmail: string;
  isGoogleLinked: boolean;
  coins: number;
  gamesCount: number;
  favorites: string[];
  allGames: PortalGameMeta[];
  onOpenGame: (slug: string) => void;
  onSignInGoogle?: () => void;
  onSignOut?: () => void;
  onCheckin: () => void;
  busy: boolean;
  showToast: (msg: string) => void;
}) {
  const isVipMember = useAccountVipStatus();
  const [customName, setCustomName] = useState(() => getCachedProfileMedia().displayName || playerName);
  const [avatarUrl, setAvatarUrl] = useState(() => getCachedProfileMedia().avatarUrl || '');
  const [bannerUrl, setBannerUrl] = useState(() => getCachedProfileMedia().bannerUrl || '');
  const [devStatus, setDevStatus] = useState<DeveloperStatusPayload | null>(null);
  const [devModalOpen, setDevModalOpen] = useState(false);
  const [avatarIdx, setAvatarIdx] = useState(0);
  const [coverIdx, setCoverIdx] = useState(0);
  const [editIdentityOpen, setEditIdentityOpen] = useState(false);
  const [uploadingKind, setUploadingKind] = useState<null | 'avatar' | 'banner' | 'name'>(null);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [activeSubModal, setActiveSubModal] = useState<
    null | 'akun' | 'koleksi' | 'prestasi' | 'misi' | 'klip'
  >(null);

  useEffect(() => {
    let active = true;
    const loadProfileMedia = async () => {
      try {
        const res = await apiFetch<{
          ok?: boolean;
          profile?: {
            fullName?: string;
            username?: string;
            avatarUrl?: string | null;
            bannerUrl?: string | null;
          };
        }>('/api/profile/me', { cache: 'no-store' });

        if (!active || !res?.profile) return;
        const dbName = String(res.profile.fullName || res.profile.username || '');
        const dbAvatar = String(res.profile.avatarUrl || '');
        const dbBanner = String(res.profile.bannerUrl || '');

        if (dbName) setCustomName(dbName);
        if (dbAvatar) setAvatarUrl(dbAvatar);
        if (dbBanner) setBannerUrl(dbBanner);

        setCachedProfileMedia({
          displayName: dbName || playerName,
          avatarUrl: dbAvatar,
          bannerUrl: dbBanner,
        });
      } catch {
        // Abaikan jika offline
      }
    };

    void loadProfileMedia();
    if (isGoogleLinked) {
      void fetchDeveloperStatus(false)
        .then((res) => {
          if (res) setDevStatus(res);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [playerName]);

  const handleSelectMediaFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'avatar' | 'banner'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingKind(kind);
    try {
      const url = await uploadProfileImage(file, kind);
      if (kind === 'avatar') setAvatarUrl(url);
      else setBannerUrl(url);
      showToast(
        kind === 'avatar'
          ? 'Foto profil berhasil diperbarui!'
          : 'Banner profil berhasil diperbarui!'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengupload gambar.');
    } finally {
      setUploadingKind(null);
    }
  };

  const handleResetCustomMedia = async (kind: 'avatar' | 'banner') => {
    setUploadingKind(kind);
    try {
      if (kind === 'avatar') {
        setAvatarUrl('');
        setCachedProfileMedia({ avatarUrl: '' });
        await apiFetch('/api/profile/me', {
          method: 'PATCH',
          body: JSON.stringify({ avatarUrl: null }),
        });
        showToast('Foto profil dikembalikan ke avatar bawaan.');
      } else {
        setBannerUrl('');
        setCachedProfileMedia({ bannerUrl: '' });
        await apiFetch('/api/profile/me', {
          method: 'PATCH',
          body: JSON.stringify({ bannerUrl: null }),
        });
        showToast('Banner dikembalikan ke tema warna bawaan.');
      }
    } catch {
      showToast('Gagal mereset tampilan.');
    } finally {
      setUploadingKind(null);
    }
  };

  const handleSaveName = async () => {
    setUploadingKind('name');
    try {
      await saveProfileDisplayName(customName || playerName);
      showToast('Nama tampilan berhasil disimpan!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan nama.');
    } finally {
      setUploadingKind(null);
    }
  };

  const favoriteGames = allGames.filter((g) => favorites.includes(g.slug));
  const activeAvatar = AVATAR_PRESETS[avatarIdx] || AVATAR_PRESETS[0];
  const activeCover = COVER_PRESETS[coverIdx] || COVER_PRESETS[0];

  return (
    <main className="space-y-4 px-4 pb-28 pt-4">
      <div className="overflow-hidden rounded-3xl border border-[#1E5964] bg-[#081E22] shadow-xl">
        <div
          className={`relative h-32 bg-gradient-to-r ${activeCover.cls} bg-cover bg-center p-3`}
          style={bannerUrl ? { backgroundImage: `url(${bannerUrl})` } : undefined}
        >
          {bannerUrl && (
            <div className="absolute inset-0 bg-gradient-to-t from-[#081E22] via-black/25 to-black/30" />
          )}

          <div className="relative z-10 flex items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-black/55 px-2.5 py-1.5 text-[11px] font-bold text-white backdrop-blur transition hover:bg-black/75">
              <ImagePlus className="h-3.5 w-3.5 text-cyan-300" />
              <span>{uploadingKind === 'banner' ? 'Mengupload...' : 'Upload Banner'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={uploadingKind !== null}
                onChange={(e) => void handleSelectMediaFile(e, 'banner')}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={() => setEditIdentityOpen(!editIdentityOpen)}
              className="flex items-center gap-1 rounded-xl bg-black/55 px-2.5 py-1.5 text-[11px] font-bold text-white backdrop-blur transition hover:bg-black/75"
            >
              <Sparkles className="h-3 w-3 text-[#64F7B8]" />
              <span>{editIdentityOpen ? 'Tutup Edit' : 'Edit Tampilan'}</span>
            </button>
          </div>
        </div>

        <div className="relative px-4 pb-4">
          <div className="-mt-9 flex items-end justify-between">
            <div className="relative">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={customName || playerName}
                  className="h-16 w-16 rounded-2xl object-cover shadow-lg ring-4 ring-[#081E22]"
                />
              ) : (
                <div
                  className={`flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br ${activeAvatar.bg} text-2xl shadow-lg ring-4 ring-[#081E22]`}
                >
                  <span>{activeAvatar.icon}</span>
                </div>
              )}

              <label
                title="Ganti Foto Profil"
                className="absolute -bottom-1.5 -right-1.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-xl border border-[#1E5964] bg-[#0B2B31] text-[#64F7B8] shadow-md transition hover:scale-105"
              >
                <Camera className="h-3.5 w-3.5" />
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={uploadingKind !== null}
                  onChange={(e) => void handleSelectMediaFile(e, 'avatar')}
                  className="hidden"
                />
              </label>
            </div>

            <div data-vip-badge-group="true" className="flex flex-wrap items-center justify-end gap-1.5">
              <span className="rounded-full bg-[#64F7B8]/15 px-3 py-1 text-[10px] font-extrabold text-[#64F7B8] ring-1 ring-[#64F7B8]/30">
                {isGoogleLinked ? 'Akun Google Terhubung' : 'Mode Tamu'}
              </span>
              {isVipMember && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-400/15 px-2.5 py-0.5 text-[10px] font-black text-amber-300">
                  <Crown className="h-3 w-3" /> MEMBER VIP
                </span>
              )}
            </div>
          </div>

          <h1 className="mt-2.5 text-lg font-black text-white">{customName || playerName}</h1>
          <p className="text-xs text-zinc-400">{playerEmail || 'Progres tersimpan di perangkat & cloud'}</p>

          {editIdentityOpen && (
            <div className="mt-3 space-y-3 rounded-2xl border border-[#1B525C] bg-[#061619] p-3 text-xs">
              <div>
                <label className="font-bold text-zinc-300">Nama Tampilan</label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Nama tampilanmu"
                    className="flex-1 rounded-xl border border-[#1B525C] bg-[#092227] px-3 py-1.5 text-white"
                  />
                  <button
                    type="button"
                    disabled={uploadingKind !== null}
                    onClick={() => void handleSaveName()}
                    className="rounded-xl bg-[#64F7B8] px-3 py-1.5 font-extrabold text-[#05181B] disabled:opacity-60"
                  >
                    {uploadingKind === 'name' ? '...' : 'Simpan'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-950/50 px-3 py-2 font-bold text-cyan-200 transition hover:bg-cyan-900/50">
                  <Camera className="h-3.5 w-3.5" />
                  <span>{uploadingKind === 'avatar' ? 'Upload...' : 'Foto Profil'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={uploadingKind !== null}
                    onChange={(e) => void handleSelectMediaFile(e, 'avatar')}
                    className="hidden"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#64F7B8]/35 bg-[#0D3037] px-3 py-2 font-bold text-[#64F7B8] transition hover:bg-[#12414A]">
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>{uploadingKind === 'banner' ? 'Upload...' : 'Banner Sampul'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={uploadingKind !== null}
                    onChange={(e) => void handleSelectMediaFile(e, 'banner')}
                    className="hidden"
                  />
                </label>
              </div>

              {(avatarUrl || bannerUrl) && (
                <div className="flex flex-wrap gap-2">
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => void handleResetCustomMedia('avatar')}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-300"
                    >
                      <Trash2 className="h-3 w-3" /> Hapus Foto Profil
                    </button>
                  )}
                  {bannerUrl && (
                    <button
                      type="button"
                      onClick={() => void handleResetCustomMedia('banner')}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-300"
                    >
                      <Trash2 className="h-3 w-3" /> Hapus Banner
                    </button>
                  )}
                </div>
              )}

              <div>
                <label className="font-bold text-zinc-300">Atau Pilih Avatar & Tema Bawaan</label>
                <div className="mt-1.5 flex items-center gap-2">
                  {AVATAR_PRESETS.map((av, idx) => (
                    <button
                      key={av.id}
                      type="button"
                      onClick={() => {
                        setAvatarUrl('');
                        setAvatarIdx(idx);
                      }}
                      className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${av.bg} text-base ${
                        !avatarUrl && avatarIdx === idx ? 'ring-2 ring-white' : 'opacity-70'
                      }`}
                    >
                      {av.icon}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setBannerUrl('');
                      setCoverIdx((prev) => (prev + 1) % COVER_PRESETS.length);
                    }}
                    className="ml-auto rounded-xl bg-[#10343B] px-2.5 py-1 text-[11px] font-bold text-[#64F7B8]"
                  >
                    Ganti Sampul
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Ringkasan Statistik */}
      <div className="grid grid-cols-3 divide-x divide-[#17464F] rounded-2xl border border-[#184B54] bg-[#081E22] py-3.5 text-center">
        <div>
          <p className="text-base font-black text-white">{Math.max(1, gamesCount)}</p>
          <p className="mt-0.5 text-[11px] text-zinc-400">Permainan</p>
        </div>
        <div>
          <p className="text-base font-black text-sky-300">{isGoogleLinked ? 'Aktif' : 'Lokal'}</p>
          <p className="mt-0.5 text-[11px] text-zinc-400">Cloud Save</p>
        </div>
        <div>
          <p className="text-base font-black text-[#64F7B8]">{coins}</p>
          <p className="mt-0.5 text-[11px] text-zinc-400">Koin</p>
        </div>
      </div>

      {/* Misi Harian Otomatis */}
      <ReferralMissionsCard userId={''} isGoogleLinked={isGoogleLinked} showToast={showToast} />

      {/* Daftar Menu Profil Lengkap */}
      <div className="divide-y divide-[#143D45] overflow-hidden rounded-3xl border border-[#184B54] bg-[#081E22]">
        {[
          {
            key: 'akun' as const,
            title: 'Akun',
            desc: 'Foto profil, banner, keamanan & logout.',
            icon: Settings,
          },
          {
            key: 'koleksi' as const,
            title: 'Koleksi',
            desc: `${favoriteGames.length} game favorit tersimpan.`,
            icon: Bookmark,
          },
          {
            key: 'prestasi' as const,
            title: 'Prestasi Pemain',
            desc: 'Peringkat, rekor armada, dan lencana.',
            icon: Trophy,
          },
          {
            key: 'misi' as const,
            title: 'Absen Harian',
            desc: 'Klaim bonus koin harianmu setiap hari.',
            icon: Gift,
          },
          {
            key: 'klip' as const,
            title: 'Klip untuk NalarPlay',
            desc: 'Unggah klip TikTok/Shorts dan dapat koin.',
            icon: Video,
          },
          {
            key: 'developer' as const,
            title: devStatus?.role === 'developer' || devStatus?.isAdmin ? 'Developer Studio' : devStatus?.application?.status === 'pending' ? 'Pengajuan Developer (Menunggu)' : 'Daftar Sebagai Developer',
            desc: devStatus?.role === 'developer' || devStatus?.isAdmin ? 'Unggah & kelola game 2D/3D WebGL kamu.' : devStatus?.application?.status === 'pending' ? 'Pendaftaran kreator sedang ditinjau admin.' : 'Ajukan akses kreator untuk upload game ke NalarPlay.',
            icon: Code2,
          },
        ].map((item) => {
          const IconComp = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                if (item.key === 'developer') {
                  setDevModalOpen(true);
                } else {
                  setActiveSubModal(item.key);
                }
              }}
              className="flex w-full items-center justify-between p-4 text-left transition hover:bg-[#0B262B]"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#0D3037] text-[#64F7B8]">
                  <IconComp className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-extrabold text-white">{item.title}</p>
                  <p className="mt-0.5 text-[11px] text-zinc-400">{item.desc}</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-zinc-400" />
            </button>
          );
        })}
      </div>

      <DeveloperApplyModal
        open={devModalOpen}
        onClose={() => setDevModalOpen(false)}
        isGoogleLinked={isGoogleLinked}
        initialStudioName={customName || playerName}
        showToast={showToast}
        onStatusUpdated={(next) => setDevStatus(next)}
      />

      {/* Modal Sub-Menu Profil */}
      {activeSubModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center">
          <div className="w-full max-w-[440px] rounded-3xl border border-[#1E5964] bg-[#071D21] p-4 text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#16454E] pb-3">
              <h3 className="text-sm font-black text-[#64F7B8]">
                {activeSubModal === 'akun' && 'Pengaturan Akun'}
                {activeSubModal === 'koleksi' && 'Koleksi Game Favorit'}
                {activeSubModal === 'prestasi' && 'Lencana & Prestasi'}
                {activeSubModal === 'misi' && 'Absen Harian'}
                {activeSubModal === 'klip' && 'Program Kreator Klip'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setConfirmLogout(false);
                  setActiveSubModal(null);
                }}
                className="rounded-xl bg-[#0D2E34] p-1.5 text-zinc-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {activeSubModal === 'akun' && (
              <div className="mt-3 space-y-3 text-xs">
                <div className="flex items-center gap-3 rounded-2xl border border-[#184B54] bg-[#061619] p-3">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={customName || playerName}
                      className="h-12 w-12 rounded-2xl object-cover ring-2 ring-[#64F7B8]/40"
                    />
                  ) : (
                    <div
                      className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${activeAvatar.bg} text-xl`}
                    >
                      {activeAvatar.icon}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-black text-white">{customName || playerName}</p>
                    <p className="truncate text-[11px] text-zinc-400">
                      {isGoogleLinked ? `Google (${playerEmail})` : 'Akun Tamu Lokal'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-[#1E5964] bg-[#0B262B] px-3 py-2.5 font-bold text-cyan-200 transition hover:border-cyan-400/50">
                    <Camera className="h-3.5 w-3.5 text-cyan-300" />
                    <span>{uploadingKind === 'avatar' ? 'Upload...' : 'Ganti Foto Profil'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={uploadingKind !== null}
                      onChange={(e) => void handleSelectMediaFile(e, 'avatar')}
                      className="hidden"
                    />
                  </label>

                  <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-[#1E5964] bg-[#0B262B] px-3 py-2.5 font-bold text-[#64F7B8] transition hover:border-[#64F7B8]/50">
                    <ImagePlus className="h-3.5 w-3.5" />
                    <span>{uploadingKind === 'banner' ? 'Upload...' : 'Ganti Banner'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={uploadingKind !== null}
                      onChange={(e) => void handleSelectMediaFile(e, 'banner')}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="rounded-2xl border border-[#184B54] bg-[#061619] p-3">
                  <p className="text-[11px] text-zinc-400">Status Sinkronisasi Cloud</p>
                  <p className="mt-0.5 font-extrabold text-white">
                    {isGoogleLinked
                      ? 'Terhubung penuh ke Cloud (Koin, Berlian & Save Game aman)'
                      : 'Belum terhubung — hubungkan akun Google agar progres tidak hilang'}
                  </p>
                  {!isGoogleLinked && onSignInGoogle && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSubModal(null);
                        onSignInGoogle();
                      }}
                      className="mt-2.5 w-full rounded-xl bg-[#64F7B8] py-2 font-black text-[#05181B]"
                    >
                      Hubungkan Akun Google
                    </button>
                  )}
                </div>

                {onSignOut && (
                  <div className="border-t border-[#16454E] pt-3">
                    {!confirmLogout ? (
                      <button
                        type="button"
                        onClick={() => setConfirmLogout(true)}
                        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/40 bg-rose-950/35 py-2.5 font-extrabold text-rose-300 transition hover:bg-rose-900/45"
                      >
                        <LogOut className="h-4 w-4" />
                        <span>Keluar dari Akun (Logout)</span>
                      </button>
                    ) : (
                      <div className="space-y-2 rounded-2xl border border-rose-500/40 bg-rose-950/30 p-3">
                        <p className="text-[11px] font-bold text-rose-200">
                          Yakin ingin keluar dari sesi akun ini?
                        </p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmLogout(false)}
                            className="flex-1 rounded-xl bg-[#0D2E34] py-2 font-bold text-zinc-300"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSubModal(null);
                              onSignOut();
                            }}
                            className="flex-1 rounded-xl bg-rose-500 py-2 font-black text-white"
                          >
                            Ya, Logout
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {activeSubModal === 'koleksi' && (
              <div className="mt-3 space-y-2 text-xs">
                {favoriteGames.length === 0 ? (
                  <p className="text-zinc-400">Belum ada game favorit yang disimpan.</p>
                ) : (
                  favoriteGames.map((g) => (
                    <div
                      key={g.slug}
                      className="flex items-center justify-between rounded-2xl border border-[#184B54] bg-[#061619] p-3"
                    >
                      <span className="font-bold text-white">{g.title}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSubModal(null);
                          onOpenGame(g.slug);
                        }}
                        className="rounded-xl bg-[#64F7B8] px-3 py-1.5 font-black text-[#05181B]"
                      >
                        Mainkan
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeSubModal === 'prestasi' && (
              <div className="mt-3 space-y-2 text-xs">
                {[
                  { title: 'Perintis NalarPlay', desc: 'Bergabung dan memulai simulasi pertama.', done: true },
                  { title: 'Juragan Kolektor Koin', desc: 'Mengumpulkan minimal 50 Koin NalarPlay.', done: coins >= 50 },
                  { title: 'Ekspansi Regional', desc: 'Membuka Cabang Regional di Juragan Ojol.', done: false },
                ].map((badge) => (
                  <div
                    key={badge.title}
                    className="flex items-center justify-between rounded-2xl border border-[#184B54] bg-[#061619] p-3"
                  >
                    <div className="flex items-center gap-2.5">
                      <Award className={`h-5 w-5 ${badge.done ? 'text-amber-300' : 'text-zinc-500'}`} />
                      <div>
                        <p className="font-extrabold text-white">{badge.title}</p>
                        <p className="text-[11px] text-zinc-400">{badge.desc}</p>
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        badge.done ? 'bg-[#64F7B8]/15 text-[#64F7B8]' : 'bg-[#0F3138] text-zinc-400'
                      }`}
                    >
                      {badge.done ? 'Terbuka' : 'Terkunci'}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {activeSubModal === 'misi' && (
              <div className="mt-3 space-y-3 text-xs">
                <div className="flex items-center justify-between rounded-2xl border border-[#184B54] bg-[#061619] p-3">
                  <div>
                    <p className="font-extrabold text-white">Absen Harian (+25 Koin & Streak)</p>
                    <p className="text-[11px] text-zinc-400">Klaim koin gratis setiap hari.</p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      onCheckin();
                      setActiveSubModal(null);
                    }}
                    className="rounded-xl bg-[#64F7B8] px-3 py-2 font-black text-[#05181B]"
                  >
                    Klaim
                  </button>
                </div>
              </div>
            )}

            {activeSubModal === 'klip' && (
              <div className="mt-3 space-y-2.5 text-xs text-zinc-300">
                <p className="leading-relaxed">
                  Buat video pendek (TikTok / YouTube Shorts) saat memainkan game di NalarPlay, cantumkan{' '}
                  <span className="font-bold text-[#64F7B8]">nalarplay.vercel.app</span>, lalu kirim tautannya melalui tab{' '}
                  <span className="font-bold text-white">Komunitas</span> untuk memperoleh 10 Koin per 1.000 penayangan.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
