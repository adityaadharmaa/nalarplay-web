'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Bike,
  Building2,
  Car,
  CheckCircle2,
  Clock,
  Coins,
  Compass,
  MapPin,
  Megaphone,
  Plus,
  Rocket,
  Save,
  Sliders,
  Star,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { sfx } from '@/lib/soundEffects';
import {
  INITIAL_OJOL_STATE,
  WORLD_EVENTS,
  type ActiveCampaign,
  type CityId,
  type FleetUnit,
  type IncomingTask,
  type OjolGameState,
  type OjolTab,
  type SimSpeed,
} from '@/types/ojol-game';

const LiveCityMap = dynamic(() => import('./LiveCityMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-44 items-center justify-center rounded-2xl border border-[#164A52] bg-[#0B2327] text-xs text-zinc-400">
      Menghubungkan satelit peta kota...
    </div>
  ),
});

interface Props {
  portalCoins: number;
  initialSaveData?: Record<string, unknown> | null;
  onExit: () => void;
  onSaveProgress: (saveData: Record<string, unknown>, highScore: number) => Promise<void>;
  onSpendPortalCoins: (amount: number, reason: string, gameSlug?: string) => Promise<number>;
}

const CITY_OPTIONS: { id: CityId; label: string; region: string; platePrefix: string }[] = [
  { id: 'bali', label: 'Jimbaran & Kuta Selatan', region: 'Bali', platePrefix: 'DK' },
  { id: 'jakarta', label: 'Kuningan & Sudirman', region: 'DKI Jakarta', platePrefix: 'B' },
  { id: 'bandung', label: 'Dago & Pusat Kota', region: 'Bandung', platePrefix: 'D' },
  { id: 'surabaya', label: 'Tunjungan & Pusat Kota', region: 'Surabaya', platePrefix: 'L' },
];

const OFFICE_TIERS = [
  { level: 1, name: 'Posko Rintis', zoneSuffix: 'Kecamatan Awal', maxDrivers: 8, upgradeCost: 0 },
  { level: 2, name: 'Kantor Cabang Kota', zoneSuffix: 'Area Kota & Bandara', maxDrivers: 20, upgradeCost: 18000000 },
  { level: 3, name: 'Hub Metropolitan', zoneSuffix: 'Wilayah Raya', maxDrivers: 45, upgradeCost: 55000000 },
  { level: 4, name: 'Menara HQ Nusantara', zoneSuffix: 'Ekspansi Nasional', maxDrivers: 100, upgradeCost: 150000000 },
];

const CAMPAIGN_CATALOG = [
  {
    id: 'brosur',
    name: 'Sebar Brosur & Komunitas Kampus',
    dailyCost: 120000,
    userGainPerDay: 22,
    demandBoost: 0.25,
    duration: 3,
    desc: 'Cocok untuk tahap awal: murah dan stabil menambah pengguna lokal.',
  },
  {
    id: 'voucher_new',
    name: 'Voucher Pengguna Baru Rp10 rb',
    dailyCost: 350000,
    userGainPerDay: 55,
    demandBoost: 0.55,
    duration: 3,
    desc: 'Bakar uang terukur untuk memancing orderan harian pertama.',
  },
  {
    id: 'ads_sosmed',
    name: 'Iklan Geo-Target Instagram & TikTok',
    dailyCost: 750000,
    userGainPerDay: 110,
    demandBoost: 0.9,
    duration: 4,
    desc: 'Lonjakan pengguna baru cepat; pastikan jumlah mitra mencukupi!',
  },
  {
    id: 'flash_sale',
    name: 'Campaign Ongkir Rp1 (Bakar Uang)',
    dailyCost: 1600000,
    userGainPerDay: 220,
    demandBoost: 1.5,
    duration: 2,
    desc: 'Ledakan order masif untuk merebut pasar dari kompetitor.',
  },
];

const VEHICLE_CATALOG = [
  { model: 'Hondo Beot Street', category: 'Motor' as const, cashPrice: 17500000, dailyRate: 85000, installment: 1150000 },
  { model: 'Yamaho N-Maxi 155', category: 'Motor' as const, cashPrice: 31000000, dailyRate: 135000, installment: 1950000 },
  { model: 'Daihatsi Aylo 1.2', category: 'Mobil' as const, cashPrice: 130000000, dailyRate: 340000, installment: 4200000 },
  { model: 'Toyoda Avanzo Veloz', category: 'Mobil' as const, cashPrice: 235000000, dailyRate: 510000, installment: 6900000 },
];

const ACHIEVEMENTS = [
  { id: 'seed_founder', label: 'Founder Rintis' },
  { id: 'users_200', label: '200 Pengguna' },
  { id: 'users_1000', label: '1.000 Pengguna' },
  { id: 'orders_50', label: '50 Trip Sukses' },
  { id: 'orders_300', label: '300 Trip Sukses' },
  { id: 'drivers_8', label: 'Posko Penuh 8/8' },
  { id: 'first_rental', label: 'Unit Rental 1' },
  { id: 'office_2', label: 'Kantor Cabang' },
  { id: 'rating_49', label: 'Layanan ★ 4,9' },
];

const APPLICANT_NAMES = ['Made Wirawan', 'Nyoman Arta', 'Putri Maharani', 'Kadek Bagus', 'Rizky Hidayat', 'Siti Nurhaliza', 'Ketut Suardana', 'Ayu Lestari'];
const RENTER_NAMES = ['Bli Komang', 'Mas Dimas', 'Mbak Sari', 'Pak Hendra', 'Bli Gede', 'Bu Ratna'];

