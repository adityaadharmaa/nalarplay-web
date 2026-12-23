import type { AgencyContract as _ContractType, ContractFitAnalysis as _FitType } from './types';
import type {
  AgencyContract,
  ComputedRocketSpecs,
  FacilityEffects,
  FacilityId,
  SpaceportFacilityDef,
  NalarSpaceSaveState,
  ResearchNodeDef,
  RocketLoadout,
  RocketPart,
  StarMilestone,
} from './types';

export interface AgencyLevelTier {
  level: number;
  title: string;
  zoneName: string;
  maxRangeHint: string;
  xpRequired: number;
}

export const AGENCY_LEVELS: AgencyLevelTier[] = [
  { level: 1, title: 'Sub-Cloud Rookie', zoneName: 'Batas Awan Bawah', maxRangeHint: 'Maks ~8 KM', xpRequired: 0 },
  { level: 2, title: 'Cloud Piercer', zoneName: 'Awan Stratosfer Bawah', maxRangeHint: 'Maks ~18 KM', xpRequired: 120 },
  { level: 3, title: 'Karman Pioneer', zoneName: 'Garis Kármán (Batas Antariksa)', maxRangeHint: 'Maks ~120 KM', xpRequired: 320 },
  { level: 4, title: 'LEO Operator', zoneName: 'Low Earth Orbit (LEO)', maxRangeHint: 'Maks ~550 KM', xpRequired: 650 },
  { level: 5, title: 'Orbital Engineer', zoneName: 'Medium Earth Orbit (MEO)', maxRangeHint: 'Maks ~2.500 KM', xpRequired: 1150 },
  { level: 6, title: 'NavCom Director', zoneName: 'NAV Orbit Satelit', maxRangeHint: 'Maks ~20.200 KM', xpRequired: 1850 },
  { level: 7, title: 'GEO Architect', zoneName: 'Geostationary Orbit (GEO)', maxRangeHint: 'Maks ~35.786 KM', xpRequired: 2800 },
  { level: 8, title: 'Lunar Commander', zoneName: 'Orbit & Permukaan Bulan', maxRangeHint: 'Maks ~384.400 KM', xpRequired: 4100 },
  { level: 9, title: 'Deep Space Voyager', zoneName: 'Ruang Antarplanet Dalam', maxRangeHint: 'Maks ~15.000.000 KM', xpRequired: 5800 },
  { level: 10, title: 'Interplanetary Sovereign (MAX)', zoneName: 'Mars, Titan & Tata Surya', maxRangeHint: 'Maks 60.000.000+ KM', xpRequired: 8000 },
];

