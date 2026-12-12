import {
  INITIAL_OJOL_STATE,
  type ActiveCampaign,
  type CityId,
  type DriverMember,
  type DriverTier,
  type FleetUnit,
  type IncomingTask,
  type OjolGameState,
  type StaffMember,
  type StaffRole,
} from '@/types/ojol-game';
import type { VehicleArtId } from './VehicleArtwork';

export const CITY_OPTIONS: { id: CityId; label: string; region: string; platePrefix: string }[] = [
  { id: 'bali', label: 'Jimbaran & Kuta Selatan', region: 'Bali', platePrefix: 'DK' },
  { id: 'jakarta', label: 'Kuningan & Sudirman', region: 'DKI Jakarta', platePrefix: 'B' },
  { id: 'bandung', label: 'Dago & Pusat Kota', region: 'Bandung', platePrefix: 'D' },
  { id: 'surabaya', label: 'Tunjungan & Pusat Kota', region: 'Surabaya', platePrefix: 'L' },
];

export const OFFICE_TIERS = [
  { level: 1, name: 'Posko Rintis', zoneSuffix: 'Kecamatan Awal', maxDrivers: 15, upgradeCost: 0 },
  { level: 2, name: 'Kantor Cabang Kota', zoneSuffix: 'Area Kota & Bandara', maxDrivers: 30, upgradeCost: 18000000 },
  { level: 3, name: 'Hub Metropolitan', zoneSuffix: 'Wilayah Raya', maxDrivers: 60, upgradeCost: 55000000 },
  { level: 4, name: 'Menara HQ Nusantara', zoneSuffix: 'Ekspansi Nasional', maxDrivers: 120, upgradeCost: 150000000 },
];

export function getMaxDrivers(state: Pick<OjolGameState, 'officeLevel' | 'bonusDriverSlots'>): number {
  const tier = OFFICE_TIERS[state.officeLevel - 1] ?? OFFICE_TIERS[0];
  return tier.maxDrivers + (state.bonusDriverSlots || 0);
}

export const SERVER_TIERS = [
  {
    tier: 1,
    name: 'Shared Cloud VPS',
    capacityBonus: 6,
    upgradeCost: 0,
    dailyCost: 50000,
    desc: 'Server dasar untuk rintisan awal hingga ~1.500 pengguna.',
  },
  {
    tier: 2,
    name: 'Dedicated Cluster',
    capacityBonus: 16,
    upgradeCost: 2500000,
    dailyCost: 180000,
    desc: 'Load balancer kota untuk menjaga beban stabil di bawah 50%.',
  },
  {
    tier: 3,
    name: 'High-Availability Cloud',
    capacityBonus: 35,
    upgradeCost: 8000000,
    dailyCost: 450000,
    desc: 'Node cadangan otomatis untuk ribuan order simultan jam sibuk.',
  },
  {
    tier: 4,
    name: 'Enterprise Multi-Region',
    capacityBonus: 80,
    upgradeCost: 22000000,
    dailyCost: 1100000,
    desc: 'Infrastruktur skala nasional anti-down hingga puluhan ribu user.',
  },
];

const STAFF_DIRECTORY: Record<
  StaffRole,
  { division: string; names: string[]; specialties: string[] }
> = {
  itServer: {
    division: 'Tim IT & Infrastruktur',
    names: ['Raka Pratama', 'Dimas Nugroho', 'Kevin Wijaya', 'Nadia Kusuma', 'Fajar Ramadhan'],
    specialties: [
      'Arsitek Cloud & Pemantauan Beban Server',
      'Optimasi Load Balancer & Auto-Scaling',
      'Database Sharding & Latensi Rendah',
      'Keamanan API & Anti-DDoS',
      'Principal SRE & Skalabilitas Nasional',
    ],
  },
  adminVerif: {
    division: 'Tim Verifikasi KYC',
    names: ['Sinta Dewi', 'Bagas Saputra', 'Larasati Putri', 'Rendra Hakim', 'Maya Anggraini'],
    specialties: [
      'Audit SIM & STNK Mitra Baru',
      'Validasi Biometrik & Wajah',
      'Otomasi Screening Berkas Cepat',
      'Kepatuhan Dokumen Kendaraan',
      'Koordinator Onboarding Nasional',
    ],
  },
  csSupport: {
    division: 'CS & Resolusi Sengketa',
    names: ['Tari Wulandari', 'Ilham Mahendra', 'Citra Kirana', 'Galih Permana', 'Anisa Rahma'],
    specialties: [
      'Mediasi Titik Jemput & Komplain',
      'Retensi Pelanggan & Voucher Cepat',
      'Penanganan Insiden Lapangan Mitra',
      'Manajemen Reputasi & Rating 5★',
      'Kepala Layanan Pelanggan 24/7',
    ],
  },
};

