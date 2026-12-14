'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Code2,
  ExternalLink,
  Rocket,
  Send,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { getSupabaseBrowser } from '@/lib/supabaseBrowser';

export interface DeveloperApplicationRecord {
  id: string;
  studioName: string;
  portfolioUrl?: string | null;
  gameConcept: string;
  contactInfo: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string | null;
  createdAt?: string;
  reviewedAt?: string | null;
}

export interface DeveloperStatusPayload {
  role: string;
  isAdmin: boolean;
  application: DeveloperApplicationRecord | null;
}

let devStatusCache: {
  userId: string;
  data: DeveloperStatusPayload;
  fetchedAt: number;
} | null = null;

export function invalidateDeveloperStatusCache() {
  devStatusCache = null;
}

export async function fetchDeveloperStatus(
  force = false
): Promise<DeveloperStatusPayload | null> {
  if (typeof window === 'undefined') return null;

  const sb = getSupabaseBrowser();
  const {
    data: { session },
  } = await sb.auth.getSession();

  const uid = session?.user?.id || '';
  if (!uid || session?.user?.is_anonymous) {
    return null;
  }

  const now = Date.now();
  if (
    !force &&
    devStatusCache &&
    devStatusCache.userId === uid &&
    now - devStatusCache.fetchedAt < 60_000
  ) {
    return devStatusCache.data;
  }

  const res = await apiFetch<{
    ok: boolean;
    role?: string;
    isAdmin?: boolean;
    application?: DeveloperApplicationRecord | null;
  }>('/api/developer/application', { cache: 'no-store' });

  const normalized: DeveloperStatusPayload = {
    role: String(res?.role || 'player'),
    isAdmin: Boolean(res?.isAdmin),
    application: res?.application || null,
  };

  devStatusCache = {
    userId: uid,
    data: normalized,
    fetchedAt: Date.now(),
  };

  return normalized;
}

interface DeveloperApplyModalProps {
  open: boolean;
  onClose: () => void;
  isGoogleLinked: boolean;
  initialStudioName?: string;
  showToast: (msg: string) => void;
  onStatusUpdated?: (status: DeveloperStatusPayload) => void;
}