export const ROCKET_PARTS: RocketPart[] = [
  // NOSE / PAYLOAD
  {
    id: 'nose-basic',
    slot: 'nose',
    name: 'Nose Cone Aluminium',
    tierLabel: 'MK-1',
    unlockLevel: 1,
    cost: 0,
    massTon: 1.2,
    thrustKn: 0,
    maxAltitudeKm: 4,
    fuelCapacity: 0,
    payloadKind: 'none',
    accentColor: '#94A3B8',
    bodyColor: '#E2E8F0',
    description: 'Kerucut hidung standar untuk uji terbang menembus lapisan awan.',
  },
  {
    id: 'nose-aero',
    slot: 'nose',
    name: 'Aero Tip Komposit',
    tierLabel: 'MK-2',
    unlockLevel: 2,
    cost: 450,
    massTon: 0.9,
    thrustKn: 0,
    maxAltitudeKm: 12,
    fuelCapacity: 0,
    payloadKind: 'none',
    accentColor: '#38BDF8',
    bodyColor: '#F8FAFC',
    description: 'Mengurangi hambatan udara saat menembus awan tebal.',
  },
  {
    id: 'nose-sat-light',
    slot: 'nose',
    name: 'Fairing Satelit Cuaca',
    tierLabel: 'SAT-1',
    unlockLevel: 3,
    cost: 1200,
    massTon: 1.8,
    thrustKn: 0,
    maxAltitudeKm: 45,
    fuelCapacity: 0,
    payloadKind: 'satellite',
    accentColor: '#64F7B8',
    bodyColor: '#CBD5E1',
    description: 'Membawa satelit mikro untuk dilepaskan di atas Garis Kármán.',
  },
  {
    id: 'nose-crew-mk1',
    slot: 'nose',
    name: 'Kapsul Astronot Garuda-1',
    tierLabel: 'CREW-1',
    unlockLevel: 4,
    cost: 2800,
    massTon: 3.2,
    thrustKn: 0,
    maxAltitudeKm: 180,
    fuelCapacity: 0,
    payloadKind: 'crew',
    hasHeatShield: true,
    accentColor: '#FBBF24',
    bodyColor: '#F1F5F9',
    description: 'Kapsul bertekanan dengan Heat Shield dasar untuk 1 astronot.',
  },
  {
    id: 'nose-sat-nav',
    slot: 'nose',
    name: 'Fairing Satelit NAV/GEO',
    tierLabel: 'SAT-2',
    unlockLevel: 6,
    cost: 7500,
    massTon: 2.6,
    thrustKn: 0,
    maxAltitudeKm: 14000,
    fuelCapacity: 0,
    payloadKind: 'satellite',
    accentColor: '#22D3EE',
    bodyColor: '#E2E8F0',
    description: 'Pelindung muatan satelit navigasi & telekomunikasi orbit tinggi.',
  },
  {
    id: 'nose-lander-interplanetary',
    slot: 'nose',
    name: 'Modul Kru & Koloni Antarplanet',
    tierLabel: 'MAX-X',
    unlockLevel: 9,
    cost: 32000,
    massTon: 5.5,
    thrustKn: 0,
    maxAltitudeKm: 28000000,
    fuelCapacity: 0,
    payloadKind: 'lander',
    hasHeatShield: true,
    accentColor: '#FB7185',
    bodyColor: '#FFF1F2',
    description: 'Kapsul jelajah jauh untuk pendaratan astronot & kargo di Bulan dan Mars.',
  },

  // UPPER STAGE (STAGE 2)
  {
    id: 'upper-none',
    slot: 'upper',
    name: 'Tanpa Stage-2 (Single Stage)',
    tierLabel: 'NONE',
    unlockLevel: 1,
    cost: 0,
    massTon: 0,
    thrustKn: 0,
    maxAltitudeKm: 0,
    fuelCapacity: 0,
    payloadKind: 'none',
    hasStage2: false,
    accentColor: '#64748B',
    bodyColor: '#334155',
    description: 'Konfigurasi 1 tingkat sederhana untuk penerbangan atmosfer.',
  },
  {
    id: 'upper-leo',
    slot: 'upper',
    name: 'Stage-2 Vacuum Kestrel',
    tierLabel: 'STG-2',
    unlockLevel: 4,
    cost: 2400,
    massTon: 3.4,
    thrustKn: 140,
    maxAltitudeKm: 320,
    fuelCapacity: 35,
    payloadKind: 'none',
    hasStage2: true,
    accentColor: '#38BDF8',
    bodyColor: '#E0F2FE',
    description: 'Mengaktifkan Stage Separation di udara untuk mendorong muatan ke orbit LEO.',
  },
  {
    id: 'upper-cryo',
    slot: 'upper',
    name: 'Stage-2 Cryogenic Centaur',
    tierLabel: 'CRYO-2',
    unlockLevel: 7,
    cost: 11000,
    massTon: 4.8,
    thrustKn: 320,
    maxAltitudeKm: 24000,
    fuelCapacity: 55,
    payloadKind: 'none',
    hasStage2: true,
    accentColor: '#64F7B8',
    bodyColor: '#ECFDF5',
    description: 'Tingkat atas hidrogen cair untuk manuver orbit GEO dan injeksi Bulan.',
  },
  {
    id: 'upper-starship',
    slot: 'upper',
    name: 'Stage-2 Deep Space Fusion',
    tierLabel: 'FUSION',
    unlockLevel: 10,
    cost: 45000,
    massTon: 6.2,
    thrustKn: 980,
    maxAltitudeKm: 35000000,
    fuelCapacity: 80,
    payloadKind: 'none',
    hasStage2: true,
    accentColor: '#F59E0B',
    bodyColor: '#FEF3C7',
    description: 'Stage-2 bertenaga fusi plasma untuk misi lintas planet ke Mars & Titan.',
  },

  // MAIN CORE TANK
  {
    id: 'core-mini',
    slot: 'core',
    name: 'Tangki Sub-Orbital S1',
    tierLabel: 'TANK-1',
    unlockLevel: 1,
    cost: 0,
    massTon: 3.5,
    thrustKn: 0,
    maxAltitudeKm: 3,
    fuelCapacity: 45,
    payloadKind: 'none',
    accentColor: '#64F7B8',
    bodyColor: '#F8FAFC',
    description: 'Tangki bahan bakar kecil; hanya cukup untuk mencapai ketinggian awan.',
  },
  {
    id: 'core-strato',
    slot: 'core',
    name: 'Tangki Kerosene RP-1',
    tierLabel: 'TANK-2',
    unlockLevel: 2,
    cost: 650,
    massTon: 5.2,
    thrustKn: 0,
    maxAltitudeKm: 10,
    fuelCapacity: 65,
    payloadKind: 'none',
    accentColor: '#38BDF8',
    bodyColor: '#F1F5F9',
    description: 'Kapasitas bahan bakar menengah untuk menembus lapisan awan tinggi.',
  },
  {
    id: 'core-orbital',
    slot: 'core',
    name: 'Tangki Orbital LOX-M',
    tierLabel: 'TANK-3',
    unlockLevel: 4,
    cost: 2200,
    massTon: 8.5,
    thrustKn: 0,
    maxAltitudeKm: 160,
    fuelCapacity: 90,
    payloadKind: 'none',
    accentColor: '#22D3EE',
    bodyColor: '#E2E8F0',
    description: 'Tangki oksigen cair bertekanan tinggi untuk misi orbit Bumi.',
  },
  {
    id: 'core-heavy',
    slot: 'core',
    name: 'Tangki Cryo Heavy XL',
    tierLabel: 'TANK-4',
    unlockLevel: 7,
    cost: 9500,
    massTon: 13.0,
    thrustKn: 0,
    maxAltitudeKm: 9500,
    fuelCapacity: 120,
    payloadKind: 'none',
    accentColor: '#A78BFA',
    bodyColor: '#F5F3FF',
    description: 'Tangki super-berat untuk peluncuran satelit GEO dan misi Bulan.',
  },
  {
    id: 'core-antimatter',
    slot: 'core',
    name: 'Reaktor Tangki Antarplanet',
    tierLabel: 'TANK-MAX',
    unlockLevel: 9,
    cost: 28000,
    massTon: 16.5,
    thrustKn: 0,
    maxAltitudeKm: 12000000,
    fuelCapacity: 160,
    payloadKind: 'none',
    accentColor: '#F43F5E',
    bodyColor: '#FFE4E6',
    description: 'Tangki magnetik kepadatan tinggi untuk perjalanan jutaan kilometer.',
  },

  // PRIMARY ENGINE
  {
    id: 'engine-solid1',
    slot: 'engine',
    name: 'Mesin Solid Merapi-1',
    tierLabel: 'ENG-1',
    unlockLevel: 1,
    cost: 0,
    massTon: 1.5,
    thrustKn: 110,
    maxAltitudeKm: 2,
    fuelCapacity: 0,
    payloadKind: 'none',
    accentColor: '#FB923C',
    bodyColor: '#475569',
    description: 'Mesin roket padat pemula. Cukup untuk meluncur hingga awan rendah.',
  },
  {
    id: 'engine-liquid1',
    slot: 'engine',
    name: 'Mesin Liquid Bromo-2',
    tierLabel: 'ENG-2',
    unlockLevel: 3,
    cost: 1400,
    massTon: 2.2,
    thrustKn: 240,
    maxAltitudeKm: 65,
    fuelCapacity: 0,
    payloadKind: 'none',
    accentColor: '#38BDF8',
    bodyColor: '#334155',
    description: 'Mesin bahan bakar cair dengan kontrol throttle stabil hingga ruang angkasa.',
  },
  {
    id: 'engine-raptor',
    slot: 'engine',
    name: 'Cluster 3x Mesin Nusantara-V',
    tierLabel: 'ENG-3',
    unlockLevel: 5,
    cost: 4800,
    massTon: 3.8,
    thrustKn: 520,
    maxAltitudeKm: 1800,
    fuelCapacity: 0,
    payloadKind: 'none',
    accentColor: '#64F7B8',
    bodyColor: '#1E293B',
    description: 'Tiga nosel pembakaran bertahap dengan rasio dorong tinggi.',
  },
  {
    id: 'engine-ion',
    slot: 'engine',
    name: 'Mesin Ion & Plasma Surya',
    tierLabel: 'ENG-MAX',
    unlockLevel: 9,
    cost: 26000,
    massTon: 4.5,
    thrustKn: 1450,
    maxAltitudeKm: 18000000,
    fuelCapacity: 0,
    payloadKind: 'none',
    accentColor: '#C084FC',
    bodyColor: '#1E1B4B',
    description: 'Propulsi ion berkecepatan hiper untuk menembus orbit Mars & Titan.',
  },

  // SIDE BOOSTERS & RECOVERY
  {
    id: 'booster-chute',
    slot: 'booster',
    name: 'Sirip & Parasut Dasar',
    tierLabel: 'REC-1',
    unlockLevel: 1,
    cost: 0,
    massTon: 0.6,
    thrustKn: 15,
    maxAltitudeKm: 1,
    fuelCapacity: 0,
    payloadKind: 'none',
    hasRecovery: true,
    accentColor: '#64F7B8',
    bodyColor: '#334155',
    description: 'Sirip penstabil dengan parasut untuk pendaratan kapsul yang aman.',
  },
  {
    id: 'booster-twin',
    slot: 'booster',
    name: 'Twin Strap-On Boosters',
    tierLabel: 'BST-2',
    unlockLevel: 5,
    cost: 3900,
    massTon: 4.0,
    thrustKn: 320,
    maxAltitudeKm: 950,
    fuelCapacity: 25,
    payloadKind: 'none',
    hasRecovery: true,
    accentColor: '#38BDF8',
    bodyColor: '#E2E8F0',
    description: 'Dua roket pendorong samping yang melipatgandakan daya angkat awal.',
  },
  {
    id: 'booster-heavy-reusable',
    slot: 'booster',
    name: 'Heavy Reusable Side Cores',
    tierLabel: 'BST-3',
    unlockLevel: 8,
    cost: 15500,
    massTon: 6.5,
    thrustKn: 860,
    maxAltitudeKm: 280000,
    fuelCapacity: 45,
    payloadKind: 'none',
    hasRecovery: true,
    accentColor: '#FBBF24',
    bodyColor: '#FEF3C7',
    description: 'Booster berat dengan kaki pendarat otomatis di Offshore Landing Pad.',
  },
];

