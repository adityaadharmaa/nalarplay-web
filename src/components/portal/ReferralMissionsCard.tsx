'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Copy, Gift, Sparkles, Users } from 'lucide-react';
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
  isGoogleLinked,
  onBalanceUpdated,
  showToast,
}: ReferralMissionsCardProps) {
  const [resolvedUserId, setResolvedUserId] = useState(userId || '');
  const [resolvedGoogle, setResolvedGoogle] = useState(Boolean(isGoogleLinked));
  const [referralCode, setReferralCode] = useState('');
  const [referredBy, setReferredBy] = useState<string | null>(null);
  const [invitedCount, setInvitedCount] = useState(0);
  const [inputCode, setInputCode] = useState('');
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

  const loadReferralAndMissions = useCallback(async () => {
    let uid = userId || '';
    let hasEmail = Boolean(isGoogleLinked);

    if (!uid) {
      const { data: authData } = await supabase.auth.getUser();
      uid = authData.user?.id || '';
      if (authData.user?.email) hasEmail = true;
    }

    if (!uid) return;
    setResolvedUserId(uid);

    const fallbackCode = 'NP-' + uid.replace(/-/g, '').slice(0, 6).toUpperCase();
    setReferralCode((prev) => prev || fallbackCode);

    const todayWita = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);

    const [profRes, countRes, claimsRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('email, referral_code, referred_by')
        .eq('id', uid)
        .maybeSingle(),
      supabase
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('referred_by', uid),
      supabase
        .from('daily_mission_claims')
        .select('mission_key')
        .eq('user_id', uid)
        .eq('claim_date', todayWita),
    ]);

    if (profRes.data) {
      if (profRes.data.email) hasEmail = true;
      setReferralCode(profRes.data.referral_code || fallbackCode);
      setReferredBy(profRes.data.referred_by || null);
    }
    setResolvedGoogle(hasEmail);

    if (typeof countRes.count === 'number') {
      setInvitedCount(countRes.count);
    }
    if (Array.isArray(claimsRes.data)) {
      setClaimedKeys(claimsRes.data.map((r: { mission_key: string }) => r.mission_key));
    }
  }, [userId, isGoogleLinked]);

  useEffect(() => {
    void loadReferralAndMissions();
  }, [loadReferralAndMissions]);

  const handleCopyCode = async () => {
    const codeToCopy =
      referralCode ||
      (resolvedUserId ? 'NP-' + resolvedUserId.replace(/-/g, '').slice(0, 6).toUpperCase() : '');
    if (!codeToCopy) return;
    try {
      await navigator.clipboard.writeText(codeToCopy);
      notify(`Kode referral ${codeToCopy} berhasil disalin!`);
    } catch {
      notify(`Kode referral kamu: ${codeToCopy}`);
    }
  };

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
      await loadReferralAndMissions();
      await onBalanceUpdated?.();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal klaim hadiah misi.', true);
    } finally {
      setBusyKey(null);
    }
  };

  const handleRedeemReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputCode.trim()) {
      notify('Masukkan kode referral teman terlebih dahulu.', true);
      return;
    }
    setBusyKey('redeem_ref');
    setLocalNotice(null);
    try {
      const { data, error } = await supabase.rpc('claim_referral_code', {
        p_code: inputCode.trim(),
      });
      if (error) throw new Error(error.message);

      const res = data as { referrer_name?: string } | null;
      notify(
        `Berhasil klaim kode dari ${res?.referrer_name || 'teman'}! +25 Koin masuk.`
      );
      setInputCode('');
      await loadReferralAndMissions();
      await onBalanceUpdated?.();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Kode referral tidak valid.', true);
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-4">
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

      {/* Kartu Misi Harian Otomatis */}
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

      {/* Kartu Sistem Kode Referral */}
      <section className="rounded-2xl border border-[#174A52] bg-[#07191C] p-4 text-white">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-cyan-300" />
            <h3 className="text-xs font-black uppercase tracking-wider text-white">
              Program Referral Juragan
            </h3>
          </div>
          <span className="rounded-lg bg-cyan-400/15 px-2 py-0.5 text-[10px] font-bold text-cyan-300">
            {invitedCount} Teman Bergabung
          </span>
        </div>

        <p className="mb-3 text-[11px] text-zinc-400">
          Bagikan kodemu: teman dapat <strong className="text-white">+25 Koin</strong>,
          kamu dapat <strong className="text-[#64F7B8]">+50 Koin</strong>. <span className="text-cyan-300">Berlian eksklusif didapat dari Top-Up.</span>
        </p>

        <div className="flex items-center justify-between rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2">
          <div>
            <span className="text-[10px] uppercase text-zinc-400">Kode Referral Kamu</span>
            <div className="font-mono text-sm font-black tracking-widest text-[#64F7B8]">
              {referralCode || 'NP-JURAGAN'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyCode()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D3238] px-3 py-2 text-xs font-bold text-[#64F7B8] hover:bg-[#12424A] active:scale-95"
          >
            <Copy className="h-3.5 w-3.5" />
            Salin
          </button>
        </div>

        {!referredBy && (
          <form onSubmit={(e) => void handleRedeemReferral(e)} className="mt-3 flex gap-2">
            <input
              type="text"
              value={inputCode}
              onChange={(e) => setInputCode(e.target.value.toUpperCase())}
              placeholder={
                resolvedGoogle ? 'Masukkan kode referral teman...' : 'Login Google untuk klaim kode'
              }
              disabled={!resolvedGoogle || busyKey === 'redeem_ref'}
              className="flex-1 rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 font-mono text-xs uppercase text-white placeholder:font-sans placeholder:normal-case"
            />
            <button
              type="submit"
              disabled={!resolvedGoogle || busyKey === 'redeem_ref'}
              className="inline-flex items-center gap-1 rounded-xl bg-cyan-400 px-3 py-2 text-xs font-black text-[#05181B] active:scale-95 disabled:opacity-50"
            >
              <Gift className="h-3.5 w-3.5" />
              {busyKey === 'redeem_ref' ? '...' : 'Klaim'}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
