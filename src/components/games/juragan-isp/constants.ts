import {
  CustomerAddonId,
  CustomerHouse,
  HouseSegment,
  InventoryStock,
  JuraganIspSaveState,
  MarketingCampaignState,
  NocUpgrades,
  PoleNode,
  RegionId,
  ShopItemSpec,
  SubscriptionPlan,
  SubscriptionPlanId,
  T568BWireColor,
  TechnicianRole,
  WireColorSpec,
} from './types';

export const NOC_COORDINATES = { x: 0, z: 0 };
export const VILLA_UNLOCK_COST = 6500000;
export const NEW_POLE_COST = 550000;
export const ODP_UPGRADE_COST = 400000;
export const POLE_RENT_WEEKLY = 25000;
export const POLE_BUYOUT_COST = 350000;
export const FLEET_PICKUP_COST = 1800000;
export const BGP_BACKUP_COST = 150000;

export const TECHNICIAN_SPECS: Record<
  TechnicianRole,
  {
    role: TechnicianRole;
    defaultName: string;
    title: string;
    hireCost: number;
    weeklySalary: number;
    description: string;
  }
> = {
  jointer: {
    role: 'jointer',
    defaultName: 'Bli Komang Jointer',
    title: 'Spesialis Jointer Splicer',
    hireCost: 900000,
    weeklySalary: 200000,
    description: 'Otomatis menyambung kabel dropcore putus & membantu perbaikan backbone.',
  },
  mikrotik: {
    role: 'mikrotik',
    defaultName: 'Mas Agus NetEng',
    title: 'Admin MikroTik & ONT',
    hireCost: 950000,
    weeklySalary: 220000,
    description: 'Otomatis mengatasi gangguan router/LAN & isolasi Rogue ONT pelanggan.',
  },
  maintenance: {
    role: 'maintenance',
    defaultName: 'Pak Ketut Patroli',
    title: 'Tim Preventive & Kabel',
    hireCost: 850000,
    weeklySalary: 180000,
    description: 'Menekan risiko gangguan badai 50% & menjaga redaman optik tetap stabil.',
  },
};

export const ADDON_SPECS: Record<
  CustomerAddonId,
  {
    id: CustomerAddonId;
    name: string;
    shortLabel: string;
    weeklyPrice: number;
    extraBandwidthMbps: number;
    requiresRouter?: boolean;
  }
> = {
  static_ip: {
    id: 'static_ip',
    name: 'IP Public Static /29',
    shortLabel: '+ IP Static',
    weeklyPrice: 150000,
    extraBandwidthMbps: 5,
  },
  cctv_mesh: {
    id: 'cctv_mesh',
    name: 'CCTV Cloud & Mesh Wi-Fi',
    shortLabel: '+ CCTV & Mesh',
    weeklyPrice: 120000,
    extraBandwidthMbps: 15,
    requiresRouter: true,
  },
};

export const SUBSCRIPTION_PLANS: Record<SubscriptionPlanId, SubscriptionPlan> = {
  basic_15: {
    id: 'basic_15',
    name: 'Home Hemat 15 Mbps',
    speedMbps: 15,
    monthlyPrice: 150000,
    installFee: 100000,
    minReputation: 0,
    description: 'Cocok untuk browsing & chat keluarga kecil.',
  },
  family_30: {
    id: 'family_30',
    name: 'Family Stream 30 Mbps',
    speedMbps: 30,
    monthlyPrice: 230000,
    installFee: 150000,
    minReputation: 20,
    description: 'Streaming HD lancar & sering butuh Router Lantai 2.',
  },
  gamer_50: {
    id: 'gamer_50',
    name: 'Gamer Low-Ping 50 Mbps',
    speedMbps: 50,
    monthlyPrice: 350000,
    installFee: 200000,
    minReputation: 45,
    description: 'Wajib jalur kabel LAN Cat6 stabil & queue presisi.',
  },
  bisnis_100: {
    id: 'bisnis_100',
    name: 'Juragan Kos/Kafe 100 Mbps',
    speedMbps: 100,
    monthlyPrice: 650000,
    installFee: 350000,
    minReputation: 70,
    description: 'Trafik tinggi, butuh AP tambahan & redaman < -22 dBm.',
  },
  dedicated_300: {
    id: 'dedicated_300',
    name: 'Dedicated Villa SLA 300 Mbps',
    speedMbps: 300,
    monthlyPrice: 2200000,
    installFee: 850000,
    minReputation: 65,
    isB2B: true,
    description: 'Kontrak B2B SLA 99%. Wajib jalur backup untuk anti-putus!',
  },
  dedicated_1000: {
    id: 'dedicated_1000',
    name: 'Dedicated BTS/Hotel 1 Gbps',
    speedMbps: 1000,
    monthlyPrice: 4800000,
    installFee: 1500000,
    minReputation: 85,
    isB2B: true,
    description: 'Backbone B2B 1 Gbps dengan dual-homing & SLA ketat.',
  },
};

