'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Code2,
  CreditCard,
  Gamepad2,
  LogIn,
  RefreshCw,
  Shield,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { apiFetch } from '@/lib/apiClient';
import type {
  AdminCommunityPost,
  AdminCreatorClip,
  AdminGameItem,
  AdminProfile,
  AdminTabKey,
  AdminTopupTx,
  ConfirmDialogState,
} from '@/components/admin/adminTypes';
import AdminTopupTab from '@/components/admin/AdminTopupTab';
import AdminUsersTab from '@/components/admin/AdminUsersTab';
import AdminDeveloperTab from '@/components/admin/AdminDeveloperTab';
import AdminGamesTab from '@/components/admin/AdminGamesTab';
import AdminGatewayTab from '@/components/admin/AdminGatewayTab';
import AdminModerationPanel from '@/components/admin/AdminModerationPanel';
import AdminConfirmModal from '@/components/admin/AdminConfirmModal';

const DEFAULT_ADMIN_EMAIL = 'nalarplays@gmail.com';
const PORTAL_MAIN_URL = 'https://nalarplay.tech';

function normalizePlayerRow(raw: Record<string, unknown>): AdminProfile {
  return {
    id: String(raw.id || ''),
    username: (raw.username as string | null) ?? null,
    display_name:
      (raw.display_name as string | null) ??
      (raw.full_name as string | null) ??
      (raw.fullName as string | null) ??
      null,
    avatar_url:
      (raw.avatar_url as string | null) ??
      (raw.avatarUrl as string | null) ??
      null,
    email: (raw.email as string | null) ?? null,
    role: (raw.role as string | null) ?? null,
    coins: Number(raw.coins ?? 0),
    diamonds: Number(raw.diamonds ?? 0),
    is_vip: Boolean(raw.is_vip ?? raw.isVip ?? false),
    is_banned: Boolean(raw.is_banned ?? raw.isBanned ?? false),
    created_at:
      (raw.created_at as string | null) ??
      (raw.createdAt as string | null) ??
      null,
  };
}

function normalizeGameRow(raw: Record<string, unknown>): AdminGameItem {
  return {
    id: String(raw.id || ''),
    slug: (raw.slug as string | null) ?? null,
    title: String(raw.title || ''),
    category: (raw.category as string | null) ?? null,
    description: (raw.description as string | null) ?? null,
    cover_url:
      (raw.cover_url as string | null) ??
      (raw.coverUrl as string | null) ??
      null,
    status: (raw.status as string | null) ?? null,
    is_active:
      typeof raw.is_active === 'boolean'
        ? raw.is_active
        : typeof raw.isActive === 'boolean'
          ? raw.isActive
          : null,
    sort_order: Number(raw.sort_order ?? raw.sortOrder ?? 0),
    build_url:
      (raw.build_url as string | null) ??
      (raw.buildUrl as string | null) ??
      null,
    developer_name:
      (raw.developer_name as string | null) ??
      (raw.developerName as string | null) ??
      null,
    engine_type:
      (raw.engine_type as string | null) ??
      (raw.engineType as string | null) ??
      null,
    orientation: (raw.orientation as string | null) ?? null,
    review_status:
      (raw.review_status as string | null) ??
      (raw.reviewStatus as string | null) ??
      null,
    created_at:
      (raw.created_at as string | null) ??
      (raw.createdAt as string | null) ??
      null,
  };
}

