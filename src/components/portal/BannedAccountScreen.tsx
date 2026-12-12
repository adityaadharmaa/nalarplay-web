'use client';

import React from 'react';
import { LogOut, ShieldBan } from 'lucide-react';
import { supabase } from '@/lib/supabase';

interface BannedAccountScreenProps {
  email?: string | null;
  userId?: string | null;
}

export default function BannedAccountScreen({ email, userId }: BannedAccountScreenProps) {
  const handleSignOut = async () => {
    await supabase.auth.signOut();
    window.location.reload();
  };

  return (
    <div className="fixed inset-0 z-[999] flex items-center justify-center bg-[#040E10]/95 p-5 text-white backdrop-blur-md">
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
          onClick={() => void handleSignOut()}
          className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-rose-500 py-3 text-xs font-black text-white transition hover:bg-rose-600 active:scale-95"
        >
          <LogOut className="h-4 w-4" />
          Keluar / Ganti Akun Google
        </button>
      </div>
    </div>
  );
}
