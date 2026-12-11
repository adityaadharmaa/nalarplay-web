'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { CoinTransaction, GameItem, GameSave, Profile } from '@/types/portal';

function detectGoogleLinked(u: {
  email?: string | null;
  is_anonymous?: boolean;
  identities?: Array<{ provider?: string }>;
  user_metadata?: Record<string, unknown>;
} | null | undefined): { linked: boolean; email: string | null } {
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

    // Auto-heal jika baris profiles sempat terhapus di database
    if (!profileRes.data) {
      try {
        await supabase.rpc('ensure_my_profile');
        profileRes = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
      } catch {
        // Abaikan jika RPC belum dibuat
      }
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
        // Tangkap pesan error OAuth jika ada di URL callback
        if (typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search);
          const oauthErr = params.get('error_description') || params.get('error');
          if (oauthErr && active) {
            setAuthError(decodeURIComponent(oauthErr.replace(/\+/g, ' ')));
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
          const { data: anonData, error: anonErr } = await supabase.auth.signInAnonymously();
          if (anonErr) throw anonErr;
          user = anonData.user;
        }

        if (user && active) {
          const { linked, email } = detectGoogleLinked(user);
          setUserEmail(email);
          setIsAnonymous(!linked);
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
        void fetchPortalData(u.id);
      }
    });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, [fetchPortalData]);

  const signInWithGoogle = async () => {
    const redirectUrl = typeof window !== 'undefined' ? window.location.origin : undefined;

    // Gunakan signInWithOAuth langsung agar tidak gagal jika akun Google sudah pernah terdaftar di auth.users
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
