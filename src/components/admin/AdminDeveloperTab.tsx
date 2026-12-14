'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Code2,
  ExternalLink,
  Mail,
  RefreshCw,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import type {
  AdminDeveloperApplication,
  AdminProfile,
} from '@/components/admin/adminTypes';

interface AdminDeveloperTabProps {
  profilesMap: Record<string, AdminProfile>;
  onRefreshGlobal: () => Promise<void>;
  onPendingCountChange?: (count: number) => void;
  showToast: (msg: string) => void;
}

type FilterStatus = 'pending' | 'approved' | 'rejected' | 'all';

function normalizeApp(raw: AdminDeveloperApplication) {
  const userId = raw.userId || raw.user_id || '';
  const studioName = raw.studioName || raw.studio_name || 'Studio Tanpa Nama';
  const portfolioUrl = raw.portfolioUrl ?? raw.portfolio_url ?? null;
  const gameConcept = raw.gameConcept || raw.game_concept || '-';
  const contactInfo = raw.contactInfo || raw.contact_info || '-';
  const adminNote = raw.adminNote ?? raw.admin_note ?? null;
  const createdAt = raw.createdAt || raw.created_at || '';
  const applicantEmail =
    raw.applicantEmail || raw.applicant?.email || '';
  const applicantName =
    raw.applicantName ||
    raw.applicant?.displayName ||
    raw.applicant?.display_name ||
    raw.applicant?.username ||
    '';

  return {
    id: raw.id,
    userId,
    studioName,
    portfolioUrl,
    gameConcept,
    contactInfo,
    status: raw.status,
    adminNote,
    createdAt,
    applicantEmail,
    applicantName,
  };
}

