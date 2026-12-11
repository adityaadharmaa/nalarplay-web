'use client';

import type { ReactNode } from 'react';
import { BookOpen, Image as ImageIcon, Play, X } from 'lucide-react';

const FALLBACK_SUPABASE_URL = 'https://srsbjqlgnyzotmllxohp.supabase.co';

export interface PortalGameMeta {
  slug: string;
  title: string;
  tagline?: string;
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
