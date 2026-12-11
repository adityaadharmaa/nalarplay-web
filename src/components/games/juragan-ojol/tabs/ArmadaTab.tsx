'use client';

import { useState, type Dispatch, type SetStateAction } from 'react';
import {
  ArrowLeftRight,
  Award,
  Car,
  CheckCircle2,
  Navigation,
  Plus,
  ShieldCheck,
  Sparkles,
  Video,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { sfx } from '@/lib/soundEffects';
import type {
  DriverMember,
  FleetUnit,
  OjolGameState,
  RentalContractType,
} from '@/types/ojol-game';
import {
  CITY_OPTIONS,
  TIER_REQUIREMENTS,
  VEHICLE_CATALOG,
  formatRp,
  type VehicleCatalogItem,
} from '../constants';
import { VehicleArtwork, type VehicleArtId } from '../VehicleArtwork';

interface ArmadaTabProps {
  state: OjolGameState;
  setState?: Dispatch<SetStateAction<OjolGameState>>;
  showToast?: (msg: string) => void;
  onOpenBuyModal?: () => void;
  onInstallGear?: (unitId: string, gear: 'gps' | 'dashcam') => void;
  onBuyVehicle?: (item: VehicleCatalogItem) => void;
  onToggleGps?: (unitId: string) => void;
  onToggleDashcam?: (unitId: string) => void;
  onServiceVehicle?: (unitId: string) => void;
}

export function ArmadaTab({
  state,
  setState,
  showToast,
  onBuyVehicle,
  onToggleGps,
  onToggleDashcam,
  onServiceVehicle,
}: ArmadaTabProps) {
  const [showBuyModal, setShowBuyModal] = useState(false);
  const [contractType, setContractType] = useState<RentalContractType>('daily');
  const [withDeposit, setWithDeposit] = useState(true);
  const [withInsurance, setWithInsurance] = useState(true);
  const [swapUnitId, setSwapUnitId] = useState<string | null>(null);

  const city = CITY_OPTIONS.find((c) => c.id === state.cityId) ?? CITY_OPTIONS[0];
  const rentedDriverIds = new Set(state.fleet.map((f) => f.renterId).filter(Boolean));
  const andalanReady = state.drivers.filter(
    (d) => d.vehicleType === 'Mobil' && d.tier === 'andalan' && !rentedDriverIds.has(d.id)
  ).length;
  const prioritasReady = state.drivers.filter(
    (d) => d.vehicleType === 'Mobil' && d.tier === 'prioritas' && !rentedDriverIds.has(d.id)
  ).length;

  const evChargerLv = state.garageUpgrades?.evChargerLevel || 0;
  const workshopLv = state.garageUpgrades?.partnerWorkshopLevel || 0;
  const workshopDiscountMult = Math.max(0.55, 1 - workshopLv * 0.15);

  const handleUpgradeEvCharger = () => {
    if (!setState || evChargerLv >= 3) return;
    const cost = (evChargerLv + 1) * 4500000;
    if (state.cash < cost) {
      sfx.playError();
      showToast?.(`Kas kurang! Butuh ${formatRp(cost)}.`);
      return;
    }
    sfx.playSuccess();
    setState((prev) => ({
      ...prev,
      cash: prev.cash - cost,
      garageUpgrades: {
        ...(prev.garageUpgrades || { evChargerLevel: 0, partnerWorkshopLevel: 0 }),
        evChargerLevel: evChargerLv + 1,
      },
    }));
    showToast?.(`SPKLU Fast Charger Garasi naik ke Lv.${evChargerLv + 1}!`);
  };

  const handleUpgradeWorkshop = () => {
    if (!setState || workshopLv >= 3) return;
    const cost = (workshopLv + 1) * 3500000;
    if (state.cash < cost) {
      sfx.playError();
      showToast?.(`Kas kurang! Butuh ${formatRp(cost)}.`);
      return;
    }
    sfx.playSuccess();
    setState((prev) => ({
      ...prev,
      cash: prev.cash - cost,
      garageUpgrades: {
        ...(prev.garageUpgrades || { evChargerLevel: 0, partnerWorkshopLevel: 0 }),
        partnerWorkshopLevel: workshopLv + 1,
      },
    }));
    showToast?.(`Kontrak Bengkel Rekanan naik ke Lv.${workshopLv + 1}!`);
  };

  const isDriverEligible = (d: DriverMember, category: 'Motor' | 'Mobil', tierReq: string) => {
    if (d.vehicleType !== category) return false;
    if (tierReq === 'reguler') return true;
    if (tierReq === 'andalan') return d.tier === 'andalan' || d.tier === 'prioritas';
    return d.tier === 'prioritas';
  };

  const handlePurchaseUnit = (item: VehicleCatalogItem) => {
    if (!setState) {
      onBuyVehicle?.(item);
      setShowBuyModal(false);
      return;
    }
    if (state.fleet.length >= state.garageSlots) {
      sfx.playError();
      showToast?.('Slot garasi penuh! Tambah slot di tab Kantor.');
      return;
    }
    const eligibleDriver = state.drivers.find(
      (d) => !rentedDriverIds.has(d.id) && isDriverEligible(d, item.category, item.tierReq)
    );
    if (!eligibleDriver) {
      sfx.playError();
      showToast?.(`Belum ada mitra ${item.category} ${TIER_REQUIREMENTS[item.tierReq].label} yang kosong.`);
      return;
    }
    const depositAmount = withDeposit ? (item.category === 'Mobil' ? 1000000 : 350000) : 0;
    const netCashNeeded = Math.max(0, item.cashPrice - depositAmount);
    if (state.cash < netCashNeeded) {
      sfx.playError();
      showToast?.(`Kas PT kurang! Butuh ${formatRp(netCashNeeded)}.`);
      return;
    }

    const plateNum = Math.floor(1000 + Math.random() * 8999);
    const letters = ['AB', 'CX', 'SL', 'DK', 'RJ', 'MP'][state.fleet.length % 6];
    const newUnit: FleetUnit = {
      id: `flt-${Date.now()}`,
      artId: item.artId,
      brand: item.brand,
      plate: `${city.platePrefix} ${plateNum} ${letters}`,
      model: item.model,
      category: item.category,
      tierReq: item.tierReq,
      status: 'rented',
      contractType,
      contractDaysLeft: contractType === 'rent_to_own' ? 30 : undefined,
      depositHeld: depositAmount,
      hasInsurance: withInsurance,
      driverDiscipline: Math.min(99, Math.round(eligibleDriver.completionRate)),
      dailyRate: item.dailyRate,
      monthlyInstallment: 0,
      remainingInstallment: 0,
      totalEarned: 0,
      odometer: 0,
      condition: 100,
      hasGps: state.perks.gpsProAll,
      hasDashcam: false,
      renterId: eligibleDriver.id,
      renterName: eligibleDriver.name,
    };

    sfx.playSuccess();
    setState((prev) => ({
      ...prev,
      cash: prev.cash - netCashNeeded,
      fleet: [...prev.fleet, newUnit],
    }));
    showToast?.(
      `${item.model} disewakan ke ${eligibleDriver.name} (${
        contractType === 'rent_to_own' ? 'Hak Milik 30 Hari' : 'Sewa Harian'
      })!`
    );
    setShowBuyModal(false);
  };

  const handleToggleGpsLocal = (unitId: string) => {
    if (!setState) {
      onToggleGps?.(unitId);
      return;
    }
    const unit = state.fleet.find((f) => f.id === unitId);
    if (!unit) return;
    if (!unit.hasGps && state.cash < 500000) {
      sfx.playError();
      showToast?.('Kas kurang! Pasang GPS butuh Rp500 rb.');
      return;
    }
    sfx.playTap();
    setState((prev) => ({
      ...prev,
      cash: unit.hasGps ? prev.cash : prev.cash - 500000,
      fleet: prev.fleet.map((f) => (f.id === unitId ? { ...f, hasGps: !f.hasGps } : f)),
    }));
  };

  const handleToggleDashcamLocal = (unitId: string) => {
    if (!setState) {
      onToggleDashcam?.(unitId);
      return;
    }
    const unit = state.fleet.find((f) => f.id === unitId);
    if (!unit) return;
    if (!unit.hasDashcam && state.cash < 850000) {
      sfx.playError();
      showToast?.('Kas kurang! Pasang Dashcam AI butuh Rp850 rb.');
      return;
    }
    sfx.playTap();
    setState((prev) => ({
      ...prev,
      cash: unit.hasDashcam ? prev.cash : prev.cash - 850000,
      fleet: prev.fleet.map((f) => (f.id === unitId ? { ...f, hasDashcam: !f.hasDashcam } : f)),
    }));
  };

  const handleToggleInsurance = (unitId: string) => {
    if (!setState) return;
    sfx.playTap();
    setState((prev) => ({
      ...prev,
      fleet: prev.fleet.map((f) => (f.id === unitId ? { ...f, hasInsurance: !f.hasInsurance } : f)),
    }));
    showToast?.('Status polis Asuransi All-Risk diperbarui.');
  };

  const handleServiceLocal = (unit: FleetUnit) => {
    if (!setState) {
      onServiceVehicle?.(unit.id);
      return;
    }
    const damage = Math.max(5, 100 - unit.condition);
    const rawCost = Math.round(damage * 7000 * workshopDiscountMult * (unit.hasInsurance ? 0.75 : 1.0));
    const depositCover = Math.min((unit.depositHeld ?? 0), rawCost);
    const ptCashCost = rawCost - depositCover;

    if (state.cash < ptCashCost) {
      sfx.playError();
      showToast?.(`Kas PT kurang! Butuh ${formatRp(ptCashCost)}.`);
      return;
    }
    sfx.playSuccess();
    setState((prev) => ({
      ...prev,
      cash: prev.cash - ptCashCost,
      fleet: prev.fleet.map((f) =>
        f.id === unit.id
          ? { ...f, condition: 100, depositHeld: Math.max(0, (f.depositHeld ?? 0) - depositCover) }
          : f
      ),
    }));
    showToast?.(
      depositCover > 0
        ? `Servis selesai! ${formatRp(depositCover)} dipotong dari Deposit, Kas PT ${formatRp(ptCashCost)}.`
        : `Servis selesai! Kondisi unit kembali 100% (${formatRp(ptCashCost)}).`
    );
  };

  const handleAssignRenter = (unitId: string, driver: DriverMember) => {
    if (!setState) return;
    sfx.playSuccess();
    setState((prev) => ({
      ...prev,
      fleet: prev.fleet.map((f) =>
        f.id === unitId
          ? {
              ...f,
              renterId: driver.id,
              renterName: driver.name,
              driverDiscipline: Math.min(99, Math.round(driver.completionRate)),
            }
          : f
      ),
    }));
    setSwapUnitId(null);
    showToast?.(`Unit kini disewa oleh ${driver.name}!`);
  };

  const swapUnit = state.fleet.find((f) => f.id === swapUnitId);

  return (
    <main className="space-y-4 p-3.5">
      {/* 1. Header Divisi Rental & Fasilitas Garasi */}
      <section className="rounded-2xl border border-[#164A52] bg-[#0B2327] p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold text-zinc-400">Divisi Rental & Armada Premium</p>
            <h2 className="mt-0.5 text-lg font-black text-white">
              {state.fleet.length} / {state.garageSlots} Unit Aktif
            </h2>
          </div>
          <button
            onClick={() => {
              sfx.playTap();
              setShowBuyModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#64F7B8] px-3.5 py-2.5 text-xs font-extrabold text-[#07191C]"
          >
            <Plus className="h-4 w-4" />
            <span>Beli Armada</span>
          </button>
        </div>

        {/* Fasilitas Garasi: SPKLU & Bengkel Rekanan */}
        {setState && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-[#07191C] p-2.5 ring-1 ring-[#164A52]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#64F7B8]">
                  <Zap className="h-3 w-3" />
                  <span>SPKLU Garasi</span>
                </span>
                <span className="text-[10px] font-bold text-zinc-300">Lv.{evChargerLv}/3</span>
              </div>
              <p className="mt-1 text-[10px] text-zinc-400">
                Bonus EV: +{formatRp(evChargerLv * 40000)}/unit/hr
              </p>
              {evChargerLv < 3 ? (
                <button
                  onClick={handleUpgradeEvCharger}
                  className="mt-2 w-full rounded-lg bg-[#11373F] py-1 text-[10px] font-extrabold text-[#64F7B8]"
                >
                  Upgrade ({formatRp((evChargerLv + 1) * 4500000)})
                </button>
              ) : (
                <p className="mt-2 text-center text-[10px] font-bold text-[#64F7B8]">Maksimal</p>
              )}
            </div>

            <div className="rounded-xl bg-[#07191C] p-2.5 ring-1 ring-[#164A52]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-sky-300">
                  <Wrench className="h-3 w-3" />
                  <span>Bengkel Rekanan</span>
                </span>
                <span className="text-[10px] font-bold text-zinc-300">Lv.{workshopLv}/3</span>
              </div>
              <p className="mt-1 text-[10px] text-zinc-400">
                Diskon servis {workshopLv * 15}% • Awet +{workshopLv * 10}%
              </p>
              {workshopLv < 3 ? (
                <button
                  onClick={handleUpgradeWorkshop}
                  className="mt-2 w-full rounded-lg bg-[#11373F] py-1 text-[10px] font-extrabold text-sky-300"
                >
                  Kontrak ({formatRp((workshopLv + 1) * 3500000)})
                </button>
              ) : (
                <p className="mt-2 text-center text-[10px] font-bold text-sky-300">Maksimal</p>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 2. Jenjang Tier Akun Mitra */}
      <section className="rounded-2xl border border-[#164A52] bg-[#0B2327] p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Award className="h-4 w-4 text-sky-300" />
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">
              Jenjang Tier Akun Mitra
            </h3>
          </div>
          <span className="text-[10px] font-extrabold text-[#64F7B8]">
            Mobil Siap Sewa: {andalanReady} Andalan • {prioritasReady} Prioritas
          </span>
        </div>

        <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">
          1 Mitra = 1 Unit Sewa sesuai jenis kendaraan. Mobil listrik & hybrid (BYO, Wulang, Zenix) wajib{' '}
          <strong className="text-sky-300">Mitra Mobil Tier Andalan</strong> (50 Order, 40j Online, Rating 4,7★, Selesai 90%).
        </p>

        <div className="mt-3 space-y-2">
          {state.drivers.slice(0, 4).map((drv) => {
            const tierMeta = TIER_REQUIREMENTS[drv.tier];
            const isRenting = rentedDriverIds.has(drv.id);
            return (
              <div key={drv.id} className="rounded-xl bg-[#07191C] p-3 ring-1 ring-[#164A52]">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold text-white">
                      {drv.name} •{' '}
                      <span className="text-zinc-300">
                        Mitra {drv.vehicleType}
                        {isRenting ? ' (Sedang Sewa)' : drv.ownedVehicleBonus ? ' (Milik Pribadi +35%)' : ''}
                      </span>
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${tierMeta.badgeColor}`}>
                    {tierMeta.label}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[10px] text-zinc-400">
                  <span>Order: {drv.ordersCompleted}/150</span>
                  <span>Online: {Math.round(drv.onlineHours)}j/120j</span>
                  <span>Rating: {drv.rating.toFixed(1)}★</span>
                  <span>Selesai: {Math.round(drv.completionRate)}%</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Daftar Armada Disewakan */}
      {state.fleet.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#164A52] bg-[#0B2327]/60 p-6 text-center">
          <Car className="mx-auto h-8 w-8 text-zinc-500" />
          <p className="mt-2 text-xs font-extrabold text-white">Belum Ada Armada Rental</p>
          <p className="mt-1 text-[11px] text-zinc-400">
            Beli motor atau mobil untuk disewakan ke mitra dan dapatkan pemasukan pasif harian.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {state.fleet.map((unit) => {
            const isEv = unit.artId.includes('cloud') || unit.artId.includes('byo') || unit.artId.includes('zenix');
            const netDaily =
              Math.round(unit.dailyRate * (unit.contractType === 'rent_to_own' ? 1.25 : 1.0)) +
              (unit.hasGps ? 15000 : 0) +
              (unit.hasDashcam ? 20000 : 0) +
              (isEv ? evChargerLv * 40000 : 0) -
              (unit.hasInsurance ? 20000 : 0);

            const damage = Math.max(5, 100 - unit.condition);
            const rawServiceCost = Math.round(
              damage * 7000 * workshopDiscountMult * (unit.hasInsurance ? 0.75 : 1.0)
            );
            const netServiceCash = Math.max(0, rawServiceCost - (unit.depositHeld ?? 0));

            return (
              <section key={unit.id} className="rounded-2xl border border-[#164A52] bg-[#0B2327] p-3.5">
                <div className="flex items-start gap-3">
                  <div className="w-24 shrink-0 overflow-hidden rounded-xl bg-[#07191C] p-1.5 ring-1 ring-[#164A52]">
                    <VehicleArtwork artId={unit.artId as VehicleArtId} brand={unit.brand} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-1">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="rounded bg-[#11373F] px-1.5 py-0.5 text-[10px] font-extrabold text-zinc-200">
                          {unit.plate}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold ${
                            unit.contractType === 'rent_to_own'
                              ? 'bg-amber-400/20 text-amber-300'
                              : 'bg-sky-500/20 text-sky-300'
                          }`}
                        >
                          {unit.contractType === 'rent_to_own'
                            ? `Hak Milik • ${unit.contractDaysLeft ?? 30} hr`
                            : 'Sewa Harian'}
                        </span>
                      </div>
                      <span className="shrink-0 text-xs font-black text-[#64F7B8]">
                        +{formatRp(netDaily)}/hr
                      </span>
                    </div>

                    <h4 className="mt-1 truncate text-sm font-black text-white">{unit.model}</h4>
                    <p className="truncate text-[11px] text-zinc-400">
                      Penyewa ({unit.category}): <strong className="text-zinc-200">{unit.renterName}</strong> • Total{' '}
                      {formatRp(unit.totalEarned)}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-zinc-400">
                      <span>Disiplin: {(unit.driverDiscipline ?? 90)}%</span>
                      <span>•</span>
                      <span>Deposit: {formatRp((unit.depositHeld ?? 0))}</span>
                    </div>
                  </div>
                </div>

                {/* Tombol Fitur Telematik, Asuransi & Tukar Penyewa */}
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    onClick={() => handleToggleGpsLocal(unit.id)}
                    className={`flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-extrabold ${
                      unit.hasGps
                        ? 'bg-[#11373F] text-[#64F7B8] ring-1 ring-[#64F7B8]/40'
                        : 'bg-[#07191C] text-zinc-400 ring-1 ring-[#164A52]'
                    }`}
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    <span>{unit.hasGps ? 'GPS Aktif (+15 rb/hr)' : 'Pasang GPS (Rp500 rb)'}</span>
                  </button>

                  <button
                    onClick={() => handleToggleDashcamLocal(unit.id)}
                    className={`flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-extrabold ${
                      unit.hasDashcam
                        ? 'bg-[#11373F] text-sky-300 ring-1 ring-sky-400/40'
                        : 'bg-[#07191C] text-zinc-400 ring-1 ring-[#164A52]'
                    }`}
                  >
                    <Video className="h-3.5 w-3.5" />
                    <span>{unit.hasDashcam ? 'Dashcam AI (+20 rb/hr)' : 'Dashcam AI (Rp850 rb)'}</span>
                  </button>
                </div>

                {setState && (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      onClick={() => handleToggleInsurance(unit.id)}
                      className={`flex items-center justify-center gap-1 rounded-xl py-1.5 text-[10px] font-extrabold ${
                        unit.hasInsurance
                          ? 'bg-emerald-500/15 text-[#64F7B8] ring-1 ring-[#64F7B8]/30'
                          : 'bg-[#07191C] text-zinc-400 ring-1 ring-[#164A52]'
                      }`}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>{unit.hasInsurance ? 'All-Risk Aktif (-20 rb/hr)' : 'Aktifkan All-Risk'}</span>
                    </button>

                    <button
                      onClick={() => {
                        sfx.playTap();
                        setSwapUnitId(unit.id);
                      }}
                      className="flex items-center justify-center gap-1 rounded-xl bg-[#07191C] py-1.5 text-[10px] font-extrabold text-amber-300 ring-1 ring-[#164A52]"
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5" />
                      <span>Tukar Penyewa</span>
                    </button>
                  </div>
                )}

                {/* Kondisi & Tombol Servis */}
                <div className="mt-2.5 flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-zinc-400" />
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#07191C]">
                    <div
                      className={`h-full transition-all ${
                        unit.condition < 45
                          ? 'bg-rose-400'
                          : unit.condition < 75
                          ? 'bg-amber-300'
                          : 'bg-[#64F7B8]'
                      }`}
                      style={{ width: `${Math.round(unit.condition)}%` }}
                    />
                  </div>
                  <span className="text-xs font-extrabold text-white">{Math.round(unit.condition)}%</span>
                  <button
                    onClick={() => handleServiceLocal(unit)}
                    className="rounded-lg bg-[#11373F] px-2.5 py-1 text-[11px] font-extrabold text-white"
                  >
                    Servis {unit.condition < 98 ? `(${formatRp(netServiceCash)})` : ''}
                  </button>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Modal Beli Armada + Opsi Kontrak */}
      {showBuyModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center">
          <div className="max-h-[88vh] w-full max-w-[460px] overflow-y-auto rounded-2xl border border-[#164A52] bg-[#0B2327] p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-white">Beli Armada & Atur Kontrak</h3>
              <button
                onClick={() => setShowBuyModal(false)}
                className="rounded-lg bg-[#11373F] p-1.5 text-zinc-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Pilihan Skema Kontrak */}
            <div className="mt-3 rounded-xl bg-[#07191C] p-3 ring-1 ring-[#164A52]">
              <p className="text-[10px] font-extrabold uppercase text-zinc-400">1. Skema Kontrak Mitra</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  onClick={() => setContractType('daily')}
                  className={`rounded-xl p-2 text-left text-[10px] ${
                    contractType === 'daily'
                      ? 'bg-[#64F7B8] font-extrabold text-[#07191C]'
                      : 'bg-[#11373F] text-zinc-300'
                  }`}
                >
                  <p className="font-black">Sewa Harian</p>
                  <p className="mt-0.5 opacity-85">Setoran selamanya, aset milik PT</p>
                </button>
                <button
                  onClick={() => setContractType('rent_to_own')}
                  className={`rounded-xl p-2 text-left text-[10px] ${
                    contractType === 'rent_to_own'
                      ? 'bg-amber-400 font-extrabold text-zinc-950'
                      : 'bg-[#11373F] text-zinc-300'
                  }`}
                >
                  <p className="font-black">Hak Milik (30 Hari)</p>
                  <p className="mt-0.5 opacity-85">Setoran +25%, lunas jadi milik mitra</p>
                </button>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-2 border-t border-[#164A52] pt-2.5 text-[10px]">
                <button
                  onClick={() => setWithDeposit(!withDeposit)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold ${
                    withDeposit ? 'bg-sky-500/20 text-sky-300' : 'bg-[#11373F] text-zinc-400'
                  }`}
                >
                  <CheckCircle2 className="h-3 w-3" />
                  <span>Deposit Jaminan Penyewa</span>
                </button>
                <button
                  onClick={() => setWithInsurance(!withInsurance)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold ${
                    withInsurance ? 'bg-emerald-500/20 text-[#64F7B8]' : 'bg-[#11373F] text-zinc-400'
                  }`}
                >
                  <ShieldCheck className="h-3 w-3" />
                  <span>Asuransi All-Risk</span>
                </button>
              </div>
            </div>

            <div className="mt-3 space-y-2.5">
              {VEHICLE_CATALOG.map((item) => {
                const eligibleCount = state.drivers.filter(
                  (d) => !rentedDriverIds.has(d.id) && isDriverEligible(d, item.category, item.tierReq)
                ).length;
                const depositAmt = withDeposit ? (item.category === 'Mobil' ? 1000000 : 350000) : 0;
                const netCost = Math.max(0, item.cashPrice - depositAmt);
                const estDaily = Math.round(item.dailyRate * (contractType === 'rent_to_own' ? 1.25 : 1.0));

                return (
                  <div key={item.artId} className="rounded-xl bg-[#07191C] p-3 ring-1 ring-[#164A52]">
                    <div className="flex items-center gap-3">
                      <div className="w-20 shrink-0">
                        <VehicleArtwork artId={item.artId} brand={item.brand} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <p className="truncate text-xs font-black text-white">{item.model}</p>
                          <span className="text-[10px] font-extrabold text-[#64F7B8]">
                            +{formatRp(estDaily)}/hr
                          </span>
                        </div>
                        <p className="mt-0.5 text-[10px] text-zinc-400">{item.desc}</p>
                        <p className="mt-1 text-[10px] font-bold text-sky-300">
                          Mitra Siap: {eligibleCount} ({TIER_REQUIREMENTS[item.tierReq].label})
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => handlePurchaseUnit(item)}
                      disabled={eligibleCount === 0}
                      className={`mt-2.5 w-full rounded-xl py-2 text-xs font-extrabold ${
                        eligibleCount > 0
                          ? 'bg-[#64F7B8] text-[#07191C]'
                          : 'bg-[#11373F] text-zinc-500'
                      }`}
                    >
                      {eligibleCount > 0
                        ? `Beli & Sewakan (${formatRp(netCost)})`
                        : `Butuh Mitra ${TIER_REQUIREMENTS[item.tierReq].label}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Modal Tukar Penyewa */}
      {swapUnit && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center">
          <div className="max-h-[80vh] w-full max-w-[440px] overflow-y-auto rounded-2xl border border-[#164A52] bg-[#0B2327] p-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-white">Tukar Penyewa • {swapUnit.model}</h3>
                <p className="text-[11px] text-zinc-400">
                  Syarat: Mitra {swapUnit.category} ({TIER_REQUIREMENTS[swapUnit.tierReq].label})
                </p>
              </div>
              <button
                onClick={() => setSwapUnitId(null)}
                className="rounded-lg bg-[#11373F] p-1.5 text-zinc-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-2">
              {state.drivers
                .filter(
                  (d) =>
                    (!rentedDriverIds.has(d.id) || d.id === swapUnit.renterId) &&
                    isDriverEligible(d, swapUnit.category, swapUnit.tierReq)
                )
                .slice(0, 12)
                .map((drv) => {
                  const isCurrent = drv.id === swapUnit.renterId;
                  return (
                    <div
                      key={drv.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#07191C] p-2.5 ring-1 ring-[#164A52]"
                    >
                      <div>
                        <p className="text-xs font-extrabold text-white">{drv.name}</p>
                        <p className="text-[10px] text-zinc-400">
                          {TIER_REQUIREMENTS[drv.tier].label} • Disiplin {Math.round(drv.completionRate)}% • Rating{' '}
                          {drv.rating.toFixed(1)}★
                        </p>
                      </div>
                      {isCurrent ? (
                        <span className="text-[10px] font-extrabold text-[#64F7B8]">Aktif</span>
                      ) : (
                        <button
                          onClick={() => handleAssignRenter(swapUnit.id, drv)}
                          className="rounded-lg bg-[#64F7B8] px-3 py-1 text-[10px] font-extrabold text-[#07191C]"
                        >
                          Pilih
                        </button>
                      )}
                    </div>
                  );
                })}
            </div>

            <div className="mt-3 flex items-center gap-1.5 text-[10px] text-zinc-400">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              <span>Mitra dengan skor disiplin ≥ 90% membuat keausan komponen 35% lebih awet.</span>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
