'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Sparkles } from 'lucide-react';
import { supabase } from '@/lib/supabase';

interface ReferralMissionsCardProps {
  userId?: string;
  isGoogleLinked?: boolean;
  onBalanceUpdated?: () => Promise<void> | void;
  showToast?: (msg: string) => void;
}

const DAILY_MISSIONS = [
  {
    key: 'daily_login',
    title: 'Login & Cek Portal Harian',
    rewardLabel: '+5 Koin',
  },
  {
    key: 'community_post',
    title: 'Posting 1 Diskusi di Komunitas',
    rewardLabel: '+10 Koin',
  },
  {
    key: 'play_game',
    title: 'Mainkan Game Simulasi Hari Ini',
    rewardLabel: '+10 Koin',
  },
];

export default function ReferralMissionsCard({
  userId,
  onBalanceUpdated,
  showToast,
}: ReferralMissionsCardProps) {
  const [claimedKeys, setClaimedKeys] = useState<string[]>([]);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [localNotice, setLocalNotice] = useState<{ text: string; isError: boolean } | null>(null);

  const notify = useCallback(
    (text: string, isError = false) => {
      setLocalNotice({ text, isError });
      showToast?.(text);
    },
    [showToast]
  );

  const loadDailyMissions = useCallback(async () => {
    let uid = userId || '';
    if (!uid) {
      const { data: authData } = await supabase.auth.getUser();
      uid = authData.user?.id || '';
    }
    if (!uid) return;

    const todayWita = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);

    const { data: claimsData } = await supabase
      .from('daily_mission_claims')
      .select('mission_key')
      .eq('user_id', uid)
      .eq('claim_date', todayWita);

    if (Array.isArray(claimsData)) {
      setClaimedKeys(claimsData.map((r: { mission_key: string }) => r.mission_key));
    }
  }, [userId]);

  useEffect(() => {
    void loadDailyMissions();
  }, [loadDailyMissions]);

  const handleClaimMission = async (missionKey: string) => {
    setBusyKey(missionKey);
    setLocalNotice(null);
    try {
      const { data, error } = await supabase.rpc('claim_daily_mission', {
        p_mission_key: missionKey,
      });
      if (error) throw new Error(error.message);

      const res = data as { coins_added?: number; diamonds_added?: number } | null;
      notify(
        `Misi selesai! +${res?.coins_added || 0} Koin${
          res?.diamonds_added ? ` & +${res.diamonds_added} Berlian` : ''
        } masuk ke dompet.`
      );
      await loadDailyMissions();
      await onBalanceUpdated?.();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal klaim hadiah misi.', true);
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-3">
      {localNotice && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs font-bold ${
            localNotice.isError
              ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
              : 'border-[#64F7B8]/40 bg-[#64F7B8]/15 text-[#64F7B8]'
          }`}
        >
          {localNotice.text}
        </div>
      )}

      <section className="rounded-2xl border border-[#174A52] bg-[#07191C] p-4 text-white">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#64F7B8]" />
            <h3 className="text-xs font-black uppercase tracking-wider text-white">
              Misi Harian Otomatis
            </h3>
          </div>
          <span className="rounded-lg bg-[#0A292E] px-2 py-0.5 text-[10px] font-bold text-[#64F7B8]">
            Reset 00:00 WITA
          </span>
        </div>

        <div className="space-y-2">
          {DAILY_MISSIONS.map((m) => {
            const isClaimed = claimedKeys.includes(m.key);
            return (
              <div
                key={m.key}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#143E45] bg-[#051417] px-3 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold text-white">{m.title}</div>
                  <div className="text-[11px] font-bold text-amber-300">{m.rewardLabel}</div>
                </div>
                {isClaimed ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Selesai
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={busyKey === m.key}
                    onClick={() => void handleClaimMission(m.key)}
                    className="shrink-0 rounded-lg bg-[#64F7B8] px-3 py-1.5 text-[11px] font-black text-[#05181B] active:scale-95 disabled:opacity-50"
                  >
                    {busyKey === m.key ? '...' : 'Klaim'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
