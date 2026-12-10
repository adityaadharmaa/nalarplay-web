'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { CoinTransaction, GameItem, GameSave, Profile } from '@/types/portal';

export function usePortal() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [games, setGames] = useState<GameItem[]>([]);
  const [transactions, setTransactions] = useState<CoinTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const fetchPortalData = useCallback(async (userId: string) => {
    const [profileRes, gamesRes, txRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).single(),
      supabase.from('games').select('*').order('sort_order', { ascending: true }),
      supabase
        .from('coin_transactions')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(20),
    ]);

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
        const { data: sessionData } = await supabase.auth.getSession();
        let user = sessionData.session?.user ?? null;

        if (!user) {
          const { data: anonData, error: anonErr } = await supabase.auth.signInAnonymously();
          if (anonErr) throw anonErr;
          user = anonData.user;
        }

        if (user && active) {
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

    init();
    return () => {
      active = false;
    };
  }, [fetchPortalData]);

  const claimDailyCheckin = async () => {
    const { data, error } = await supabase.rpc('claim_daily_checkin');
    if (error) throw new Error(error.message);
    if (profile) await fetchPortalData(profile.id);
    return data as { success: boolean; message?: string; coins_added?: number; streak?: number };
  };

  const addGameCoins = async (amount: number, reason: string, gameSlug: string) => {
    const { data, error } = await supabase.rpc('add_game_coins', {
      p_amount: amount,
      p_reason: reason,
      p_game_slug: gameSlug,
    });
    if (error) throw new Error(error.message);
    if (profile) await fetchPortalData(profile.id);
    return data as number;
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
    loading,
    authError,
    claimDailyCheckin,
    addGameCoins,
    spendPortalCoins,
    updateUsername,
    loadGameSave,
    saveGameProgress,
  };
}
