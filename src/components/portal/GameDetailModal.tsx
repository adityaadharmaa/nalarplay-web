'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { BookOpen, Car, Gamepad2, Heart, Image as ImageIcon, Play, Rocket, Sparkles, X , Wifi } from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabaseBrowser';
import type { GameItem } from '@/types/portal';

const FALLBACK_SUPABASE_URL = 'https://srsbjqlgnyzotmllxohp.supabase.co';

export interface PortalGameMeta {
  slug: string;
  title: string;
  tagline?: string;
  category?: string;
  description: string;
  how_to_play: string[];
  thumbnail_url?: string;
  banner_url?: string;
  screenshots: string[];
  status: 'active' | 'maintenance' | 'coming_soon';
}

export function resolveGameAssetUrl(raw?: string): string {
  if (!raw) return '';
  if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL || FALLBACK_SUPABASE_URL).replace(/\/$/, '');
  return `${base}/storage/v1/object/public/game-assets/${raw.replace(/^\//, '')}`;
}

function mapRowToMeta(row: Record<string, unknown>): PortalGameMeta {
  const rawHow = Array.isArray(row.how_to_play) ? row.how_to_play : [];
  const rawShots = Array.isArray(row.screenshots) ? row.screenshots : [];
  return {
    slug: String(row.slug || '').trim().toLowerCase(),
    title: String(row.title || ''),
    tagline: String(row.tagline || ''),
    category: String(row.category || ''),
    description: String(row.description || ''),
    how_to_play: rawHow.map(String).filter(Boolean),
    thumbnail_url: resolveGameAssetUrl(String(row.thumbnail_url || '')),
    banner_url: resolveGameAssetUrl(String(row.banner_url || '')),
    screenshots: rawShots.map((s) => resolveGameAssetUrl(String(s || ''))).filter(Boolean),
    status: String(row.status || 'active') as PortalGameMeta['status'],
  };
}

