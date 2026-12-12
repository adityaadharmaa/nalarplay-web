'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CreditCard,
  Gamepad2,
  LogIn,
  Shield,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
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
import AdminGamesTab from '@/components/admin/AdminGamesTab';
import AdminGatewayTab from '@/components/admin/AdminGatewayTab';
import AdminModerationPanel from '@/components/admin/AdminModerationPanel';
import AdminConfirmModal from '@/components/admin/AdminConfirmModal';

const ADMIN_EMAIL = 'nalarplays@gmail.com';

export default function AdminConsolePage() {
  const [authLoading, setAuthLoading] = useState(true);
  const [adminUserId, setAdminUserId] = useState<string>('');
  const [adminEmail, setAdminEmail] = useState<string>('');
  const [accessToken, setAccessToken] = useState<string>('');

  const [activeTab, setActiveTab] = useState<AdminTabKey>('topup');
  const [profiles, setProfiles] = useState<AdminProfile[]>([]);
  const [transactions, setTransactions] = useState<AdminTopupTx[]>([]);
  const [games, setGames] = useState<AdminGameItem[]>([]);
  const [clips, setClips] = useState<AdminCreatorClip[]>([]);
  const [posts, setPosts] = useState<AdminCommunityPost[]>([]);

  const [toast, setToast] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const loadAllAdminData = useCallback(async () => {
    const [profRes, txRes, gamesRes, clipsRes, postsRes] = await Promise.all([
      supabase.from('profiles').select('*').order('coins', { ascending: false }).limit(200),
      supabase.from('topup_transactions').select('*').order('created_at', { ascending: false }).limit(150),
      supabase.from('games').select('*').order('created_at', { ascending: false }),
      supabase.from('creator_clips').select('*').order('created_at', { ascending: false }).limit(100),
      supabase.from('community_posts').select('*').order('created_at', { ascending: false }).limit(100),
    ]);

    if (Array.isArray(profRes.data)) setProfiles(profRes.data as AdminProfile[]);
    if (Array.isArray(txRes.data)) setTransactions(txRes.data as AdminTopupTx[]);
    if (Array.isArray(gamesRes.data)) setGames(gamesRes.data as AdminGameItem[]);
    if (Array.isArray(clipsRes.data)) setClips(clipsRes.data as AdminCreatorClip[]);
    if (Array.isArray(postsRes.data)) setPosts(postsRes.data as AdminCommunityPost[]);
  }, []);

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      const session = sessionData.session;
      const user = session?.user;
      if (!mounted) return;

      setAdminUserId(user?.id || '');
      setAdminEmail(user?.email || '');
      setAccessToken(session?.access_token || '');
      setAuthLoading(false);

      if (user?.email?.toLowerCase() === ADMIN_EMAIL) {
        await loadAllAdminData();
      }
    };

    void init();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user;
      setAdminUserId(user?.id || '');
      setAdminEmail(user?.email || '');
      setAccessToken(session?.access_token || '');
      if (user?.email?.toLowerCase() === ADMIN_EMAIL) {
        void loadAllAdminData();
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadAllAdminData]);

  const profilesMap = useMemo(() => {
    const map: Record<string, AdminProfile> = {};
    for (const p of profiles) {
      map[p.id] = p;
    }
    return map;
  }, [profiles]);

  const handleGoogleLogin = async () => {
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/admin` },
    });
  };

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#051214] text-xs font-bold text-[#64F7B8]">
        Memverifikasi Otoritas Admin NalarPlay...
      </div>
    );
  }

  if (adminEmail.toLowerCase() !== ADMIN_EMAIL) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#051214] p-4 text-white">
        <div className="w-full max-w-sm rounded-2xl border border-[#174A52] bg-[#07191C] p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400">
            <Shield className="h-6 w-6" />
          </div>
          <h1 className="mt-3 text-base font-black">Akses Terbatas Admin</h1>
          <p className="mt-1 text-xs text-zinc-400">
            Halaman ini khusus untuk akun pengelola resmi <strong>{ADMIN_EMAIL}</strong>.
          </p>
          <button
            type="button"
            onClick={() => void handleGoogleLogin()}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#64F7B8] py-2.5 text-xs font-black text-[#05181B]"
          >
            <LogIn className="h-4 w-4" />
            Login dengan Google Admin
          </button>
          <Link
            href="/"
            className="mt-3 inline-block text-xs font-bold text-zinc-400 hover:text-white"
          >
            ← Kembali ke Portal NalarPlay
          </Link>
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
        {/* Top Bar */}
        <header className="flex items-center justify-between rounded-2xl border border-[#174A52] bg-[#07191C] px-3.5 py-3">
          <div className="flex items-center gap-2.5">
            <Link
              href="/"
              className="rounded-xl border border-[#174A52] bg-[#0A292E] p-2 text-[#64F7B8]"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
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
          <ShieldCheck className="h-5 w-5 text-[#64F7B8]" />
        </header>

        {/* Statistik Ringkas */}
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
            <div className="text-[10px] text-zinc-400">Katalog Game</div>
            <div className="mt-0.5 text-base font-black text-cyan-300">{games.length}</div>
          </div>
        </div>

        {/* Toast */}
        {toast && (
          <div className="mt-3 rounded-xl border border-[#64F7B8]/40 bg-[#64F7B8]/15 px-3.5 py-2.5 text-xs font-bold text-[#64F7B8]">
            {toast}
          </div>
        )}

        {/* Navigasi Tab Modular */}
        <nav className="mt-3 grid grid-cols-5 gap-1 rounded-2xl border border-[#174A52] bg-[#07191C] p-1 text-[10px] font-black">
          {(
            [
              ['topup', 'Top-Up', CreditCard],
              ['users', 'Pemain', Users],
              ['games', 'Game', Gamepad2],
              ['moderasi', 'Moderasi', Sparkles],
              ['gateway', 'Gateway', ShieldCheck],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`flex flex-col items-center gap-1 rounded-xl py-2 transition ${
                activeTab === key ? 'bg-[#64F7B8] text-[#05181B]' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        {/* Konten Tab */}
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
              showToast={showToast}
              onRequestConfirm={(cfg) => setConfirmDialog({ ...cfg, open: true })}
            />
          )}

          {activeTab === 'games' && (
            <AdminGamesTab
              games={games}
              onRefresh={loadAllAdminData}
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
