'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Award, Crown, Diamond, Medal, MessageSquare, RefreshCw, Send, Trophy, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { getCachedProfileMedia } from '@/lib/profileMediaUpload';

interface LeaderboardPlayer {
  id: string;
  username?: string | null;
  display_name?: string | null;
  full_name?: string | null;
  avatar_url?: string | null;
  banner_url?: string | null;
  email?: string | null;
  coins?: number | null;
  diamonds?: number | null;
  is_vip?: boolean | null;
  is_banned?: boolean | null;
}

interface LeaderboardPanelProps {
  currentUserId?: string;
}

export default function LeaderboardPanel({ currentUserId }: LeaderboardPanelProps) {
  const [resolvedMeId, setResolvedMeId] = useState(currentUserId || '');
  const [players, setPlayers] = useState<LeaderboardPlayer[]>([]);
  const [metric, setMetric] = useState<'coins' | 'diamonds'>('coins');
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [selectedPlayer, setSelectedPlayer] = useState<{
    player: LeaderboardPlayer;
    rank: number;
  } | null>(null);
  const [dmText, setDmText] = useState('');
  const [sendingDm, setSendingDm] = useState(false);
  const [dmFeedback, setDmFeedback] = useState<string | null>(null);

  const loadLeaderboard = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      let meId = currentUserId || '';
      if (!meId) {
        const { data: authData } = await supabase.auth.getUser();
        meId = authData.user?.id || '';
      }
      if (meId) setResolvedMeId(meId);

      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .not('email', 'is', null)
        .order(metric, { ascending: false })
        .limit(20);

      if (error) throw new Error(error.message);

      const cachedMe = getCachedProfileMedia();
      const clean = ((data || []) as LeaderboardPlayer[])
        .filter((p) => Boolean(p.email) && !p.is_banned)
        .map((p) => {
          if (meId && p.id === meId) {
            const resolvedName =
              cachedMe.displayName?.trim() ||
              p.display_name ||
              p.full_name ||
              p.username;
            return {
              ...p,
              display_name: resolvedName,
              full_name: resolvedName,
              username: resolvedName,
              avatar_url: cachedMe.avatarUrl || p.avatar_url || null,
              banner_url: cachedMe.bannerUrl || p.banner_url || null,
            };
          }
          return p;
        });
      setPlayers(clean);
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : 'Gagal memuat papan peringkat.');
    } finally {
      setLoading(false);
    }
  }, [currentUserId, metric]);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  const getDisplayName = (p: LeaderboardPlayer) =>
    p.display_name?.trim() ||
    p.full_name?.trim() ||
    p.username?.trim() ||
    (p.email ? p.email.split('@')[0] : 'Juragan NalarPlay');

  const handleSendDirectMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlayer || !dmText.trim() || !resolvedMeId) return;
    setSendingDm(true);
    setDmFeedback(null);
    try {
      const { error } = await supabase.from('dm_messages').insert({
        sender_id: resolvedMeId,
        recipient_id: selectedPlayer.player.id,
        body: dmText.trim(),
      });
      if (error) throw new Error(error.message);
      setDmText('');
      setDmFeedback('Pesan DM terkirim! Cek percakapan di tab Pesan.');
    } catch (err) {
      setDmFeedback(err instanceof Error ? err.message : 'Gagal mengirim pesan.');
    } finally {
      setSendingDm(false);
    }
  };

  return (
    <section className="mb-4 rounded-2xl border border-[#174A52] bg-gradient-to-b from-[#082226] to-[#051417] p-3.5 text-white">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300">
            <Trophy className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-xs font-black tracking-wide text-white">
              Global Leaderboard Juragan
            </h3>
            <p className="text-[10px] text-zinc-400">Ketuk pemain untuk Profil Publik & DM</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex rounded-xl border border-[#174A52] bg-[#051417] p-0.5 text-[10px] font-bold">
            <button
              type="button"
              onClick={() => setMetric('coins')}
              className={`rounded-lg px-2 py-1 transition ${
                metric === 'coins' ? 'bg-[#64F7B8] text-[#05181B]' : 'text-zinc-400'
              }`}
            >
              Sultan Koin
            </button>
            <button
              type="button"
              onClick={() => setMetric('diamonds')}
              className={`rounded-lg px-2 py-1 transition ${
                metric === 'diamonds' ? 'bg-cyan-400 text-[#05181B]' : 'text-zinc-400'
              }`}
            >
              Berlian
            </button>
          </div>
          <button
            type="button"
            onClick={() => void loadLeaderboard()}
            className="rounded-xl border border-[#174A52] bg-[#082024] p-1.5 text-[#64F7B8]"
            title="Segarkan peringkat"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {loading ? (
        <p className="rounded-xl border border-[#133A40] bg-[#051417] p-3 text-center text-xs text-zinc-400">
          Memuat peringkat pemain...
        </p>
      ) : fetchError ? (
        <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-center text-xs text-rose-300">
          {fetchError}
        </p>
      ) : players.length === 0 ? (
        <p className="rounded-xl border border-[#133A40] bg-[#051417] p-3 text-center text-xs text-zinc-400">
          Belum ada pemain terdaftar di papan peringkat.
        </p>
      ) : (
        <div className="space-y-1.5">
          {players.slice(0, 10).map((p, idx) => {
            const rank = idx + 1;
            const name = getDisplayName(p);
            const isMe = p.id === resolvedMeId;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setDmFeedback(null);
                  setDmText('');
                  setSelectedPlayer({ player: p, rank });
                }}
                className={`flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-left transition ${
                  rank === 1
                    ? 'border-amber-400/40 bg-amber-400/10'
                    : rank === 2
                      ? 'border-zinc-300/30 bg-zinc-300/5'
                      : rank === 3
                        ? 'border-orange-400/30 bg-orange-400/5'
                        : 'border-[#143D44] bg-[#06181B] hover:border-[#64F7B8]/40'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#0A2B30] text-[11px] font-black">
                    {rank === 1 ? (
                      <Crown className="h-3.5 w-3.5 text-amber-300" />
                    ) : rank === 2 ? (
                      <Medal className="h-3.5 w-3.5 text-zinc-200" />
                    ) : rank === 3 ? (
                      <Award className="h-3.5 w-3.5 text-orange-300" />
                    ) : (
                      <span className="text-zinc-400">#{rank}</span>
                    )}
                  </div>
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#1B525C] bg-[#0A2B30] text-[11px] font-black text-[#64F7B8]">
                    {p.avatar_url ? (
                      <img src={p.avatar_url} alt={name} className="h-full w-full object-cover" />
                    ) : (
                      name.charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 truncate text-xs font-bold text-white">
                      <span className="truncate">{name}</span>
                      {p.is_vip && (
                        <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-black text-amber-300">
                          VIP
                        </span>
                      )}
                      {isMe && (
                        <span className="rounded bg-[#64F7B8]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#64F7B8]">
                          Kamu
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="shrink-0 text-right text-xs font-black">
                  {metric === 'coins' ? (
                    <span className="text-[#64F7B8]">
                      {Number(p.coins || 0).toLocaleString('id-ID')} Koin
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-cyan-300">
                      <Diamond className="h-3 w-3" />
                      {Number(p.diamonds || 0).toLocaleString('id-ID')}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Modal Profil Publik & Kirim Pesan DM */}
      {selectedPlayer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-[#1B525C] bg-[#07191C] text-white shadow-2xl">
            {/* Banner Sampul Pemain */}
            <div className="relative h-24 w-full bg-gradient-to-r from-[#0F3D45] via-[#0B2D33] to-[#134E4A]">
              {selectedPlayer.player.banner_url && (
                <img
                  src={selectedPlayer.player.banner_url}
                  alt="Banner Profil"
                  className="h-full w-full object-cover"
                />
              )}
              <button
                type="button"
                onClick={() => setSelectedPlayer(null)}
                className="absolute right-3 top-3 rounded-lg bg-black/60 p-1.5 text-zinc-200 backdrop-blur-sm hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="px-4 pb-4">
              <div className="flex items-start gap-3">
                <div className="relative z-10 -mt-7 flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-[#07191C] bg-[#0B2D33] text-lg font-black text-[#64F7B8] shadow-lg">
                  {selectedPlayer.player.avatar_url ? (
                    <img
                      src={selectedPlayer.player.avatar_url}
                      alt={getDisplayName(selectedPlayer.player)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    getDisplayName(selectedPlayer.player).charAt(0).toUpperCase()
                  )}
                </div>
                <div className="min-w-0 pt-2">
                  <div className="flex items-center gap-1.5">
                    <h4 className="text-sm font-black">{getDisplayName(selectedPlayer.player)}</h4>
                    {selectedPlayer.player.is_vip && (
                      <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-black text-amber-300">
                        VIP
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-bold text-[#64F7B8]">
                    Peringkat #{selectedPlayer.rank} Global
                  </p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-[#154249] bg-[#051417] p-2.5">
                  <span className="text-[10px] text-zinc-400">Total Kekayaan</span>
                  <div className="mt-0.5 text-sm font-black text-[#64F7B8]">
                    {Number(selectedPlayer.player.coins || 0).toLocaleString('id-ID')} Koin
                  </div>
                </div>
                <div className="rounded-xl border border-[#154249] bg-[#051417] p-2.5">
                  <span className="text-[10px] text-zinc-400">Koleksi Berlian</span>
                  <div className="mt-0.5 text-sm font-black text-cyan-300">
                    {Number(selectedPlayer.player.diamonds || 0).toLocaleString('id-ID')} Berlian
                  </div>
                </div>
              </div>

              {selectedPlayer.player.id !== resolvedMeId && (
                <form onSubmit={(e) => void handleSendDirectMessage(e)} className="mt-4 space-y-2">
                  <label className="flex items-center gap-1.5 text-[11px] font-bold text-[#64F7B8]">
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>Kirim Pesan DM Langsung</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={dmText}
                      onChange={(e) => setDmText(e.target.value)}
                      placeholder={`Tulis pesan ke ${getDisplayName(selectedPlayer.player)}...`}
                      className="flex-1 rounded-xl border border-[#1B525C] bg-[#051417] px-3 py-2 text-xs text-white"
                    />
                    <button
                      type="submit"
                      disabled={sendingDm || !dmText.trim()}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#64F7B8] px-3 py-2 text-xs font-black text-[#05181B] disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {dmFeedback && <p className="text-[11px] font-bold text-[#64F7B8]">{dmFeedback}</p>}
                </form>
              )}

              <button
                type="button"
                onClick={() => setSelectedPlayer(null)}
                className="mt-3 w-full rounded-xl border border-[#1B525C] bg-[#0A252A] py-2 text-xs font-bold text-zinc-300"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
