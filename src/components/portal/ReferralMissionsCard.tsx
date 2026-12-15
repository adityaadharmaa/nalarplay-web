'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Sparkles } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';

interface ReferralMissionsCardProps {
  userId?: string;
  isGoogleLinked?: boolean;
  onBalanceUpdated?: () => Promise<void> | void;
  showToast?: (msg: string) => void;
}

interface DailyMissionItem {
  id: string;
  title: string;
  reward: number;
  current: number;
  target: number;
  completed: boolean;
  claimed: boolean;
}

const FALLBACK_MISSIONS: DailyMissionItem[] = [
  { id: 'daily_login', title: 'Login & Cek Portal Harian', reward: 5, current: 1, target: 1, completed: true, claimed: false },
  { id: 'daily_community_post', title: 'Posting 1 Diskusi di Komunitas', reward: 10, current: 0, target: 1, completed: false, claimed: false },
  { id: 'daily_play_game', title: 'Mainkan Game Simulasi Hari Ini', reward: 10, current: 0, target: 1, completed: false, claimed: false },
];

export default function ReferralMissionsCard({
  onBalanceUpdated,
  showToast,
}: ReferralMissionsCardProps) {
  const [missions, setMissions] = useState<DailyMissionItem[]>(FALLBACK_MISSIONS);
  const [resetNote, setResetNote] = useState('Reset 00:00 WITA');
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
    try {
      const json = await apiFetch<{
        ok?: boolean;
        resetNote?: string;
        missions?: DailyMissionItem[];
      }>('/api/missions', { cache: 'no-store' });

      if (json?.resetNote) setResetNote(json.resetNote);
      if (Array.isArray(json?.missions) && json.missions.length > 0) {
        setMissions(json.missions);
      }
    } catch {
      // Gunakan state terakhir jika offline
    }
  }, []);

  useEffect(() => {
    void loadDailyMissions();
  }, [loadDailyMissions]);

  const handleClaimMission = async (missionId: string) => {
    setBusyKey(missionId);
    setLocalNotice(null);
    try {
      const res = await apiFetch<{
        ok?: boolean;
        rewardCoins?: number;
        alreadyClaimed?: boolean;
        missions?: DailyMissionItem[];
        wallet?: { diamonds?: number; coins?: number };
      }>('/api/missions/claim', {
        method: 'POST',
        body: JSON.stringify({ missionId }),
      });

      if (Array.isArray(res?.missions) && res.missions.length > 0) {
        setMissions(res.missions);
      } else {
        await loadDailyMissions();
      }

      if (res?.wallet && typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('nalarplay:wallet-updated', { detail: res.wallet })
        );
      }

      notify(
        res?.alreadyClaimed
          ? 'Hadiah misi ini sudah diklaim hari ini.'
          : `Misi selesai! +${res?.rewardCoins || 0} Koin masuk ke dompet.`
      );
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
            {resetNote}
          </span>
        </div>

        <div className="space-y-2">
          {missions.map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-[#143E45] bg-[#051417] px-3 py-2.5 text-xs"
            >
              <div className="min-w-0">
                <div className="font-bold text-white">{m.title}</div>
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="font-bold text-amber-300">+{m.reward} Koin</span>
                  <span className="text-zinc-400">
                    ({Math.min(m.current, m.target)}/{m.target})
                  </span>
                </div>
              </div>
              {m.claimed ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Selesai
                </span>
              ) : (
                <button
                  type="button"
                  disabled={busyKey === m.id}
                  onClick={() => void handleClaimMission(m.id)}
                  className="shrink-0 rounded-lg bg-[#64F7B8] px-3 py-1.5 text-[11px] font-black text-[#05181B] active:scale-95 disabled:opacity-50"
                >
                  {busyKey === m.id ? '...' : 'Klaim'}
                </button>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