export default function AdminDeveloperTab({
  profilesMap,
  onRefreshGlobal,
  onPendingCountChange,
  showToast,
}: AdminDeveloperTabProps) {
  const [filterStatus, setFilterStatus] = useState<FilterStatus>('pending');
  const [applications, setApplications] = useState<AdminDeveloperApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const [rejectModal, setRejectModal] = useState<{
    id: string;
    studioName: string;
    note: string;
  } | null>(null);

  const loadApplications = useCallback(
    async (statusToLoad: FilterStatus = filterStatus) => {
      setLoading(true);
      try {
        const res = await apiFetch<{
          ok: boolean;
          applications?: AdminDeveloperApplication[];
          data?: AdminDeveloperApplication[];
        }>(`/api/admin/developer-applications?status=${statusToLoad}`, {
          cache: 'no-store',
        });

        const list = Array.isArray(res?.applications)
          ? res.applications
          : Array.isArray(res?.data)
            ? res.data
            : [];
        setApplications(list);

        if (statusToLoad === 'pending' && onPendingCountChange) {
          onPendingCountChange(list.length);
        } else if (statusToLoad === 'all' && onPendingCountChange) {
          onPendingCountChange(list.filter((item) => item.status === 'pending').length);
        }
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : 'Gagal memuat daftar pengajuan developer.'
        );
      } finally {
        setLoading(false);
      }
    },
    [filterStatus, onPendingCountChange, showToast]
  );

  useEffect(() => {
    void loadApplications(filterStatus);
  }, [filterStatus, loadApplications]);

  const handleReview = async (
    id: string,
    action: 'approve' | 'reject',
    adminNote?: string
  ) => {
    if (processingId) return;
    if (action === 'reject' && (!adminNote || adminNote.trim().length < 5)) {
      showToast('Tulis alasan penolakan minimal 5 karakter.');
      return;
    }

    setProcessingId(id);
    try {
      await apiFetch(`/api/admin/developer-applications/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({
          action,
          adminNote: adminNote?.trim() || undefined,
        }),
      });

      showToast(
        action === 'approve'
          ? 'Pengajuan disetujui! Role user otomatis berubah menjadi Developer.'
          : 'Pengajuan developer telah ditolak.'
      );
      setRejectModal(null);
      await Promise.all([loadApplications(filterStatus), onRefreshGlobal()]);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal memproses review pengajuan.'
      );
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-3">
      {/* Header & Filter */}
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#174A52] bg-[#07191C] p-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#64F7B8]/15 text-[#64F7B8]">
            <Code2 className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-xs font-black text-white">Verifikasi Developer</h2>
            <p className="text-[10px] text-zinc-400">
              Persetujuan kreator game 2D/3D WebGL
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadApplications(filterStatus)}
          className="rounded-xl border border-[#174A52] bg-[#0B2A30] p-2 text-[#64F7B8] hover:brightness-110"
          title="Segarkan daftar"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Filter Pills */}
      <div className="grid grid-cols-4 gap-1 rounded-2xl border border-[#174A52] bg-[#07191C] p-1 text-[10px] font-black">
        {(
          [
            ['pending', 'Menunggu'],
            ['approved', 'Disetujui'],
            ['rejected', 'Ditolak'],
            ['all', 'Semua'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilterStatus(key)}
            className={`rounded-xl py-2 transition ${
              filterStatus === key
                ? 'bg-[#64F7B8] text-[#05181B]'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Daftar Pengajuan */}
      {loading ? (
        <div className="rounded-2xl border border-[#174A52] bg-[#07191C] p-6 text-center text-xs text-zinc-400">
          Memuat data pengajuan developer...
        </div>
      ) : applications.length === 0 ? (
        <div className="rounded-2xl border border-[#174A52] bg-[#07191C] p-6 text-center text-xs text-zinc-400">
          Tidak ada pengajuan developer pada kategori ini.
        </div>
      ) : (
        <div className="space-y-2.5">
          {applications.map((raw) => {
            const app = normalizeApp(raw);
            const prof = app.userId ? profilesMap[app.userId] : undefined;
            const displayEmail = app.applicantEmail || prof?.email || 'Email tidak tersedia';
            const displayUser =
              app.applicantName || prof?.display_name || prof?.username || 'Pemain NalarPlay';
            const isBusy = processingId === app.id;

            return (
              <div
                key={app.id}
                className="space-y-2.5 rounded-2xl border border-[#174A52] bg-[#07191C] p-3.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-white">{app.studioName}</h3>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400">
                      <span className="font-semibold text-zinc-200">{displayUser}</span>
                      <span>•</span>
                      <span>{displayEmail}</span>
                    </div>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                      app.status === 'approved'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : app.status === 'rejected'
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-amber-400/20 text-amber-300'
                    }`}
                  >
                    {app.status === 'approved' ? (
                      <>
                        <CheckCircle2 className="h-3 w-3" /> Disetujui
                      </>
                    ) : app.status === 'rejected' ? (
                      <>
                        <XCircle className="h-3 w-3" /> Ditolak
                      </>
                    ) : (
                      <>
                        <Clock className="h-3 w-3" /> Pending
                      </>
                    )}
                  </span>
                </div>

                {/* Info Kontak & Portofolio */}
                <div className="space-y-1 rounded-xl border border-[#143E46] bg-[#051417] p-2.5 text-[11px]">
                  <div className="flex items-center gap-1.5 text-zinc-300">
                    <Mail className="h-3.5 w-3.5 shrink-0 text-[#64F7B8]" />
                    <span className="text-zinc-400">Kontak:</span>
                    <span className="font-bold text-white">{app.contactInfo}</span>
                  </div>
                  {app.portfolioUrl && (
                    <div className="flex items-center gap-1.5 text-zinc-300">
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                      <span className="text-zinc-400">Portofolio:</span>
                      <a
                        href={app.portfolioUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="truncate font-bold text-sky-300 underline"
                      >
                        {app.portfolioUrl}
                      </a>
                    </div>
                  )}
                </div>

                {/* Konsep Game */}
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400">
                    Konsep Game
                  </p>
                  <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-zinc-200">
                    {app.gameConcept}
                  </p>
                </div>

                {app.adminNote && (
                  <div className="rounded-xl border border-[#1B535D] bg-[#092227] px-3 py-2 text-[11px] text-zinc-300">
                    <span className="font-bold text-[#64F7B8]">Catatan Admin:</span>{' '}
                    {app.adminNote}
                  </div>
                )}

                {app.createdAt && (
                  <p className="text-[10px] text-zinc-500">
                    Diajukan: {new Date(app.createdAt).toLocaleString('id-ID')}
                  </p>
                )}

                {/* Tombol Moderasi untuk status pending */}
                {app.status === 'pending' && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleReview(app.id, 'approve')}
                      className="flex items-center justify-center gap-1.5 rounded-xl bg-[#64F7B8] py-2.5 text-xs font-black text-[#05181B] transition hover:brightness-105 disabled:opacity-50"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>{isBusy ? 'Memproses...' : 'Setujui Developer'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        setRejectModal({
                          id: app.id,
                          studioName: app.studioName,
                          note: '',
                        })
                      }
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 py-2.5 text-xs font-black text-rose-300 transition hover:bg-rose-500/25 disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>Tolak</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Alasan Penolakan */}
      {rejectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[400px] rounded-3xl border border-[#1E5964] bg-[#081E22] p-4 text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#16454E] pb-2.5">
              <h3 className="text-sm font-black text-rose-300">
                Tolak Pengajuan: {rejectModal.studioName}
              </h3>
              <button
                type="button"
                onClick={() => setRejectModal(null)}
                className="rounded-lg bg-[#11373F] p-1 text-zinc-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 space-y-3 text-xs">
              <p className="text-[11px] text-zinc-400">
                Catatan penolakan akan ditampilkan kepada pemohon agar dapat memperbaiki pengajuan berikutnya.
              </p>
              <textarea
                rows={3}
                value={rejectModal.note}
                onChange={(e) =>
                  setRejectModal((prev) =>
                    prev ? { ...prev, note: e.target.value } : null
                  )
                }
                placeholder="Contoh: Mohon sertakan link demo/portofolio game yang sedang dikembangkan."
                className="w-full rounded-xl border border-[#1B535D] bg-[#051417] p-3 text-white outline-none focus:border-rose-400"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectModal(null)}
                  className="rounded-xl border border-[#184B54] px-3.5 py-2 font-bold text-zinc-300"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={processingId === rejectModal.id}
                  onClick={() =>
                    void handleReview(rejectModal.id, 'reject', rejectModal.note)
                  }
                  className="rounded-xl bg-rose-500 px-4 py-2 font-black text-white disabled:opacity-50"
                >
                  {processingId === rejectModal.id
                    ? 'Menyimpan...'
                    : 'Konfirmasi Tolak'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