export const RESEARCH_NODES: ResearchNodeDef[] = [
  {
    id: 'res-aero',
    branch: 'rocket',
    name: 'Aerodinamika Nose Cone',
    effectLabel: '+8% Jarak Jangkau Maksimal',
    maxLevel: 15,
    baseCost: 220,
    costMultiplier: 1.48,
    baseDurationSec: 12,
  },
  {
    id: 'res-thrust',
    branch: 'rocket',
    name: 'Efisiensi Propulsi Mesin',
    effectLabel: '+10% Daya Dorong & Jangkauan',
    maxLevel: 15,
    baseCost: 280,
    costMultiplier: 1.52,
    baseDurationSec: 15,
  },
  {
    id: 'res-alloy',
    branch: 'rocket',
    name: 'Material Paduan Ringan',
    effectLabel: '-4% Massa Total Roket',
    maxLevel: 12,
    baseCost: 340,
    costMultiplier: 1.55,
    baseDurationSec: 18,
  },
  {
    id: 'res-shield',
    branch: 'rocket',
    name: 'Keramik Heat Shield',
    effectLabel: '+12% Bonus Pemulihan Kapsul',
    maxLevel: 12,
    baseCost: 300,
    costMultiplier: 1.5,
    baseDurationSec: 14,
  },
  {
    id: 'res-speed',
    branch: 'infra',
    name: 'Komputer Lab Riset',
    effectLabel: '-8% Durasi Waktu Riset',
    maxLevel: 10,
    baseCost: 260,
    costMultiplier: 1.55,
    baseDurationSec: 12,
  },
  {
    id: 'res-contract',
    branch: 'infra',
    name: 'Diplomasi & Kontrak',
    effectLabel: '+12% Hadiah Dana Kontrak',
    maxLevel: 15,
    baseCost: 320,
    costMultiplier: 1.5,
    baseDurationSec: 16,
  },
  {
    id: 'res-orbital-income',
    branch: 'infra',
    name: 'Jaringan Telemetri Satelit',
    effectLabel: '+$18/detik per Satelit di Orbit',
    maxLevel: 15,
    baseCost: 360,
    costMultiplier: 1.55,
    baseDurationSec: 18,
  },
  {
    id: 'res-recovery',
    branch: 'infra',
    name: 'Offshore Landing Pad',
    effectLabel: '+10% Refund Dana Pendaratan',
    maxLevel: 12,
    baseCost: 290,
    costMultiplier: 1.48,
    baseDurationSec: 14,
  },
];

