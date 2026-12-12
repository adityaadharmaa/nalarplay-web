'use client';

import React from 'react';
import { Coins, Save } from 'lucide-react';
import { sfx } from '@/lib/soundEffects';
import type { OjolGameState } from '@/types/ojol-game';
import { DiamondPerksSection } from '../DiamondPerksSection';

interface AkunTabProps {
  state: OjolGameState;
  portalCoins: number;
  diamonds: number;
  onDiamondsUpdated: (nextDiamonds: number) => void;
  setState: React.Dispatch<React.SetStateAction<OjolGameState>>;
  triggerCloudSave: (target: OjolGameState, silent?: boolean) => Promise<void>;
  showToast: (msg: string) => void;
  busy: boolean;
  onSpendCoins: (key: 'autoAdmin' | 'gpsProAll' | 'cashInject' | 'rename', cost: number) => void;
  onToggleAutoService: () => void;
  onManualSave: () => void;
  onResetGame: () => void;
}

export function AkunTab({
  state,
  portalCoins,
  diamonds,
  onDiamondsUpdated,
  setState,
  triggerCloudSave,
  showToast,
  busy,
  onSpendCoins,
  onToggleAutoService,
  onManualSave,
  onResetGame,
}: AkunTabProps) {
  return (
    <main className="space-y-4 p-3.5">
      <DiamondPerksSection
        state={state}
        setState={setState}
        diamonds={diamonds}
        onDiamondsUpdated={onDiamondsUpdated}
        triggerCloudSave={triggerCloudSave}
        showToast={showToast}
      />

      <section className="space-y-2.5 border-t border-[#164A52] pt-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
            Fitur Premium (Koin NalarPlay)
          </h2>
          <span className="text-xs font-bold text-amber-300">{portalCoins} Koin</span>
        </div>

        {[
          {
            key: 'autoAdmin' as const,
            title: 'Sistem Auto-Dispatch & CS',
            desc: 'Permanen: lamaran mitra valid & tiket komplain diproses otomatis 24 jam.',
            cost: 120,
            owned: state.perks.autoAdmin,
          },
          {
            key: 'gpsProAll' as const,
            title: 'Pelacak Satelit Pro Armada',
            desc: 'Permanen: seluruh unit sewa terlindungi GPS anti-pencurian.',
            cost: 80,
            owned: state.perks.gpsProAll,
          },
          {
            key: 'cashInject' as const,
            title: 'Suntikan Pendanaan Seed Rp12 jt',
            desc: 'Tambahan modal langsung masuk ke kas operasional perusahaan.',
            cost: 45,
            owned: false,
          },
          {
            key: 'rename' as const,
            title: 'Rebranding Nama Aplikasi',
            desc: 'Ganti nama aplikasi layanan milikmu.',
            cost: 30,
            owned: false,
          },
        ].map((item) => (
          <div
            key={item.key}
            className="flex items-center justify-between gap-3 rounded-2xl border border-[#164A52] bg-[#0B2327] p-3.5"
          >
            <div>
              <h3 className="text-xs font-extrabold text-white">{item.title}</h3>
              <p className="mt-0.5 text-[11px] text-zinc-400">{item.desc}</p>
            </div>
            {item.owned ? (
              <span className="rounded-xl bg-emerald-500/20 px-3 py-1.5 text-xs font-bold text-emerald-300">
                Aktif
              </span>
            ) : (
              <button
                onClick={() => onSpendCoins(item.key, item.cost)}
                disabled={busy}
                className="flex shrink-0 items-center gap-1 rounded-xl bg-amber-400 px-3 py-2 text-xs font-extrabold text-zinc-950"
              >
                <Coins className="h-3.5 w-3.5" />
                <span>{item.cost}</span>
              </button>
            )}
          </div>
        ))}
      </section>

      <section className="space-y-2.5 border-t border-[#164A52] pt-3">
        <div className="flex items-center justify-between rounded-2xl border border-[#164A52] bg-[#0B2327] p-3.5">
          <div>
            <h3 className="text-xs font-extrabold text-white">Auto-Servis Armada</h3>
            <p className="text-[11px] text-zinc-400">Servis otomatis saat kondisi &lt; 45%</p>
          </div>
          <button
            onClick={() => {
              sfx.playTap();
              onToggleAutoService();
            }}
            className={`h-6 w-11 rounded-full p-0.5 transition ${
              state.settings.autoService ? 'bg-[#64F7B8]' : 'bg-zinc-700'
            }`}
          >
            <div
              className={`h-5 w-5 rounded-full bg-[#07191C] transition ${
                state.settings.autoService ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-[#164A52] bg-[#0B2327] p-3.5">
          <div>
            <h3 className="text-xs font-extrabold text-white">Simpan ke Cloud</h3>
            <p className="text-[11px] text-zinc-400">
              {state.lastSavedAt ? `Terakhir disimpan ${state.lastSavedAt}` : 'Auto-save aktif tiap 3 hari'}
            </p>
          </div>
          <button
            onClick={() => {
              sfx.playTap();
              onManualSave();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#64F7B8] px-3.5 py-2 text-xs font-extrabold text-[#07191C]"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Simpan</span>
          </button>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-rose-500/30 bg-rose-950/20 p-3.5">
          <div>
            <h3 className="text-xs font-extrabold text-rose-300">Dirikan Ulang PT dari Nol</h3>
            <p className="text-[11px] text-zinc-400">Reset progres game & mulai dari rating 0,0 ★</p>
          </div>
          <button
            onClick={() => {
              sfx.playTap();
              onResetGame();
            }}
            className="rounded-xl bg-rose-500/20 px-3 py-2 text-xs font-extrabold text-rose-300"
          >
            Reset
          </button>
        </div>
      </section>
    </main>
  );
}
