'use client';

import {
  Building2,
  CheckCircle2,
  Cpu,
  MapPinPlus,
  Plus,
  Server,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import { sfx } from '@/lib/soundEffects';
import type { OjolGameState } from '@/types/ojol-game';
import { OFFICE_TIERS, SERVER_TIERS, formatRp, getMaxDrivers } from '../constants';

interface KantorTabProps {
  state: OjolGameState;
  currentZoneName: string;
  onUpgradeOffice: (cost: number, nextName: string) => void;
  onOpenRegionalBranch?: (cost: number) => void;
  onAddGarageSlot: (cost: number) => void;
  onScaleServer: (tier: number, cost: number, name: string) => void;
  onToggleAutoScale: () => void;
  onSetAutoScaleMax: (maxTier: number) => void;
}

export function KantorTab({
  state,
  currentZoneName,
  onUpgradeOffice,
  onOpenRegionalBranch,
  onAddGarageSlot,
  onScaleServer,
  onToggleAutoScale,
  onSetAutoScaleMax,
}: KantorTabProps) {
  const currentTier = OFFICE_TIERS[state.officeLevel - 1] ?? OFFICE_TIERS[0];
  const nextTier = OFFICE_TIERS[state.officeLevel];
  const maxDrivers = getMaxDrivers(state);
  const totalDrivers = state.motorDrivers + state.carDrivers;
  const usersPerDriver = Math.round(state.activeUsers / Math.max(1, totalDrivers));
  const branchCost = 15000000 + (state.regionalBranches || 0) * 5000000;
  const garageExpandCost = 3500000 + state.garageSlots * 1500000;
  const activeSrv = SERVER_TIERS[state.serverTier - 1] ?? SERVER_TIERS[0];

  return (
    <main className="space-y-4 p-3.5">
      {/* 1. Kantor & Ekspansi Kuota Mitra */}
      <section className="rounded-2xl border border-[#164A52] bg-[#0B2327] p-4">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-1.5">
              <span className="rounded bg-[#64F7B8]/15 px-2 py-0.5 text-[10px] font-extrabold text-[#64F7B8]">
                Kantor Lv.{state.officeLevel}
              </span>
              {(state.regionalBranches || 0) > 0 && (
                <span className="rounded bg-sky-500/20 px-2 py-0.5 text-[10px] font-extrabold text-sky-300">
                  +{state.regionalBranches} Cabang Regional
                </span>
              )}
            </div>
            <h2 className="mt-1.5 text-base font-black text-white">{currentTier.name}</h2>
            <p className="text-xs text-zinc-400">Wilayah Operasi: {currentZoneName}</p>
          </div>
          <Building2 className="h-7 w-7 text-[#64F7B8]" />
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-[#07191C] p-3 text-xs">
          <div>
            <p className="text-[10px] text-zinc-400">Kuota Mitra</p>
            <p className="mt-0.5 font-extrabold text-white">
              {totalDrivers} / {maxDrivers}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-zinc-400">Rasio User/Mitra</p>
            <p
              className={`mt-0.5 font-extrabold ${
                usersPerDriver > 45
                  ? 'text-rose-400'
                  : usersPerDriver > 32
                  ? 'text-amber-300'
                  : 'text-[#64F7B8]'
              }`}
            >
              {usersPerDriver}:1
            </p>
          </div>
          <div>
            <p className="text-[10px] text-zinc-400">Garasi Rental</p>
            <p className="mt-0.5 font-extrabold text-white">{state.garageSlots} Slot</p>
          </div>
        </div>

        {nextTier ? (
          <div className="mt-3 rounded-xl border border-[#164A52] bg-[#07191C] p-3">
            <p className="text-xs font-extrabold text-white">Ekspansi ke {nextTier.name}</p>
            <p className="mt-0.5 text-[11px] text-zinc-400">
              Buka wilayah {nextTier.zoneSuffix}, naikkan kuota ke {nextTier.maxDrivers} mitra & +2 slot garasi.
            </p>
            <button
              onClick={() => onUpgradeOffice(nextTier.upgradeCost, nextTier.name)}
              className="mt-2.5 w-full rounded-xl bg-[#64F7B8] py-2.5 text-xs font-extrabold text-[#07191C]"
            >
              Ekspansi Wilayah ({formatRp(nextTier.upgradeCost)})
            </button>
          </div>
        ) : (
          <div className="mt-3 rounded-xl border border-sky-400/30 bg-[#07191C] p-3">
            <div className="flex items-center gap-1.5">
              <MapPinPlus className="h-4 w-4 text-sky-400" />
              <p className="text-xs font-extrabold text-white">Buka Cabang Regional (+30 Kuota Mitra)</p>
            </div>
            <p className="mt-1 text-[11px] text-zinc-400">
              Imbangi lonjakan pengguna aktif dengan membuka hub mitra baru (+30 slot mitra & +1 garasi, operasional Rp250 rb/hari).
            </p>
            <button
              onClick={() => onOpenRegionalBranch?.(branchCost)}
              className="mt-2.5 w-full rounded-xl bg-sky-400 py-2.5 text-xs font-extrabold text-zinc-950"
            >
              Buka Cabang Regional #{(state.regionalBranches || 0) + 1} ({formatRp(branchCost)})
            </button>
          </div>
        )}

        <button
          onClick={() => onAddGarageSlot(garageExpandCost)}
          className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#11373F] py-2.5 text-xs font-extrabold text-white"
        >
          <Plus className="h-4 w-4 text-[#64F7B8]" />
          <span>Tambah +1 Slot Garasi ({formatRp(garageExpandCost)})</span>
        </button>
      </section>

      {/* 2. Infrastruktur & Scaling Server */}
      <section className="rounded-2xl border border-[#164A52] bg-[#0B2327] p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Server className="h-4 w-4 text-sky-400" />
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-white">
              Infrastruktur & Scaling Server
            </h2>
          </div>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
              state.serverLoad >= 80
                ? 'bg-rose-500/20 text-rose-300'
                : state.serverLoad >= 60
                ? 'bg-amber-400/20 text-amber-300'
                : 'bg-emerald-500/20 text-[#64F7B8]'
            }`}
          >
            Beban {state.serverLoad}% • Tier {state.serverTier}
          </span>
        </div>

        <p className="mt-1 text-[11px] text-zinc-400">
          Paket Aktif: <strong className="text-white">{activeSrv.name}</strong> ({formatRp(activeSrv.dailyCost)}/hari). Sesuaikan kapasitas server dengan budget atau aktifkan Auto-Scaling Tim IT.
        </p>

        <div className="mt-3 rounded-xl border border-[#164A52] bg-[#07191C] p-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <Cpu className="h-3.5 w-3.5 text-[#64F7B8]" />
                <p className="text-xs font-extrabold text-white">Auto-Scaling Server (Tim IT)</p>
              </div>
              <p className="mt-0.5 text-[10px] text-zinc-400">
                Otomatis naikkan paket server saat beban menyentuh 75% sesuai batas budget.
              </p>
            </div>
            <button
              onClick={() => {
                sfx.playTap();
                onToggleAutoScale();
              }}
              className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-extrabold transition ${
                state.autoScaleServer ? 'bg-[#64F7B8] text-[#07191C]' : 'bg-[#11373F] text-zinc-400'
              }`}
            >
              {state.autoScaleServer ? 'AKTIF' : 'MATI'}
            </button>
          </div>

          {state.autoScaleServer && (
            <div className="mt-2.5 flex items-center justify-between border-t border-[#164A52] pt-2 text-[10px]">
              <span className="text-zinc-400">Batas Maksimal Auto-Scale:</span>
              <div className="flex gap-1">
                {[2, 3, 4].map((t) => (
                  <button
                    key={t}
                    onClick={() => {
                      sfx.playTap();
                      onSetAutoScaleMax(t);
                    }}
                    className={`rounded px-2 py-0.5 font-extrabold ${
                      state.autoScaleMaxTier === t
                        ? 'bg-sky-400 text-zinc-950'
                        : 'bg-[#11373F] text-zinc-300'
                    }`}
                  >
                    Tier {t}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="mt-3 space-y-2">
          {SERVER_TIERS.map((srv) => {
            const isCurrent = state.serverTier === srv.tier;
            const isLower = srv.tier < state.serverTier;
            return (
              <div
                key={srv.tier}
                className={`rounded-xl border p-2.5 ${
                  isCurrent
                    ? 'border-[#64F7B8]/50 bg-[#0E3138]'
                    : 'border-[#164A52] bg-[#07191C]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-white">
                      Tier {srv.tier} • {srv.name}
                    </p>
                    <p className="text-[10px] text-zinc-400">{srv.desc}</p>
                  </div>
                  <span className="shrink-0 text-[10px] font-bold text-amber-300">
                    {formatRp(srv.dailyCost)}/hr
                  </span>
                </div>

                <div className="mt-2 flex items-center justify-between">
                  <span className="text-[10px] font-semibold text-sky-300">
                    Kapasitas +{srv.capacityBonus} order/siklus
                  </span>
                  {isCurrent ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#64F7B8]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Terpasang</span>
                    </span>
                  ) : isLower ? (
                    <span className="text-[10px] text-zinc-500">Sudah dilewati</span>
                  ) : (
                    <button
                      onClick={() => onScaleServer(srv.tier, srv.upgradeCost, srv.name)}
                      className="rounded-lg bg-[#64F7B8] px-3 py-1 text-[11px] font-extrabold text-[#07191C]"
                    >
                      Scale Up ({formatRp(srv.upgradeCost)})
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Direktori Karyawan Internal yang Direkrut */}
      <section className="rounded-2xl border border-[#164A52] bg-[#0B2327] p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Users className="h-4 w-4 text-[#64F7B8]" />
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-white">
              Direktori Karyawan Direkrut
            </h2>
          </div>
          <span className="text-[10px] font-bold text-zinc-300">
            {state.staffRoster.length} Staf • {formatRp(state.staffRoster.length * 140000)}/hr
          </span>
        </div>

        <p className="mt-1 text-[11px] text-zinc-400">
          Daftar staf internal yang aktif mengelola verifikasi mitra, komplain pelanggan, dan infrastruktur server.
        </p>

        <div className="mt-3 space-y-2">
          {state.staffRoster.map((stf) => (
            <div
              key={stf.id}
              className="flex items-center justify-between gap-2 rounded-xl bg-[#07191C] p-2.5 ring-1 ring-[#164A52]"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#64F7B8]" />
                  <p className="truncate text-xs font-extrabold text-white">{stf.name}</p>
                  <span className="shrink-0 rounded bg-[#11373F] px-1.5 py-0.5 text-[9px] font-bold text-sky-300">
                    Lv.{stf.level}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[10px] font-semibold text-zinc-300">
                  {stf.division}
                </p>
                <p className="truncate text-[10px] text-zinc-400">{stf.specialty}</p>
              </div>
              <span className="shrink-0 text-[10px] font-bold text-zinc-400">
                {formatRp(stf.dailySalary)}/hr
              </span>
            </div>
          ))}
        </div>

        <div className="mt-2.5 flex items-center gap-1.5 rounded-xl bg-[#07191C]/80 p-2.5 text-[10px] text-zinc-400">
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          <span>Rekrut staf tambahan melalui menu Divisi Kantor & Tim di tab Pasar.</span>
        </div>
      </section>
    </main>
  );
}