export const STAR_MILESTONES: StarMilestone[] = [
  {
    id: 'ms-cloud',
    name: 'Lapisan Awan Kumulus',
    zoneLabel: 'TROPOSFER • 5 KM',
    altitudeKm: 5,
    unlockLevel: 1,
    rewardCash: 350,
    rewardXp: 70,
    rewardPortalCoins: 5,
    planetTheme: 'earth',
    description: 'Menembus lapisan awan pertama di atas situs peluncuran.',
  },
  {
    id: 'ms-strato',
    name: 'Puncak Stratosfer',
    zoneLabel: 'STRATOSFER • 35 KM',
    altitudeKm: 35,
    unlockLevel: 2,
    rewardCash: 900,
    rewardXp: 140,
    rewardPortalCoins: 8,
    planetTheme: 'earth',
    description: 'Mencapai batas langit biru gelap di mana lengkungan Bumi mulai terlihat.',
  },
  {
    id: 'ms-karman',
    name: 'Garis Kármán',
    zoneLabel: 'EDGE OF SPACE • 100 KM',
    altitudeKm: 100,
    unlockLevel: 3,
    rewardCash: 2200,
    rewardXp: 260,
    rewardPortalCoins: 12,
    planetTheme: 'orbit',
    description: 'Batas resmi luar angkasa! Siap untuk mengorbitkan satelit pertama.',
  },
  {
    id: 'ms-leo',
    name: 'Stasiun Orbit LEO',
    zoneLabel: 'LOW EARTH ORBIT • 400 KM',
    altitudeKm: 400,
    unlockLevel: 4,
    rewardCash: 5200,
    rewardXp: 450,
    rewardPortalCoins: 18,
    planetTheme: 'orbit',
    description: 'Ketinggian stasiun luar angkasa internasional dan laboratorium astronot.',
  },
  {
    id: 'ms-nav',
    name: 'Konstelasi NAV Orbit',
    zoneLabel: 'MEDIUM ORBIT • 20.200 KM',
    altitudeKm: 20200,
    unlockLevel: 6,
    rewardCash: 14500,
    rewardXp: 850,
    rewardPortalCoins: 25,
    planetTheme: 'orbit',
    description: 'Zona satelit navigasi global berpresisi tinggi.',
  },
  {
    id: 'ms-geo',
    name: 'Sabuk Geostasioner (GEO)',
    zoneLabel: 'GEOSTATIONARY • 35.786 KM',
    altitudeKm: 35786,
    unlockLevel: 7,
    rewardCash: 28000,
    rewardXp: 1300,
    rewardPortalCoins: 35,
    planetTheme: 'orbit',
    description: 'Satelit bergerak sinkron dengan rotasi Bumi untuk komunikasi penuh.',
  },
  {
    id: 'ms-moon',
    name: 'Pendaratan Bulan (Selene)',
    zoneLabel: 'LUNAR SURFACE • 384.400 KM',
    altitudeKm: 384400,
    unlockLevel: 8,
    rewardCash: 65000,
    rewardXp: 2100,
    rewardPortalCoins: 50,
    planetTheme: 'moon',
    description: 'Mendaratkan wahana & astronot di permukaan Bulan untuk pertama kalinya.',
  },
  {
    id: 'ms-mars',
    name: 'Koloni Planet Mars',
    zoneLabel: 'RED PLANET • 55.000.000 KM',
    altitudeKm: 55000000,
    unlockLevel: 10,
    rewardCash: 180000,
    rewardXp: 3500,
    rewardPortalCoins: 85,
    planetTheme: 'mars',
    description: 'Pencapaian puncak agensi: ekspedisi antarplanet menuju Planet Merah!',
  },
];

