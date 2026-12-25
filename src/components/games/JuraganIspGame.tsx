'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Cable,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudLightning,
  Coins,
  FileText,
  Megaphone,
  Plus,
  RadioTower,
  Save,
  ShieldAlert,
  ShieldCheck,
  Store,
  Sun,
  Ticket,
  Truck,
  UserCheck,
  Wand2,
  Wifi,
  X,
  Zap,
  } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import type {
  B2BContract,
  BackboneCutEvent,
  ExpansionState,
  FleetLiveryId,
  IspLicenseTier,
  WirelessPtpLink,
  CustomerAddonId,
  CustomerHouse,
  FleetTier,
  IspCompanyProfile,
  JuraganIspSaveState,
  LanCrimpingTask,
  MarketingCampaignState,
  MikrotikConfigTask,
  PoleNode,
  PoleOwnership,
  RegionId,
  ShopItemSpec,
  SubscriptionPlanId,
  TechnicianRole,
  TechnicianUnit,
  WeatherType,
  } from './juragan-isp/types';
import {
  ADDON_SPECS,
  GGC_CACHE_COST,
  HDPE_DUCT_COST,
  LICENSE_SPECS,
  STEAM_CACHE_COST,
  createInitialExpansionState,
  BGP_BACKUP_COST,
  FLEET_PICKUP_COST,
  INITIAL_MARKETING,
  NEW_POLE_COST,
  NOC_COORDINATES,
  ODP_UPGRADE_COST,
  POLE_BUYOUT_COST,
  POLE_RENT_WEEKLY,
  SHOP_CATALOG,
  SUBSCRIPTION_PLANS,
  TECHNICIAN_SPECS,
  VILLA_INITIAL_CUSTOMERS,
  VILLA_INITIAL_POLES,
  VILLA_UNLOCK_COST,
  calculateCableAttenuation,
  calculateCableDistanceMeters,
  calculateNetworkPerformance,
  createInitialSaveState,
  generateDynamicProspect,
  shuffleWiresForMinigame,
  } from './juragan-isp/constants';
import {
  IspWorld3DCanvas,
  getStreetAxes,
  segmentCrossesStreet,
  validatePolePlacement,
  } from './juragan-isp/IspWorld3DCanvas';
import { LanCrimpingModal } from './juragan-isp/LanCrimpingModal';
import { FusionSplicingModal } from './juragan-isp/FusionSplicingModal';
import OtdrLocatorModal from './juragan-isp/OtdrLocatorModal';
import { MikrotikSetupModal } from './juragan-isp/MikrotikSetupModal';
import { IspExpansionModal } from './juragan-isp/IspExpansionModal';
import {
  readLocalEnvelope,
  useJuraganAutoSave,
  writeLocalEnvelope,
  } from './juragan-isp/useJuraganAutoSave';
import {
  calculateCacheSavingsRatio,
  processB2BWeeklyPayouts,
  evaluateOpticalPowerBudget,
  evaluateRouteHazardChance,
} from './juragan-isp/isp-expansion-engine';
import SfxToggle from './juragan-isp/SfxToggle';
import {
  playCableSnap,
  playCashRegister,
  playEmergencyAlarm,
  playFusionSplice,
  playOpmOtdrScan,
  playPolePlant,
} from '@/lib/juraganSfx';

type XY = { x: number; z: number };
type Positioned = { x?: number; z?: number; position?: { x?: number; z?: number } };

type Customer = Positioned & {
  isUnderground?: boolean;
  outageReason?: string | null;
  id: string;
  name: string;
  addressLabel?: string;
  regionId?: RegionId;
  segment?: string;
  status: string;
  planId?: SubscriptionPlanId;
  satisfaction?: number;
  needsLanCrimping?: boolean;
  lanCableReady?: boolean;
  attenuationDbm?: number;
  cablePath?: string[];
  cablePathPoleIds?: string[];
  backupCablePathPoleIds?: string[];
  sagHeight?: number;
  cableSagHeight?: number;
  hasSecondRouter?: boolean;
  mainWifiChannel?: 1 | 6 | 11;
  pppoeUser?: string;
  pppoePass?: string;
  isDedicatedB2B?: boolean;
  slaUptime?: number;
  faultDistanceMeters?: number;
  addons?: CustomerAddonId[];
  isRogueOnt?: boolean;
  isolatedOnOdp?: boolean;
};

type Pole = Positioned & {
  id: string;
  name?: string;
  label?: string;
  regionId?: RegionId;
  poleType?: PoleOwnership;
  isUnlocked?: boolean;
  unlocked?: boolean;
  hasOdp?: boolean;
  odpCapacity?: number;
  usedPorts?: number;
  connectedFromPoleId?: string | null;
  unlockCost?: number;
};

type Inventory = {
  dropcoreMeters: number;
  hdpePipeMeters?: number;
  sClampPcs: number;
  ontUnits: number;
  rj45Pcs: number;
  routerUnits: number;
  lanCableMeters: number;
};

type CompanyState = {
  companyName: string;
  name?: string;
  brandColor: string;
  domain?: string;
};

type Game = {
  updatedAt?: number;
  company: CompanyState | null;
  cash: number;
  reputation: number;
  day: number;
  hour: number;
  weather: 'cerah' | 'mendung' | 'hujan_badai';
  activeRegion: RegionId;
  villaBranchUnlocked: boolean;
  marketing: MarketingCampaignState;
  backboneCut: BackboneCutEvent | null;
  bgpDegraded: boolean;
  bgpBackupActive: boolean;
  technicians: TechnicianUnit[];
  fleetTier: FleetTier;
  expansion: ExpansionState;
  upstreamMbps: number;
  oltLevel?: number;
  upsBackupLevel?: number;
  hasTechnician: boolean;
  inventory: Inventory;
  poles: Pole[];
  customers: Customer[];
  logs: { id: string; message: string }[];
};

type Item = {
  id: string;
  name: string;
  price: number;
  quantity?: number;
  description?: string;
};

type Plan = {
  id: SubscriptionPlanId;
  name?: string;
  speedMbps?: number;
  price?: number;
  monthlyPrice?: number;
  monthlyFee?: number;
  installFee?: number;
  isB2B?: boolean;
};

const toList = <T,>(v: unknown): T[] =>
  Array.isArray(v) ? (v as T[]) : Object.values((v ?? {}) as Record<string, T>);

const PLANS = toList<Plan>(SUBSCRIPTION_PLANS);
const SHOP = toList<Item>(SHOP_CATALOG as unknown as ShopItemSpec[]);
const planOf = (c: Customer) => PLANS.find((p) => p.id === c.planId) ?? PLANS[0];
const monthlyBase = (p?: Plan) => p?.monthlyFee ?? p?.monthlyPrice ?? p?.price ?? 150000;
const customerWeeklyRevenue = (c: Customer) => {
  const base = monthlyBase(planOf(c));
  const addonTotal = (c.addons ?? []).reduce(
    (sum, id) => sum + (ADDON_SPECS[id]?.weeklyPrice ?? 0),
    0,
  );
  return base + addonTotal;
};
const pos = (o: Positioned): XY => ({ x: o.position?.x ?? o.x ?? 0, z: o.position?.z ?? o.z ?? 0 });

function normalize(raw: unknown): Game {
  const r = (raw ?? {}) as Partial<Game> & {
    company?: Partial<CompanyState> | null;
    noc?: { upstreamMbps?: number; technicianCount?: number };
  };
  const rawName = r.company?.companyName ?? r.company?.name ?? '';
  const company: CompanyState | null =
    r.company && rawName.trim().length > 0
      ? {
          companyName: rawName,
          name: rawName,
          brandColor: r.company.brandColor ?? '#64F7B8',
          domain:
            r.company.domain ??
            `${rawName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'juraganisp'}.net`,
        }
      : null;

  const technicians: TechnicianUnit[] = Array.isArray(r.technicians)
    ? r.technicians
    : r.hasTechnician || (r.noc?.technicianCount ?? 0) > 0
      ? [{ id: 'tech-legacy', name: 'Bli Komang Jointer', role: 'jointer', hiredDay: 1 }]
      : [];

  return {
    ...r,
    updatedAt: Number(r.updatedAt ?? Date.now()),
    company,
    cash: r.cash ?? 2500000,
    reputation: r.reputation ?? 75,
    day: r.day ?? 1,
    hour: r.hour ?? 8,
    weather: r.weather ?? 'cerah',
    activeRegion: r.activeRegion ?? 'kota_utama',
    villaBranchUnlocked: Boolean(r.villaBranchUnlocked),
    marketing: {
      ...INITIAL_MARKETING,
      ...(r.marketing ?? {}),
    },
    backboneCut: r.backboneCut ?? null,
    bgpDegraded: Boolean(r.bgpDegraded),
    bgpBackupActive: Boolean(r.bgpBackupActive),
    technicians,
    fleetTier: r.fleetTier ?? 'motor',
    expansion: {
      ...createInitialExpansionState(),
      ...(r.expansion ?? {}),
    },
    upstreamMbps: r.upstreamMbps ?? r.noc?.upstreamMbps ?? 200,
    oltLevel: r.oltLevel ?? 0,
    upsBackupLevel: r.upsBackupLevel ?? 0,
    hasTechnician: technicians.length > 0,
    inventory: {
      dropcoreMeters: 300,
      sClampPcs: 20,
      ontUnits: 3,
      rj45Pcs: 20,
      routerUnits: 2,
      lanCableMeters: 80,
      ...r.inventory,
    },
    poles: (r.poles ?? []).map((p, i) => {
      const open = p.unlocked ?? p.isUnlocked ?? i < 2;
      return {
        ...p,
        regionId: p.regionId ?? 'kota_utama',
        poleType: p.poleType ?? (i === 0 ? 'mandiri' : 'sewa'),
        odpCapacity: p.hasOdp ? (p.odpCapacity || 8) : 0,
        usedPorts: p.usedPorts ?? 0,
        unlocked: open,
        isUnlocked: open,
      };
    }),
    customers: (r.customers ?? []).map((c) => ({
      ...c,
      regionId: c.regionId ?? 'kota_utama',
      cablePathPoleIds: c.cablePathPoleIds ?? c.cablePath ?? [],
      backupCablePathPoleIds: c.backupCablePathPoleIds ?? [],
      sagHeight: c.sagHeight ?? c.cableSagHeight ?? 5.2,
      addons: c.addons ?? [],
      isDedicatedB2B:
        c.isDedicatedB2B ?? (c.planId === 'dedicated_300' || c.planId === 'dedicated_1000'),
    })),
    logs: r.logs ?? [],
  };
}

function buildInitialState(companyName = '', brandColor = '#64F7B8'): Game {
  const fn = createInitialSaveState as unknown as (...args: unknown[]) => unknown;
  let raw: unknown;
  try {
    raw = fn(companyName, brandColor);
  } catch {
    raw = fn();
  }
  return normalize(raw);
}

function distance(a: XY, b: XY) {
  const dArr = calculateCableDistanceMeters([a, b]);
  if (Number.isFinite(dArr) && dArr > 0) return dArr;
  return Math.hypot(a.x - b.x, a.z - b.z) * 4;
}

function attenuation(meters: number) {
  const d = calculateCableAttenuation(meters, 0, 1);
  if (Number.isFinite(d)) return d;
  return -(18 + meters * 0.022);
}

function performanceOf(g: Game) {
  const cacheRatio = calculateCacheSavingsRatio(
    Boolean(g.expansion?.hasGoogleGlobalCache),
    Boolean(g.expansion?.hasSteamCache),
  );
  const ddosActive = Boolean(
    g.expansion?.ddosAttack?.active && !g.expansion?.ddosAttack?.mitigatedWithBlackhole,
  );
  const r = calculateNetworkPerformance(
    g.customers as unknown as CustomerHouse[],
    g.upstreamMbps,
    g.hour,
    g.bgpDegraded,
    g.bgpBackupActive,
    cacheRatio,
    ddosActive,
  );
  return {
    pingMs: r.avgPingMs,
    isCongested: r.isCongested,
    totalSubscribedMbps: r.totalSubscribedMbps,
  };
}

const SLUG = 'juragan-isp';
const SAVE_URL = `/api/games/${SLUG}/save`;
const LOCAL_KEY = 'juragan-isp-save';

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  active: { label: 'ONLINE', cls: 'bg-emerald-100 text-emerald-800 border-emerald-400' },
  opm_check: { label: 'CEK OPM', cls: 'bg-amber-100 text-amber-900 border-amber-400' },
  mikrotik_setup: { label: 'SETUP MIKROTIK', cls: 'bg-sky-100 text-sky-900 border-sky-400' },
  upsell_pending: { label: 'UPSELL LT.2', cls: 'bg-purple-100 text-purple-900 border-purple-400' },
  outage_cable: { label: 'KABEL PUTUS (OTDR)', cls: 'bg-rose-100 text-rose-900 border-rose-400' },
  outage_device: { label: 'GANGGUAN LAN/ONT', cls: 'bg-rose-100 text-rose-900 border-rose-400' },
};

