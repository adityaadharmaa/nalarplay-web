'use client';

import { useState } from 'react';
import {
  ArrowLeft,
  CalendarCheck,
  Car,
  Coins,
  Gamepad2,
  Home,
  Play,
  Save,
  Search,
  Sparkles,
  User,
  Wallet,
} from 'lucide-react';
import { usePortal } from '@/hooks/usePortal';
import type { GameItem } from '@/types/portal';

type TabKey = 'beranda' | 'dompet' | 'profil';

export default function NalarPlayPortal() {
  const {
    profile,
    games,
    transactions,
    loading,
    authError,
    claimDailyCheckin,
    addGameCoins,
    updateUsername,
    loadGameSave,
    saveGameProgress,
  } = usePortal();

  const [activeTab, setActiveTab] = useState<TabKey>('beranda');
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // State Sandbox Game Aktif (Untuk verifikasi SDK sebelum UI 5-Tab Game 1 dipasang)
  const [activeGame, setActiveGame] = useState<GameItem | null>(null);
  const [sandboxDay, setSandboxDay] = useState(1);
  const [sandboxCash, setSandboxCash] = useState(5000000);

  // State Edit Profil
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
        showToast(`+${res.coins_added} koin! Streak hari ke-${res.streak}`);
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
      if (existing && typeof existing.save_data?.day === 'number') {
        setSandboxDay(existing.save_data.day as number);
        setSandboxCash((existing.save_data.cash as number) ?? 5000000);
      } else {
        setSandboxDay(1);
        setSandboxCash(5000000);
      }
      setActiveGame(game);
    } finally {
      setBusy(false);
    }
  };

  const handleTestSaveAndReward = async () => {
    if (!activeGame || busy) return;
    setBusy(true);
    try {
      const nextDay = sandboxDay + 1;
      const nextCash = sandboxCash + 1250000;
      await saveGameProgress(activeGame.slug, { day: nextDay, cash: nextCash }, nextCash);
      await addGameCoins(10, `Selesai Uji Simulasi Hari ke-${nextDay}`, activeGame.slug);
      setSandboxDay(nextDay);
      setSandboxCash(nextCash);
      showToast('Progres tersimpan ke Supabase & +10 koin portal!');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal menyimpan');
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

  // Tampilan Layar Game Aktif (Sandbox Shell)
  if (activeGame) {
    return (
      <div className="flex min-h-dvh flex-col bg-[#07191C]">
        <header className="flex items-center justify-between border-b border-[#13464E] bg-[#0A353B] px-4 py-3">
          <button
            onClick={() => setActiveGame(null)}
            className="flex items-center gap-2 text-sm font-semibold text-white hover:text-[#64F7B8]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{activeGame.title}</span>
          </button>
          <div className="flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-300 ring-1 ring-amber-400/30">
            <Coins className="h-3.5 w-3.5" />
            <span>{profile?.coins ?? 0}</span>
          </div>
        </header>

        <main className="flex flex-1 flex-col justify-between p-5">
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#64F7B8]/30 bg-[#0A353B]/60 p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-[#64F7B8]">
                <Sparkles className="h-4 w-4" />
                <span>PORTAL GAME SDK TERHUBUNG</span>
              </div>
              <h2 className="mt-1 text-lg font-bold text-white">{activeGame.title}</h2>
              <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                Kerangka portal dan database sudah aktif. Tombol di bawah menguji penyimpanan state JSONB ke tabel{' '}
                <code className="text-[#64F7B8]">game_saves</code> sekaligus pengiriman koin ke dompet portal.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-[#13464E] bg-[#0B2529] p-3.5">
                <p className="text-xs text-zinc-400">Hari Simulasi</p>
                <p className="mt-1 text-xl font-bold text-white">Hari {sandboxDay}</p>
              </div>
              <div className="rounded-xl border border-[#13464E] bg-[#0B2529] p-3.5">
                <p className="text-xs text-zinc-400">Kas Perusahaan</p>
                <p className="mt-1 text-xl font-bold text-[#64F7B8]">
                  Rp{(sandboxCash / 1_000_000).toFixed(2)} jt
                </p>
              </div>
            </div>
          </div>

          <button
            onClick={handleTestSaveAndReward}
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#64F7B8] px-4 py-3.5 text-sm font-extrabold text-[#0A353B] transition active:scale-[0.98] disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>{busy ? 'Menyimpan...' : 'Uji Simpan Progres & Klaim +10 Koin'}</span>
          </button>
        </main>

        {toast && (
          <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#0A353B] px-4 py-2 text-xs font-semibold text-white shadow-lg ring-1 ring-[#64F7B8]/40">
            {toast}
          </div>
        )}
      </div>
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
          <button
            onClick={handleCheckin}
            disabled={busy}
            title="Check-in Harian"
            className="flex items-center gap-1 rounded-full bg-[#0B2529] px-2.5 py-1.5 text-xs font-semibold text-[#64F7B8] ring-1 ring-[#13464E] transition hover:bg-[#0A353B]"
          >
            <CalendarCheck className="h-3.5 w-3.5" />
            <span>Absen</span>
          </button>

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
          Koneksi Supabase: {authError}. Pastikan Anonymous Sign-In aktif & env var Vercel terisi.
        </div>
      )}

      {/* TAB 1: BERANDA */}
      {activeTab === 'beranda' && (
        <main className="space-y-5 px-4 pt-5">
          <div>
            <p className="text-xs font-semibold text-[#64F7B8]">Waktu luang? Saatnya main.</p>
            <h1 className="mt-1 text-2xl font-extrabold leading-tight text-white">
              Temukan simulasi seru versi kamu.
            </h1>
          </div>

          {/* Search Input */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Lagi pengin main apa?"
              className="w-full rounded-full border border-[#13464E] bg-[#0B2529] py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 focus:border-[#64F7B8] focus:outline-none"
            />
          </div>

          {/* Category Pills */}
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

          {/* Game List */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-zinc-200">Katalog Game</h2>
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
                        <h3 className="truncate text-base font-bold text-white">{game.title}</h3>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                            isReady
                              ? 'bg-[#64F7B8]/15 text-[#64F7B8] ring-1 ring-[#64F7B8]/30'
                              : 'bg-[#103338] text-zinc-400'
                          }`}
                        >
                          {isReady ? 'Siap Main' : 'Coming Soon'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs font-medium text-[#64F7B8]/80">{game.category}</p>
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-zinc-300">
                        {game.description}
                      </p>
                    </div>
                  </div>

                  {isReady && (
                    <div className="mt-3.5 flex items-center justify-end border-t border-[#13464E]/80 pt-3">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#64F7B8] px-3.5 py-1.5 text-xs font-extrabold text-[#0A353B] transition group-hover:brightness-105">
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>Mainkan Sekarang</span>
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        </main>
      )}

      {/* TAB 2: DOMPET */}
      {activeTab === 'dompet' && (
        <main className="space-y-5 px-4 pt-5">
          <div className="rounded-2xl border border-[#64F7B8]/30 bg-gradient-to-br from-[#0A353B] to-[#07191C] p-5">
            <p className="text-xs font-medium text-zinc-300">Saldo Koin NalarPlay</p>
            <div className="mt-2 flex items-baseline gap-2">
              <Coins className="h-6 w-6 text-amber-300" />
              <span className="text-3xl font-black text-white">{profile?.coins ?? 0}</span>
              <span className="text-xs font-semibold text-amber-300">Koin</span>
            </div>
            <p className="mt-2 text-xs text-zinc-300">
              Streak absen harian: <strong className="text-[#64F7B8]">{profile?.checkin_streak ?? 0} hari</strong>
            </p>
            <button
              onClick={handleCheckin}
              disabled={busy}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#64F7B8] py-2.5 text-xs font-extrabold text-[#0A353B] transition active:scale-[0.98] disabled:opacity-50"
            >
              <CalendarCheck className="h-4 w-4" />
              <span>Klaim Koin Harian</span>
            </button>
          </div>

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

      {/* TAB 3: PROFIL */}
      {activeTab === 'profil' && (
        <main className="space-y-5 px-4 pt-5">
          {/* Brand Card dengan Logo Horizontal pada Permukaan Terang */}
          <div className="flex items-center justify-between rounded-2xl bg-white px-4 py-3 shadow-sm">
            <img src="/logo.png" alt="NalarPlay Logo" className="h-8 w-auto object-contain" />
            <span className="rounded-full bg-[#0A353B]/10 px-2.5 py-1 text-[10px] font-bold text-[#0A353B]">
              Portal v1.0
            </span>
          </div>

          <div className="rounded-2xl border border-[#13464E] bg-[#0B2529]/80 p-5">
            <div className="flex items-center gap-3.5">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#64F7B8]/20 text-lg font-black text-[#64F7B8] ring-1 ring-[#64F7B8]/40">
                {(profile?.username || 'B').charAt(0).toUpperCase()}
              </div>
              <div>
                <h2 className="text-base font-bold text-white">{profile?.username || 'Bos Muda'}</h2>
                <span className="mt-1 inline-block rounded-full bg-[#103338] px-2.5 py-0.5 text-[11px] text-zinc-300">
                  Akun Tamu (Tersimpan Otomatis)
                </span>
              </div>
            </div>

            <div className="mt-5 space-y-2 border-t border-[#13464E] pt-4">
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

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#0A353B] px-4 py-2 text-xs font-semibold text-white shadow-lg ring-1 ring-[#64F7B8]/40">
          {toast}
        </div>
      )}

      {/* Bottom Navigation Bar */}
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
    </div>
  );
}
