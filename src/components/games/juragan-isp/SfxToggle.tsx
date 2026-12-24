'use client';

import { useSyncExternalStore } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { isSfxMuted, subscribeSfxMuted, toggleSfxMuted } from '@/lib/juraganSfx';

export default function SfxToggle() {
  const muted = useSyncExternalStore(subscribeSfxMuted, isSfxMuted, () => false);
  const Icon = muted ? VolumeX : Volume2;

  return (
    <button
      type="button"
      onClick={() => toggleSfxMuted()}
      aria-label={muted ? 'Nyalakan suara' : 'Matikan suara'}
      aria-pressed={muted}
      className="fixed right-3 top-16 z-[60] flex h-9 w-9 items-center justify-center rounded-full border border-[#64F7B8]/40 bg-[#051214]/90 text-[#64F7B8] active:scale-95"
    >
      <Icon size={18} />
    </button>
  );
}