const rupiah = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`;
const rupiahShort = (n: number) => {
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '+';
  if (abs >= 1_000_000) return `${sign}Rp ${(abs / 1_000_000).toFixed(1).replace('.0', '')}jt`;
  if (abs >= 1_000) return `${sign}Rp ${Math.round(abs / 1_000)}rb`;
  return `${sign}Rp ${Math.round(abs)}`;
};
const clamp = (n: number) => Math.max(0, Math.min(100, n));
const healthy = () => -(17 + Math.random() * 4);
const isPeak = (hour: number) => hour >= 19 && hour < 22;

const addLog = (g: Game, message: string): Game => ({
  ...g,
  logs: [{ id: `${Date.now()}-${Math.random()}`, message }, ...g.logs].slice(0, 18),
});

const patch = (g: Game, id: string, p: Partial<Customer>): Game => ({
  ...g,
  customers: g.customers.map((c) => (c.id === id ? { ...c, ...p } : c)),
});

function tick(prev: Game): Game {
  let g: Game = { ...prev, hour: (prev.hour + 1) % 24 };
  const mkt = { ...g.marketing };

  if (g.hour === 0) {
    g.day += 1;
    if (mkt.freeInstallDaysLeft > 0) mkt.freeInstallDaysLeft -= 1;
    if (mkt.speedBoostDaysLeft > 0) mkt.speedBoostDaysLeft -= 1;
    g.marketing = mkt;

    // 1. Tagihan mingguan & sewa tiang
    if (g.day % 7 === 0) {
      const income = g.customers
        .filter((c) => c.status === 'active' && !c.isolatedOnOdp)
        .reduce((sum, c) => sum + customerWeeklyRevenue(c), 0);
      const rentedPolesCount = g.poles.filter((p) => p.unlocked && p.poleType !== 'mandiri').length;
      const poleRentCost = rentedPolesCount * POLE_RENT_WEEKLY;
      const salaryCost = g.technicians.reduce(
        (sum, t) => sum + (TECHNICIAN_SPECS[t.role]?.weeklySalary ?? 200000),
        0,
      );
      const bgpCost = g.bgpBackupActive ? 75000 : 0;
      const b2bResult = processB2BWeeklyPayouts(
        g.expansion.b2bContracts,
        !g.backboneCut && !g.bgpDegraded,
        g.expansion.vipNocPassDaysLeft > 0,
      );
      const wirelessIncome = g.expansion.wirelessLinks.reduce(
        (sum, w) => sum + (w.interferencePct > 45 ? Math.round(w.weeklyRevenue * 0.5) : w.weeklyRevenue),
        0,
      );
      const peeringCost = g.expansion.peeringPartners
        .filter((p) => p.active)
        .reduce((sum, p) => sum + p.weeklyFee, 0);
      const rentDiscount = g.expansion.vipNocPassDaysLeft > 0 ? 0.8 : 1.0;
      const totalCost =
        g.upstreamMbps * 600 +
        Math.round(poleRentCost * rentDiscount) +
        salaryCost +
        bgpCost +
        peeringCost;
      g.expansion = {
        ...g.expansion,
        b2bContracts: b2bResult.updatedContracts,
        vipNocPassDaysLeft: Math.max(0, g.expansion.vipNocPassDaysLeft - 7),
        marketPriceMultiplier: Number((0.85 + Math.random() * 0.45).toFixed(2)),
      };
      g.cash += income + b2bResult.netIncome + wirelessIncome - totalCost;
      g = addLog(
        g,
        `Tagihan hari ${g.day}: masuk ${rupiah(income)}, biaya ${rupiah(totalCost)} (sewa ${rentedPolesCount} tiang & gaji kru)`,
      );
    }

    // 2. Razia Penertiban Kabel Dinas setiap 5 hari
    if (g.day % 5 === 0) {
      const violators: Customer[] = [];
      (['kota_utama', 'kawasan_villa'] as RegionId[]).forEach((reg) => {
        const regPoles = g.poles.filter((p) => (p.regionId ?? 'kota_utama') === reg);
        const regCusts = g.customers.filter((c) => (c.regionId ?? 'kota_utama') === reg);
        const regStreets = getStreetAxes([NOC_COORDINATES, ...regPoles.map(pos), ...regCusts.map(pos)]);
        regCusts.forEach((c) => {
          const path = c.cablePathPoleIds ?? [];
          if (!path.length) return;
          const lastPole = regPoles.find((p) => p.id === path[path.length - 1]);
          if (!lastPole) return;
          const crosses = segmentCrossesStreet(pos(lastPole), pos(c), regStreets);
          const lowSag = (c.sagHeight ?? 5.2) < 4.7 && g.fleetTier !== 'pickup';
          if (crosses || lowSag) violators.push(c);
        });
      });

      if (violators.length > 0) {
        const fine = Math.min(450000, violators.length * 150000);
        g.cash -= fine;
        g.reputation = clamp(g.reputation - 3);
        g = addLog(
          g,
          `🚨 Razia Kabel Dinas: Denda ${rupiah(fine)} (${violators.length} kabel melintang jalan / <4.7m: ${violators[0].name})!`,
        );
      }
    }

    // 3. Spawn calon pelanggan dinamis
    const spawnInterval = mkt.freeInstallDaysLeft > 0 ? 1 : 2;
    if (g.day % spawnInterval === 0 && g.reputation >= 50) {
      const regions: RegionId[] = g.villaBranchUnlocked
        ? ['kota_utama', 'kawasan_villa']
        : ['kota_utama'];
      for (const reg of regions) {
        const availableInReg = g.customers.filter(
          (c) => (c.regionId ?? 'kota_utama') === reg && c.status === 'available',
        ).length;
        if (availableInReg < 3) {
          const regPoles = g.poles.filter((p) => (p.regionId ?? 'kota_utama') === reg);
          const prospect = generateDynamicProspect(
            g.customers as unknown as CustomerHouse[],
            regPoles as unknown as PoleNode[],
            reg,
            g.day + g.customers.length,
          );
          if (prospect) {
            g.customers = [...g.customers, prospect as unknown as Customer];
            g = addLog(
              g,
              `Prospek baru di ${reg === 'kawasan_villa' ? 'Villa' : 'Kota'}: ${prospect.name}`,
            );
          }
        }
      }
    }
  }

  if (g.hour % 6 === 0) {
    const r = Math.random();
    g.weather = r < 0.6 ? 'cerah' : r < 0.85 ? 'mendung' : 'hujan_badai';
    // BGP flap bisa pulih sendiri setelah beberapa jam jika tidak di-switch
    if (g.bgpDegraded && Math.random() < 0.45) {
      g.bgpDegraded = false;
      g.bgpBackupActive = false;
      g = addLog(g, 'Jalur BGP Upstream utama kembali normal.');
    }
  }

  // 4. Tekanan kompetitor & Backbone Cut penalti
  const perf = performanceOf(g);
  const unresolvedOutages = g.customers.filter((c) => c.status.startsWith('outage')).length;
  if ((isPeak(g.hour) && perf.isCongested) || unresolvedOutages >= 2 || g.backboneCut) {
    g.reputation = clamp(g.reputation - (g.backboneCut ? 3 : 2));
    g.marketing = {
      ...g.marketing,
      rivalSharePct: Math.min(68, (g.marketing.rivalSharePct ?? 18) + 1),
    };
    g.customers = g.customers.map((c) =>
      c.status === 'active' ? { ...c, satisfaction: clamp((c.satisfaction ?? 80) - 3) } : c,
    );
  }

  // 5. Event Darurat Skala Besar: Backbone Cut & BGP Flap
  const active = g.customers.filter((c) => c.status === 'active');
  if (!g.backboneCut && active.length >= 3 && Math.random() < 0.012) {
    const candidatePoles = g.poles.filter(
      (p) => (p.regionId ?? 'kota_utama') === g.activeRegion && p.unlocked && p.connectedFromPoleId,
    );
    if (candidatePoles.length > 0) {
      const targetPole = candidatePoles[Math.floor(Math.random() * candidatePoles.length)];
      const parentPole = g.poles.find((p) => p.id === targetPole.connectedFromPoleId);
      const isUndergroundBackbone =
        targetPole.poleType === 'ducting_hdpe' || parentPole?.poleType === 'ducting_hdpe';
      // Jalur backbone tanam HDPE 80% lebih kebal gangguan dibanding kabel udara
      if (!isUndergroundBackbone || Math.random() < 0.2) {
        const faultDist = isUndergroundBackbone
          ? 140 + Math.floor(Math.random() * 420)
          : 28 + Math.floor(Math.random() * 95);
        g.backboneCut = {
          regionId: g.activeRegion,
          fromPoleId: targetPole.connectedFromPoleId!,
          toPoleId: targetPole.id,
          faultDistanceMeters: faultDist,
          isUnderground: isUndergroundBackbone,
          causeLabel: isUndergroundBackbone
            ? 'Terkena Galian Proyek (Excavation Cut)'
            : Math.random() < 0.5
              ? 'Truk Kontainer Tersangkut Kabel'
              : 'Pohon Tumbang Timpa Backbone',
        };
        const activePeer = g.expansion.peeringPartners.find((p) => p.active);
        if (activePeer) {
          g.backboneCut = null;
          g = addLog(
            g,
            `🤝 Peering Auto-Failover (${activePeer.partnerIspName}): Jalur backbone utama putus namun trafik dialihkan otomatis!`,
          );
        } else {
          g = addLog(
            g,
            `🚨 DARURAT BACKBONE CUT (${g.backboneCut.causeLabel}) di segmen ${targetPole.label}! Segera lacak OTDR!`,
          );
          playEmergencyAlarm();
        }
      }
    }
  } else if (!g.expansion.ddosAttack?.active && active.length >= 3 && Math.random() < 0.009) {
    g.expansion = {
      ...g.expansion,
      ddosAttack: {
        active: true,
        targetIp: '103.188.42.19',
        trafficGbps: 4.8,
        mitigatedWithBlackhole: false,
      },
    };
    playEmergencyAlarm();
    g = addLog(g, '🛡️ SERANGAN DDoS 4.8 Gbps terdeteksi di NOC! Buka menu Ekspansi -> NOC untuk mitigasi!');
  } else if (!g.bgpDegraded && active.length >= 2 && Math.random() < 0.014) {
    g.bgpDegraded = true;
    playEmergencyAlarm();
    g = addLog(g, '⚠️ BGP Routing Flap di Upstream! Ping melonjak +185ms, aktifkan Backup OpenIXP.');
  }

  // 6. Gangguan individual, Rogue ONT & Auto-Failover B2B
  const target = active[Math.floor(Math.random() * active.length)];
  const hasMaintTech = g.technicians.some((t) => t.role === 'maintenance');
  const upsLevel = Math.min(3, g.upsBackupLevel ?? 0);
  const stormMitigation = g.weather === 'hujan_badai' ? 1 - upsLevel * 0.25 : 1;
  const baseRisk = (g.weather === 'hujan_badai' ? 0.11 : g.weather === 'mendung' ? 0.035 : 0.014) * stormMitigation;
  const risk = hasMaintTech ? baseRisk * 0.5 : baseRisk;

  if (target && Math.random() < risk) {
    const roll = Math.random();
    if (roll < 0.16 && !target.isDedicatedB2B && target.cablePathPoleIds?.[0]) {
      // Rogue ONT! Membutakan 1 ODP sampai port-nya diisolasi
      g = patch(g, target.id, {
        status: 'outage_device',
        isRogueOnt: true,
        isolatedOnOdp: false,
        needsLanCrimping: false,
        lanCableReady: true,
      });
      g = addLog(
        g,
        `☢️ ROGUE ONT di ${target.name}! Laser ONT bocor membutakan 1 ODP. Buka menu Tiang -> Inspeksi Port!`,
      );
      playEmergencyAlarm(); if (false) addLog(g, ''
      );
    } else if (roll < 0.65) {
      const primaryPole = g.poles.find((p) => p.id === target.cablePathPoleIds?.[0]);
      const isUndergroundRoute = Boolean(
        target.isUnderground || primaryPole?.poleType === 'ducting_hdpe',
      );
      const hasBackup = (target.backupCablePathPoleIds?.length ?? 0) > 0;

      if (isUndergroundRoute) {
        // Kabel tanam HDPE kebal layang-layang, dahan & truk; hanya event langka galian proyek (8%)
        if (Math.random() < 0.08) {
          if (target.isDedicatedB2B && hasBackup) {
            g = addLog(
              g,
              `🛡️ Auto-Failover B2B: Galian proyek memutus jalur utama, backup menjaga ${target.name} ONLINE!`,
            );
          } else {
            const faultMeter = 95 + Math.floor(Math.random() * 340);
            if (target.isDedicatedB2B) g.reputation = clamp(g.reputation - 5);
            g = patch(g, target.id, {
              status: 'outage_cable',
              outageReason: 'excavation_cut',
              attenuationDbm: -(28 + Math.random() * 4),
              faultDistanceMeters: faultMeter,
              slaUptime: Math.max(85, (target.slaUptime ?? 100) - 2),
            });
            g = addLog(
              g,
              `🚧 ${target.name}: kabel tanam terkena galian proyek (~${faultMeter}m, wajib lacak OTDR)`,
            );
          }
        }
      } else if (target.isDedicatedB2B && hasBackup) {
        g = addLog(
          g,
          `🛡️ Auto-Failover B2B: Jalur backup menjaga ${target.name} tetap ONLINE (SLA 99%)!`,
        );
      } else {
        const faultMeter = 18 + Math.floor(Math.random() * 98);
        if (target.isDedicatedB2B) g.reputation = clamp(g.reputation - 5);
        g = patch(g, target.id, {
          status: 'outage_cable',
          outageReason:
            g.weather === 'hujan_badai' ? 'redaman_tinggi_bending' : 'kabel_tersangkut_truk',
          attenuationDbm: -(27 + Math.random() * 4),
          faultDistanceMeters: faultMeter,
          slaUptime: Math.max(85, (target.slaUptime ?? 100) - 2),
        });
        g = addLog(g, `${target.name}: kabel putus (~${faultMeter}m, cek OTDR)`);
      }
    } else {
      g = patch(g, target.id, {
        status: 'outage_device',
        needsLanCrimping: true,
        lanCableReady: false,
      });
      g = addLog(g, `${target.name}: perangkat/LAN bermasalah`);
    }
  } else if (target && !target.isDedicatedB2B && !target.hasSecondRouter && Math.random() < 0.016) {
    g = patch(g, target.id, {
      status: 'upsell_pending',
      needsLanCrimping: true,
      lanCableReady: false,
    });
    g = addLog(g, `${target.name} minta router tambahan di lantai 2`);
  }

  // 7. Siklus kerja kru teknisi: idle -> en_route -> repairing -> resolved -> returning
  if (g.technicians.length > 0) {
    const fleetMultiplier = g.fleetTier === 'pickup' ? 1.65 : 1.0;
    const claimedTargets = new Set<string>(
      g.technicians
        .filter((t) => (t.phase === 'en_route' || t.phase === 'repairing') && t.targetId)
        .map((t) => String(t.targetId)),
    );

    const pickTroubleForRole = (role: string) => {
      const candidates: Array<{
        id: string;
        kind: 'backbone' | 'cable' | 'device' | 'rogue';
        x: number;
        z: number;
        priority: number;
      }> = [];

      if (g.backboneCut && !claimedTargets.has('backbone')) {
        const pa = g.poles.find((p) => p.id === g.backboneCut?.fromPoleId);
        const pb = g.poles.find((p) => p.id === g.backboneCut?.toPoleId);
        candidates.push({
          id: 'backbone',
          kind: 'backbone',
          x: pa && pb ? ((pa.x ?? 0) + (pb.x ?? 0)) / 2 : 0,
          z: pa && pb ? ((pa.z ?? -8) + (pb.z ?? -8)) / 2 : -8,
          priority: role === 'jointer' ? 1 : 3,
        });
      }

      for (const c of g.customers) {
        if (claimedTargets.has(c.id)) continue;
        if (c.status === 'outage_cable') {
          candidates.push({
            id: c.id,
            kind: 'cable',
            x: c.x ?? 0,
            z: c.z ?? 0,
            priority: role === 'jointer' || role === 'maintenance' ? 1 : 3,
          });
        } else if (c.status === 'outage_device') {
          candidates.push({
            id: c.id,
            kind: 'device',
            x: c.x ?? 0,
            z: c.z ?? 0,
            priority: role === 'mikrotik' ? 1 : 2,
          });
        } else if (c.isRogueOnt) {
          candidates.push({
            id: c.id,
            kind: 'rogue',
            x: c.x ?? 0,
            z: c.z ?? 0,
            priority: role === 'mikrotik' ? 1 : 2,
          });
        }
      }

      candidates.sort((a, b) => a.priority - b.priority);
      return candidates[0] ?? null;
    };

    const updatedTechs = g.technicians.map((tech) => {
      const phase = tech.phase ?? 'idle';
      const roleSpeed =
        tech.role === 'jointer' || tech.role === 'mikrotik' ? 1.25 : 1.1;
      const stepDelta = Math.round(58 * fleetMultiplier * roleSpeed);

      if (phase === 'idle' || phase === 'returning') {
        const nextJob = pickTroubleForRole(tech.role);
        if (nextJob) {
          claimedTargets.add(nextJob.id);
          return {
            ...tech,
            phase: 'en_route' as const,
            targetId: nextJob.id,
            targetX: nextJob.x,
            targetZ: nextJob.z,
            progress: 25,
          };
        }
        return {
          ...tech,
          phase: 'idle' as const,
          targetId: null,
          progress: 0,
        };
      }

      // Cek apakah target masih bermasalah
      const stillBroken =
        tech.targetId === 'backbone'
          ? Boolean(g.backboneCut)
          : g.customers.some(
              (c) =>
                c.id === tech.targetId &&
                (c.status === 'outage_cable' ||
                  c.status === 'outage_device' ||
                  Boolean(c.isRogueOnt)),
            );

      if (!stillBroken) {
        return {
          ...tech,
          phase: 'returning' as const,
          targetId: null,
          progress: 0,
        };
      }

      if (phase === 'en_route') {
        const nextProg = Math.min(100, (tech.progress ?? 0) + stepDelta);
        if (nextProg >= 100) {
          return {
            ...tech,
            phase: 'repairing' as const,
            progress: 20,
          };
        }
        return {
          ...tech,
          progress: nextProg,
        };
      }

      // phase === 'repairing'
      const repairProg = Math.min(100, (tech.progress ?? 0) + stepDelta);
      if (repairProg >= 100) {
        if (tech.targetId === 'backbone' && g.backboneCut) {
          g = { ...g, backboneCut: null };
          g = addLog(g, `🔧 ${tech.name} selesai menyambung Backbone Cut!`);
        } else if (tech.targetId) {
          const targetCust = g.customers.find((c) => c.id === tech.targetId);
          if (targetCust) {
            g = patch(g, targetCust.id, {
              status: 'active',
              attenuationDbm: Math.min(-14.5, healthy() + (g.oltLevel ?? 0) * 0.8),
              lanCableReady: true,
              isRogueOnt: false,
              isolatedOnOdp: false,
              faultDistanceMeters: undefined,
            });
            g = addLog(g, `🛠️ ${tech.name} selesai memperbaiki gangguan di ${targetCust.name}!`);
          }
        }
        return {
          ...tech,
          phase: 'returning' as const,
          targetId: null,
          progress: 0,
        };
      }

      return {
        ...tech,
        progress: repairProg,
      };
    });

    g = { ...g, technicians: updatedTechs };
  }

  return g;
}

async function api<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
  const call = apiFetch as unknown as (u: string, o: RequestInit) => Promise<unknown>;
  let res = await call(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res instanceof Response) {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    res = await res.json();
  }
  const wrapped = res as { data?: unknown };
  return (wrapped?.data ?? res) as T;
}

export interface JuraganIspGameProps {
  portalCoins?: number;
  onBack?: () => void;
  onCoinsEarned?: (coins: number) => void;
}

const CARD =
  'rounded-2xl border-2 border-[#0B1E22] bg-white text-[#0B1E22] shadow-[0_3px_0_#0B1E22]';
const PILL =
  'rounded-full border-2 border-[#0B1E22] bg-white text-[#0B1E22] shadow-[0_3px_0_#0B1E22] active:translate-y-0.5 active:shadow-[0_1px_0_#0B1E22]';
const CTA_BASE =
  'w-full rounded-2xl border-2 border-[#0B1E22] py-3.5 text-sm font-black uppercase tracking-wide shadow-[0_4px_0_#0B1E22] transition-transform active:translate-y-0.5 active:shadow-[0_1px_0_#0B1E22] disabled:opacity-45';

export function JuraganIspGame({ portalCoins, onBack, onCoinsEarned }: JuraganIspGameProps) {
  const [game, setGameState] = useState<Game>(() => buildInitialState());
  const setGame = useCallback((updater: Game | ((prev: Game) => Game)) => {
    setGameState((prev) => {
      const nextRaw = typeof updater === 'function' ? (updater as (p: Game) => Game)(prev) : updater;
      const stamped: Game = { ...nextRaw, updatedAt: Date.now() };
      if (stamped.company) {
        writeLocalEnvelope(LOCAL_KEY, stamped, stamped.updatedAt);
      }
      return stamped;
    });
  }, []);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [color, setColor] = useState('#64F7B8');
  const [speed, setSpeed] = useState(1);
  const [drawer, setDrawer] = useState<'tiket' | 'tiang' | 'toko' | 'log' | null>(null);
  const [shopTab, setShopTab] = useState<'material' | 'kru' | 'promo'>('material');
  const [inspectedOdpId, setInspectedOdpId] = useState<string | null>(null);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [poleId, setPoleId] = useState<string | null>(null);
  const [cabling, setCabling] = useState(false);
  const [cablingTargetMode, setCablingTargetMode] = useState<'primary' | 'reroute' | 'backup'>('primary');
  const [draft, setDraft] = useState<string[]>([]);
  const [sag, setSag] = useState(5.0);
  const [placingPole, setPlacingPole] = useState(false);
  const [draftPolePos, setDraftPolePos] = useState<XY | null>(null);
  const [returnToCablingAfterPole, setReturnToCablingAfterPole] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [splicingId, setSplicingId] = useState<string | null>(null);
  const [splicingBackbone, setSplicingBackbone] = useState(false);
  const [otdrTarget, setOtdrTarget] = useState<
    | { mode: 'backbone' }
    | { mode: 'customer'; customerId: string }
    | null
  >(null);
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [coinsDisplay, setCoinsDisplay] = useState<number>(portalCoins ?? 0);
  const [diamondsDisplay, setDiamondsDisplay] = useState<number>(0);
  const [expansionTab, setExpansionTab] = useState<'wallet' | 'noc' | 'b2b' | 'wireless' | null>(null);
  const rewarding = useRef(false);
  const didInitialLoadRef = useRef(false);
  const { autoSaveStatus, forceSaveNow, markSyncedTimestamp } = useJuraganAutoSave<Game>({
    slug: SLUG,
    localKey: LOCAL_KEY,
    gameState: game,
    loading,
    debounceMs: 20000,
  });
  const sessionRef = useRef<{ sessionId: string; nonce: string } | null>(null);

  const initSession = useCallback(async () => {
    try {
      const s = await api<{
        sessionId?: string;
        id?: string;
        nonce?: string;
        session?: { id?: string; nonce?: string };
      }>('/api/games/start', 'POST', { gameSlug: SLUG });
      const sessionId = s?.sessionId ?? s?.session?.id ?? s?.id;
      const nonce = s?.nonce ?? s?.session?.nonce;
      if (sessionId && nonce) sessionRef.current = { sessionId, nonce };
    } catch {
      /* mode tamu/offline */
    }
  }, []);

  useEffect(() => {
    void initSession();
  }, [initSession]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem('nalarplay_persist_game', SLUG);
    const url = new URL(window.location.href);
    if (url.searchParams.get('game') !== SLUG) {
      url.searchParams.set('game', SLUG);
      window.history.replaceState({}, '', url.toString());
    }
  }, []);

  useEffect(() => {
    if (typeof portalCoins === 'number') setCoinsDisplay(portalCoins);
  }, [portalCoins]);

  useEffect(() => {
    if (didInitialLoadRef.current) return;
    didInitialLoadRef.current = true;
    let alive = true;
    (async () => {
      let cloudSaved: Partial<Game> | undefined;
      let cloudUpdatedAt = 0;
      try {
        const r = await api<{ saveData?: Game; state?: Game; updatedAt?: number }>(SAVE_URL);
        cloudSaved = r?.saveData ?? r?.state;
        cloudUpdatedAt = Number(cloudSaved?.updatedAt ?? r?.updatedAt ?? 0);
      } catch {
        /* mode tamu/offline */
      }

      const localEnv = readLocalEnvelope<Partial<Game>>(LOCAL_KEY);
      const localSaved = localEnv?.state;
      const localUpdatedAt = Number(localEnv?.updatedAt ?? localSaved?.updatedAt ?? 0);

      if (!alive) return;

      const useLocal =
        Boolean(localSaved?.company) && (!cloudSaved?.company || localUpdatedAt > cloudUpdatedAt);
      const chosen = useLocal ? localSaved : cloudSaved;

      if (chosen?.company) {
        const normalized = normalize(chosen);
        setGameState(normalized);
        if (useLocal) {
          void forceSaveNow();
        } else {
          markSyncedTimestamp(cloudUpdatedAt || Date.now());
        }
      }
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [forceSaveNow, markSyncedTimestamp]);

  useEffect(() => {
    if (loading || !game.company || !speed || jobId || splicingId || splicingBackbone) return;
    const timer = setInterval(() => setGame(tick), 3000 / speed);
    return () => clearInterval(timer);
  }, [loading, game.company, speed, jobId, splicingId, splicingBackbone]);

  const regionPoles = useMemo(
    () => game.poles.filter((p) => (p.regionId ?? 'kota_utama') === game.activeRegion),
    [game.poles, game.activeRegion],
  );

  const regionCustomers = useMemo(
    () => game.customers.filter((c) => (c.regionId ?? 'kota_utama') === game.activeRegion),
    [game.customers, game.activeRegion],
  );

  const portUsageMap = useMemo(() => {
    const counts = new Map<string, number>();
    regionCustomers.forEach((c) => {
      const mainFirst = c.cablePathPoleIds?.[0];
      if (mainFirst) counts.set(mainFirst, (counts.get(mainFirst) ?? 0) + 1);
      const backupFirst = c.backupCablePathPoleIds?.[0];
      if (backupFirst) counts.set(backupFirst, (counts.get(backupFirst) ?? 0) + 1);
    });
    return counts;
  }, [regionCustomers]);

  useEffect(() => {
    if (!regionCustomers.length) return;
    if (!customerId || !regionCustomers.some((c) => c.id === customerId)) {
      const nextTarget =
        regionCustomers.find((c) => c.status !== 'active') ?? regionCustomers[0];
      setCustomerId(nextTarget.id);
    }
  }, [regionCustomers, customerId]);

  const claimReward = useCallback(
    async (coins: number, score: number) => {
      if (rewarding.current) return;
      rewarding.current = true;
      try {
        if (!sessionRef.current) await initSession();
        const activeSession = sessionRef.current;
        if (!activeSession) throw new Error('Sesi belum aktif');
        const r = await api<{ coins?: number; coinsAwarded?: number; wallet?: { coins?: number } }>(
          '/api/games/reward',
          'POST',
          {
            gameSlug: SLUG,
            sessionId: activeSession.sessionId,
            nonce: activeSession.nonce,
            score: Math.round(score),
            coins,
          },
        );
        sessionRef.current = null;
        void initSession();
        const got = r?.coinsAwarded ?? r?.coins ?? coins;
        if (typeof r?.wallet?.coins === 'number') {
          setCoinsDisplay(r.wallet.coins);
        } else if (got > 0) {
          setCoinsDisplay((prev) => prev + got);
        }
        if (got > 0) {
          onCoinsEarned?.(got);
          setNotice(`+${got} Koin NalarPlay masuk dompet!`);
        }
      } catch {
        setNotice('Pekerjaan selesai! Login akun NalarPlay untuk klaim koin.');
      } finally {
        rewarding.current = false;
      }
    },
    [initSession, onCoinsEarned],
  );

  const estimateCable = useCallback(
    (c: Customer, poleIds: string[]) => {
      if (!poleIds.length) return { meters: 0, clamps: 0, totalFromNoc: 0 };
      const points = [
        pos(NOC_COORDINATES as unknown as Positioned),
        ...poleIds.map((id) => pos(regionPoles.find((p) => p.id === id) ?? { x: 0, z: 0 })),
        pos(c),
      ];
      const meters = Math.max(
        15,
        Math.ceil(points.slice(2).reduce((sum, p, i) => sum + distance(points[i + 1], p), 0)),
      );
      return {
        meters,
        clamps: poleIds.length + 1,
        totalFromNoc: meters + distance(points[0], points[1]),
      };
    },
    [regionPoles],
  );

  const streets = useMemo(
    () =>
      getStreetAxes([
        NOC_COORDINATES,
        ...regionPoles.map(pos),
        ...regionCustomers.map(pos),
      ]),
    [regionPoles, regionCustomers],
  );

  const checkRouteTidy = useCallback(
    (c: Customer, poleIds: string[]) => {
      if (!poleIds.length) {
        return { tidy: false, crossesRoad: false, tooFar: false, reason: 'Belum ada tiang dipilih' };
      }
      const lastPole = regionPoles.find((p) => p.id === poleIds[poleIds.length - 1]);
      if (!lastPole) {
        return { tidy: false, crossesRoad: false, tooFar: false, reason: 'Tiang tidak ditemukan' };
      }
      const crossesRoad = segmentCrossesStreet(pos(lastPole), pos(c), streets);
      const dropSpanUnits = Math.hypot(pos(lastPole).x - pos(c).x, pos(lastPole).z - pos(c).z);
      const tooFar = dropSpanUnits > 14.5;
      if (crossesRoad) {
        return {
          tidy: false,
          crossesRoad: true,
          tooFar,
          reason: 'Melintang di atas jalan raya! Gantung ke tiang di sisi jalan rumah.',
        };
      }
      if (tooFar) {
        return {
          tidy: false,
          crossesRoad: false,
          tooFar: true,
          reason: 'Bentangan terlalu jauh! Gantungkan dulu di tiang terdekat rumah.',
        };
      }
      return { tidy: true, crossesRoad: false, tooFar: false, reason: 'Rapi digantung di tiang ✓' };
    },
    [regionPoles, streets],
  );

  const buildAutoTidyPath = useCallback(
    (c: Customer, excludeOdpId?: string): string[] => {
      const unlocked = regionPoles.filter((p) => p.unlocked);
      if (!unlocked.length) return [];
      const cPos = pos(c);
      const sameSide = unlocked.filter((p) => !segmentCrossesStreet(pos(p), cPos, streets));
      const pool = sameSide.length ? sameSide : unlocked;
      const nearest = pool.reduce((best, p) => {
        const dP = Math.hypot(pos(p).x - cPos.x, pos(p).z - cPos.z);
        const dB = Math.hypot(pos(best).x - cPos.x, pos(best).z - cPos.z);
        return dP < dB ? p : best;
      });

      const byId = new Map(unlocked.map((p) => [p.id, p]));
      const chain: string[] = [nearest.id];
      let cur: Pole | undefined = nearest;
      const visited = new Set<string>([nearest.id]);
      while (cur && !cur.hasOdp && cur.connectedFromPoleId) {
        const parentPole = byId.get(cur.connectedFromPoleId);
        if (!parentPole || visited.has(parentPole.id)) break;
        visited.add(parentPole.id);
        chain.unshift(parentPole.id);
        cur = parentPole;
      }

      if (excludeOdpId && chain[0] === excludeOdpId) {
        const altOdp = unlocked.find((p) => p.hasOdp && p.id !== excludeOdpId);
        if (altOdp) chain.unshift(altOdp.id);
      }
      return chain;
    },
    [regionPoles, streets],
  );

  const companyDomain = useMemo(() => {
    const raw = game.company?.companyName ?? 'juraganisp';
    return `${raw.toLowerCase().replace(/[^a-z0-9]/g, '') || 'juraganisp'}.net`;
  }, [game.company?.companyName]);

  const job = game.customers.find((c) => c.id === jobId) ?? null;

  const lanTask = useMemo((): LanCrimpingTask | null => {
    if (!job) return null;
    const shuffled = (shuffleWiresForMinigame as unknown as () => unknown)();
    const wireOrder = Array.isArray(shuffled) && shuffled.length === 8 ? shuffled : [];
    const purpose: LanCrimpingTask['purpose'] =
      job.status === 'upsell_pending'
        ? 'router_lantai_2'
        : job.status === 'outage_device'
          ? 'perbaikan_tikus'
          : 'pc_gaming';

    return {
      customerId: job.id,
      customerName: job.name,
      purpose,
      cableLengthMeters: job.status === 'upsell_pending' ? 15 : 10,
      currentStep: 'strip',
      stripScore: 0,
      wireOrder,
      trimAligned: false,
      crimped: false,
      testerPassed: false,
      failedConnectorsCount: 0,
    };
  }, [job]);

  const mikrotikTask = useMemo((): MikrotikConfigTask | null => {
    if (!job) return null;
    const plan = planOf(job);
    const speedMbps = plan?.speedMbps ?? 30;
    const isSecond = job.status === 'upsell_pending';
    const mainChannel: 1 | 6 | 11 = job.mainWifiChannel ?? 6;
    const cleanId = job.id.toLowerCase().replace(/[^a-z0-9]/g, '') || 'pelanggan';

    return {
      customerId: job.id,
      customerName: job.name,
      planId: (job.planId ?? plan?.id ?? 'family_30') as SubscriptionPlanId,
      isSecondRouter: isSecond,
      existingMainChannel: mainChannel,
      expectedPppoeUser: job.pppoeUser ?? `${cleanId}@${companyDomain}`,
      expectedPppoePass: job.pppoePass ?? 'juragan123',
      expectedLimitMbps: speedMbps,
      pppoeUser: '',
      pppoePass: '',
      queueLimitMbps: 0,
      routerMode: isSecond ? 'ap_bridge' : 'pppoe_router',
      wifiChannel: isSecond ? (mainChannel === 1 ? 6 : 1) : mainChannel,
      ssidName: isSecond ? `${job.name}-Lt2` : `${job.name}-WiFi`,
    };
  }, [job, companyDomain]);

  if (loading) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-[#5EA7C4] text-[#0B1E22]">
        <div className={`${CARD} px-6 py-4 text-sm font-extrabold`}>Memuat Jaringan 3D…</div>
      </div>
    );
  }

  if (!game.company) {
    return (
      <div className="fixed inset-0 overflow-y-auto bg-gradient-to-b from-[#6AB4D1] to-[#4E96B5] p-5 text-[#0B1E22]">
        <div className="mx-auto flex min-h-full max-w-[460px] flex-col justify-center gap-4">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className={`${PILL} flex w-fit items-center gap-1.5 px-4 py-2 text-xs font-extrabold`}
            >
              <ArrowLeft size={15} /> Portal
            </button>
          )}

          <div className={`${CARD} space-y-5 p-6`}>
            <div className="flex items-center gap-3">
              <div
                className="flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[#0B1E22]"
                style={{ backgroundColor: color }}
              >
                <Wifi size={26} className="text-[#0B1E22]" />
              </div>
              <div>
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-teal-700">
                  Simulasi Bisnis Telekomunikasi
                </span>
                <h1 className="text-2xl font-black leading-tight">Juragan ISP 3D</h1>
              </div>
            </div>

            <label className="block text-xs font-extrabold uppercase tracking-wide text-slate-600">
              Nama Perusahaan ISP
              <input
                value={name}
                maxLength={24}
                placeholder="Contoh: Naditva Fiber"
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border-2 border-[#0B1E22] bg-slate-50 px-3.5 py-3 text-base font-bold text-[#0B1E22] outline-none focus:bg-white"
              />
            </label>

            <div>
              <span className="block text-xs font-extrabold uppercase tracking-wide text-slate-600">
                Warna Brand Ruko & Kabel
              </span>
              <div className="mt-2 flex gap-3">
                {['#64F7B8', '#38BDF8', '#FF9F1C', '#F472B6'].map((c) => (
                  <button
                    type="button"
                    key={c}
                    aria-label={`Warna ${c}`}
                    aria-pressed={color === c}
                    onClick={() => setColor(c)}
                    className={`h-10 w-10 rounded-full border-2 border-[#0B1E22] transition-transform ${
                      color === c ? 'scale-110 ring-4 ring-[#0B1E22]/25' : 'opacity-80'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <div className="rounded-xl border-2 border-[#0B1E22]/15 bg-slate-50 p-3 text-xs font-semibold text-slate-700">
              <div className="font-extrabold text-[#0B1E22]">
                Modal Awal: {rupiah(game.cash)}
              </div>
              <p className="mt-1">
                Stok Gudang: {game.inventory.dropcoreMeters}m dropcore •{' '}
                {game.inventory.sClampPcs} S-clamp • {game.inventory.ontUnits} ONT •{' '}
                {game.inventory.rj45Pcs} RJ45 • {game.inventory.routerUnits} Router
              </p>
            </div>

            <button
              type="button"
              className={`${CTA_BASE} bg-[#FF9F1C] text-[#0B1E22]`}
              disabled={name.trim().length < 3}
              onClick={() => {
                const trimmed = name.trim();
                const base = buildInitialState(trimmed, color);
                setGame({
                  ...base,
                  company: {
                    companyName: trimmed,
                    name: trimmed,
                    brandColor: color,
                    domain: `${trimmed.toLowerCase().replace(/[^a-z0-9]/g, '') || 'juraganisp'}.net`,
                  },
                });
              }}
            >
              Mulai Usaha ISP
            </button>
          </div>
        </div>
      </div>
    );
  }

  const save = async () => {
    setSaving(true);
    const ok = await forceSaveNow();
    setNotice(ok ? 'Progres tersimpan di cloud & perangkat!' : 'Tersimpan lokal (auto-sync saat online).');
    setSaving(false);
  };

  const finishCable = (c: Customer) => {
    if (!draft.length) {
      return setNotice('Ketuk tiang terbuka di peta 3D untuk menggantung kabel.');
    }
    if (sag < 4.5) {
      return setNotice('Tinggi kabel minimal 4,5 m agar aman dari truk!');
    }

    const sourcePole = regionPoles.find((p) => p.id === draft[0]);
    if (sourcePole?.hasOdp && cablingTargetMode === 'primary') {
      const used = portUsageMap.get(sourcePole.id) ?? 0;
      const cap = sourcePole.odpCapacity ?? 8;
      if (used >= cap) {
        return setNotice(
          `Port ${sourcePole.label ?? sourcePole.id} penuh (${used}/${cap})! Upgrade ODP 1:16 di menu Tiang.`,
        );
      }
    }

    const { meters, clamps, totalFromNoc } = estimateCable(c, draft);
    const routeCheck = checkRouteTidy(c, draft);
    const inv = game.inventory;

    if (cablingTargetMode === 'backup') {
      if (inv.dropcoreMeters < meters || inv.sClampPcs < clamps) {
        return setNotice(`Stok kurang untuk jalur backup: butuh ${meters}m dropcore & ${clamps} S-clamp.`);
      }
      setGame(
        addLog(
          patch(
            {
              ...game,
              reputation: clamp(game.reputation + 3),
              inventory: {
                ...inv,
                dropcoreMeters: inv.dropcoreMeters - meters,
                sClampPcs: inv.sClampPcs - clamps,
              },
            },
            c.id,
            {
              backupCablePathPoleIds: draft,
              slaUptime: 100,
            },
          ),
          `🛡️ Jalur backup B2B (${meters}m) terpasang untuk ${c.name}`,
        ),
      );
      setCabling(false);
      setDraft([]);
      setNotice(`Jalur backup B2B ${c.name} aktif! Kontrak kini anti-putus saat badai.`);
      return;
    }

    if (cablingTargetMode === 'reroute') {
      const prevIds = c.cablePathPoleIds ?? c.cablePath ?? [];
      const prevEst = estimateCable(c, prevIds);
      const extraMeters = Math.max(0, meters - prevEst.meters);
      const extraClamps = Math.max(1, clamps - prevEst.clamps);
      if (inv.dropcoreMeters < extraMeters || inv.sClampPcs < extraClamps) {
        return setNotice(
          `Stok kurang untuk merapikan: butuh +${extraMeters}m dropcore & ${extraClamps} S-clamp.`,
        );
      }
      const wasMessy = prevIds.length > 0 && !checkRouteTidy(c, prevIds).tidy;
      const repBonus = wasMessy && routeCheck.tidy ? 2 : 0;
      const penaltyDbm = routeCheck.tidy ? 0 : 4.5;
      setGame(
        addLog(
          patch(
            {
              ...game,
              reputation: clamp(game.reputation + repBonus),
              inventory: {
                ...inv,
                dropcoreMeters: inv.dropcoreMeters - extraMeters,
                sClampPcs: inv.sClampPcs - extraClamps,
              },
            },
            c.id,
            {
              cablePath: draft,
              cablePathPoleIds: draft,
              sagHeight: sag,
              cableSagHeight: sag,
              attenuationDbm:
              evaluateOpticalPowerBudget(
                totalFromNoc,
                (sourcePole?.odpCapacity ?? 8) >= 16 ? '1:16' : '1:8',
                game.oltLevel ?? 1,
                game.weather as WeatherType,
              ).rxDbm - penaltyDbm,
            },
          ),
          `Jalur kabel ${c.name} dirapikan melewati ${draft.length} tiang`,
        ),
      );
      setCabling(false);
      setDraft([]);
      setNotice(
        routeCheck.tidy
          ? `Kabel ${c.name} kini rapi digantung di tiang! ${repBonus ? '(+2% Reputasi)' : ''}`
          : `Jalur disimpan, tapi: ${routeCheck.reason}`,
      );
      return;
    }

    if (inv.dropcoreMeters < meters || inv.sClampPcs < clamps || inv.ontUnits < 1) {
      return setNotice(`Stok kurang: butuh ${meters}m dropcore, ${clamps} S-clamp, 1 ONT.`);
    }
    const penaltyDbm = routeCheck.tidy ? 0 : 4.5;
    setGame(
      addLog(
        patch(
          {
            ...game,
            inventory: {
              ...inv,
              dropcoreMeters: inv.dropcoreMeters - meters,
              sClampPcs: inv.sClampPcs - clamps,
              ontUnits: inv.ontUnits - 1,
            },
          },
          c.id,
          {
            status: 'opm_check',
            cablePath: draft,
            cablePathPoleIds: draft,
            sagHeight: sag,
            cableSagHeight: sag,
            attenuationDbm:
              evaluateOpticalPowerBudget(
                totalFromNoc,
                (sourcePole?.odpCapacity ?? 8) >= 16 ? '1:16' : '1:8',
                game.oltLevel ?? 1,
                game.weather as WeatherType,
              ).rxDbm - penaltyDbm,
            needsLanCrimping: true,
            lanCableReady: false,
          },
        ),
        `Kabel ${meters} m digantung di ${draft.length} tiang ke ${c.name}`,
      ),
    );
    setCabling(false);
    setDraft([]);
    setNotice(
      routeCheck.tidy
        ? 'Kabel terpasang rapi di tiang! Periksa redaman OPM di kartu bawah.'
        : 'Kabel terpasang, namun melintang jalan (redaman tinggi). Bisa dirapikan kapan saja!',
    );
  };

  const selectCustomer = (id: string) => {
    const c = regionCustomers.find((x) => x.id === id);
    if (cabling && c && id === customerId) return finishCable(c);
    setCustomerId(id);
    setCabling(false);
    setDraft([]);
    setDrawer(null);
  };

  const selectPole = (id: string) => {
    setPoleId(id);
    const p = regionPoles.find((x) => x.id === id);
    if (!cabling) {
      if (p) {
        if (p.unlocked && p.hasOdp) {
          setInspectedOdpId(p.id);
          setDrawer('tiang');
          return;
        }
        setNotice(`${p.label ?? p.name ?? p.id} • ${p.unlocked ? 'Tiang Transit Terbuka' : 'Terkunci'}`);
      }
      return;
    }
    if (!p?.unlocked) return setNotice('Tiang ini terkunci. Buka dulu di menu Tiang.');
    if (draft.includes(id)) {
      setDraft(draft.filter((x) => x !== id));
    } else {
      setDraft([...draft, id]);
    }
  };

  const checkOpm = (c: Customer) => {
    const dbm = c.attenuationDbm ?? -28;
    if (dbm < -24.5) return setNotice('Redaman masih buruk. Lakukan Fusion Splicing dulu.');
    setGame(
      patch(
        game,
        c.id,
        c.status === 'outage_cable'
          ? { status: 'active', faultDistanceMeters: undefined }
          : { status: 'mikrotik_setup' },
      ),
    );
    if (c.status === 'outage_cable') void claimReward(15, game.reputation);
  };

  const startJob = (c: Customer) => {
    if (
      c.status === 'upsell_pending' &&
      (game.inventory.routerUnits < 1 || game.inventory.lanCableMeters < 10)
    ) {
      return setNotice('Butuh 1 router dan 10 m kabel LAN dari Toko.');
    }
    if (c.isRogueOnt && game.inventory.ontUnits < 1) {
      return setNotice('Butuh 1 unit Modem ONT baru dari Toko untuk mengganti Rogue ONT!');
    }
    setJobId(c.id);
  };

  const splicingCustomer = game.customers.find((c) => c.id === splicingId) ?? null;

  const finishJob = () => {
    if (!job) return;
    const upsell = job.status === 'upsell_pending';
    const install = job.status === 'mikrotik_setup';
    const wasRogue = Boolean(job.isRogueOnt);
    const freePromo = game.marketing.freeInstallDaysLeft > 0;
    const rawFee = install ? planOf(job)?.installFee ?? 250000 : upsell ? 350000 : 0;
    const fee = install && freePromo ? 0 : rawFee;
    const inv = game.inventory;
    setGame(
      addLog(
        patch(
          {
            ...game,
            cash: game.cash + fee,
            reputation: clamp(game.reputation + (freePromo ? 5 : 3)),
            marketing: {
              ...game.marketing,
              rivalSharePct: Math.max(5, game.marketing.rivalSharePct - 2),
            },
            inventory: {
              ...inv,
              routerUnits: upsell ? inv.routerUnits - 1 : inv.routerUnits,
              lanCableMeters: upsell ? inv.lanCableMeters - 10 : inv.lanCableMeters,
              ontUnits: wasRogue ? Math.max(0, inv.ontUnits - 1) : inv.ontUnits,
            },
          },
          job.id,
          {
            status: 'active',
            satisfaction: 94,
            lanCableReady: true,
            isRogueOnt: false,
            isolatedOnOdp: false,
            hasSecondRouter: upsell || job.hasSecondRouter,
          },
        ),
        `${job.name} online${fee ? `, ${rupiah(fee)} masuk kas` : wasRogue ? ' (ONT baru terpasang)' : ''}`,
      ),
    );
    setJobId(null);
    playCashRegister();
    void claimReward(job.isDedicatedB2B ? 45 : install ? 25 : upsell ? 20 : 10, game.reputation + 3);
  };

  const buy = (item: Item) => {
    if (game.cash < item.price) return setNotice('Kas tidak cukup.');
    const key = `${item.id} ${item.name}`.toLowerCase();
    const next: Game = {
      ...game,
      cash: game.cash - item.price,
      inventory: { ...game.inventory },
    };
    const add = (k: keyof Inventory, fallback: number) => {
      next.inventory[k] += item.quantity ?? fallback;
    };

    if (/upstream|bandwidth/.test(key)) next.upstreamMbps += item.quantity ?? 250;
    else if (/olt/.test(key)) {
      const curOlt = next.oltLevel ?? 0;
      if (curOlt >= 4) return setNotice('Modul OLT Laser sudah level maksimal (Lv.4).');
      next.oltLevel = curOlt + 1;
    } else if (/ups|petir/.test(key)) {
      const curUps = next.upsBackupLevel ?? 0;
      if (curUps >= 3) return setNotice('Baterai UPS & Anti-Petir NOC sudah level maksimal (Lv.3).');
      next.upsBackupLevel = curUps + 1;
    } else if (/dropcore/.test(key)) add('dropcoreMeters', 250);
    else if (/clamp/.test(key)) add('sClampPcs', 20);
    else if (/\b(ont|onu)\b/.test(key.replace(/[_-]/g, ' '))) add('ontUnits', 2);
    else if (/rj45|konektor|connector/.test(key)) add('rj45Pcs', 20);
    else if (/router/.test(key)) add('routerUnits', 2);
    else if (/lan|utp/.test(key)) add('lanCableMeters', 100);
    else return setNotice('Barang ini belum dikenali sistem stok.');

    playCashRegister();
    setGame(addLog(next, `Beli ${item.name}`));
    setNotice(`Berhasil membeli ${item.name}`);
  };

  const hireTechnician = (role: TechnicianRole) => {
    const spec = TECHNICIAN_SPECS[role];
    if (game.technicians.some((t) => t.role === role)) {
      return setNotice(`${spec.title} sudah bergabung di timmu.`);
    }
    if (game.cash < spec.hireCost) {
      return setNotice(`Kas tidak cukup (butuh ${rupiah(spec.hireCost)}).`);
    }
    const newTech: TechnicianUnit = {
      id: `tech-${role}-${Date.now()}`,
      name: spec.defaultName,
      role,
      hiredDay: game.day,
    };
    setGame(
      addLog(
        {
          ...game,
          cash: game.cash - spec.hireCost,
          technicians: [...game.technicians, newTech],
          hasTechnician: true,
        },
        `👷 Merekrut ${spec.defaultName} (${spec.title})`,
      ),
    );
    setNotice(`${spec.defaultName} siap berpatroli di peta 3D!`);
  };

  const upgradeFleet = () => {
    if (game.fleetTier === 'pickup') return;
    if (game.cash < FLEET_PICKUP_COST) {
      return setNotice(`Kas tidak cukup (butuh ${rupiah(FLEET_PICKUP_COST)}).`);
    }
    setGame(
      addLog(
        {
          ...game,
          cash: game.cash - FLEET_PICKUP_COST,
          fleetTier: 'pickup',
        },
        '🚚 Armada lapangan di-upgrade ke Mobil Pick-Up Tangga Hidrolik!',
      ),
    );
    setNotice('Armada Pick-Up Tangga aktif! Kecepatan perbaikan naik 1.8x.');
  };

  const isolateRoguePort = (cust: Customer) => {
    setGame(
      addLog(
        patch(game, cust.id, { isolatedOnOdp: true }),
        `🔌 Port ODP ${cust.name} di-isolate! Pelanggan lain di ODP kembali online.`,
      ),
    );
    setNotice(`Port ${cust.name} diputus sementara. Lanjut ganti ONT di rumahnya!`);
  };

  const pitchAddonToCustomer = (c: Customer, addonId: CustomerAddonId) => {
    const spec = ADDON_SPECS[addonId];
    if ((c.addons ?? []).includes(addonId)) return;
    if (spec.requiresRouter && game.inventory.routerUnits < 1) {
      return setNotice('Butuh 1 unit Router Wi-Fi di gudang untuk memasang Mesh & CCTV.');
    }

    const segmentBoost =
      addonId === 'static_ip'
        ? ['kafe_ruko', 'kos_kosan', 'villa_hotel', 'tower_bts', 'gamer_50'].includes(c.segment ?? '')
          ? 0.25
          : -0.1
        : ['rumah_tingkat', 'villa_hotel', 'kafe_ruko', 'kos_kosan'].includes(c.segment ?? '')
          ? 0.22
          : 0;
    const chance = Math.min(0.95, Math.max(0.25, game.reputation / 100 + segmentBoost));

    if (Math.random() > chance) {
      setNotice(`${c.name} belum berminat ${spec.name} saat ini (naikkan reputasi ISP!).`);
      return;
    }

    setGame(
      addLog(
        patch(
          {
            ...game,
            reputation: clamp(game.reputation + 2),
            inventory: spec.requiresRouter
              ? { ...game.inventory, routerUnits: game.inventory.routerUnits - 1 }
              : game.inventory,
          },
          c.id,
          {
            addons: [...(c.addons ?? []), addonId],
            satisfaction: clamp((c.satisfaction ?? 88) + 4),
          },
        ),
        `💼 Upsell Sukses: ${c.name} berlangganan ${spec.name} (+${rupiah(spec.weeklyPrice)}/mgg)!`,
      ),
    );
    setNotice(`Deal! ${c.name} ambil ${spec.name} (+${rupiahShort(spec.weeklyPrice)}/mgg)`);
  };

  const activateBgpBackup = () => {
    if (!game.bgpDegraded || game.bgpBackupActive) return;
    if (game.cash < BGP_BACKUP_COST) {
      return setNotice(`Kas tidak cukup (butuh ${rupiah(BGP_BACKUP_COST)}).`);
    }
    setGame(
      addLog(
        {
          ...game,
          cash: game.cash - BGP_BACKUP_COST,
          bgpBackupActive: true,
        },
        '🌐 Failover BGP ke Backup OpenIXP aktif! Latency kembali normal.',
      ),
    );
    setNotice('Trafik dialihkan ke Backup OpenIXP! Ping kembali stabil.');
  };

  const runMarketingCampaign = (type: 'banner' | 'free_install' | 'speed_boost') => {
    if (type === 'banner') {
      const cost = 200000;
      if (game.cash < cost) return setNotice('Kas tidak cukup (butuh Rp 200.000).');
      const prospect = generateDynamicProspect(
        game.customers as unknown as CustomerHouse[],
        regionPoles as unknown as PoleNode[],
        game.activeRegion,
        game.day + game.customers.length + 1,
      );
      if (!prospect) return setNotice('Area sekitar tiang sudah penuh! Tanam tiang baru dulu.');
      setGame(
        addLog(
          {
            ...game,
            cash: game.cash - cost,
            customers: [...game.customers, prospect as unknown as Customer],
            marketing: {
              ...game.marketing,
              rivalSharePct: Math.max(5, game.marketing.rivalSharePct - 2),
            },
          },
          `📣 Banner Area: Prospek baru ${prospect.name} mendaftar!`,
        ),
      );
      setCustomerId(prospect.id);
      setDrawer(null);
      setNotice(`Calon pelanggan baru "${prospect.name}" muncul di peta!`);
      return;
    }

    if (type === 'free_install') {
      const cost = 450000;
      if (game.cash < cost) return setNotice('Kas tidak cukup (butuh Rp 450.000).');
      setGame(
        addLog(
          {
            ...game,
            cash: game.cash - cost,
            marketing: {
              ...game.marketing,
              freeInstallDaysLeft: 3,
              rivalSharePct: Math.max(5, game.marketing.rivalSharePct - 5),
            },
          },
          '🎁 Promo Gratis Biaya Pasang aktif 3 hari! Reputasi & prospek melonjak.',
        ),
      );
      setNotice('Promo Gratis Biaya Pasang aktif selama 3 hari!');
      return;
    }

    const cost = 600000;
    if (game.cash < cost) return setNotice('Kas tidak cukup (butuh Rp 600.000).');
    setGame(
      addLog(
        {
          ...game,
          cash: game.cash - cost,
          reputation: clamp(game.reputation + 5),
          customers: game.customers.map((c) =>
            c.status === 'active' ? { ...c, satisfaction: clamp((c.satisfaction ?? 85) + 8) } : c,
          ),
          marketing: {
            ...game.marketing,
            speedBoostDaysLeft: 3,
            rivalSharePct: Math.max(5, game.marketing.rivalSharePct - 8),
          },
        },
        '🚀 Promo Speed Boost & Loyalty aktif! Pangsa kompetitor turun 8%.',
      ),
    );
    setNotice('Promo Speed Boost aktif! Kepuasan pelanggan naik & kompetitor tertekan.');
  };

  const unlockPole = (p: Pole) => {
    const cost = p.unlockCost ?? 300000;
    if (game.cash < cost) return setNotice('Kas tidak cukup.');
    setGame(
      addLog(
        {
          ...game,
          cash: game.cash - cost,
          poles: game.poles.map((x) =>
            x.id === p.id ? { ...x, isUnlocked: true, unlocked: true } : x,
          ),
        },
        `Membuka ${p.label ?? p.name ?? p.id}`,
      ),
    );
    setNotice(`${p.label ?? p.name ?? p.id} terbuka!`);
  };

  const buyoutPoleOwnership = (p: Pole) => {
    if (p.poleType === 'mandiri') return;
    if (game.cash < POLE_BUYOUT_COST) return setNotice(`Kas tidak cukup (butuh ${rupiah(POLE_BUYOUT_COST)}).`);
    setGame(
      addLog(
        {
          ...game,
          cash: game.cash - POLE_BUYOUT_COST,
          poles: game.poles.map((x) => (x.id === p.id ? { ...x, poleType: 'mandiri' } : x)),
        },
        `Ganti ${p.label ?? p.id} ke Tiang Besi Mandiri (Bebas Sewa Mingguan)`,
      ),
    );
    setNotice('Tiang kini menjadi milik mandiri & bebas biaya sewa mingguan!');
  };

  const HDPE_CONVERSION_COST = 450000;
  const convertPoleToHdpe = (p: Pole) => {
    if (p.poleType === 'ducting_hdpe') return;
    if (!game.expansion.hdpePermitUnlocked) {
      return setNotice('Buka Izin Galian Ducting HDPE di menu Ekspansi terlebih dahulu.');
    }
    const hdpeStock = game.inventory.hdpePipeMeters ?? 0;
    const hasPipeStock = hdpeStock >= 40;
    const effectiveCost = hasPipeStock ? HDPE_CONVERSION_COST - 150000 : HDPE_CONVERSION_COST;
    if (game.cash < effectiveCost) {
      return setNotice(`Kas tidak cukup (butuh ${rupiah(effectiveCost)}).`);
    }
    setGame(
      addLog(
        {
          ...game,
          cash: game.cash - effectiveCost,
          inventory: hasPipeStock
            ? { ...game.inventory, hdpePipeMeters: hdpeStock - 40 }
            : game.inventory,
          poles: game.poles.map((x) =>
            x.id === p.id ? { ...x, poleType: 'ducting_hdpe' } : x,
          ),
          customers: game.customers.map((c) =>
            c.cablePathPoleIds?.includes(p.id) ? { ...c, isUnderground: true } : c,
          ),
        },
        `🚧 Bangun Handhole & Tanam Kabel HDPE di ${p.label ?? p.id}${hasPipeStock ? ' (-40m stok pipa)' : ''}`,
      ),
    );
    setNotice('Handhole & ducting HDPE aktif! Jalur kebal cuaca/truk (hanya risiko galian proyek).');
  };

  const upgradeOdpCapacity = (p: Pole) => {
    if (game.cash < ODP_UPGRADE_COST) return setNotice('Kas tidak cukup (butuh Rp 400.000).');
    setGame(
      addLog(
        {
          ...game,
          cash: game.cash - ODP_UPGRADE_COST,
          poles: game.poles.map((x) => (x.id === p.id ? { ...x, odpCapacity: 16 } : x)),
        },
        `Upgrade Splitter ${p.label ?? p.id} menjadi 1:16 Port`,
      ),
    );
    setNotice('ODP berhasil di-upgrade ke 16 port!');
  };

  const findSmartInitialPolePos = (nearCustomer?: Customer | null): XY => {
    const anchor = nearCustomer ? pos(nearCustomer) : { x: 0, z: -14 };
    const offsets: XY[] = [
      { x: 0, z: 6 },
      { x: 0, z: -6 },
      { x: -6, z: 0 },
      { x: 6, z: 0 },
      { x: -5, z: 5 },
      { x: 5, z: 5 },
      { x: -5, z: -5 },
      { x: 5, z: -5 },
    ];
    for (const off of offsets) {
      const cand = {
        x: Math.max(-38, Math.min(38, Math.round(anchor.x + off.x))),
        z: Math.max(-34, Math.min(30, Math.round(anchor.z + off.z))),
      };
      if (
        validatePolePlacement(
          cand,
          regionPoles as unknown as PoleNode[],
          regionCustomers as unknown as CustomerHouse[],
          streets,
        ).valid
      ) {
        return cand;
      }
    }
    return { x: 0, z: -16 };
  };

  const buildNewPole = (fromCabling = false) => {
    if (game.cash < NEW_POLE_COST) return setNotice('Kas tidak cukup (butuh Rp 550.000).');
    setDrawer(null);
    setCabling(false);
    setReturnToCablingAfterPole(fromCabling);
    setDraftPolePos(findSmartInitialPolePos(fromCabling ? selectedCustomer : null));
    setPlacingPole(true);
    setNotice('Ketuk titik tanah di peta 3D untuk memilih lokasi tiang mandiri baru.');
  };

  const confirmBuildNewPole = () => {
    if (!draftPolePos) return;
    if (game.cash < NEW_POLE_COST) return setNotice('Kas tidak cukup (butuh Rp 550.000).');
    const check = validatePolePlacement(
      draftPolePos,
      regionPoles as unknown as PoleNode[],
      regionCustomers as unknown as CustomerHouse[],
      streets,
    );
    if (!check.valid) return setNotice(check.reason);

    const idx = regionPoles.length + 1;
    const unlocked = regionPoles.filter((p) => p.unlocked);
    const nearest = unlocked.length
      ? unlocked.reduce((best, p) => {
          const dP = Math.hypot(pos(p).x - draftPolePos.x, pos(p).z - draftPolePos.z);
          const dB = Math.hypot(pos(best).x - draftPolePos.x, pos(best).z - draftPolePos.z);
          return dP < dB ? p : best;
        })
      : regionPoles[0];

    const newPole: Pole = {
      id: `pole-ext-${Date.now()}`,
      label: `Tiang Mandiri #${idx} (ODP)`,
      regionId: game.activeRegion,
      poleType: 'mandiri',
      x: draftPolePos.x,
      z: draftPolePos.z,
      hasOdp: true,
      odpCapacity: 8,
      usedPorts: 0,
      connectedFromPoleId: nearest?.id ?? null,
      unlocked: true,
      isUnlocked: true,
      unlockCost: 0,
    };

    setGame(
      addLog(
        {
          ...game,
          cash: game.cash - NEW_POLE_COST,
          poles: [...game.poles, newPole],
        },
        `Menanam ${newPole.label} di titik (${draftPolePos.x}, ${draftPolePos.z})`,
      ),
    );
    setPoleId(newPole.id);
    setPlacingPole(false);
    setDraftPolePos(null);

    if (returnToCablingAfterPole && selectedCustomer) {
      setReturnToCablingAfterPole(false);
      setCabling(true);
      setDraft((prev) => (prev.includes(newPole.id) ? prev : [...prev, newPole.id]));
      setNotice(`${newPole.label} berdiri & otomatis ditambahkan ke jalur kabel!`);
    } else {
      setNotice(`${newPole.label} berhasil ditanam di lokasi pilihanmu!`);
    }
  };

  const unlockOrSwitchVillaBranch = () => {
    if (!game.villaBranchUnlocked) {
      if (game.cash < VILLA_UNLOCK_COST) {
        return setNotice(`Butuh kas ${rupiah(VILLA_UNLOCK_COST)} untuk buka Cabang Kawasan Villa.`);
      }
      setGame(
        addLog(
          {
            ...game,
            cash: game.cash - VILLA_UNLOCK_COST,
            villaBranchUnlocked: true,
            activeRegion: 'kawasan_villa',
            poles: [...game.poles, ...(VILLA_INITIAL_POLES as unknown as Pole[])],
            customers: [...game.customers, ...(VILLA_INITIAL_CUSTOMERS as unknown as Customer[])],
          },
          '🏝️ Cabang Wilayah 2: Kawasan Villa & Hotel resmi dibuka!',
        ),
      );
      setCabling(false);
      setDraft([]);
      setNotice('Selamat! Cabang Kawasan Villa & Kontrak Dedicated B2B terbuka!');
      return;
    }

    const nextRegion: RegionId =
      game.activeRegion === 'kota_utama' ? 'kawasan_villa' : 'kota_utama';
    setGame({ ...game, activeRegion: nextRegion });
    setCabling(false);
    setDraft([]);
    setNotice(
      nextRegion === 'kawasan_villa'
        ? 'Berpindah ke Wilayah 2: Kawasan Villa & B2B'
        : 'Berpindah ke Wilayah 1: Pusat Kota',
    );
  };

  const perf = performanceOf(game);
  const WeatherIcon =
    game.weather === 'cerah' ? Sun : game.weather === 'mendung' ? Cloud : CloudLightning;

  const sortedCustomers = [...regionCustomers].sort(
    (a, b) => Number(b.status !== 'active') - Number(a.status !== 'active'),
  );
  const selectedCustomer =
    regionCustomers.find((c) => c.id === customerId) ?? sortedCustomers[0] ?? null;

  const pendingCount = regionCustomers.filter((c) => c.status !== 'active').length;
  const unlockedPolesCount = regionPoles.filter((p) => p.unlocked).length;

  const retailWeeklyIncome = game.customers
    .filter((c) => c.status === 'active' && !c.isolatedOnOdp)
    .reduce((sum, c) => sum + customerWeeklyRevenue(c), 0);
  const b2bWeeklyIncome = processB2BWeeklyPayouts(
    game.expansion.b2bContracts,
    !game.backboneCut && !game.expansion.ddosAttack?.active,
    game.expansion.vipNocPassDaysLeft > 0,
  ).netIncome;
  const weeklyIncome = retailWeeklyIncome + b2bWeeklyIncome;
  const rentedPolesCount = game.poles.filter(
    (p) => p.unlocked && p.poleType !== 'mandiri' && p.poleType !== 'ducting_hdpe',
  ).length;
  const weeklyPoleRent = rentedPolesCount * POLE_RENT_WEEKLY;
  const weeklySalary = game.technicians.reduce(
    (sum, t) => sum + (TECHNICIAN_SPECS[t.role]?.weeklySalary ?? 200000),
    0,
  );
  const cacheSavingsRatio = calculateCacheSavingsRatio(
    game.expansion.hasGoogleGlobalCache,
    game.expansion.hasSteamCache,
  );
  const upstreamWeeklyCost = Math.round(game.upstreamMbps * 600 * (1 - cacheSavingsRatio));
  const weeklyCost =
    upstreamWeeklyCost + weeklyPoleRent + weeklySalary + (game.bgpBackupActive ? 75000 : 0);
  const weeklyNet = weeklyIncome - weeklyCost;

  const hasRogueAlert = regionCustomers.some((c) => c.isRogueOnt && !c.isolatedOnOdp);

  const cycleCustomer = (dir: -1 | 1) => {
    if (!sortedCustomers.length) return;
    const idx = sortedCustomers.findIndex((c) => c.id === selectedCustomer?.id);
    const nextIdx = (idx + dir + sortedCustomers.length) % sortedCustomers.length;
    setCustomerId(sortedCustomers[nextIdx].id);
    setCabling(false);
    setDraft([]);
  };

  const draftEstimate =
    selectedCustomer && cabling ? estimateCable(selectedCustomer, draft) : null;

  const renderBottomAction = () => {
    if (!selectedCustomer) return null;
    const c = selectedCustomer;
    const plan = planOf(c);
    const installFee =
      game.marketing.freeInstallDaysLeft > 0 ? 0 : (plan?.installFee ?? 250000);
    const dbm = c.attenuationDbm ?? -28;

    if (c.isRogueOnt && !c.isolatedOnOdp) {
      return (
        <button
          type="button"
          className={`${CTA_BASE} bg-[#FF5A5F] text-white`}
          onClick={() => isolateRoguePort(c)}
        >
          ☢️ Isolate Port ODP Rogue ONT Sekarang
        </button>
      );
    }

    if (c.status === 'opm_check' || c.status === 'outage_cable') {
      if (dbm < -24.5) {
        return (
          <button
            type="button"
            className={`${CTA_BASE} bg-[#FF5A5F] text-white`}
            onClick={() => {
              playOpmOtdrScan();
              if (c.status === 'outage_cable') {
                setOtdrTarget({ mode: 'customer', customerId: c.id });
              } else {
                setSplicingId(c.id);
              }
            }}
          >
            {c.status === 'outage_cable'
              ? `📡 Tembak OTDR Locator (${dbm.toFixed(1)} dBm)`
              : `⚡ Fusion Splicing (${dbm.toFixed(1)} dBm)`}
          </button>
        );
      }
      return (
        <button
          type="button"
          className={`${CTA_BASE} bg-[#2EC4B6] text-[#0B1E22]`}
          onClick={() => checkOpm(c)}
        >
          ✅ Sahkan Redaman OPM ({dbm.toFixed(1)} dBm)
        </button>
      );
    }

    if (['mikrotik_setup', 'upsell_pending', 'outage_device'].includes(c.status)) {
      const bonusLabel =
        c.status === 'mikrotik_setup'
          ? installFee > 0
            ? ` (+${rupiah(installFee)})`
            : ' (Promo Gratis Pasang)'
          : c.status === 'upsell_pending'
            ? ' (+Rp 350.000)'
            : '';
      return (
        <button
          type="button"
          className={`${CTA_BASE} bg-[#38BDF8] text-[#0B1E22]`}
          onClick={() => startJob(c)}
        >
          🛠️ {c.isRogueOnt ? 'Ganti ONT Baru & Setup' : 'Krimping & Setup MikroTik'}
          {bonusLabel}
        </button>
      );
    }

    if (c.status !== 'active') {
      return (
        <button
          type="button"
          className={`${CTA_BASE} bg-[#FF9F1C] text-[#0B1E22]`}
          onClick={() => {
            setCustomerId(c.id);
            setDraft([]);
            setCablingTargetMode('primary');
            setCabling(true);
            setNotice(`Ketuk tiang ODP terbuka di peta 3D untuk ${c.name}.`);
          }}
        >
          🔌 Tarik Kabel Fiber{installFee > 0 ? ` (+${rupiah(installFee)})` : ' (Gratis Pasang)'}
        </button>
      );
    }

    return (
      <button
        type="button"
        className={`${CTA_BASE} bg-white text-[#0B1E22]`}
        onClick={() => {
          const nextTicket = regionCustomers.find((x) => x.status !== 'active');
          if (nextTicket) {
            setCustomerId(nextTicket.id);
          } else {
            setShopTab('promo');
            setDrawer('toko');
          }
        }}
      >
        {pendingCount > 0
          ? `✨ Pelanggan Online • Lanjut Tiket (${pendingCount})`
          : '📣 Semua Online • Pasang Promo / Cari Prospek Baru'}
      </button>
    );
  };

  return (
    <>
      <SfxToggle />
      <div className="fixed inset-0 overflow-hidden bg-[#5EA7C4] select-none">
      {/* 1. KANVAS 3D LAYAR PENUH */}
      <div className="absolute inset-0">
        {!jobId && !splicingId && !splicingBackbone && (
          <IspWorld3DCanvas
            company={game.company as unknown as IspCompanyProfile}
            regionId={game.activeRegion}
            poles={regionPoles as unknown as PoleNode[]}
            customers={regionCustomers as unknown as CustomerHouse[]}
            weather={game.weather as WeatherType}
            selectedPoleId={poleId}
            selectedCustomerId={selectedCustomer?.id ?? customerId}
            cablingModeActive={cabling}
            draftPolePath={draft}
            onSelectPole={selectPole}
            onSelectCustomer={selectCustomer}
            placingPoleMode={placingPole}
            draftPolePos={draftPolePos}
            onSelectGroundPoint={(pt) => setDraftPolePos(pt)}
            backboneCut={game.backboneCut}
            technicians={game.technicians}
            fleetTier={game.fleetTier}
            fleetLivery={game.expansion.fleetLivery}
            olt100gUnlocked={game.expansion.olt100gUnlocked}
            wirelessLinks={game.expansion.wirelessLinks}
          />
        )}
      </div>

      {/* 2. HUD ATAS MENGAMBANG */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 mx-auto max-w-[520px] space-y-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-1.5">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className={`${PILL} flex items-center gap-1 px-3 py-2 text-xs font-black`}
              >
                <ArrowLeft size={14} strokeWidth={2.75} />
                Portal
              </button>
            )}
            <button
              type="button"
              onClick={save}
              disabled={saving}
              aria-label="Simpan progres"
              className={`${PILL} flex h-9 w-9 items-center justify-center`}
            >
              <Save size={15} strokeWidth={2.5} />
            </button>
            <button
              type="button"
              onClick={unlockOrSwitchVillaBranch}
              className={`${PILL} flex items-center gap-1 px-2.5 py-2 text-[11px] font-black ${
                game.villaBranchUnlocked ? 'bg-[#64F7B8]' : 'bg-amber-200'
              }`}
            >
              <Building2 size={13} />
              {game.villaBranchUnlocked
                ? game.activeRegion === 'kota_utama'
                  ? 'Kota Utama'
                  : 'Cabang Villa'
                : 'Buka Villa'}
            </button>
          </div>

          <div className={`${PILL} pointer-events-auto flex items-center gap-2 px-3 py-1.5 text-xs font-black`}>
            <span>Rep {Math.round(game.reputation)}%</span>
            <div className="h-2.5 w-12 overflow-hidden rounded-full border border-[#0B1E22] bg-slate-200">
              <div
                className="h-full bg-[#2EC4B6] transition-all"
                style={{ width: `${Math.round(game.reputation)}%` }}
              />
            </div>
            <span
              className={`text-[11px] font-extrabold ${
                perf.pingMs > 100 ? 'text-rose-600' : 'text-slate-600'
              }`}
            >
              {Math.round(perf.pingMs)} ms
            </span>
          </div>
        </div>

        <div className="flex items-start justify-between gap-2">
          <div className={`${CARD} pointer-events-auto flex items-center gap-2.5 px-3 py-2`}>
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#0B1E22]"
              style={{ backgroundColor: game.company.brandColor }}
            >
              <Wifi size={18} strokeWidth={2.75} className="text-[#0B1E22]" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-black leading-tight text-[#0B1E22]">
                {game.company.companyName}
              </div>
              <div className="text-[11px] font-bold text-slate-500">
                Hari {game.day} • {String(game.hour).padStart(2, '0')}:00
              </div>
            </div>
          </div>

          <div className={`${CARD} pointer-events-auto px-3 py-1.5 text-right`}>
            <div className="text-sm font-black leading-tight text-emerald-700">
              {rupiah(game.cash)}
            </div>
            <div className="text-[10px] font-extrabold text-slate-500">
              {rupiahShort(weeklyNet)}/mgg
            </div>
            <div className="mt-1 flex items-center justify-end gap-1">
              <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-600">
                {autoSaveStatus === 'saving'
                  ? 'Sync...'
                  : autoSaveStatus === 'saved'
                    ? 'Auto-Save ✓'
                    : 'Lokal ✓'}
              </span>
              <button
                type="button"
                onClick={() => setExpansionTab('wallet')}
                className="inline-flex items-center gap-1 rounded-full border border-[#0B1E22] bg-amber-100 px-2 py-0.5 text-[10px] font-black text-[#0B1E22]"
              >
                <Coins size={11} className="text-amber-600" />
                Ekspansi • {coinsDisplay.toLocaleString('id-ID')} • 💎{diamondsDisplay}
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className={`${PILL} pointer-events-auto flex items-center p-0.5 text-[11px] font-black`}>
            {(
              [
                [0, '❚❚'],
                [1, '1x'],
                [2, '2x'],
                [4, '4x'],
              ] as const
            ).map(([v, label]) => (
              <button
                type="button"
                key={label}
                onClick={() => setSpeed(v)}
                className={`rounded-full px-2.5 py-1 transition-colors ${
                  speed === v ? 'bg-[#0B1E22] text-white' : 'text-[#0B1E22]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className={`${PILL} pointer-events-auto flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-extrabold`}>
            <WeatherIcon size={13} />
            <span className="capitalize">{game.weather.replace('_', ' ')}</span>
          </div>

          <button
            type="button"
            onClick={() => {
              setShopTab('material');
              setDrawer('toko');
            }}
            className={`${PILL} pointer-events-auto flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-extrabold ${
              isPeak(game.hour) && perf.isCongested ? 'bg-rose-500 text-white' : ''
            }`}
          >
            <Zap size={12} />
            {isPeak(game.hour) && perf.isCongested
              ? 'PADAT!'
              : `${perf.totalSubscribedMbps}/${game.upstreamMbps}M`}
          </button>

          {game.bgpDegraded ? (
            <button
              type="button"
              onClick={activateBgpBackup}
              className={`${PILL} pointer-events-auto flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-black ${
                game.bgpBackupActive ? 'bg-emerald-200' : 'bg-rose-500 text-white'
              }`}
            >
              <AlertTriangle size={12} />
              {game.bgpBackupActive ? 'OpenIXP Aktif' : 'BGP Flap! Switch'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setShopTab('promo');
                setDrawer('toko');
              }}
              className={`${PILL} pointer-events-auto flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-extrabold`}
            >
              <Megaphone size={12} />
              Saingan {game.marketing.rivalSharePct}%
            </button>
          )}
        </div>

        {game.expansion.ddosAttack?.active && (
          <button
            type="button"
            onClick={() => setExpansionTab('noc')}
            className="pointer-events-auto flex w-full items-center justify-between gap-2 rounded-2xl border-2 border-[#0B1E22] bg-purple-700 px-3.5 py-2.5 text-left text-xs font-black text-white shadow-[0_3px_0_#0B1E22]"
          >
            <span>🛡️ SERANGAN DDoS ({game.expansion.ddosAttack.trafficGbps} Gbps)!</span>
            <span className="rounded-lg bg-white px-2 py-0.5 text-[10px] text-purple-900">
              Mitigasi NOC
            </span>
          </button>
        )}

        {/* Banner Darurat Backbone Cut */}
        {game.backboneCut && (
          <button
            type="button"
            onClick={() => setOtdrTarget({ mode: 'backbone' })}
            className="pointer-events-auto flex w-full items-center justify-between gap-2 rounded-2xl border-2 border-[#0B1E22] bg-rose-600 px-3.5 py-2.5 text-left text-xs font-black text-white shadow-[0_3px_0_#0B1E22]"
          >
            <span className="flex items-center gap-1.5">
              <ShieldAlert size={16} className="shrink-0" />
              <span>BACKBONE PUTUS: {game.backboneCut.causeLabel}</span>
            </span>
            <span className="shrink-0 rounded-lg bg-white px-2 py-0.5 text-[10px] font-black text-rose-700">
              Lacak OTDR
            </span>
          </button>
        )}

        {notice && (
          <button
            type="button"
            onClick={() => setNotice('')}
            role="status"
            className="pointer-events-auto flex w-full items-center justify-between gap-2 rounded-2xl border-2 border-[#0B1E22] bg-[#0B1E22] px-3.5 py-2.5 text-left text-xs font-extrabold text-[#FBBF24] shadow-[0_3px_0_#0B1E22]"
          >
            <span>{notice}</span>
            <X size={14} className="shrink-0 opacity-75" />
          </button>
        )}
      </div>

      {/* 3. DOCK TOMBOL VERTIKAL DI SISI KANAN */}
      <div className="pointer-events-none absolute right-3 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-2.5">
        {(
          [
            { id: 'tiket', icon: Ticket, label: 'Tiket', badge: pendingCount > 0 ? pendingCount : null },
            {
              id: 'tiang',
              icon: RadioTower,
              label: 'Tiang',
              badge: hasRogueAlert ? '!' : `${unlockedPolesCount}/${regionPoles.length}`,
            },
            {
              id: 'toko',
              icon: Store,
              label: 'Toko',
              badge: game.technicians.length > 0 ? `${game.technicians.length} Kru` : null,
            },
            { id: 'log', icon: FileText, label: 'Laporan', badge: null },
          ] as const
        ).map(({ id, icon: Icon, label, badge }) => (
          <button
            type="button"
            key={id}
            onClick={() => setDrawer(drawer === id ? null : id)}
            className={`pointer-events-auto relative flex h-14 w-14 flex-col items-center justify-center rounded-2xl border-2 border-[#0B1E22] shadow-[0_3px_0_#0B1E22] transition-transform active:translate-y-0.5 ${
              drawer === id ? 'bg-[#64F7B8] text-[#0B1E22]' : 'bg-white text-[#0B1E22]'
            }`}
          >
            {badge !== null && (
              <span
                className={`absolute -left-1.5 -top-1.5 rounded-full border border-[#0B1E22] px-1.5 py-0.2 text-[9px] font-black ${
                  badge === '!' ? 'bg-rose-500 text-white' : 'bg-[#FF9F1C] text-[#0B1E22]'
                }`}
              >
                {badge}
              </span>
            )}
            <Icon size={19} strokeWidth={2.4} />
            <span className="mt-0.5 text-[10px] font-black leading-none">{label}</span>
          </button>
        ))}
      </div>

      {/* 4. PANEL LACI (BOTTOM SHEET) */}
      {drawer && (
        <div className="absolute inset-0 z-30 flex flex-col justify-end bg-[#0B1E22]/45 backdrop-blur-[1px]">
          <div className="flex-1" onClick={() => setDrawer(null)} aria-hidden="true" />
          <div className="mx-auto flex max-h-[72dvh] w-full max-w-[520px] flex-col rounded-t-3xl border-t-2 border-x-2 border-[#0B1E22] bg-white text-[#0B1E22] shadow-2xl">
            <div className="flex items-center justify-between border-b-2 border-[#0B1E22]/10 px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#2EC4B6]" />
                <h2 className="text-sm font-black uppercase tracking-wide">
                  {drawer === 'tiket' &&
                    `Pelanggan ${game.activeRegion === 'kota_utama' ? 'Kota' : 'Villa'} (${regionCustomers.length})`}
                  {drawer === 'tiang' && `Tiang, ODP Splitter & Kepemilikan (${unlockedPolesCount}/${regionPoles.length})`}
                  {drawer === 'toko' && 'Toko Material, Kru Teknisi & Promo'}
                  {drawer === 'log' && 'Laporan Keuangan & Aktivitas'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDrawer(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#0B1E22] bg-slate-100"
              >
                <X size={16} strokeWidth={2.75} />
              </button>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              {drawer === 'tiket' &&
                sortedCustomers.map((c) => {
                  const p = planOf(c);
                  const badge = c.isRogueOnt && !c.isolatedOnOdp
                    ? { label: 'ROGUE ONT!', cls: 'bg-rose-600 text-white border-[#0B1E22]' }
                    : (STATUS_BADGE[c.status] ?? {
                        label: 'BUTUH KABEL',
                        cls: 'bg-amber-100 text-amber-900 border-amber-400',
                      });
                  return (
                    <button
                      type="button"
                      key={c.id}
                      onClick={() => selectCustomer(c.id)}
                      className={`flex w-full items-center justify-between gap-3 rounded-2xl border-2 border-[#0B1E22] p-3 text-left shadow-[0_2px_0_#0B1E22] ${
                        selectedCustomer?.id === c.id ? 'bg-emerald-50' : 'bg-white'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 truncate text-sm font-black">
                          <span className="truncate">{c.name}</span>
                          {c.isDedicatedB2B && (
                            <span className="shrink-0 rounded bg-purple-600 px-1.5 py-0.5 text-[9px] font-black text-white">
                              B2B SLA
                            </span>
                          )}
                          {(c.addons?.length ?? 0) > 0 && (
                            <span className="shrink-0 rounded bg-teal-600 px-1.5 py-0.5 text-[9px] font-black text-white">
                              +{c.addons!.length} Add-On
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs font-bold text-slate-600">
                          {p?.name ?? 'Paket Fiber'} ({p?.speedMbps ?? 30} Mbps) •{' '}
                          <span className="text-emerald-700">{rupiahShort(customerWeeklyRevenue(c))}/mgg</span>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-black ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </button>
                  );
                })}

              {drawer === 'tiang' && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={game.cash < NEW_POLE_COST}
                      onClick={() => buildNewPole(false)}
                      className="flex items-center justify-center gap-1.5 rounded-2xl border-2 border-[#0B1E22] bg-[#64F7B8] p-2.5 text-xs font-black text-[#0B1E22] shadow-[0_2px_0_#0B1E22] disabled:opacity-40"
                    >
                      <Plus size={15} />
                      Tanam Tiang Mandiri ({rupiahShort(NEW_POLE_COST).replace('+', '')})
                    </button>
                    <button
                      type="button"
                      onClick={unlockOrSwitchVillaBranch}
                      className="flex items-center justify-center gap-1.5 rounded-2xl border-2 border-[#0B1E22] bg-amber-200 p-2.5 text-xs font-black text-[#0B1E22] shadow-[0_2px_0_#0B1E22]"
                    >
                      <Building2 size={15} />
                      {game.villaBranchUnlocked
                        ? game.activeRegion === 'kota_utama'
                          ? 'Ke Cabang Villa'
                          : 'Ke Kota Utama'
                        : `Cabang Villa (${rupiahShort(VILLA_UNLOCK_COST).replace('+', '')})`}
                    </button>
                  </div>

                  {regionPoles.map((p) => {
                    const used = portUsageMap.get(p.id) ?? 0;
                    const cap = p.odpCapacity ?? 8;
                    const canUpgradeOdp = p.unlocked && p.hasOdp && cap < 16;
                    const isMandiri = p.poleType === 'mandiri';
                    const isHdpe = p.poleType === 'ducting_hdpe';
                    const hazardPct = (
                      evaluateRouteHazardChance(
                        (p.poleType ?? 'sewa') as 'sewa' | 'mandiri' | 'ducting_hdpe',
                        game.weather as WeatherType,
                        game.technicians.some((t) => t.role === 'maintenance'),
                      ) * 100
                    ).toFixed(2);
                    const connectedClients = regionCustomers.filter(
                      (c) =>
                        c.cablePathPoleIds?.[0] === p.id ||
                        c.backupCablePathPoleIds?.[0] === p.id,
                    );
                    const hasRogueHere = connectedClients.some(
                      (c) => c.isRogueOnt && !c.isolatedOnOdp,
                    );
                    const isExpanded = inspectedOdpId === p.id;

                    return (
                      <div
                        key={p.id}
                        className={`space-y-2 rounded-2xl border-2 border-[#0B1E22] p-3 shadow-[0_2px_0_#0B1E22] ${
                          hasRogueHere ? 'bg-rose-50' : 'bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 truncate text-sm font-black">
                              <span className="truncate">{p.label ?? p.name ?? p.id}</span>
                              {p.unlocked && (
                                <span
                                  className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-black ${
                                    isHdpe
                                      ? 'bg-cyan-100 text-cyan-900'
                                      : isMandiri
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {isHdpe
                                    ? `Ducting HDPE • ${hazardPct}%`
                                    : isMandiri
                                      ? `Mandiri • ${hazardPct}%`
                                      : `Sewa 25rb/mgg • ${hazardPct}%`}
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-bold text-slate-500">
                              {p.unlocked
                                ? p.hasOdp
                                  ? `ODP Splitter: ${used}/${cap} Port ${hasRogueHere ? '• ⚠️ ROGUE ONT!' : ''}`
                                  : 'Tiang gantung transit kabel'
                                : 'Perluas jangkauan area'}
                            </div>
                          </div>

                          {!p.unlocked ? (
                            <button
                              type="button"
                              disabled={game.cash < (p.unlockCost ?? 300000)}
                              onClick={() => unlockPole(p)}
                              className="shrink-0 rounded-xl border-2 border-[#0B1E22] bg-[#FF9F1C] px-3 py-2 text-xs font-black text-[#0B1E22] shadow-[0_2px_0_#0B1E22] disabled:opacity-40"
                            >
                              Buka {rupiah(p.unlockCost ?? 300000)}
                            </button>
                          ) : (
                            <div className="flex shrink-0 items-center gap-1">
                              {p.hasOdp && (
                                <button
                                  type="button"
                                  onClick={() => setInspectedOdpId(isExpanded ? null : p.id)}
                                  className={`rounded-xl border-2 border-[#0B1E22] px-2.5 py-1.5 text-[10px] font-black ${
                                    hasRogueHere
                                      ? 'bg-rose-600 text-white'
                                      : isExpanded
                                        ? 'bg-[#0B1E22] text-white'
                                        : 'bg-slate-100 text-[#0B1E22]'
                                  }`}
                                >
                                  {isExpanded ? 'Tutup Port' : 'Port ODP'}
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {p.unlocked && (!isHdpe || canUpgradeOdp) && (
                          <div className="flex flex-wrap gap-1.5 border-t border-slate-200 pt-2">
                            {canUpgradeOdp && (
                              <button
                                type="button"
                                disabled={game.cash < ODP_UPGRADE_COST}
                                onClick={() => upgradeOdpCapacity(p)}
                                className="rounded-lg border border-[#0B1E22] bg-sky-200 px-2.5 py-1 text-[10px] font-black text-[#0B1E22] disabled:opacity-40"
                              >
                                Upgrade ODP 1:16 ({rupiahShort(ODP_UPGRADE_COST).replace('+', '')})
                              </button>
                            )}
                            {!isMandiri && !isHdpe && (
                              <button
                                type="button"
                                disabled={game.cash < POLE_BUYOUT_COST}
                                onClick={() => buyoutPoleOwnership(p)}
                                className="rounded-lg border border-[#0B1E22] bg-emerald-100 px-2.5 py-1 text-[10px] font-black text-emerald-950 disabled:opacity-40"
                              >
                                Beli Putus Mandiri ({rupiahShort(POLE_BUYOUT_COST).replace('+', '')})
                              </button>
                            )}
                            {!isHdpe && (
                              <button
                                type="button"
                                disabled={!game.expansion.hdpePermitUnlocked || game.cash < HDPE_CONVERSION_COST}
                                onClick={() => convertPoleToHdpe(p)}
                                className="rounded-lg border border-[#0B1E22] bg-cyan-200 px-2.5 py-1 text-[10px] font-black text-cyan-950 disabled:opacity-40"
                              >
                                {game.expansion.hdpePermitUnlocked
                                  ? `Tanam HDPE (${rupiahShort(HDPE_CONVERSION_COST).replace('+', '')})`
                                  : 'HDPE (Buka Izin di Ekspansi)'}
                              </button>
                            )}
                          </div>
                        )}

                        {isExpanded && p.hasOdp && (
                          <div className="space-y-1.5 rounded-xl border border-[#0B1E22]/20 bg-slate-50 p-2.5 text-[11px]">
                            <div className="font-black text-slate-700">
                              Detail Port Splitter ({used}/{cap})
                            </div>
                            {connectedClients.length === 0 ? (
                              <div className="font-semibold text-slate-500">Belum ada pelanggan terhubung di ODP ini.</div>
                            ) : (
                              connectedClients.map((cc, idx) => {
                                const rogueActive = cc.isRogueOnt && !cc.isolatedOnOdp;
                                return (
                                  <div
                                    key={cc.id}
                                    className={`flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 ${
                                      rogueActive
                                        ? 'border-rose-500 bg-rose-100 font-black text-rose-900'
                                        : 'border-slate-200 bg-white font-bold'
                                    }`}
                                  >
                                    <span className="truncate">
                                      Port #{idx + 1}: {cc.name} (
                                      {rogueActive
                                        ? '+2.5 dBm ROGUE!'
                                        : cc.isolatedOnOdp
                                          ? 'ISOLATED'
                                          : `${(cc.attenuationDbm ?? -18.5).toFixed(1)} dBm`}
                                      )
                                    </span>
                                    {rogueActive && (
                                      <button
                                        type="button"
                                        onClick={() => isolateRoguePort(cc)}
                                        className="shrink-0 rounded bg-rose-600 px-2 py-0.5 text-[10px] font-black text-white"
                                      >
                                        Isolate Port
                                      </button>
                                    )}
                                  </div>
                                );
                              })
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </>
              )}

              {drawer === 'toko' && (
                <>
                  <div className="grid grid-cols-3 gap-1.5 rounded-2xl border-2 border-[#0B1E22] bg-slate-100 p-1 text-[11px] font-black">
                    <button
                      type="button"
                      onClick={() => setShopTab('material')}
                      className={`rounded-xl py-2 ${
                        shopTab === 'material' ? 'bg-[#0B1E22] text-white' : 'text-[#0B1E22]'
                      }`}
                    >
                      Material
                    </button>
                    <button
                      type="button"
                      onClick={() => setShopTab('kru')}
                      className={`rounded-xl py-2 ${
                        shopTab === 'kru' ? 'bg-[#0B1E22] text-white' : 'text-[#0B1E22]'
                      }`}
                    >
                      Kru & Armada
                    </button>
                    <button
                      type="button"
                      onClick={() => setShopTab('promo')}
                      className={`rounded-xl py-2 ${
                        shopTab === 'promo' ? 'bg-[#0B1E22] text-white' : 'text-[#0B1E22]'
                      }`}
                    >
                      Promo & Rival
                    </button>
                  </div>

                  {shopTab === 'material' && (
                    <>
                      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border-2 border-[#0B1E22] bg-slate-100 p-2.5 text-center text-[11px] font-extrabold">
                        <div>Dropcore: {game.inventory.dropcoreMeters}m</div>
                        <div>S-Clamp: {game.inventory.sClampPcs}</div>
                        <div>ONT: {game.inventory.ontUnits}</div>
                        <div>RJ45: {game.inventory.rj45Pcs}</div>
                        <div>Router: {game.inventory.routerUnits}</div>
                        <div>LAN: {game.inventory.lanCableMeters}m</div>
                      </div>
                      {SHOP.map((i) => (
                        <div
                          key={i.id}
                          className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#0B1E22] bg-white p-3 shadow-[0_2px_0_#0B1E22]"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-black">{i.name}</div>
                            <div className="text-xs font-semibold text-slate-500">{i.description}</div>
                          </div>
                          <button
                            type="button"
                            disabled={game.cash < i.price}
                            onClick={() => buy(i)}
                            className="shrink-0 rounded-xl border-2 border-[#0B1E22] bg-[#64F7B8] px-3 py-2 text-xs font-black text-[#0B1E22] shadow-[0_2px_0_#0B1E22] disabled:opacity-40"
                          >
                            {rupiah(i.price)}
                          </button>
                        </div>
                      ))}
                    </>
                  )}

                  {shopTab === 'kru' && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#0B1E22] bg-amber-50 p-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 text-sm font-black">
                            <Truck size={16} />
                            <span>
                              Armada:{' '}
                              {game.fleetTier === 'pickup'
                                ? 'Mobil Pick-Up Tangga ✓'
                                : 'Motor Box Standar'}
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs font-semibold text-slate-600">
                            {game.fleetTier === 'pickup'
                              ? 'Kru bergerak 1.8x lebih cepat & bebas denda tinggi kabel!'
                              : 'Upgrade ke Pick-Up Tangga agar kru 1.8x lebih cepat & bebas denda tinggi kabel.'}
                          </div>
                        </div>
                        {game.fleetTier !== 'pickup' && (
                          <button
                            type="button"
                            disabled={game.cash < FLEET_PICKUP_COST}
                            onClick={upgradeFleet}
                            className="shrink-0 rounded-xl border-2 border-[#0B1E22] bg-[#FF9F1C] px-3 py-2 text-xs font-black disabled:opacity-40"
                          >
                            {rupiahShort(FLEET_PICKUP_COST).replace('+', '')}
                          </button>
                        )}
                      </div>

                      {(['jointer', 'mikrotik', 'maintenance'] as TechnicianRole[]).map((role) => {
                        const spec = TECHNICIAN_SPECS[role];
                        const hired = game.technicians.some((t) => t.role === role);
                        return (
                          <div
                            key={role}
                            className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#0B1E22] bg-white p-3 shadow-[0_2px_0_#0B1E22]"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 text-sm font-black">
                                <UserCheck size={15} className="text-emerald-700" />
                                <span>{spec.defaultName}</span>
                              </div>
                              <div className="text-[11px] font-extrabold text-teal-700">
                                {spec.title} • Gaji {rupiahShort(spec.weeklySalary).replace('+', '')}/mgg
                              </div>
                              <div className="mt-0.5 text-xs font-semibold text-slate-500">
                                {spec.description}
                              </div>
                            </div>
                            {hired ? (
                              <span className="shrink-0 rounded-full border border-emerald-500 bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-800">
                                Aktif 3D
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={game.cash < spec.hireCost}
                                onClick={() => hireTechnician(role)}
                                className="shrink-0 rounded-xl border-2 border-[#0B1E22] bg-[#64F7B8] px-3 py-2 text-xs font-black disabled:opacity-40"
                              >
                                {rupiahShort(spec.hireCost).replace('+', '')}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {shopTab === 'promo' && (
                    <div className="space-y-2.5">
                      <div className="rounded-2xl border-2 border-[#0B1E22] bg-amber-50 p-3 text-xs">
                        <div className="flex items-center justify-between font-black">
                          <span>Pangsa Pasar Kompetitor ({game.marketing.rivalName})</span>
                          <span className="text-rose-600">{game.marketing.rivalSharePct}%</span>
                        </div>
                        <p className="mt-1 font-semibold text-slate-600">
                          Jaga ping tetap rendah & jalankan promo agar prospek baru berdatangan.
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#0B1E22] bg-white p-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-black">Pasang Banner & Brosur Area</div>
                          <div className="text-xs font-semibold text-slate-500">
                            Langsung datangkan 1 calon pelanggan baru di wilayah aktif.
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => runMarketingCampaign('banner')}
                          className="shrink-0 rounded-xl border-2 border-[#0B1E22] bg-[#64F7B8] px-3 py-2 text-xs font-black"
                        >
                          Rp 200.000
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#0B1E22] bg-white p-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-black">
                            Promo Gratis Biaya Pasang {game.marketing.freeInstallDaysLeft > 0 ? `(${game.marketing.freeInstallDaysLeft}h)` : ''}
                          </div>
                          <div className="text-xs font-semibold text-slate-500">
                            Percepat prospek masuk tiap hari & +5% reputasi tiap aktivasi.
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => runMarketingCampaign('free_install')}
                          className="shrink-0 rounded-xl border-2 border-[#0B1E22] bg-amber-300 px-3 py-2 text-xs font-black"
                        >
                          Rp 450.000
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#0B1E22] bg-white p-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-black">
                            Speed Boost & Loyalty {game.marketing.speedBoostDaysLeft > 0 ? `(${game.marketing.speedBoostDaysLeft}h)` : ''}
                          </div>
                          <div className="text-xs font-semibold text-slate-500">
                            Naikkan kepuasan semua pelanggan +8% & tekan rival -8%.
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => runMarketingCampaign('speed_boost')}
                          className="shrink-0 rounded-xl border-2 border-[#0B1E22] bg-sky-300 px-3 py-2 text-xs font-black"
                        >
                          Rp 600.000
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {drawer === 'log' && (
                <>
                  <div className="rounded-2xl border-2 border-[#0B1E22] bg-slate-50 p-3 text-xs font-bold">
                    <div className="flex justify-between">
                      <span>Langganan & Add-On (Semua Wilayah)</span>
                      <span className="text-emerald-700">+{rupiah(retailWeeklyIncome)}</span>
                    </div>
                    {b2bWeeklyIncome > 0 && (
                      <div className="mt-1 flex justify-between">
                        <span>Kontrak SLA B2B</span>
                        <span className="text-emerald-700">+{rupiah(b2bWeeklyIncome)}</span>
                      </div>
                    )}
                    <div className="mt-1 flex justify-between">
                      <span>
                        Bandwidth Upstream ({game.upstreamMbps} Mbps)
                        {cacheSavingsRatio > 0 ? ` (-${Math.round(cacheSavingsRatio * 100)}% Cache)` : ''}
                      </span>
                      <span className="text-rose-600">-{rupiah(upstreamWeeklyCost)}</span>
                    </div>
                    <div className="mt-1 flex justify-between">
                      <span>Sewa Tiang ({rentedPolesCount} tiang) & Gaji Kru ({game.technicians.length})</span>
                      <span className="text-rose-600">-{rupiah(weeklyPoleRent + weeklySalary)}</span>
                    </div>
                    <div className="mt-2 flex justify-between border-t border-slate-200 pt-1.5 font-black">
                      <span>Estimasi Laba Bersih Mingguan</span>
                      <span>{rupiah(weeklyNet)}</span>
                    </div>
                  </div>
                  {game.logs.map((l) => (
                    <div
                      key={l.id}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
                    >
                      {l.message}
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 5A. KARTU PENEMPATAN TIANG BARU DI PETA 3D */}
      {!drawer && placingPole && draftPolePos && (() => {
        const poleCheck = validatePolePlacement(
          draftPolePos,
          regionPoles as unknown as PoleNode[],
          regionCustomers as unknown as CustomerHouse[],
          streets,
        );
        const distToCust = selectedCustomer
          ? Math.hypot(pos(selectedCustomer).x - draftPolePos.x, pos(selectedCustomer).z - draftPolePos.z)
          : null;
        return (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 mx-auto max-w-[520px] p-3 pb-[max(0.85rem,env(safe-area-inset-bottom))]">
            <div className={`${CARD} pointer-events-auto space-y-2.5 p-3.5`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-black">
                  <RadioTower size={15} className="text-emerald-700" />
                  <span>Pilih Lokasi Tanam Tiang Mandiri</span>
                </div>
                <span className="rounded-full border border-[#0B1E22] bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-black">
                  X:{draftPolePos.x} • Z:{draftPolePos.z}
                </span>
              </div>

              <div className="text-[11px] font-bold">
                <div className={poleCheck.valid ? 'text-emerald-700' : 'text-rose-600'}>
                  {poleCheck.reason}
                </div>
                <div className="mt-0.5 text-slate-600">
                  Ketuk area tanah hijau di peta 3D untuk menggeser tiang (bebas sewa mingguan).
                  {distToCust !== null && selectedCustomer
                    ? ` Jarak ke ${selectedCustomer.name}: ${distToCust.toFixed(1)}m ${distToCust <= 14.5 ? '(Jangkauan Aman ✓)' : '(Masih agak jauh)'}`
                    : ''}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setPlacingPole(false);
                    setDraftPolePos(null);
                    if (returnToCablingAfterPole) {
                      setReturnToCablingAfterPole(false);
                      setCabling(true);
                    }
                  }}
                  className="rounded-xl border-2 border-[#0B1E22] bg-slate-100 py-2.5 text-xs font-black text-[#0B1E22]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={!poleCheck.valid || game.cash < NEW_POLE_COST}
                  onClick={confirmBuildNewPole}
                  className="col-span-2 flex items-center justify-center gap-1.5 rounded-xl border-2 border-[#0B1E22] bg-[#64F7B8] py-2.5 text-xs font-black text-[#0B1E22] shadow-[0_3px_0_#0B1E22] disabled:opacity-40"
                >
                  <Check size={15} strokeWidth={3} />
                  Tanam Tiang di Sini ({rupiah(NEW_POLE_COST)})
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 5B. KARTU MISI AKTIF + TOMBOL CTA BESAR DI BAWAH */}
      {!drawer && !placingPole && selectedCustomer && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 mx-auto max-w-[520px] space-y-2.5 p-3 pb-[max(0.85rem,env(safe-area-inset-bottom))]">
          {cabling ? (
            (() => {
              const draftTidy = checkRouteTidy(selectedCustomer, draft);
              return (
                <div className={`${CARD} pointer-events-auto space-y-2.5 p-3.5`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-black">
                      <Cable size={15} className="text-amber-600" />
                      <span>
                        {cablingTargetMode === 'backup'
                          ? 'Jalur Backup B2B'
                          : cablingTargetMode === 'reroute'
                            ? 'Rapikan Kabel'
                            : 'Gantung Kabel'}{' '}
                        ➔ {selectedCustomer.name}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const excludeOdp =
                          cablingTargetMode === 'backup'
                            ? selectedCustomer.cablePathPoleIds?.[0]
                            : undefined;
                        const autoPath = buildAutoTidyPath(selectedCustomer, excludeOdp);
                        setDraft(autoPath);
                        setNotice(
                          autoPath.length
                            ? `Jalur otomatis digantung melewati ${autoPath.length} tiang!`
                            : 'Belum ada tiang terbuka di dekat rumah ini.',
                        );
                      }}
                      className="flex items-center gap-1 rounded-full border border-[#0B1E22] bg-amber-200 px-2.5 py-0.5 text-[10px] font-black text-[#0B1E22] active:scale-95"
                    >
                      <Wand2 size={11} />
                      Auto-Gantung
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1 text-[10px] font-black">
                    <span className="rounded bg-slate-200 px-1.5 py-0.5 text-slate-700">ODP</span>
                    {draft.map((pid, idx) => (
                      <button
                        type="button"
                        key={`${pid}-${idx}`}
                        onClick={() => setDraft(draft.filter((x) => x !== pid))}
                        className="rounded border border-[#0B1E22] bg-emerald-100 px-1.5 py-0.5 text-emerald-900"
                      >
                        ➔ {pid.replace(/v?pole-/, 'T#')} ×
                      </button>
                    ))}
                    <span className="rounded bg-sky-100 px-1.5 py-0.5 text-sky-900">➔ Lokasi</span>
                  </div>

                  <div className="text-[11px] font-bold text-slate-600">
                    {draft.length === 0 ? (
                      'Ketuk tiang-tiang di peta 3D secara berurutan atau tekan Auto-Gantung.'
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className={draftTidy.tidy ? 'text-emerald-700' : 'text-amber-700'}>
                            {draftTidy.reason}
                          </span>
                          {!draftTidy.tidy && (
                            <button
                              type="button"
                              onClick={() => buildNewPole(true)}
                              className="rounded-lg border border-[#0B1E22] bg-[#64F7B8] px-2 py-0.5 text-[10px] font-black text-[#0B1E22]"
                            >
                              + Tanam Tiang Dekat Rumah
                            </button>
                          )}
                        </div>
                        <div className="mt-0.5 text-slate-600">
                          {cablingTargetMode !== 'primary'
                            ? `Rute: ~${draftEstimate?.meters ?? 0}m • Stok: ${game.inventory.dropcoreMeters}m dropcore, ${game.inventory.sClampPcs} clamp`
                            : `Butuh ~${draftEstimate?.meters ?? 0}m dropcore, ${draftEstimate?.clamps ?? 0} S-clamp, 1 ONT (Stok: ${game.inventory.dropcoreMeters}m / ${game.inventory.sClampPcs} / ${game.inventory.ontUnits})`}
                        </div>
                      </>
                    )}
                  </div>

                  <label className="flex items-center gap-2 text-xs font-extrabold">
                    <span>Tinggi</span>
                    <input
                      type="range"
                      min={3.5}
                      max={6.0}
                      step={0.1}
                      value={sag}
                      onChange={(e) => setSag(+e.target.value)}
                      className="flex-1 accent-[#0B1E22]"
                    />
                    <span
                      className={`w-12 text-right ${sag >= 4.8 ? 'text-emerald-700' : 'text-rose-600'}`}
                    >
                      {sag.toFixed(1)}m
                    </span>
                  </label>

                  <div className="grid grid-cols-3 gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setCabling(false);
                        setDraft([]);
                      }}
                      className="rounded-xl border-2 border-[#0B1E22] bg-slate-100 py-2.5 text-xs font-black text-[#0B1E22]"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={!draft.length}
                      onClick={() => finishCable(selectedCustomer)}
                      className="col-span-2 flex items-center justify-center gap-1.5 rounded-xl border-2 border-[#0B1E22] bg-[#64F7B8] py-2.5 text-xs font-black text-[#0B1E22] shadow-[0_3px_0_#0B1E22] disabled:opacity-40"
                    >
                      <Check size={15} strokeWidth={3} />
                      {cablingTargetMode === 'backup'
                        ? 'Pasang Jalur Backup'
                        : cablingTargetMode === 'reroute'
                          ? 'Simpan Jalur Rapi'
                          : 'Pasang Kabel Sekarang'}
                    </button>
                  </div>
                </div>
              );
            })()
          ) : (
            (() => {
              const existingPoles =
                selectedCustomer.cablePathPoleIds ?? selectedCustomer.cablePath ?? [];
              const hasCable = existingPoles.length > 0;
              const existingTidy = hasCable
                ? checkRouteTidy(selectedCustomer, existingPoles)
                : null;
              const hasBackup = (selectedCustomer.backupCablePathPoleIds?.length ?? 0) > 0;
              const currentAddons = selectedCustomer.addons ?? [];

              return (
                <>
                  <div className={`${CARD} pointer-events-auto space-y-2 p-3`}>
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => cycleCustomer(-1)}
                        aria-label="Pelanggan sebelumnya"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 border-[#0B1E22] bg-slate-100 active:scale-95"
                      >
                        <ChevronLeft size={16} strokeWidth={2.75} />
                      </button>

                      <button
                        type="button"
                        onClick={() => setDrawer('tiket')}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-1.5 truncate text-sm font-black leading-tight text-[#0B1E22]">
                          <span className="truncate">{selectedCustomer.name}</span>
                          {selectedCustomer.isDedicatedB2B && (
                            <span className="shrink-0 rounded bg-purple-600 px-1.5 py-0.5 text-[9px] font-black text-white">
                              B2B
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 truncate text-xs font-bold text-slate-600">
                          {planOf(selectedCustomer)?.name ?? 'Paket Fiber'} (
                          {planOf(selectedCustomer)?.speedMbps ?? 30} Mbps) •{' '}
                          <span className="text-emerald-700">
                            {rupiahShort(customerWeeklyRevenue(selectedCustomer))}/mgg
                          </span>
                        </div>
                      </button>

                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-black ${
                          (
                            STATUS_BADGE[selectedCustomer.status] ?? {
                              cls: 'bg-amber-100 text-amber-900 border-amber-400',
                            }
                          ).cls
                        }`}
                      >
                        {
                          (
                            STATUS_BADGE[selectedCustomer.status] ?? {
                              label: 'BUTUH KABEL',
                            }
                          ).label
                        }
                      </span>

                      <button
                        type="button"
                        onClick={() => cycleCustomer(1)}
                        aria-label="Pelanggan berikutnya"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 border-[#0B1E22] bg-slate-100 active:scale-95"
                      >
                        <ChevronRight size={16} strokeWidth={2.75} />
                      </button>
                    </div>

                    {/* Tawaran Add-On Proaktif untuk pelanggan ONLINE */}
                    {selectedCustomer.status === 'active' && currentAddons.length < 2 && (
                      <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200 pt-2">
                        <span className="text-[10px] font-black text-slate-500">Tawarkan Add-On:</span>
                        {(['static_ip', 'cctv_mesh'] as CustomerAddonId[]).map((aid) => {
                          if (currentAddons.includes(aid)) return null;
                          const spec = ADDON_SPECS[aid];
                          return (
                            <button
                              key={aid}
                              type="button"
                              onClick={() => pitchAddonToCustomer(selectedCustomer, aid)}
                              className="rounded-lg border border-[#0B1E22] bg-teal-50 px-2 py-0.5 text-[10px] font-black text-teal-900 active:scale-95"
                            >
                              {spec.shortLabel} ({rupiahShort(spec.weeklyPrice)}/mgg)
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {hasCable && (
                      <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-200 pt-2 text-[11px]">
                        <span
                          className={`font-extrabold ${
                            existingTidy?.tidy ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {existingTidy?.tidy
                            ? `🪢 Rapi di ${existingPoles.length} tiang (${(selectedCustomer.sagHeight ?? 5.2).toFixed(1)}m)`
                            : '⚠️ Kabel melintang jalan / jauh'}
                        </span>

                        <div className="flex items-center gap-1.5">
                          {selectedCustomer.isDedicatedB2B && (
                            <button
                              type="button"
                              onClick={() => {
                                setDraft([...(selectedCustomer.backupCablePathPoleIds ?? [])]);
                                setCablingTargetMode('backup');
                                setCabling(true);
                                setNotice('Tarik jalur backup dari tiang ODP lain untuk SLA 99%!');
                              }}
                              className={`flex items-center gap-1 rounded-lg border border-[#0B1E22] px-2 py-1 text-[10px] font-black ${
                                hasBackup
                                  ? 'bg-purple-200 text-purple-950'
                                  : 'bg-purple-600 text-white'
                              }`}
                            >
                              <ShieldCheck size={11} />
                              {hasBackup ? 'Backup SLA ✓' : '+ Jalur Backup'}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setDraft([...existingPoles]);
                              setSag(selectedCustomer.sagHeight ?? 5.0);
                              setCablingTargetMode('reroute');
                              setCabling(true);
                              setNotice(`Ketuk tiang untuk merapikan jalur kabel ${selectedCustomer.name}.`);
                            }}
                            className="flex items-center gap-1 rounded-lg border border-[#0B1E22] bg-amber-100 px-2 py-1 text-[10px] font-black text-[#0B1E22] active:scale-95"
                          >
                            <Cable size={11} />
                            Rapikan
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="pointer-events-auto">{renderBottomAction()}</div>
                </>
              );
            })()
          )}
        </div>
      )}

      {/* 6. MODAL MEJA KERJA 3D, OTDR LOCATOR & MIKROTIK */}
      {otdrTarget?.mode === 'backbone' && game.backboneCut && (
        <OtdrLocatorModal
          isOpen
          onClose={() => setOtdrTarget(null)}
          faultDistanceM={game.backboneCut.faultDistanceMeters}
          totalSpanM={game.backboneCut.isUnderground ? 650 : 250}
          cableLabel={
            game.backboneCut.isUnderground
              ? 'Ducting HDPE Bawah Tanah — Backbone Utama'
              : 'Backbone Udara Antar-Tiang'
          }
          faultCause={game.backboneCut.causeLabel}
          onSuccess={(detectedDistanceM) => {
            setGame((g) =>
              g.backboneCut
                ? {
                    ...g,
                    backboneCut: {
                      ...g.backboneCut,
                      faultDistanceMeters: detectedDistanceM,
                    },
                  }
                : g,
            );
            setOtdrTarget(null);
            setSplicingBackbone(true);
          }}
        />
      )}

      {otdrTarget?.mode === 'customer' && (() => {
        const otdrCust = game.customers.find((c) => c.id === otdrTarget.customerId);
        if (!otdrCust) return null;
        const dist = otdrCust.faultDistanceMeters ?? 65;
        return (
          <OtdrLocatorModal
            isOpen
            onClose={() => setOtdrTarget(null)}
            faultDistanceM={dist}
            totalSpanM={Math.max(150, dist + 140)}
            cableLabel={
              otdrCust.isUnderground
                ? `Kabel Tanam HDPE + Handhole — ${otdrCust.name}`
                : `Dropcore Udara — ${otdrCust.name}`
            }
            faultCause={
              otdrCust.outageReason === 'excavation_cut'
                ? 'Terkena Galian Proyek (Excavation Cut)'
                : 'Kabel Putus / Redaman Tinggi'
            }
            onSuccess={(detectedDistanceM) => {
              setGame((g) =>
                patch(g, otdrCust.id, { faultDistanceMeters: detectedDistanceM }),
              );
              setOtdrTarget(null);
              setSplicingId(otdrCust.id);
            }}
          />
        );
      })()}

      {splicingBackbone && game.backboneCut && (
        <FusionSplicingModal
          customerName={`BACKBONE UTAMA (${game.backboneCut.causeLabel})`}
          currentDbm={-34.5}
          faultDistanceMeters={game.backboneCut.faultDistanceMeters}
          skipOtdrStep
          onComplete={(newDbm) => {
            setGame((g) =>
              addLog(
                {
                  ...g,
                  backboneCut: null,
                  reputation: clamp(g.reputation + 4),
                },
                `🚨 Backbone utama berhasil di-splicing (${newDbm.toFixed(1)} dBm)! Seluruh jaringan pulih.`,
              ),
            );
            setNotice('Backbone utama pulih! +4% Reputasi ISP.');
            setSplicingBackbone(false);
            void claimReward(35, game.reputation + 4);
          }}
          onClose={() => setSplicingBackbone(false)}
        />
      )}

      {splicingCustomer && (
        <FusionSplicingModal
          customerName={splicingCustomer.name}
          currentDbm={splicingCustomer.attenuationDbm ?? -28}
          faultDistanceMeters={
            splicingCustomer.status === 'outage_cable'
              ? (splicingCustomer.faultDistanceMeters ?? 42)
              : undefined
          }
          skipOtdrStep={splicingCustomer.status === 'outage_cable'}
          onComplete={(newDbm) => {
            setGame((g) =>
              addLog(
                patch(g, splicingCustomer.id, {
                  attenuationDbm: newDbm,
                  faultDistanceMeters: undefined,
                }),
                `OTDR & Fusion splicing ${splicingCustomer.name} selesai (${newDbm.toFixed(1)} dBm)`,
              ),
            );
            setNotice(`Splicing selesai! Redaman kini ${newDbm.toFixed(1)} dBm.`);
            setSplicingId(null);
          }}
          onClose={() => setSplicingId(null)}
        />
      )}

      {job && job.needsLanCrimping && !job.lanCableReady && lanTask && (
        <LanCrimpingModal
          task={lanTask}
          availableConnectors={game.inventory.rj45Pcs}
          onConsumeConnector={() =>
            setGame((g) => ({
              ...g,
              inventory: { ...g.inventory, rj45Pcs: Math.max(0, g.inventory.rj45Pcs - 1) },
            }))
          }
          onComplete={() => setGame((g) => patch(g, job.id, { lanCableReady: true }))}
          onClose={() => setJobId(null)}
        />
      )}

      {expansionTab && (
        <IspExpansionModal
          initialTab={expansionTab}
          cash={game.cash}
          reputation={game.reputation}
          coinsBalance={coinsDisplay}
          diamondsBalance={diamondsDisplay}
          expansion={game.expansion}
          activeOnlineCount={game.customers.filter((c) => c.status === 'active').length}
          avgAttenuationDbm={(() => {
            const act = game.customers.filter((c) => c.status === 'active');
            return act.length === 0
              ? -18.5
              : act.reduce((s, c) => s + (c.attenuationDbm ?? -18.5), 0) / act.length;
          })()}
          onWalletUpdated={(c, d) => {
            setCoinsDisplay(c);
            setDiamondsDisplay(d);
          }}
          onApplyPerk={(itemId) => {
            setGame((prev) => {
              let next = { ...prev };
              if (itemId === 'express_restock') {
                next.inventory = {
                  ...next.inventory,
                  dropcoreMeters: next.inventory.dropcoreMeters + 400,
                  sClampPcs: next.inventory.sClampPcs + 30,
                  ontUnits: next.inventory.ontUnits + 3,
                  routerUnits: next.inventory.routerUnits + 2,
                  rj45Pcs: next.inventory.rj45Pcs + 20,
                  lanCableMeters: next.inventory.lanCableMeters + 100,
                };
              } else if (itemId === 'freelance_tech_24h') {
                next.backboneCut = null;
                next.customers = next.customers.map((c) =>
                  c.status.startsWith('outage') || c.isRogueOnt
                    ? { ...c, status: 'active', attenuationDbm: -18.2, lanCableReady: true, isRogueOnt: false, isolatedOnOdp: false }
                    : c,
                );
              } else if (itemId === 'viral_campaign') {
                next.reputation = clamp(next.reputation + 4);
                next.marketing = { ...next.marketing, rivalSharePct: Math.max(5, next.marketing.rivalSharePct - 5) };
              } else if (itemId === 'fleet_livery_pack') {
                next.expansion = {
                  ...next.expansion,
                  unlockedLiveries: ['default', 'cyber_mint', 'royal_gold', 'crimson_turbo'],
                  fleetLivery: 'cyber_mint',
                };
              } else if (itemId === 'vip_noc_pass_30d') {
                next.expansion = { ...next.expansion, vipNocPassDaysLeft: next.expansion.vipNocPassDaysLeft + 30 };
              } else if (itemId === 'instant_hdpe_permit') {
                next.expansion = { ...next.expansion, hdpePermitUnlocked: true };
              } else if (itemId === 'olt_100g_upgrade') {
                next.upstreamMbps += 500;
                next.oltLevel = Math.max(next.oltLevel ?? 1, 4);
                next.expansion = { ...next.expansion, olt100gUnlocked: true };
              } else if (itemId === 'bgp_rescue_token') {
                next.backboneCut = null;
                next.bgpDegraded = false;
                next.bgpBackupActive = false;
                next.reputation = clamp(next.reputation + 5);
                next.expansion = { ...next.expansion, ddosAttack: null };
              }
              return addLog(next, `💎 Aktivasi Benefit NalarPlay: ${itemId}`);
            });
          }}
          onUpgradeLicense={(nextTier: IspLicenseTier) => {
            const spec = LICENSE_SPECS[nextTier];
            setGame((prev) =>
              addLog(
                {
                  ...prev,
                  cash: prev.cash - spec.upgradeCost,
                  expansion: { ...prev.expansion, licenseTier: nextTier },
                },
                `🏛️ Legalitas perusahaan naik menjadi ${spec.label}!`,
              ),
            );
          }}
          onBuyCacheServer={(type) => {
            const cost = type === 'ggc' ? GGC_CACHE_COST : STEAM_CACHE_COST;
            setGame((prev) =>
              addLog(
                {
                  ...prev,
                  cash: prev.cash - cost,
                  expansion: {
                    ...prev.expansion,
                    hasGoogleGlobalCache: type === 'ggc' ? true : prev.expansion.hasGoogleGlobalCache,
                    hasSteamCache: type === 'steam' ? true : prev.expansion.hasSteamCache,
                  },
                },
                `🖥️ Memasang ${type === 'ggc' ? 'Google Global Cache' : 'Steam Cache'} di NOC!`,
              ),
            );
          }}
          onMitigateDdos={(method) => {
            setGame((prev) =>
              addLog(
                {
                  ...prev,
                  reputation: clamp(prev.reputation + 1),
                  expansion: { ...prev.expansion, ddosAttack: null },
                },
                `🛡️ Serangan DDoS berhasil diredam via ${method === 'blackhole' ? 'BGP Blackhole' : 'Firewall Filter'}!`,
              ),
            );
          }}
          onSignB2BContract={(contract: B2BContract) => {
            setGame((prev) =>
              addLog(
                {
                  ...prev,
                  expansion: {
                    ...prev.expansion,
                    b2bContracts: [...prev.expansion.b2bContracts, contract],
                  },
                },
                `🏢 Kontrak SLA B2B ditandatangani: ${contract.clientName}!`,
              ),
            );
          }}
          onTogglePeering={(partnerId) => {
            setGame((prev) => ({
              ...prev,
              expansion: {
                ...prev.expansion,
                peeringPartners: prev.expansion.peeringPartners.map((p) =>
                  p.id === partnerId ? { ...p, active: !p.active } : p,
                ),
              },
            }));
          }}
          onDeployWirelessLink={(link: WirelessPtpLink) => {
            const cost = link.frequency === '60GHz' ? 1250000 : 750000;
            setGame((prev) =>
              addLog(
                {
                  ...prev,
                  cash: prev.cash - cost,
                  expansion: {
                    ...prev.expansion,
                    wirelessLinks: [...prev.expansion.wirelessLinks, link],
                  },
                },
                `📡 Mendirikan ${link.name}!`,
              ),
            );
          }}
          onTuneWirelessChannel={(linkId) => {
            setGame((prev) => ({
              ...prev,
              expansion: {
                ...prev.expansion,
                wirelessLinks: prev.expansion.wirelessLinks.map((w) =>
                  w.id === linkId ? { ...w, channel: w.channel + 4, interferencePct: 8 } : w,
                ),
              },
            }));
            setNotice('Frekuensi radio digeser! Interferensi turun ke 8%.');
          }}
          onSelectLivery={(livery: FleetLiveryId) => {
            setGame((prev) => ({
              ...prev,
              expansion: { ...prev.expansion, fleetLivery: livery },
            }));
          }}
          onUnlockHdpeCash={() => {
            setGame((prev) =>
              addLog(
                {
                  ...prev,
                  cash: prev.cash - HDPE_DUCT_COST,
                  expansion: { ...prev.expansion, hdpePermitUnlocked: true },
                },
                '🚧 Izin Galian Ducting HDPE Bawah Tanah resmi terbit!',
              ),
            );
          }}
          onClaimWeeklyChallenge={() => {
            const reward = game.expansion.weeklyChallenge.rewardCoins;
            setGame((prev) =>
              addLog(
                {
                  ...prev,
                  expansion: {
                    ...prev.expansion,
                    weeklyChallenge: { ...prev.expansion.weeklyChallenge, completed: true },
                  },
                },
                `🏆 Tantangan Mingguan selesai! +${reward} Koin NalarPlay.`,
              ),
            );
            void claimReward(reward, game.reputation + 5);
          }}
          onClose={() => setExpansionTab(null)}
        />
      )}

      {job && (!job.needsLanCrimping || job.lanCableReady) && mikrotikTask && (
        <MikrotikSetupModal
          task={mikrotikTask}
          companyDomain={companyDomain}
          onComplete={finishJob}
          onClose={() => setJobId(null)}
        />
      )}
    </div>
    </>
  );
}

export default JuraganIspGame;
