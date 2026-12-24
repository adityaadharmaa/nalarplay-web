'use client';

import { useSyncExternalStore } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { isSfxMuted, subscribeSfxMuted, toggleSfxMuted, unlockSfx } from '@/lib/juraganSfx';

export default function SfxToggle() {
  const muted = useSyncExternalStore(subscribeSfxMuted, isSfxMuted, () => false);
  const Icon = muted ? VolumeX : Volume2;

  return (
    <button
      type="button"
      onClick={() => {
        unlockSfx();
        toggleSfxMuted();
      }}
      aria-label={muted ? 'Nyalakan suara' : 'Matikan suara'}
      aria-pressed={muted}
      title={muted ? 'Suara Mati' : 'Suara Aktif'}
      className="fixed right-3 top-[158px] z-30 flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#0B1E22] bg-white/95 text-[#0B1E22] shadow-[0_3px_0_#0B1E22] active:translate-y-0.5 active:shadow-[0_1px_0_#0B1E22]"
    >
      <Icon size={17} />
    </button>
  );
}
