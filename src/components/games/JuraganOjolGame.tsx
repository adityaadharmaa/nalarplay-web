'use client';

import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bike,
  Building2,
  Car,
  Coins,
  Diamond,
  Compass,
  Lock,
  Megaphone,
  Sliders,
  Star,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { sfx } from '@/lib/soundEffects';
import {
  INITIAL_OJOL_STATE,
  type CityId,
  type FleetUnit,
  type IncomingTask,
  type OjolGameState,
  type OjolTab,
  type SimSpeed,
} from '@/types/ojol-game';
import {
  CITY_OPTIONS,
  OFFICE_TIERS, getMaxDrivers,
  SERVER_TIERS,
  TIER_REQUIREMENTS,
  createStaffMember,
  VEHICLE_CATALOG,
  type VehicleCatalogItem,
  formatRp,
} from './juragan-ojol/constants';
import { BootLoadingScreen, CompanySetupScreen } from './juragan-ojol/SetupScreens';
import { AkunTab } from './juragan-ojol/tabs/AkunTab';
import { ArmadaTab } from './juragan-ojol/tabs/ArmadaTab';
import { KantorTab } from './juragan-ojol/tabs/KantorTab';
import { PasarTab } from './juragan-ojol/tabs/PasarTab';
import { RadarTab } from './juragan-ojol/tabs/RadarTab';
import { useOjolEngine } from './juragan-ojol/useOjolEngine';
import { VehicleArtwork } from './juragan-ojol/VehicleArtwork';
import { getSupabaseBrowser } from '@/lib/supabaseBrowser';

interface Props {
  portalCoins: number;
  diamonds?: number;
  initialSaveData?: Record<string, unknown> | null;
  onExit: () => void;
  onSaveProgress: (saveData: Record<string, unknown>, highScore: number) => Promise<void>;
  onSpendPortalCoins: (amount: number, reason: string, gameSlug?: string) => Promise<number>;
}

