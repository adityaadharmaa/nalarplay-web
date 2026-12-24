'use client';
import TopupReturnWatcher from '@/components/portal/TopupReturnWatcher';
import BannedAccountScreen, { clearUserLocalSessionData } from '@/components/portal/BannedAccountScreen';
import ExternalGamePlayer from '@/components/portal/ExternalGamePlayer';

import { DompetTabView, KomunitasTabView, NotificationDrawer, PesanTabView, ProfilTabView } from '@/components/portal/PortalV2Tabs';
import { usePortalNotifications } from '@/components/portal/usePortalNotifications';
type TabKey = 'beranda' | 'komunitas' | 'pesan' | 'dompet' | 'profil';
import { GameDetailModal, PortalCatalogSection, resolveGameAssetUrl, type PortalGameMeta } from '@/components/portal/GameDetailModal';
import { getSupabaseBrowser } from '@/lib/supabaseBrowser';
import { apiFetch } from '@/lib/apiClient';
import { getCachedProfileMedia, setCachedProfileMedia } from '@/lib/profileMediaUpload';
import { useRef, useState, useEffect } from "react";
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
  Bell,
  Flame,
  Gem,
  MessageSquare,
  Zap,
} from 'lucide-react';
import dynamic from 'next/dynamic';
const JuraganOjolGame = dynamic(() => import('@/components/games/JuraganOjolGame'), { ssr: false });
const NalarSpaceGame = dynamic(() => import('@/components/games/NalarSpaceGame'), { ssr: false });
const JuraganIspGame = dynamic(() => import('@/components/games/JuraganIspGame'), { ssr: false });
import { usePortal } from '@/hooks/usePortal';
import type { GameItem } from '@/types/portal';

const TOPUP_PACKAGES = [
  { id: 'pkg-50', coins: 50, bonus: 0, price: 'Rp10.000', tag: '50 Berlian' },
  { id: 'pkg-150', coins: 140, bonus: 15, price: 'Rp25.000', tag: '140 Berlian' },
  { id: 'pkg-400', coins: 300, bonus: 60, price: 'Rp50.000', tag: '300 Berlian' },
];

type HeaderProfileMedia = {
  displayName?: string;
  avatarUrl?: string;
  bannerUrl?: string;
};

