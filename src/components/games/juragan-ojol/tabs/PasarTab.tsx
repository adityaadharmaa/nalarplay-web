'use client';

import { sfx } from '@/lib/soundEffects';
import type { OjolGameState } from '@/types/ojol-game';
import { CAMPAIGN_CATALOG, formatRp } from '../constants';

interface PasarTabProps {
  state: OjolGameState;
  onLaunchCampaign: (camp: (typeof CAMPAIGN_CATALOG)[number]) => void;
  onChangeCommission: (rate: number) => void;
  onUpgradeStaff: (key: 'adminVerif' | 'csSupport' | 'itServer', title: string, cost: number, nextLv: number) => void;
}

export function PasarTab({ state, onLaunchCampaign, onChangeCommission, onUpgradeStaff }: PasarTabProps) {
  return (
    <main className="space-y-4 p-3.5">
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#64F7B8]">
            Campaign & Promosi Aplikasi
          </h2>
          <span className="text-[11px] text-zinc-400">
            Daya tarik iklan: {Math.round((0.65 + (state.rating / 5) * 0.7) * 100)}%
          </span>
        </div>

        {CAMPAIGN_CATALOG.map((camp) => {
          const running = state.activeCampaigns.find((c) => c.id === camp.id);
          return (
            <div key={camp.id} className="rounded-2xl border border-[#164A52] bg-[#0B2327] p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-xs font-extrabold text-white">{camp.name}</h3>
                  <p className="mt-0.5 text-[11px] leading-snug text-zinc-400">{camp.desc}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-bold">
                    <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
                      +{camp.userGainPerDay} user/hari
                    </span>
                    <span className="rounded bg-sky-500/15 px-2 py-0.5 text-sky-300">
                      Order +{Math.round(camp.demandBoost * 100)}%
                    </span>
                    <span className="rounded bg-zinc-800 px-2 py-0.5 text-zinc-300">
                      Durasi {camp.duration} hari
                    </span>
                  </div>
                </div>

                {running ? (
                  <span className="shrink-0 rounded-xl bg-[#64F7B8]/15 px-2.5 py-1.5 text-[11px] font-extrabold text-[#64F7B8]">
                    Aktif ({running.daysLeft}h)
                  </span>
                ) : (
                  <button
                    onClick={() => onLaunchCampaign(camp)}
                    className="shrink-0 rounded-xl bg-[#64F7B8] px-3 py-2 text-xs font-extrabold text-[#07191C]"
                  >
                    {formatRp(camp.dailyCost)}/hr
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </section>

      <section className="rounded-2xl border border-[#164A52] bg-[#0B2327] p-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-extrabold text-white">Potongan Komisi Mitra: {state.commissionRate}%</h2>
          <span className="text-[10px] text-amber-300">
            {state.commissionRate > 15 ? 'Waspada mitra mogok saat BBM naik' : 'Tarif bersahabat'}
          </span>
        </div>
        <div className="mt-2.5 grid grid-cols-4 gap-1.5">
          {[10, 15, 20, 25].map((rate) => (
            <button
              key={rate}
              onClick={() => {
                sfx.playTap();
                onChangeCommission(rate);
              }}
              className={`rounded-xl py-2 text-xs font-extrabold ${
                state.commissionRate === rate ? 'bg-[#64F7B8] text-[#07191C]' : 'bg-[#11373F] text-zinc-300'
              }`}
            >
              {rate}%
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-2.5">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-zinc-300">
          Tim Operasional Kantor
        </h2>
        {[
          { key: 'adminVerif' as const, title: 'Tim Verifikasi KYC', desc: 'Seleksi otomatis dokumen mitra baru.' },
          { key: 'csSupport' as const, title: 'Tim Resolusi Komplain', desc: 'Tangani tiket keluhan & kepuasan otomatis.' },
          { key: 'itServer' as const, title: 'Engineer Server & Cloud', desc: 'Perbesar kapasitas order agar server tidak down.' },
        ].map((role) => {
          const lv = state.staff[role.key];
          const cost = (lv + 1) * 1800000;
          return (
            <div
              key={role.key}
              className="flex items-center justify-between gap-3 rounded-2xl border border-[#164A52] bg-[#0B2327] p-3.5"
            >
              <div>
                <h3 className="text-xs font-extrabold text-white">
                  {role.title} <span className="text-[#64F7B8]">Lv.{lv}/5</span>
                </h3>
                <p className="mt-0.5 text-[11px] text-zinc-400">{role.desc}</p>
                <p className="mt-1 text-[10px] text-zinc-500">Gaji: {formatRp(lv * 140000)}/hari</p>
              </div>
              <button
                onClick={() => onUpgradeStaff(role.key, role.title, cost, lv + 1)}
                disabled={lv >= 5}
                className="shrink-0 rounded-xl bg-[#64F7B8] px-3 py-2 text-xs font-extrabold text-[#07191C] disabled:bg-zinc-800 disabled:text-zinc-500"
              >
                {lv >= 5 ? 'Maks' : formatRp(cost)}
              </button>
            </div>
          );
        })}
      </section>
    </main>
  );
}
