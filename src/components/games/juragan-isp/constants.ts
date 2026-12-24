import {
  CustomerHouse,
  InventoryStock,
  JuraganIspSaveState,
  NocUpgrades,
  PoleNode,
  ShopItemSpec,
  SubscriptionPlan,
  SubscriptionPlanId,
  T568BWireColor,
  WireColorSpec,
} from './types';

export const NOC_COORDINATES = { x: 0, z: 0 };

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
};

export const T568B_WIRES: WireColorSpec[] = [
  {
    id: 'putih_oranye',
    pin: 1,
    label: 'Putih - Oranye',
    shortLabel: 'P-Org',
    primaryHex: '#F8FAFC',
    stripeHex: '#F97316',
  },
  {
    id: 'oranye',
    pin: 2,
    label: 'Oranye',
    shortLabel: 'Org',
    primaryHex: '#F97316',
    stripeHex: null,
  },
  {
    id: 'putih_hijau',
    pin: 3,
    label: 'Putih - Hijau',
    shortLabel: 'P-Hju',
    primaryHex: '#F8FAFC',
    stripeHex: '#22C55E',
  },
  {
    id: 'biru',
    pin: 4,
    label: 'Biru',
    shortLabel: 'Biru',
    primaryHex: '#2563EB',
    stripeHex: null,
  },
  {
    id: 'putih_biru',
    pin: 5,
    label: 'Putih - Biru',
    shortLabel: 'P-Biru',
    primaryHex: '#F8FAFC',
    stripeHex: '#2563EB',
  },
  {
    id: 'hijau',
    pin: 6,
    label: 'Hijau',
    shortLabel: 'Hijau',
    primaryHex: '#22C55E',
    stripeHex: null,
  },
  {
    id: 'putih_cokelat',
    pin: 7,
    label: 'Putih - Cokelat',
    shortLabel: 'P-Ckl',
    primaryHex: '#F8FAFC',
    stripeHex: '#92400E',
  },
  {
    id: 'cokelat',
    pin: 8,
    label: 'Cokelat',
    shortLabel: 'Cokelat',
    primaryHex: '#92400E',
    stripeHex: null,
  },
];

export const T568B_CORRECT_ORDER: T568BWireColor[] = T568B_WIRES.map((w) => w.id);

