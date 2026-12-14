'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Code2,
  Gamepad2,
  Lock,
  LogIn,
  Play,
  Rocket,
  UploadCloud,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { GameItem } from '@/types/portal';
import DeveloperUploadForm from '@/components/developer/DeveloperUploadForm';
import DeveloperSdkDocs from '@/components/developer/DeveloperSdkDocs';
import ExternalGamePlayer from '@/components/portal/ExternalGamePlayer';
import {
  DeveloperApplyModal,
  fetchDeveloperStatus,
  type DeveloperStatusPayload,
} from '@/components/portal/DeveloperApplySection';

export default function DeveloperStudioPage() {
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [devStatus, setDevStatus] = useState<DeveloperStatusPayload | null>(null);
  const [applyModalOpen, setApplyModalOpen] = useState(false);

  const [myGames, setMyGames] = useState<GameItem[]>([]);
  const [activeTab, setActiveTab] = useState<'upload' | 'sdk'>('upload');
  const [previewGame, setPreviewGame] = useState<GameItem | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3500);
  }, []);

  const loadMySubmissions = useCallback(async (uid: string) => {
    if (!uid) return;
    const { data } = await supabase
      .from('games')
      .select('*')
      .eq('developer_id', uid)
      .order('created_at', { ascending: false });

    if (Array.isArray(data)) {
      setMyGames(data as GameItem[]);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    const init = async () => {
      const { data } = await supabase.auth.getSession();
      const session = data.session;
      const user = session?.user;
      if (!alive) return;

      setUserId(user?.id || '');
      setUserEmail(user?.email || '');
      setAccessToken(session?.access_token || '');

      if (user?.id && user?.email) {
        const statusRes = await fetchDeveloperStatus(true).catch(() => null);
        if (!alive) return;
        setDevStatus(statusRes);
        if (statusRes?.role === 'developer' || statusRes?.isAdmin) {
          await loadMySubmissions(user.id);
        }
      }
      setLoading(false);
    };

    void init();

    const { data: sub } = supabase.auth.onAuthStateChange((_ev, session) => {
      const user = session?.user;
      setUserId(user?.id || '');
      setUserEmail(user?.email || '');
      setAccessToken(session?.access_token || '');
      if (user?.id && user?.email) {
        void fetchDeveloperStatus(true)
          .then((statusRes) => {
            setDevStatus(statusRes);
            if (statusRes?.role === 'developer' || statusRes?.isAdmin) {
              void loadMySubmissions(user.id);
            }
          })
          .catch(() => {});
      }
    });

    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [loadMySubmissions]);

  const handleGoogleLogin = async () => {
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.hostname.startsWith('developer.') ? window.location.origin : `${window.location.origin}/developer` },
    });
  };

  if (previewGame && previewGame.build_url) {
    return (
      <ExternalGamePlayer
        game={previewGame}
        profile={null}
        portalCoins={1000}
        portalDiamonds={50}
        initialSaveData={null}
        onExit={() => setPreviewGame(null)}
        onSaveProgress={async () => {}}
        onSpendPortalCoins={async (amt) => Math.max(0, 1000 - amt)}
      />
    );
  }

  const isAuthorizedDeveloper =
    devStatus?.role === 'developer' || Boolean(devStatus?.isAdmin);

  return (
    <div className="mx-auto min-h-dvh max-w-[480px] bg-[#051214] pb-16 text-white">
      {/* Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#16464F] bg-[#06181B]/95 px-4 py-3 backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#64F7B8] to-[#0EA5E9] text-[#041417] shadow">
            <Rocket className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm font-black tracking-tight text-white">NalarPlay Developer</h1>
            <p className="text-[10px] font-semibold text-[#64F7B8]">
              Upload Game 2D & 3D WebGL
            </p>
          </div>
        </div>
        <a
          href="https://nalarplay.tech"
          className="inline-flex items-center gap-1 rounded-xl border border-[#1E5964] bg-[#0B2A30] px-3 py-1.5 text-xs font-bold text-[#64F7B8]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Portal</span>
        </a>
      </header>

      {toast && (
        <div className="fixed left-1/2 top-16 z-50 w-[calc(100%-32px)] max-w-[440px] -translate-x-1/2 rounded-2xl border border-[#64F7B8]/50 bg-[#08262B]/95 px-4 py-2.5 text-center text-xs font-bold text-[#64F7B8] shadow-2xl">
          {toast}
        </div>
      )}

      <main className="space-y-4 p-4">
        {loading ? (
          <div className="rounded-2xl border border-[#174A52] bg-[#07191C] p-6 text-center text-xs text-zinc-400">
            Memverifikasi izin Developer Studio...
          </div>
        ) : !userEmail ? (
          <div className="space-y-3 rounded-3xl border border-[#174A52] bg-[#07191C] p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#64F7B8]/15 text-[#64F7B8]">
              <Gamepad2 className="h-6 w-6" />
            </div>
            <h2 className="text-base font-black text-white">Masuk sebagai Kreator Game</h2>
            <p className="text-xs leading-relaxed text-zinc-400">
              Tautkan akun Google kamu untuk mendaftar dan mengunggah build game 2D atau 3D WebGL ke portal NalarPlay.
            </p>
            <button
              type="button"
              onClick={() => void handleGoogleLogin()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#64F7B8] py-3 text-xs font-black text-[#041417]"
            >
              <LogIn className="h-4 w-4" />
              <span>Masuk dengan Google</span>
            </button>
          </div>
        ) : !isAuthorizedDeveloper ? (
          <div className="space-y-3 rounded-3xl border border-[#174A52] bg-[#07191C] p-6 text-center">
            <div
              className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ${
                devStatus?.application?.status === 'pending'
                  ? 'bg-amber-400/15 text-amber-300'
                  : 'bg-[#64F7B8]/15 text-[#64F7B8]'
              }`}
            >
              {devStatus?.application?.status === 'pending' ? (
                <Clock className="h-6 w-6" />
              ) : (
                <Lock className="h-6 w-6" />
              )}
            </div>
            <h2 className="text-base font-black text-white">
              {devStatus?.application?.status === 'pending'
                ? 'Pengajuan Developer Sedang Ditinjau'
                : 'Akses Khusus Developer Terverifikasi'}
            </h2>
            <p className="text-xs leading-relaxed text-zinc-400">
              {devStatus?.application?.status === 'pending'
                ? `Studio "${devStatus.application.studioName}" sudah masuk antrean review admin. Fitur upload build otomatis terbuka setelah disetujui.`
                : 'Untuk menjaga kualitas katalog dan keamanan portal, setiap kreator wajib mengajukan pendaftaran developer terlebih dahulu melalui halaman Profil.'}
            </p>
            <button
              type="button"
              onClick={() => setApplyModalOpen(true)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#64F7B8] py-3 text-xs font-black text-[#041417]"
            >
              <Rocket className="h-4 w-4" />
              <span>
                {devStatus?.application?.status === 'pending'
                  ? 'Lihat Status Pengajuan'
                  : 'Ajukan Pendaftaran Developer'}
              </span>
            </button>
            <DeveloperApplyModal
              open={applyModalOpen}
              onClose={() => setApplyModalOpen(false)}
              isGoogleLinked={Boolean(userEmail)}
              showToast={showToast}
              onStatusUpdated={(next) => setDevStatus(next)}
            />
          </div>
        ) : (
          <>
            {/* Navigation Pills */}
            <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#174A52] bg-[#07191C] p-1.5">
              <button
                type="button"
                onClick={() => setActiveTab('upload')}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black transition ${
                  activeTab === 'upload'
                    ? 'bg-[#64F7B8] text-[#041417]'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <UploadCloud className="h-3.5 w-3.5" />
                <span>Upload Build</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('sdk')}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black transition ${
                  activeTab === 'sdk'
                    ? 'bg-[#64F7B8] text-[#041417]'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                <span>SDK & Starter 3D</span>
              </button>
            </div>

            {activeTab === 'upload' ? (
              <DeveloperUploadForm
                accessToken={accessToken}
                onUploaded={() => loadMySubmissions(userId)}
                showToast={showToast}
              />
            ) : (
              <DeveloperSdkDocs />
            )}

            {/* Daftar Game Developer */}
            <section className="space-y-2.5">
              <h2 className="text-xs font-black uppercase tracking-wider text-zinc-300">
                Game Saya ({myGames.length})
              </h2>

              {myGames.length === 0 ? (
                <div className="rounded-2xl border border-[#174A52] bg-[#07191C] p-5 text-center text-xs text-zinc-400">
                  Belum ada build game yang diunggah. Mulai unggah paket <code>.zip</code> pertama kamu di atas!
                </div>
              ) : (
                myGames.map((g) => {
                  const review = g.review_status || 'approved';
                  return (
                    <div
                      key={g.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[#174A52] bg-[#07191C] p-3.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-black text-white">{g.title}</span>
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-black uppercase ${
                              review === 'approved' && g.status === 'published'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : review === 'rejected'
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : 'bg-amber-400/20 text-amber-300'
                            }`}
                          >
                            {review === 'approved' && g.status === 'published'
                              ? 'TAYANG'
                              : review === 'rejected'
                                ? 'DITOLAK'
                                : 'REVIEW'}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-zinc-400">
                          {g.engine_type || 'WebGL'} • v{g.version || '1.0.0'} • {g.orientation || 'portrait'}
                        </div>
                      </div>

                      {g.build_url && (
                        <button
                          type="button"
                          onClick={() => setPreviewGame(g)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#0E333A] px-3 py-2 text-[11px] font-black text-[#64F7B8] hover:bg-[#144650]"
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>Test Play</span>
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
