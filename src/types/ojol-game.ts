export type SimSpeed = 0 | 0.5 | 1 | 2 | 4 | 6 | 8;

export type OjolTab = 'operasional' | 'mitra' | 'rental' | 'kantor' | 'lainnya';

export interface IncomingTask {
  id: string;
  kind: 'mitra' | 'komplain';
  title: string;
  subtitle: string;
  detail: string;
  badge: string;
  isValidDoc?: boolean;
  rewardCash: number;
  timeLeft: number; // 0..100%
  options?: {
    label: string;
    cost: number;
    ratingDelta: number;
    desc: string;
  }[];
}

export interface FleetUnit {
  id: string;
  plate: string;
  model: string;
  category: 'Motor' | 'Mobil';
  status: 'available' | 'rented' | 'maintenance' | 'stolen';
  dailyRate: number;
  monthlyInstallment: number;
  remainingInstallment: number;
  totalEarned: number;
  tripsCount: number;
  odometer: number;
  condition: number; // 0..100
  hasGpsPro: boolean;
  hasInsurance: boolean;
  renterName?: string;
}

export interface DailyMission {
  id: string;
  label: string;
  target: number;
  current: number;
  rewardCash: number;
  rewardCoins: number;
  claimed: boolean;
}

export interface OjolGameState {
  companyName: string;
  cash: number;
  totalRevenue: number;
  rating: number;
  day: number;
  minuteOfDay: number; // 0..1439 (480 = 08:00)
  officeLevel: number; // 1..4
  garageSlots: number;
  motorDrivers: number;
  carDrivers: number;
  completedOrders: number;
  dailyRevenue: number;
  dailyOrders: number;
  dailyVerified: number;
  commissionRate: number; // 10, 15, 20, 25
  promoLevel: 'hemat' | 'normal' | 'bakar';
  staff: {
    adminVerif: number; // 0..5
    csSupport: number; // 0..5
    itServer: number; // 0..5
  };
  perks: {
    autoAdmin: boolean;
    gpsProAll: boolean;
    viralBoostDays: number;
  };
  settings: {
    autoRejectInvalid: boolean;
    autoService: boolean;
  };
  fleet: FleetUnit[];
  queue: IncomingTask[];
  missions: DailyMission[];
  unlockedAchievements: string[];
  lastSavedAt: string | null;
}

export const INITIAL_OJOL_STATE: OjolGameState = {
  companyName: 'PT Nalar Trans',
  cash: 8500000,
  totalRevenue: 8500000,
  rating: 4.8,
  day: 1,
  minuteOfDay: 480, // 08:00
  officeLevel: 1,
  garageSlots: 2,
  motorDrivers: 6,
  carDrivers: 2,
  completedOrders: 14,
  dailyRevenue: 0,
  dailyOrders: 0,
  dailyVerified: 0,
  commissionRate: 15,
  promoLevel: 'normal',
  staff: {
    adminVerif: 0,
    csSupport: 0,
    itServer: 1,
  },
  perks: {
    autoAdmin: false,
    gpsProAll: false,
    viralBoostDays: 0,
  },
  settings: {
    autoRejectInvalid: false,
    autoService: false,
  },
  fleet: [],
  queue: [
    {
      id: 'init-1',
      kind: 'mitra',
      title: 'Budi Santoso',
      subtitle: 'Daftar Mitra Motor • Hondo Beot',
      detail: 'SIM C aktif s.d. 2029, STNK & plat nomor sesuai foto.',
      badge: 'Berkas Lengkap',
      isValidDoc: true,
      rewardCash: 150000,
      timeLeft: 95,
    },
    {
      id: 'init-2',
      kind: 'komplain',
      title: 'Siska Amanda (Pelanggan)',
      subtitle: 'Komplain Order • Titik Jemput',
      detail: 'Driver menunggu di pintu selatan mal padahal titik di lobi utara.',
      badge: 'Butuh Mediasi',
      rewardCash: 80000,
      timeLeft: 88,
      options: [
        { label: 'Voucher Rp20 rb', cost: 20000, ratingDelta: 0.05, desc: 'Pelanggan senang, rating naik' },
        { label: 'Tegur Driver', cost: 0, ratingDelta: -0.05, desc: 'Hemat kas, rating sedikit turun' },
      ],
    },
  ],
  missions: [
    { id: 'm1', label: 'Selesaikan 15 orderan hari ini', target: 15, current: 0, rewardCash: 450000, rewardCoins: 5, claimed: false },
    { id: 'm2', label: 'Verifikasi 2 mitra baru', target: 2, current: 0, rewardCash: 350000, rewardCoins: 5, claimed: false },
    { id: 'm3', label: 'Raih omzet harian Rp1,2 jt', target: 1200000, current: 0, rewardCash: 600000, rewardCoins: 10, claimed: false },
  ],
  unlockedAchievements: ['first_office'],
  lastSavedAt: null,
};