export const T568B_WIRES: WireColorSpec[] = [
  { id: 'putih_oranye', pin: 1, label: 'Putih - Oranye', shortLabel: 'P-Org', primaryHex: '#F8FAFC', stripeHex: '#F97316' },
  { id: 'oranye', pin: 2, label: 'Oranye', shortLabel: 'Org', primaryHex: '#F97316', stripeHex: null },
  { id: 'putih_hijau', pin: 3, label: 'Putih - Hijau', shortLabel: 'P-Hju', primaryHex: '#F8FAFC', stripeHex: '#22C55E' },
  { id: 'biru', pin: 4, label: 'Biru', shortLabel: 'Biru', primaryHex: '#2563EB', stripeHex: null },
  { id: 'putih_biru', pin: 5, label: 'Putih - Biru', shortLabel: 'P-Biru', primaryHex: '#F8FAFC', stripeHex: '#2563EB' },
  { id: 'hijau', pin: 6, label: 'Hijau', shortLabel: 'Hju', primaryHex: '#22C55E', stripeHex: null },
  { id: 'putih_cokelat', pin: 7, label: 'Putih - Cokelat', shortLabel: 'P-Ckl', primaryHex: '#F8FAFC', stripeHex: '#92400E' },
  { id: 'cokelat', pin: 8, label: 'Cokelat', shortLabel: 'Ckl', primaryHex: '#92400E', stripeHex: null },
];

export const T568B_CORRECT_ORDER: T568BWireColor[] = T568B_WIRES.map((w) => w.id);

export const SHOP_CATALOG: ShopItemSpec[] = [
  {
    id: 'mat_dropcore_250',
    category: 'material',
    name: 'Gulungan Dropcore FO 250m',
    description: 'Kabel fiber optik 1-core seling baja untuk tarik tiang.',
    price: 185000,
    stockKey: 'dropcoreMeters',
    stockAmount: 250,
  },
  {
    id: 'mat_utp_100',
    category: 'material',
    name: 'Kabel LAN UTP Cat6 (100m)',
    description: 'Kabel tembaga murni untuk jalur indoor & router lantai 2.',
    price: 220000,
    stockKey: 'utpMeters',
    stockAmount: 100,
  },
  {
    id: 'mat_rj45_20',
    category: 'material',
    name: 'Konektor RJ45 Cat6 (Pack 20 pcs)',
    description: 'Konektor transparan pin kuningan untuk crimping LAN.',
    price: 35000,
    stockKey: 'rj45Connectors',
    stockAmount: 20,
  },
  {
    id: 'mat_sclamp_20',
    category: 'material',
    name: 'Klem Tiang S-Clamp (Pack 20 pcs)',
    description: 'Pengait kabel dropcore di tiang listrik & dinding rumah.',
    price: 30000,
    stockKey: 'sClampPcs',
    stockAmount: 20,
  },
  {
    id: 'dev_ont_2',
    category: 'device',
    name: 'Modem ONT GPON/XGPON (2 Unit)',
    description: 'Perangkat penerima sinyal fiber optik utama di lokasi klien.',
    price: 260000,
    stockKey: 'ontUnits',
    stockAmount: 2,
  },
  {
    id: 'dev_router_2',
    category: 'device',
    name: 'Router Wi-Fi Dual-Band / AP (2 Unit)',
    description: 'Untuk tambahan Wi-Fi lantai 2, Mesh Wi-Fi, atau AP Bridge.',
    price: 340000,
    stockKey: 'wifiRouters',
    stockAmount: 2,
  },
  {
    id: 'noc_upstream',
    category: 'noc',
    name: 'Upgrade Bandwidth Upstream (+250 Mbps)',
    description: 'Cegah ping melonjak saat jam sibuk & layani kontrak Dedicated.',
    price: 750000,
    nocUpgradeKey: 'upstreamMbps',
    nocIncrement: 250,
    maxLevel: 5000,
  },
  {
    id: 'noc_olt',
    category: 'noc',
    name: 'Upgrade Modul OLT Laser (+0.8 dBm)',
    description: 'Perkuat sinyal optik pusat agar kabel jarak jauh tetap aman.',
    price: 600000,
    nocUpgradeKey: 'oltLevel',
    nocIncrement: 1,
    maxLevel: 4,
  },
  {
    id: 'noc_ups',
    category: 'noc',
    name: 'Baterai UPS & Anti-Petir NOC',
    description: 'Kurangi risiko gangguan perangkat saat cuaca hujan badai.',
    price: 500000,
    nocUpgradeKey: 'upsBackupLevel',
    nocIncrement: 1,
    maxLevel: 3,
  },
];

