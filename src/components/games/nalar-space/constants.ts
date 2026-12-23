import type {
  AgencyContract,
  ComputedRocketSpecs,
  ContractFitAnalysis,
  FacilityEffects,
  FacilityId,
  NalarSpaceSaveState,
  PayloadKind,
  RadialBooster,
  ResearchNodeDef,
  RocketPart,
  RocketPartCategory,
  SpaceportFacilityDef,
  StageReport,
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
  { level: 2, title: 'Cloud Piercer', zoneName: 'Awan Stratosfer Bawah', maxRangeHint: 'Maks ~18 KM', xpRequired: 450 },
  { level: 3, title: 'Karman Pioneer', zoneName: 'Garis Kármán (Batas Antariksa)', maxRangeHint: 'Maks ~120 KM', xpRequired: 1400 },
  { level: 4, title: 'LEO Operator', zoneName: 'Low Earth Orbit (LEO)', maxRangeHint: 'Maks ~550 KM', xpRequired: 3400 },
  { level: 5, title: 'Orbital Engineer', zoneName: 'Medium Earth Orbit (MEO)', maxRangeHint: 'Maks ~2.500 KM', xpRequired: 7200 },
  { level: 6, title: 'NavCom Director', zoneName: 'NAV Orbit Satelit', maxRangeHint: 'Maks ~20.200 KM', xpRequired: 14500 },
  { level: 7, title: 'GEO Architect', zoneName: 'Geostationary Orbit (GEO)', maxRangeHint: 'Maks ~35.786 KM', xpRequired: 27000 },
  { level: 8, title: 'Lunar Commander', zoneName: 'Orbit & Permukaan Bulan', maxRangeHint: 'Maks ~384.400 KM', xpRequired: 48000 },
  { level: 9, title: 'Deep Space Voyager', zoneName: 'Ruang Antarplanet Dalam', maxRangeHint: 'Maks ~15.000.000 KM', xpRequired: 82000 },
  { level: 10, title: 'Interplanetary Sovereign (MAX)', zoneName: 'Mars, Titan & Tata Surya', maxRangeHint: 'Maks 60.000.000+ KM', xpRequired: 140000 },
];

export const MAX_STACK_PARTS = 10;
export const LANDING_RESERVE = 0.05;
export const G0 = 9.81;

type PartSeed = [
  string, RocketPartCategory, string, string, number, number, number, number, number, number,
  number, number, PayloadKind, string, string, string,
];

