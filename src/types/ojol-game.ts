export type SimSpeed = 0 | 1 | 2 | 4;
export type OjolTab = 'radar' | 'pasar' | 'armada' | 'kantor' | 'akun';
export type CityId = 'bali' | 'jakarta' | 'bandung' | 'surabaya';
export type DriverTier = 'reguler' | 'andalan' | 'prioritas';
export type StaffRole = 'adminVerif' | 'csSupport' | 'itServer';
export type StaffAssignment = 'hq' | 'regional_lead' | 'rest';
export type RentalContractType = 'daily' | 'rent_to_own';

export interface StaffMember {
  id: string;
  name: string;
  role: StaffRole;
  division: string;
  level: number;
  dailySalary: number;
  specialty: string;
  stamina: number;
  skillLevel: number;
  assignment: StaffAssignment;
  tasksHandled: number;
  valueSaved: number;
}

export interface DriverMember {
  id: string;
  name: string;
  vehicleType: 'Motor' | 'Mobil';
  tier: DriverTier;
  ordersCompleted: number;
  onlineHours: number;
  rating: number;
  completionRate: number;
  assignedFleetId?: string;
  ownedVehicleBonus?: boolean;
}

export interface ActiveCampaign {
  id: string;
  name: string;
  dailyCost: number;
  userGainPerDay: number;
  demandBoost: number;
  daysLeft: number;
}

export interface WorldEvent {
  id: string;
  title: string;
  severity: 'info' | 'warning' | 'danger' | 'bonus';
  summary: string;
  demandMult: number;
  supplyMult: number;
  tariffMult: number;
  complaintChance: number;
}

export interface IncomingTask {
  id: string;
  kind: 'mitra' | 'komplain' | 'insiden' | 'it_proposal';
  title: string;
  subtitle: string;
  detail: string;
  badge: string;
  isValidDoc?: boolean;
  vehicleType?: 'Motor' | 'Mobil';
  targetServerTier?: number;
  proposalCost?: number;
  timeLeft: number;
  options?: {
    label: string;
    cost: number;
    ratingDelta: number;
    userDelta?: number;
    desc: string;
  }[];
}

export interface FleetUnit {
  id: string;
  artId: string;
  brand: string;
  plate: string;
  model: string;
  category: 'Motor' | 'Mobil';
  tierReq: DriverTier;
  status: 'rented' | 'maintenance';
  contractType?: RentalContractType;
  contractDaysLeft?: number;
  depositHeld?: number;
  hasInsurance?: boolean;
  driverDiscipline?: number;
  dailyRate: number;
  monthlyInstallment: number;
  remainingInstallment: number;
  totalEarned: number;
  odometer: number;
  condition: number;
  hasGps: boolean;
  hasDashcam: boolean;
  renterId?: string;
  renterName: string;
}

export interface GarageUpgrades {
  evChargerLevel: number;
  partnerWorkshopLevel: number;
}

export interface DailyTarget {
  id: string;
  label: string;
  target: number;
  current: number;
  rewardCash: number;
  rewardUsers: number;
  claimed: boolean;
}

export interface OjolGameState {
  isSetupComplete: boolean;
  ptName: string;
  companyName: string;
  cityId: CityId;
  cash: number;
  totalRevenue: number;
  rating: number;
  day: number;
  minuteOfDay: number;
  officeLevel: number;
  bonusDriverSlots: number;
  regionalBranches: number;
  garageSlots: number;
  garageUpgrades: GarageUpgrades;
  motorDrivers: number;
  carDrivers: number;
  drivers: DriverMember[];
  activeUsers: number;
  completedOrders: number;
  missedOrders: number;
  dailyRevenue: number;
  dailyOrders: number;
  dailyMissed: number;
  dailyVerified: number;
  commissionRate: number;
  activeCampaigns: ActiveCampaign[];
  currentEvent: WorldEvent;
  serverLoad: number;
  serverTier: number;
  autoScaleServer: boolean;
  autoScaleMaxTier: number;
  staff: {
    adminVerif: number;
    csSupport: number;
    itServer: number;
  };
  staffRoster: StaffMember[];
  perks: {
    autoAdmin: boolean;
    gpsProAll: boolean;
  };
  diamondPerks?: {
    tariffSultan: boolean;
    priorityOrder: boolean;
    fleetSlotExpansions: number;
    fuelWorkshopSubsidy: boolean;
  };
  settings: {
    autoService: boolean;
    soundEnabled: boolean;
  };
  fleet: FleetUnit[];
  queue: IncomingTask[];
  targets: DailyTarget[];
  unlockedAchievements: string[];
  lastSavedAt: string | null;
}

