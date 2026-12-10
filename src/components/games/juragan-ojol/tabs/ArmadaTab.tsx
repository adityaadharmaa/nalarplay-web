'use client';

import { Car, Plus } from 'lucide-react';
import { sfx } from '@/lib/soundEffects';
import type { OjolGameState } from '@/types/ojol-game';
import { formatRp } from '../constants';

interface ArmadaTabProps {
  state: OjolGameState;
  onOpenBuyModal: () => void;
  onServiceVehicle: (unitId: string) => void;
}

export function ArmadaTab({ state, onOpenBuyModal, onServiceVehicle }: ArmadaTabProps) {
  return (
    <main className="space-y-4 p-3.5">
      <div className="flex items-center justify-between rounded-2xl border border-[#164A52] bg-[#0B2327] p-3.5">
        <div>
          <p className="text-[11px] text-zinc-400">Divisi Rental Kendaraan Mitra</p>
          <p className="text-base font-black text-white">
            {state.fleet.length} / {state.garageSlots} Unit Aktif
          </p>
        </div>
        <button
          onClick={() => {
            sfx.playTap();
            onOpenBuyModal();
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#64F7B8] px-3.5 py-2 text-xs font-extrabold text-[#07191C]"
        >
          <Plus className="h-4 w-4" />
          <span>Beli Unit</span>
        </button>
      </div>

      {state.fleet.length === 0 ? (
        <div className="rounded-2xl border border-[#164A52] bg-[#0B2327]/70 p-6 text-center">
          <Car className="mx-auto h-8 w-8 text-[#64F7B8]/70" />
          <h3 className="mt-2 text-sm font-bold text-white">Belum Ada Unit Rental</h3>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            Setelah kas perusahaan terkumpul, beli motor atau mobil untuk disewakan ke mitra dengan setoran harian tetap.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {state.fleet.map((u) => (
            <div key={u.id} className="rounded-2xl border border-[#164A52] bg-[#0B2327] p-3.5">
              <div className="flex items-start justify-between">
                <div>
                  <span className="rounded bg-[#11373F] px-2 py-0.5 text-[10px] font-black text-[#64F7B8]">
                    {u.plate}
                  </span>
                  <h3 className="mt-1 text-sm font-extrabold text-white">{u.model}</h3>
                  <p className="text-[11px] text-zinc-400">
                    Penyewa: {u.renterName} • Total setoran {formatRp(u.totalEarned)}
                  </p>
                </div>
                <span className="text-xs font-extrabold text-emerald-400">+{formatRp(u.dailyRate)}/hr</span>
              </div>

              <div className="mt-2.5 flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#07191C]">
                  <div
                    className={`h-full rounded-full ${
                      u.condition > 60 ? 'bg-[#64F7B8]' : u.condition > 35 ? 'bg-amber-400' : 'bg-rose-500'
                    }`}
                    style={{ width: `${u.condition}%` }}
                  />
                </div>
                <span className="text-[11px] font-bold text-zinc-300">{Math.round(u.condition)}%</span>
                <button
                  onClick={() => onServiceVehicle(u.id)}
                  className="rounded-lg bg-[#11373F] px-2.5 py-1 text-[10px] font-bold text-white"
                >
                  Servis
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
