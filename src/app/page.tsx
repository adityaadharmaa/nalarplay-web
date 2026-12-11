'use client';

import { GameDetailModal, resolveGameAssetUrl, type PortalGameMeta } from '@/components/portal/GameDetailModal';
import { getSupabaseBrowser } from '@/lib/supabaseBrowser';
import { useState, useEffect } from "react";
import {
  CalendarCheck,
  Car,
  CheckCircle2,
  Coins,
  CreditCard,
  Gamepad2,
  Home,
  LogOut,
  Play,
  Search,
  ShieldCheck,
  Sparkles,
  User,
  Wallet,
} from 'lucide-react';
import JuraganOjolGame from '@/components/games/JuraganOjolGame';
import { usePortal } from '@/hooks/usePortal';
import type { GameItem } from '@/types/portal';

type TabKey = 'beranda' | 'dompet' | 'profil';

const TOPUP_PACKAGES = [
  { id: 'pkg-50', coins: 50, bonus: 0, price: 'Rp10.000', tag: 'Paket Rintis' },
  { id: 'pkg-150', coins: 150, bonus: 15, price: 'Rp25.000', tag: 'Populer' },
  { id: 'pkg-400', coins: 400, bonus: 60, price: 'Rp50.000', tag: 'Juragan' },
];