export default function NalarPlayPortal() {
  const [remoteGames, setRemoteGames] = useState<Record<string, PortalGameMeta>>({});
  const [detailGame, setDetailGame] = useState<PortalGameMeta | null>(null);

  const [catalogGames, setCatalogGames] = useState<PortalGameMeta[]>([]);
  const [diamonds, setDiamonds] = useState<number>(5);
  const [topupPackages, setTopupPackages] = useState(TOPUP_PACKAGES);
    useEffect(() => {
    let active = true;
    fetch('https://api.nalarplay.tech/topup/packages', { cache: 'no-store' })
      .then((r) => r.json())
      .then((json) => {
        if (active && Array.isArray(json?.packages) && json.packages.length > 0) {
          setTopupPackages(json.packages);
        }
      })
      .catch(() => {});

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('tab') === 'dompet' || params.get('topup') === 'finish') {
        setActiveTab('dompet');
      }
      const onWalletUpdated = (ev: Event) => {
        const detail = (ev as CustomEvent<{ diamonds?: number; coins?: number }>).detail;
        if (typeof detail?.diamonds === 'number') {
          setDiamonds(detail.diamonds);
        }
        if (typeof detail?.coins === 'number') {
          setCoinsOverride(detail.coins);
        }
        const sb = getSupabaseBrowser();
        sb.auth.getUser().then(({ data: { user } }) => {
          if (!user?.id) return;
          sb.from('profiles')
            .select('diamonds, coins')
            .eq('id', user.id)
            .maybeSingle()
            .then(({ data: prof }) => {
              if (typeof prof?.diamonds === 'number') setDiamonds(prof.diamonds);
              if (typeof prof?.coins === 'number') setCoinsOverride(prof.coins);
            });
        });
      };
      window.addEventListener('nalarplay:wallet-updated', onWalletUpdated);
      return () => {
        active = false;
        window.removeEventListener('nalarplay:wallet-updated', onWalletUpdated);
      };
    }
    return () => {
      active = false;
    };
  }, []);


  const [coinsOverride, setCoinsOverride] = useState<number | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [unreadDmCount, setUnreadDmCount] = useState<number>(0);
  const [favorites, setFavorites] = useState<string[]>(['juragan-ojol']);
  const [hasResumeSession, setHasResumeSession] = useState<boolean>(false);
  const [notifOpen, setNotifOpen] = useState<boolean>(false);
  const [headerAvatarUrl, setHeaderAvatarUrl] = useState<string>(() => getCachedProfileMedia().avatarUrl || '');
  useEffect(() => {
    const onMediaUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ avatarUrl?: string }>).detail;
      if (typeof detail?.avatarUrl === 'string') setHeaderAvatarUrl(detail.avatarUrl);
    };
    window.addEventListener('nalarplay:profile-media-updated', onMediaUpdated);
    return () => window.removeEventListener('nalarplay:profile-media-updated', onMediaUpdated);
  }, []);
  const { notifications, pushNotification, markAllRead } = usePortalNotifications();

  useEffect(() => {
    try {
      const savedFav = window.localStorage.getItem('nalarplay_favorites');
      if (savedFav) {
        const parsed = JSON.parse(savedFav);
        if (Array.isArray(parsed)) setFavorites(parsed.map(String));
      }
      const savedDia = window.localStorage.getItem('nalarplay_diamonds');
      if (savedDia !== null && !Number.isNaN(Number(savedDia))) {
        setDiamonds(Math.max(0, Number(savedDia)));
      }
      const backupSave = window.localStorage.getItem('nalarplay_ojol_local_backup');
      if (backupSave) setHasResumeSession(true);
    } catch {
      // Abaikan error storage
    }
  }, []);


  useEffect(() => {
    let alive = true;
    void apiFetch<{ games?: Array<PortalGameMeta & { coverUrl?: string; gameUrl?: string; sortOrder?: number }> }>('/api/portal-games', { cache: 'no-store' })
      .then((json) => {
        if (!alive || !Array.isArray(json?.games)) return;
        const map: Record<string, PortalGameMeta> = {};
        for (const raw of json.games) {
          if (!raw?.slug) continue;
          map[raw.slug] = {
            ...raw,
            thumbnail_url: raw.thumbnail_url ?? raw.coverUrl ?? undefined,
            banner_url: raw.banner_url ?? raw.coverUrl ?? undefined,
          };
        }
        setRemoteGames(map);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    let active = true;
    const syncV2Cloud = async () => {
      try {
        const sb = getSupabaseBrowser();
        const { data: { user } } = await sb.auth.getUser();
        if (!user || !active) return;
        setCurrentUserId(user.id);

        const { data: profRow } = await sb
          .from('profiles')
          .select('diamonds')
          .eq('id', user.id)
          .maybeSingle();
        if (active && profRow && typeof profRow.diamonds === 'number') {
          setDiamonds(profRow.diamonds);
        }

        const { data: notifRows } = await sb
          .from('user_notifications')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(15);
        if (active && Array.isArray(notifRows) && notifRows.length > 0) {
          void 0; // legacy local notification replaced
        }
      } catch {
        // Tetap gunakan fallback lokal
      }
    };
    void syncV2Cloud();
    return () => {
      active = false;
    };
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
  const activeCoins = coinsOverride ?? profile?.coins ?? 0;

  const [activeTab, setActiveTab] = useState<TabKey>('beranda');
  const [profileMedia, setProfileMedia] = useState<HeaderProfileMedia>({});

  useEffect(() => {
    setProfileMedia(getCachedProfileMedia());
    const onProfileUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<HeaderProfileMedia>).detail;
      if (detail) setProfileMedia((prev) => ({ ...prev, ...detail }));
    };
    window.addEventListener('nalarplay:profile-updated', onProfileUpdated);
    return () => window.removeEventListener('nalarplay:profile-updated', onProfileUpdated);
  }, []);

  useEffect(() => {
    const uid = currentUserId || profile?.id;
    if (!uid) return;
    let alive = true;
    void apiFetch<{
      ok?: boolean;
      profile?: {
        fullName?: string;
        username?: string;
        avatarUrl?: string | null;
        bannerUrl?: string | null;
      };
    }>('/api/profile/me', { cache: 'no-store' })
      .then((res) => {
        if (!alive || !res?.profile) return;
        const patch: HeaderProfileMedia = {};
        const dbName = String(res.profile.fullName || res.profile.username || '').trim();
        if (dbName) patch.displayName = dbName;
        if (typeof res.profile.avatarUrl === 'string') patch.avatarUrl = res.profile.avatarUrl;
        if (typeof res.profile.bannerUrl === 'string') patch.bannerUrl = res.profile.bannerUrl;
        setProfileMedia((prev) => ({ ...prev, ...patch }));
        setCachedProfileMedia(patch);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [currentUserId, profile?.id]);
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const restoredGameRef = useRef(false);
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
      const res = await apiFetch<{
        ok?: boolean;
        alreadyClaimed?: boolean;
        streak?: number;
        rewardCoins?: number;
        wallet?: { diamonds?: number; coins?: number };
      }>('/api/wallet/checkin', { method: 'POST' });

      if (res?.wallet) {
        if (typeof res.wallet.coins === 'number') setCoinsOverride(res.wallet.coins);
        if (typeof res.wallet.diamonds === 'number') setDiamonds(res.wallet.diamonds);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('nalarplay:wallet-updated', { detail: res.wallet })
          );
        }
      }

      if (!res?.alreadyClaimed) {
        const added = res?.rewardCoins ?? 25;
        const streak = res?.streak ?? 1;
        showToast(`+${added} koin absen! Streak hari ke-${streak}`);
        void pushNotification({
          title: 'Absen Harian Berhasil',
          body: `Kamu memperoleh +${added} Koin (Streak hari ke-${streak}).`,
          category: 'reward',
        });
      } else {
        showToast(`Sudah absen hari ini (Streak hari ke-${res?.streak ?? 1}).`);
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
      const cloudSave = await apiFetch<{
        ok?: boolean;
        hasSave?: boolean;
        saveData?: Record<string, unknown> | null;
      }>(`/api/games/${encodeURIComponent(game.slug)}/save`, { cache: 'no-store' }).catch(
        () => null
      );
      if (cloudSave?.hasSave && cloudSave.saveData) {
        setLoadedSaveData(cloudSave.saveData);
      } else {
        const existing = await loadGameSave(game.slug);
        setLoadedSaveData(existing?.save_data ?? null);
      }
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('nalarplay_persist_game', game.slug);
        const url = new URL(window.location.href);
        url.searchParams.set('game', game.slug);
        window.history.replaceState({}, '', url.toString());
      }
      setActiveGame(game);
    } finally {
      setBusy(false);
    }
  };

  const exitActiveGame = () => {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem('nalarplay_persist_game');
      const url = new URL(window.location.href);
      url.searchParams.delete('game');
      window.history.replaceState({}, '', url.toString());
    }
    setActiveGame(null);
  };

  const [restoringGame, setRestoringGame] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(
      new URLSearchParams(window.location.search).get('game') ||
        window.localStorage.getItem('nalarplay_persist_game'),
    );
  });

  useEffect(() => {
    if (loading || restoredGameRef.current || activeGame) return;
    if (typeof window === 'undefined') return;
    const savedSlug =
      new URLSearchParams(window.location.search).get('game') ||
      window.localStorage.getItem('nalarplay_persist_game');
    if (!savedSlug) {
      setRestoringGame(false);
      return;
    }
    const fallbackMap: Record<string, GameItem> = {
      'juragan-isp': {
        id: 'juragan-isp',
        slug: 'juragan-isp',
        title: 'Juragan ISP: Fiber Tycoon 3D',
        description: '',
        category: 'Simulasi Bisnis',
        status: 'published',
      } as GameItem,
      'juragan-ojol': {
        id: 'juragan-ojol',
        slug: 'juragan-ojol',
        title: 'Juragan Ojol & Rental',
        description: '',
        category: 'Simulasi Bisnis',
        status: 'published',
      } as GameItem,
      'nalar-space': {
        id: 'nalar-space',
        slug: 'nalar-space',
        title: 'NalarSpace: Orbital Agency',
        description: '',
        category: 'Simulasi Bisnis',
        status: 'published',
      } as GameItem,
    };
    const target =
      games.find((g) => g.slug === savedSlug && g.status === 'published') ??
      fallbackMap[savedSlug];
    restoredGameRef.current = true;
    if (target) {
      void handleOpenGame(target).finally(() => setRestoringGame(false));
    } else {
      window.localStorage.removeItem('nalarplay_persist_game');
      setRestoringGame(false);
    }
  }, [loading, games, activeGame]);

  const categories = ['Semua', 'Simulasi Bisnis', 'Manajemen', 'Tycoon'];
  const filteredGames = games.filter((g) => {
    const matchCat = selectedCategory === 'Semua' || g.category === selectedCategory;
    const matchSearch =
      g.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      g.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchCat && matchSearch;
  });

  if (loading || (restoringGame && !activeGame)) {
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

  if (profile?.is_banned) {
    return (
      <BannedAccountScreen
        email={profile.email ?? userEmail ?? null}
        userId={profile.id ?? currentUserId ?? null}
      />
    );
  }

  if (activeGame?.slug === 'juragan-ojol') {
    return (
      <JuraganOjolGame
        portalCoins={activeCoins}
        initialSaveData={loadedSaveData}
        onExit={() => { exitActiveGame(); }}
        onSaveProgress={async (data, score) => {
          void saveGameProgress('juragan-ojol', data, score).catch(() => {});
          await apiFetch('/api/games/juragan-ojol/save', {
            method: 'PUT',
            keepalive: true,
            body: JSON.stringify({ saveData: data, highScore: score }),
          });
        }}
        onSpendPortalCoins={async (amount, reason) => {
          try {
            const res = await apiFetch<{
              ok?: boolean;
              wallet?: { coins?: number; diamonds?: number };
            }>('/api/wallet/spend', {
              method: 'POST',
              body: JSON.stringify({ amount, reason: reason || 'juragan-ojol' }),
            });
            if (typeof res?.wallet?.coins === 'number') {
              setCoinsOverride(res.wallet.coins);
              return res.wallet.coins;
            }
          } catch {
            // Fallback ke hook lokal
          }
          return spendPortalCoins(amount, reason);
        }}
      />
    );
  }

  if (activeGame?.slug === 'juragan-isp') {
    return (
      <JuraganIspGame
        portalCoins={activeCoins}
        onBack={() => {
          exitActiveGame();
        }}
        onCoinsEarned={(coins) => {
          setCoinsOverride((prev) => (prev ?? activeCoins) + coins);
        }}
      />
    );
  }

  if (activeGame?.slug === 'nalar-space') {
    return (
      <NalarSpaceGame
        portalCoins={activeCoins}
        portalDiamonds={diamonds}
        initialSaveData={loadedSaveData}
        onExit={() => {
          exitActiveGame();
        }}
        onSaveProgress={async (data, score) => {
          void saveGameProgress('nalar-space', data, score).catch(() => {});
          await apiFetch('/api/games/nalar-space/save', {
            method: 'PUT',
            keepalive: true,
            body: JSON.stringify({ saveData: data, highScore: score }),
          });
        }}
        onSpendPortalCoins={async (amount, reason) => {
          try {
            const res = await apiFetch<{
              ok?: boolean;
              wallet?: { coins?: number; diamonds?: number };
            }>('/api/wallet/spend', {
              method: 'POST',
              body: JSON.stringify({ amount, reason: reason || 'nalar-space' }),
            });
            if (typeof res?.wallet?.coins === 'number') {
              setCoinsOverride(res.wallet.coins);
              return res.wallet.coins;
            }
          } catch {
            // Fallback ke hook lokal
          }
          return spendPortalCoins(amount, reason);
        }}
        onCoinsChanged={(nextCoins) => setCoinsOverride(nextCoins)}
      />
    );
  }

  if (activeGame && activeGame.build_url) {
    return (
      <ExternalGamePlayer
        game={activeGame}
        profile={profile}
        portalCoins={activeCoins}
        portalDiamonds={diamonds}
        initialSaveData={loadedSaveData}
        onExit={() => {
          exitActiveGame();
        }}
        onSaveProgress={async (data, score) => {
          void saveGameProgress(activeGame.slug, data, score).catch(() => {});
          await apiFetch(`/api/games/${encodeURIComponent(activeGame.slug)}/save`, {
            method: 'PUT',
            keepalive: true,
            body: JSON.stringify({ saveData: data, highScore: score }),
          });
        }}
        onSpendPortalCoins={async (amount, reason, gameSlug) => {
          const res = await apiFetch<{
            ok?: boolean;
            wallet?: { coins?: number; diamonds?: number };
          }>('/api/wallet/spend', {
            method: 'POST',
            body: JSON.stringify({ amount, reason: reason || gameSlug || activeGame.slug }),
          });
          if (typeof res?.wallet?.coins === 'number') {
            setCoinsOverride(res.wallet.coins);
            return res.wallet.coins;
          }
          return spendPortalCoins(amount, reason);
        }}
        onCoinsChanged={(nextCoins) => setCoinsOverride(nextCoins)}
        loadGameSave={async (slug) => {
          const res = await apiFetch<{
            ok?: boolean;
            hasSave?: boolean;
            updatedAt?: string;
            saveData?: Record<string, unknown> | null;
          }>(`/api/games/${encodeURIComponent(slug)}/save`, { cache: 'no-store' }).catch(
            () => null
          );
          if (res?.hasSave && res.saveData) {
            return {
              id: `cloud-${slug}`,
              user_id: currentUserId || 'me',
              game_slug: slug,
              save_data: res.saveData,
              high_score: 0,
              last_active_at: res.updatedAt || new Date().toISOString(),
              updated_at: res.updatedAt || new Date().toISOString(),
            };
          }
          return loadGameSave(slug);
        }}
      />
    );
  }

  
  const V2_TOPUP_PACKAGES = [
    { id: 'pkg-50', coins: 50, bonus: 0, price: 'Rp10.000', tag: 'Hemat' },
    { id: 'pkg-150', coins: 140, bonus: 15, price: 'Rp25.000', tag: '140 Berlian' },
    { id: 'pkg-350', coins: 350, bonus: 50, price: 'Rp50.000', tag: 'Sultan' },
  ];


  const toggleFavorite = (slug: string) => {
    setFavorites((prev) => {
      const next = prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug];
      try {
        window.localStorage.setItem('nalarplay_favorites', JSON.stringify(next));
      } catch {
        // Abaikan
      }
      return next;
    });
    void apiFetch<{ ok?: boolean; profile?: { favorites?: string[] } }>(
      `/api/profile/favorites/${encodeURIComponent(slug)}`,
      { method: 'POST' }
    )
      .then((res) => {
        if (Array.isArray(res?.profile?.favorites)) {
          setFavorites(res.profile.favorites);
          try {
            window.localStorage.setItem(
              'nalarplay_favorites',
              JSON.stringify(res.profile.favorites)
            );
          } catch {
            // Abaikan
          }
        }
      })
      .catch(() => {});
  };

  const handleConvertDiamonds = async (count: number) => {
    if (diamonds < count) {
      showToast('Saldo Berlian tidak mencukupi.');
      return;
    }
    try {
      const res = await apiFetch<{
        ok?: boolean;
        convertedDiamonds?: number;
        receivedCoins?: number;
        wallet?: { diamonds?: number; coins?: number };
      }>('/api/wallet/convert', {
        method: 'POST',
        body: JSON.stringify({ diamonds: count }),
      });

      const nextDia =
        typeof res?.wallet?.diamonds === 'number' ? res.wallet.diamonds : diamonds - count;
      setDiamonds(nextDia);
      if (typeof res?.wallet?.coins === 'number') {
        setCoinsOverride(res.wallet.coins);
      }
      if (typeof window !== 'undefined' && res?.wallet) {
        window.dispatchEvent(
          new CustomEvent('nalarplay:wallet-updated', { detail: res.wallet })
        );
      }
      showToast(
        `Berhasil menukar ${count} Berlian menjadi +${res?.receivedCoins ?? count * 100} Koin!`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menukar Berlian.');
    }
  };

  const pRecord = (profile ?? {}) as Record<string, unknown>;
  const playerEmail = typeof pRecord.email === 'string' ? pRecord.email : '';
  const playerName =
    (profileMedia.displayName && profileMedia.displayName.trim()) ||
    (typeof pRecord.display_name === 'string' && pRecord.display_name) ||
    (typeof pRecord.full_name === 'string' && pRecord.full_name) ||
    (typeof pRecord.username === 'string' && pRecord.username) ||
    (playerEmail ? playerEmail.split('@')[0] : 'Juragan Nalar');
  const playerAvatarUrl =
    (profileMedia.avatarUrl && profileMedia.avatarUrl.trim()) ||
    (typeof pRecord.avatar_url === 'string' ? pRecord.avatar_url : '');
  const isGoogleLinked = Boolean(playerEmail) && pRecord.is_anonymous !== true;
  const unreadNotifCount = notifications.filter((n) => n.unread).length;
  const spotlightGame = catalogGames[0] || null;
  const spotlightCover = resolveGameAssetUrl(spotlightGame?.banner_url || spotlightGame?.thumbnail_url);


return (
    <div className="relative mx-auto min-h-screen max-w-[480px] bg-[#041012] text-white selection:bg-[#64F7B8] selection:text-[#05181B]">
      {/* Ambient Cyber-Teal Radial Glow */}
      <div className="pointer-events-none fixed inset-x-0 top-0 mx-auto h-72 max-w-[480px] bg-[radial-gradient(ellipse_at_top,_rgba(100,247,184,0.14),_transparent_70%)]" />

      {/* TOP COMMAND BAR */}
      <header className="sticky top-0 z-30 border-b border-[#143F47]/80 bg-[#051417]/85 px-4 py-3 backdrop-blur-xl">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('beranda')}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#64F7B8] to-[#128273] text-sm font-black text-[#041316] shadow-[0_0_16px_rgba(100,247,184,0.3)]">
              N
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-base font-black tracking-tight text-white">NalarPlay</span>
                <span className="rounded-md bg-[#64F7B8]/15 px-1.5 py-0.5 text-[9px] font-black text-[#64F7B8]">
                  V2
                </span>
              </div>
              <p className="text-[10px] font-medium text-zinc-400">Arcade Simulasi Bisnis</p>
            </div>
          </button>

          <div className="flex items-center gap-1.5">
            {/* Dual-Currency HUD Pill */}
            <button
              type="button"
              onClick={() => setActiveTab('dompet')}
              className="flex items-center gap-2 rounded-full border border-[#1C5560] bg-[#092328]/90 px-3 py-1.5 text-xs font-extrabold transition hover:border-[#64F7B8]/50"
            >
              <span className="flex items-center gap-1 text-amber-300">
                <Coins className="h-3.5 w-3.5" />
                <span>{activeCoins}</span>
              </span>
              <span className="h-3 w-[1px] bg-[#1C5560]" />
              <span className="flex items-center gap-1 text-sky-300">
                <Gem className="h-3.5 w-3.5" />
                <span>{diamonds}</span>
              </span>
            </button>

            {/* Notification Bell */}
            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label="Notifikasi"
              className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#1C5560] bg-[#092328]/90 text-zinc-200 transition hover:border-[#64F7B8]/50"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#64F7B8] text-[9px] font-black text-[#05181B]">
                  {unreadNotifCount}
                </span>
              )}
            </button>

            {/* Avatar Ring Button */}
            <button
              type="button"
              onClick={() => setActiveTab('profil')}
              aria-label="Profil"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#64F7B8] to-sky-400 p-[2px]"
            >
              <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-[#071D21] text-xs font-black text-[#64F7B8]">
                {playerAvatarUrl ? (
                  <img
                    src={playerAvatarUrl}
                    alt={playerName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  playerName.slice(0, 1).toUpperCase()
                )}
              </div>
            </button>
          </div>
        </div>
      </header>

      {authError && (
        <div className="mx-4 mt-3 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2 text-[11px] text-amber-200">
          Koneksi Supabase: {authError}
        </div>
      )}

      {/* TAB 1: BERANDA */}
      {activeTab === 'beranda' && (
        <main className="relative space-y-4 px-4 pb-28 pt-4">
          {/* Quick Resume Banner */}
          {hasResumeSession && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#64F7B8]/40 bg-gradient-to-r from-[#0E3940] to-[#082024] px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#64F7B8]/20 text-[#64F7B8]">
                  <Zap className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#64F7B8]">
                    Sesi Tersimpan
                  </p>
                  <p className="truncate text-xs font-bold text-white">
                    {spotlightGame?.title || 'Juragan Ojol & Rental'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const target = filteredGames[0];
                  if (target) handleOpenGame(target);
                }}
                className="shrink-0 rounded-xl bg-[#64F7B8] px-3 py-1.5 text-xs font-black text-[#05181B]"
              >
                Lanjutkan
              </button>
            </div>
          )}

          {/* Hero Spotlight Card */}
          <div className="relative overflow-hidden rounded-3xl border border-[#1E5964] bg-gradient-to-br from-[#0E3B43] via-[#092429] to-[#051417] p-4 shadow-[0_14px_34px_rgba(0,0,0,0.45)]">
            {spotlightCover && (
              <img
                src={spotlightCover}
                alt={spotlightGame?.title || 'Spotlight'}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20 mix-blend-luminosity"
              />
            )}
            <div className="relative space-y-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#64F7B8]/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#64F7B8] ring-1 ring-[#64F7B8]/30">
                <Sparkles className="h-3 w-3" />
                <span>Simulasi Unggulan</span>
              </span>
              <h1 className="text-xl font-black leading-tight text-white">
                {spotlightGame?.title || 'Bangun Kerajaan Bisnismu dari Layar HP.'}
              </h1>
              <p className="line-clamp-2 text-xs leading-relaxed text-zinc-300">
                {spotlightGame?.tagline ||
                  spotlightGame?.description ||
                  'Kelola operasional startup, rekrut tim ahli, dan ekspansi cabang regional secara real-time.'}
              </p>

              <div className="flex items-center gap-2 pt-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const target = filteredGames[0];
                    if (target) handleOpenGame(target);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#64F7B8] to-[#34D399] px-4 py-2.5 text-xs font-black text-[#05181B] shadow-[0_0_18px_rgba(100,247,184,0.3)]"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Mainkan Sekarang</span>
                </button>
                {spotlightGame && (
                  <button
                    type="button"
                    onClick={() => setDetailGame(spotlightGame)}
                    className="rounded-xl bg-[#0D2F36]/90 px-3.5 py-2.5 text-xs font-extrabold text-white ring-1 ring-[#236370]"
                  >
                    Panduan
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Search & Category Chips */}
          <div className="space-y-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari simulasi bisnis, manajemen, tycoon..."
                className="w-full rounded-2xl border border-[#194C56] bg-[#081E22] py-2.5 pl-10 pr-4 text-xs text-white placeholder:text-zinc-500 focus:border-[#64F7B8] focus:outline-none"
              />
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition ${
                    selectedCategory === cat
                      ? 'bg-[#64F7B8] text-[#05181B]'
                      : 'bg-[#092126] text-zinc-300 ring-1 ring-[#184B54] hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Synchronized Catalog Section */}
          <PortalCatalogSection
            fallbackGames={filteredGames}
            selectedCategory={selectedCategory}
            searchQuery={searchQuery}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
            onGamesLoaded={setCatalogGames}
            onOpenGame={handleOpenGame}
            onOpenDetail={setDetailGame}
          />
      </main>
      )}

      {/* TAB 2: KOMUNITAS */}
      {activeTab === 'komunitas' && (
        <KomunitasTabView
          playerName={playerName}
          coins={activeCoins}
          onCoinsUpdated={(nextCoins) => {
            setCoinsOverride(nextCoins);
          }}
          showToast={showToast}
        />
      )}

      {/* TAB 3: PESAN */}
      {activeTab === 'pesan' && <PesanTabView
          currentUserId={currentUserId || profile?.id || ''}
          playerName={playerName}
          onUnreadCountChange={setUnreadDmCount}
          showToast={showToast}
        />}

      {/* TAB 4: DOMPET */}
      {activeTab === 'dompet' && (
        <DompetTabView
          coins={activeCoins}
          diamonds={diamonds}
          onConvertDiamonds={handleConvertDiamonds}
          busy={busy}
          onCheckin={handleCheckin}
          packages={topupPackages}
          showToast={showToast}
        />
      )}

      {/* TAB 5: PROFIL */}
      {activeTab === 'profil' && (
        <ProfilTabView
          playerName={playerName}
          playerEmail={playerEmail}
          isGoogleLinked={isGoogleLinked}
          coins={activeCoins}
          gamesCount={catalogGames.length || 1}
          favorites={favorites}
          allGames={catalogGames}
          onOpenGame={(slug) => {
            const match = filteredGames.find((g) => g.slug === slug) || filteredGames[0];
            if (match) handleOpenGame(match);
          }}
          onSignInGoogle={signInWithGoogle}
          onSignOut={async () => {
            try {
              const sb = getSupabaseBrowser();
              await sb.auth.signOut();
              clearUserLocalSessionData();
              if (typeof window !== undefined) {
                window.location.reload();
              }
            } catch {
              showToast('Gagal keluar akun. Coba muat ulang halaman.');
            }
          }}
          onCheckin={handleCheckin}
          busy={busy}
          showToast={showToast}
        />
      )}

      {/* FLOATING GLASS PILL DOCK (5 TABS) */}
      <nav
        aria-label="Navigasi Utama NalarPlay"
        className="fixed bottom-3 left-1/2 z-40 w-[calc(100%-24px)] max-w-[456px] -translate-x-1/2 rounded-2xl border border-[#1E5964]/90 bg-[#061A1E]/90 p-1.5 shadow-[0_14px_36px_rgba(0,0,0,0.7)] backdrop-blur-xl"
      >
        <div className="grid grid-cols-5 gap-1">
          {[
            { key: 'beranda' as const, label: 'Beranda', icon: Home },
            { key: 'komunitas' as const, label: 'Komunitas', icon: Flame },
            { key: 'pesan' as const, label: 'Pesan', icon: MessageSquare },
            { key: 'dompet' as const, label: 'Dompet', icon: Wallet },
            { key: 'profil' as const, label: 'Profil', icon: User },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`flex flex-col items-center justify-center rounded-xl py-2 text-[10px] font-extrabold transition ${
                  active
                    ? 'bg-gradient-to-r from-[#64F7B8] to-[#34D399] text-[#05181B] shadow-[0_0_16px_rgba(100,247,184,0.3)]'
                    : 'text-zinc-400 hover:bg-[#0C2B31] hover:text-zinc-200'
                }`}
              >
                <div className="relative">
                  <Icon className="h-4 w-4" />
                  {tab.key === 'pesan' && unreadDmCount > 0 && (
                    <span className="absolute -right-2 -top-1.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-rose-500 px-1 text-[8px] font-black text-white">
                      {unreadDmCount}
                    </span>
                  )}
                </div>
                <span className="mt-1 tracking-tight">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals & Drawers */}
      <GameDetailModal
        game={detailGame}
        onClose={() => setDetailGame(null)}
        onPlay={(slug) => {
          const match = filteredGames.find((g) => g.slug === slug) || filteredGames[0];
          if (match) handleOpenGame(match);
        }}
      />

      <NotificationDrawer
        open={notifOpen}
        notifications={notifications}
        onMarkAllRead={() => void markAllRead()}
        onClose={() => setNotifOpen(false)}
      />
      <TopupReturnWatcher showToast={showToast} onWalletSync={(w) => { if (typeof w.diamonds === 'number') setDiamonds(w.diamonds); if (typeof w.coins === 'number') setCoinsOverride(w.coins); }} />
    </div>
  );
}
