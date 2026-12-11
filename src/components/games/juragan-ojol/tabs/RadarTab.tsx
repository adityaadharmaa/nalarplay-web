'use client';

import dynamic from 'next/dynamic';
import { CheckCircle2, Clock, UserCheck, XCircle } from 'lucide-react';
import { sfx } from '@/lib/soundEffects';
import type { IncomingTask, OjolGameState, OjolTab } from '@/types/ojol-game';
import { formatRp } from '../constants';

const LiveCityMap = dynamic(() => import('../LiveCityMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-48 items-center justify-center rounded-2xl border border-[#164A52] bg-[#0B2327] text-xs text-zinc-400">
      Menghubungkan satelit peta kota...
    </div>
  ),
});

interface RadarTabProps {
  state: OjolGameState;
  currentZoneName: string;
  maxDrivers: number;
  isVacancyFull: boolean;
  onSwitchTab: (tab: OjolTab) => void;
  onMitraDecision: (task: IncomingTask, approve: boolean) => void;
  onIncidentOption: (task: IncomingTask, opt: NonNullable<IncomingTask['options']>[number]) => void;
  onApproveItProposal?: (task: IncomingTask, approve: boolean) => void;
  onClaimTarget: (targetId: string) => void;
}

export function RadarTab({
  state,
  currentZoneName,
  maxDrivers,
  isVacancyFull,
  onSwitchTab,
  onMitraDecision,
  onIncidentOption,
  onApproveItProposal,
  onClaimTarget,
}: RadarTabProps) {
  const totalDrivers = state.motorDrivers + state.carDrivers;

  return (
    <main className="space-y-4 p-3.5">
      <LiveCityMap
        cityId={state.cityId}
        officeLevel={state.officeLevel}
        zoneName={currentZoneName}
        motorDrivers={state.motorDrivers}
        carDrivers={state.carDrivers}
        completedOrders={state.completedOrders}
        minuteOfDay={state.minuteOfDay}
        hasActiveOrder={state.dailyOrders > 0 || state.minuteOfDay >= 500}
      />

      <section className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl border border-[#164A52] bg-[#0B2327] p-3">
          <p className="text-[10px] font-semibold text-zinc-400">Trip Hari Ini</p>
          <p className="mt-1 text-lg font-black text-white">{state.dailyOrders}</p>
          <p className="text-[10px] text-rose-400">{state.dailyMissed} terlewat</p>
        </div>
        <div className="rounded-2xl border border-[#164A52] bg-[#0B2327] p-3">
          <p className="text-[10px] font-semibold text-zinc-400">Profit Komisi</p>
          <p className="mt-1 text-lg font-black text-[#64F7B8]">{formatRp(state.dailyRevenue)}</p>
          <p className="text-[10px] text-zinc-400">Potongan {state.commissionRate}%</p>
        </div>
        <div className="rounded-2xl border border-[#164A52] bg-[#0B2327] p-3">
          <p className="text-[10px] font-semibold text-zinc-400">Beban Server</p>
          <p className={`mt-1 text-lg font-black ${state.serverLoad > 85 ? 'text-rose-400' : 'text-sky-400'}`}>
            {state.serverLoad}%
          </p>
          <p className="text-[10px] text-zinc-400">IT Lv.{state.staff.itServer}</p>
        </div>
      </section>

      <div className="flex items-center justify-between rounded-2xl border border-[#164A52] bg-[#0B2327] px-3.5 py-2.5 text-xs">
        <div className="flex items-center gap-2">
          <UserCheck className={`h-4 w-4 ${isVacancyFull ? 'text-amber-400' : 'text-[#64F7B8]'}`} />
          <span className="font-bold text-white">
            {isVacancyFull
              ? `Lowongan Mitra Ditutup (${totalDrivers}/${maxDrivers} Penuh)`
              : `Lowongan Mitra Dibuka (${maxDrivers - totalDrivers} slot tersisa)`}
          </span>
        </div>
        {isVacancyFull && (
          <button
            onClick={() => {
              sfx.playTap();
              onSwitchTab('kantor');
            }}
            className="rounded-lg bg-[#64F7B8]/15 px-2 py-1 text-[10px] font-extrabold text-[#64F7B8]"
          >
            Perluas
          </button>
        )}
      </div>

      <section className="rounded-2xl border border-[#164A52] bg-[#0B2327] p-3.5">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#64F7B8]">
          Target Pertumbuhan Startup
        </h2>
        <div className="mt-2.5 space-y-2.5">
          {state.targets.map((t) => {
            const done = t.current >= t.target;
            const pct = Math.min(100, Math.round((t.current / t.target) * 100));
            const displayProgress =
              t.id === 't3' ? `${(t.current / 10).toFixed(1)}/${(t.target / 10).toFixed(1)} ★` : `${t.current}/${t.target}`;
            return (
              <div key={t.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-200">{t.label}</span>
                  {t.claimed ? (
                    <span className="text-[11px] font-bold text-emerald-400">Selesai</span>
                  ) : done ? (
                    <button
                      onClick={() => onClaimTarget(t.id)}
                      className="rounded-full bg-[#64F7B8] px-2.5 py-0.5 text-[10px] font-extrabold text-[#07191C]"
                    >
                      Ambil +{formatRp(t.rewardCash)}
                    </button>
                  ) : (
                    <span className="text-[11px] text-zinc-400">{displayProgress}</span>
                  )}
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[#07191C]">
                  <div
                    className={`h-full rounded-full transition-all ${done ? 'bg-[#64F7B8]' : 'bg-sky-400'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-2.5">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-zinc-300">
          Meja Operasional ({state.queue.length})
        </h2>

        {state.queue.length === 0 ? (
          <div className="rounded-2xl border border-[#164A52] bg-[#0B2327]/70 p-4 text-center">
            <p className="text-xs font-semibold text-zinc-300">Tidak ada tiket tertunda</p>
            <p className="mt-0.5 text-[11px] text-zinc-400">
              Jalankan campaign di tab Pasar untuk menarik pengguna & rating baru.
            </p>
          </div>
        ) : (
          state.queue.map((task) => (
            <div key={task.id} className="rounded-2xl border border-[#164A52] bg-[#0B2327] p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span
                    className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      task.kind === 'mitra'
                        ? task.isValidDoc
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-rose-500/20 text-rose-300'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {task.badge}
                  </span>
                  <h3 className="mt-1 text-sm font-extrabold text-white">{task.title}</h3>
                  <p className="text-[11px] text-zinc-400">{task.subtitle}</p>
                </div>
                <span className="flex items-center gap-1 text-[11px] font-bold text-amber-300">
                  <Clock className="h-3.5 w-3.5" />
                  {Math.max(0, Math.round(task.timeLeft))}%
                </span>
              </div>

              <p className="mt-2 rounded-xl bg-[#07191C] p-2.5 text-xs leading-relaxed text-zinc-300">
                {task.detail}
              </p>

              {task.kind === 'it_proposal' ? (
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <button
                    onClick={() => onApproveItProposal?.(task, true)}
                    className="rounded-xl bg-sky-400 py-2 text-xs font-extrabold text-zinc-950"
                  >
                    Setujui Scaling
                  </button>
                  <button
                    onClick={() => onApproveItProposal?.(task, false)}
                    className="rounded-xl bg-[#11373F] py-2 text-xs font-bold text-zinc-300"
                  >
                    Tahan Dulu
                  </button>
                </div>
              ) : task.kind === 'mitra' ? (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    onClick={() => onMitraDecision(task, false)}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-[#11373F] py-2 text-xs font-bold text-zinc-200 hover:bg-[#164A52]"
                  >
                    <XCircle className="h-4 w-4 text-rose-400" />
                    <span>Tolak Berkas</span>
                  </button>
                  <button
                    onClick={() => onMitraDecision(task, true)}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-[#64F7B8] py-2 text-xs font-extrabold text-[#07191C]"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Terima Mitra</span>
                  </button>
                </div>
              ) : (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {task.options?.map((opt, idx) => (
                    <button
                      key={idx}
                      onClick={() => onIncidentOption(task, opt)}
                      className={`rounded-xl px-2.5 py-2 text-left ${
                        idx === 0 ? 'bg-[#64F7B8] text-[#07191C]' : 'bg-[#11373F] text-zinc-200'
                      }`}
                    >
                      <p className="text-xs font-extrabold">{opt.label}</p>
                      <p className="text-[10px] opacity-80">{opt.desc}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </section>
    </main>
  );
}
