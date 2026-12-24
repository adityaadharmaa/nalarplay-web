'use client';

import { useEffect } from 'react';

function reloadPreservingGame() {
  if (typeof window === 'undefined') return;
  const savedSlug = window.localStorage.getItem('nalarplay_persist_game');
  if (savedSlug) {
    const url = new URL(window.location.href);
    url.searchParams.set('game', savedSlug);
    window.location.replace(url.toString());
    return;
  }
  reloadPreservingGame();
}

export default function GlobalPortalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    const msg = String(error?.message || '');
    const isChunkErr =
      msg.includes('ChunkLoadError') ||
      msg.includes('Loading chunk') ||
      msg.includes('Failed to fetch dynamically imported module');

    if (isChunkErr && typeof window !== 'undefined') {
      const retried = window.sessionStorage.getItem('nalarplay_chunk_retry');
      if (!retried) {
        window.sessionStorage.setItem('nalarplay_chunk_retry', '1');
        reloadPreservingGame();
      }
    }
  }, [error]);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#041012] p-6 text-center text-white">
      <div className="w-full max-w-[380px] rounded-3xl border border-[#1E5964] bg-[#081E22] p-5 shadow-2xl">
        <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#64F7B8]">
          Sinkronisasi Versi Baru
        </p>
        <h2 className="mt-1 text-base font-black text-white">
          Pembaruan NalarPlay Tersedia
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
          Aplikasi baru saja diperbarui. Muat ulang halaman untuk menyegarkan modul terbaru.
        </p>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') {
                window.sessionStorage.removeItem('nalarplay_chunk_retry');
                reloadPreservingGame();
              } else {
                reset();
              }
            }}
            className="flex-1 rounded-xl bg-gradient-to-r from-[#64F7B8] to-[#34D399] py-2.5 text-xs font-black text-[#05181B]"
          >
            Muat Ulang Sekarang
          </button>
        </div>
      </div>
    </div>
  );
}
