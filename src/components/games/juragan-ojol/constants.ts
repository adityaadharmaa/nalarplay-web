import {
  INITIAL_OJOL_STATE,
  WORLD_EVENTS,
  type ActiveCampaign,
  type CityId,
  type FleetUnit,
  type IncomingTask,
  type OjolGameState,
} from '@/types/ojol-game';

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
    userGainPerDay: 58,
    demandBoost: 0.55,
    duration: 3,
    desc: 'Bakar uang terukur untuk memancing orderan harian pertama.',
  },
  {
    id: 'ads_sosmed',
    name: 'Iklan Geo-Target Instagram & TikTok',
    dailyCost: 750000,
    userGainPerDay: 115,
    demandBoost: 0.9,
    duration: 4,
    desc: 'Lonjakan pengguna baru cepat; dipengaruhi rating perusahaanmu.',
  },
  {
    id: 'flash_sale',
    name: 'Campaign Ongkir Rp1 (Bakar Uang)',
    dailyCost: 1600000,
    userGainPerDay: 230,
    demandBoost: 1.5,
    duration: 2,
    desc: 'Ledakan order masif untuk merebut pasar dari kompetitor.',
  },
];

export const VEHICLE_CATALOG = [
  { model: 'Hondo Beot Street', category: 'Motor' as const, cashPrice: 17500000, dailyRate: 85000, installment: 1150000 },
  { model: 'Yamaho N-Maxi 155', category: 'Motor' as const, cashPrice: 31000000, dailyRate: 135000, installment: 1950000 },
  { model: 'Daihatsi Aylo 1.2', category: 'Mobil' as const, cashPrice: 130000000, dailyRate: 340000, installment: 4200000 },
  { model: 'Toyoda Avanzo Veloz', category: 'Mobil' as const, cashPrice: 235000000, dailyRate: 510000, installment: 6900000 },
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

const APPLICANT_NAMES = [
  'Made Wirawan',
  'Nyoman Arta',
  'Putri Maharani',
  'Kadek Bagus',
  'Rizky Hidayat',
  'Siti Nurhaliza',
  'Ketut Suardana',
  'Ayu Lestari',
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

export function hydrateState(raw?: Record<string, unknown> | null): OjolGameState {
  if (!raw || typeof raw !== 'object' || !('activeUsers' in raw)) {
    return INITIAL_OJOL_STATE;
  }
  const hasCompany = Boolean(raw.companyName && String(raw.companyName).trim().length > 0);
  return {
    ...INITIAL_OJOL_STATE,
    ...(raw as Partial<OjolGameState>),
    isSetupComplete: typeof raw.isSetupComplete === 'boolean' ? raw.isSetupComplete : hasCompany,
    ptName: typeof raw.ptName === 'string' && raw.ptName ? raw.ptName : `PT ${raw.companyName || 'Nalar Trans'}`,
    rating: typeof raw.rating === 'number' ? raw.rating : 0,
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

export function buildScenarioTask(seed: number, allowMitra: boolean): IncomingTask {
  if (allowMitra && seed % 2 === 0) {
    const isValid = seed % 3 !== 0;
    const isCar = seed % 3 === 1 || seed % 4 === 0;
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