export function createStaffMember(role: StaffRole, level: number): StaffMember {
  const dir = STAFF_DIRECTORY[role];
  const idx = Math.max(0, level - 1) % dir.names.length;
  return {
    id: `stf-${role}-${level}-${Date.now()}-${Math.floor(Math.random() * 999)}`,
    name: dir.names[idx],
    role,
    division: dir.division,
    level,
    dailySalary: 140000,
    specialty: dir.specialties[idx],
    stamina: 100,
    skillLevel: 1,
    assignment: 'hq',
    tasksHandled: 0,
    valueSaved: 0,
  };
}

export const TIER_REQUIREMENTS: Record<
  DriverTier,
  {
    label: string;
    badgeColor: string;
    minOrders: number;
    minHours: number;
    minRating: number;
    minCompletion: number;
    desc: string;
  }
> = {
  reguler: {
    label: 'Tier Reguler',
    badgeColor: 'bg-zinc-700/60 text-zinc-200',
    minOrders: 0,
    minHours: 0,
    minRating: 0,
    minCompletion: 0,
    desc: 'Mitra dasar untuk armada sesuai jenis SIM (Motor / Mobil reguler).',
  },
  andalan: {
    label: 'Tier Andalan',
    badgeColor: 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/30',
    minOrders: 50,
    minHours: 40,
    minRating: 4.7,
    minCompletion: 90,
    desc: 'Tier menengah (+25% kapasitas trip): syarat Mitra Mobil menyewa mobil listrik & hybrid (BYO, Wulang, Zenix).',
  },
  prioritas: {
    label: 'Tier Prioritas',
    badgeColor: 'bg-amber-400/20 text-amber-300 ring-1 ring-amber-400/40',
    minOrders: 150,
    minHours: 120,
    minRating: 4.9,
    minCompletion: 95,
    desc: 'Tier tertinggi (+50% kapasitas trip): syarat Mitra Mobil menyewa armada VIP Executive (Alphard).',
  },
};

export const CAMPAIGN_CATALOG = [
  {
    id: 'brosur',
    name: 'Sebar Brosur & Komunitas Kampus',
    dailyCost: 120000,
    userGainPerDay: 24,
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
    userGainPerDay: 105,
    demandBoost: 0.85,
    duration: 4,
    desc: 'Lonjakan pengguna baru cepat; juga menarik minat mitra baru mendaftar.',
  },
  {
    id: 'flash_sale',
    name: 'Campaign Ongkir Rp1 (Bakar Uang)',
    dailyCost: 1600000,
    userGainPerDay: 210,
    demandBoost: 1.4,
    duration: 2,
    desc: 'Ledakan order masif untuk merebut pasar dari kompetitor.',
  },
];

export interface VehicleCatalogItem {
  artId: VehicleArtId;
  brand: string;
  model: string;
  category: 'Motor' | 'Mobil';
  tierReq: DriverTier;
  cashPrice: number;
  dailyRate: number;
  installment: number;
  desc: string;
}