export function getPartById(id: string): RocketPart {
  return ROCKET_PARTS.find((p) => p.id === id) || ROCKET_PARTS[0];
}

export function computeLevelFromXp(xp: number): number {
  let lvl = 1;
  for (const tier of AGENCY_LEVELS) {
    if (xp >= tier.xpRequired) {
      lvl = tier.level;
    }
  }
  return lvl;
}

export function computeRocketSpecs(
  loadout: RocketLoadout,
  researchLevels: Record<string, number>
): ComputedRocketSpecs {
  const nose = getPartById(loadout.nose);
  const upper = getPartById(loadout.upper);
  const core = getPartById(loadout.core);
  const engine = getPartById(loadout.engine);
  const booster = getPartById(loadout.booster);

  const parts = [nose, upper, core, engine, booster];

  const alloyLv = researchLevels['res-alloy'] || 0;
  const thrustLv = researchLevels['res-thrust'] || 0;
  const aeroLv = researchLevels['res-aero'] || 0;

  const massReduction = Math.max(0.45, 1 - alloyLv * 0.04);
  const rawMass = parts.reduce((sum, p) => sum + p.massTon, 0);
  const totalMassTon = Number((rawMass * massReduction).toFixed(1));

  const thrustBonus = 1 + thrustLv * 0.1;
  const rawThrust = parts.reduce((sum, p) => sum + p.thrustKn, 0);
  const totalThrustKn = Math.round(rawThrust * thrustBonus);

  // Gravity g ~ 9.81 m/s^2 -> weight in kN = massTon * 9.81
  const weightKn = Math.max(1, totalMassTon * 9.81);
  const twr = Number((totalThrustKn / weightKn).toFixed(2));
  const canLiftOff = twr >= 1.05;

  const baseMaxKm = parts.reduce((sum, p) => sum + p.maxAltitudeKm, 0);
  const rangeMultiplier = (1 + aeroLv * 0.08) * (1 + thrustLv * 0.1) * Math.min(1.4, Math.max(0.6, twr / 1.4));
  const effectiveMaxKm = canLiftOff ? Math.max(2, Math.round(baseMaxKm * rangeMultiplier)) : 0;

  const fuelCapacity = parts.reduce((sum, p) => sum + p.fuelCapacity, 0);
  // Roket kecil eksperimen atmosfer (<= 25 KM & single stage) memakai parasut;
  // roket orbital & berat (> 25 KM atau 2-stage / reusable booster) memakai SpaceX propulsive landing!
  const usesParachuteOnly =
    effectiveMaxKm <= 25 &&
    !upper.hasStage2 &&
    booster.id === 'booster-chute' &&
    nose.payloadKind === 'none';
  const buildCost = Math.round(parts.reduce((sum, p) => sum + p.cost, 0) * 0.12);

  return {
    totalMassTon,
    totalThrustKn,
    twr,
    canLiftOff,
    effectiveMaxKm,
    fuelCapacity,
    payloadKind: nose.payloadKind,
    hasStage2: Boolean(upper.hasStage2),
    hasHeatShield: Boolean(nose.hasHeatShield),
    hasRecovery: Boolean(booster.hasRecovery),
    usesParachuteOnly,
    buildCost,
  };
}

