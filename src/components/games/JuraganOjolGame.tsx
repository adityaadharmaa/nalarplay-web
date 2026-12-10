'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Bike,
  Briefcase,
  Building2,
  Car,
  CheckCircle2,
  ClipboardList,
  Clock,
  Coins,
  FileCheck,
  Headphones,
  MapPin,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Save,
  Server,
  ShieldCheck,
  ShoppingBag,
  Star,
  TrendingUp,
  Users,
  Wrench,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  INITIAL_OJOL_STATE,
  type FleetUnit,
  type IncomingTask,
  type OjolGameState,
  type OjolTab,
  type SimSpeed,
} from '@/types/ojol-game';

interface Props {
  portalCoins: number;
  initialSaveData?: Record<string, unknown> | null;
  onExit: () => void;
  onSaveProgress: (saveData: Record<string, unknown>, highScore: number) => Promise<void>;
  onAddPortalCoins: (amount: number, reason: string, gameSlug: string) => Promise<number>;
  onSpendPortalCoins: (amount: number, reason: string, gameSlug?: string) => Promise<number>;
}

const OFFICE_LEVELS = [
  { level: 1, name: 'Ruko Kecil', zone: 'Kecamatan Kota', maxDrivers: 15, upgradeCost: 0 },
  { level: 2, name: 'Kantor Cabang', zone: 'Area Kota & Bandara', maxDrivers: 40, upgradeCost: 25000000 },
  { level: 3, name: 'Gedung Operasional', zone: 'Metropolitan Raya', maxDrivers: 90, upgradeCost: 75000000 },
  { level: 4, name: 'Menara HQ Nusantara', zone: 'Ekspansi Nasional', maxDrivers: 200, upgradeCost: 200000000 },
];

const VEHICLE_CATALOG = [
  { model: 'Hondo Beot', category: 'Motor' as const, cashPrice: 18000000, dailyRate: 85000, installment: 1200000 },
  { model: 'Yamaho N-Maxi', category: 'Motor' as const, cashPrice: 32000000, dailyRate: 135000, installment: 2100000 },
  { model: 'Daihatsi Aylo', category: 'Mobil' as const, cashPrice: 135000000, dailyRate: 350000, installment: 4500000 },
  { model: 'Toyoda Avanzo', category: 'Mobil' as const, cashPrice: 240000000, dailyRate: 520000, installment: 7200000 },
];

const ACHIEVEMENTS_LIST = [
  { id: 'first_office', label: 'Ruko Pertama' },
  { id: 'orders_50', label: '50 Orderan' },
  { id: 'orders_250', label: '250 Orderan' },
  { id: 'drivers_15', label: '15 Mitra Aktif' },
  { id: 'drivers_40', label: '40 Mitra Aktif' },
  { id: 'first_rental', label: 'Unit Rental 1' },
  { id: 'fleet_4', label: '4 Armada Sewa' },
  { id: 'staff_hire', label: 'Rekrut Staf' },
  { id: 'office_2', label: 'Kantor Cabang' },
  { id: 'rating_49', label: 'Bintang 4,9+' },
];

const APPLICANT_NAMES = ['Rizky Pratama', 'Wayan Sudiarta', 'Dewi Lestari', 'Agus Setiawan', 'Putu Mahendra', 'Rina Kartika', 'Hendra Wijaya', 'Komang Ayu'];
const RENTER_NAMES = ['Mas Fajar', 'Mbak Wati', 'Pak Teguh', 'Bu Rudi', 'Mas Mega', 'Bu Siska', 'Pak Lina'];

