export type WeatherType = 'cerah' | 'mendung' | 'hujan_badai';

export type RegionId = 'kota_utama' | 'kawasan_villa';

export type PoleOwnership = 'sewa' | 'mandiri' | 'ducting_hdpe';

export type SplitterRatio = '1:8' | '1:16';

export type IspLicenseTier = 'reseller_kemitraan' | 'isp_lokal' | 'jartaplok_nasional';

export type FleetLiveryId = 'default' | 'cyber_mint' | 'royal_gold' | 'crimson_turbo';

export type TechnicianRole = 'jointer' | 'mikrotik' | 'maintenance';

export type FleetTier = 'motor' | 'pickup';

export type CustomerAddonId = 'static_ip' | 'cctv_mesh';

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
  poleType?: PoleOwnership;
  splitterRatio?: SplitterRatio;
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
  | 'available'
  | 'cabling'
  | 'opm_check'
  | 'mikrotik_setup'
  | 'active'
  | 'outage_cable'
  | 'outage_device'
  | 'upsell_pending';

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
  | 'excavation_cut'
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
  satisfaction: number;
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
  addons?: CustomerAddonId[];
  isRogueOnt?: boolean;
  isolatedOnOdp?: boolean;
  isUnderground?: boolean;
  handholeCount?: number;
}

export interface InventoryStock {
  dropcoreMeters: number;
  utpMeters: number;
  rj45Connectors: number;
  ontUnits: number;
  wifiRouters: number;
  sClampPcs: number;
  hdpePipeMeters?: number;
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

export interface TechnicianUnit {
  id: string;
  name: string;
  role: TechnicianRole;
  hiredDay: number;
  phase?: 'idle' | 'en_route' | 'repairing' | 'returning';
  targetId?: string | null;
  targetX?: number;
  targetZ?: number;
  progress?: number;
}

export interface BackboneCutEvent {
  regionId: RegionId;
  fromPoleId: string;
  toPoleId: string;
  faultDistanceMeters: number;
  causeLabel: string;
  isUnderground?: boolean;
}

export interface WirelessPtpLink {
  id: string;
  name: string;
  frequency: '5GHz' | '60GHz';
  channel: number;
  hasLineOfSight: boolean;
  interferencePct: number;
  capacityMbps: number;
  weeklyRevenue: number;
  x: number;
  z: number;
}

export interface B2BContract {
  id: string;
  clientName: string;
  category: 'coworking' | 'hotel' | 'event_festival';
  bandwidthMbps: number;
  weeklyPayout: number;
  requiredUptimePct: number;
  currentUptimePct: number;
  daysLeft: number;
}

export interface PeeringPartner {
  id: string;
  partnerIspName: string;
  backupCapacityMbps: number;
  weeklyFee: number;
  active: boolean;
}

export interface WeeklyChallengeState {
  id: string;
  title: string;
  description: string;
  targetOnlineCount: number;
  rewardCoins: number;
  completed: boolean;
}

export interface DdosAttackState {
  active: boolean;
  targetIp: string;
  trafficGbps: number;
  mitigatedWithBlackhole: boolean;
}

export interface ExpansionState {
  licenseTier: IspLicenseTier;
  hasGoogleGlobalCache: boolean;
  hasSteamCache: boolean;
  ddosAttack: DdosAttackState | null;
  wirelessLinks: WirelessPtpLink[];
  b2bContracts: B2BContract[];
  peeringPartners: PeeringPartner[];
  weeklyChallenge: WeeklyChallengeState;
  marketPriceMultiplier: number;
  hdpePermitUnlocked: boolean;
  vipNocPassDaysLeft: number;
  olt100gUnlocked: boolean;
  fleetLivery: FleetLiveryId;
  unlockedLiveries: FleetLiveryId[];
  uptime30Days: number;
}

export interface JuraganIspSaveState {
  version: number;
  updatedAt?: number;
  company: IspCompanyProfile | null;
  cash: number;
  day: number;
  hour: number;
  weather: WeatherType;
  activeRegion?: RegionId;
  villaBranchUnlocked?: boolean;
  marketing?: MarketingCampaignState;
  backboneCut?: BackboneCutEvent | null;
  bgpDegraded?: boolean;
  bgpBackupActive?: boolean;
  technicians?: TechnicianUnit[];
  fleetTier?: FleetTier;
  expansion?: ExpansionState;
  poles: PoleNode[];
  customers: CustomerHouse[];
  inventory: InventoryStock;
  noc: NocUpgrades;
  totalRevenueEarned: number;
  totalExpensesPaid: number;
  completedJobsCount: number;
  logs: GameNotificationLog[];
}