export const VEHICLE_CATALOG: VehicleCatalogItem[] = [
  {
    artId: 'hondo-beot',
    brand: 'Hondo',
    model: 'Hondo Beot Street',
    category: 'Motor',
    tierReq: 'reguler',
    cashPrice: 17500000,
    dailyRate: 85000,
    installment: 1150000,
    desc: 'Skutik irit khusus Mitra Motor pemula di area padat.',
  },
  {
    artId: 'yamaho-nmaxi',
    brand: 'Yamaho',
    model: 'Yamaho N-Maxi 155',
    category: 'Motor',
    tierReq: 'reguler',
    cashPrice: 31000000,
    dailyRate: 135000,
    installment: 1950000,
    desc: 'Maxi scooter nyaman khusus Mitra Motor jarak menengah.',
  },
  {
    artId: 'daihatsi-aylo',
    brand: 'Daihatsi',
    model: 'Daihatsi Aylo 1.2',
    category: 'Mobil',
    tierReq: 'reguler',
    cashPrice: 130000000,
    dailyRate: 340000,
    installment: 4200000,
    desc: 'City car ekonomis untuk Mitra Mobil reguler.',
  },
  {
    artId: 'toyoda-avanzo',
    brand: 'Toyoda',
    model: 'Toyoda Avanzo Veloz',
    category: 'Mobil',
    tierReq: 'reguler',
    cashPrice: 235000000,
    dailyRate: 510000,
    installment: 6900000,
    desc: 'MPV 7-penumpang untuk Mitra Mobil keluarga & bandara.',
  },
  {
    artId: 'wulang-cloud',
    brand: 'Wulang',
    model: 'Wulang Cloud EV',
    category: 'Mobil',
    tierReq: 'andalan',
    cashPrice: 365000000,
    dailyRate: 780000,
    installment: 9800000,
    desc: 'Hatchback listrik kabin sofa mewah. Wajib Mitra Mobil Tier Andalan.',
  },
  {
    artId: 'byo-m6',
    brand: 'BYO',
    model: 'BYO M6 Superior EV',
    category: 'Mobil',
    tierReq: 'andalan',
    cashPrice: 419000000,
    dailyRate: 920000,
    installment: 11200000,
    desc: 'MPV listrik murni pariwisata. Wajib Mitra Mobil Tier Andalan.',
  },
  {
    artId: 'toyoda-zenix',
    brand: 'Toyoda',
    model: 'Toyoda Innova Zenix Hybrid',
    category: 'Mobil',
    tierReq: 'andalan',
    cashPrice: 475000000,
    dailyRate: 1050000,
    installment: 12800000,
    desc: 'MPV Hybrid kelas bisnis. Wajib Mitra Mobil Tier Andalan.',
  },
  {
    artId: 'toyoda-alphard',
    brand: 'Toyoda',
    model: 'Toyoda Alphard Executive',
    category: 'Mobil',
    tierReq: 'prioritas',
    cashPrice: 1150000000,
    dailyRate: 2250000,
    installment: 28500000,
    desc: 'Armada VIP tamu korporat. Wajib Mitra Mobil Tier Prioritas.',
  },
];

export const ACHIEVEMENTS = [
  { id: 'seed_founder', label: 'Founder Rintis' },
  { id: 'users_200', label: '200 Pengguna' },
  { id: 'users_1000', label: '1.000 Pengguna' },
  { id: 'orders_50', label: '50 Trip Sukses' },
  { id: 'orders_300', label: '300 Trip Sukses' },
  { id: 'drivers_15', label: 'Posko Penuh 15/15' },
  { id: 'first_rental', label: 'Unit Rental 1' },
  { id: 'office_2', label: 'Kantor Cabang' },
  { id: 'rating_48', label: 'Layanan ★ 4,8' },
];

export const APPLICANT_NAMES = [
  'Made Wirawan',
  'Nyoman Arta',
  'Putri Maharani',
  'Kadek Bagus',
  'Rizky Hidayat',
  'Siti Nurhaliza',
  'Ketut Suardana',
  'Ayu Lestari',
  'Budi Santoso',
  'Agung Pratama',
  'Komang Devi',
  'Putu Mahendra',
];

export const RENTER_NAMES = ['Bli Komang', 'Mas Dimas', 'Mbak Sari', 'Pak Hendra', 'Bli Gede', 'Bu Ratna'];