// id, kategori, nama, tier, level, harga, massa kering, BBM, dorong kN, Isp, tinggi, diameter, muatan, aksen, badan, deskripsi
const PART_SEEDS: PartSeed[] = [
  ['nose-basic', 'nose', 'Nose Cone Aluminium', 'MK-1', 1, 0, 0.3, 0, 0, 0, 1.4, 1.0, 'none', '#94A3B8', '#E2E8F0', 'Kerucut hidung standar untuk uji terbang.'],
  ['nose-aero', 'nose', 'Aero Tip Komposit', 'MK-2', 2, 450, 0.15, 0, 0, 0, 1.7, 1.0, 'none', '#38BDF8', '#F8FAFC', 'Lebih ringan, sehingga Δv sedikit naik.'],
  ['nose-sat-light', 'nose', 'Fairing Satelit Cuaca', 'SAT-1', 3, 1200, 0.6, 0, 0, 0, 2.0, 1.15, 'satellite', '#64F7B8', '#CBD5E1', 'Membawa satelit mikro ke atas Garis Kármán.'],
  ['nose-crew-mk1', 'nose', 'Kapsul Astronot Garuda-1', 'CREW-1', 4, 2800, 1.4, 0, 0, 0, 1.3, 1.1, 'crew', '#FBBF24', '#F1F5F9', 'Kapsul bertekanan dengan heat shield.'],
  ['nose-sat-nav', 'nose', 'Fairing Satelit NAV/GEO', 'SAT-2', 6, 7500, 0.9, 0, 0, 0, 2.3, 1.35, 'satellite', '#22D3EE', '#E2E8F0', 'Muatan satelit navigasi orbit tinggi.'],
  ['nose-lander-interplanetary', 'nose', 'Modul Kru Antarplanet', 'MAX-X', 9, 32000, 2.6, 0, 0, 0, 1.8, 1.5, 'lander', '#FB7185', '#FFF1F2', 'Kapsul jelajah Bulan dan Mars.'],

  ['core-mini', 'tank', 'Tangki Sub-Orbital S1', 'TANK-1', 1, 0, 0.6, 1.6, 0, 0, 1.4, 0.9, 'none', '#64F7B8', '#F8FAFC', 'Tangki kecil untuk menembus awan.'],
  ['core-strato', 'tank', 'Tangki Kerosene RP-1', 'TANK-2', 2, 650, 0.8, 4, 0, 0, 2.0, 1.0, 'none', '#38BDF8', '#F1F5F9', 'Kapasitas menengah.'],
  ['tank-vac-s', 'tank', 'Tangki Vakum Ringkas', 'TANK-V', 3, 500, 0.5, 3, 0, 0, 1.2, 0.9, 'none', '#A3E635', '#F7FEE7', 'Tangki pendek untuk stage atas.'],
  ['core-orbital', 'tank', 'Tangki Orbital LOX-M', 'TANK-3', 4, 2200, 1.4, 12, 0, 0, 2.6, 1.2, 'none', '#22D3EE', '#E2E8F0', 'Oksigen cair untuk misi orbit.'],
  ['core-heavy', 'tank', 'Tangki Cryo Heavy XL', 'TANK-4', 7, 9500, 2.6, 30, 0, 0, 3.2, 1.45, 'none', '#A78BFA', '#F5F3FF', 'Tangki super-berat untuk GEO dan Bulan.'],
  ['core-antimatter', 'tank', 'Reaktor Tangki Antarplanet', 'TANK-MAX', 9, 28000, 3.5, 55, 0, 0, 3.6, 1.6, 'none', '#F43F5E', '#FFE4E6', 'Tangki magnetik kepadatan tinggi.'],

  ['engine-solid1', 'engine', 'Mesin Solid Merapi-1', 'ENG-1', 1, 0, 0.8, 0, 110, 190, 0.7, 0.9, 'none', '#FB923C', '#475569', 'Mesin pemula, Isp rendah.'],
  ['engine-liquid1', 'engine', 'Mesin Liquid Bromo-2', 'ENG-2', 3, 1400, 1.0, 0, 240, 300, 0.8, 1.0, 'none', '#38BDF8', '#334155', 'Mesin cair serbaguna untuk Stage-1.'],
  ['engine-vac', 'engine', 'Mesin Vakum Kestrel', 'VAC-1', 3, 900, 0.5, 0, 90, 345, 0.9, 0.9, 'none', '#FBBF24', '#64748B', 'Efisien di stage atas, dorong kecil.'],
  ['engine-raptor', 'engine', 'Cluster 3x Nusantara-V', 'ENG-3', 5, 4800, 2.2, 0, 600, 330, 0.9, 1.3, 'none', '#64F7B8', '#1E293B', 'Tiga nosel dengan dorong tinggi.'],
  ['engine-cryo', 'engine', 'Mesin Cryo Centaur', 'CRYO', 7, 8000, 1.6, 0, 320, 450, 1.1, 1.2, 'none', '#34D399', '#14532D', 'Hidrogen cair, sangat efisien.'],
  ['engine-ion', 'engine', 'Mesin Fusi Plasma', 'ENG-MAX', 9, 26000, 2.5, 0, 1800, 900, 1.1, 1.5, 'none', '#C084FC', '#1E1B4B', 'Propulsi antarplanet.'],

  ['decoupler-tr18', 'decoupler', 'Stack Decoupler TR-18', 'DEC-1', 2, 250, 0.15, 0, 0, 0, 0.25, 1.05, 'none', '#FACC15', '#1F2937', 'Memisahkan stack menjadi dua stage.'],
  ['decoupler-heavy', 'decoupler', 'Heavy Interstage Decoupler', 'DEC-2', 6, 2200, 0.4, 0, 0, 0, 0.45, 1.45, 'none', '#FB923C', '#111827', 'Interstage untuk roket berdiameter besar.'],

  ['booster-twin', 'booster', 'Strap-On Booster', 'BST-2', 5, 3900, 0.7, 4, 160, 240, 3.0, 0.6, 'none', '#38BDF8', '#E2E8F0', 'Pendorong samping, pasang 2 atau 4.'],
  ['booster-heavy-reusable', 'booster', 'Heavy Side Core', 'BST-3', 8, 15500, 2.0, 14, 450, 290, 4.6, 0.9, 'none', '#FBBF24', '#FEF3C7', 'Booster berat, pasang 2 atau 4.'],
];

