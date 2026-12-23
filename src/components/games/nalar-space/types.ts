export type RocketPartCategory = 'nose' | 'tank' | 'engine' | 'decoupler' | 'booster';

export type PayloadKind = 'none' | 'satellite' | 'crew' | 'lander';

export interface RocketPart {
  id: string;
  category: RocketPartCategory;
  name: string;
  tierLabel: string;
  unlockLevel: number;
  cost: number;
  dryMassTon: number;
  fuelMassTon: number;
  thrustKn: number;
  ispSec: number;
  /** Ukuran visual 3D */
  height: number;
  diameter: number;
  payloadKind: PayloadKind;
  hasHeatShield?: boolean;
  accentColor: string;
  bodyColor: string;
  description: string;
}

export interface RadialBooster {
  partId: string;
  count: 0 | 2 | 4;
}

export interface StageReport {
  /** 1 = paling bawah */
  stage: number;
  massTon: number;
  dryMassTon: number;
  fuelMassTon: number;
  thrustKn: number;
  ispSec: number;
  twr: number;
  deltaV: number;
  /** Jangkauan kumulatif sampai stage ini */
  rangeKm: number;
  coveredEngines: number;
}

export interface ComputedRocketSpecs {
  totalMassTon: number;
  totalThrustKn: number;
  twr: number;
  canLiftOff: boolean;
  totalDeltaV: number;
  effectiveMaxKm: number;
  stages: StageReport[];
  payloadKind: PayloadKind;
  hasHeatShield: boolean;
  buildCost: number;
}

export type ContractType = 'satellite' | 'astronaut' | 'cargo';

export interface AgencyContract {
  id: string;
  type: ContractType;
  client: string;
  title: string;
  description: string;
  targetAltitudeKm: number;
  requiresSafeReturn: boolean;
  rewardCash: number;
  rewardXp: number;
  rewardPortalCoins: number;
  minAgencyLevel: number;
}

export interface ContractFitAnalysis {
  status: 'invalid' | 'optimal' | 'overkill';
  ratio: number;
  label: string;
  detail: string;
  payloadOk: boolean;
  altitudeOk: boolean;
  twrOk: boolean;
}

export type ResearchBranch = 'rocket' | 'infra';

export interface ResearchNodeDef {
  id: string;
  branch: ResearchBranch;
  name: string;
  effectLabel: string;
  maxLevel: number;
  baseCost: number;
  costMultiplier: number;
  baseDurationSec: number;
}

export interface ActiveResearchJob {
  slotIndex: number;
  nodeId: string;
  targetLevel: number;
  durationSec: number;
  remainingSec: number;
}

export interface ActiveConstruction {
  facilityId: FacilityId;
  targetLevel: number;
  durationSec: number;
  remainingSec: number;
}

export interface StarMilestone {
  id: string;
  name: string;
  zoneLabel: string;
  altitudeKm: number;
  unlockLevel: number;
  rewardCash: number;
  rewardXp: number;
  rewardPortalCoins: number;
  planetTheme: 'earth' | 'orbit' | 'moon' | 'mars' | 'titan';
  description: string;
}

export type FlightPhase =
  | 'idle'
  | 'countdown'
  | 'ascent'
  | 'stage_sep'
  | 'orbiting'
  | 'deploying'
  | 'reentry'
  | 'landing_burn'
  | 'landed';

export interface FlightTelemetry {
  phase: FlightPhase;
  countdownSec: number;
  altitudeKm: number;
  targetAltitudeKm: number;
  maxPossibleKm: number;
  velocityKmS: number;
  fuelPct: number;
  stage1FuelPct: number;
  stage2FuelPct: number;
  stageIndex: number;
  stageCount: number;
  boostersSeparated: boolean;
  boosterReturnProgress: number;
  pitchDeg: number;
  stageSeparated: boolean;
  stageSepAnimProgress: number;
  orbitProgress: number;
  deployAnimProgress: number;
  satelliteDeployed: boolean;
  reachedContractAltitude: boolean;
  heatShieldActive: boolean;
  parachuteDeployed: boolean;
  landingLegsProgress: number;
  landingBurnActive: boolean;
  usesParachuteOnly: boolean;
  launchDurationSec: number;
  outcomeTitle?: string;
  outcomeSummary?: string;
  outcomeSuccess?: boolean;
}

export interface NalarSpaceSaveState {
  agencyName: string;
  hasNamedAgency: boolean;
  cash: number;
  xp: number;
  level: number;
  highestAltitudeKm: number;
  totalLaunches: number;
  satellitesInOrbit: number;
  astronautsReturned: number;
  unlockedParts: string[];
  rocketStack: string[];
  radialBooster: RadialBooster;
  activeConstructions: ActiveConstruction[];
  simSpeed: SimSpeed;
  lastTickMs: number;
  activeContractId: string | null;
  availableContracts: AgencyContract[];
  completedContractIds: string[];
  researchLevels: Record<string, number>;
  researchSlotsUnlocked: number;
  activeResearch: ActiveResearchJob[];
  claimedMilestones: string[];
  selectedDestinationId: string;
  facilityLevels: Record<FacilityId, number>;
  simDay: number;
  simMinutes: number;
  reputation: number;
  updatedAt: string;
}

export type FacilityId =
  | 'hangar_vab'
  | 'pad_alpha'
  | 'pad_beta'
  | 'fuel_depot'
  | 'mission_control'
  | 'drone_ship'
  | 'landing_zone';

export interface SpaceportFacilityDef {
  id: FacilityId;
  name: string;
  description: string;
  effectLabel: string;
  startLevel: number;
  maxLevel: number;
  baseCost: number;
  costMultiplier: number;
  unlockLevel: number;
  /** Durasi konstruksi per level, mulai dari upgrade pertama */
  buildDurationSec: number[];
}

export interface FacilityEffects {
  partDiscount: number;
  fuelDiscount: number;
  windLimitKnots: number;
  padIncomePerSec: number;
  satelliteIncomeMult: number;
  flightCashMult: number;
  xpMult: number;
  landingRefundPct: number;
}

export type SimSpeed = 0 | 1 | 2 | 4;

