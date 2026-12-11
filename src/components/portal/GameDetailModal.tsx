'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { BookOpen, Car, Gamepad2, Image as ImageIcon, Play, X } from 'lucide-react';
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
    status: (String(row.status || 'active') as PortalGameMeta['status']),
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
    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-[#164A52] bg-[#07191C]">
      <img src={thumb} alt={alt} className="h-full w-full object-cover" />
    </div>
  );
}

interface PortalCatalogSectionProps {
  fallbackGames: GameItem[];
  selectedCategory: string;
  searchQuery: string;
  onOpenGame: (game: GameItem) => void;
  onOpenDetail: (meta: PortalGameMeta) => void;
}

export function PortalCatalogSection({
  fallbackGames,
  selectedCategory,
  searchQuery,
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
          if (alive) {
            setRemoteGames(sorted.map((r) => mapRowToMeta(r as Record<string, unknown>)));
            setLoaded(true);
          }
          return;
        }
      } catch {
        // Lanjut ke fallback API route
      }

      try {
        const res = await fetch('/api/portal-games', { cache: 'no-store' });
        const json = (await res.json()) as { games?: PortalGameMeta[] };
        if (alive && Array.isArray(json?.games) && json.games.length > 0) {
          setRemoteGames(json.games);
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
  }, []);

  const visibleEntries =
    loaded && remoteGames.length > 0
      ? remoteGames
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
        <h2 className="text-sm font-bold text-zinc-200">Katalog NalarPlay</h2>
        <span className="text-xs text-zinc-400">{visibleEntries.length} judul</span>
      </div>

      {visibleEntries.map(({ item: game, meta }) => {
        const isReady = game.status === 'published';
        const fallbackIcon = (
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
        );

        return (
          <div
            key={game.slug}
            onClick={() => onOpenGame(game)}
            className="group cursor-pointer rounded-2xl border border-[#13464E] bg-[#0B2529]/80 p-4 transition hover:border-[#64F7B8]/50 hover:bg-[#0B2529]"
          >
            <div className="flex items-start gap-3.5">
              <GameCardThumbnail meta={meta} alt={game.title} fallback={fallbackIcon} />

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
                    {isReady ? 'Rilis' : 'Segera Hadir'}
                  </span>
                </div>
                <p className="mt-0.5 text-xs font-medium text-[#64F7B8]/80">{game.category}</p>
                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-zinc-300">
                  {game.description}
                </p>
              </div>
            </div>

            <div className="mt-3.5 flex items-center justify-end gap-2 border-t border-[#13464E]/80 pt-3">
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
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-3 sm:items-center">
      <div className="max-h-[88vh] w-full max-w-[460px] overflow-y-auto rounded-2xl border border-[#164A52] bg-[#0B2327] text-white">
        {coverUrl ? (
          <div className="relative h-44 w-full overflow-hidden bg-[#07191C]">
            <img src={coverUrl} alt={game.title} className="h-full w-full object-cover" />
            <button
              onClick={onClose}
              className="absolute right-3 top-3 rounded-xl bg-black/65 p-2 text-white backdrop-blur"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between border-b border-[#164A52] px-4 py-3">
            <span className="text-xs font-extrabold text-[#64F7B8]">Panduan & Info Simulasi</span>
            <button onClick={onClose} className="rounded-lg bg-[#11373F] p-1.5 text-zinc-300">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="space-y-4 p-4">
          <div>
            <h3 className="text-base font-black text-white">{game.title}</h3>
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
                    className="h-32 w-52 shrink-0 rounded-xl border border-[#164A52] object-cover"
                  />
                ))}
              </div>
            </div>
          )}

          {game.how_to_play.length > 0 && (
            <div className="rounded-xl bg-[#07191C] p-3 ring-1 ring-[#164A52]">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#64F7B8]">
                <BookOpen className="h-3.5 w-3.5" />
                <span>Cara Bermain</span>
              </div>
              <ol className="mt-2 space-y-1.5 text-xs text-zinc-300">
                {game.how_to_play.map((step, idx) => (
                  <li key={idx} className="flex gap-2">
                    <span className="font-black text-[#64F7B8]">{idx + 1}.</span>
                    <span>{step}</span>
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
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#64F7B8] py-3 text-xs font-black text-[#07191C]"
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