export const ROCKET_PARTS: RocketPart[] = PART_SEEDS.map(
  ([id, category, name, tierLabel, unlockLevel, cost, dryMassTon, fuelMassTon, thrustKn, ispSec,
    height, diameter, payloadKind, accentColor, bodyColor, description]) => ({
    id, category, name, tierLabel, unlockLevel, cost, dryMassTon, fuelMassTon, thrustKn, ispSec,
    height, diameter, payloadKind, accentColor, bodyColor, description,
    hasHeatShield: payloadKind === 'crew' || payloadKind === 'lander',
  })
);

export const RESEARCH_NODES: ResearchNodeDef[] = [
  {
    id: 'res-aero',
    branch: 'rocket',
    name: 'Aerodinamika Nose Cone',
    effectLabel: '+1,2% Δv per level',
    maxLevel: 15,
    baseCost: 220,
    costMultiplier: 1.48,
    baseDurationSec: 12,
  },
  {
    id: 'res-thrust',
    branch: 'rocket',
    name: 'Efisiensi Propulsi Mesin',
    effectLabel: '+10% Dorong & +1,2% Δv',
    maxLevel: 15,
    baseCost: 280,
    costMultiplier: 1.52,
    baseDurationSec: 15,
  },
  {
    id: 'res-alloy',
    branch: 'rocket',
    name: 'Material Paduan Ringan',
    effectLabel: '-4% Massa Kering Roket',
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
    rewardXp: 80,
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
    rewardXp: 200,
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
    rewardXp: 450,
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
    rewardXp: 900,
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
    rewardXp: 2000,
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
    rewardXp: 3800,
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
    rewardXp: 8000,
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
    rewardXp: 18000,
    rewardPortalCoins: 85,
    planetTheme: 'mars',
    description: 'Pencapaian puncak agensi: ekspedisi antarplanet menuju Planet Merah!',
  },
];

export function findPart(id: string): RocketPart | undefined {
  return ROCKET_PARTS.find((p) => p.id === id);
}

export function getPartById(id: string): RocketPart {
  return findPart(id) || ROCKET_PARTS[0];
}

export function computeLevelFromXp(xp: number): number {
  let lvl = 1;
  for (const tier of AGENCY_LEVELS) {
    if (xp >= tier.xpRequired) lvl = tier.level;
  }
  return lvl;
}

/** Kalibrasi gim: total Δv (m/s) -> jangkauan (KM), diinterpolasi secara logaritmik. */
const DV_RANGE_TABLE: Array<[number, number]> = [
  [0, 0], [600, 2], [1000, 6], [1500, 15], [2200, 40], [3200, 100], [4500, 400],
  [6000, 2500], [7400, 12500], [8500, 36000], [10400, 400000], [12500, 2000000],
  [14000, 20000000], [15000, 56000000], [18000, 90000000],
];