export const SHOP_CATALOG: ShopItemSpec[] = [
  {
    id: 'mat_dropcore_250',
    category: 'material',
    name: 'Gulungan Dropcore FO 250m + 10 S-Clamp',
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
    name: 'Modem ONT GPON/EPON (2 Unit)',
    description: 'Perangkat penerima sinyal fiber optik utama di rumah klien.',
    price: 260000,
    stockKey: 'ontUnits',
    stockAmount: 2,
  },
  {
    id: 'dev_router_2',
    category: 'device',
    name: 'Router Wi-Fi Dual-Band / AP (2 Unit)',
    description: 'Untuk tambahan Wi-Fi lantai 2 atau mode Access Point Bridge.',
    price: 340000,
    stockKey: 'wifiRouters',
    stockAmount: 2,
  },
  {
    id: 'noc_upstream',
    category: 'noc',
    name: 'Upgrade Bandwidth Upstream (+150 Mbps)',
    description: 'Cegah ping melonjak saat jam sibuk 19:00–22:00.',
    price: 750000,
    nocUpgradeKey: 'upstreamMbps',
    nocIncrement: 150,
    maxLevel: 1000,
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
  {
    id: 'noc_tech',
    category: 'noc',
    name: 'Rekrut Teknisi Lapangan NPC (+1)',
    description: 'Otomatis memperbaiki gangguan ringan pelanggan secara berkala.',
    price: 900000,
    nocUpgradeKey: 'technicianCount',
    nocIncrement: 1,
    maxLevel: 3,
  },
];

export const INITIAL_POLES: PoleNode[] = [
  {
    id: 'pole-01',
    label: 'Tiang Utama NOC #1 (ODP-01)',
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

export const INITIAL_CUSTOMERS: CustomerHouse[] = [
  {
    id: 'cust-01',
    name: 'Pak Wayan Budi',
    addressLabel: 'Jl. Melati No. 02',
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
  },
  {
    id: 'cust-02',
    name: 'Keluarga Bu Komang Sari',
    addressLabel: 'Jl. Melati Blok B4 (2 Lantai)',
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
  },
  {
    id: 'cust-03',
    name: 'Raka Esports Studio',
    addressLabel: 'Jl. Timur Raya No. 11',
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
  },
  {
    id: 'cust-04',
    name: 'Kafe Kopi Senja',
    addressLabel: 'Sudut Timur No. 01',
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
  },
  {
    id: 'cust-05',
    name: 'Mas Dimas Pratama',
    addressLabel: 'Gang Anggrek No. 07',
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
  },
  {
    id: 'cust-06',
    name: 'Sadewa Kost Putri (24 Kamar)',
    addressLabel: 'Jl. Kampus Selatan No. 88',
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
  upstreamMbps: 100,
  oltLevel: 1,
  upsBackupLevel: 0,
  technicianCount: 0,
};

export function createInitialSaveState(): JuraganIspSaveState {
  return {
    version: 1,
    company: null,
    cash: 2500000, // Modal awal Rp 2.500.000
    day: 1,
    hour: 8,
    weather: 'cerah',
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

/** Hitung panjang kabel (meter) dari rangkaian koordinat tiang ke rumah */
export function calculateCableDistanceMeters(
  points: Array<{ x: number; z: number }>
): number {
  if (points.length < 2) return 0;
  let totalUnits = 0;
  for (let i = 1; i < points.length; i += 1) {
    const dx = points[i].x - points[i - 1].x;
    const dz = points[i].z - points[i - 1].z;
    totalUnits += Math.hypot(dx, dz);
  }
  // 1 unit koordinat 3D = 3.5 meter dunia nyata + 8m slack gulungan
  return Math.round(totalUnits * 3.5 + 8);
}

/** Hitung redaman sinyal optik (dBm). Sehat: -15.0 s/d -24.5 dBm. LOS merah: < -27.0 dBm */
export function calculateCableAttenuation(
  lengthMeters: number,
  sharpBendsCount: number,
  oltLevel: number
): number {
  const baseLaser = -15.2 + (oltLevel - 1) * 0.8;
  const distanceLoss = lengthMeters * 0.022;
  const bendLoss = sharpBendsCount * 2.6;
  const raw = baseLaser - distanceLoss - bendLoss;
  return Math.round(raw * 10) / 10;
}

/** Evaluasi urutan 8 kabel warna standar T568B */
export function evaluateT568BOrder(order: T568BWireColor[]): {
  isValid: boolean;
  pinResults: boolean[];
} {
  const pinResults = T568B_CORRECT_ORDER.map(
    (expected, idx) => order[idx] === expected
  );
  return {
    isValid: pinResults.every(Boolean),
    pinResults,
  };
}

/** Acak urutan kabel awal untuk minigame krimping (dijamin tidak langsung terurut) */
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

/** Hitung beban bandwidth upstream & lonjakan ping saat jam sibuk (19:00-22:00) */
export function calculateNetworkPerformance(
  customers: CustomerHouse[],
  upstreamMbps: number,
  hour: number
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
  const totalSubscribedMbps = activeCustomers.reduce(
    (sum, c) => sum + SUBSCRIPTION_PLANS[c.planId].speedMbps,
    0
  );
  const isPeakHour = hour >= 19 && hour <= 22;
  // Rasio pemakaian bersamaan: 35% di luar jam sibuk, 72% saat jam sibuk malam
  const concurrency = isPeakHour ? 0.72 : 0.35;
  const effectiveDemandMbps = Math.round(totalSubscribedMbps * concurrency);
  const loadRatio =
    upstreamMbps > 0 ? Math.round((effectiveDemandMbps / upstreamMbps) * 100) / 100 : 1;
  const isCongested = loadRatio > 1.05;
  const avgPingMs = isCongested
    ? Math.min(450, Math.round(14 + (loadRatio - 1) * 180))
    : Math.round(9 + loadRatio * 12);

  return {
    activeCount: activeCustomers.length,
    totalSubscribedMbps,
    effectiveDemandMbps,
    isPeakHour,
    loadRatio,
    avgPingMs,
    isCongested,
  };
}
