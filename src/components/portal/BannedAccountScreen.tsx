'use client';

import React, { useState } from 'react';
import { LogOut, ShieldBan } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { setCachedProfileMedia } from '@/lib/profileMediaUpload';

interface BannedAccountScreenProps {
  email?: string | null;
  userId?: string | null;
}

export function clearUserLocalSessionData() {
  if (typeof window === 'undefined') return;
  try {
    setCachedProfileMedia({ displayName: '', avatarUrl: '', bannerUrl: '' });
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (
        k &&
        (k === 'nalarplay_diamonds' ||
          k === 'nalarplay_favorites' ||
          k === 'nalarplay_persist_game' ||
          k === 'nalarplay_ojol_local_backup' ||
          k.startsWith('nalarplay_local_notifications') ||
          k.startsWith('nalarplay_read_notif_ids'))
      ) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // Abaikan error storage
  }
}

export default function BannedAccountScreen({ email, userId }: BannedAccountScreenProps) {
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await supabase.auth.signOut();
    } catch {
      // Tetap lanjutkan pembersihan sesi lokal
    } finally {
      clearUserLocalSessionData();
      window.location.reload();
    }
  };

  return (
    <div className="fixed inset-0 z-[999] flex items-center justify-center bg-[#040E10] p-5 text-white">
      <div className="w-full max-w-sm rounded-3xl border border-rose-500/40 bg-[#08191C] p-6 text-center shadow-2xl">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400">
          <ShieldBan className="h-7 w-7" />
        </div>

        <span className="mt-4 inline-block rounded-full bg-rose-500/15 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-rose-300">
          Akses Akun Dibekukan
        </span>

        <h2 className="mt-2 text-lg font-black text-white">Akun NalarPlay Diblokir</h2>

        <p className="mt-2 text-xs leading-relaxed text-zinc-400">
          Akun ini telah dinonaktifkan oleh Administrator NalarPlay karena pelanggaran ketentuan layanan atau aktivitas tidak wajar.
        </p>

        <div className="mt-4 rounded-2xl border border-[#174A52] bg-[#051214] px-3.5 py-2.5 text-[11px] text-zinc-300">
          <div className="font-bold text-white">{email || 'Sesi Tamu'}</div>
          {userId && <div className="mt-0.5 font-mono text-[10px] text-zinc-500">ID: {userId.slice(0, 12)}...</div>}
        </div>

        <button
          type="button"
          disabled={signingOut}
          onClick={() => void handleSignOut()}
          className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-rose-500 py-3 text-xs font-black text-white transition hover:bg-rose-600 active:scale-95 disabled:opacity-60"
        >
          <LogOut className="h-4 w-4" />
          {signingOut ? 'Mengalihkan Sesi...' : 'Keluar / Ganti Akun Google'}
        </button>
      </div>
    </div>
  );
}
