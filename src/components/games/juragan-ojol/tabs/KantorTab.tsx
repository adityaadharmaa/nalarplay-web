'use client';

import { Award } from 'lucide-react';
import type { OjolGameState } from '@/types/ojol-game';
import { ACHIEVEMENTS, OFFICE_TIERS, formatRp } from '../constants';

interface KantorTabProps {
  state: OjolGameState;
  currentZoneName: string;
  onUpgradeOffice: (cost: number, nextName: string) => void;
  onAddGarageSlot: (cost: number) => void;
}

export function KantorTab({ state, currentZoneName, onUpgradeOffice, onAddGarageSlot }: KantorTabProps) {
  const officeTier = OFFICE_TIERS[state.officeLevel - 1] ?? OFFICE_TIERS[0];
  const nextOfficeTier = OFFICE_TIERS[state.officeLevel];

  return (
    <main className="space-y-4 p-3.5">
      <div className="rounded-2xl border border-[#64F7B8]/30 bg-gradient-to-br from-[#0D3840] to-[#081F24] p-4">
        <span className="rounded-full bg-[#64F7B8]/15 px-2.5 py-0.5 text-[10px] font-extrabold text-[#64F7B8]">
          Kantor Tingkat {state.officeLevel}/4
        </span>
        <h2 className="mt-1.5 text-lg font-black text-white">{officeTier.name}</h2>
        <p className="text-xs text-zinc-300">
          Wilayah: <strong>{currentZoneName}</strong> • Maks <strong>{officeTier.maxDrivers} mitra</strong>
        </p>

        {nextOfficeTier ? (
          <button
            onClick={() => onUpgradeOffice(nextOfficeTier.upgradeCost, nextOfficeTier.name)}
            className="mt-3.5 w-full rounded-xl bg-[#64F7B8] py-2.5 text-xs font-extrabold text-[#07191C]"
          >
            Ekspansi ke {nextOfficeTier.name} ({formatRp(nextOfficeTier.upgradeCost)})
          </button>
        ) : (
          <p className="mt-3 text-xs font-bold text-[#64F7B8]">Wilayah nasional telah terbuka penuh.</p>
        )}
      </div>

      <div className="flex items-center justify-between rounded-2xl border border-[#164A52] bg-[#0B2327] p-3.5">
        <div>
          <h3 className="text-xs font-extrabold text-white">Kapasitas Garasi Rental ({state.garageSlots} slot)</h3>
          <p className="text-[11px] text-zinc-400">Tambah lahan parkir unit sewa</p>
        </div>
        <button
          onClick={() => onAddGarageSlot(state.garageSlots * 3500000)}
          className="rounded-xl bg-[#11373F] px-3 py-2 text-xs font-extrabold text-[#64F7B8]"
        >
          +1 • {formatRp(state.garageSlots * 3500000)}
        </button>
      </div>

      <section>
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-zinc-300">
          Pencapaian ({state.unlockedAchievements.length}/{ACHIEVEMENTS.length})
        </h2>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {ACHIEVEMENTS.map((a) => {
            const ok = state.unlockedAchievements.includes(a.id);
            return (
              <div
                key={a.id}
                className={`rounded-xl border p-2.5 text-center ${
                  ok
                    ? 'border-[#64F7B8]/40 bg-[#0D3840]/60 text-white'
                    : 'border-[#164A52]/60 bg-[#0B2327]/40 text-zinc-500'
                }`}
              >
                <Award className={`mx-auto h-4 w-4 ${ok ? 'text-[#64F7B8]' : 'text-zinc-600'}`} />
                <p className="mt-1 text-[10px] font-bold leading-tight">{a.label}</p>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}
