'use client';

import { Award, Car, Navigation, Plus, ShieldCheck, Video } from 'lucide-react';
import { sfx } from '@/lib/soundEffects';
import type { OjolGameState } from '@/types/ojol-game';
import { TIER_REQUIREMENTS, formatRp } from '../constants';
import { VehicleArtwork } from '../VehicleArtwork';

interface ArmadaTabProps {
  state: OjolGameState;
  onOpenBuyModal: () => void;
  onServiceVehicle: (unitId: string) => void;
  onInstallGear: (unitId: string, gear: 'gps' | 'dashcam') => void;
}

export function ArmadaTab({ state, onOpenBuyModal, onServiceVehicle, onInstallGear }: ArmadaTabProps) {
  const rentedIds = new Set(state.fleet.map((f) => f.renterId).filter(Boolean));
  const rentedNames = new Set(state.fleet.map((f) => f.renterName));

  const carDrivers = state.drivers.filter((d) => d.vehicleType === 'Mobil');
  const carAndalanFree = carDrivers.filter(
    (d) =>
      (d.tier === 'andalan' || d.tier === 'prioritas') &&
      !rentedIds.has(d.id) &&
      !rentedNames.has(d.name)
  ).length;
  const carPrioritasFree = carDrivers.filter(
    (d) => d.tier === 'prioritas' && !rentedIds.has(d.id) && !rentedNames.has(d.name)
  ).length;

  // Prioritaskan menampilkan Mitra Mobil dulu karena syarat mobil premium berlaku untuk Mitra Mobil
  const featuredDrivers = [
    ...carDrivers.sort((a, b) => b.ordersCompleted - a.ordersCompleted).slice(0, 2),
    ...state.drivers
      .filter((d) => d.vehicleType === 'Motor')
      .sort((a, b) => b.ordersCompleted - a.ordersCompleted)
      .slice(0, 1),
  ];

  return (
    <main className="space-y-4 p-3.5">
      <div className="flex items-center justify-between rounded-2xl border border-[#164A52] bg-[#0B2327] p-3.5">
        <div>
          <p className="text-[11px] text-zinc-400">Divisi Rental & Armada Premium</p>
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
          <span>Beli Armada</span>
        </button>
      </div>

      {/* Ringkasan Tier Akun Mitra */}
      <section className="rounded-2xl border border-[#164A52] bg-[#0B2327] p-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Award className="h-4 w-4 text-sky-400" />
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-white">
              Jenjang Tier Akun Mitra
            </h2>
          </div>
          <span className="text-[10px] font-bold text-[#64F7B8]">
            Mobil Siap Sewa: {carAndalanFree} Andalan • {carPrioritasFree} Prioritas
          </span>
        </div>

        <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
          1 Mitra = 1 Unit Sewa sesuai jenis kendaraan. Mobil listrik & hybrid (<strong className="text-zinc-200">BYO, Wulang, Zenix</strong>) wajib <strong className="text-sky-300">Mitra Mobil Tier Andalan</strong> (50 Order, 40j Online, Rating 4,7★, Selesai 90%).
        </p>

        {featuredDrivers.length > 0 && (
          <div className="mt-3 space-y-2 border-t border-[#164A52] pt-2.5">
            {featuredDrivers.map((d) => {
              const tierInfo = TIER_REQUIREMENTS[d.tier];
              const target = d.tier === 'reguler' ? TIER_REQUIREMENTS.andalan : TIER_REQUIREMENTS.prioritas;
              const orderPct = Math.min(100, Math.round((d.ordersCompleted / Math.max(1, target.minOrders)) * 100));
              const isRenting = rentedIds.has(d.id) || rentedNames.has(d.name);
              return (
                <div key={d.id} className="rounded-xl bg-[#07191C] p-2.5">
                  <div className="flex items-center justify-between gap-1 text-xs">
                    <span className="truncate font-bold text-white">
                      {d.name}{' '}
                      <span className="text-[10px] font-semibold text-sky-300">
                        • Mitra {d.vehicleType} {isRenting ? '(Sedang Sewa)' : ''}
                      </span>
                    </span>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-extrabold ${tierInfo.badgeColor}`}>
                      {tierInfo.label}
                    </span>
                  </div>
                  <div className="mt-1.5 grid grid-cols-4 gap-1 text-[10px] text-zinc-300">
                    <span>Order: <strong>{d.ordersCompleted}</strong>/{target.minOrders}</span>
                    <span>Online: <strong>{Math.floor(d.onlineHours)}j</strong>/{target.minHours}j</span>
                    <span>Rating: <strong>{d.rating.toFixed(1)}★</strong></span>
                    <span>Selesai: <strong>{Math.round(d.completionRate)}%</strong></span>
                  </div>
                  {d.tier !== 'prioritas' && (
                    <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-[#0E2F35]">
                      <div className="h-full rounded-full bg-sky-400" style={{ width: `${orderPct}%` }} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {state.fleet.length === 0 ? (
        <div className="rounded-2xl border border-[#164A52] bg-[#0B2327]/70 p-6 text-center">
          <Car className="mx-auto h-8 w-8 text-[#64F7B8]/70" />
          <h3 className="mt-2 text-sm font-bold text-white">Belum Ada Unit Rental</h3>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            Beli motor atau mobil (termasuk BYO, Wulang & Toyoda), lalu pasang GPS & Dashcam untuk meningkatkan setoran harian.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {state.fleet.map((u) => {
            const bonusRate = (u.hasGps ? 15000 : 0) + (u.hasDashcam ? 20000 : 0);
            return (
              <div key={u.id} className="rounded-2xl border border-[#164A52] bg-[#0B2327] p-3.5">
                <div className="flex gap-3">
                  <VehicleArtwork artId={u.artId} brand={u.brand} compact />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="rounded bg-[#11373F] px-2 py-0.5 text-[10px] font-black text-[#64F7B8]">
                        {u.plate}
                      </span>
                      <span className="text-xs font-extrabold text-emerald-400">
                        +{formatRp(u.dailyRate + bonusRate)}/hr
                      </span>
                    </div>
                    <h3 className="mt-1 truncate text-sm font-extrabold text-white">{u.model}</h3>
                    <p className="truncate text-[11px] text-zinc-400">
                      Penyewa ({u.category}): {u.renterName} • Total {formatRp(u.totalEarned)}
                    </p>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  {u.hasGps ? (
                    <div className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/15 py-1.5 text-[11px] font-bold text-emerald-300 ring-1 ring-emerald-500/30">
                      <Navigation className="h-3.5 w-3.5" />
                      <span>GPS Aktif (+15 rb/hr)</span>
                    </div>
                  ) : (
                    <button
                      onClick={() => onInstallGear(u.id, 'gps')}
                      className="flex items-center justify-center gap-1 rounded-xl bg-[#11373F] py-1.5 text-[11px] font-bold text-zinc-200 hover:bg-[#164A52]"
                    >
                      <Navigation className="h-3.5 w-3.5 text-sky-400" />
                      <span>Pasang GPS (450 rb)</span>
                    </button>
                  )}

                  {u.hasDashcam ? (
                    <div className="flex items-center justify-center gap-1.5 rounded-xl bg-sky-500/15 py-1.5 text-[11px] font-bold text-sky-300 ring-1 ring-sky-500/30">
                      <Video className="h-3.5 w-3.5" />
                      <span>Dashcam AI (+20 rb/hr)</span>
                    </div>
                  ) : (
                    <button
                      onClick={() => onInstallGear(u.id, 'dashcam')}
                      className="flex items-center justify-center gap-1 rounded-xl bg-[#11373F] py-1.5 text-[11px] font-bold text-zinc-200 hover:bg-[#164A52]"
                    >
                      <Video className="h-3.5 w-3.5 text-amber-400" />
                      <span>Dashcam (650 rb)</span>
                    </button>
                  )}
                </div>

                <div className="mt-2.5 flex items-center gap-2">
                  <ShieldCheck className="h-3.5 w-3.5 text-zinc-400" />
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
            );
          })}
        </div>
      )}
    </main>
  );
}