export function generateContractsForLevel(level: number): AgencyContract[] {
  const pool: AgencyContract[] = [
    {
      id: 'ctr-cloud-1',
      type: 'cargo',
      client: 'BMKG Nusantara',
      title: 'Sensor Cuaca Lapisan Awan',
      description: 'Terbangkan roket hingga minimal 6 KM untuk mengukur kelembapan awan.',
      targetAltitudeKm: 6,
      requiresSafeReturn: false,
      rewardCash: 420,
      rewardXp: 75,
      rewardPortalCoins: 4,
      minAgencyLevel: 1,
    },
    {
      id: 'ctr-strato-2',
      type: 'cargo',
      client: 'LAPAN Atmosfer',
      title: 'Eksperimen Stratosfer 15 KM',
      description: 'Capai ketinggian 15 KM dengan roket yang sudah di-upgrade.',
      targetAltitudeKm: 15,
      requiresSafeReturn: false,
      rewardCash: 850,
      rewardXp: 120,
      rewardPortalCoins: 6,
      minAgencyLevel: 2,
    },
    {
      id: 'ctr-sat-karman',
      type: 'satellite',
      client: 'TelkomSat Orbit',
      title: 'Orbitkan Satelit Cuaca (100 KM)',
      description: 'Pasang Fairing Satelit, capai 100 KM, lalu tekan DEPLOY SATELIT.',
      targetAltitudeKm: 100,
      requiresSafeReturn: false,
      rewardCash: 2400,
      rewardXp: 240,
      rewardPortalCoins: 10,
      minAgencyLevel: 3,
    },
    {
      id: 'ctr-astro-leo',
      type: 'astronaut',
      client: 'Korps Astronot Garuda',
      title: 'Misi Orbit Astronot LEO (350 KM)',
      description: 'Pasang Kapsul Astronot (Heat Shield), capai 350 KM, dan mendarat selamat!',
      targetAltitudeKm: 350,
      requiresSafeReturn: true,
      rewardCash: 5600,
      rewardXp: 420,
      rewardPortalCoins: 15,
      minAgencyLevel: 4,
    },
    {
      id: 'ctr-sat-nav',
      type: 'satellite',
      client: 'Nusantara GPS Corp',
      title: 'Satelit Navigasi MEO (12.000 KM)',
      description: 'Gunakan roket 2-Stage + Fairing Satelit NAV dan deploy di 12.000 KM.',
      targetAltitudeKm: 12000,
      requiresSafeReturn: false,
      rewardCash: 15000,
      rewardXp: 780,
      rewardPortalCoins: 22,
      minAgencyLevel: 6,
    },
    {
      id: 'ctr-sat-geo',
      type: 'satellite',
      client: 'AsiaBroadcast GEO',
      title: 'Satelit Siaran Geostasioner (35.786 KM)',
      description: 'Luncurkan dan deploy satelit komunikasi di orbit GEO 35.786 KM.',
      targetAltitudeKm: 35786,
      requiresSafeReturn: false,
      rewardCash: 32000,
      rewardXp: 1250,
      rewardPortalCoins: 30,
      minAgencyLevel: 7,
    },
    {
      id: 'ctr-astro-moon',
      type: 'astronaut',
      client: 'Konsorsium Lunar Selene',
      title: 'Ekspedisi Astronot ke Bulan (384.400 KM)',
      description: 'Terbangkan Kapsul Kru / Lander ke Bulan dan kembalikan astronot selamat.',
      targetAltitudeKm: 384400,
      requiresSafeReturn: true,
      rewardCash: 78000,
      rewardXp: 2200,
      rewardPortalCoins: 45,
      minAgencyLevel: 8,
    },
    {
      id: 'ctr-mars-colony',
      type: 'astronaut',
      client: 'United Mars Initiative',
      title: 'Misi Perintis Planet Mars (55.000.000 KM)',
      description: 'Misi antarplanet tertinggi! Capai 55 Juta KM dengan Modul Koloni Antarplanet.',
      targetAltitudeKm: 55000000,
      requiresSafeReturn: true,
      rewardCash: 220000,
      rewardXp: 3800,
      rewardPortalCoins: 80,
      minAgencyLevel: 10,
    },
  ];

  const eligible = pool.filter((c) => c.minAgencyLevel <= Math.max(1, level));
  return eligible.slice(-4);
}

export const INITIAL_LOADOUT: RocketLoadout = {
  nose: 'nose-basic',
  upper: 'upper-none',
  core: 'core-mini',
  engine: 'engine-solid1',
  booster: 'booster-chute',
};

export function createInitialSpaceSave(agencyName = 'NalarSpace Agency'): NalarSpaceSaveState {
  const initialContracts = generateContractsForLevel(1);
  return {
    agencyName,
    cash: 650,
    xp: 0,
    level: 1,
    highestAltitudeKm: 0,
    totalLaunches: 0,
    satellitesInOrbit: 0,
    astronautsReturned: 0,
    unlockedParts: [
      'nose-basic',
      'upper-none',
      'core-mini',
      'engine-solid1',
      'booster-chute',
    ],
    loadout: { ...INITIAL_LOADOUT },
    activeContractId: initialContracts[0]?.id || null,
    availableContracts: initialContracts,
    completedContractIds: [],
    researchLevels: {},
    researchSlotsUnlocked: 2,
    activeResearch: [],
    claimedMilestones: [],
    selectedDestinationId: 'ms-cloud',
    facilityLevels: createDefaultFacilityLevels(),
    simDay: 1,
    simMinutes: 8 * 60,
    reputation: 50,
    updatedAt: new Date().toISOString(),
  };
}

export function formatAltitude(km: number): string {
  if (km >= 1_000_000) {
    return `${(km / 1_000_000).toFixed(2).replace(/\.00$/, '')}M KM`;
  }
  if (km >= 10_000) {
    return `${(km / 1_000).toFixed(1).replace(/\.0$/, '')}K KM`;
  }
  return `${Math.round(km).toLocaleString('id-ID')} KM`;
}

export function formatAgencyCash(amount: number): string {
  if (amount >= 1_000_000_000) {
    return `$${(amount / 1_000_000_000).toFixed(2)}B`;
  }
  if (amount >= 1_000_000) {
    return `$${(amount / 1_000_000).toFixed(2)}M`;
  }
  if (amount >= 10_000) {
    return `$${(amount / 1_000).toFixed(1)}K`;
  }
  return `$${Math.round(amount).toLocaleString('id-ID')}`;
}