export function GameCardThumbnail({
  meta,
  alt,
  fallback,
}: {
  meta?: PortalGameMeta;
  alt: string;
  fallback: ReactNode;
}) {
  const thumb = resolveGameAssetUrl(meta?.thumbnail_url);
  if (!thumb) return <>{fallback}</>;
  return (
    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-[#246672] bg-[#06181B] shadow-[0_6px_18px_rgba(0,0,0,0.4)]">
      <img src={thumb} alt={alt} className="h-full w-full object-cover" />
    </div>
  );
}

interface PortalCatalogSectionProps {
  fallbackGames: GameItem[];
  selectedCategory: string;
  searchQuery: string;
  favorites?: string[];
  onToggleFavorite?: (slug: string) => void;
  onGamesLoaded?: (games: PortalGameMeta[]) => void;
  onOpenGame: (game: GameItem) => void;
  onOpenDetail: (meta: PortalGameMeta) => void;
}

export function PortalCatalogSection({
  fallbackGames,
  selectedCategory,
  searchQuery,
  favorites = [],
  onToggleFavorite,
  onGamesLoaded,
  onOpenGame,
  onOpenDetail,
}: PortalCatalogSectionProps) {
  const [remoteGames, setRemoteGames] = useState<PortalGameMeta[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;

    const loadCatalog = async () => {
      try {
        const sb = getSupabaseBrowser();
        const { data, error } = await sb.from('portal_games').select('*');
        if (!error && Array.isArray(data) && data.length > 0) {
          const sorted = [...data].sort(
            (a, b) => Number(a?.sort_order ?? 0) - Number(b?.sort_order ?? 0)
          );
          const mapped = sorted.map((r) => mapRowToMeta(r as Record<string, unknown>));
          if (alive) {
            setRemoteGames(mapped);
            setLoaded(true);
            onGamesLoaded?.(mapped);
          }
          return;
        }
      } catch {
        // Fallback ke API route
      }

      try {
        const res = await fetch('/api/portal-games', { cache: 'no-store' });
        const json = (await res.json()) as { games?: PortalGameMeta[] };
        if (alive && Array.isArray(json?.games) && json.games.length > 0) {
          setRemoteGames(json.games);
          onGamesLoaded?.(json.games);
        }
      } catch {
        // Abaikan
      } finally {
        if (alive) setLoaded(true);
      }
    };

    void loadCatalog();
    return () => {
      alive = false;
    };
  }, [onGamesLoaded]);

  const extraPublishedMetas: PortalGameMeta[] = fallbackGames
    .filter(
      (fg) =>
        fg.status === 'published' &&
        (fg.review_status ?? 'approved') === 'approved' &&
        !remoteGames.some((rg) => rg.slug === fg.slug)
    )
    .map((fg) => ({
      slug: fg.slug,
      title: fg.title,
      tagline: fg.tagline || '',
      category: fg.category,
      description: fg.description,
      how_to_play: ['Mainkan langsung di portal NalarPlay dan kumpulkan Koin!'],
      thumbnail_url: resolveGameAssetUrl(fg.thumbnail_url || ''),
      screenshots: [],
      status: 'active',
    }));

  const NALAR_SPACE_BUILTIN_META: PortalGameMeta = {
  slug: 'nalar-space',
  title: 'NalarSpace: Orbital Agency',
  tagline: 'Rakit roketmu dari lapisan awan hingga menjelajah planet Mars & Titan!',
  category: 'Simulasi Luar Angkasa',
  description:
    'Bangun agensi antariksa dari nol! Rakit komponen roket sesuai level, selesaikan kontrak peluncuran satelit & misi astronot, teliti teknologi propulsi di Research Lab, dan taklukkan tata surya.',
  how_to_play: [
    'Masuk ke tab Hangar untuk merakit Nose Cone, Stage-2, Tangki, Mesin, dan Booster sesuai Level Agensi.',
    'Ambil Kontrak Satelit atau Misi Astronot di tab Kontrak lalu luncurkan roket di Launchpad.',
    'Tekan Deploy Satelit saat mencapai ketinggian orbit target, atau kembalikan kapsul astronot dengan selamat.',
    'Gunakan dana kontrak untuk Riset teknologi baru dan membuka roket antarplanet hingga Level 10 MAX!',
  ],
  screenshots: [],
  status: 'active',
};

const JURAGAN_ISP_BUILTIN_META: PortalGameMeta = {
  slug: 'juragan-isp',
  title: 'Juragan ISP: Fiber Tycoon 3D',
  tagline: 'Bangun jaringan RT/RW Net & fiber optik dari tiang ODP hingga router pelanggan!',
  category: 'Simulasi Bisnis',
  description:
    'Rintis bisnis penyedia layanan internet rumahan dari nol! Tarik kabel dropcore antar tiang listrik 3D, ukur redaman optik pakai OPM & fusion splicer, krimping kabel LAN T568B, konfigurasi PPPoE/Queue di Mini-Winbox MikroTik, dan hadapi beban jam sibuk.',
  how_to_play: [
    'Beri nama perusahaan ISP dan pilih warna brand untuk memulai dengan modal awal Rp 2.500.000.',
    'Pilih calon pelanggan di tab Tiket & Pelanggan, ketuk Tarik kabel, lalu pilih tiang ODP terbuka dan rumah pelanggan (tinggi minimal 4,5 m).',
    'Periksa redaman optik di OPM (lakukan Fusion Splicing jika redaman buruk < -24,5 dBm).',
    'Selesaikan krimping kabel LAN standar T568B dan konfigurasi PPPoE, Simple Queue, serta Channel Wi-Fi di Mini-Winbox agar pelanggan aktif.',
  ],
  screenshots: [],
  status: 'active',
};

const baseMerged: PortalGameMeta[] = [...remoteGames, ...extraPublishedMetas];
  const withNalarSpace: PortalGameMeta[] = baseMerged.some((g) => g.slug === 'nalar-space')
    ? baseMerged
    : [...baseMerged, NALAR_SPACE_BUILTIN_META];
  const mergedRemoteGames: PortalGameMeta[] = withNalarSpace.some((g) => g.slug === 'juragan-isp')
    ? withNalarSpace
    : [...withNalarSpace, JURAGAN_ISP_BUILTIN_META];

  const visibleEntries =
    loaded && mergedRemoteGames.length > 0
      ? mergedRemoteGames
          .map((rg) => {
            const base = fallbackGames.find((f) => f.slug === rg.slug);
            const item = {
              ...(base || {}),
              id: base?.id || rg.slug,
              slug: rg.slug,
              title: rg.title || base?.title || rg.slug,
              category: rg.category || base?.category || 'Simulasi Bisnis',
              description: rg.description || base?.description || '',
              status: (rg.status === 'active' ? 'published' : 'coming_soon') as GameItem['status'],
            } as GameItem;
            return { item, meta: rg };
          })
          .filter(({ item }) => {
            const matchCat = selectedCategory === 'Semua' || item.category === selectedCategory;
            const q = searchQuery.trim().toLowerCase();
            const matchQ =
              !q ||
              item.title.toLowerCase().includes(q) ||
              item.description.toLowerCase().includes(q);
            return matchCat && matchQ;
          })
      : fallbackGames.map((item) => ({ item, meta: undefined as PortalGameMeta | undefined }));

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#64F7B8]" />
          <h2 className="text-sm font-extrabold tracking-wide text-white">Katalog Simulasi</h2>
        </div>
        <span className="rounded-full bg-[#0C2B30] px-2.5 py-0.5 text-[11px] font-bold text-[#64F7B8] ring-1 ring-[#1B525C]">
          {visibleEntries.length} judul aktif
        </span>
      </div>

      {visibleEntries.map(({ item: game, meta }) => {
        const isReady = game.status === 'published';
        const isFav = favorites.includes(game.slug);
        const fallbackIcon = (
          <div
            className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl ${
              isReady
                ? 'bg-gradient-to-br from-[#64F7B8] to-[#178577] text-[#05181B]'
                : 'bg-[#0F3137] text-zinc-400'
            }`}
          >
            {game.slug === 'juragan-ojol' ? (
              <Car className="h-7 w-7" />
            ) : game.slug === 'nalar-space' ? (
              <Rocket className="h-7 w-7" />
            ) : game.slug === 'juragan-isp' ? (
              <Wifi className="h-7 w-7" />
            ) : (
              <Gamepad2 className="h-7 w-7" />
            )}
          </div>
        );

        return (
          <div
            key={game.slug}
            onClick={() => onOpenGame(game)}
            className="group relative cursor-pointer overflow-hidden rounded-3xl border border-[#1B525C]/90 bg-gradient-to-br from-[#0D2B30]/95 via-[#091F23]/95 to-[#061518]/95 p-4 shadow-[0_10px_28px_rgba(0,0,0,0.4)] transition hover:border-[#64F7B8]/60"
          >
            <div className="flex items-start gap-3.5">
              <GameCardThumbnail meta={meta} alt={game.title} fallback={fallbackIcon} />

              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="inline-block rounded-md bg-[#64F7B8]/10 px-2 py-0.5 text-[10px] font-bold text-[#64F7B8]">
                      {game.category}
                    </span>
                    <h3 className="mt-1 truncate text-base font-black text-white">{game.title}</h3>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {onToggleFavorite && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(game.slug);
                        }}
                        aria-label="Simpan ke Koleksi"
                        className={`rounded-xl p-2 transition ${
                          isFav
                            ? 'bg-rose-500/20 text-rose-400 ring-1 ring-rose-400/40'
                            : 'bg-[#0F2E34] text-zinc-400 hover:text-white'
                        }`}
                      >
                        <Heart className={`h-3.5 w-3.5 ${isFav ? 'fill-current' : ''}`} />
                      </button>
                    )}
                    <span
                      className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider ${
                        isReady
                          ? 'bg-emerald-400/15 text-[#64F7B8] ring-1 ring-[#64F7B8]/35'
                          : 'bg-[#103338] text-zinc-400'
                      }`}
                    >
                      {isReady ? 'Rilis' : 'Segera'}
                    </span>
                  </div>
                </div>

                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-zinc-300">
                  {game.description}
                </p>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[#16444D]/80 pt-3">
              <span className="text-[11px] font-semibold text-zinc-400">
                {meta?.how_to_play?.length
                  ? `${meta.how_to_play.length} langkah panduan`
                  : 'Simulasi instan browser'}
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenDetail(
                      meta || {
                        slug: game.slug,
                        title: game.title,
                        description: game.description,
                        how_to_play: [],
                        screenshots: [],
                        status: isReady ? 'active' : 'coming_soon',
                      }
                    );
                  }}
                  className="rounded-xl bg-[#10343B] px-3.5 py-2 text-xs font-extrabold text-[#64F7B8] ring-1 ring-[#64F7B8]/30 transition hover:bg-[#15424B]"
                >
                  Cara Main
                </button>
                {isReady && (
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#64F7B8] to-[#34D399] px-4 py-2 text-xs font-black text-[#05181B] shadow-[0_0_16px_rgba(100,247,184,0.3)] transition group-hover:brightness-105">
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Mainkan</span>
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })}
    
      <a
        href="/developer"
        className="mt-3 flex items-center justify-between rounded-2xl border border-[#1B535D] bg-gradient-to-r from-[#071D21] to-[#0B2E35] p-3.5 text-xs transition hover:border-[#64F7B8]/60"
      >
        <div>
          <div className="font-black text-white">Punya Game 2D atau 3D WebGL?</div>
          <div className="mt-0.5 text-[11px] text-zinc-400">
            Unggah build .zip kamu via NalarPlay Developer Studio
          </div>
        </div>
        <span className="shrink-0 rounded-xl bg-[#64F7B8]/15 px-3 py-1.5 text-[11px] font-black text-[#64F7B8]">
          Upload →
        </span>
      </a>
    </section>
  );
}