export const INITIAL_POLES: PoleNode[] = [
  {
    id: 'pole-01',
    label: 'Tiang Utama NOC #1 (ODP-01)',
    regionId: 'kota_utama',
    poleType: 'mandiri',
    x: 0,
    z: -8,
    hasOdp: true,
    odpCapacity: 8,
    usedPorts: 0,
    connectedFromPoleId: null,
    unlocked: true,
    unlockCost: 0,
  },
  {
    id: 'pole-02',
    label: 'Tiang Jalan Melati #2',
    regionId: 'kota_utama',
    poleType: 'sewa',
    x: -14,
    z: -8,
    hasOdp: false,
    odpCapacity: 0,
    usedPorts: 0,
    connectedFromPoleId: 'pole-01',
    unlocked: true,
    unlockCost: 0,
  },
  {
    id: 'pole-03',
    label: 'Tiang Pertigaan #3 (ODP-02)',
    regionId: 'kota_utama',
    poleType: 'sewa',
    x: -28,
    z: -8,
    hasOdp: true,
    odpCapacity: 8,
    usedPorts: 0,
    connectedFromPoleId: 'pole-02',
    unlocked: true,
    unlockCost: 0,
  },
  {
    id: 'pole-04',
    label: 'Tiang Blok Timur #4',
    regionId: 'kota_utama',
    poleType: 'sewa',
    x: 14,
    z: -8,
    hasOdp: false,
    odpCapacity: 0,
    usedPorts: 0,
    connectedFromPoleId: 'pole-01',
    unlocked: true,
    unlockCost: 0,
  },
  {
    id: 'pole-05',
    label: 'Tiang Sudut Timur #5 (ODP-03)',
    regionId: 'kota_utama',
    poleType: 'sewa',
    x: 28,
    z: -8,
    hasOdp: true,
    odpCapacity: 8,
    usedPorts: 0,
    connectedFromPoleId: 'pole-04',
    unlocked: true,
    unlockCost: 0,
  },
  {
    id: 'pole-06',
    label: 'Tiang Gang Anggrek #6 (ODP-04)',
    regionId: 'kota_utama',
    poleType: 'sewa',
    x: -28,
    z: -24,
    hasOdp: true,
    odpCapacity: 8,
    usedPorts: 0,
    connectedFromPoleId: 'pole-03',
    unlocked: false,
    unlockCost: 450000,
  },
  {
    id: 'pole-07',
    label: 'Tiang Area Kos Mahasiswa #7 (ODP-05)',
    regionId: 'kota_utama',
    poleType: 'sewa',
    x: 28,
    z: -24,
    hasOdp: true,
    odpCapacity: 16,
    usedPorts: 0,
    connectedFromPoleId: 'pole-05',
    unlocked: false,
    unlockCost: 650000,
  },
];