export function formatRp(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}Rp${(abs / 1_000_000_000).toFixed(2).replace('.', ',')} M`;
  if (abs >= 1_000_000) return `${sign}Rp${(abs / 1_000_000).toFixed(1).replace('.', ',')} jt`;
  if (abs >= 1_000) return `${sign}Rp${Math.round(abs / 1_000)} rb`;
  return `${sign}Rp${Math.round(abs)}`;
}

export function evaluateDriverTier(d: DriverMember): DriverTier {
  const p = TIER_REQUIREMENTS.prioritas;
  if (
    d.ordersCompleted >= p.minOrders &&
    d.onlineHours >= p.minHours &&
    d.rating >= p.minRating &&
    d.completionRate >= p.minCompletion
  ) {
    return 'prioritas';
  }
  const a = TIER_REQUIREMENTS.andalan;
  if (
    d.ordersCompleted >= a.minOrders &&
    d.onlineHours >= a.minHours &&
    d.rating >= a.minRating &&
    d.completionRate >= a.minCompletion
  ) {
    return 'andalan';
  }
  return 'reguler';
}

export function hydrateState(raw?: Record<string, unknown> | null): OjolGameState {
  if (!raw || typeof raw !== 'object' || !('activeUsers' in raw)) {
    return INITIAL_OJOL_STATE;
  }
  const hasCompany = Boolean(raw.companyName && String(raw.companyName).trim().length > 0);
  const motorCount = typeof raw.motorDrivers === 'number' ? raw.motorDrivers : 1;
  const carCount = typeof raw.carDrivers === 'number' ? raw.carDrivers : 0;

  let hydratedDrivers: DriverMember[] = Array.isArray(raw.drivers)
    ? (raw.drivers as Partial<DriverMember>[]).map((d, idx) => ({
        id: d.id || `drv-hyd-${idx}`,
        name: d.name || APPLICANT_NAMES[idx % APPLICANT_NAMES.length],
        vehicleType: d.vehicleType === 'Mobil' ? 'Mobil' : 'Motor',
        tier: d.tier || 'reguler',
        ordersCompleted: d.ordersCompleted || 0,
        onlineHours: d.onlineHours || 0,
        rating: typeof d.rating === 'number' ? d.rating : 4.6,
        completionRate: typeof d.completionRate === 'number' ? d.completionRate : 95,
        assignedFleetId: d.assignedFleetId,
        ownedVehicleBonus: Boolean(d.ownedVehicleBonus),
      }))
    : [];

  if (hydratedDrivers.length === 0 && motorCount + carCount > 0) {
    for (let i = 0; i < motorCount; i++) {
      hydratedDrivers.push({
        id: `migrated-m-${i}`,
        name: APPLICANT_NAMES[i % APPLICANT_NAMES.length],
        vehicleType: 'Motor',
        tier: 'reguler',
        ordersCompleted: 12,
        onlineHours: 10,
        rating: 4.6,
        completionRate: 94,
        ownedVehicleBonus: false,
      });
    }
    for (let i = 0; i < carCount; i++) {
      hydratedDrivers.push({
        id: `migrated-c-${i}`,
        name: APPLICANT_NAMES[(motorCount + i) % APPLICANT_NAMES.length],
        vehicleType: 'Mobil',
        tier: 'reguler',
        ordersCompleted: 15,
        onlineHours: 12,
        rating: 4.65,
        completionRate: 95,
        ownedVehicleBonus: false,
      });
    }
  }

  const usedDriverIds = new Set<string>();
  const hydratedFleet: FleetUnit[] = Array.isArray(raw.fleet)
    ? (raw.fleet as Partial<FleetUnit>[]).map((u, idx) => {
        const category = u.category === 'Mobil' ? 'Mobil' : 'Motor';
        const tierReq = u.tierReq || 'reguler';
        const normalizedArtId =
          u.artId === 'wuling-cloud'
            ? 'wulang-cloud'
            : u.artId === 'byd-m6'
            ? 'byo-m6'
            : u.artId || (category === 'Mobil' ? 'toyoda-avanzo' : 'hondo-beot');
        const normalizedBrand =
          u.brand === 'Wuling' ? 'Wulang' : u.brand === 'BYD' ? 'BYO' : u.brand || (category === 'Mobil' ? 'Toyoda' : 'Hondo');
        const normalizedModel = (u.model || 'Armada Mitra')
          .replace(/^Wuling\b/i, 'Wulang')
          .replace(/^BYD\b/i, 'BYO');

        const existingDriver = u.renterId
          ? hydratedDrivers.find((d) => d.id === u.renterId && !usedDriverIds.has(d.id))
          : undefined;
        const matchedDriver =
          existingDriver ||
          hydratedDrivers.find(
            (d) =>
              !usedDriverIds.has(d.id) &&
              d.vehicleType === category &&
              (tierReq === 'reguler'
                ? true
                : tierReq === 'andalan'
                ? d.tier === 'andalan' || d.tier === 'prioritas'
                : d.tier === 'prioritas')
          );
        if (matchedDriver) usedDriverIds.add(matchedDriver.id);

        return {
          id: u.id || `flt-${idx}`,
          artId: normalizedArtId,
          brand: normalizedBrand,
          plate: u.plate || 'DK 1234 XX',
          model: normalizedModel,
          category,
          tierReq,
          status: u.status || 'rented',
          contractType: u.contractType === 'rent_to_own' ? 'rent_to_own' : 'daily',
          contractDaysLeft:
            u.contractType === 'rent_to_own' ? (typeof u.contractDaysLeft === 'number' ? u.contractDaysLeft : 30) : undefined,
          depositHeld:
            typeof u.depositHeld === 'number' ? u.depositHeld : category === 'Mobil' ? 1000000 : 350000,
          hasInsurance: Boolean(u.hasInsurance),
          driverDiscipline: typeof u.driverDiscipline === 'number' ? u.driverDiscipline : 88 + (idx % 10),
          dailyRate: u.dailyRate || 85000,
          monthlyInstallment: u.monthlyInstallment || 0,
          remainingInstallment: u.remainingInstallment || 0,
          totalEarned: u.totalEarned || 0,
          odometer: u.odometer || 0,
          condition: typeof u.condition === 'number' ? u.condition : 100,
          hasGps: Boolean(u.hasGps ?? (u as { hasGpsPro?: boolean }).hasGpsPro),
          hasDashcam: Boolean(u.hasDashcam),
          renterId: matchedDriver?.id,
          renterName: matchedDriver?.name || RENTER_NAMES[idx % RENTER_NAMES.length],
        };
      })
    : [];

  const mergedStaff = { ...INITIAL_OJOL_STATE.staff, ...((raw.staff as OjolGameState['staff']) || {}) };
  let hydratedRoster: StaffMember[] = Array.isArray(raw.staffRoster)
    ? (raw.staffRoster as Partial<StaffMember>[]).map((stf, idx) => {
        const role: StaffRole =
          stf.role === 'adminVerif' || stf.role === 'csSupport' || stf.role === 'itServer'
            ? stf.role
            : 'itServer';
        const level = typeof stf.level === 'number' ? stf.level : 1;
        const fallback = createStaffMember(role, level);
        return {
          ...fallback,
          ...stf,
          id: stf.id || `stf-hyd-${idx}`,
          role,
          level,
          stamina: typeof stf.stamina === 'number' ? stf.stamina : 100,
          skillLevel: typeof stf.skillLevel === 'number' ? stf.skillLevel : 1,
          assignment:
            stf.assignment === 'regional_lead' || stf.assignment === 'rest' ? stf.assignment : 'hq',
          tasksHandled: typeof stf.tasksHandled === 'number' ? stf.tasksHandled : level * 16,
          valueSaved: typeof stf.valueSaved === 'number' ? stf.valueSaved : level * 4,
        };
      })
    : [];

  if (hydratedRoster.length === 0) {
    (['itServer', 'adminVerif', 'csSupport'] as StaffRole[]).forEach((role) => {
      const count = mergedStaff[role] || 0;
      for (let lv = 1; lv <= count; lv++) {
        hydratedRoster.push(createStaffMember(role, lv));
      }
    });
  }

  return {
    ...INITIAL_OJOL_STATE,
    ...(raw as Partial<OjolGameState>),
    isSetupComplete: typeof raw.isSetupComplete === 'boolean' ? raw.isSetupComplete : hasCompany,
    ptName: typeof raw.ptName === 'string' && raw.ptName ? raw.ptName : `PT ${raw.companyName || 'Nalar Trans'}`,
    rating: typeof raw.rating === 'number' ? raw.rating : 0,
    bonusDriverSlots: typeof raw.bonusDriverSlots === 'number' ? raw.bonusDriverSlots : 0,
    regionalBranches: typeof raw.regionalBranches === 'number' ? raw.regionalBranches : 0,
    garageUpgrades: {
      ...INITIAL_OJOL_STATE.garageUpgrades,
      ...((raw.garageUpgrades as OjolGameState['garageUpgrades']) || {}),
    },
    serverTier: typeof raw.serverTier === 'number' ? raw.serverTier : 1,
    autoScaleServer: Boolean(raw.autoScaleServer),
    autoScaleMaxTier: typeof raw.autoScaleMaxTier === 'number' ? raw.autoScaleMaxTier : 3,
    drivers: hydratedDrivers,
    staff: mergedStaff,
    staffRoster: hydratedRoster,
    perks: { ...INITIAL_OJOL_STATE.perks, ...((raw.perks as OjolGameState['perks']) || {}) },
    diamondPerks: {
      ...INITIAL_OJOL_STATE.diamondPerks,
      ...((raw?.diamondPerks as Record<string, unknown>) || {}),
    } as OjolGameState['diamondPerks'],
    settings: { ...INITIAL_OJOL_STATE.settings, ...((raw.settings as OjolGameState['settings']) || {}) },
    activeCampaigns: Array.isArray(raw.activeCampaigns) ? (raw.activeCampaigns as ActiveCampaign[]) : [],
    fleet: hydratedFleet,
    queue: Array.isArray(raw.queue) ? (raw.queue as IncomingTask[]) : INITIAL_OJOL_STATE.queue,
    targets: Array.isArray(raw.targets) ? (raw.targets as OjolGameState['targets']) : INITIAL_OJOL_STATE.targets,
    unlockedAchievements: Array.isArray(raw.unlockedAchievements)
      ? (raw.unlockedAchievements as string[])
      : INITIAL_OJOL_STATE.unlockedAchievements,
  };
}

export function buildScenarioTask(seed: number, forceMitra: boolean): IncomingTask {
  if (forceMitra) {
    const isValid = seed % 5 !== 0;
    const isCar = seed % 3 === 0;
    const name = APPLICANT_NAMES[seed % APPLICANT_NAMES.length];
    return {
      id: `mitra-${Date.now()}-${seed}-${Math.floor(Math.random() * 999)}`,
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
        { label: 'Voucher Rp15 rb', cost: 15000, ratingDelta: 0.14, userDelta: 3, desc: 'Pelanggan puas, rating naik' },
        { label: 'Tolak Kompensasi', cost: 0, ratingDelta: -0.1, userDelta: -4, desc: 'Hemat kas, rating turun' },
      ],
    },
    {
      kind: 'insiden',
      title: 'Razia Zona Bandara & Stasiun',
      subtitle: 'Insiden Lapangan Mitra',
      detail: 'Satu mitra terkena penertiban saat menjemput penumpang di area larangan.',
      badge: 'Darurat Lapangan',
      options: [
        { label: 'Bantu Denda Rp75 rb', cost: 75000, ratingDelta: 0.16, desc: 'Mitra puas & tetap aktif narik' },
        { label: 'Biarkan Tanggung Sendiri', cost: 0, ratingDelta: -0.12, desc: 'Kepuasan mitra turun' },
      ],
    },
    {
      kind: 'komplain',
      title: 'Pesanan Terlambat Saat Macet',
      subtitle: 'Komplain Waktu Tunggu',
      detail: 'Pengguna menunggu 22 menit karena pengalihan arus lalu lintas.',
      badge: 'Tiket Komplain',
      options: [
        { label: 'Diskon Tarif Rp20 rb', cost: 20000, ratingDelta: 0.14, userDelta: 4, desc: 'Jaga kepuasan pengguna' },
        { label: 'Kirim Permintaan Maaf', cost: 0, ratingDelta: -0.08, userDelta: -3, desc: 'Risiko churn pengguna' },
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
export { WORLD_EVENTS } from '@/types/ojol-game';