interface GameDetailModalProps {
  game: PortalGameMeta | null;
  onClose: () => void;
  onPlay: (slug: string) => void;
}

export function GameDetailModal({ game, onClose, onPlay }: GameDetailModalProps) {
  if (!game) return null;

  const coverUrl = resolveGameAssetUrl(game.banner_url || game.thumbnail_url);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-3 backdrop-blur-sm sm:items-center">
      <div className="max-h-[88vh] w-full max-w-[460px] overflow-y-auto rounded-3xl border border-[#1E5964] bg-[#081E22] text-white shadow-2xl">
        {coverUrl ? (
          <div className="relative h-44 w-full overflow-hidden bg-[#051417]">
            <img src={coverUrl} alt={game.title} className="h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#081E22] via-transparent to-black/30" />
            <button
              onClick={onClose}
              className="absolute right-3 top-3 rounded-xl bg-black/65 p-2 text-white backdrop-blur"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between border-b border-[#164A52] px-4 py-3.5">
            <span className="text-xs font-extrabold text-[#64F7B8]">Panduan & Info Simulasi</span>
            <button onClick={onClose} className="rounded-lg bg-[#11373F] p-1.5 text-zinc-300">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="space-y-4 p-4">
          <div>
            <h3 className="text-lg font-black text-white">{game.title}</h3>
            {game.tagline && <p className="mt-0.5 text-xs font-bold text-[#64F7B8]">{game.tagline}</p>}
            <p className="mt-2 text-xs leading-relaxed text-zinc-300">{game.description}</p>
          </div>

          {game.screenshots.length > 0 && (
            <div>
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
                <ImageIcon className="h-3.5 w-3.5 text-sky-300" />
                <span>Screenshot Gameplay</span>
              </div>
              <div className="mt-2 flex gap-2.5 overflow-x-auto pb-1">
                {game.screenshots.map((src, i) => (
                  <img
                    key={src + i}
                    src={resolveGameAssetUrl(src)}
                    alt={`Screenshot ${i + 1}`}
                    className="h-32 w-52 shrink-0 rounded-2xl border border-[#1E5964] object-cover"
                  />
                ))}
              </div>
            </div>
          )}

          {game.how_to_play.length > 0 && (
            <div className="rounded-2xl border border-[#184B54] bg-[#061619] p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#64F7B8]">
                <BookOpen className="h-3.5 w-3.5" />
                <span>Cara Bermain</span>
              </div>
              <ol className="mt-2.5 space-y-2 text-xs text-zinc-300">
                {game.how_to_play.map((step, idx) => (
                  <li key={idx} className="flex gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#64F7B8]/15 text-[11px] font-black text-[#64F7B8]">
                      {idx + 1}
                    </span>
                    <span className="pt-0.5 leading-relaxed">{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {game.status === 'active' && (
            <button
              onClick={() => {
                onClose();
                onPlay(game.slug);
              }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#64F7B8] to-[#34D399] py-3.5 text-xs font-black text-[#05181B] shadow-[0_0_20px_rgba(100,247,184,0.3)]"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Buka Simulasi</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