export const VILLA_INITIAL_POLES: PoleNode[] = [
  {
    id: 'vpole-01',
    label: 'POP Villa Utama #V1 (ODP-V1)',
    regionId: 'kawasan_villa',
    poleType: 'mandiri',
    x: 0,
    z: -8,
    hasOdp: true,
    odpCapacity: 8,
    usedPorts: 0,
    connectedFromPoleId: null,
    unlocked: true,
    unlockCost: 0,
  },
  {
    id: 'vpole-02',
    label: 'Tiang Bukit Uluwatu #V2 (ODP-V2)',
    regionId: 'kawasan_villa',
    poleType: 'sewa',
    x: -18,
    z: -8,
    hasOdp: true,
    odpCapacity: 8,
    usedPorts: 0,
    connectedFromPoleId: 'vpole-01',
    unlocked: true,
    unlockCost: 0,
  },
  {
    id: 'vpole-03',
    label: 'Tiang Resort Pantai #V3 (ODP-V3)',
    regionId: 'kawasan_villa',
    poleType: 'sewa',
    x: 18,
    z: -8,
    hasOdp: true,
    odpCapacity: 8,
    usedPorts: 0,
    connectedFromPoleId: 'vpole-01',
    unlocked: true,
    unlockCost: 0,
  },
  {
    id: 'vpole-04',
    label: 'Tiang Tower Bukit #V4 (ODP-V4)',
    regionId: 'kawasan_villa',
    poleType: 'sewa',
    x: 26,
    z: -24,
    hasOdp: true,
    odpCapacity: 16,
    usedPorts: 0,
    connectedFromPoleId: 'vpole-03',
    unlocked: false,
    unlockCost: 850000,
  },
];

export const INITIAL_CUSTOMERS: CustomerHouse[] = [
  {
    id: 'cust-01',
    name: 'Pak Wayan Budi',
    addressLabel: 'Jl. Melati No. 02',
    regionId: 'kota_utama',
    segment: 'rumah_biasa',
    x: -14,
    z: -16,
    planId: 'basic_15',
    status: 'available',
    satisfaction: 85,
    cablePathPoleIds: [],
    cableLengthMeters: 0,
    cableSagHeight: 5.2,
    attenuationDbm: -18.2,
    needsLanCrimping: false,
    lanCableReady: true,
    hasSecondRouter: false,
    mikrotikConfigured: false,
    wifiChannel: 1,
    outageReason: null,
    rewardBonus: 50000,
    addons: [],
  },
  {
    id: 'cust-02',
    name: 'Keluarga Bu Komang Sari',
    addressLabel: 'Jl. Melati Blok B4 (2 Lantai)',
    regionId: 'kota_utama',
    segment: 'rumah_tingkat',
    x: -28,
    z: -16,
    planId: 'family_30',
    status: 'available',
    satisfaction: 88,
    cablePathPoleIds: [],
    cableLengthMeters: 0,
    cableSagHeight: 5.2,
    attenuationDbm: -19.0,
    needsLanCrimping: true,
    lanCableReady: false,
    hasSecondRouter: false,
    mikrotikConfigured: false,
    wifiChannel: 6,
    outageReason: null,
    rewardBonus: 85000,
    addons: [],
  },
  {
    id: 'cust-03',
    name: 'Raka Esports Studio',
    addressLabel: 'Jl. Timur Raya No. 11',
    regionId: 'kota_utama',
    segment: 'rumah_tingkat',
    x: 16,
    z: -16,
    planId: 'gamer_50',
    status: 'available',
    satisfaction: 90,
    cablePathPoleIds: [],
    cableLengthMeters: 0,
    cableSagHeight: 5.2,
    attenuationDbm: -17.5,
    needsLanCrimping: true,
    lanCableReady: false,
    hasSecondRouter: false,
    mikrotikConfigured: false,
    wifiChannel: 11,
    outageReason: null,
    rewardBonus: 120000,
    addons: [],
  },
  {
    id: 'cust-04',
    name: 'Kafe Kopi Senja',
    addressLabel: 'Sudut Timur No. 01',
    regionId: 'kota_utama',
    segment: 'kafe_ruko',
    x: 32,
    z: -15,
    planId: 'bisnis_100',
    status: 'available',
    satisfaction: 90,
    cablePathPoleIds: [],
    cableLengthMeters: 0,
    cableSagHeight: 5.2,
    attenuationDbm: -18.8,
    needsLanCrimping: true,
    lanCableReady: false,
    hasSecondRouter: false,
    mikrotikConfigured: false,
    wifiChannel: 1,
    outageReason: null,
    rewardBonus: 180000,
    addons: [],
  },
  {
    id: 'cust-05',
    name: 'Mas Dimas Pratama',
    addressLabel: 'Gang Anggrek No. 07',
    regionId: 'kota_utama',
    segment: 'rumah_biasa',
    x: -34,
    z: -28,
    planId: 'family_30',
    status: 'available',
    satisfaction: 85,
    cablePathPoleIds: [],
    cableLengthMeters: 0,
    cableSagHeight: 5.2,
    attenuationDbm: -19.4,
    needsLanCrimping: false,
    lanCableReady: true,
    hasSecondRouter: false,
    mikrotikConfigured: false,
    wifiChannel: 6,
    outageReason: null,
    rewardBonus: 75000,
    addons: [],
  },
  {
    id: 'cust-06',
    name: 'Sadewa Kost Putri (24 Kamar)',
    addressLabel: 'Jl. Kampus Selatan No. 88',
    regionId: 'kota_utama',
    segment: 'kos_kosan',
    x: 34,
    z: -29,
    planId: 'bisnis_100',
    status: 'available',
    satisfaction: 92,
    cablePathPoleIds: [],
    cableLengthMeters: 0,
    cableSagHeight: 5.2,
    attenuationDbm: -19.8,
    needsLanCrimping: true,
    lanCableReady: false,
    hasSecondRouter: false,
    mikrotikConfigured: false,
    wifiChannel: 11,
    outageReason: null,
    rewardBonus: 250000,
    addons: [],
  },
];