function formatRp(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}Rp${(abs / 1_000_000_000).toFixed(2).replace('.', ',')} M`;
  if (abs >= 1_000_000) return `${sign}Rp${(abs / 1_000_000).toFixed(1).replace('.', ',')} jt`;
  if (abs >= 1_000) return `${sign}Rp${Math.round(abs / 1_000)} rb`;
  return `${sign}Rp${Math.round(abs)}`;
}

function hydrateState(raw?: Record<string, unknown> | null): OjolGameState {
  if (!raw || typeof raw !== 'object' || !('activeUsers' in raw)) {
    return INITIAL_OJOL_STATE;
  }
  const hasCompany = Boolean(raw.companyName && String(raw.companyName).trim().length > 0);
  return {
    ...INITIAL_OJOL_STATE,
    ...(raw as Partial<OjolGameState>),
    isSetupComplete: typeof raw.isSetupComplete === 'boolean' ? raw.isSetupComplete : hasCompany,
    ptName: typeof raw.ptName === 'string' && raw.ptName ? raw.ptName : `PT ${raw.companyName || 'Nalar Trans'}`,
    staff: { ...INITIAL_OJOL_STATE.staff, ...((raw.staff as OjolGameState['staff']) || {}) },
    perks: { ...INITIAL_OJOL_STATE.perks, ...((raw.perks as OjolGameState['perks']) || {}) },
    settings: { ...INITIAL_OJOL_STATE.settings, ...((raw.settings as OjolGameState['settings']) || {}) },
    activeCampaigns: Array.isArray(raw.activeCampaigns) ? (raw.activeCampaigns as ActiveCampaign[]) : [],
    currentEvent: (raw.currentEvent as OjolGameState['currentEvent']) || WORLD_EVENTS[0],
    fleet: Array.isArray(raw.fleet) ? (raw.fleet as FleetUnit[]) : [],
    queue: Array.isArray(raw.queue) ? (raw.queue as IncomingTask[]) : INITIAL_OJOL_STATE.queue,
    targets: Array.isArray(raw.targets) ? (raw.targets as OjolGameState['targets']) : INITIAL_OJOL_STATE.targets,
    unlockedAchievements: Array.isArray(raw.unlockedAchievements)
      ? (raw.unlockedAchievements as string[])
      : INITIAL_OJOL_STATE.unlockedAchievements,
  };
}

function buildScenarioTask(seed: number, allowMitra: boolean): IncomingTask {
  if (allowMitra && seed % 2 === 0) {
    const isValid = seed % 3 !== 0;
    const isCar = seed % 4 === 0;
    const name = APPLICANT_NAMES[seed % APPLICANT_NAMES.length];
    return {
      id: `mitra-${Date.now()}-${seed}`,
      kind: 'mitra',
      title: name,
      subtitle: isCar ? 'Lamaran Mitra Mobil • MPV' : 'Lamaran Mitra Motor • Matic',
      detail: isValid
        ? 'SIM & STNK aktif, SKCK terlampir, dan foto kendaraan sesuai standar.'
        : 'Peringatan: Masa berlaku SIM sudah kedaluwarsa & plat nomor berbeda!',
      badge: isValid ? 'Berkas Valid' : 'Berkas Janggal',
      isValidDoc: isValid,
      vehicleType: isCar ? 'Mobil' : 'Motor',
      timeLeft: 100,
    };
  }

  const incidents: Omit<IncomingTask, 'id' | 'timeLeft'>[] = [
    {
      kind: 'komplain',
      title: 'Pelanggan • Pin Jemput Meleset',
      subtitle: 'Sengketa Titik Jemput',
      detail: 'Titik GPS di gang sempit tidak bisa dilalui mobil, pelanggan minta dijemput ke lobi utama.',
      badge: 'Tiket Komplain',
      options: [
        { label: 'Voucher Rp15 rb', cost: 15000, ratingDelta: 0.04, userDelta: 2, desc: 'Pelanggan puas, rating naik' },
        { label: 'Tolak Kompensasi', cost: 0, ratingDelta: -0.08, userDelta: -4, desc: 'Hemat kas, rating turun' },
      ],
    },
    {
      kind: 'insiden',
      title: 'Razia Zona Bandara & Stasiun',
      subtitle: 'Insiden Lapangan Mitra',
      detail: 'Satu mitra terkena penertiban saat menjemput penumpang di area larangan.',
      badge: 'Darurat Lapangan',
      options: [
        { label: 'Bantu Denda Rp75 rb', cost: 75000, ratingDelta: 0.05, desc: 'Mitra tetap aktif narik' },
        { label: 'Biarkan Tanggung Sendiri', cost: 0, ratingDelta: -0.1, desc: 'Moral mitra turun' },
      ],
    },
    {
      kind: 'komplain',
      title: 'Pesanan Terlambat Saat Macet',
      subtitle: 'Komplain Waktu Tunggu',
      detail: 'Pengguna menunggu 22 menit karena pengalihan arus lalu lintas.',
      badge: 'Tiket Komplain',
      options: [
        { label: 'Diskon Tarif Rp20 rb', cost: 20000, ratingDelta: 0.04, userDelta: 3, desc: 'Jaga retensi pengguna' },
        { label: 'Kirim Permintaan Maaf', cost: 0, ratingDelta: -0.06, userDelta: -3, desc: 'Risiko churn pengguna' },
      ],
    },
  ];

  const picked = incidents[seed % incidents.length];
  return {
    ...picked,
    id: `inc-${Date.now()}-${seed}`,
    timeLeft: 100,
  };
}

export default function JuraganOjolGame({
  portalCoins,
  initialSaveData,
  onExit,
  onSaveProgress,
  onSpendPortalCoins,
}: Props) {
  const [state, setState] = useState<OjolGameState>(() => hydrateState(initialSaveData));

  // Animasi Loading saat game pertama kali dibuka
  const [bootProgress, setBootProgress] = useState(0);
  const [isBooting, setIsBooting] = useState(true);

  // Form Pendirian PT / Perusahaan Baru
  const [ptInput, setPtInput] = useState('PT Nalar Trans Nusantara');
  const [appInput, setAppInput] = useState('NalarRide');
  const [cityInput, setCityInput] = useState<CityId>('bali');

  const [speed, setSpeed] = useState<SimSpeed>(1);
  const [activeTab, setActiveTab] = useState<OjolTab>('radar');
  const [showBuyModal, setShowBuyModal] = useState(false);
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [renameInput, setRenameInput] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const tickRef = useRef(0);
  const latestRef = useRef(state);
  latestRef.current = state;

  useEffect(() => {
    sfx.enabled = state.settings.soundEnabled;
  }, [state.settings.soundEnabled]);

  // Animasi Booting Layar Game (~1.6 detik)
  useEffect(() => {
    const start = Date.now();
    const duration = 1550;
    const timer = setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.min(100, Math.round((elapsed / duration) * 100));
      setBootProgress(pct);
      if (pct >= 100) {
        clearInterval(timer);
        setTimeout(() => setIsBooting(false), 180);
      }
    }, 45);
    return () => clearInterval(timer);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  }, []);

  const triggerCloudSave = useCallback(
    async (target: OjolGameState, silent = false) => {
      try {
        const stamped: OjolGameState = {
          ...target,
          lastSavedAt: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
        };
        setState(stamped);
        await onSaveProgress(stamped as unknown as Record<string, unknown>, Math.floor(stamped.totalRevenue));
        if (!silent) showToast('Progres tersimpan ke cloud NalarPlay!');
      } catch {
        if (!silent) showToast('Gagal menyimpan ke server.');
      }
    },
    [onSaveProgress, showToast]
  );

  // Simulation Engine — Ritme nyaman: 10 menit game setiap 1.2 detik pada kecepatan 1x (~2.8 menit/hari)
  useEffect(() => {
    if (isBooting || !state.isSetupComplete || speed === 0) return;

    const intervalMs = Math.round(1200 / speed);

    const interval = setInterval(() => {
      tickRef.current += 1;
      const step = tickRef.current;

      setState((prev) => {
        const minsPerTick = 10; // 144 tick per hari (24 jam)
        let nextMinute = prev.minuteOfDay + minsPerTick;
        let nextDay = prev.day;
        let isNewDay = false;

        if (nextMinute >= 1440) {
          nextMinute -= 1440;
          nextDay += 1;
          isNewDay = true;
        }

        const totalDrivers = prev.motorDrivers + prev.carDrivers;
        const officeTier = OFFICE_TIERS[prev.officeLevel - 1] ?? OFFICE_TIERS[0];

        const campaignDemandBoost = prev.activeCampaigns.reduce((s, c) => s + c.demandBoost, 0);
        const campaignUsersPerDay = prev.activeCampaigns.reduce((s, c) => s + c.userGainPerDay, 0);

        const hour = Math.floor(nextMinute / 60);
        const isPeakHour = (hour >= 7 && hour <= 9) || (hour >= 16 && hour <= 19);
        const peakMult = isPeakHour ? 1.45 : hour >= 0 && hour <= 5 ? 0.2 : 0.95;

        const expectedDailyOrders =
          prev.activeUsers * 0.11 * prev.currentEvent.demandMult * (1 + campaignDemandBoost);
        const demandThisTick = (expectedDailyOrders / 144) * peakMult;

        const strikePenalty = prev.currentEvent.id === 'fuel_hike' && prev.commissionRate > 15 ? 0.5 : 1.0;
        const commSupplyPenalty = prev.commissionRate > 20 ? 0.75 : 1.0;
        const effectiveDrivers = totalDrivers * prev.currentEvent.supplyMult * strikePenalty * commSupplyPenalty;
        const driverCapacityThisTick = effectiveDrivers * 0.08;

        const serverMaxPerTick = prev.staff.itServer * 0.7 + 0.5;
        const loadPct = Math.min(100, Math.round((demandThisTick / Math.max(0.2, serverMaxPerTick)) * 100));
        const serverCrash = loadPct >= 98;

        const rawCompleted = serverCrash
          ? 0
          : Math.min(demandThisTick, driverCapacityThisTick, serverMaxPerTick);

        const wholeOrders = Math.floor(rawCompleted) + (Math.random() < rawCompleted % 1 ? 1 : 0);
        const unfulfilled = Math.max(0, demandThisTick - driverCapacityThisTick);
        const wholeMissed = unfulfilled > 0.15 && Math.random() < 0.22 ? 1 : 0;

        if (wholeOrders > 0 && speed <= 2) {
          sfx.playOrderPing();
        }

        const avgFare = Math.round(18000 * prev.currentEvent.tariffMult);
        const commissionEarned = Math.round(wholeOrders * avgFare * (prev.commissionRate / 100));

        let rentalEarned = 0;
        const nextFleet = prev.fleet.map((u) => {
          const earn = Math.round(u.dailyRate / 144);
          rentalEarned += earn;
          const nextCond = Math.max(15, Number((u.condition - 0.04).toFixed(2)));
          const autoFixed = prev.settings.autoService && nextCond < 45 && prev.cash > 400000;
          return {
            ...u,
            totalEarned: u.totalEarned + earn,
            odometer: u.odometer + 1,
            condition: autoFixed ? 100 : nextCond,
          };
        });

        const autoServiceCost = nextFleet.reduce((acc, u, idx) => {
          const old = prev.fleet[idx];
          if (old && u.condition === 100 && old.condition < 45) return acc + 350000;
          return acc;
        }, 0);

        let dailyExpenses = autoServiceCost;
        let nextUsers = prev.activeUsers;
        let nextCampaigns = prev.activeCampaigns;
        let nextEvent = prev.currentEvent;
        let nextTargets = prev.targets;
        let nextRating = prev.rating;

        if (wholeMissed > 0) {
          nextRating = Math.max(1.0, Number((nextRating - 0.02).toFixed(2)));
        } else if (wholeOrders > 0 && step % 10 === 0) {
          nextRating = Math.min(5.0, Number((nextRating + 0.01).toFixed(2)));
        }

        if (isNewDay) {
          const staffPayroll = (prev.staff.adminVerif + prev.staff.csSupport + prev.staff.itServer) * 140000;
          const campaignCost = prev.activeCampaigns.reduce((s, c) => s + c.dailyCost, 0);
          const installmentDue =
            nextDay % 15 === 0
              ? nextFleet.reduce((s, u) => s + (u.remainingInstallment > 0 ? u.monthlyInstallment : 200000), 0)
              : 0;

          dailyExpenses += staffPayroll + campaignCost + installmentDue;

          const organicGrowth = prev.rating >= 4.5 ? 2 : 0;
          const viralBonus = prev.currentEvent.id === 'viral_story' ? 65 : 0;
          const churnPenalty = prev.dailyMissed > prev.dailyOrders ? -8 : 0;
          nextUsers = Math.max(20, prev.activeUsers + organicGrowth + campaignUsersPerDay + viralBonus + churnPenalty);

          nextCampaigns = prev.activeCampaigns
            .map((c) => ({ ...c, daysLeft: c.daysLeft - 1 }))
            .filter((c) => c.daysLeft > 0);

          if (nextDay % 2 === 1) {
            const candidates = WORLD_EVENTS.filter((e) => e.id !== prev.currentEvent.id);
            nextEvent = candidates[(nextDay + totalDrivers) % candidates.length];
          }

          const targetOrders = Math.max(5, Math.round(nextUsers * 0.09));
          nextTargets = [
            {
              id: `t1-${nextDay}`,
              label: `Selesaikan ${targetOrders} trip hari ini`,
              target: targetOrders,
              current: 0,
              rewardCash: 250000 + prev.officeLevel * 150000,
              rewardUsers: 20,
              claimed: false,
            },
            {
              id: `t2-${nextDay}`,
              label: `Capai ${nextUsers + 35} pengguna aktif`,
              target: nextUsers + 35,
              current: nextUsers,
              rewardCash: 400000,
              rewardUsers: 30,
              claimed: false,
            },
          ];
        }

        const nextCash = Math.max(0, prev.cash + commissionEarned + rentalEarned - dailyExpenses);
        const nextTotalRev = prev.totalRevenue + commissionEarned + rentalEarned;
        const nextCompleted = prev.completedOrders + wholeOrders;
        const nextMissed = prev.missedOrders + wholeMissed;
        const nextDailyOrders = isNewDay ? wholeOrders : prev.dailyOrders + wholeOrders;
        const nextDailyMissed = isNewDay ? wholeMissed : prev.dailyMissed + wholeMissed;
        const nextDailyRev = isNewDay ? commissionEarned + rentalEarned : prev.dailyRevenue + commissionEarned + rentalEarned;

        let nextMotor = prev.motorDrivers;
        let nextCar = prev.carDrivers;
        let nextDailyVerif = isNewDay ? 0 : prev.dailyVerified;

        let nextQueue = prev.queue
          .filter((item) => !(item.kind === 'mitra' && nextMotor + nextCar >= officeTier.maxDrivers))
          .map((item) => ({ ...item, timeLeft: item.timeLeft - 1.5 }))
          .filter((item) => {
            if (item.kind === 'mitra' && (prev.perks.autoAdmin || prev.staff.adminVerif > 0)) {
              if (item.isValidDoc && nextMotor + nextCar < officeTier.maxDrivers) {
                if (item.vehicleType === 'Mobil') nextCar += 1;
                else nextMotor += 1;
                nextDailyVerif += 1;
              }
              return false;
            }
            if (item.kind !== 'mitra' && (prev.perks.autoAdmin || prev.staff.csSupport > 0)) {
              nextRating = Math.min(5.0, Number((nextRating + 0.01).toFixed(2)));
              return false;
            }
            if (item.timeLeft <= 0) {
              if (item.kind !== 'mitra') {
                nextRating = Math.max(1.0, Number((nextRating - 0.08).toFixed(2)));
              }
              return false;
            }
            return true;
          });

        const stillHasVacancy = nextMotor + nextCar < officeTier.maxDrivers;
        if (nextQueue.length < 3 && step % 22 === 0) {
          const shouldSpawnMitra = stillHasVacancy && Math.random() < 0.55;
          const shouldSpawnIncident = wholeOrders > 0 && Math.random() < prev.currentEvent.complaintChance;
          if (shouldSpawnMitra || shouldSpawnIncident) {
            nextQueue = [...nextQueue, buildScenarioTask(step + nextDay, shouldSpawnMitra)];
            if (!shouldSpawnMitra) sfx.playAlert();
          }
        }

        nextTargets = nextTargets.map((t) => {
          if (t.id.startsWith('t1')) return { ...t, current: Math.min(t.target, nextDailyOrders) };
          if (t.id.startsWith('t2') || t.id === 't3') return { ...t, current: Math.min(t.target, nextUsers) };
          return t;
        });

        const ach = new Set(prev.unlockedAchievements);
        if (nextUsers >= 200) ach.add('users_200');
        if (nextUsers >= 1000) ach.add('users_1000');
        if (nextCompleted >= 50) ach.add('orders_50');
        if (nextCompleted >= 300) ach.add('orders_300');
        if (nextMotor + nextCar >= 8) ach.add('drivers_8');
        if (nextFleet.length >= 1) ach.add('first_rental');
        if (prev.officeLevel >= 2) ach.add('office_2');
        if (nextRating >= 4.9) ach.add('rating_49');

        return {
          ...prev,
          day: nextDay,
          minuteOfDay: nextMinute,
          cash: nextCash,
          totalRevenue: nextTotalRev,
          rating: nextRating,
          motorDrivers: nextMotor,
          carDrivers: nextCar,
          activeUsers: nextUsers,
          completedOrders: nextCompleted,
          missedOrders: nextMissed,
          dailyRevenue: nextDailyRev,
          dailyOrders: nextDailyOrders,
          dailyMissed: nextDailyMissed,
          dailyVerified: nextDailyVerif,
          activeCampaigns: nextCampaigns,
          currentEvent: nextEvent,
          serverLoad: loadPct,
          fleet: nextFleet,
          queue: nextQueue,
          targets: nextTargets,
          unlockedAchievements: Array.from(ach),
        };
      });
    }, intervalMs);

    return () => clearInterval(interval);
  }, [isBooting, state.isSetupComplete, speed]);

  useEffect(() => {
    if (state.isSetupComplete && state.day > 1 && state.day % 3 === 0 && state.minuteOfDay === 0) {
      triggerCloudSave(latestRef.current, true);
    }
  }, [state.isSetupComplete, state.day, state.minuteOfDay, triggerCloudSave]);

  // 1. LAYAR ANIMASI LOADING SAAT GAME DIKLIK
  if (isBooting) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#061417] p-6 text-center">
        <div className="relative flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-[#64F7B8] to-[#1E8E7E] text-[#07191C] shadow-2xl shadow-[#64F7B8]/25">
          <Car className="h-10 w-10 animate-bounce" />
          <span className="absolute -top-1 -right-1 flex h-4 w-4">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#64F7B8] opacity-75" />
            <span className="relative inline-flex h-4 w-4 rounded-full bg-[#64F7B8]" />
          </span>
        </div>

        <h1 className="mt-5 text-xl font-black tracking-tight text-white">Juragan Ojol & Rental</h1>
        <p className="mt-1 text-xs font-medium text-[#64F7B8]">
          {bootProgress < 40
            ? 'Menyiapkan peta satelit kota...'
            : bootProgress < 80
            ? 'Menghubungkan server dispatch...'
            : 'Memuat data perusahaan...'}
        </p>

        <div className="mt-5 h-2 w-56 overflow-hidden rounded-full bg-[#0D2E35] ring-1 ring-[#164A52]">
          <div
            className="h-full rounded-full bg-[#64F7B8] transition-all duration-150"
            style={{ width: `${bootProgress}%` }}
          />
        </div>
        <span className="mt-2 text-[11px] font-bold text-zinc-400">{bootProgress}%</span>
      </div>
    );
  }

  // 2. LAYAR PENDIRIAN PT / PERUSAHAAN BARU
  if (!state.isSetupComplete) {
    return (
      <div className="flex min-h-dvh flex-col justify-between bg-[#061417] p-5 text-zinc-100">
        <div>
          <button
            onClick={() => {
              sfx.playTap();
              onExit();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B2327] px-3 py-2 text-xs font-bold text-zinc-300 ring-1 ring-[#164A52]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Kembali ke Portal</span>
          </button>

          <div className="mt-6">
            <span className="rounded-full bg-[#64F7B8]/15 px-3 py-1 text-[11px] font-extrabold text-[#64F7B8]">
              Akta Pendirian Startup
            </span>
            <h1 className="mt-2.5 text-2xl font-black leading-tight text-white">
              Dirikan Perusahaan Transportasimu
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
              Modal awal <strong className="text-[#64F7B8]">Rp5.000.000</strong> siap digunakan untuk merintis aplikasi ojek online dan divisi rental kendaraan dari nol.
            </p>
          </div>

          <div className="mt-6 space-y-4 rounded-3xl border border-[#164A52] bg-[#0B2327] p-4">
            <div>
              <label className="block text-xs font-bold text-zinc-300">Nama Badan Usaha (PT / CV)</label>
              <input
                type="text"
                value={ptInput}
                onChange={(e) => setPtInput(e.target.value)}
                placeholder="Contoh: PT Nalar Trans Nusantara"
                className="mt-1.5 w-full rounded-xl border border-[#164A52] bg-[#07191C] px-3.5 py-2.5 text-sm font-semibold text-white focus:border-[#64F7B8] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-300">Nama Aplikasi Layanan</label>
              <input
                type="text"
                value={appInput}
                onChange={(e) => setAppInput(e.target.value)}
                placeholder="Contoh: NalarRide / GoNusa"
                className="mt-1.5 w-full rounded-xl border border-[#164A52] bg-[#07191C] px-3.5 py-2.5 text-sm font-semibold text-white focus:border-[#64F7B8] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-300">Kota Kantor Pusat (Peta GPS Nyata)</label>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {CITY_OPTIONS.map((c) => {
                  const selected = cityInput === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        sfx.playTap();
                        setCityInput(c.id);
                      }}
                      className={`rounded-xl border p-2.5 text-left transition ${
                        selected
                          ? 'border-[#64F7B8] bg-[#64F7B8]/15 text-white'
                          : 'border-[#164A52] bg-[#07191C] text-zinc-400'
                      }`}
                    >
                      <p className="text-xs font-extrabold">{c.region}</p>
                      <p className="mt-0.5 truncate text-[10px] opacity-80">{c.label}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <button
          onClick={async () => {
            const cleanPt = ptInput.trim() || 'PT Nalar Trans Nusantara';
            const cleanApp = appInput.trim() || 'NalarRide';
            sfx.playSuccess();
            const nextState: OjolGameState = {
              ...INITIAL_OJOL_STATE,
              isSetupComplete: true,
              ptName: cleanPt,
              companyName: cleanApp,
              cityId: cityInput,
            };
            setState(nextState);
            await triggerCloudSave(nextState, true);
          }}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#64F7B8] py-3.5 text-sm font-black text-[#07191C] shadow-lg shadow-[#64F7B8]/20 transition active:scale-[0.98]"
        >
          <Rocket className="h-4 w-4" />
          <span>Resmikan PT & Mulai Operasi</span>
        </button>
      </div>
    );
  }

  const cityMeta = CITY_OPTIONS.find((c) => c.id === state.cityId) ?? CITY_OPTIONS[0];
  const officeTier = OFFICE_TIERS[state.officeLevel - 1] ?? OFFICE_TIERS[0];
  const nextOfficeTier = OFFICE_TIERS[state.officeLevel];
  const totalDrivers = state.motorDrivers + state.carDrivers;
  const isVacancyFull = totalDrivers >= officeTier.maxDrivers;
  const currentZoneName = state.officeLevel === 1 ? cityMeta.label : `${cityMeta.region} • ${officeTier.zoneSuffix}`;

  const handleMitraDecision = (task: IncomingTask, approve: boolean) => {
    if (approve && isVacancyFull) {
      sfx.playError();
      showToast('Lowongan penuh! Upgrade kantor untuk menambah kuota mitra.');
      return;
    }

    if (approve && !task.isValidDoc) {
      sfx.playError();
    } else {
      sfx.playSuccess();
    }

    setState((prev) => {
      let ratingDelta = 0;
      let motorAdd = 0;
      let carAdd = 0;

      if (approve) {
        if (task.isValidDoc) {
          ratingDelta = 0.04;
          if (task.vehicleType === 'Mobil') carAdd = 1;
          else motorAdd = 1;
        } else {
          ratingDelta = -0.2;
        }
      } else {
        ratingDelta = task.isValidDoc ? -0.04 : 0.05;
      }

      const nextVerif = prev.dailyVerified + 1;
      const nextTotal = prev.motorDrivers + prev.carDrivers + motorAdd + carAdd;
      const nowFull = nextTotal >= officeTier.maxDrivers;

      return {
        ...prev,
        rating: Math.min(5.0, Math.max(1.0, Number((prev.rating + ratingDelta).toFixed(2)))),
        motorDrivers: prev.motorDrivers + motorAdd,
        carDrivers: prev.carDrivers + carAdd,
        dailyVerified: nextVerif,
        queue: prev.queue.filter((q) => q.id !== task.id && !(nowFull && q.kind === 'mitra')),
        targets: prev.targets.map((t) =>
          t.id === 't2' ? { ...t, current: Math.min(t.target, nextVerif) } : t
        ),
      };
    });

    if (approve && !task.isValidDoc) {
      showToast('Dokumen janggal lolos! Reputasi aplikasi turun -0,2');
    } else {
      showToast(approve ? 'Mitra baru resmi mengaspal!' : 'Lamaran ditolak.');
    }
  };

  const handleIncidentOption = (task: IncomingTask, opt: NonNullable<IncomingTask['options']>[number]) => {
    if (state.cash < opt.cost) {
      sfx.playError();
      showToast('Kas perusahaan tidak mencukupi!');
      return;
    }
    sfx.playTap();
    setState((prev) => ({
      ...prev,
      cash: prev.cash - opt.cost,
      rating: Math.min(5.0, Math.max(1.0, Number((prev.rating + opt.ratingDelta).toFixed(2)))),
      activeUsers: Math.max(20, prev.activeUsers + (opt.userDelta ?? 0)),
      queue: prev.queue.filter((q) => q.id !== task.id),
    }));
    showToast('Tiket operasional selesai ditangani.');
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

  const handleLaunchCampaign = (camp: (typeof CAMPAIGN_CATALOG)[number]) => {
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
  };

  const handleBuyVehicle = (item: (typeof VEHICLE_CATALOG)[number], viaCredit: boolean) => {
    if (state.fleet.length >= state.garageSlots) {
      sfx.playError();
      showToast('Garasi penuh! Tambah slot parkir di tab Kantor.');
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
      plate,
      model: item.model,
      category: item.category,
      status: 'rented',
      dailyRate: item.dailyRate,
      monthlyInstallment: viaCredit ? item.installment : 0,
      remainingInstallment: viaCredit ? item.cashPrice - downPayment : 0,
      totalEarned: 0,
      odometer: 0,
      condition: 100,
      hasGpsPro: state.perks.gpsProAll,
      renterName: RENTER_NAMES[state.fleet.length % RENTER_NAMES.length],
    };

    setState((prev) => ({
      ...prev,
      cash: prev.cash - downPayment,
      fleet: [unit, ...prev.fleet],
    }));
    setShowBuyModal(false);
    showToast(`${item.model} (${plate}) mulai menghasilkan setoran harian!`);
  };

  const handleSpendCoins = async (
    key: 'autoAdmin' | 'gpsProAll' | 'cashInject' | 'rename',
    cost: number
  ) => {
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
            fleet: prev.fleet.map((u) => ({ ...u, hasGpsPro: true })),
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

  return (
    <div className="flex min-h-dvh flex-col bg-[#061417] pb-20 text-zinc-100">
      {/* HEADER COMMAND CENTER */}
      <header className="sticky top-0 z-30 border-b border-[#164A52] bg-[#081F24]/95 px-3.5 pt-2.5 pb-2.5 backdrop-blur">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <button
              onClick={async () => {
                sfx.playTap();
                await triggerCloudSave(state, true);
                onExit();
              }}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0F333A] text-zinc-200 ring-1 ring-[#1D5B65] hover:text-[#64F7B8]"
              title="Kembali ke Portal"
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
              onClick={() => {
                const next = !state.settings.soundEnabled;
                sfx.enabled = next;
                if (next) sfx.playTap();
                setState((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, soundEnabled: next },
                }));
              }}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0F333A] text-zinc-300 ring-1 ring-[#1D5B65]"
              title="Suara Efek"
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

        {/* Telemetri & Kecepatan Waktu */}
        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl bg-[#0B272D] px-2.5 py-1.5 ring-1 ring-[#164A52]">
          <div className="flex items-center gap-3 text-[11px]">
            <span className="flex items-center gap-1 font-bold text-amber-300">
              <Star className="h-3.5 w-3.5 fill-current" />
              {state.rating.toFixed(1)}
            </span>
            <span className="flex items-center gap-1 font-semibold text-zinc-200">
              <Users className="h-3.5 w-3.5 text-[#64F7B8]" />
              {state.activeUsers.toLocaleString('id-ID')}
            </span>
            <span className="flex items-center gap-1 font-semibold text-zinc-200">
              <Bike className="h-3.5 w-3.5 text-sky-400" />
              {totalDrivers}/{officeTier.maxDrivers}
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
                  speed === spd
                    ? 'bg-[#64F7B8] text-[#07191C]'
                    : 'bg-[#11373F] text-zinc-300 hover:text-white'
                }`}
              >
                {spd === 0 ? 'Jeda' : `${spd}×`}
              </button>
            ))}
          </div>
        </div>

        {/* Event Dunia */}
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
            Order {Math.round(state.currentEvent.demandMult * 100)}% • Tarif {Math.round(state.currentEvent.tariffMult * 100)}%
          </span>
        </div>
      </header>

      {/* TAB 1: RADAR */}
      {activeTab === 'radar' && (
        <main className="space-y-4 p-3.5">
          <LiveCityMap
            cityId={state.cityId}
            officeLevel={state.officeLevel}
            zoneName={currentZoneName}
            activeDrivers={totalDrivers}
            completedOrders={state.completedOrders}
            minuteOfDay={state.minuteOfDay}
            hasActiveOrder={state.dailyOrders > 0}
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
                  ? `Lowongan Mitra Ditutup (${totalDrivers}/${officeTier.maxDrivers} Penuh)`
                  : `Lowongan Mitra Dibuka (${officeTier.maxDrivers - totalDrivers} slot tersisa)`}
              </span>
            </div>
            {isVacancyFull && (
              <button
                onClick={() => {
                  sfx.playTap();
                  setActiveTab('kantor');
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
                return (
                  <div key={t.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-200">{t.label}</span>
                      {t.claimed ? (
                        <span className="text-[11px] font-bold text-emerald-400">Selesai</span>
                      ) : done ? (
                        <button
                          onClick={() => handleClaimTarget(t.id)}
                          className="rounded-full bg-[#64F7B8] px-2.5 py-0.5 text-[10px] font-extrabold text-[#07191C]"
                        >
                          Ambil +{formatRp(t.rewardCash)}
                        </button>
                      ) : (
                        <span className="text-[11px] text-zinc-400">
                          {t.current}/{t.target}
                        </span>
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
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-zinc-300">
                Meja Operasional ({state.queue.length})
              </h2>
            </div>

            {state.queue.length === 0 ? (
              <div className="rounded-2xl border border-[#164A52] bg-[#0B2327]/70 p-4 text-center">
                <p className="text-xs font-semibold text-zinc-300">Tidak ada tiket tertunda</p>
                <p className="mt-0.5 text-[11px] text-zinc-400">
                  Jalankan campaign di tab Pasar untuk menarik pengguna baru.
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

                  {task.kind === 'mitra' ? (
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        onClick={() => handleMitraDecision(task, false)}
                        className="flex items-center justify-center gap-1.5 rounded-xl bg-[#11373F] py-2 text-xs font-bold text-zinc-200 hover:bg-[#164A52]"
                      >
                        <XCircle className="h-4 w-4 text-rose-400" />
                        <span>Tolak Berkas</span>
                      </button>
                      <button
                        onClick={() => handleMitraDecision(task, true)}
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
                          onClick={() => handleIncidentOption(task, opt)}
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
      )}

      {/* TAB 2: PASAR */}
      {activeTab === 'pasar' && (
        <main className="space-y-4 p-3.5">
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#64F7B8]">
                Campaign & Promosi Aplikasi
              </h2>
              <span className="text-[11px] text-zinc-400">{state.activeUsers} user aktif</span>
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
                        onClick={() => handleLaunchCampaign(camp)}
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
                    setState((prev) => ({ ...prev, commissionRate: rate }));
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
              { key: 'csSupport' as const, title: 'Tim Resolusi Komplain', desc: 'Tangani tiket keluhan & insiden otomatis.' },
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
                    onClick={() => {
                      if (lv >= 5) return;
                      if (state.cash < cost) {
                        sfx.playError();
                        showToast(`Kas kurang! Butuh ${formatRp(cost)}.`);
                        return;
                      }
                      sfx.playSuccess();
                      setState((prev) => ({
                        ...prev,
                        cash: prev.cash - cost,
                        staff: { ...prev.staff, [role.key]: prev.staff[role.key] + 1 },
                      }));
                      showToast(`${role.title} ditingkatkan ke Lv.${lv + 1}!`);
                    }}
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
      )}

      {/* TAB 3: ARMADA */}
      {activeTab === 'armada' && (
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
                setShowBuyModal(true);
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
                      onClick={() => {
                        if (state.cash < 350000) {
                          sfx.playError();
                          showToast('Kas kurang untuk servis (Rp350 rb).');
                          return;
                        }
                        sfx.playSuccess();
                        setState((prev) => ({
                          ...prev,
                          cash: prev.cash - 350000,
                          fleet: prev.fleet.map((item) => (item.id === u.id ? { ...item, condition: 100 } : item)),
                        }));
                        showToast('Unit selesai diservis!');
                      }}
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
      )}

      {/* TAB 4: KANTOR */}
      {activeTab === 'kantor' && (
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
                onClick={() => {
                  if (state.cash < nextOfficeTier.upgradeCost) {
                    sfx.playError();
                    showToast(`Kas kurang! Butuh ${formatRp(nextOfficeTier.upgradeCost)}.`);
                    return;
                  }
                  sfx.playSuccess();
                  setState((prev) => ({
                    ...prev,
                    cash: prev.cash - nextOfficeTier.upgradeCost,
                    officeLevel: prev.officeLevel + 1,
                    garageSlots: prev.garageSlots + 2,
                  }));
                  showToast(`Ekspansi berhasil! Pindah ke ${nextOfficeTier.name}!`);
                }}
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
              onClick={() => {
                const cost = state.garageSlots * 3500000;
                if (state.cash < cost) {
                  sfx.playError();
                  showToast(`Kas kurang! Butuh ${formatRp(cost)}.`);
                  return;
                }
                sfx.playSuccess();
                setState((prev) => ({ ...prev, cash: prev.cash - cost, garageSlots: prev.garageSlots + 1 }));
                showToast('+1 Slot garasi ditambahkan!');
              }}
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
      )}

      {/* TAB 5: AKUN */}
      {activeTab === 'akun' && (
        <main className="space-y-4 p-3.5">
          <section className="space-y-2.5">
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
                    onClick={() => handleSpendCoins(item.key, item.cost)}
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
                  setState((prev) => ({
                    ...prev,
                    settings: { ...prev.settings, autoService: !prev.settings.autoService },
                  }));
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
                  triggerCloudSave(state, false);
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
                <p className="text-[11px] text-zinc-400">Reset progres game & buat nama PT baru</p>
              </div>
              <button
                onClick={async () => {
                  sfx.playTap();
                  await triggerCloudSave(INITIAL_OJOL_STATE, false);
                  showToast('Silakan dirikan PT baru!');
                }}
                className="rounded-xl bg-rose-500/20 px-3 py-2 text-xs font-extrabold text-rose-300"
              >
                Reset
              </button>
            </div>
          </section>
        </main>
      )}

      {/* MODAL BELI UNIT RENTAL */}
      {showBuyModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3">
          <div className="w-full max-w-[460px] rounded-3xl border border-[#164A52] bg-[#0B2327] p-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#164A52] pb-3">
              <h3 className="text-sm font-black text-white">Katalog Kendaraan Rental</h3>
              <button
                onClick={() => setShowBuyModal(false)}
                className="rounded-full bg-[#11373F] px-3 py-1 text-xs font-bold text-zinc-300"
              >
                Tutup
              </button>
            </div>
            <div className="mt-3 space-y-2.5">
              {VEHICLE_CATALOG.map((v) => (
                <div key={v.model} className="rounded-2xl border border-[#164A52] bg-[#07191C] p-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="rounded bg-[#11373F] px-1.5 py-0.5 text-[10px] font-bold text-[#64F7B8]">
                        {v.category}
                      </span>
                      <h4 className="mt-1 text-sm font-extrabold text-white">{v.model}</h4>
                    </div>
                    <span className="text-xs font-extrabold text-emerald-400">+{formatRp(v.dailyRate)}/hr</span>
                  </div>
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
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL REBRANDING */}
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

      {/* BOTTOM NAV */}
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