export const WORLD_EVENTS: WorldEvent[] = [
  {
    id: 'normal',
    title: 'Cuaca Cerah • Aktivitas Harian',
    severity: 'info',
    summary: 'Arus lalu lintas lancar. Permintaan order mengikuti jumlah pengguna aktif & rating.',
    demandMult: 1.0,
    supplyMult: 1.0,
    tariffMult: 1.0,
    complaintChance: 0.16,
  },
  {
    id: 'rain_storm',
    title: 'Hujan Deras & Genangan',
    severity: 'warning',
    summary: 'Order melonjak +70%, namun 35% mitra motor berteduh & risiko komplain telat naik.',
    demandMult: 1.7,
    supplyMult: 0.65,
    tariffMult: 1.25,
    complaintChance: 0.38,
  },
  {
    id: 'competitor_war',
    title: 'Perang Promo Kompetitor',
    severity: 'danger',
    summary: 'Aplikasi raksasa tebar diskon! Order organik turun 40% jika tidak ada campaign aktif.',
    demandMult: 0.6,
    supplyMult: 1.0,
    tariffMult: 0.9,
    complaintChance: 0.2,
  },
  {
    id: 'fuel_hike',
    title: 'Kenaikan Harga BBM',
    severity: 'warning',
    summary: 'Biaya bensin naik. Jika potongan komisi > 15%, sebagian mitra memilih off-bid.',
    demandMult: 0.95,
    supplyMult: 0.75,
    tariffMult: 1.15,
    complaintChance: 0.25,
  },
  {
    id: 'weekend_fest',
    title: 'Festival & Keramaian Akhir Pekan',
    severity: 'bonus',
    summary: 'Keramaian pusat kota! Permintaan naik +85% dengan tarif ramai.',
    demandMult: 1.85,
    supplyMult: 1.05,
    tariffMult: 1.3,
    complaintChance: 0.3,
  },
  {
    id: 'road_closure',
    title: 'Penutupan Jalan & Macet Total',
    severity: 'danger',
    summary: 'Pengalihan arus lalu lintas memicu sengketa titik jemput dan waktu tempuh.',
    demandMult: 1.1,
    supplyMult: 0.8,
    tariffMult: 1.05,
    complaintChance: 0.42,
  },
  {
    id: 'viral_story',
    title: 'Aksi Jujur Mitra Viral di Medsos',
    severity: 'bonus',
    summary: 'Publik memuji layanan aplikasimu! Pengguna baru berdatangan secara organik.',
    demandMult: 1.45,
    supplyMult: 1.1,
    tariffMult: 1.0,
    complaintChance: 0.12,
  },
];

export const INITIAL_OJOL_STATE: OjolGameState = {
  isSetupComplete: false,
  ptName: '',
  companyName: '',
  cityId: 'bali',
  cash: 5000000,
  totalRevenue: 0,
  rating: 0,
  day: 1,
  minuteOfDay: 480,
  officeLevel: 1,
  bonusDriverSlots: 0,
  regionalBranches: 0,
  garageSlots: 2,
  garageUpgrades: {
    evChargerLevel: 0,
    partnerWorkshopLevel: 0,
  },
  motorDrivers: 1,
  carDrivers: 0,
  drivers: [
    {
      id: 'drv-seed-1',
      name: 'Made Perintis',
      vehicleType: 'Motor',
      tier: 'reguler',
      ordersCompleted: 0,
      onlineHours: 0,
      rating: 4.5,
      completionRate: 100,
      ownedVehicleBonus: false,
    },
  ],
  activeUsers: 45,
  completedOrders: 0,
  missedOrders: 0,
  dailyRevenue: 0,
  dailyOrders: 0,
  dailyMissed: 0,
  dailyVerified: 0,
  commissionRate: 15,
  activeCampaigns: [],
  currentEvent: WORLD_EVENTS[0],
  serverLoad: 8,
  serverTier: 1,
  autoScaleServer: false,
  autoScaleMaxTier: 3,
  staff: {
    adminVerif: 0,
    csSupport: 0,
    itServer: 1,
  },
  staffRoster: [
    {
      id: 'stf-init-it-1',
      name: 'Raka Pratama',
      role: 'itServer',
      division: 'Tim IT & Infrastruktur',
      level: 1,
      dailySalary: 140000,
      specialty: 'Arsitek Cloud & Pemantauan Beban Server',
      stamina: 100,
      skillLevel: 1,
      assignment: 'hq',
      tasksHandled: 0,
      valueSaved: 0,
    },
  ],
  perks: {
    autoAdmin: false,
    gpsProAll: false,
  },
  diamondPerks: {
    tariffSultan: false,
    priorityOrder: false,
    fleetSlotExpansions: 0,
    fuelWorkshopSubsidy: false,
  },
  settings: {
    autoService: false,
    soundEnabled: true,
  },
  fleet: [],
  queue: [
    {
      id: 'init-mitra-1',
      kind: 'mitra',
      title: 'I Wayan Putra',
      subtitle: 'Calon Mitra Motor • Hondo Vario',
      detail: 'SIM C aktif s.d. 2029, STNK hidup, foto profil sesuai KTP.',
      badge: 'Dokumen Lengkap',
      isValidDoc: true,
      vehicleType: 'Motor',
      timeLeft: 100,
    },
    {
      id: 'init-mitra-2',
      kind: 'mitra',
      title: 'Kadek Suryani',
      subtitle: 'Calon Mitra Mobil • Toyoda Avanzo',
      detail: 'SIM A aktif, pajak kendaraan hidup, interior bersih terverifikasi.',
      badge: 'Dokumen Lengkap',
      isValidDoc: true,
      vehicleType: 'Mobil',
      timeLeft: 100,
    },
  ],
  targets: [
    { id: 't1', label: 'Selesaikan 5 order pertama', target: 5, current: 0, rewardCash: 250000, rewardUsers: 25, claimed: false },
    { id: 't2', label: 'Verifikasi 2 mitra perintis', target: 2, current: 0, rewardCash: 300000, rewardUsers: 30, claimed: false },
    { id: 't3', label: 'Capai rating 2,5 bintang', target: 25, current: 0, rewardCash: 500000, rewardUsers: 45, claimed: false },
  ],
  unlockedAchievements: ['seed_founder'],
  lastSavedAt: null,
};