export const VILLA_INITIAL_CUSTOMERS: CustomerHouse[] = [
  {
    id: 'vcust-01',
    name: 'Villa Pandawa Cliff Resort',
    addressLabel: 'Jl. Tebing Selatan No. 1',
    regionId: 'kawasan_villa',
    segment: 'villa_hotel',
    x: -20,
    z: -16,
    planId: 'dedicated_300',
    status: 'available',
    satisfaction: 92,
    cablePathPoleIds: [],
    backupCablePathPoleIds: [],
    cableLengthMeters: 0,
    cableSagHeight: 5.3,
    attenuationDbm: -17.8,
    needsLanCrimping: true,
    lanCableReady: false,
    hasSecondRouter: false,
    mikrotikConfigured: false,
    wifiChannel: 1,
    outageReason: null,
    rewardBonus: 450000,
    isDedicatedB2B: true,
    slaUptime: 100,
    addons: [],
  },
  {
    id: 'vcust-02',
    name: 'The Jimbaran Sunset Hotel',
    addressLabel: 'Pantai Barat Kav. 9',
    regionId: 'kawasan_villa',
    segment: 'villa_hotel',
    x: 18,
    z: -16,
    planId: 'dedicated_300',
    status: 'available',
    satisfaction: 94,
    cablePathPoleIds: [],
    backupCablePathPoleIds: [],
    cableLengthMeters: 0,
    cableSagHeight: 5.3,
    attenuationDbm: -18.1,
    needsLanCrimping: true,
    lanCableReady: false,
    hasSecondRouter: false,
    mikrotikConfigured: false,
    wifiChannel: 6,
    outageReason: null,
    rewardBonus: 550000,
    isDedicatedB2B: true,
    slaUptime: 100,
    addons: [],
  },
  {
    id: 'vcust-03',
    name: 'Tower BTS Seluler Bukit #01',
    addressLabel: 'Puncak Ungasan Site A',
    regionId: 'kawasan_villa',
    segment: 'tower_bts',
    x: 28,
    z: -29,
    planId: 'dedicated_1000',
    status: 'available',
    satisfaction: 96,
    cablePathPoleIds: [],
    backupCablePathPoleIds: [],
    cableLengthMeters: 0,
    cableSagHeight: 5.5,
    attenuationDbm: -17.2,
    needsLanCrimping: true,
    lanCableReady: false,
    hasSecondRouter: false,
    mikrotikConfigured: false,
    wifiChannel: 11,
    outageReason: null,
    rewardBonus: 900000,
    isDedicatedB2B: true,
    slaUptime: 100,
    addons: [],
  },
];

export const INITIAL_INVENTORY: InventoryStock = {
  dropcoreMeters: 300,
  utpMeters: 80,
  rj45Connectors: 15,
  ontUnits: 3,
  wifiRouters: 2,
  sClampPcs: 20,
};

export const INITIAL_NOC: NocUpgrades = {
  upstreamMbps: 200,
  oltLevel: 1,
  upsBackupLevel: 0,
  technicianCount: 0,
};