export function rangeFromDeltaV(deltaV: number): number {
  for (let i = 1; i < DV_RANGE_TABLE.length; i += 1) {
    const [d1, k1] = DV_RANGE_TABLE[i];
    if (deltaV <= d1) {
      const [d0, k0] = DV_RANGE_TABLE[i - 1];
      const t = (deltaV - d0) / (d1 - d0);
      const a = Math.log10(k0 + 1);
      return Math.round(Math.pow(10, a + (Math.log10(k1 + 1) - a) * t) - 1);
    }
  }
  return DV_RANGE_TABLE[DV_RANGE_TABLE.length - 1][1];
}

export function deltaVForRange(km: number): number {
  let low = 0;
  let high = 18000;
  for (let i = 0; i < 30; i += 1) {
    const mid = (low + high) / 2;
    if (rangeFromDeltaV(mid) < km) low = mid;
    else high = mid;
  }
  return Math.ceil(high);
}

/** Pecah stack (puncak -> bawah) menjadi stage (indeks 0 = paling bawah, urutan bawah -> atas). */
export function splitStages(stack: string[]): string[][] {
  const stages: string[][] = [[]];
  for (let i = stack.length - 1; i >= 0; i -= 1) {
    const part = findPart(stack[i]);
    if (!part) continue;
    stages[stages.length - 1].push(part.id);
    if (part.category === 'decoupler' && stages[stages.length - 1].length > 1) stages.push([]);
  }
  return stages.filter((s) => s.length > 0);
}

export function computeRocketSpecs(
  stack: string[],
  radial: RadialBooster,
  researchLevels: Record<string, number>
): ComputedRocketSpecs {
  const dryFactor = Math.max(0.55, 1 - (researchLevels['res-alloy'] || 0) * 0.04);
  const thrustLv = researchLevels['res-thrust'] || 0;
  const thrustFactor = 1 + thrustLv * 0.1;
  const dvFactor = (1 + (researchLevels['res-aero'] || 0) * 0.012) * (1 + thrustLv * 0.012);

  const booster = radial.count > 0 ? findPart(radial.partId) : undefined;
  const groups = splitStages(stack).map((ids) => ids.map((id) => getPartById(id)));

  const sums = groups.map((parts, index) => {
    const extra = index === 0 && booster ? radial.count : 0;
    const dry = (parts.reduce((s, p) => s + p.dryMassTon, 0) + extra * (booster?.dryMassTon || 0)) * dryFactor;
    const fuel = parts.reduce((s, p) => s + p.fuelMassTon, 0) + extra * (booster?.fuelMassTon || 0);
    // parts sudah berurutan dari bawah: hanya mesin paling bawah yang bisa menyala
    const engines = parts.filter((p) => p.category === 'engine');
    const firing: Array<{ thrust: number; isp: number }> = [];
    if (engines[0]) firing.push({ thrust: engines[0].thrustKn * thrustFactor, isp: engines[0].ispSec });
    if (extra && booster) firing.push({ thrust: booster.thrustKn * thrustFactor * extra, isp: booster.ispSec });
    const thrust = firing.reduce((s, e) => s + e.thrust, 0);
    const flow = firing.reduce((s, e) => s + e.thrust / e.isp, 0);
    return { dry, fuel, thrust, isp: flow > 0 ? thrust / flow : 0, covered: Math.max(0, engines.length - 1) };
  });

  let cumulative = 0;
  const stages: StageReport[] = sums.map((st, index) => {
    const wet = sums.slice(index).reduce((s, x) => s + x.dry + x.fuel, 0);
    const burnout = wet - st.fuel * (1 - LANDING_RESERVE);
    const deltaV =
      st.thrust > 0 && st.fuel > 0 && burnout > 0
        ? Math.round(st.isp * G0 * Math.log(wet / burnout) * dvFactor)
        : 0;
    cumulative += deltaV;
    return {
      stage: index + 1,
      massTon: Number(wet.toFixed(2)),
      dryMassTon: st.dry,
      fuelMassTon: st.fuel,
      thrustKn: Math.round(st.thrust),
      ispSec: Math.round(st.isp),
      twr: wet > 0 ? Number((st.thrust / (wet * G0)).toFixed(2)) : 0,
      deltaV,
      rangeKm: rangeFromDeltaV(cumulative),
      coveredEngines: st.covered,
    };
  });

  const nose = stack.map(findPart).find((p) => p?.category === 'nose');
  const twr = stages[0]?.twr || 0;
  const canLiftOff = twr >= 1.05 && (stages[0]?.deltaV || 0) > 0;
  const partCost =
    stack.reduce((s, id) => s + (findPart(id)?.cost || 0), 0) + (booster ? booster.cost * (radial.count / 2) : 0);

  return {
    totalMassTon: stages[0]?.massTon || 0,
    totalThrustKn: stages[0]?.thrustKn || 0,
    twr,
    canLiftOff,
    totalDeltaV: cumulative,
    effectiveMaxKm: canLiftOff ? rangeFromDeltaV(cumulative) : 0,
    stages,
    payloadKind: nose?.payloadKind || 'none',
    hasHeatShield: Boolean(nose?.hasHeatShield),
    buildCost: Math.round(partCost * 0.12),
  };
}