export function DeveloperApplyModal({
  open,
  onClose,
  isGoogleLinked,
  initialStudioName = '',
  showToast,
  onStatusUpdated,
}: DeveloperApplyModalProps) {
  const [loading, setLoading] = useState(true);
  const [statusData, setStatusData] = useState<DeveloperStatusPayload | null>(null);
  const [studioName, setStudioName] = useState(initialStudioName);
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [gameConcept, setGameConcept] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadStatus = useCallback(
    async (force = false) => {
      if (!isGoogleLinked) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const res = await fetchDeveloperStatus(force);
        setStatusData(res);
        if (res?.application) {
          setStudioName((prev) => prev || res.application?.studioName || '');
          setPortfolioUrl((prev) => prev || res.application?.portfolioUrl || '');
          setContactInfo((prev) => prev || res.application?.contactInfo || '');
        }
      } catch {
        // Abaikan error sementara
      } finally {
        setLoading(false);
      }
    },
    [isGoogleLinked]
  );

  useEffect(() => {
    if (open) {
      setErrorMsg(null);
      void loadStatus(false);
    }
  }, [open, loadStatus]);

  if (!open) return null;

  const isApprovedDeveloper =
    statusData?.role === 'developer' || Boolean(statusData?.isAdmin);
  const app = statusData?.application || null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);

    if (studioName.trim().length < 3) {
      setErrorMsg('Nama Studio / Kreator minimal 3 karakter.');
      return;
    }
    if (gameConcept.trim().length < 15) {
      setErrorMsg('Jelaskan konsep game minimal 15 karakter.');
      return;
    }
    if (contactInfo.trim().length < 5) {
      setErrorMsg('Isi kontak WhatsApp / Discord / Email aktif minimal 5 karakter.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        application?: DeveloperApplicationRecord;
      }>('/api/developer/apply', {
        method: 'POST',
        body: JSON.stringify({
          studioName: studioName.trim(),
          portfolioUrl: portfolioUrl.trim() || undefined,
          gameConcept: gameConcept.trim(),
          contactInfo: contactInfo.trim(),
        }),
      });

      invalidateDeveloperStatusCache();
      const nextStatus: DeveloperStatusPayload = {
        role: statusData?.role || 'player',
        isAdmin: Boolean(statusData?.isAdmin),
        application: res?.application || {
          id: 'pending-local',
          studioName: studioName.trim(),
          portfolioUrl: portfolioUrl.trim() || null,
          gameConcept: gameConcept.trim(),
          contactInfo: contactInfo.trim(),
          status: 'pending',
        },
      };

      setStatusData(nextStatus);
      if (onStatusUpdated) onStatusUpdated(nextStatus);
      showToast('Pengajuan Developer berhasil dikirim! Menunggu verifikasi Admin.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengirim pengajuan developer.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-4 backdrop-blur-sm sm:items-center">
      <div className="max-h-[88dvh] w-full max-w-[440px] overflow-y-auto rounded-3xl border border-[#1E5964] bg-[#071D21] p-4 text-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#16454E] pb-3">
          <div className="flex items-center gap-2">
            <Code2 className="h-4 w-4 text-[#64F7B8]" />
            <h3 className="text-sm font-black text-[#64F7B8]">
              Program Kreator & Developer
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#11373F] p-1.5 text-zinc-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3.5 text-xs">
          {!isGoogleLinked ? (
            <div className="space-y-3 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 text-center">
              <p className="font-bold text-amber-200">Akun Google Diperlukan</p>
              <p className="text-[11px] leading-relaxed text-zinc-300">
                Tautkan akun Google kamu terlebih dahulu pada menu <strong>Akun</strong> di Profil sebelum mendaftar sebagai Developer NalarPlay.
              </p>
            </div>
          ) : loading ? (
            <div className="py-8 text-center text-zinc-400">
              Memeriksa status keanggotaan developer...
            </div>
          ) : isApprovedDeveloper ? (
            <div className="space-y-3 rounded-2xl border border-[#64F7B8]/40 bg-[#64F7B8]/10 p-4 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#64F7B8]/20 text-[#64F7B8]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <span className="rounded-full bg-[#64F7B8]/20 px-2.5 py-0.5 text-[10px] font-black uppercase text-[#64F7B8]">
                  {statusData?.isAdmin ? 'ADMIN & DEVELOPER' : 'DEVELOPER TERVERIFIKASI'}
                </span>
                <h4 className="mt-2 text-sm font-black text-white">
                  Akses Developer Studio Aktif!
                </h4>
                <p className="mt-1 text-[11px] leading-relaxed text-zinc-300">
                  Kamu sudah memiliki izin untuk mengunggah paket build game 2D/3D WebGL dan mengelola rilis game di NalarPlay.
                </p>
              </div>
              <Link
                href="/developer"
                onClick={onClose}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#64F7B8] py-3 text-xs font-black text-[#041417] shadow-lg transition hover:brightness-105"
              >
                <Rocket className="h-4 w-4" />
                <span>Buka Developer Studio</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : app?.status === 'pending' ? (
            <div className="space-y-3 rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300">
                  <Clock className="h-5 w-5" />
                </div>
                <div>
                  <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-black uppercase text-amber-300">
                    MENUNGGU VERIFIKASI ADMIN
                  </span>
                  <h4 className="mt-0.5 text-sm font-black text-white">
                    {app.studioName}
                  </h4>
                </div>
              </div>
              <p className="text-[11px] leading-relaxed text-zinc-300">
                Pengajuan pendaftaran developer kamu sedang ditinjau oleh tim NalarPlay. Setelah disetujui, tombol akses ke <strong>Developer Studio</strong> akan terbuka otomatis di halaman ini.
              </p>
              <div className="rounded-xl border border-[#184B54] bg-[#06171A] p-3 text-[11px] text-zinc-300">
                <div>
                  <span className="text-zinc-400">Kontak:</span>{' '}
                  <strong className="text-white">{app.contactInfo}</strong>
                </div>
                <div className="mt-1">
                  <span className="text-zinc-400">Konsep Game:</span> {app.gameConcept}
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
              {app?.status === 'rejected' && (
                <div className="rounded-2xl border border-rose-400/40 bg-rose-500/10 p-3 text-[11px] text-rose-200">
                  <div className="flex items-center gap-1.5 font-black text-rose-300">
                    <AlertCircle className="h-3.5 w-3.5" />
                    <span>Pengajuan Sebelumnya Ditolak</span>
                  </div>
                  <p className="mt-1 leading-relaxed">
                    Alasan Admin: {app.adminNote || 'Silakan lengkapi detail portofolio/konsep game dan ajukan kembali.'}
                  </p>
                </div>
              )}

              <p className="text-[11px] leading-relaxed text-zinc-400">
                Lengkapi profil kreator berikut untuk mendapatkan akses mengunggah game 2D/3D WebGL (Three.js, Unity, Godot, HTML5) ke NalarPlay.
              </p>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-zinc-300">
                  Nama Studio / Kreator *
                </label>
                <input
                  type="text"
                  maxLength={60}
                  required
                  value={studioName}
                  onChange={(e) => setStudioName(e.target.value)}
                  placeholder="Contoh: Nalar Interactive / Studio Nusantara"
                  className="w-full rounded-xl border border-[#1B535D] bg-[#051417] px-3 py-2 text-white outline-none focus:border-[#64F7B8]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-zinc-300">
                  Link Portofolio / GitHub / Itch.io (Opsional)
                </label>
                <input
                  type="url"
                  maxLength={200}
                  value={portfolioUrl}
                  onChange={(e) => setPortfolioUrl(e.target.value)}
                  placeholder="https://github.com/username atau https://itch.io/..."
                  className="w-full rounded-xl border border-[#1B535D] bg-[#051417] px-3 py-2 text-white outline-none focus:border-[#64F7B8]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-zinc-300">
                  Kontak Aktif (WhatsApp / Discord / Email) *
                </label>
                <input
                  type="text"
                  maxLength={100}
                  required
                  value={contactInfo}
                  onChange={(e) => setContactInfo(e.target.value)}
                  placeholder="Contoh: WA 0812xxxx atau Discord @username"
                  className="w-full rounded-xl border border-[#1B535D] bg-[#051417] px-3 py-2 text-white outline-none focus:border-[#64F7B8]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-zinc-300">
                  Konsep Game yang Akan Diunggah *
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  required
                  value={gameConcept}
                  onChange={(e) => setGameConcept(e.target.value)}
                  placeholder="Ceritakan genre game, engine yang digunakan (Three.js/Unity/Godot), dan mekanik utamanya..."
                  className="w-full rounded-xl border border-[#1B535D] bg-[#051417] px-3 py-2 text-white outline-none focus:border-[#64F7B8]"
                />
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-2 text-[11px] font-semibold text-rose-200">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#64F7B8] py-3 text-xs font-black text-[#041417] shadow-lg transition hover:brightness-105 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>
                  {submitting ? 'Mengirim Pengajuan...' : 'Kirim Pendaftaran Developer'}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
