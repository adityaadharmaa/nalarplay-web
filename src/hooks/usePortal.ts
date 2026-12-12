'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { CoinTransaction, GameItem, GameSave, Profile } from '@/types/portal';

const PENDING_MERGE_KEY = 'nalarplay_pending_merge_guest_id';

function detectGoogleLinked(
  u: {
    email?: string | null;
    is_anonymous?: boolean;
    identities?: Array<{ provider?: string }>;
    user_metadata?: Record<string, unknown>;
  } | null | undefined
): { linked: boolean; email: string | null } {
  if (!u) return { linked: false, email: null };
  const metaEmail = typeof u.user_metadata?.email === 'string' ? u.user_metadata.email : null;
  const resolvedEmail = (u.email && u.email.trim()) || metaEmail || null;
  const hasGoogleIdentity =
    Array.isArray(u.identities) && u.identities.some((item) => item.provider === 'google');
  const linked = Boolean(resolvedEmail) || hasGoogleIdentity || u.is_anonymous === false;
  return { linked, email: resolvedEmail };
}

export function usePortal() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [games, setGames] = useState<GameItem[]>([]);
  const [transactions, setTransactions] = useState<CoinTransaction[]>([]);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isAnonymous, setIsAnonymous] = useState<boolean>(true);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const syncGoogleProfileRow = useCallback(
    async (u: {
      id: string;
      email?: string | null;
      user_metadata?: Record<string, unknown>;
    }) => {
      try {
        const metaEmail = typeof u.user_metadata?.email === 'string' ? u.user_metadata.email : null;
        const resolvedEmail = (u.email && u.email.trim()) || metaEmail || null;
        const googleName =
          (typeof u.user_metadata?.full_name === 'string' && u.user_metadata.full_name.trim()) ||
          (typeof u.user_metadata?.name === 'string' && u.user_metadata.name.trim()) ||
          (resolvedEmail ? resolvedEmail.split('@')[0] : '');

        // Jika sebelumnya berpindah dari akun tamu lain karena akun Google sudah ada, gabungkan & hapus baris tamu
        if (typeof window !== 'undefined') {
          const pendingGuestId = window.localStorage.getItem(PENDING_MERGE_KEY);
          if (pendingGuestId && pendingGuestId !== u.id) {
            window.localStorage.removeItem(PENDING_MERGE_KEY);
            await supabase.rpc('cleanup_discarded_guest', { p_guest_id: pendingGuestId });
          } else if (pendingGuestId === u.id) {
            window.localStorage.removeItem(PENDING_MERGE_KEY);
          }
        }

        // Perbarui baris profil yang sama (in-place update) dengan email & username Google
        const { data: existing } = await supabase
          .from('profiles').select('id, username, email, is_vip, is_banned')
          .eq('id', u.id)
          .maybeSingle();

        if (!existing) {
          await supabase.rpc('ensure_my_profile');
        } else {
          const curName = String(existing.username || '').trim();
          const isDefaultGuestName =
            !curName ||
            /^pemain\b/i.test(curName) ||
            /^juragan\s*#/i.test(curName) ||
            curName === 'Juragan Nalar';

          const patch: Record<string, string> = {};
          if (resolvedEmail && !existing.email) {
            patch.email = resolvedEmail;
          }
          if (isDefaultGuestName && googleName) {
            patch.username = googleName;
          }

          if (Object.keys(patch).length > 0) {
            await supabase.from('profiles').update(patch).eq('id', u.id);
          }
        }
      } catch {
        // Tetap aman jika kolom email atau RPC belum aktif
      }
    },
    []
  );

  const fetchPortalData = useCallback(async (userId: string) => {
    let [profileRes, gamesRes, txRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabase.from('games').select('*').order('sort_order', { ascending: true }),
      supabase
        .from('coin_transactions')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(25),
    ]);

    if (!profileRes.data) {
      try {
        await supabase.rpc('ensure_my_profile');
        profileRes = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
      } catch {}
    }

    const firstError = profileRes.error || gamesRes.error || txRes.error;
    if (firstError) {
      setAuthError(firstError.message);
    } else {
      setAuthError(null);
    }

    if (profileRes.data) setProfile(profileRes.data as Profile);
    if (gamesRes.data) setGames(gamesRes.data as GameItem[]);
    if (txRes.data) setTransactions(txRes.data as CoinTransaction[]);
  }, []);

  useEffect(() => {
    let active = true;

    async function init() {
      try {
        // Jika linkIdentity ditolak karena email Google sudah terdaftar di akun lama, otomatis lanjutkan login OAuth + merge
        if (typeof window !== 'undefined') {
          const fullQuery = `${window.location.search}&${window.location.hash.replace(/^#/, '')}`;
          const params = new URLSearchParams(fullQuery);
          const errDesc = `${params.get('error_description') || ''} ${params.get('error_code') || ''}`.toLowerCase();

          if (errDesc.includes('already') || errDesc.includes('identity_already_exists')) {
            window.history.replaceState({}, '', window.location.pathname);
            await supabase.auth.signInWithOAuth({
              provider: 'google',
              options: { redirectTo: window.location.origin },
            });
            return;
          }
        }

        const { data: sessionData } = await supabase.auth.getSession();
        let user = sessionData.session?.user ?? null;

        if (user) {
          const { data: freshUserData } = await supabase.auth.getUser();
          if (freshUserData.user) {
            user = freshUserData.user;
          }
        } else {
          const { data: anonData, error: anonErr } = await (async () => {
        const isAutomatedBot =
          typeof navigator !== 'undefined' &&
          (navigator.webdriver || /bot|crawler|spider|lighthouse|headless|preview|vercel/i.test(navigator.userAgent));
        if (isAutomatedBot) return { data: { user: null, session: null }, error: null };
        return supabase.auth.signInAnonymously();
      })();
          if (anonErr) throw anonErr;
          user = anonData.user;
        }

        if (user && active) {
          const { linked, email } = detectGoogleLinked(user);
          setUserEmail(email);
          setIsAnonymous(!linked);
          if (linked) {
            await syncGoogleProfileRow(user);
          }
          await fetchPortalData(user.id);
        }
      } catch (err) {
        if (active) {
          setAuthError(err instanceof Error ? err.message : 'Gagal terhubung ke Supabase');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void init();

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      const u = session?.user;
      if (u && active) {
        const { linked, email } = detectGoogleLinked(u);
        setUserEmail(email);
        setIsAnonymous(!linked);
        if (linked) {
          void syncGoogleProfileRow(u).then(() => fetchPortalData(u.id));
        } else {
          void fetchPortalData(u.id);
        }
      }
    });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, [fetchPortalData, syncGoogleProfileRow]);

  const signInWithGoogle = async () => {
    const redirectUrl = typeof window !== 'undefined' ? window.location.origin : undefined;
    const { data: sessionData } = await supabase.auth.getSession();
    const currentUser = sessionData.session?.user;

    if (currentUser && typeof window !== 'undefined') {
      window.localStorage.setItem(PENDING_MERGE_KEY, currentUser.id);
    }

    // Prioritas 1: Ubah baris akun tamu aktif langsung menjadi akun Google (UUID & progres tetap sama, tanpa baris baru)
    if (currentUser && isAnonymous) {
      const { error: linkError } = await supabase.auth.linkIdentity({
        provider: 'google',
        options: {
          redirectTo: redirectUrl,
          queryParams: { prompt: 'select_account' },
        },
      });
      if (!linkError) return;
    }

    // Prioritas 2: Login OAuth langsung + auto-merge & hapus baris tamu sementara
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: redirectUrl,
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) throw new Error(error.message);
  };

  const signOutAccount = async () => {
    await supabase.auth.signOut();
    const { data, error } = await supabase.auth.signInAnonymously();
    if (error) throw new Error(error.message);
    if (data.user) {
      setUserEmail(null);
      setIsAnonymous(true);
      await fetchPortalData(data.user.id);
    }
  };

  const claimDailyCheckin = async () => {
    const { data, error } = await supabase.rpc('claim_daily_checkin');
    if (error) throw new Error(error.message);
    if (profile) await fetchPortalData(profile.id);
    return data as { success: boolean; message?: string; coins_added?: number; streak?: number };
  };

  const spendPortalCoins = async (amount: number, reason: string, gameSlug?: string) => {
    const { data, error } = await supabase.rpc('spend_portal_coins', {
      p_amount: amount,
      p_reason: reason,
      p_game_slug: gameSlug ?? null,
    });
    if (error) throw new Error(error.message);
    if (profile) await fetchPortalData(profile.id);
    return data as number;
  };

  const updateUsername = async (username: string) => {
    if (!profile) return;
    const clean = username.trim();
    if (!clean) throw new Error('Nama tidak boleh kosong');
    const { error } = await supabase.from('profiles').update({ username: clean }).eq('id', profile.id);
    if (error) throw new Error(error.message);
    await fetchPortalData(profile.id);
  };

  const loadGameSave = async (gameSlug: string): Promise<GameSave | null> => {
    if (!profile) return null;
    const { data } = await supabase
      .from('game_saves')
      .select('*')
      .eq('user_id', profile.id)
      .eq('game_slug', gameSlug)
      .maybeSingle();
    return (data as GameSave) ?? null;
  };

  const saveGameProgress = async (
    gameSlug: string,
    saveData: Record<string, unknown>,
    highScore = 0
  ) => {
    if (!profile) return;
    const { error } = await supabase.from('game_saves').upsert(
      {
        user_id: profile.id,
        game_slug: gameSlug,
        high_score: highScore,
        save_data: saveData,
        last_active_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,game_slug' }
    );
    if (error) throw new Error(error.message);
  };

  return {
    profile,
    games,
    transactions,
    userEmail,
    isAnonymous,
    loading,
    authError,
    signInWithGoogle,
    signOutAccount,
    claimDailyCheckin,
    spendPortalCoins,
    updateUsername,
    loadGameSave,
    saveGameProgress,
  };
}
