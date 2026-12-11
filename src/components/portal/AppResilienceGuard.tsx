'use client';

import { useEffect } from 'react';

export function AppResilienceGuard() {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Bersihkan Service Worker lama agar PWA tidak menyajikan chunk JS kedaluwarsa setelah deploy
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker
        .getRegistrations()
        .then((regs) => {
          for (const reg of regs) {
            void reg.unregister();
          }
        })
        .catch(() => {});
    }

    const handleChunkFailure = (rawMsg: string) => {
      if (
        rawMsg.includes('ChunkLoadError') ||
        rawMsg.includes('Loading chunk') ||
        rawMsg.includes('Failed to fetch dynamically imported module')
      ) {
        const key = 'nalarplay_auto_reload_once';
        if (!window.sessionStorage.getItem(key)) {
          window.sessionStorage.setItem(key, '1');
          window.location.reload();
        }
      }
    };

    const onError = (ev: ErrorEvent) => handleChunkFailure(String(ev.message || ''));
    const onRejection = (ev: PromiseRejectionEvent) =>
      handleChunkFailure(String((ev.reason as { message?: string })?.message || ev.reason || ''));

    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);

    const clearFlagTimer = window.setTimeout(() => {
      window.sessionStorage.removeItem('nalarplay_auto_reload_once');
      window.sessionStorage.removeItem('nalarplay_chunk_retry');
    }, 12000);

    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
      window.clearTimeout(clearFlagTimer);
    };
  }, []);

  return null;
}