export const INITIAL_MARKETING: MarketingCampaignState = {
  freeInstallDaysLeft: 0,
  speedBoostDaysLeft: 0,
  rivalSharePct: 18,
  rivalName: 'KilatNet',
};

export function createInitialSaveState(): JuraganIspSaveState {
  return {
    version: 3,
    company: null,
    cash: 2500000,
    day: 1,
    hour: 8,
    weather: 'cerah',
    activeRegion: 'kota_utama',
    villaBranchUnlocked: false,
    marketing: { ...INITIAL_MARKETING },
    backboneCut: null,
    bgpDegraded: false,
    bgpBackupActive: false,
    technicians: [],
    fleetTier: 'motor',
    poles: INITIAL_POLES.map((p) => ({ ...p })),
    customers: INITIAL_CUSTOMERS.map((c) => ({ ...c })),
    inventory: { ...INITIAL_INVENTORY },
    noc: { ...INITIAL_NOC },
    totalRevenueEarned: 0,
    totalExpensesPaid: 0,
    completedJobsCount: 0,
    logs: [
      {
        id: 'init-1',
        timestampLabel: 'Hari 1 • 08:00',
        type: 'system',
        message: 'Ruko NOC siap! Tentukan nama ISP Anda untuk mulai menerima pelanggan.',
      },
    ],
  };
}

const PROSPECT_POOL: Array<{
  name: string;
  address: string;
  segment: HouseSegment;
  planId: SubscriptionPlanId;
  isB2B?: boolean;
}> = [
  { name: 'Warung Makan Bli Made', address: 'Jl. Melati No. 14', segment: 'kafe_ruko', planId: 'bisnis_100' },
  { name: 'Ibu Kadek Ayu', address: 'Blok Mawar No. 05', segment: 'rumah_biasa', planId: 'basic_15' },
  { name: 'Klinik Gigi Sehat', address: 'Jl. Timur No. 22', segment: 'kafe_ruko', planId: 'bisnis_100' },
  { name: 'Pak Nyoman Arya', address: 'Gang Anggrek No. 12', segment: 'rumah_tingkat', planId: 'family_30' },
  { name: 'Studio Foto Cahaya', address: 'Jl. Raya Selatan No. 9', segment: 'rumah_tingkat', planId: 'gamer_50' },
  { name: 'Pondok Wisata Melasti', address: 'Jl. Pantai No. 18', segment: 'villa_hotel', planId: 'dedicated_300', isB2B: true },
  { name: 'Tower BTS Operator #02', address: 'Bukit Timur Kav. 4', segment: 'tower_bts', planId: 'dedicated_1000', isB2B: true },
];

export function generateDynamicProspect(
  existingCustomers: CustomerHouse[],
  regionPoles: PoleNode[],
  regionId: RegionId,
  indexSeed: number,
): CustomerHouse | null {
  const unlockedPoles = regionPoles.filter((p) => p.unlocked);
  if (!unlockedPoles.length) return null;

  const anchorPole = unlockedPoles[indexSeed % unlockedPoles.length];
  const sameRegionCusts = existingCustomers.filter((c) => (c.regionId ?? 'kota_utama') === regionId);

  const offsets = [
    { dx: -5, dz: -7 },
    { dx: 5, dz: -7 },
    { dx: -6, dz: -11 },
    { dx: 6, dz: -11 },
    { dx: -4, dz: 14 },
    { dx: 5, dz: 14 },
  ];

  let chosen: { x: number; z: number } | null = null;
  for (let i = 0; i < offsets.length; i++) {
    const off = offsets[(indexSeed + i) % offsets.length];
    const cx = Math.max(-36, Math.min(36, anchorPole.x + off.dx));
    const cz = Math.max(-32, Math.min(28, anchorPole.z + off.dz));
    const tooClose =
      sameRegionCusts.some((c) => Math.hypot(c.x - cx, c.z - cz) < 5.5) ||
      regionPoles.some((p) => Math.hypot(p.x - cx, p.z - cz) < 4.2) ||
      Math.hypot(cx, cz) < 6;
    if (!tooClose) {
      chosen = { x: cx, z: cz };
      break;
    }
  }
  if (!chosen) return null;

  const template =
    regionId === 'kawasan_villa'
      ? PROSPECT_POOL[5 + (indexSeed % 2)]
      : PROSPECT_POOL[indexSeed % 5];

  const uid = `cust-dyn-${Date.now()}-${indexSeed}`;
  return {
    id: uid,
    name: `${template.name} #${sameRegionCusts.length + 1}`,
    addressLabel: template.address,
    regionId,
    segment: template.segment,
    x: chosen.x,
    z: chosen.z,
    planId: template.planId,
    status: 'available',
    satisfaction: 90,
    cablePathPoleIds: [],
    backupCablePathPoleIds: [],
    cableLengthMeters: 0,
    cableSagHeight: 5.2,
    attenuationDbm: -18.5,
    needsLanCrimping: template.planId !== 'basic_15',
    lanCableReady: template.planId === 'basic_15',
    hasSecondRouter: false,
    mikrotikConfigured: false,
    wifiChannel: 6,
    outageReason: null,
    rewardBonus: template.isB2B ? 450000 : 95000,
    isDedicatedB2B: Boolean(template.isB2B),
    slaUptime: 100,
    addons: [],
  };
}

