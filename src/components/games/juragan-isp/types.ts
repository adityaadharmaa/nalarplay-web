export type WeatherType = 'cerah' | 'mendung' | 'hujan_badai';

export type RegionId = 'kota_utama' | 'kawasan_villa';

export type SubscriptionPlanId =
  | 'basic_15'
  | 'family_30'
  | 'gamer_50'
  | 'bisnis_100'
  | 'dedicated_300'
  | 'dedicated_1000';

export interface SubscriptionPlan {
  id: SubscriptionPlanId;
  name: string;
  speedMbps: number;
  monthlyPrice: number;
  installFee: number;
  minReputation: number;
  description: string;
  isB2B?: boolean;
}

export interface PoleNode {
  id: string;
  label: string;
  regionId?: RegionId;
  x: number;
  z: number;
  hasOdp: boolean;
  odpCapacity: number;
  usedPorts: number;
  connectedFromPoleId: string | null;
  unlocked: boolean;
  unlockCost: number;
}

export type CustomerHouseStatus =
  | 'available'       // Calon pelanggan baru meminta pasang
  | 'cabling'         // Sedang proses tarik kabel dari tiang ke rumah
  | 'opm_check'       // Kabel terpasang, perlu cek redaman OPM / splicing
  | 'mikrotik_setup'  // Perlu krimping LAN (jika butuh) & setup MikroTik/Router
  | 'active'          // Online & membayar tagihan bulanan
  | 'outage_cable'    // Gangguan kabel tiang / redaman LOS merah
  | 'outage_device'   // Gangguan indoor (LAN digigit tikus / router ter-reset / petir)
  | 'upsell_pending'; // Pelanggan minta tambah router lantai 2 + tarik kabel LAN

export type HouseSegment =
  | 'rumah_biasa'
  | 'rumah_tingkat'
  | 'kos_kosan'
  | 'kafe_ruko'
  | 'villa_hotel'
  | 'tower_bts';

export type OutageReason =
  | 'kabel_tersangkut_truk'
  | 'redaman_tinggi_bending'
  | 'kabel_lan_tikus'
  | 'router_terreset'
  | 'adaptor_petir'
  | null;

export type T568BWireColor =
  | 'putih_oranye'
  | 'oranye'
  | 'putih_hijau'
  | 'biru'
  | 'putih_biru'
  | 'hijau'
  | 'putih_cokelat'
  | 'cokelat';

export interface WireColorSpec {
  id: T568BWireColor;
  pin: number;
  label: string;
  shortLabel: string;
  primaryHex: string;
  stripeHex: string | null;
}

export interface LanCrimpingTask {
  customerId: string;
  customerName: string;
  purpose: 'router_lantai_2' | 'pc_gaming' | 'perbaikan_tikus';
  cableLengthMeters: number;
  currentStep: 'strip' | 'sort' | 'trim' | 'crimp' | 'test';
  stripScore: number;
  wireOrder: T568BWireColor[];
  trimAligned: boolean;
  crimped: boolean;
  testerPassed: boolean;
  failedConnectorsCount: number;
}

export interface MikrotikConfigTask {
  customerId: string;
  customerName: string;
  planId: SubscriptionPlanId;
  isSecondRouter: boolean;
  existingMainChannel: 1 | 6 | 11;
  expectedPppoeUser: string;
  expectedPppoePass: string;
  expectedLimitMbps: number;
  pppoeUser: string;
  pppoePass: string;
  queueLimitMbps: number;
  routerMode: 'pppoe_router' | 'ap_bridge' | 'mesh_repeater';
  wifiChannel: 1 | 6 | 11;
  ssidName: string;
}

export interface CustomerHouse {
  id: string;
  name: string;
  addressLabel: string;
  regionId?: RegionId;
  segment: HouseSegment;
  x: number;
  z: number;
  planId: SubscriptionPlanId;
  status: CustomerHouseStatus;
  satisfaction: number; // 0-100
  cablePathPoleIds: string[];
  backupCablePathPoleIds?: string[];
  cableLengthMeters: number;
  cableSagHeight: number;
  attenuationDbm: number;
  needsLanCrimping: boolean;
  lanCableReady: boolean;
  hasSecondRouter: boolean;
  mikrotikConfigured: boolean;
  wifiChannel: 1 | 6 | 11;
  outageReason: OutageReason;
  rewardBonus: number;
  isDedicatedB2B?: boolean;
  slaUptime?: number;
  faultDistanceMeters?: number;
}

export interface InventoryStock {
  dropcoreMeters: number;
  utpMeters: number;
  rj45Connectors: number;
  ontUnits: number;
  wifiRouters: number;
  sClampPcs: number;
}

export interface NocUpgrades {
  upstreamMbps: number;
  oltLevel: number;
  upsBackupLevel: number;
  technicianCount: number;
}

export interface IspCompanyProfile {
  companyName: string;
  pppoeDomain: string;
  brandColor: string;
  reputation: number;
}

export interface GameNotificationLog {
  id: string;
  timestampLabel: string;
  type: 'order' | 'outage' | 'finance' | 'system';
  message: string;
}

export interface ShopItemSpec {
  id: string;
  category: 'material' | 'device' | 'noc';
  name: string;
  description: string;
  price: number;
  stockKey?: keyof InventoryStock;
  stockAmount?: number;
  nocUpgradeKey?: keyof NocUpgrades;
  nocIncrement?: number;
  maxLevel?: number;
}

export interface MarketingCampaignState {
  freeInstallDaysLeft: number;
  speedBoostDaysLeft: number;
  rivalSharePct: number;
  rivalName: string;
}

export interface JuraganIspSaveState {
  version: number;
  company: IspCompanyProfile | null;
  cash: number;
  day: number;
  hour: number;
  weather: WeatherType;
  activeRegion?: RegionId;
  villaBranchUnlocked?: boolean;
  marketing?: MarketingCampaignState;
  poles: PoleNode[];
  customers: CustomerHouse[];
  inventory: InventoryStock;
  noc: NocUpgrades;
  totalRevenueEarned: number;
  totalExpensesPaid: number;
  completedJobsCount: number;
  logs: GameNotificationLog[];
}