export interface AscentSample {
  velocityKmS: number;
  heightM: number;
}

/**
 * Integrasi numerik pendakian: massa turun seiring BBM terbakar, gravitasi g(h) mengecil,
 * hambatan udara meluruh eksponensial (nol di atas 100 km). Hasilnya satu profil per stage.
 */
export function buildAscentProfile(specs: ComputedRocketSpecs): AscentSample[][] {
  const EARTH_RADIUS = 6371000;
  let h = 0;
  let v = 0;
  return specs.stages.map((stage) => {
    const samples: AscentSample[] = [{ velocityKmS: v / 1000, heightM: h }];
    const burnFuel = stage.fuelMassTon * (1 - LANDING_RESERVE) * 1000;
    if (stage.thrustKn <= 0 || burnFuel <= 0) return samples;
    const thrust = stage.thrustKn * 1000;
    const burnTime = burnFuel / (thrust / (stage.ispSec * G0));
    const steps = 120;
    const dt = burnTime / steps;
    for (let i = 1; i <= steps; i += 1) {
      const mass = stage.massTon * 1000 - burnFuel * ((i - 0.5) / steps);
      const gravity = G0 * Math.pow(EARTH_RADIUS / (EARTH_RADIUS + h), 2);
      const drag = h > 100000 ? 0 : 0.5 * 1.225 * Math.exp(-h / 8500) * v * v * 0.5 * 4;
      // Gravity turn: makin tinggi, makin sedikit gravitasi yang melawan arah terbang
      const vertical = Math.max(0.25, 1 - h / 90000);
      v = Math.max(5, v + ((thrust - drag) / mass - gravity * vertical) * dt);
      h += v * dt;
      samples.push({ velocityKmS: v / 1000, heightM: h });
    }
    return samples;
  });
}

export const CONTRACT_POOL: AgencyContract[] = [
  {
    id: 'ctr-cloud-1',
    type: 'cargo',
    client: 'BMKG Nusantara',
    title: 'Sensor Cuaca Lapisan Awan',
    description: 'Terbangkan roket hingga minimal 6 KM untuk mengukur kelembapan awan.',
    targetAltitudeKm: 6,
    requiresSafeReturn: false,
    rewardCash: 420,
    rewardXp: 60,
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
    rewardXp: 130,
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
    rewardXp: 300,
    rewardPortalCoins: 10,
    minAgencyLevel: 3,
  },
  {
    id: 'ctr-astro-leo',
    type: 'astronaut',
    client: 'Korps Astronot Garuda',
    title: 'Misi Orbit Astronot LEO (350 KM)',
    description: 'Pasang Kapsul Astronot, capai 350 KM, dan mendarat selamat!',
    targetAltitudeKm: 350,
    requiresSafeReturn: true,
    rewardCash: 5600,
    rewardXp: 700,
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
    rewardXp: 1600,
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
    rewardXp: 3000,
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
    rewardXp: 6000,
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
    rewardXp: 12000,
    rewardPortalCoins: 80,
    minAgencyLevel: 10,
  },
];