export function calculateCableDistanceMeters(points: Array<{ x: number; z: number }>): number {
  if (points.length < 2) return 0;
  let totalUnits = 0;
  for (let i = 1; i < points.length; i += 1) {
    const dx = points[i].x - points[i - 1].x;
    const dz = points[i].z - points[i - 1].z;
    totalUnits += Math.hypot(dx, dz);
  }
  return Math.round(totalUnits * 3.5 + 8);
}

export function calculateCableAttenuation(
  lengthMeters: number,
  sharpBendsCount: number,
  oltLevel: number,
): number {
  const baseLaser = -15.2 + (oltLevel - 1) * 0.8;
  const distanceLoss = lengthMeters * 0.022;
  const bendLoss = sharpBendsCount * 2.6;
  const raw = baseLaser - distanceLoss - bendLoss;
  return Math.round(raw * 10) / 10;
}

export function evaluateT568BOrder(order: T568BWireColor[]): {
  isValid: boolean;
  pinResults: boolean[];
} {
  const pinResults = T568B_CORRECT_ORDER.map((expected, idx) => order[idx] === expected);
  return {
    isValid: pinResults.every(Boolean),
    pinResults,
  };
}

export function shuffleWiresForMinigame(): T568BWireColor[] {
  const arr = [...T568B_CORRECT_ORDER];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = (i * 3 + 5) % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  if (evaluateT568BOrder(arr).isValid) {
    const first = arr[0];
    arr[0] = arr[1];
    arr[1] = first;
  }
  return arr;
}

export function calculateNetworkPerformance(
  customers: CustomerHouse[],
  upstreamMbps: number,
  hour: number,
  bgpDegraded = false,
  bgpBackupActive = false,
): {
  activeCount: number;
  totalSubscribedMbps: number;
  effectiveDemandMbps: number;
  isPeakHour: boolean;
  loadRatio: number;
  avgPingMs: number;
  isCongested: boolean;
} {
  const activeCustomers = customers.filter((c) => c.status === 'active');
  const totalSubscribedMbps = activeCustomers.reduce((sum, c) => {
    const baseSpeed = SUBSCRIPTION_PLANS[c.planId]?.speedMbps ?? 30;
    const addonSpeed = (c.addons ?? []).reduce(
      (aSum, aid) => aSum + (ADDON_SPECS[aid]?.extraBandwidthMbps ?? 0),
      0,
    );
    return sum + baseSpeed + addonSpeed;
  }, 0);
  const isPeakHour = hour >= 19 && hour <= 22;
  const concurrency = isPeakHour ? 0.72 : 0.35;
  const effectiveDemandMbps = Math.round(totalSubscribedMbps * concurrency);
  const loadRatio =
    upstreamMbps > 0 ? Math.round((effectiveDemandMbps / upstreamMbps) * 100) / 100 : 1;
  const isCongested = loadRatio > 1.05;
  const bgpPenalty = bgpDegraded ? (bgpBackupActive ? 14 : 185) : 0;
  const basePing = isCongested
    ? Math.min(450, Math.round(14 + (loadRatio - 1) * 180))
    : Math.round(9 + loadRatio * 12);

  return {
    activeCount: activeCustomers.length,
    totalSubscribedMbps,
    effectiveDemandMbps,
    isPeakHour,
    loadRatio,
    avgPingMs: basePing + bgpPenalty,
    isCongested,
  };
}