export function analyzeContractFit(
  specs: ComputedRocketSpecs,
  contract: _ContractType | null
): _FitType {
  if (!contract) {
    return {
      status: 'optimal',
      ratio: 1,
      label: 'MODE BEBAS',
      detail: 'Tidak ada kontrak aktif. Roket siap uji terbang.',
      payloadOk: true,
      altitudeOk: true,
      twrOk: specs.canLiftOff,
    };
  }

  const twrOk = specs.canLiftOff;
  const altitudeOk = specs.effectiveMaxKm >= contract.targetAltitudeKm;
  const payloadOk =
    contract.type === 'satellite'
      ? specs.payloadKind === 'satellite'
      : contract.type === 'astronaut' || contract.requiresSafeReturn
        ? specs.payloadKind === 'crew' || specs.payloadKind === 'lander'
        : true;

  const ratio = Number(
    (specs.effectiveMaxKm / Math.max(1, contract.targetAltitudeKm)).toFixed(2)
  );

  if (!twrOk) {
    return {
      status: 'invalid',
      ratio,
      label: 'TWR KURANG',
      detail: 'Daya dorong mesin kurang kuat untuk mengangkat beban roket.',
      payloadOk,
      altitudeOk,
      twrOk,
    };
  }

  if (!payloadOk) {
    const reqName =
      contract.type === 'satellite'
        ? 'Fairing Satelit'
        : 'Kapsul Astronot / Lander';
    return {
      status: 'invalid',
      ratio,
      label: 'MUATAN SALAH',
      detail: `Kontrak ini mewajibkan ${reqName} pada bagian Nose.`,
      payloadOk,
      altitudeOk,
      twrOk,
    };
  }

  if (!altitudeOk) {
    const deficit = Math.max(1, Math.round(contract.targetAltitudeKm - specs.effectiveMaxKm));
    return {
      status: 'invalid',
      ratio,
      label: 'JANGKAUAN KURANG',
      detail: `Kurang ${formatAltitude(deficit)} lagi untuk mencapai target kontrak.`,
      payloadOk,
      altitudeOk,
      twrOk,
    };
  }

  if (ratio > 2.2) {
    return {
      status: 'overkill',
      ratio,
      label: `OVERKILL ${ratio.toFixed(1)}x`,
      detail: 'Spesifikasi roket jauh melebihi kontrak (boros bahan bakar). Gunakan komponen lebih ringkas atau Auto-Build.',
      payloadOk,
      altitudeOk,
      twrOk,
    };
  }

  return {
    status: 'optimal',
    ratio,
    label: `IDEAL (${Math.round(ratio * 100)}%)`,
    detail: 'Spesifikasi roket pas dan efisien untuk menyelesaikan kontrak ini!',
    payloadOk,
    altitudeOk,
    twrOk,
  };
}

export function buildOptimalLoadoutForContract(
  contract: _ContractType | null,
  unlockedParts: string[],
  level: number,
  cash: number,
  researchLevels: Record<string, number>,
  partDiscount = 0
): {
  loadout: RocketLoadout | null;
  partsToBuy: RocketPart[];
  totalBuyCost: number;
} {
  const targetKm = contract?.targetAltitudeKm ?? 15;
  const reqType = contract?.type ?? 'cargo';
  const needsCrew = Boolean(contract?.requiresSafeReturn || reqType === 'astronaut');
  const needsSat = reqType === 'satellite';

  const bySlot = {
    nose: ROCKET_PARTS.filter((p) => p.slot === 'nose' && p.unlockLevel <= level),
    upper: ROCKET_PARTS.filter((p) => p.slot === 'upper' && p.unlockLevel <= level),
    core: ROCKET_PARTS.filter((p) => p.slot === 'core' && p.unlockLevel <= level),
    engine: ROCKET_PARTS.filter((p) => p.slot === 'engine' && p.unlockLevel <= level),
    booster: ROCKET_PARTS.filter((p) => p.slot === 'booster' && p.unlockLevel <= level),
  };

  interface Candidate {
    loadout: RocketLoadout;
    partsToBuy: RocketPart[];
    totalBuyCost: number;
    fuelCost: number;
    overkillScore: number;
  }

  const valid: Candidate[] = [];

  for (const nose of bySlot.nose) {
    if (needsSat && nose.payloadKind !== 'satellite') continue;
    if (needsCrew && nose.payloadKind !== 'crew' && nose.payloadKind !== 'lander') continue;

    for (const upper of bySlot.upper) {
      for (const core of bySlot.core) {
        for (const engine of bySlot.engine) {
          for (const booster of bySlot.booster) {
            const candidateLoadout: RocketLoadout = {
              nose: nose.id,
              upper: upper.id,
              core: core.id,
              engine: engine.id,
              booster: booster.id,
            };
            const sp = computeRocketSpecs(candidateLoadout, researchLevels);
            if (!sp.canLiftOff) continue;
            if (sp.effectiveMaxKm < targetKm) continue;

            const chosen = [nose, upper, core, engine, booster];
            const toBuy = chosen.filter((p) => !unlockedParts.includes(p.id));
            const buyCost = toBuy.reduce((acc, p) => acc + getDiscountedCost(p.cost, partDiscount), 0);
            if (buyCost > cash) continue;

            const ratio = sp.effectiveMaxKm / Math.max(1, targetKm);
            // Ideal target ratio is ~1.18x (enough margin without overkill)
            const overkillScore = Math.abs(ratio - 1.18);

            valid.push({
              loadout: candidateLoadout,
              partsToBuy: toBuy,
              totalBuyCost: buyCost,
              fuelCost: sp.buildCost,
              overkillScore,
            });
          }
        }
      }
    }
  }

  if (valid.length === 0) {
    return { loadout: null, partsToBuy: [], totalBuyCost: 0 };
  }

  valid.sort((a, b) => {
    // Prefer builds that use already-owned parts or cheapest purchase first, then least overkill
    if (a.totalBuyCost !== b.totalBuyCost) return a.totalBuyCost - b.totalBuyCost;
    if (Math.abs(a.overkillScore - b.overkillScore) > 0.15) {
      return a.overkillScore - b.overkillScore;
    }
    return a.fuelCost - b.fuelCost;
  });

  const best = valid[0];
  return {
    loadout: best.loadout,
    partsToBuy: best.partsToBuy,
    totalBuyCost: best.totalBuyCost,
  };
}

