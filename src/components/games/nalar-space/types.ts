export type RocketPartSlot = 'nose' | 'upper' | 'core' | 'engine' | 'booster';

export type PayloadKind = 'none' | 'satellite' | 'crew' | 'lander';

export interface RocketPart {
  id: string;
  slot: RocketPartSlot;
  name: string;
  tierLabel: string;
  unlockLevel: number;
  cost: number;
  massTon: number;
  thrustKn: number;
  maxAltitudeKm: number;
  fuelCapacity: number;
  payloadKind: PayloadKind;
  hasStage2?: boolean;
  hasHeatShield?: boolean;
  hasRecovery?: boolean;
  accentColor: string;
  bodyColor: string;
  description: string;
}

export interface RocketLoadout {
  nose: string;
  upper: string;
  core: string;
  engine: string;
  booster: string;
}

export interface ComputedRocketSpecs {
  totalMassTon: number;
  totalThrustKn: number;
  twr: number;
  canLiftOff: boolean;
  effectiveMaxKm: number;
  fuelCapacity: number;
  payloadKind: PayloadKind;
  hasStage2: boolean;
  hasHeatShield: boolean;
  hasRecovery: boolean;
  usesParachuteOnly: boolean;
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
  startedAtMs: number;
  endsAtMs: number;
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
  cash: number;
  xp: number;
  level: number;
  highestAltitudeKm: number;
  totalLaunches: number;
  satellitesInOrbit: number;
  astronautsReturned: number;
  unlockedParts: string[];
  loadout: RocketLoadout;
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
  | 'drone_ship';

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