export function generateContractsForLevel(level: number): AgencyContract[] {
  return CONTRACT_POOL.filter((c) => c.minAgencyLevel <= Math.max(1, level)).slice(-4);
}

export const STARTER_STACK = ['nose-basic', 'core-mini', 'engine-solid1'];
export const STARTER_PARTS = [...STARTER_STACK];

export function createInitialSpaceSave(agencyName = 'NalarSpace Agency'): NalarSpaceSaveState {
  const initialContracts = generateContractsForLevel(1);
  return {
    agencyName,
    hasNamedAgency: false,
    cash: 650,
    xp: 0,
    level: 1,
    highestAltitudeKm: 0,
    totalLaunches: 0,
    satellitesInOrbit: 0,
    astronautsReturned: 0,
    unlockedParts: [...STARTER_PARTS],
    rocketStack: [...STARTER_STACK],
    radialBooster: { partId: 'booster-twin', count: 0 },
    activeContractId: initialContracts[0]?.id || null,
    availableContracts: initialContracts,
    completedContractIds: [],
    researchLevels: {},
    researchSlotsUnlocked: 2,
    activeResearch: [],
    activeConstructions: [],
    simSpeed: 1,
    lastTickMs: Date.now(),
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
  contract: AgencyContract | null
): ContractFitAnalysis {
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
      detail: 'TWR Stage-1 di bawah 1,05 atau stage tidak punya mesin dan BBM.',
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
      detail: `Kontrak ini mewajibkan ${reqName} di puncak stack.`,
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

export interface AutoBuildResult {
  stack: string[] | null;
  radial: RadialBooster;
  partsToBuy: RocketPart[];
  totalBuyCost: number;
}

/** Cari stack 1-3 stage yang cukup untuk kontrak, semurah dan sepas mungkin. */
export function buildOptimalStackForContract(
  contract: AgencyContract | null,
  unlockedParts: string[],
  level: number,
  cash: number,
  researchLevels: Record<string, number>,
  partDiscount = 0
): AutoBuildResult {
  const targetKm = contract?.targetAltitudeKm ?? 6;
  const needsCrew = Boolean(contract?.requiresSafeReturn || contract?.type === 'astronaut');
  const needsSat = contract?.type === 'satellite';
  const needDv = deltaVForRange(targetKm);

  const usable = (p: RocketPart) => unlockedParts.includes(p.id) || p.unlockLevel <= level;
  const of = (category: RocketPartCategory) => ROCKET_PARTS.filter((p) => p.category === category && usable(p));
  const noses = of('nose').filter((p) =>
    needsSat ? p.payloadKind === 'satellite' : needsCrew ? p.payloadKind === 'crew' || p.payloadKind === 'lander' : true
  );
  const tanks = of('tank');
  const engines = of('engine');
  const decouplers = of('decoupler');
  const radials: RadialBooster[] = [{ partId: 'booster-twin', count: 0 }];
  for (const b of of('booster')) radials.push({ partId: b.id, count: 2 }, { partId: b.id, count: 4 });

  const stageOptions = (engineList: RocketPart[], maxTanks: number) => {
    const list: string[][] = [];
    for (const tank of tanks) {
      for (const engine of engineList) {
        for (let n = 1; n <= maxTanks; n += 1) list.push([...Array<string>(n).fill(tank.id), engine.id]);
      }
    }
    return list;
  };

  let best: AutoBuildResult & { score: number } = {
    stack: null, radial: radials[0], partsToBuy: [], totalBuyCost: 0, score: Infinity,
  };

  const consider = (stack: string[], radial: RadialBooster) => {
    const specs = computeRocketSpecs(stack, radial, researchLevels);
    if (!specs.canLiftOff || specs.effectiveMaxKm < targetKm) return;
    if (specs.stages.some((s) => s.twr < 0.5)) return;
    const ids = Array.from(new Set(radial.count ? [...stack, radial.partId] : stack));
    const partsToBuy = ids.filter((id) => !unlockedParts.includes(id)).map(getPartById);
    const totalBuyCost = partsToBuy.reduce((s, p) => s + getDiscountedCost(p.cost, partDiscount), 0);
    if (totalBuyCost > cash) return;
    const excess = (specs.totalDeltaV - needDv) / Math.max(1000, needDv);
    const score = totalBuyCost + specs.buildCost * 4 + excess * 1500 + stack.length * 10;
    if (score < best.score) best = { stack, radial, partsToBuy, totalBuyCost, score };
  };

  const lower = stageOptions(engines, 2);
  for (const nose of noses) {
    for (const radial of radials) {
      for (const first of lower) {
        consider([nose.id, ...first], radial);
        for (const dec of decouplers) {
          for (const second of lower) consider([nose.id, ...second, dec.id, ...first], radial);
        }
      }
    }
  }

  // Tiga stage hanya dicoba bila satu dan dua stage tidak cukup
  if (!best.stack && decouplers.length) {
    const single = stageOptions(engines, 1);
    const upper = stageOptions(engines.filter((e) => e.ispSec >= 340), 1);
    const dec = decouplers[decouplers.length - 1].id;
    for (const nose of noses) {
      for (const radial of radials) {
        for (const first of single) {
          for (const second of upper) {
            for (const third of upper) consider([nose.id, ...third, dec, ...second, dec, ...first], radial);
          }
        }
      }
    }
  }

  return { stack: best.stack, radial: best.radial, partsToBuy: best.partsToBuy, totalBuyCost: best.totalBuyCost };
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
    buildDurationSec: [60, 900, 3600, 10800],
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
    buildDurationSec: [3600, 5400, 7200, 10800],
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
    buildDurationSec: [60, 600, 1800, 5400],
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
    buildDurationSec: [60, 600, 1500, 3600],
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
    buildDurationSec: [90, 900, 2700, 7200],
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
    buildDurationSec: [120, 1200, 2700, 3600],
  },
  {
    id: 'landing_zone',
    name: 'Recovery Landing Pad',
    description: 'Pad darat untuk mendaratkan kapsul dan stage atas.',
    effectLabel: 'Dana penerbangan +3%, XP +2%',
    startLevel: 1,
    maxLevel: 5,
    baseCost: 750,
    costMultiplier: 1.95,
    unlockLevel: 1,
    buildDurationSec: [90, 900, 2400, 3600],
  },
];

export function getConstructionDurationSec(def: SpaceportFacilityDef, currentLevel: number): number {
  return def.buildDurationSec[currentLevel - def.startLevel] ?? def.buildDurationSec[def.buildDurationSec.length - 1];
}

export function getConstructionXp(durationSec: number): number {
  return Math.round(Math.pow(durationSec, 0.75));
}

export function getSpeedUpCoins(remainingSec: number): number {
  return Math.max(2, Math.ceil(remainingSec / 180));
}

export function formatDuration(totalSec: number): string {
  const s = Math.max(0, Math.ceil(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}j ${String(m).padStart(2, '0')}m`;
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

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
    flightCashMult: 1 + bonus('pad_alpha') * 0.05 + beta * 0.1 + bonus('landing_zone') * 0.03,
    xpMult:
      1 + bonus('mission_control') * 0.06 + bonus('drone_ship') * 0.03 + bonus('landing_zone') * 0.02,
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