export const SPACEPORT_FACILITIES: SpaceportFacilityDef[] = [
  {
    id: 'pad_alpha',
    name: 'Launch Pad Alpha',
    description: 'Landasan utama. Setiap upgrade menambah tingkat menara peluncuran.',
    effectLabel: 'Batas angin +3 kn, dana penerbangan +5%',
    startLevel: 1,
    maxLevel: 5,
    baseCost: 900,
    costMultiplier: 2.1,
    unlockLevel: 1,
  },
  {
    id: 'pad_beta',
    name: 'Launch Pad Beta',
    description: 'Landasan kedua untuk pelanggan komersial.',
    effectLabel: 'Pasif +$6/detik, dana penerbangan +10%',
    startLevel: 0,
    maxLevel: 4,
    baseCost: 3500,
    costMultiplier: 2.3,
    unlockLevel: 3,
  },
  {
    id: 'hangar_vab',
    name: 'VAB Hangar',
    description: 'Gedung perakitan roket. Makin besar, makin efisien.',
    effectLabel: 'Harga part -5%',
    startLevel: 1,
    maxLevel: 5,
    baseCost: 800,
    costMultiplier: 2.0,
    unlockLevel: 1,
  },
  {
    id: 'fuel_depot',
    name: 'Cryo Fuel Depot',
    description: 'Tangki penyimpanan bahan bakar kriogenik.',
    effectLabel: 'Biaya bahan bakar -8%',
    startLevel: 1,
    maxLevel: 5,
    baseCost: 600,
    costMultiplier: 1.9,
    unlockLevel: 1,
  },
  {
    id: 'mission_control',
    name: 'Mission Control',
    description: 'Pusat kendali dengan radar cuaca dan telemetri.',
    effectLabel: 'XP +6%, batas angin +2 kn, pendapatan satelit +15%',
    startLevel: 1,
    maxLevel: 5,
    baseCost: 750,
    costMultiplier: 2.0,
    unlockLevel: 2,
  },
  {
    id: 'drone_ship',
    name: 'Offshore Drone Ship',
    description: 'Kapal pendaratan booster di laut lepas.',
    effectLabel: 'Refund bahan bakar +10%, XP +3%',
    startLevel: 1,
    maxLevel: 5,
    baseCost: 700,
    costMultiplier: 1.95,
    unlockLevel: 2,
  },
];

export const BASE_WIND_LIMIT_KNOTS = 22;

/** 1 detik nyata pada kecepatan 1x = 2 menit simulasi, jadi 1 jam simulasi = 30 detik. */
export const SIM_MINUTES_PER_SECOND = 2;

export function createDefaultFacilityLevels(): Record<FacilityId, number> {
  return SPACEPORT_FACILITIES.reduce(
    (acc, f) => ({ ...acc, [f.id]: f.startLevel }),
    {} as Record<FacilityId, number>
  );
}

export function getFacilityUpgradeCost(def: SpaceportFacilityDef, currentLevel: number): number {
  return Math.round(def.baseCost * Math.pow(def.costMultiplier, Math.max(0, currentLevel - def.startLevel)));
}

export function getDiscountedCost(cost: number, discount: number): number {
  return Math.round(cost * (1 - discount));
}

export function getFacilityEffects(levels: Record<FacilityId, number>): FacilityEffects {
  const bonus = (id: FacilityId) => Math.max(0, (levels[id] || 0) - 1);
  const beta = levels.pad_beta || 0;
  return {
    partDiscount: bonus('hangar_vab') * 0.05,
    fuelDiscount: bonus('fuel_depot') * 0.08,
    windLimitKnots: BASE_WIND_LIMIT_KNOTS + bonus('pad_alpha') * 3 + bonus('mission_control') * 2,
    padIncomePerSec: beta * 6,
    satelliteIncomeMult: 1 + bonus('mission_control') * 0.15,
    flightCashMult: 1 + bonus('pad_alpha') * 0.05 + beta * 0.1,
    xpMult: 1 + bonus('mission_control') * 0.06 + bonus('drone_ship') * 0.03,
    landingRefundPct: bonus('drone_ship') * 0.1,
  };
}

export function getWindKnots(simDay: number, simMinutes: number): number {
  const raw =
    13 + 9 * Math.sin(simDay * 1.7 + simMinutes / 190) + 6 * Math.sin(simMinutes / 67 + simDay);
  return Math.min(30, Math.max(2, Math.round(raw)));
}

export function formatSimClock(simMinutes: number): string {
  const total = Math.floor(simMinutes) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

