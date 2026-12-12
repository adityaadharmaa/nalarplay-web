'use client';

import React, { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type { ConfirmDialogState } from './adminTypes';

interface AdminConfirmModalProps {
  dialog: ConfirmDialogState | null;
  onClose: () => void;
}

export default function AdminConfirmModal({ dialog, onClose }: AdminConfirmModalProps) {
  const [busy, setBusy] = useState(false);

  if (!dialog || !dialog.open) return null;

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await dialog.onConfirm();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const isDanger = dialog.variant !== 'primary';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-2xl border border-[#1B525C] bg-[#07191C] p-4 text-white shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                isDanger ? 'bg-rose-500/15 text-rose-400' : 'bg-[#64F7B8]/15 text-[#64F7B8]'
              }`}
            >
              <AlertTriangle className="h-4 w-4" />
            </div>
            <h3 className="text-sm font-black text-white">{dialog.title}</h3>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-lg bg-[#0D3036] p-1.5 text-zinc-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-zinc-300">{dialog.message}</p>

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="flex-1 rounded-xl border border-[#1B525C] bg-[#0A252A] py-2 text-xs font-bold text-zinc-300"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleConfirm()}
            className={`flex-1 rounded-xl py-2 text-xs font-black transition disabled:opacity-50 ${
              isDanger ? 'bg-rose-500 text-white' : 'bg-[#64F7B8] text-[#05181B]'
            }`}
          >
            {busy ? 'Memproses...' : dialog.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