export default function AdminConsolePage() {
  const [authLoading, setAuthLoading] = useState(true);
  const [isAuthorizedAdmin, setIsAuthorizedAdmin] = useState(false);
  const [adminUserId, setAdminUserId] = useState<string>('');
  const [adminEmail, setAdminEmail] = useState<string>('');
  const [accessToken, setAccessToken] = useState<string>('');
  const [refreshing, setRefreshing] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTabKey>('topup');
  const [profiles, setProfiles] = useState<AdminProfile[]>([]);
  const [transactions, setTransactions] = useState<AdminTopupTx[]>([]);
  const [games, setGames] = useState<AdminGameItem[]>([]);
  const [clips, setClips] = useState<AdminCreatorClip[]>([]);
  const [posts, setPosts] = useState<AdminCommunityPost[]>([]);
  const [pendingDevCount, setPendingDevCount] = useState<number>(0);

  const [toast, setToast] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);

  const loadedEmailRef = useRef<string>('');
  const inFlightRef = useRef<boolean>(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const verifyAdminAuthority = useCallback(async (email: string): Promise<boolean> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return false;
    if (cleanEmail === DEFAULT_ADMIN_EMAIL) return true;

    try {
      const { data } = await supabase
        .from('admin_users')
        .select('email, is_active')
        .eq('email', cleanEmail)
        .eq('is_active', true)
        .maybeSingle();
      if (data?.email) return true;
    } catch {
      // Fallback ke endpoint backend
    }

    try {
      const res = await apiFetch<{ ok: boolean; isAdmin?: boolean }>(
        '/api/developer/application',
        { cache: 'no-store' }
      );
      return Boolean(res?.isAdmin);
    } catch {
      return false;
    }
  }, []);

  const loadAllAdminData = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setRefreshing(true);

    try {
      const [playersApiRes, gamesApiRes, txRes, clipsRes, postsRes, devAppsRes] =
        await Promise.all([
          apiFetch<{ ok: boolean; players?: Record<string, unknown>[] }>(
            '/api/admin/players?filter=all',
            { cache: 'no-store' }
          ).catch(() => null),
          apiFetch<{ ok: boolean; games?: Record<string, unknown>[] }>(
            '/api/admin/games',
            { cache: 'no-store' }
          ).catch(() => null),
          supabase
            .from('topup_transactions')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(150),
          supabase
            .from('creator_clips')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(100),
          supabase
            .from('community_posts')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(100),
          apiFetch<{ ok: boolean; applications?: unknown[] }>(
            '/api/admin/developer-applications?status=pending',
            { cache: 'no-store' }
          ).catch(() => ({ ok: false, applications: [] })),
        ]);

      if (playersApiRes && Array.isArray(playersApiRes.players)) {
        setProfiles(playersApiRes.players.map(normalizePlayerRow));
      }
      if (gamesApiRes && Array.isArray(gamesApiRes.games)) {
        setGames(gamesApiRes.games.map(normalizeGameRow));
      }
      if (Array.isArray(txRes.data)) setTransactions(txRes.data as AdminTopupTx[]);
      if (Array.isArray(clipsRes.data)) setClips(clipsRes.data as AdminCreatorClip[]);
      if (Array.isArray(postsRes.data)) setPosts(postsRes.data as AdminCommunityPost[]);
      if (Array.isArray(devAppsRes?.applications)) {
        setPendingDevCount(devAppsRes.applications.length);
      }
    } finally {
      inFlightRef.current = false;
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    const syncSession = async (session: { user?: { id?: string; email?: string }; access_token?: string } | null) => {
      const user = session?.user;
      const email = (user?.email || '').trim();
      if (!mounted) return;

      setAdminUserId(user?.id || '');
      setAdminEmail(email);
      setAccessToken(session?.access_token || '');

      if (!email) {
        loadedEmailRef.current = '';
        setIsAuthorizedAdmin(false);
        setAuthLoading(false);
        return;
      }

      const allowed = await verifyAdminAuthority(email);
      if (!mounted) return;
      setIsAuthorizedAdmin(allowed);
      setAuthLoading(false);

      if (allowed && loadedEmailRef.current !== email.toLowerCase()) {
        loadedEmailRef.current = email.toLowerCase();
        await loadAllAdminData();
      }
    };

    void supabase.auth.getSession().then(({ data }) => {
      void syncSession(data.session);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION') return;
      void syncSession(session);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadAllAdminData, verifyAdminAuthority]);

  const profilesMap = useMemo(() => {
    const map: Record<string, AdminProfile> = {};
    for (const p of profiles) {
      map[p.id] = p;
    }
    return map;
  }, [profiles]);

  const handleGoogleLogin = async () => {
    const isSubdomain = window.location.hostname.startsWith('admin.');
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: isSubdomain
          ? window.location.origin
          : `${window.location.origin}/admin`,
      },
    });
  };

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#051214] text-xs font-bold text-[#64F7B8]">
        Memverifikasi Otoritas Admin NalarPlay...
      </div>
    );
  }

  if (!isAuthorizedAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#051214] p-4 text-white">
        <div className="w-full max-w-sm rounded-2xl border border-[#174A52] bg-[#07191C] p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400">
            <Shield className="h-6 w-6" />
          </div>
          <h1 className="mt-3 text-base font-black">Akses Terbatas Admin</h1>
          <p className="mt-1 text-xs text-zinc-400">
            Halaman ini khusus untuk akun pengelola resmi yang terdaftar di{' '}
            <strong>admin_users</strong> ({DEFAULT_ADMIN_EMAIL}).
          </p>
          <button
            type="button"
            onClick={() => void handleGoogleLogin()}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#64F7B8] py-2.5 text-xs font-black text-[#05181B]"
          >
            <LogIn className="h-4 w-4" />
            Login dengan Google Admin
          </button>
          <a
            href={PORTAL_MAIN_URL}
            className="mt-3 inline-block text-xs font-bold text-zinc-400 hover:text-white"
          >
            ← Kembali ke Portal NalarPlay
          </a>
        </div>
      </div>
    );
  }

  const pendingTopupCount = transactions.filter((t) =>
    ['pending', 'paid', 'waiting'].includes((t.status || '').toLowerCase())
  ).length;
  const verifiedUsersCount = profiles.filter((p) => Boolean(p.email)).length;

  return (
    <div className="min-h-screen bg-[#051214] pb-16 text-white">
      <div className="mx-auto max-w-[480px] px-4 pt-4">
        <header className="flex items-center justify-between rounded-2xl border border-[#174A52] bg-[#07191C] px-3.5 py-3">
          <div className="flex items-center gap-2.5">
            <a
              href={PORTAL_MAIN_URL}
              title="Kembali ke Portal Utama"
              className="rounded-xl border border-[#174A52] bg-[#0A292E] p-2 text-[#64F7B8]"
            >
              <ArrowLeft className="h-4 w-4" />
            </a>
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm font-black">NalarPlay Admin</h1>
                <span className="rounded bg-[#64F7B8]/20 px-1.5 py-0.5 text-[9px] font-black text-[#64F7B8]">
                  MODULAR V2
                </span>
              </div>
              <p className="text-[10px] text-zinc-400">{adminEmail}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAllAdminData()}
              disabled={refreshing}
              title="Muat ulang seluruh data"
              className="rounded-xl border border-[#174A52] bg-[#0A292E] p-2 text-[#64F7B8] hover:brightness-110 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            <ShieldCheck className="h-5 w-5 text-[#64F7B8]" />
          </div>
        </header>

        <div className="mt-3 grid grid-cols-3 gap-2">
          <div className="rounded-2xl border border-[#174A52] bg-[#07191C] p-3">
            <div className="text-[10px] text-zinc-400">Top-Up Pending</div>
            <div className="mt-0.5 text-base font-black text-amber-300">{pendingTopupCount}</div>
          </div>
          <div className="rounded-2xl border border-[#174A52] bg-[#07191C] p-3">
            <div className="text-[10px] text-zinc-400">Pemain Google</div>
            <div className="mt-0.5 text-base font-black text-[#64F7B8]">{verifiedUsersCount}</div>
          </div>
          <div className="rounded-2xl border border-[#174A52] bg-[#07191C] p-3">
            <div className="text-[10px] text-zinc-400">Pengajuan Dev</div>
            <div className="mt-0.5 text-base font-black text-cyan-300">{pendingDevCount}</div>
          </div>
        </div>

        {toast && (
          <div className="mt-3 rounded-xl border border-[#64F7B8]/40 bg-[#64F7B8]/15 px-3.5 py-2.5 text-xs font-bold text-[#64F7B8]">
            {toast}
          </div>
        )}

        <nav className="mt-3 grid grid-cols-6 gap-1 rounded-2xl border border-[#174A52] bg-[#07191C] p-1 text-[9px] font-black">
          {(
            [
              ['topup', 'Top-Up', CreditCard],
              ['users', 'Pemain', Users],
              ['developer', 'Dev', Code2],
              ['games', 'Game', Gamepad2],
              ['moderasi', 'Moderasi', Sparkles],
              ['gateway', 'Gateway', ShieldCheck],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`relative flex flex-col items-center gap-1 rounded-xl py-2 transition ${
                activeTab === key ? 'bg-[#64F7B8] text-[#05181B]' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
              {key === 'developer' && pendingDevCount > 0 && activeTab !== 'developer' && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-400" />
              )}
            </button>
          ))}
        </nav>

        <main className="mt-3">
          {activeTab === 'topup' && (
            <AdminTopupTab
              transactions={transactions}
              profilesMap={profilesMap}
              accessToken={accessToken}
              onRefresh={loadAllAdminData}
              showToast={showToast}
              onRequestConfirm={(cfg) => setConfirmDialog({ ...cfg, open: true })}
            />
          )}

          {activeTab === 'users' && (
            <AdminUsersTab
              profiles={profiles}
              onRefresh={loadAllAdminData}
              onMutateLocalProfiles={setProfiles}
              showToast={showToast}
              onRequestConfirm={(cfg) => setConfirmDialog({ ...cfg, open: true })}
            />
          )}

          {activeTab === 'developer' && (
            <AdminDeveloperTab
              profilesMap={profilesMap}
              onRefreshGlobal={loadAllAdminData}
              onPendingCountChange={setPendingDevCount}
              showToast={showToast}
            />
          )}

          {activeTab === 'games' && (
            <AdminGamesTab
              games={games}
              onRefresh={loadAllAdminData}
              onMutateLocalGames={setGames}
              showToast={showToast}
              onRequestConfirm={(cfg) => setConfirmDialog({ ...cfg, open: true })}
            />
          )}

          {activeTab === 'moderasi' && (
            <AdminModerationPanel
              adminUserId={adminUserId}
              clips={clips}
              posts={posts}
              profilesMap={profilesMap}
              onRefresh={loadAllAdminData}
              showToast={showToast}
              onRequestConfirm={(cfg) => setConfirmDialog({ ...cfg, open: true })}
            />
          )}

          {activeTab === 'gateway' && (
            <AdminGatewayTab
              accessToken={accessToken}
              onRefresh={loadAllAdminData}
              showToast={showToast}
            />
          )}
        </main>
      </div>

      <AdminConfirmModal dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />
    </div>
  );
}
