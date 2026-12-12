'use client';

import React from 'react';
import { AlertCircle, CheckCircle2, Crown, Sparkles, X } from 'lucide-react';

export interface NalarPlayNoticeState {
  title: string;
  message: string;
  variant?: 'info' | 'success' | 'error' | 'vip';
  badge?: string;
  highlightText?: string;
  buttonLabel?: string;
  reloadOnClose?: boolean;
}

interface NalarPlayNoticeModalProps {
  notice: NalarPlayNoticeState | null;
  onClose: () => void;
}

export default function NalarPlayNoticeModal({ notice, onClose }: NalarPlayNoticeModalProps) {
  if (!notice) return null;

  const variant = notice.variant || 'info';
  const isError = variant === 'error';
  const isVip = variant === 'vip';
  const isSuccess = variant === 'success';

  const borderClass = isError
    ? 'border-rose-500/40'
    : isVip
      ? 'border-amber-400/40'
      : 'border-[#64F7B8]/40';

  const iconWrapClass = isError
    ? 'border-rose-500/30 bg-rose-500/15 text-rose-400'
    : isVip
      ? 'border-amber-400/30 bg-amber-400/15 text-amber-300'
      : 'border-[#64F7B8]/30 bg-[#64F7B8]/15 text-[#64F7B8]';

  const badgeClass = isError
    ? 'bg-rose-500/15 text-rose-300'
    : isVip
      ? 'bg-amber-400/15 text-amber-300'
      : 'bg-[#64F7B8]/15 text-[#64F7B8]';

  const defaultBadge = isError
    ? 'Perhatian Sistem'
    : isVip
      ? 'Membership Eksklusif'
      : isSuccess
        ? 'Berhasil'
        : 'Info NalarPlay';

  const handleDismiss = () => {
    const shouldReload = Boolean(notice.reloadOnClose);
    onClose();
    if (shouldReload) {
      window.location.reload();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-[#040E10]/85 p-5 backdrop-blur-sm"
      onClick={handleDismiss}
    >
      <div
        className={`relative w-full max-w-sm rounded-3xl border ${borderClass} bg-[#08191C] p-6 text-center text-white shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Tutup"
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full border border-[#174A52] bg-[#051214] text-zinc-400 transition hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border ${iconWrapClass}`}>
          {isError ? (
            <AlertCircle className="h-7 w-7" />
          ) : isVip ? (
            <Crown className="h-7 w-7" />
          ) : isSuccess ? (
            <CheckCircle2 className="h-7 w-7" />
          ) : (
            <Sparkles className="h-7 w-7" />
          )}
        </div>

        <span
          className={`mt-3 inline-flex items-center gap-1 rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-widest ${badgeClass}`}
        >
          {notice.badge || defaultBadge}
        </span>

        <h3 className="mt-2 text-lg font-black text-white">{notice.title}</h3>

        <p className="mt-2 text-xs leading-relaxed text-zinc-300">{notice.message}</p>

        {notice.highlightText && (
          <div className="mt-4 rounded-2xl border border-[#174A52] bg-[#051214] px-3.5 py-2.5 text-[11px] text-zinc-200">
            {notice.highlightText}
          </div>
        )}

        <button
          type="button"
          onClick={handleDismiss}
          className={`mt-5 w-full rounded-2xl py-3 text-xs font-black transition hover:brightness-105 active:scale-95 ${
            isError ? 'bg-rose-500 text-white' : 'bg-[#64F7B8] text-[#041417]'
          }`}
        >
          {notice.buttonLabel || 'Mengerti'}
        </button>
      </div>
    </div>
  );
}