export default function NalarPlayPortal() {
  const [remoteGames, setRemoteGames] = useState<Record<string, PortalGameMeta>>({});
  const [detailGame, setDetailGame] = useState<PortalGameMeta | null>(null);

  useEffect(() => {
    let active = true;
    const loadGames = async () => {
      try {
        const sb = getSupabaseBrowser();
        const { data, error } = await sb.from('portal_games').select('*');
        let rows = Array.isArray(data) ? data : [];
        if ((error || rows.length === 0) && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
          const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/portal_games?select=*`, {
            headers: {
              apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
              Authorization: `Bearer ${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY}`,
            },
          });
          if (res.ok) rows = await res.json();
        }
        if (!active || !Array.isArray(rows)) return;
        const map: Record<string, PortalGameMeta> = {};
        for (const row of rows) {
          if (!row?.slug) continue;
          map[String(row.slug).trim().toLowerCase()] = {
            slug: row.slug,
            title: row.title,
            tagline: row.tagline || '',
            description: row.description || '',
            how_to_play: Array.isArray(row.how_to_play) ? row.how_to_play : [],
            thumbnail_url: row.thumbnail_url || '',
            banner_url: row.banner_url || '',
            screenshots: Array.isArray(row.screenshots) ? row.screenshots : [],
            status: row.status || 'active',
          };
        }
        setRemoteGames(map);
      } catch {
        // Abaikan
      }
    };
    void loadGames();
    return () => { active = false; };
  }, []);

  const {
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
  } = usePortal();

  const [activeTab, setActiveTab] = useState<TabKey>('beranda');
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const slug = new URLSearchParams(window.location.search).get("game") || window.localStorage.getItem("nalarplay_persist_game");
    if (slug) setToast(slug as never);
  }, []);
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (toast) window.localStorage.setItem("nalarplay_persist_game", String(toast));
  }, [toast]);
;
  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = new URLSearchParams(window.location.search).get("game") || window.sessionStorage.getItem("nalarplay_active_game");
    if (saved) setToast(saved);
  }, []);
;
  const [busy, setBusy] = useState(false);

  const [activeGame, setActiveGame] = useState<GameItem | null>(null);
  const [loadedSaveData, setLoadedSaveData] = useState<Record<string, unknown> | null>(null);
  const [nameInput, setNameInput] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const handleCheckin = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await claimDailyCheckin();
      if (res.success) {
        showToast(`+${res.coins_added} koin absen! Streak hari ke-${res.streak}`);
      } else {
        showToast(res.message || 'Sudah check-in hari ini');
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal check-in');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenGame = async (game: GameItem) => {
    if (game.status !== 'published') {
      showToast(`${game.title} sedang dalam tahap pengembangan!`);
      return;
    }
    setBusy(true);
    try {
      const existing = await loadGameSave(game.slug);
      setLoadedSaveData(existing?.save_data ?? null);
      setActiveGame(game);
    } finally {
      setBusy(false);
    }
  };

  const categories = ['Semua', 'Simulasi Bisnis', 'Manajemen', 'Tycoon'];
  const filteredGames = games.filter((g) => {
    const matchCat = selectedCategory === 'Semua' || g.category === selectedCategory;
    const matchSearch =
      g.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      g.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchCat && matchSearch;
  });

  if (loading) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
        <img
          src="/icon.png"
          alt="NalarPlay"
          className="h-14 w-14 animate-pulse rounded-2xl shadow-lg ring-1 ring-[#64F7B8]/40"
        />
        <p className="text-sm text-zinc-400">Menyiapkan ruang bermain NalarPlay...</p>
      </div>
    );
  }

  if (activeGame?.slug === 'juragan-ojol') {
    return (
      <JuraganOjolGame
        portalCoins={profile?.coins ?? 0}
        initialSaveData={loadedSaveData}
        onExit={() => { localStorage.removeItem("nalarplay_persist_game"); setActiveGame(null); }}
        onSaveProgress={(data, score) => saveGameProgress('juragan-ojol', data, score)}
        onSpendPortalCoins={spendPortalCoins}
      />
    );
  }

  return (
    <div className="flex min-h-dvh flex-col pb-20">
      {/* Top Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#13464E]/80 bg-[#07191C]/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-2.5">
          <img
            src="/icon.png"
            alt="NalarPlay Icon"
            className="h-8 w-8 rounded-lg object-cover ring-1 ring-[#64F7B8]/40"
          />
          <span className="text-lg font-extrabold tracking-tight text-white">
            Nalar<span className="text-[#64F7B8]">Play</span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          {isAnonymous ? (
            <button
              onClick={() => setActiveTab('profil')}
              className="rounded-full bg-[#64F7B8]/15 px-2.5 py-1.5 text-[11px] font-bold text-[#64F7B8] ring-1 ring-[#64F7B8]/30"
            >
              Masuk Google
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold text-emerald-300">
              <CheckCircle2 className="h-3 w-3" />
              Google
            </span>
          )}

          <button
            onClick={() => setActiveTab('dompet')}
            className="flex items-center gap-1.5 rounded-full bg-[#0B2529] px-3 py-1.5 text-xs font-bold text-amber-300 ring-1 ring-[#13464E]"
          >
            <Coins className="h-3.5 w-3.5" />
            <span>{profile?.coins ?? 0}</span>
          </button>
        </div>
      </header>

      {authError && (
        <div className="mx-4 mt-3 rounded-xl border border-red-500/30 bg-red-950/40 p-3 text-xs text-red-300">
          Koneksi Supabase: {authError}
        </div>
      )}

      {/* TAB 1: BERANDA */}
      {activeTab === 'beranda' && (
        <main className="space-y-5 px-4 pt-5">
          <div>
            <p className="text-xs font-semibold text-[#64F7B8]">Simulasi bisnis & strategi instan</p>
            <h1 className="mt-1 text-2xl font-extrabold leading-tight text-white">
              Bangun kerajaanmu langsung dari layar HP.
            </h1>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari judul simulasi..."
              className="w-full rounded-full border border-[#13464E] bg-[#0B2529] py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 focus:border-[#64F7B8] focus:outline-none"
            />
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  selectedCategory === cat
                    ? 'bg-[#64F7B8] text-[#0A353B]'
                    : 'bg-[#0B2529] text-zinc-300 ring-1 ring-[#13464E] hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-zinc-200">Katalog NalarPlay</h2>
              <span className="text-xs text-zinc-400">{filteredGames.length} judul</span>
            </div>

            {filteredGames.map((game) => {
              const isReady = game.status === 'published';
              return (
                <div
                  key={game.id}
                  onClick={() => handleOpenGame(game)}
                  className="group cursor-pointer rounded-2xl border border-[#13464E] bg-[#0B2529]/80 p-4 transition hover:border-[#64F7B8]/50 hover:bg-[#0B2529]"
                >
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${
                        isReady
                          ? 'bg-gradient-to-br from-[#64F7B8] to-[#1E8E7E] text-[#0A353B]'
                          : 'bg-[#103338] text-zinc-400'
                      }`}
                    >
                      {game.slug === 'juragan-ojol' ? (
                        <Car className="h-7 w-7" />
                      ) : (
                        <Gamepad2 className="h-7 w-7" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="truncate text-base font-bold text-white">{remoteGames[game.id]?.title || game.title}</h3>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                            isReady
                              ? 'bg-[#64F7B8]/15 text-[#64F7B8] ring-1 ring-[#64F7B8]/30'
                              : 'bg-[#103338] text-zinc-400'
                          }`}
                        >
                          {isReady ? 'Rilis' : 'Segera Hadir'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs font-medium text-[#64F7B8]/80">{game.category}</p>
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-zinc-300">
                        {remoteGames[game.id]?.description || game.description}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3.5 flex items-center justify-end gap-2 border-t border-[#13464E]/80 pt-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDetailGame(
                          remoteGames[game.id] || {
                            slug: game.id,
                            title: game.title,
                            description: game.description,
                            how_to_play: [],
                            screenshots: [],
                            status: isReady ? "active" : "coming_soon",
                          }
                        );
                      }}
                      className="rounded-full bg-[#11373F] px-3.5 py-1.5 text-xs font-extrabold text-[#64F7B8] ring-1 ring-[#64F7B8]/30"
                    >
                      Cara Main
                    </button>
                    {isReady && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#64F7B8] px-3.5 py-1.5 text-xs font-extrabold text-[#0A353B] transition group-hover:brightness-105">
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>Buka Simulasi</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </section>
        </main>
      )}

      {/* TAB 2: DOMPET & TOP-UP KOIN */}
      {activeTab === 'dompet' && (
        <main className="space-y-5 px-4 pt-5">
          <div className="rounded-2xl border border-[#64F7B8]/30 bg-gradient-to-br from-[#0A353B] to-[#07191C] p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-zinc-300">Saldo Koin NalarPlay</p>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <Coins className="h-6 w-6 text-amber-300" />
                  <span className="text-3xl font-black text-white">{profile?.coins ?? 0}</span>
                  <span className="text-xs font-semibold text-amber-300">Koin</span>
                </div>
              </div>
              <button
                onClick={handleCheckin}
                disabled={busy}
                className="flex items-center gap-1.5 rounded-xl bg-[#0B2529] px-3 py-2 text-xs font-bold text-[#64F7B8] ring-1 ring-[#64F7B8]/30"
              >
                <CalendarCheck className="h-4 w-4" />
                <span>Absen Harian</span>
              </button>
            </div>
            <p className="mt-2.5 text-[11px] leading-relaxed text-zinc-300">
              Koin digunakan untuk membuka fitur otomasi permanen dan percepatan modal di dalam game NalarPlay.
            </p>
          </div>

          {/* Paket Top-Up Koin */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-zinc-200">Isi Ulang Koin (Top-Up)</h2>
              <span className="text-[11px] text-[#64F7B8]">QRIS / E-Wallet</span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {TOPUP_PACKAGES.map((pkg) => (
                <button
                  key={pkg.id}
                  onClick={() =>
                    showToast(`Paket ${pkg.coins} Koin (${pkg.price}) — Integrasi QRIS Payment Gateway segera aktif!`)
                  }
                  className="flex flex-col items-center rounded-2xl border border-[#13464E] bg-[#0B2529] p-3 text-center transition hover:border-[#64F7B8]"
                >
                  <span className="rounded-full bg-[#64F7B8]/15 px-2 py-0.5 text-[9px] font-bold text-[#64F7B8]">
                    {pkg.tag}
                  </span>
                  <div className="mt-2 flex items-center gap-1 text-base font-black text-amber-300">
                    <Coins className="h-4 w-4" />
                    <span>{pkg.coins}</span>
                  </div>
                  {pkg.bonus > 0 && (
                    <span className="text-[10px] font-bold text-emerald-400">+{pkg.bonus} Bonus</span>
                  )}
                  <span className="mt-2 w-full rounded-lg bg-[#64F7B8] py-1 text-[11px] font-extrabold text-[#0A353B]">
                    {pkg.price}
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-sm font-bold text-zinc-200">Riwayat Mutasi Koin</h2>
            {transactions.length === 0 ? (
              <p className="rounded-xl border border-[#13464E] bg-[#0B2529]/50 p-4 text-center text-xs text-zinc-400">
                Belum ada transaksi koin.
              </p>
            ) : (
              transactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between rounded-xl border border-[#13464E] bg-[#0B2529]/80 px-3.5 py-3"
                >
                  <div>
                    <p className="text-xs font-semibold text-zinc-100">{tx.reason}</p>
                    <p className="mt-0.5 text-[11px] text-zinc-400">
                      {new Date(tx.created_at).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-extrabold ${
                      tx.amount >= 0 ? 'text-[#64F7B8]' : 'text-rose-400'
                    }`}
                  >
                    {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                  </span>
                </div>
              ))
            )}
          </section>
        </main>
      )}

      {/* TAB 3: PROFIL & LOGIN GOOGLE */}
      {activeTab === 'profil' && (
        <main className="space-y-5 px-4 pt-5">
          <div className="flex items-center justify-between rounded-2xl bg-white px-4 py-3 shadow-sm">
            <img src="/logo.png" alt="NalarPlay Logo" className="h-8 w-auto object-contain" />
            <span className="rounded-full bg-[#0A353B]/10 px-2.5 py-1 text-[10px] font-bold text-[#0A353B]">
              NalarPlay ID
            </span>
          </div>

          <div className="rounded-2xl border border-[#13464E] bg-[#0B2529]/80 p-5">
            <div className="flex items-center gap-3.5">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#64F7B8]/20 text-lg font-black text-[#64F7B8] ring-1 ring-[#64F7B8]/40">
                {(profile?.username || 'B').charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-base font-bold text-white">{profile?.username || 'Bos Muda'}</h2>
                <p className="mt-0.5 truncate text-xs text-zinc-400">
                  {isAnonymous ? 'Mode Tamu (Belum ditautkan)' : userEmail || 'Terhubung ke Google'}
                </p>
              </div>
            </div>

            {/* Tombol Login / Tautkan Google */}
            <div className="mt-4 border-t border-[#13464E] pt-4">
              {isAnonymous ? (
                <div className="space-y-2.5">
                  <p className="text-xs leading-relaxed text-zinc-300">
                    Tautkan akun Google agar saldo <strong>{profile?.coins ?? 0} koin</strong> dan progres permainanmu aman tersimpan lintas perangkat.
                  </p>
                  <button
                    onClick={async () => {
                      try {
                        await signInWithGoogle();
                      } catch (e) {
                        showToast(e instanceof Error ? e.message : 'Gagal login Google');
                      }
                    }}
                    className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-white px-4 py-2.5 text-xs font-extrabold text-zinc-900 shadow transition active:scale-[0.98]"
                  >
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    <span>Lanjutkan dengan Google</span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Akun Google Terverifikasi</span>
                  </span>
                  <button
                    onClick={async () => {
                      await signOutAccount();
                      showToast('Berhasil keluar dari akun Google.');
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-300"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Keluar</span>
                  </button>
                </div>
              )}
            </div>

            {/* Ubah Nama Tampilan */}
            <div className="mt-4 space-y-2 border-t border-[#13464E] pt-4">
              <label className="block text-xs font-medium text-zinc-300">Ubah Nama Tampilan</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder={profile?.username || 'Nama baru...'}
                  className="flex-1 rounded-xl border border-[#13464E] bg-[#07191C] px-3 py-2 text-xs text-white focus:border-[#64F7B8] focus:outline-none"
                />
                <button
                  onClick={async () => {
                    try {
                      await updateUsername(nameInput);
                      setNameInput('');
                      showToast('Nama profil diperbarui!');
                    } catch (e) {
                      showToast(e instanceof Error ? e.message : 'Gagal update');
                    }
                  }}
                  className="rounded-xl bg-[#64F7B8] px-4 py-2 text-xs font-extrabold text-[#0A353B]"
                >
                  Simpan
                </button>
              </div>
            </div>
          </div>
        </main>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#0A353B] px-4 py-2 text-xs font-semibold text-white shadow-lg ring-1 ring-[#64F7B8]/40">
          {toast}
        </div>
      )}

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-1/2 z-40 flex w-full max-w-[480px] -translate-x-1/2 items-center justify-around border-t border-[#13464E] bg-[#07191C]/95 px-2 py-2 backdrop-blur">
        <button
          onClick={() => setActiveTab('beranda')}
          className={`flex flex-col items-center gap-1 rounded-xl px-5 py-1.5 text-[11px] font-bold transition ${
            activeTab === 'beranda' ? 'bg-[#64F7B8]/15 text-[#64F7B8]' : 'text-zinc-400'
          }`}
        >
          <Home className="h-5 w-5" />
          <span>Beranda</span>
        </button>

        <button
          onClick={() => setActiveTab('dompet')}
          className={`flex flex-col items-center gap-1 rounded-xl px-5 py-1.5 text-[11px] font-bold transition ${
            activeTab === 'dompet' ? 'bg-[#64F7B8]/15 text-[#64F7B8]' : 'text-zinc-400'
          }`}
        >
          <Wallet className="h-5 w-5" />
          <span>Dompet</span>
        </button>

        <button
          onClick={() => setActiveTab('profil')}
          className={`flex flex-col items-center gap-1 rounded-xl px-5 py-1.5 text-[11px] font-bold transition ${
            activeTab === 'profil' ? 'bg-[#64F7B8]/15 text-[#64F7B8]' : 'text-zinc-400'
          }`}
        >
          <User className="h-5 w-5" />
          <span>Profil</span>
        </button>
      </nav>
          <GameDetailModal
        game={detailGame}
        onClose={() => setDetailGame(null)}
        onPlay={(slug) => {
          const url = new URL(window.location.href);
          url.searchParams.set("game", slug);
          window.location.href = url.toString();
        }}
      />
    </div>
  );
}