function formatRp(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}Rp${(abs / 1_000_000_000).toFixed(2).replace('.', ',')} M`;
  if (abs >= 1_000_000) return `${sign}Rp${(abs / 1_000_000).toFixed(1).replace('.', ',')} jt`;
  if (abs >= 1_000) return `${sign}Rp${Math.round(abs / 1_000)} rb`;
  return `${sign}Rp${Math.round(abs)}`;
}

function hydrateState(raw?: Record<string, unknown> | null): OjolGameState {
  if (!raw || typeof raw !== 'object' || !('companyName' in raw)) {
    return INITIAL_OJOL_STATE;
  }
  return {
    ...INITIAL_OJOL_STATE,
    ...(raw as Partial<OjolGameState>),
    staff: { ...INITIAL_OJOL_STATE.staff, ...((raw.staff as OjolGameState['staff']) || {}) },
    perks: { ...INITIAL_OJOL_STATE.perks, ...((raw.perks as OjolGameState['perks']) || {}) },
    settings: { ...INITIAL_OJOL_STATE.settings, ...((raw.settings as OjolGameState['settings']) || {}) },
    fleet: Array.isArray(raw.fleet) ? (raw.fleet as FleetUnit[]) : [],
    queue: Array.isArray(raw.queue) ? (raw.queue as IncomingTask[]) : INITIAL_OJOL_STATE.queue,
    missions: Array.isArray(raw.missions) ? (raw.missions as OjolGameState['missions']) : INITIAL_OJOL_STATE.missions,
    unlockedAchievements: Array.isArray(raw.unlockedAchievements)
      ? (raw.unlockedAchievements as string[])
      : INITIAL_OJOL_STATE.unlockedAchievements,
  };
}

function generateRandomTask(idSeed: number): IncomingTask {
  const isMitra = idSeed % 2 === 0;
  if (isMitra) {
    const isValid = idSeed % 3 !== 0;
    const isCar = idSeed % 4 === 0;
    const name = APPLICANT_NAMES[idSeed % APPLICANT_NAMES.length];
    return {
      id: `task-${Date.now()}-${idSeed}`,
      kind: 'mitra',
      title: name,
      subtitle: isCar ? 'Daftar Mitra Mobil • MPV' : 'Daftar Mitra Motor • Matic',
      detail: isValid
        ? 'SIM aktif, STNK hidup, dan foto wajah cocok dengan KTP.'
        : 'Peringatan: Masa berlaku SIM habis bulan lalu & foto buram!',
      badge: isValid ? 'Berkas Valid' : 'Berkas Janggal',
      isValidDoc: isValid,
      rewardCash: isCar ? 250000 : 150000,
      timeLeft: 100,
    };
  }

  const complaints = [
    {
      title: 'Pelanggan • Order Makanan',
      subtitle: 'Komplain Keterlambatan',
      detail: 'Restoran antre panjang, pelanggan minta kompensasi waktu tunggu.',
      options: [
        { label: 'Voucher Rp15 rb', cost: 15000, ratingDelta: 0.05, desc: 'Rating naik +0,05' },
        { label: 'Minta Maaf Saja', cost: 0, ratingDelta: -0.05, desc: 'Tanpa biaya, rating -0,05' },
      ],
    },
    {
      title: 'Mitra Driver • Salah Titik',
      subtitle: 'Sengketa Ongkos Jemput',
      detail: 'Penumpang pin titik jauh dari lokasi asli dan menolak tambah ongkos.',
      options: [
        { label: 'Subsidi Driver Rp25 rb', cost: 25000, ratingDelta: 0.05, desc: 'Driver loyal, rating naik' },
        { label: 'Batalkan Order', cost: 0, ratingDelta: -0.08, desc: 'Hemat kas, rating turun' },
      ],
    },
  ];
  const pick = complaints[idSeed % complaints.length];
  return {
    id: `task-${Date.now()}-${idSeed}`,
    kind: 'komplain',
    title: pick.title,
    subtitle: pick.subtitle,
    detail: pick.detail,
    badge: 'Komplain Aktif',
    rewardCash: 90000,
    timeLeft: 100,
    options: pick.options,
  };
}

export default function JuraganOjolGame({
  portalCoins,
  initialSaveData,
  onExit,
  onSaveProgress,
  onAddPortalCoins,
  onSpendPortalCoins,
}: Props) {
  const [state, setState] = useState<OjolGameState>(() => hydrateState(initialSaveData));
  const [speed, setSpeed] = useState<SimSpeed>(1);
  const [activeTab, setActiveTab] = useState<OjolTab>('operasional');
  const [subTabLainnya, setSubTabLainnya] = useState<'toko' | 'pengaturan'>('toko');
  const [showBuyModal, setShowBuyModal] = useState(false);
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [renameInput, setRenameInput] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const tickCounterRef = useRef(0);
  const latestStateRef = useRef(state);
  latestStateRef.current = state;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  }, []);

  // Hitung event dinamis berdasarkan hari & jam
  const currentEvent = useMemo(() => {
    const hour = Math.floor(state.minuteOfDay / 60);
    if (state.perks.viralBoostDays > 0) {
      return { name: 'Iklan Viral Aktif', demandBonus: '+100%', tariffBonus: '+25%', mult: 2.0 };
    }
    if (hour >= 16 && hour <= 19) {
      return { name: 'Jam Pulang & Hujan Sore', demandBonus: '+40%', tariffBonus: '+20%', mult: 1.4 };
    }
    if (state.day % 7 === 0) {
      return { name: 'Akhir Pekan Ramai', demandBonus: '+30%', tariffBonus: '+15%', mult: 1.3 };
    }
    return { name: 'Operasional Normal', demandBonus: '+10%', tariffBonus: 'Standar', mult: 1.0 };
  }, [state.day, state.minuteOfDay, state.perks.viralBoostDays]);

  // Sinkronisasi simpan ke Supabase
  const triggerCloudSave = useCallback(
    async (targetState: OjolGameState, silent = false) => {
      try {
        const stamped: OjolGameState = {
          ...targetState,
          lastSavedAt: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        };
        setState(stamped);
        await onSaveProgress(stamped as unknown as Record<string, unknown>, Math.floor(stamped.totalRevenue));
        if (!silent) showToast('Progres game tersimpan ke Supabase!');
      } catch {
        if (!silent) showToast('Gagal sinkron ke server, coba lagi.');
      }
    },
    [onSaveProgress, showToast]
  );

  // Simulation Loop
  useEffect(() => {
    if (speed === 0) return;

    const timer = setInterval(() => {
      tickCounterRef.current += 1;
      const stepCount = tickCounterRef.current;

      setState((prev) => {
        const minsAdded = Math.max(5, Math.round(15 * speed));
        let nextMinute = prev.minuteOfDay + minsAdded;
        let nextDay = prev.day;
        let isNewDay = false;

        if (nextMinute >= 1440) {
          nextMinute -= 1440;
          nextDay += 1;
          isNewDay = true;
        }

        const totalDrivers = prev.motorDrivers + prev.carDrivers;
        const maxServerOrders = prev.staff.itServer * 12 + 10;
        const promoMult = prev.promoLevel === 'bakar' ? 1.35 : prev.promoLevel === 'normal' ? 1.0 : 0.75;
        const commPenalty = prev.commissionRate > 20 ? 0.8 : 1.0;

        // Order selesai tiap tick
        const rawOrders = Math.max(
          1,
          Math.round((totalDrivers * 0.35 * currentEvent.mult * promoMult * commPenalty) * (speed >= 4 ? 1.4 : 1))
        );
        const ordersDone = Math.min(rawOrders, maxServerOrders);
        const avgFare = 24000;
        const commissionIncome = Math.round(ordersDone * avgFare * (prev.commissionRate / 100));

        // Pendapatan & keausan unit rental
        let rentalIncome = 0;
        const updatedFleet = prev.fleet.map((u) => {
          if (u.status === 'rented') {
            const earn = Math.round((u.dailyRate / 24) * (minsAdded / 60) * 1.5);
            rentalIncome += earn;
            const nextCond = Math.max(15, u.condition - (speed >= 4 ? 0.35 : 0.15));
            const autoFixed = prev.settings.autoService && nextCond < 45 && prev.cash > 400000;
            return {
              ...u,
              totalEarned: u.totalEarned + earn,
              odometer: u.odometer + Math.round(minsAdded * 0.4),
              condition: autoFixed ? 95 : Number(nextCond.toFixed(1)),
            };
          }
          return u;
        });

        const autoServiceCost = updatedFleet.reduce((acc, u, idx) => {
          const old = prev.fleet[idx];
          if (old && u.condition === 95 && old.condition < 45) return acc + 350000;
          return acc;
        }, 0);

        // Biaya harian saat pergantian hari
        let dailyCost = autoServiceCost;
        let viralDays = prev.perks.viralBoostDays;
        let nextMissions = prev.missions;

        if (isNewDay) {
          const staffSalary = (prev.staff.adminVerif + prev.staff.csSupport + prev.staff.itServer) * 150000;
          const promoCost = prev.promoLevel === 'bakar' ? 500000 : prev.promoLevel === 'normal' ? 150000 : 0;
          const billDue = nextDay % 15 === 0
            ? updatedFleet.reduce((sum, u) => sum + (u.remainingInstallment > 0 ? u.monthlyInstallment : 250000), 0)
            : 0;
          dailyCost += staffSalary + promoCost + billDue;
          if (viralDays > 0) viralDays -= 1;

          nextMissions = [
            { id: `m1-${nextDay}`, label: 'Selesaikan 15 orderan hari ini', target: 15, current: 0, rewardCash: 450000, rewardCoins: 5, claimed: false },
            { id: `m2-${nextDay}`, label: 'Verifikasi 2 mitra baru', target: 2, current: 0, rewardCash: 350000, rewardCoins: 5, claimed: false },
            { id: `m3-${nextDay}`, label: 'Raih omzet harian Rp1,2 jt', target: 1200000, current: 0, rewardCash: 600000, rewardCoins: 10, claimed: false },
          ];
        }

        const netTickIncome = commissionIncome + rentalIncome - dailyCost;
        const nextCash = Math.max(0, prev.cash + netTickIncome);
        const nextTotalRev = prev.totalRevenue + Math.max(0, commissionIncome + rentalIncome);
        const nextCompleted = prev.completedOrders + ordersDone;
        const nextDailyRev = isNewDay ? commissionIncome + rentalIncome : prev.dailyRevenue + commissionIncome + rentalIncome;
        const nextDailyOrders = isNewDay ? ordersDone : prev.dailyOrders + ordersDone;

        // Proses antrean tugas & otomasi staf
        let nextMotor = prev.motorDrivers;
        let nextCar = prev.carDrivers;
        let nextRating = prev.rating;
        let nextDailyVerif = isNewDay ? 0 : prev.dailyVerified;
        const officeCap = OFFICE_LEVELS[prev.officeLevel - 1]?.maxDrivers ?? 15;

        let nextQueue = prev.queue
          .map((item) => ({ ...item, timeLeft: item.timeLeft - (speed >= 4 ? 7 : 4) }))
          .filter((item) => {
            // Auto-handle oleh staf/perk
            if (item.kind === 'mitra' && (prev.perks.autoAdmin || prev.staff.adminVerif > 0)) {
              if (item.isValidDoc && nextMotor + nextCar < officeCap) {
                if (item.subtitle.includes('Mobil')) nextCar += 1;
                else nextMotor += 1;
                nextDailyVerif += 1;
              }
              return false;
            }
            if (item.kind === 'komplain' && (prev.perks.autoAdmin || prev.staff.csSupport > 0)) {
              nextRating = Math.min(5.0, Number((nextRating + 0.01).toFixed(2)));
              return false;
            }
            if (item.timeLeft <= 0) {
              if (item.kind === 'komplain') {
                nextRating = Math.max(1.0, Number((nextRating - 0.1).toFixed(2)));
              }
              return false;
            }
            return true;
          });

        if (nextQueue.length < 4 && stepCount % 4 === 0) {
          nextQueue = [...nextQueue, generateRandomTask(stepCount + nextDay)];
        }

        // Update progres misi harian
        nextMissions = nextMissions.map((m) => {
          if (m.id.startsWith('m1')) return { ...m, current: Math.min(m.target, nextDailyOrders) };
          if (m.id.startsWith('m2')) return { ...m, current: Math.min(m.target, nextDailyVerif) };
          if (m.id.startsWith('m3')) return { ...m, current: Math.min(m.target, nextDailyRev) };
          return m;
        });

        // Cek pencapaian baru
        const ach = new Set(prev.unlockedAchievements);
        if (nextCompleted >= 50) ach.add('orders_50');
        if (nextCompleted >= 250) ach.add('orders_250');
        if (nextMotor + nextCar >= 15) ach.add('drivers_15');
        if (nextMotor + nextCar >= 40) ach.add('drivers_40');
        if (updatedFleet.length >= 1) ach.add('first_rental');
        if (updatedFleet.length >= 4) ach.add('fleet_4');
        if (prev.staff.adminVerif + prev.staff.csSupport + prev.staff.itServer > 1) ach.add('staff_hire');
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
          completedOrders: nextCompleted,
          dailyRevenue: nextDailyRev,
          dailyOrders: nextDailyOrders,
          dailyVerified: nextDailyVerif,
          fleet: updatedFleet,
          queue: nextQueue,
          missions: nextMissions,
          perks: { ...prev.perks, viralBoostDays: viralDays },
          unlockedAchievements: Array.from(ach),
        };
      });
    }, 650);

    return () => clearInterval(timer);
  }, [speed, currentEvent.mult]);

  // Auto-save ke Supabase tiap 3 hari simulasi
  useEffect(() => {
    if (state.day > 1 && state.day % 3 === 0 && state.minuteOfDay < 30) {
      triggerCloudSave(latestStateRef.current, true);
    }
  }, [state.day, state.minuteOfDay, triggerCloudSave]);

  const handleMitraDecision = (task: IncomingTask, approve: boolean) => {
    const officeCap = OFFICE_LEVELS[state.officeLevel - 1]?.maxDrivers ?? 15;
    if (approve && state.motorDrivers + state.carDrivers >= officeCap) {
      showToast('Kapasitas mitra penuh! Upgrade kantor dulu.');
      return;
    }

    setState((prev) => {
      let ratingDelta = 0;
      let motorAdd = 0;
      let carAdd = 0;
      let cashAdd = 0;

      if (approve) {
        if (task.isValidDoc) {
          ratingDelta = 0.05;
          cashAdd = task.rewardCash;
          if (task.subtitle.includes('Mobil')) carAdd = 1;
          else motorAdd = 1;
        } else {
          ratingDelta = -0.2;
        }
      } else {
        ratingDelta = task.isValidDoc ? -0.05 : 0.05;
      }

      const nextVerif = prev.dailyVerified + 1;
      return {
        ...prev,
        cash: prev.cash + cashAdd,
        rating: Math.min(5.0, Math.max(1.0, Number((prev.rating + ratingDelta).toFixed(2)))),
        motorDrivers: prev.motorDrivers + motorAdd,
        carDrivers: prev.carDrivers + carAdd,
        dailyVerified: nextVerif,
        queue: prev.queue.filter((q) => q.id !== task.id),
        missions: prev.missions.map((m) =>
          m.id.startsWith('m2') ? { ...m, current: Math.min(m.target, nextVerif) } : m
        ),
      };
    });

    if (approve && !task.isValidDoc) {
      showToast('Waduh! Berkas palsu lolos, rating turun -0,2');
    } else {
      showToast(approve ? 'Mitra baru resmi bergabung!' : 'Berkas bermasalah ditolak.');
    }
  };

  const handleComplaintChoice = (task: IncomingTask, cost: number, ratingDelta: number) => {
    if (state.cash < cost) {
      showToast('Kas perusahaan tidak cukup untuk voucher!');
      return;
    }
    setState((prev) => ({
      ...prev,
      cash: prev.cash - cost,
      rating: Math.min(5.0, Math.max(1.0, Number((prev.rating + ratingDelta).toFixed(2)))),
      queue: prev.queue.filter((q) => q.id !== task.id),
    }));
    showToast('Komplain pelanggan selesai ditangani.');
  };

  const handleClaimMission = async (missionId: string) => {
    const mission = state.missions.find((m) => m.id === missionId);
    if (!mission || mission.claimed || mission.current < mission.target || busy) return;
    setBusy(true);
    try {
      await onAddPortalCoins(mission.rewardCoins, `Misi Harian: ${mission.label}`, 'juragan-ojol');
      setState((prev) => ({
        ...prev,
        cash: prev.cash + mission.rewardCash,
        missions: prev.missions.map((m) => (m.id === missionId ? { ...m, claimed: true } : m)),
      }));
      showToast(`+${formatRp(mission.rewardCash)} & +${mission.rewardCoins} koin portal!`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal klaim misi');
    } finally {
      setBusy(false);
    }
  };

  const handleBuyVehicle = (item: (typeof VEHICLE_CATALOG)[number], viaCredit: boolean) => {
    if (state.fleet.length >= state.garageSlots) {
      showToast('Slot garasi penuh! Perluas lahan parkir di tab Kantor.');
      return;
    }
    const downPayment = viaCredit ? Math.round(item.cashPrice * 0.2) : item.cashPrice;
    if (state.cash < downPayment) {
      showToast(`Kas kurang! Butuh ${formatRp(downPayment)}.`);
      return;
    }

    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const plate = `DK ${1000 + Math.floor(Math.random() * 8999)} ${letters[Math.floor(Math.random() * letters.length)]}${letters[Math.floor(Math.random() * letters.length)]}`;
    const newUnit: FleetUnit = {
      id: `unit-${Date.now()}`,
      plate,
      model: item.model,
      category: item.category,
      status: 'rented',
      dailyRate: item.dailyRate,
      monthlyInstallment: viaCredit ? item.installment : 0,
      remainingInstallment: viaCredit ? item.cashPrice - downPayment : 0,
      totalEarned: 0,
      tripsCount: 1,
      odometer: 12,
      condition: 100,
      hasGpsPro: state.perks.gpsProAll,
      hasInsurance: true,
      renterName: RENTER_NAMES[state.fleet.length % RENTER_NAMES.length],
    };

    setState((prev) => ({
      ...prev,
      cash: prev.cash - downPayment,
      fleet: [newUnit, ...prev.fleet],
    }));
    setShowBuyModal(false);
    showToast(`${item.model} (${plate}) siap disewakan!`);
  };

  const handleServiceUnit = (unitId: string) => {
    const cost = 350000;
    if (state.cash < cost) {
      showToast('Kas kurang untuk biaya servis (Rp350 rb).');
      return;
    }
    setState((prev) => ({
      ...prev,
      cash: prev.cash - cost,
      fleet: prev.fleet.map((u) => (u.id === unitId ? { ...u, condition: 100, status: 'rented' } : u)),
    }));
    showToast('Servis selesai! Kondisi unit kembali 100%.');
  };

  const handleHireOrUpgradeStaff = (role: keyof OjolGameState['staff']) => {
    const currentLv = state.staff[role];
    if (currentLv >= 5) return;
    const cost = (currentLv + 1) * 2000000;
    if (state.cash < cost) {
      showToast(`Kas kurang! Butuh ${formatRp(cost)}.`);
      return;
    }
    setState((prev) => ({
      ...prev,
      cash: prev.cash - cost,
      staff: { ...prev.staff, [role]: prev.staff[role] + 1 },
    }));
    showToast('Karyawan kantor berhasil direkrut/dilatih!');
  };

  const handleBuyCoinPerk = async (
    perkKey: 'autoAdmin' | 'gpsProAll' | 'cashInject' | 'rename' | 'viral',
    coinCost: number
  ) => {
    if (busy) return;
    if (portalCoins < coinCost) {
      showToast('Saldo koin NalarPlay tidak cukup!');
      return;
    }
    if (perkKey === 'rename') {
      setShowRenameModal(true);
      return;
    }

    setBusy(true);
    try {
      const labels: Record<string, string> = {
        autoAdmin: 'Beli Admin Otomatis (Juragan Ojol)',
        gpsProAll: 'Beli GPS Anti-Maling Pro (Juragan Ojol)',
        cashInject: 'Suntikan Modal Rp15 jt (Juragan Ojol)',
        viral: 'Iklan Viral 24 Jam (Juragan Ojol)',
      };
      await onSpendPortalCoins(coinCost, labels[perkKey], 'juragan-ojol');

      setState((prev) => {
        if (perkKey === 'autoAdmin') return { ...prev, perks: { ...prev.perks, autoAdmin: true } };
        if (perkKey === 'gpsProAll') {
          return {
            ...prev,
            perks: { ...prev.perks, gpsProAll: true },
            fleet: prev.fleet.map((u) => ({ ...u, hasGpsPro: true })),
          };
        }
        if (perkKey === 'cashInject') return { ...prev, cash: prev.cash + 15000000 };
        if (perkKey === 'viral') return { ...prev, perks: { ...prev.perks, viralBoostDays: prev.perks.viralBoostDays + 1 } };
        return prev;
      });
      showToast('Item Toko Koin berhasil diaktifkan!');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Transaksi koin gagal');
    } finally {
      setBusy(false);
    }
  };

  const hourStr = String(Math.floor(state.minuteOfDay / 60)).padStart(2, '0');
  const minStr = String(state.minuteOfDay % 60).padStart(2, '0');
  const dayProgress = Math.round((state.minuteOfDay / 1440) * 100);
  const currentOffice = OFFICE_LEVELS[state.officeLevel - 1] ?? OFFICE_LEVELS[0];
  const nextOffice = OFFICE_LEVELS[state.officeLevel];
  const avgCondition =
    state.fleet.length === 0
      ? 100
      : Math.round(state.fleet.reduce((acc, u) => acc + u.condition, 0) / state.fleet.length);

  return (
    <div className="flex min-h-dvh flex-col bg-[#F3F5F7] pb-20 text-zinc-900">
      {/* TOP DARK HEADER (IDENTIK GAYA APP-STYLE TYCOON) */}
      <header className="sticky top-0 z-30 bg-[#141A23] text-white shadow-md">
        {/* Bar 1: Back, Achievement, Selesai */}
        <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2.5">
          <button
            onClick={async () => {
              await triggerCloudSave(state, true);
              onExit();
            }}
            className="flex items-center gap-1.5 text-sm font-bold text-zinc-200 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="truncate max-w-[140px]">Juragan Ojol ...</span>
          </button>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-xs font-bold text-amber-300">
              <Award className="h-3.5 w-3.5" />
              <span>{state.unlockedAchievements.length}/{ACHIEVEMENTS_LIST.length}</span>
            </div>
            <button
              onClick={async () => {
                await triggerCloudSave(state, false);
                onExit();
              }}
              className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-white hover:bg-white/25"
            >
              Selesai
            </button>
          </div>
        </div>

        {/* Bar 2: Identitas Perusahaan, Rating, Kas & Koin Portal */}
        <div className="flex items-center justify-between px-3.5 pt-2.5 pb-1.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400 text-[#141A23] shadow">
              <Bike className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold leading-tight text-white">{state.companyName}</h1>
              <div className="mt-0.5 flex items-center gap-1 text-xs font-bold text-amber-400">
                <Star className="h-3.5 w-3.5 fill-current" />
                <span>{state.rating.toFixed(1)}</span>
                <span className="ml-1 text-[11px] font-normal text-zinc-400">
                  • {state.motorDrivers + state.carDrivers} Mitra
                </span>
              </div>
            </div>
          </div>

          <div className="text-right">
            <p className="text-base font-black tracking-tight text-white">{formatRp(state.cash)}</p>
            <div className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-[11px] font-bold text-amber-300">
              <Coins className="h-3 w-3" />
              <span>{portalCoins}</span>
            </div>
          </div>
        </div>

        {/* Bar 3: Hari, Jam & Progress Bar */}
        <div className="flex items-center gap-2.5 px-3.5 py-1 text-[11px] font-semibold text-zinc-300">
          <span className="shrink-0">
            Hari {state.day}, {hourStr}:{minStr}
          </span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-amber-400 transition-all duration-300"
              style={{ width: `${dayProgress}%` }}
            />
          </div>
        </div>

        {/* Bar 4: Speed Controls (Dijeda, 1/2x .. 8x) */}
        <div className="flex items-center justify-between gap-1 px-3.5 py-2">
          <span className="text-[11px] font-semibold text-zinc-400">
            {speed === 0 ? 'Dijeda' : 'Waktu'}
          </span>
          <div className="flex flex-1 justify-end gap-1">
            {([0, 0.5, 1, 2, 4, 6, 8] as SimSpeed[]).map((spd) => {
              const active = speed === spd;
              return (
                <button
                  key={spd}
                  onClick={() => setSpeed(spd)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                    active
                      ? 'bg-amber-400 text-[#141A23]'
                      : 'bg-white/10 text-zinc-300 hover:bg-white/20'
                  }`}
                >
                  {spd === 0 ? '❚❚' : spd === 0.5 ? '½×' : `${spd}×`}
                </button>
              );
            })}
          </div>
        </div>

        {/* Bar 5: Event Banner */}
        <div className="flex items-center justify-between border-t border-white/10 bg-[#1B222E] px-3.5 py-1.5 text-[11px]">
          <span className="font-semibold text-zinc-200">{currentEvent.name}</span>
          <div className="flex items-center gap-1.5">
            <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-bold text-amber-300">
              Order {currentEvent.demandBonus}
            </span>
            <span className="rounded bg-emerald-400/20 px-1.5 py-0.5 font-bold text-emerald-300">
              Tarif {currentEvent.tariffBonus}
            </span>
          </div>
        </div>
      </header>

      {/* TAB 1: OPERASIONAL */}
      {activeTab === 'operasional' && (
        <main className="space-y-4 p-3.5">
          {/* Misi Harian Card */}
          <section className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-zinc-200/80">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
                  <Award className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-xs font-extrabold text-zinc-900">
                    Misi Harian ({state.missions.filter((m) => m.current >= m.target).length}/3)
                  </h2>
                  <p className="text-[11px] text-zinc-500">Selesaikan untuk bonus kas & koin portal</p>
                </div>
              </div>
            </div>

            <div className="mt-3 space-y-2.5">
              {state.missions.map((m) => {
                const done = m.current >= m.target;
                const pct = Math.min(100, Math.round((m.current / m.target) * 100));
                return (
                  <div key={m.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-700">{m.label}</span>
                      {m.claimed ? (
                        <span className="font-bold text-emerald-600">Diklaim</span>
                      ) : done ? (
                        <button
                          onClick={() => handleClaimMission(m.id)}
                          disabled={busy}
                          className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-extrabold text-zinc-950"
                        >
                          Klaim +{m.rewardCoins} Koin
                        </button>
                      ) : (
                        <span className="text-[11px] font-semibold text-zinc-500">
                          {m.target >= 100000 ? `${formatRp(m.current)} / ${formatRp(m.target)}` : `${m.current}/${m.target}`}
                        </span>
                      )}
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-zinc-100">
                      <div
                        className={`h-full rounded-full transition-all ${done ? 'bg-emerald-500' : 'bg-amber-400'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Radar Kota Live (Peta Ringan Vektor) */}
          <section className="relative overflow-hidden rounded-2xl bg-[#E8ECEF] p-3.5 shadow-sm ring-1 ring-zinc-300/80">
            <svg viewBox="0 0 360 130" className="absolute inset-0 h-full w-full opacity-60">
              <rect width="360" height="130" fill="#EAECEF" />
              <path d="M0 35 L360 85 M40 0 L120 130 M240 0 L190 130 M0 100 L360 25" stroke="#FCD34D" strokeWidth="7" fill="none" />
              <path d="M0 35 L360 85 M40 0 L120 130 M240 0 L190 130 M0 100 L360 25" stroke="#FFFFFF" strokeWidth="3" fill="none" />
              <rect x="135" y="42" width="44" height="24" rx="4" fill="#BBF7D0" />
              <rect x="260" y="75" width="52" height="28" rx="4" fill="#BBF7D0" />
            </svg>

            <div className="relative z-10 flex h-28 flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#141A23]/85 px-2.5 py-1 text-[11px] font-bold text-white">
                  <span className="h-2 w-2 animate-ping rounded-full bg-emerald-400" />
                  GPS Armada Live
                </span>
                <span className="rounded-full bg-[#141A23]/85 px-2.5 py-1 text-[11px] font-bold text-amber-300">
                  {state.motorDrivers + state.carDrivers} unit narik
                </span>
              </div>

              {/* Marker Driver Bergerak */}
              <div className="relative h-10">
                <span
                  className="absolute rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white shadow transition-all duration-700"
                  style={{ left: `${18 + ((state.minuteOfDay / 15) % 45)}%`, top: '2px' }}
                >
                  DRV-01
                </span>
                <span
                  className="absolute rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold text-zinc-950 shadow transition-all duration-700"
                  style={{ right: `${15 + ((state.minuteOfDay / 20) % 40)}%`, bottom: '0px' }}
                >
                  HQ • P
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-white/90 px-2.5 py-1 text-[11px] font-bold text-zinc-800 shadow-sm">
                  {currentOffice.zone} • Lv.{state.officeLevel}
                </span>
                <span className="rounded-lg bg-white/90 px-2 py-1 text-[10px] font-semibold text-zinc-600 shadow-sm">
                  {state.completedOrders} order selesai
                </span>
              </div>
            </div>
          </section>

          {/* Antrean Komplain & Verifikasi Mitra */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-zinc-900">Antrean Operasional ({state.queue.length})</h2>
              <span className="text-[11px] text-zinc-500">
                {state.staff.adminVerif > 0 || state.staff.csSupport > 0 ? 'Staf aktif membantu' : 'Mode Manual'}
              </span>
            </div>

            {state.queue.length === 0 ? (
              <div className="rounded-2xl bg-white p-5 text-center shadow-sm ring-1 ring-zinc-200/80">
                <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-500" />
                <p className="mt-1.5 text-xs font-bold text-zinc-700">Semua berkas & komplain beres!</p>
                <p className="mt-0.5 text-[11px] text-zinc-500">Jalankan waktu untuk menerima order & pendaftaran baru.</p>
              </div>
            ) : (
              state.queue.map((task) => (
                <div key={task.id} className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-zinc-200/80">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          task.kind === 'mitra'
                            ? task.isValidDoc
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {task.badge}
                      </span>
                      <h3 className="mt-1 text-sm font-extrabold text-zinc-900">{task.title}</h3>
                      <p className="text-[11px] font-semibold text-zinc-500">{task.subtitle}</p>
                    </div>
                    <div className="flex items-center gap-1 text-[11px] font-bold text-amber-600">
                      <Clock className="h-3.5 w-3.5" />
                      <span>{Math.max(0, Math.round(task.timeLeft))}%</span>
                    </div>
                  </div>

                  <p className="mt-2 rounded-xl bg-zinc-50 p-2.5 text-xs leading-relaxed text-zinc-700">
                    {task.detail}
                  </p>

                  {task.kind === 'mitra' ? (
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        onClick={() => handleMitraDecision(task, false)}
                        className="flex items-center justify-center gap-1.5 rounded-xl bg-zinc-100 py-2 text-xs font-extrabold text-zinc-700 hover:bg-zinc-200"
                      >
                        <XCircle className="h-4 w-4 text-rose-500" />
                        <span>Tolak Berkas</span>
                      </button>
                      <button
                        onClick={() => handleMitraDecision(task, true)}
                        className="flex items-center justify-center gap-1.5 rounded-xl bg-amber-400 py-2 text-xs font-extrabold text-zinc-950 hover:bg-amber-300"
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
                          onClick={() => handleComplaintChoice(task, opt.cost, opt.ratingDelta)}
                          className={`rounded-xl px-2.5 py-2 text-left transition ${
                            idx === 0
                              ? 'bg-amber-400 text-zinc-950 hover:bg-amber-300'
                              : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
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

      {/* TAB 2: MITRA & STAF */}
      {activeTab === 'mitra' && (
        <main className="space-y-4 p-3.5">
          {/* Ringkasan Mitra */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-zinc-200/80">
              <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-500">
                <Bike className="h-4 w-4 text-emerald-600" />
                <span>Mitra Motor</span>
              </div>
              <p className="mt-1 text-2xl font-black text-zinc-900">{state.motorDrivers}</p>
              <p className="text-[11px] text-zinc-500">Aktif narik harian</p>
            </div>
            <div className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-zinc-200/80">
              <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-500">
                <Car className="h-4 w-4 text-blue-600" />
                <span>Mitra Mobil</span>
              </div>
              <p className="mt-1 text-2xl font-black text-zinc-900">{state.carDrivers}</p>
              <p className="text-[11px] text-zinc-500">Kapasitas maks: {currentOffice.maxDrivers}</p>
            </div>
          </div>

          {/* Strategi Komisi & Promo */}
          <section className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-zinc-200/80">
            <h2 className="text-sm font-extrabold text-zinc-900">Kebijakan Potongan & Promo</h2>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              Komisi tinggi menambah profit per trip, namun memperlambat pertumbuhan mitra.
            </p>

            <div className="mt-3">
              <p className="text-xs font-bold text-zinc-700">Potongan Komisi Aplikasi: {state.commissionRate}%</p>
              <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                {[10, 15, 20, 25].map((rate) => (
                  <button
                    key={rate}
                    onClick={() => setState((prev) => ({ ...prev, commissionRate: rate }))}
                    className={`rounded-xl py-1.5 text-xs font-extrabold ${
                      state.commissionRate === rate
                        ? 'bg-amber-400 text-zinc-950'
                        : 'bg-zinc-100 text-zinc-600'
                    }`}
                  >
                    {rate}%
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3.5 border-t border-zinc-100 pt-3">
              <p className="text-xs font-bold text-zinc-700">Anggaran Promo Pelanggan</p>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {[
                  { key: 'hemat', label: 'Hemat (Rp0)' },
                  { key: 'normal', label: 'Normal (Rp150rb)' },
                  { key: 'bakar', label: 'Bakar Uang (Rp500rb)' },
                ].map((p) => (
                  <button
                    key={p.key}
                    onClick={() =>
                      setState((prev) => ({ ...prev, promoLevel: p.key as OjolGameState['promoLevel'] }))
                    }
                    className={`rounded-xl px-2 py-2 text-[11px] font-extrabold ${
                      state.promoLevel === p.key
                        ? 'bg-[#141A23] text-amber-300'
                        : 'bg-zinc-100 text-zinc-600'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Rekrut Karyawan Kantor */}
          <section className="space-y-2.5">
            <h2 className="text-sm font-extrabold text-zinc-900">Karyawan Kantor (Otomasi Kerja)</h2>

            {[
              {
                key: 'adminVerif' as const,
                title: 'Admin Verifikasi Mitra',
                desc: 'Otomatis mengecek SIM/STNK & meloloskan mitra valid.',
                icon: FileCheck,
              },
              {
                key: 'csSupport' as const,
                title: 'Staf Customer Support',
                desc: 'Otomatis menyelesaikan komplain tanpa menurunkan rating.',
                icon: Headphones,
              },
              {
                key: 'itServer' as const,
                title: 'Tim IT & Server Dispatch',
                desc: 'Meningkatkan kapasitas maksimal orderan per jam.',
                icon: Server,
              },
            ].map((item) => {
              const lv = state.staff[item.key];
              const cost = (lv + 1) * 2000000;
              const Icon = item.icon;
              return (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-zinc-200/80"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-xs font-extrabold text-zinc-900">
                        {item.title} <span className="text-amber-600">Lv.{lv}/5</span>
                      </h3>
                      <p className="mt-0.5 text-[11px] leading-snug text-zinc-500">{item.desc}</p>
                      <p className="mt-1 text-[10px] font-semibold text-zinc-400">
                        Gaji: {formatRp(lv * 150000)}/hari
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleHireOrUpgradeStaff(item.key)}
                    disabled={lv >= 5}
                    className="shrink-0 rounded-xl bg-amber-400 px-3 py-2 text-xs font-extrabold text-zinc-950 disabled:bg-zinc-200 disabled:text-zinc-500"
                  >
                    {lv >= 5 ? 'Maks' : formatRp(cost)}
                  </button>
                </div>
              );
            })}
          </section>
        </main>
      )}

      {/* TAB 3: RENTAL ARMADA */}
      {activeTab === 'rental' && (
        <main className="space-y-4 p-3.5">
          {/* 3 KPI Boxes */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-zinc-200/80">
              <p className="text-base font-black text-zinc-900">
                {state.fleet.length}/{state.garageSlots}
              </p>
              <p className="text-[11px] text-zinc-500">Armada</p>
            </div>
            <div className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-zinc-200/80">
              <p className="text-base font-black text-zinc-900">
                {state.fleet.filter((u) => u.status === 'rented').length}
              </p>
              <p className="text-[11px] text-zinc-500">Disewa</p>
            </div>
            <div className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-zinc-200/80">
              <p className="text-base font-black text-zinc-900">{avgCondition}%</p>
              <p className="text-[11px] text-zinc-500">Kondisi rata2</p>
            </div>
          </div>

          <button
            onClick={() => setShowBuyModal(true)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 py-3 text-xs font-extrabold text-zinc-950 shadow-sm hover:bg-amber-300"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Unit Motor / Mobil Rental</span>
          </button>

          {/* Tagihan Berkala */}
          <div className="flex items-center justify-between rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-zinc-200/80">
            <div>
              <h3 className="text-xs font-extrabold text-zinc-900">Tagihan Berkala Armada</h3>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Hari ke-{Math.ceil(state.day / 15) * 15} (cicilan, pajak & asuransi)
              </p>
            </div>
            <span className="text-sm font-black text-zinc-900">
              {formatRp(
                state.fleet.reduce(
                  (sum, u) => sum + (u.remainingInstallment > 0 ? u.monthlyInstallment : 250000),
                  0
                )
              )}
            </span>
          </div>

          {/* Daftar Unit Armada */}
          <section className="space-y-2.5">
            <h2 className="text-sm font-extrabold text-zinc-900">Daftar Unit Rental ({state.fleet.length})</h2>
            {state.fleet.length === 0 ? (
              <div className="rounded-2xl bg-white p-5 text-center shadow-sm ring-1 ring-zinc-200/80">
                <Car className="mx-auto h-7 w-7 text-zinc-400" />
                <p className="mt-1.5 text-xs font-bold text-zinc-700">Belum punya unit sewa</p>
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  Beli motor atau mobil untuk disewakan ke mitra dengan setoran harian!
                </p>
              </div>
            ) : (
              state.fleet.map((u) => (
                <div key={u.id} className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-zinc-200/80">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="rounded border border-zinc-300 bg-zinc-50 px-1.5 py-0.5 text-[10px] font-black text-zinc-800">
                          {u.plate}
                        </span>
                        <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                          Disewa • {u.renterName}
                        </span>
                      </div>
                      <h3 className="mt-1.5 text-sm font-extrabold text-zinc-900">{u.model}</h3>
                      <p className="text-[11px] text-zinc-500">
                        Pendapatan {formatRp(u.totalEarned)} • {u.odometer.toLocaleString('id-ID')} km
                      </p>
                    </div>
                    <span className="text-xs font-extrabold text-emerald-600">
                      +{formatRp(u.dailyRate)}/hr
                    </span>
                  </div>

                  {/* Condition Bar */}
                  <div className="mt-2.5 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-100">
                      <div
                        className={`h-full rounded-full ${
                          u.condition > 60 ? 'bg-emerald-500' : u.condition > 35 ? 'bg-amber-400' : 'bg-rose-500'
                        }`}
                        style={{ width: `${u.condition}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-bold text-zinc-600">{Math.round(u.condition)}%</span>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-2.5">
                    <div className="flex gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-600">
                        <MapPin className="h-3 w-3" />
                        {u.hasGpsPro ? 'GPS Pro' : 'GPS Dasar'}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-600">
                        <ShieldCheck className="h-3 w-3" />
                        Asuransi
                      </span>
                    </div>

                    <button
                      onClick={() => handleServiceUnit(u.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 px-2.5 py-1 text-[11px] font-bold text-zinc-800 hover:bg-zinc-200"
                    >
                      <Wrench className="h-3 w-3" />
                      <span>Servis (Rp350rb)</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>
        </main>
      )}

      {/* TAB 4: KANTOR */}
      {activeTab === 'kantor' && (
        <main className="space-y-4 p-3.5">
          {/* Kartu Level Kantor */}
          <div className="rounded-2xl bg-[#18202C] p-4 text-white shadow-sm">
            <p className="text-[11px] font-semibold text-zinc-400">Level usaha {state.officeLevel}/4</p>
            <h2 className="mt-0.5 text-lg font-black">{currentOffice.name}</h2>
            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {[1, 2, 3, 4].map((lv) => (
                <div
                  key={lv}
                  className={`h-1.5 rounded-full ${lv <= state.officeLevel ? 'bg-amber-400' : 'bg-white/15'}`}
                />
              ))}
            </div>
            <p className="mt-2.5 text-xs text-zinc-300">
              Maks {currentOffice.maxDrivers} mitra, {state.garageSlots} slot rental, {currentOffice.zone}
            </p>

            {nextOffice ? (
              <button
                onClick={() => {
                  if (state.cash < nextOffice.upgradeCost) {
                    showToast(`Kas kurang! Butuh ${formatRp(nextOffice.upgradeCost)}.`);
                    return;
                  }
                  setState((prev) => ({
                    ...prev,
                    cash: prev.cash - nextOffice.upgradeCost,
                    officeLevel: prev.officeLevel + 1,
                    garageSlots: prev.garageSlots + 2,
                  }));
                  showToast(`Selamat! Kantor naik ke ${nextOffice.name}!`);
                }}
                className="mt-3.5 w-full rounded-xl bg-white py-2.5 text-xs font-extrabold text-[#141A23] hover:bg-zinc-100"
              >
                ↑ Naik ke {nextOffice.name} ({formatRp(nextOffice.upgradeCost)})
              </button>
            ) : (
              <div className="mt-3.5 rounded-xl bg-amber-400/20 py-2 text-center text-xs font-bold text-amber-300">
                Level Kantor Maksimal Tercapai
              </div>
            )}
          </div>

          {/* Perluasan Parkir Rental */}
          <div className="flex items-center justify-between rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-zinc-200/80">
            <div>
              <h3 className="text-xs font-extrabold text-zinc-900">Lahan Parkir Rental ({state.garageSlots} slot)</h3>
              <p className="mt-0.5 text-[11px] text-zinc-500">+1 kapasitas unit sewa motor/mobil</p>
            </div>
            <button
              onClick={() => {
                const cost = state.garageSlots * 3500000;
                if (state.cash < cost) {
                  showToast(`Kas kurang! Butuh ${formatRp(cost)}.`);
                  return;
                }
                setState((prev) => ({
                  ...prev,
                  cash: prev.cash - cost,
                  garageSlots: prev.garageSlots + 1,
                }));
                showToast('+1 Slot parkir rental ditambahkan!');
              }}
              className="rounded-xl bg-zinc-100 px-3 py-2 text-xs font-extrabold text-zinc-900 hover:bg-zinc-200"
            >
              +1 • {formatRp(state.garageSlots * 3500000)}
            </button>
          </div>

          {/* Pencapaian */}
          <section>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-zinc-900">Pencapaian</h2>
              <span className="text-xs font-bold text-zinc-500">
                {state.unlockedAchievements.length}/{ACHIEVEMENTS_LIST.length}
              </span>
            </div>
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              {ACHIEVEMENTS_LIST.map((a) => {
                const unlocked = state.unlockedAchievements.includes(a.id);
                return (
                  <div
                    key={a.id}
                    className={`flex flex-col items-center justify-center rounded-2xl p-3 text-center shadow-sm ring-1 ${
                      unlocked
                        ? 'bg-white text-zinc-900 ring-amber-300'
                        : 'bg-zinc-100 text-zinc-400 ring-zinc-200/60'
                    }`}
                  >
                    <Award className={`h-5 w-5 ${unlocked ? 'text-amber-500' : 'text-zinc-400'}`} />
                    <span className="mt-1.5 text-[11px] font-bold leading-tight">{a.label}</span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Statistik */}
          <section className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-zinc-200/80">
            <h2 className="text-sm font-extrabold text-zinc-900">Statistik Perusahaan</h2>
            <div className="mt-2.5 divide-y divide-zinc-100 text-xs">
              <div className="flex justify-between py-2">
                <span className="text-zinc-500">Total pendapatan</span>
                <span className="font-extrabold text-zinc-900">{formatRp(state.totalRevenue)}</span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-zinc-500">Order selesai</span>
                <span className="font-extrabold text-zinc-900">{state.completedOrders.toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-zinc-500">Mitra aktif</span>
                <span className="font-extrabold text-zinc-900">{state.motorDrivers + state.carDrivers}</span>
              </div>
            </div>
          </section>
        </main>
      )}

      {/* TAB 5: LAINNYA (TOKO KOIN & PENGATURAN) */}
      {activeTab === 'lainnya' && (
        <main className="space-y-4 p-3.5">
          {/* Sub-tab Switcher */}
          <div className="grid grid-cols-2 gap-1 rounded-2xl bg-zinc-200/80 p-1">
            <button
              onClick={() => setSubTabLainnya('toko')}
              className={`rounded-xl py-2 text-xs font-extrabold transition ${
                subTabLainnya === 'toko' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-600'
              }`}
            >
              Toko Koin Portal
            </button>
            <button
              onClick={() => setSubTabLainnya('pengaturan')}
              className={`rounded-xl py-2 text-xs font-extrabold transition ${
                subTabLainnya === 'pengaturan' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-600'
              }`}
            >
              Pengaturan & Save
            </button>
          </div>

          {subTabLainnya === 'toko' ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-zinc-200/80">
                <div>
                  <p className="text-[11px] text-zinc-500">Saldo Koin NalarPlay</p>
                  <p className="text-base font-black text-zinc-900">{portalCoins} koin</p>
                </div>
                <ShoppingBag className="h-5 w-5 text-amber-500" />
              </div>

              {[
                {
                  key: 'autoAdmin' as const,
                  title: 'Admin Otomatis',
                  desc: 'Permanen: berkas mitra valid dan komplain pelanggan langsung beres otomatis tanpa menunggu.',
                  cost: 120,
                  owned: state.perks.autoAdmin,
                  icon: Zap,
                },
                {
                  key: 'gpsProAll' as const,
                  title: 'GPS Anti-Maling Pro',
                  desc: 'Permanen: seluruh unit rental terpasang GPS Pro pelacak real-time.',
                  cost: 80,
                  owned: state.perks.gpsProAll,
                  icon: MapPin,
                },
                {
                  key: 'cashInject' as const,
                  title: 'Suntikan Modal Rp15 jt',
                  desc: 'Uang tunai langsung masuk ke kas perusahaan untuk ekspansi armada.',
                  cost: 40,
                  owned: false,
                  icon: TrendingUp,
                },
                {
                  key: 'rename' as const,
                  title: 'Ganti Nama Usaha',
                  desc: 'Ubah nama PT perusahaan ride-hailing dan rental milikmu.',
                  cost: 30,
                  owned: false,
                  icon: Building2,
                },
                {
                  key: 'viral' as const,
                  title: 'Iklan Viral 24 Jam',
                  desc: 'Orderan masuk naik 2× lipat selama 1 hari penuh di dalam simulasi.',
                  cost: 50,
                  owned: false,
                  icon: Users,
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-3 rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-zinc-200/80"
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="text-xs font-extrabold text-zinc-900">{item.title}</h3>
                        <p className="mt-0.5 text-[11px] leading-snug text-zinc-500">{item.desc}</p>
                      </div>
                    </div>

                    {item.owned ? (
                      <span className="shrink-0 rounded-xl bg-emerald-100 px-3 py-1.5 text-xs font-extrabold text-emerald-700">
                        Dimiliki
                      </span>
                    ) : (
                      <button
                        onClick={() => handleBuyCoinPerk(item.key, item.cost)}
                        disabled={busy}
                        className="flex shrink-0 items-center gap-1 rounded-xl bg-amber-400 px-3 py-2 text-xs font-extrabold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
                      >
                        <Coins className="h-3.5 w-3.5" />
                        <span>{item.cost}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-zinc-200/80">
                <div>
                  <h3 className="text-xs font-extrabold text-zinc-900">Auto-Servis Armada</h3>
                  <p className="text-[11px] text-zinc-500">Servis otomatis saat kondisi unit &lt; 45%</p>
                </div>
                <button
                  onClick={() =>
                    setState((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, autoService: !prev.settings.autoService },
                    }))
                  }
                  className={`h-6 w-11 rounded-full p-0.5 transition ${
                    state.settings.autoService ? 'bg-emerald-500' : 'bg-zinc-300'
                  }`}
                >
                  <div
                    className={`h-5 w-5 rounded-full bg-white transition ${
                      state.settings.autoService ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-zinc-200/80">
                <div>
                  <h3 className="text-xs font-extrabold text-zinc-900">Simpan ke Supabase</h3>
                  <p className="text-[11px] text-zinc-500">
                    {state.lastSavedAt ? `Tersimpan ${state.lastSavedAt}` : 'Auto-save aktif tiap 3 hari'}
                  </p>
                </div>
                <button
                  onClick={() => triggerCloudSave(state, false)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#141A23] px-3.5 py-2 text-xs font-extrabold text-white"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Simpan</span>
                </button>
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-zinc-200/80">
                <div>
                  <h3 className="text-xs font-extrabold text-rose-600">Mulai Ulang dari Nol</h3>
                  <p className="text-[11px] text-zinc-500">Reset kas, mitra, dan armada (koin portal aman)</p>
                </div>
                <button
                  onClick={async () => {
                    await triggerCloudSave(INITIAL_OJOL_STATE, false);
                    showToast('Permainan diulang dari Hari 1.');
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-rose-50 px-3 py-2 text-xs font-extrabold text-rose-600"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          )}
        </main>
      )}

      {/* MODAL BELI UNIT RENTAL */}
      {showBuyModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3">
          <div className="w-full max-w-[460px] rounded-3xl bg-white p-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <h3 className="text-sm font-black text-zinc-900">Dealer Armada Rental</h3>
              <button
                onClick={() => setShowBuyModal(false)}
                className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-bold text-zinc-600"
              >
                Tutup
              </button>
            </div>
            <div className="mt-3 space-y-2.5">
              {VEHICLE_CATALOG.map((v) => (
                <div key={v.model} className="rounded-2xl border border-zinc-200 p-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-bold text-zinc-600">
                        {v.category}
                      </span>
                      <h4 className="mt-1 text-sm font-extrabold text-zinc-900">{v.model}</h4>
                    </div>
                    <span className="text-xs font-extrabold text-emerald-600">
                      Setoran {formatRp(v.dailyRate)}/hr
                    </span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    <button
                      onClick={() => handleBuyVehicle(v, false)}
                      className="rounded-xl bg-amber-400 py-2 text-xs font-extrabold text-zinc-950"
                    >
                      Tunai {formatRp(v.cashPrice)}
                    </button>
                    <button
                      onClick={() => handleBuyVehicle(v, true)}
                      className="rounded-xl bg-[#141A23] py-2 text-xs font-extrabold text-white"
                    >
                      DP 20% ({formatRp(v.cashPrice * 0.2)})
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL GANTI NAMA PERUSAHAAN */}
      {showRenameModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-[400px] rounded-3xl bg-white p-4 shadow-2xl">
            <h3 className="text-sm font-black text-zinc-900">Ganti Nama Usaha (30 Koin)</h3>
            <input
              type="text"
              value={renameInput}
              onChange={(e) => setRenameInput(e.target.value)}
              placeholder={state.companyName}
              className="mt-3 w-full rounded-xl border border-zinc-300 px-3 py-2 text-xs text-zinc-900 focus:border-amber-400 focus:outline-none"
            />
            <div className="mt-3 flex justify-end gap-2">
              <button
                onClick={() => setShowRenameModal(false)}
                className="rounded-xl bg-zinc-100 px-3.5 py-2 text-xs font-bold text-zinc-600"
              >
                Batal
              </button>
              <button
                onClick={async () => {
                  const clean = renameInput.trim();
                  if (!clean) return;
                  setBusy(true);
                  try {
                    await onSpendPortalCoins(30, `Ganti Nama Usaha: ${clean}`, 'juragan-ojol');
                    setState((prev) => ({ ...prev, companyName: clean }));
                    setRenameInput('');
                    setShowRenameModal(false);
                    showToast('Nama perusahaan berhasil diubah!');
                  } catch (e) {
                    showToast(e instanceof Error ? e.message : 'Gagal ganti nama');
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

      {/* TOAST */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#141A23] px-4 py-2 text-xs font-bold text-white shadow-lg">
          {toast}
        </div>
      )}

      {/* BOTTOM NAVIGATION 5 TAB */}
      <nav className="fixed bottom-0 left-1/2 z-40 flex w-full max-w-[480px] -translate-x-1/2 items-center justify-around bg-[#141A23] px-1.5 py-2 text-zinc-400 shadow-2xl">
        {[
          { key: 'operasional' as const, label: 'Operasional', icon: ClipboardList, badge: state.queue.length },
          { key: 'mitra' as const, label: 'Mitra & Staf', icon: Users, badge: 0 },
          { key: 'rental' as const, label: 'Rental', icon: Car, badge: 0 },
          { key: 'kantor' as const, label: 'Kantor', icon: Briefcase, badge: 0 },
          { key: 'lainnya' as const, label: 'Lainnya', icon: MoreHorizontal, badge: 0 },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`relative flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1.5 text-[10px] font-bold transition ${
                active ? 'bg-white/10 text-amber-400' : 'text-zinc-400 hover:text-zinc-200'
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