export default function JuraganOjolGame({
  portalCoins,
  diamonds,
  initialSaveData,
  onExit,
  onSaveProgress,
  onSpendPortalCoins,
}: Props) {
  const [bootProgress, setBootProgress] = useState(0);
  const [isBooting, setIsBooting] = useState(true);
  const [activeTab, setActiveTab] = useState<OjolTab>('radar');
  const [showBuyModal, setShowBuyModal] = useState(false);
  const [vehicleFilter, setVehicleFilter] = useState<'all' | 'Motor' | 'Mobil'>('all');
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [renameInput, setRenameInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [showDiamondShop, setShowDiamondShop] = useState(false);
  const [liveDiamonds, setLiveDiamonds] = useState<number>(() => {
    if (typeof diamonds === 'number') return diamonds;
    if (typeof window !== 'undefined') {
      const cached = Number(window.localStorage.getItem('nalarplay_diamonds') || '0');
      if (!Number.isNaN(cached) && cached > 0) return cached;
    }
    return 0;
  });

  useEffect(() => {
    if (typeof diamonds === 'number') {
      setLiveDiamonds(diamonds);
    }
  }, [diamonds]);

  useEffect(() => {
    let active = true;
    const sb = getSupabaseBrowser();
    sb.auth.getUser().then(({ data: { user } }) => {
      if (!user?.id || !active) return;
      sb.from('profiles')
        .select('diamonds')
        .eq('id', user.id)
        .maybeSingle()
        .then(({ data: prof }) => {
          if (active && typeof prof?.diamonds === 'number') {
            setLiveDiamonds(prof.diamonds);
            if (typeof window !== 'undefined') {
              window.localStorage.setItem('nalarplay_diamonds', String(prof.diamonds));
            }
          }
        });
    });

    const onWalletUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ diamonds?: number }>).detail;
      if (typeof detail?.diamonds === 'number') {
        setLiveDiamonds(detail.diamonds);
      }
    };
    window.addEventListener('nalarplay:wallet-updated', onWalletUpdated);
    return () => {
      active = false;
      window.removeEventListener('nalarplay:wallet-updated', onWalletUpdated);
    };
  }, []);

  const { state, setState, speed, setSpeed, toast, showToast, triggerCloudSave } = useOjolEngine(
    initialSaveData,
    onSaveProgress,
    !isBooting
  );

  // Sinkronkan URL & sessionStorage agar refresh tetap di dalam game
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem('nalarplay_active_game', 'juragan-ojol');
      const url = new URL(window.location.href);
      if (url.searchParams.get('game') !== 'juragan-ojol') {
        url.searchParams.set('game', 'juragan-ojol');
        window.history.replaceState(null, '', url.toString());
      }
    }
  }, []);

  useEffect(() => {
    const start = Date.now();
    const timer = setInterval(() => {
      const pct = Math.min(100, Math.round(((Date.now() - start) / 1100) * 100));
      setBootProgress(pct);
      if (pct >= 100) {
        clearInterval(timer);
        setTimeout(() => setIsBooting(false), 120);
      }
    }, 45);
    return () => clearInterval(timer);
  }, []);

  if (isBooting) return <BootLoadingScreen progress={bootProgress} />;

  if (!state.isSetupComplete) {
    return (
      <CompanySetupScreen
        onExit={() => {
          if (typeof window !== 'undefined') {
            window.sessionStorage.removeItem('nalarplay_active_game');
            const url = new URL(window.location.href);
            url.searchParams.delete('game');
            window.history.replaceState(null, '', url.toString());
          }
          onExit();
        }}
        onComplete={async (ptName: string, companyName: string, cityId: CityId) => {
          sfx.playSuccess();
          const nextState: OjolGameState = {
            ...INITIAL_OJOL_STATE,
            isSetupComplete: true,
            ptName,
            companyName,
            cityId,
          };
          setState(nextState);
          await triggerCloudSave(nextState, true);
        }}
      />
    );
  }

  const cityMeta = CITY_OPTIONS.find((c) => c.id === state.cityId) ?? CITY_OPTIONS[0];
  const officeTier = OFFICE_TIERS[state.officeLevel - 1] ?? OFFICE_TIERS[0];
  const totalDrivers = state.motorDrivers + state.carDrivers;
  const isVacancyFull = totalDrivers >= getMaxDrivers(state);
  const currentZoneName = state.officeLevel === 1 ? cityMeta.label : `${cityMeta.region} • ${officeTier.zoneSuffix}`;

  // Cari mitra yang sesuai kategori kendaraan (Motor/Mobil), sesuai Tier, dan belum menyewa unit lain
  const findEligibleDriverFor = (item: VehicleCatalogItem) => {
    const rentedIds = new Set(state.fleet.map((f) => f.renterId).filter(Boolean));
    const rentedNames = new Set(state.fleet.map((f) => f.renterName));
    return state.drivers.find((d) => {
      if (d.vehicleType !== item.category) return false;
      if (rentedIds.has(d.id) || rentedNames.has(d.name)) return false;
      if (item.tierReq === 'prioritas') return d.tier === 'prioritas';
      if (item.tierReq === 'andalan') return d.tier === 'andalan' || d.tier === 'prioritas';
      return true;
    });
  };

  const handleMitraDecision = (task: IncomingTask, approve: boolean) => {
    if (approve && isVacancyFull) {
      sfx.playError();
      showToast('Lowongan penuh! Upgrade kantor untuk menambah kuota mitra.');
      return;
    }
    if (approve && !task.isValidDoc) sfx.playError();
    else sfx.playSuccess();

    setState((prev) => {
      let ratingDelta = 0;
      let motorAdd = 0;
      let carAdd = 0;
      const newDrivers = [...prev.drivers];

      if (approve) {
        if (task.isValidDoc) {
          ratingDelta = prev.rating < 2.5 ? 0.18 : 0.08;
          const vType = task.vehicleType === 'Mobil' ? 'Mobil' : 'Motor';
          if (vType === 'Mobil') carAdd = 1;
          else motorAdd = 1;
          newDrivers.push({
            id: `drv-${Date.now()}-${Math.random()}`,
            name: task.title,
            vehicleType: vType,
            tier: 'reguler',
            ordersCompleted: 0,
            onlineHours: 0,
            rating: 4.6,
            completionRate: 100,
          });
        } else {
          ratingDelta = -0.25;
        }
      } else {
        ratingDelta = task.isValidDoc ? -0.05 : 0.1;
      }

      const nextVerif = prev.dailyVerified + 1;
      const nowFull = prev.motorDrivers + prev.carDrivers + motorAdd + carAdd >= getMaxDrivers(state);

      return {
        ...prev,
        rating: Math.min(5.0, Math.max(0, Number((prev.rating + ratingDelta).toFixed(2)))),
        motorDrivers: prev.motorDrivers + motorAdd,
        carDrivers: prev.carDrivers + carAdd,
        drivers: newDrivers,
        dailyVerified: nextVerif,
        queue: prev.queue.filter((q) => q.id !== task.id && !(nowFull && q.kind === 'mitra')),
        targets: prev.targets.map((t) =>
          t.id === 't2' ? { ...t, current: Math.min(t.target, nextVerif) } : t
        ),
      };
    });

    showToast(
      approve && !task.isValidDoc
        ? 'Dokumen janggal lolos! Rating turun.'
        : approve
        ? 'Mitra baru resmi mengaspal! Kepuasan & rating naik.'
        : 'Lamaran ditolak.'
    );
  };

  const handleIncidentOption = (task: IncomingTask, opt: NonNullable<IncomingTask['options']>[number]) => {
    if (state.cash < opt.cost) {
      sfx.playError();
      showToast('Kas perusahaan tidak mencukupi!');
      return;
    }
    sfx.playTap();
    setState((prev) => {
      const boost = opt.ratingDelta > 0 && prev.rating < 2.5 ? 1.8 : 1;
      const nextRating = Math.min(5.0, Math.max(0, Number((prev.rating + opt.ratingDelta * boost).toFixed(2))));
      return {
        ...prev,
        cash: prev.cash - opt.cost,
        rating: nextRating,
        activeUsers: Math.max(20, prev.activeUsers + (opt.userDelta ?? 0)),
        queue: prev.queue.filter((q) => q.id !== task.id),
      };
    });
    showToast('Tiket operasional selesai ditangani!');
  };

  const handleClaimTarget = (targetId: string) => {
    const item = state.targets.find((t) => t.id === targetId);
    if (!item || item.claimed || item.current < item.target) return;
    sfx.playCoinCash();
    setState((prev) => ({
      ...prev,
      cash: prev.cash + item.rewardCash,
      activeUsers: prev.activeUsers + item.rewardUsers,
      targets: prev.targets.map((t) => (t.id === targetId ? { ...t, claimed: true } : t)),
    }));
    showToast(`Target tercapai! +${formatRp(item.rewardCash)} & +${item.rewardUsers} pengguna baru`);
  };

  const handleBuyVehicle = (item: VehicleCatalogItem, viaCredit: boolean) => {
    if (state.fleet.length >= state.garageSlots) {
      sfx.playError();
      showToast('Garasi penuh! Tambah slot parkir di tab Kantor.');
      return;
    }

    const eligibleDriver = findEligibleDriverFor(item);
    if (!eligibleDriver) {
      sfx.playError();
      const reqLabel = TIER_REQUIREMENTS[item.tierReq].label;
      showToast(`Tidak ada Mitra ${item.category} (${reqLabel}) yang bebas sewa!`);
      return;
    }

    const downPayment = viaCredit ? Math.round(item.cashPrice * 0.25) : item.cashPrice;
    if (state.cash < downPayment) {
      sfx.playError();
      showToast(`Kas kurang! Butuh ${formatRp(downPayment)}.`);
      return;
    }

    sfx.playCoinCash();
    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const plate = `${cityMeta.platePrefix} ${2000 + Math.floor(Math.random() * 7999)} ${letters[Math.floor(Math.random() * letters.length)]}${letters[Math.floor(Math.random() * letters.length)]}`;

    const unit: FleetUnit = {
      id: `flt-${Date.now()}`,
      artId: item.artId,
      brand: item.brand,
      plate,
      model: item.model,
      category: item.category,
      tierReq: item.tierReq,
      status: 'rented',
      dailyRate: item.dailyRate,
      monthlyInstallment: viaCredit ? item.installment : 0,
      remainingInstallment: viaCredit ? item.cashPrice - downPayment : 0,
      totalEarned: 0,
      odometer: 0,
      condition: 100,
      hasGps: state.perks.gpsProAll,
      hasDashcam: false,
      renterId: eligibleDriver.id,
      renterName: eligibleDriver.name,
    };

    setState((prev) => ({ ...prev, cash: prev.cash - downPayment, fleet: [unit, ...prev.fleet] }));
    setShowBuyModal(false);
    showToast(`${item.model} (${plate}) disewa oleh Mitra ${item.category}: ${unit.renterName}!`);
  };

  const handleInstallGear = (unitId: string, gear: 'gps' | 'dashcam') => {
    const cost = gear === 'gps' ? 450000 : 650000;
    if (state.cash < cost) {
      sfx.playError();
      showToast(`Kas kurang! Butuh ${formatRp(cost)}.`);
      return;
    }
    sfx.playSuccess();
    setState((prev) => ({
      ...prev,
      cash: prev.cash - cost,
      fleet: prev.fleet.map((u) =>
        u.id === unitId
          ? {
              ...u,
              hasGps: gear === 'gps' ? true : u.hasGps,
              hasDashcam: gear === 'dashcam' ? true : u.hasDashcam,
            }
          : u
      ),
    }));
    showToast(gear === 'gps' ? 'GPS Tracker terpasang! (+Rp15 rb/hr)' : 'Dashcam AI terpasang! (+Rp20 rb/hr)');
  };

  const handleSpendCoins = async (key: 'autoAdmin' | 'gpsProAll' | 'cashInject' | 'rename', cost: number) => {
    if (busy) return;
    if (portalCoins < cost) {
      sfx.playError();
      showToast('Koin NalarPlay tidak cukup! Top-up di menu Dompet portal.');
      return;
    }
    if (key === 'rename') {
      sfx.playTap();
      setShowRenameModal(true);
      return;
    }
    setBusy(true);
    try {
      const reasons: Record<string, string> = {
        autoAdmin: 'Aktifkan Sistem Auto-Dispatch & CS',
        gpsProAll: 'Pasang Pelacak Satelit Pro Armada',
        cashInject: 'Suntikan Pendanaan Seed Rp12 jt',
      };
      await onSpendPortalCoins(cost, reasons[key], 'juragan-ojol');
      sfx.playCoinCash();
      setState((prev) => {
        if (key === 'autoAdmin') return { ...prev, perks: { ...prev.perks, autoAdmin: true } };
        if (key === 'gpsProAll') {
          return {
            ...prev,
            perks: { ...prev.perks, gpsProAll: true },
            fleet: prev.fleet.map((u) => ({ ...u, hasGps: true })),
          };
        }
        return { ...prev, cash: prev.cash + 12000000 };
      });
      showToast('Upgrade premium berhasil diaktifkan!');
    } catch (e) {
      sfx.playError();
      showToast(e instanceof Error ? e.message : 'Gagal transaksi koin');
    } finally {
      setBusy(false);
    }
  };

  const hourStr = String(Math.floor(state.minuteOfDay / 60)).padStart(2, '0');
  const minStr = String(state.minuteOfDay % 60).padStart(2, '0');

  const filteredCatalog = VEHICLE_CATALOG.filter((v) =>
    vehicleFilter === 'all' ? true : v.category === vehicleFilter
  );

  return (
    <div className="flex min-h-dvh flex-col bg-[#061417] pb-20 text-zinc-100">
      <header className="sticky top-0 z-30 border-b border-[#164A52] bg-[#081F24]/95 px-3.5 pt-2.5 pb-2.5 backdrop-blur">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <button
              onClick={async () => {
                sfx.playTap();
                if (typeof window !== 'undefined') {
                  window.sessionStorage.removeItem('nalarplay_active_game');
                  const url = new URL(window.location.href);
                  url.searchParams.delete('game');
                  window.history.replaceState(null, '', url.toString());
                }
                await triggerCloudSave(state, true);
                onExit();
              }}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0F333A] text-zinc-200 ring-1 ring-[#1D5B65] hover:text-[#64F7B8]"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="truncate text-sm font-extrabold tracking-tight text-white">{state.companyName}</h1>
                <span className="shrink-0 rounded bg-[#64F7B8]/15 px-1.5 py-0.5 text-[9px] font-bold text-[#64F7B8]">
                  Lv.{state.officeLevel}
                </span>
              </div>
              <p className="truncate text-[10px] text-zinc-400">
                {state.ptName} • Hari {state.day} ({hourStr}:{minStr})
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                sfx.playTap();
                setActiveTab('akun');
                showToast('Menampilkan Fitur Eksklusif Berlian di tab Akun');
                setTimeout(() => {
                  document.getElementById('diamond-perks-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 80);
              }}
              title="Buka Toko Berlian Juragan"
              className="flex items-center gap-1 rounded-full border border-cyan-400/40 bg-cyan-950/85 px-2.5 py-1 text-[11px] font-black text-cyan-300 transition hover:border-cyan-300 hover:bg-cyan-900/90 active:scale-95"
            >
              <Diamond className="h-3 w-3 text-cyan-300" />
              <span>{liveDiamonds.toLocaleString('id-ID')}</span>
              <span className="ml-0.5 rounded bg-cyan-400/20 px-1 text-[9px] text-[#64F7B8]">+</span>
            </button>
            <button
              onClick={() => {
                const next = !state.settings.soundEnabled;
                sfx.enabled = next;
                if (next) sfx.playTap();
                setState((prev) => ({ ...prev, settings: { ...prev.settings, soundEnabled: next } }));
              }}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0F333A] text-zinc-300 ring-1 ring-[#1D5B65]"
            >
              {state.settings.soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-[#64F7B8]" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-zinc-500" />
              )}
            </button>

            <div className="text-right">
              <p className="text-xs font-black text-[#64F7B8]">{formatRp(state.cash)}</p>
              <p className="text-[9px] text-zinc-400">Kas PT</p>
            </div>

            <div className="flex items-center gap-1 rounded-xl bg-amber-400/15 px-2 py-1.5 text-xs font-extrabold text-amber-300 ring-1 ring-amber-400/30">
              <Coins className="h-3.5 w-3.5" />
              <span>{portalCoins}</span>
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl bg-[#0B272D] px-2.5 py-1.5 ring-1 ring-[#164A52]">
          <div className="flex items-center gap-3 text-[11px]">
            <span className="flex items-center gap-1 font-bold text-amber-300">
              <Star className={`h-3.5 w-3.5 ${state.rating > 0 ? 'fill-current' : ''}`} />
              {state.rating.toFixed(1)}
            </span>
            <span className="flex items-center gap-1 font-semibold text-zinc-200">
              <Users className="h-3.5 w-3.5 text-[#64F7B8]" />
              {state.activeUsers.toLocaleString('id-ID')}
            </span>
            <span className="flex items-center gap-1 font-semibold text-zinc-200">
              <Bike className="h-3.5 w-3.5 text-sky-400" />
              {totalDrivers}/{getMaxDrivers(state)}
            </span>
          </div>

          <div className="flex items-center gap-1">
            {([0, 1, 2, 4] as SimSpeed[]).map((spd) => (
              <button
                key={spd}
                onClick={() => {
                  sfx.playTap();
                  setSpeed(spd);
                }}
                className={`rounded-lg px-2 py-1 text-[10px] font-extrabold transition ${
                  speed === spd ? 'bg-[#64F7B8] text-[#07191C]' : 'bg-[#11373F] text-zinc-300 hover:text-white'
                }`}
              >
                {spd === 0 ? 'Jeda' : `${spd}×`}
              </button>
            ))}
          </div>
        </div>

        <div
          className={`mt-2 flex items-center justify-between rounded-xl px-2.5 py-1.5 text-[11px] ${
            state.currentEvent.severity === 'danger'
              ? 'bg-rose-950/70 text-rose-200 ring-1 ring-rose-500/40'
              : state.currentEvent.severity === 'warning'
              ? 'bg-amber-950/70 text-amber-200 ring-1 ring-amber-500/40'
              : state.currentEvent.severity === 'bonus'
              ? 'bg-emerald-950/70 text-emerald-200 ring-1 ring-emerald-500/40'
              : 'bg-[#0B272D] text-zinc-300'
          }`}
        >
          <span className="truncate font-bold">{state.currentEvent.title}</span>
          <span className="shrink-0 text-[10px] font-semibold opacity-90">
            Order {Math.round(state.currentEvent.demandMult * (state.diamondPerks?.priorityOrder ? 1.35 : 1) * 100)}% • Tarif {Math.round(state.currentEvent.tariffMult * (state.diamondPerks?.tariffSultan ? 1.3 : 1) * 100)}%
          </span>
        </div>
      </header>

      {activeTab === 'radar' && (
        <RadarTab
          state={state}
          currentZoneName={currentZoneName}
          maxDrivers={getMaxDrivers(state)}
          isVacancyFull={isVacancyFull}
          onSwitchTab={setActiveTab}
          onMitraDecision={handleMitraDecision}
          onIncidentOption={handleIncidentOption}
          onApproveItProposal={(task, approve) => {
            if (!approve) {
              sfx.playTap();
              setState((prev) => ({ ...prev, queue: prev.queue.filter((q) => q.id !== task.id) }));
              showToast("Proposal scaling server ditunda.");
              return;
            }
            const cost = task.proposalCost || 0;
            const targetTier = task.targetServerTier || state.serverTier + 1;
            if (state.cash < cost) {
              sfx.playError();
              showToast(`Kas kurang! Butuh ${formatRp(cost)}.`);
              return;
            }
            sfx.playSuccess();
            setState((prev) => ({
              ...prev,
              cash: prev.cash - cost,
              serverTier: Math.max(prev.serverTier, targetTier),
              queue: prev.queue.filter((q) => q.id !== task.id),
            }));
            showToast(`Server berhasil di-scale ke Tier ${targetTier}!`);
          }}
          onClaimTarget={handleClaimTarget}
        />
      )}

      {activeTab === 'pasar' && (
        <PasarTab
          state={state}
          onLaunchCampaign={(camp) => {
            if (state.activeCampaigns.some((c) => c.id === camp.id)) {
              sfx.playError();
              showToast('Campaign ini sedang berjalan!');
              return;
            }
            if (state.cash < camp.dailyCost) {
              sfx.playError();
              showToast(`Kas kurang! Butuh minimal ${formatRp(camp.dailyCost)}.`);
              return;
            }
            sfx.playSuccess();
            setState((prev) => ({
              ...prev,
              cash: prev.cash - camp.dailyCost,
              activeCampaigns: [
                ...prev.activeCampaigns,
                {
                  id: camp.id,
                  name: camp.name,
                  dailyCost: camp.dailyCost,
                  userGainPerDay: camp.userGainPerDay,
                  demandBoost: camp.demandBoost,
                  daysLeft: camp.duration,
                },
              ],
            }));
            showToast(`Campaign "${camp.name}" diluncurkan!`);
          }}
          onChangeCommission={(rate) => setState((prev) => ({ ...prev, commissionRate: rate }))}
          onUpgradeStaff={(key, title, cost, nextLv) => {
            if (state.cash < cost) {
              sfx.playError();
              showToast(`Kas kurang! Butuh ${formatRp(cost)}.`);
              return;
            }
            sfx.playSuccess();
            setState((prev) => ({
              ...prev,
              cash: prev.cash - cost,
              staff: { ...prev.staff, [key]: nextLv },
              staffRoster: [...prev.staffRoster, createStaffMember(key, nextLv)],
            }));
            showToast(`${title} ditingkatkan ke Lv.${nextLv}!`);
          }}
        />
      )}

      {activeTab === 'armada' && (
        <ArmadaTab setState={setState} showToast={showToast}
          state={state}
          onOpenBuyModal={() => setShowBuyModal(true)}
          onServiceVehicle={(unitId) => {
            if (state.cash < 350000) {
              sfx.playError();
              showToast('Kas kurang untuk servis (Rp350 rb).');
              return;
            }
            sfx.playSuccess();
            setState((prev) => ({
              ...prev,
              cash: prev.cash - 350000,
              fleet: prev.fleet.map((u) => (u.id === unitId ? { ...u, condition: 100 } : u)),
            }));
            showToast('Unit selesai diservis!');
          }}
          onInstallGear={handleInstallGear}
        />
      )}

      {activeTab === 'kantor' && (
        <KantorTab setState={setState} showToast={showToast}
          state={state}
          currentZoneName={currentZoneName}
          onUpgradeOffice={(cost, nextName) => {
            if (state.cash < cost) {
              sfx.playError();
              showToast(`Kas kurang! Butuh ${formatRp(cost)}.`);
              return;
            }
            sfx.playSuccess();
            setState((prev) => ({
              ...prev,
              cash: prev.cash - cost,
              officeLevel: prev.officeLevel + 1,
              garageSlots: prev.garageSlots + 2,
            }));
            showToast(`Ekspansi berhasil! Pindah ke ${nextName}!`);
          }}
          onScaleServer={(tier, cost, name) => {
            if (state.cash < cost) {
              sfx.playError();
              showToast(`Kas kurang! Butuh ${formatRp(cost)}.`);
              return;
            }
            sfx.playSuccess();
            setState((prev) => ({ ...prev, cash: prev.cash - cost, serverTier: tier }));
            showToast(`Infrastruktur server ditingkatkan ke ${name}!`);
          }}
          onToggleAutoScale={() =>
            setState((prev) => ({ ...prev, autoScaleServer: !prev.autoScaleServer }))
          }
          onSetAutoScaleMax={(maxTier) =>
            setState((prev) => ({ ...prev, autoScaleMaxTier: maxTier }))
          }
          onOpenRegionalBranch={(cost) => { if (state.cash < cost) { sfx.playError(); showToast(`Kas kurang! Butuh ${formatRp(cost)}.`); return; } sfx.playSuccess(); setState((prev) => ({ ...prev, cash: prev.cash - cost, bonusDriverSlots: (prev.bonusDriverSlots || 0) + 30, regionalBranches: (prev.regionalBranches || 0) + 1, garageSlots: prev.garageSlots + 1 })); showToast("Cabang Regional baru dibuka (+30 kuota mitra)!"); }} onAddGarageSlot={(cost) => {
            if (state.cash < cost) {
              sfx.playError();
              showToast(`Kas kurang! Butuh ${formatRp(cost)}.`);
              return;
            }
            sfx.playSuccess();
            setState((prev) => ({ ...prev, cash: prev.cash - cost, garageSlots: prev.garageSlots + 1 }));
            showToast('+1 Slot garasi ditambahkan!');
          }}
        />
      )}

      {activeTab === 'akun' && (
        <AkunTab
          state={state}
          portalCoins={portalCoins}
            diamonds={liveDiamonds}
            onDiamondsUpdated={(next) => setLiveDiamonds(next)}
            setState={setState}
            triggerCloudSave={triggerCloudSave}
            showToast={showToast}
          busy={busy}
          onSpendCoins={handleSpendCoins}
          onToggleAutoService={() =>
            setState((prev) => ({ ...prev, settings: { ...prev.settings, autoService: !prev.settings.autoService } }))
          }
          onManualSave={() => triggerCloudSave(state, false)}
          onResetGame={async () => {
            if (typeof window !== 'undefined') {
              window.localStorage.removeItem('nalarplay_ojol_local_backup');
            }
            await triggerCloudSave(INITIAL_OJOL_STATE, false);
            showToast('Silakan dirikan PT baru!');
          }}
        />
      )}

      {showBuyModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-3">
          <div className="flex max-h-[85dvh] w-full max-w-[460px] flex-col rounded-3xl border border-[#164A52] bg-[#0B2327] p-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#164A52] pb-3">
              <div>
                <h3 className="text-sm font-black text-white">Showroom & Katalog Armada</h3>
                <p className="text-[10px] text-zinc-400">BYO, Wulang & Toyoda siap disewakan sesuai jenis SIM mitra</p>
              </div>
              <button
                onClick={() => setShowBuyModal(false)}
                className="rounded-full bg-[#11373F] px-3 py-1 text-xs font-bold text-zinc-300"
              >
                Tutup
              </button>
            </div>

            <div className="mt-2.5 flex gap-1.5">
              {(['all', 'Motor', 'Mobil'] as const).map((cat) => (
                <button
                  key={cat}
                  onClick={() => {
                    sfx.playTap();
                    setVehicleFilter(cat);
                  }}
                  className={`rounded-lg px-3 py-1 text-[11px] font-extrabold ${
                    vehicleFilter === cat ? 'bg-[#64F7B8] text-[#07191C]' : 'bg-[#11373F] text-zinc-300'
                  }`}
                >
                  {cat === 'all' ? 'Semua Unit' : cat}
                </button>
              ))}
            </div>

            <div className="mt-3 space-y-3 overflow-y-auto pr-0.5">
              {filteredCatalog.map((v) => {
                const req = TIER_REQUIREMENTS[v.tierReq];
                const candidateDriver = findEligibleDriverFor(v);

                return (
                  <div key={v.model} className="rounded-2xl border border-[#164A52] bg-[#07191C] p-3">
                    <VehicleArtwork artId={v.artId} brand={v.brand} />

                    <div className="mt-2.5 flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-[#11373F] px-1.5 py-0.5 text-[10px] font-bold text-[#64F7B8]">
                            Mitra {v.category}
                          </span>
                          <span className={`rounded-full px-2 py-0.5 text-[9px] font-extrabold ${req.badgeColor}`}>
                            Syarat: {req.label}
                          </span>
                        </div>
                        <h4 className="mt-1 text-sm font-extrabold text-white">{v.model}</h4>
                        <p className="mt-0.5 text-[11px] text-zinc-400">{v.desc}</p>
                        {candidateDriver && (
                          <p className="mt-1 text-[10px] font-bold text-sky-300">
                            Calon Penyewa: {candidateDriver.name} ({candidateDriver.vehicleType})
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 text-xs font-extrabold text-emerald-400">
                        +{formatRp(v.dailyRate)}/hr
                      </span>
                    </div>

                    {candidateDriver ? (
                      <div className="mt-2.5 grid grid-cols-2 gap-2">
                        <button
                          onClick={() => handleBuyVehicle(v, false)}
                          className="rounded-xl bg-[#64F7B8] py-2 text-xs font-extrabold text-[#07191C]"
                        >
                          Tunai {formatRp(v.cashPrice)}
                        </button>
                        <button
                          onClick={() => handleBuyVehicle(v, true)}
                          className="rounded-xl bg-[#11373F] py-2 text-xs font-extrabold text-white"
                        >
                          DP 25% ({formatRp(v.cashPrice * 0.25)})
                        </button>
                      </div>
                    ) : (
                      <div className="mt-2.5 flex items-center justify-center gap-1.5 rounded-xl bg-zinc-900/90 py-2 text-[11px] font-bold text-amber-300 ring-1 ring-amber-400/20">
                        <Lock className="h-3.5 w-3.5" />
                        <span>
                          Butuh Mitra {v.category} {req.label} bebas sewa
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {showRenameModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-[400px] rounded-3xl border border-[#164A52] bg-[#0B2327] p-4 shadow-2xl">
            <h3 className="text-sm font-black text-white">Rebranding Nama Aplikasi (30 Koin)</h3>
            <input
              type="text"
              value={renameInput}
              onChange={(e) => setRenameInput(e.target.value)}
              placeholder={state.companyName}
              className="mt-3 w-full rounded-xl border border-[#164A52] bg-[#07191C] px-3 py-2 text-xs text-white focus:border-[#64F7B8] focus:outline-none"
            />
            <div className="mt-3 flex justify-end gap-2">
              <button
                onClick={() => setShowRenameModal(false)}
                className="rounded-xl bg-[#11373F] px-3.5 py-2 text-xs font-bold text-zinc-300"
              >
                Batal
              </button>
              <button
                onClick={async () => {
                  const clean = renameInput.trim();
                  if (!clean) return;
                  setBusy(true);
                  try {
                    await onSpendPortalCoins(30, `Rebranding: ${clean}`, 'juragan-ojol');
                    sfx.playSuccess();
                    setState((prev) => ({ ...prev, companyName: clean }));
                    setRenameInput('');
                    setShowRenameModal(false);
                    showToast('Nama aplikasi diperbarui!');
                  } catch (e) {
                    sfx.playError();
                    showToast(e instanceof Error ? e.message : 'Gagal');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-zinc-950"
              >
                Simpan (30 Koin)
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#0A353B] px-4 py-2 text-xs font-bold text-white shadow-lg ring-1 ring-[#64F7B8]/40">
          {toast}
        </div>
      )}

      <nav className="fixed bottom-0 left-1/2 z-40 flex w-full max-w-[480px] -translate-x-1/2 items-center justify-around border-t border-[#164A52] bg-[#081F24]/95 px-1.5 py-2 backdrop-blur">
        {[
          { key: 'radar' as const, label: 'Radar', icon: Compass, badge: state.queue.length },
          { key: 'pasar' as const, label: 'Pasar', icon: Megaphone, badge: 0 },
          { key: 'armada' as const, label: 'Armada', icon: Car, badge: 0 },
          { key: 'kantor' as const, label: 'Kantor', icon: Building2, badge: 0 },
          { key: 'akun' as const, label: 'Akun', icon: Sliders, badge: 0 },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => {
                sfx.playTap();
                setActiveTab(tab.key);
              }}
              className={`relative flex flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-[10px] font-bold transition ${
                active ? 'bg-[#64F7B8]/15 text-[#64F7B8]' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
              {tab.badge > 0 && (
                <span className="absolute -top-0.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-black text-white">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>
</div>
  );
}
