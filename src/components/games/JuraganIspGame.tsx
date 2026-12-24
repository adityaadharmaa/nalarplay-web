'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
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
  ShieldCheck,
  Store,
  Sun,
  Ticket,
  Wand2,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import type {
  CustomerHouse,
  IspCompanyProfile,
  JuraganIspSaveState,
  LanCrimpingTask,
  MarketingCampaignState,
  MikrotikConfigTask,
  PoleNode,
  RegionId,
  ShopItemSpec,
  SubscriptionPlanId,
  WeatherType,
} from './juragan-isp/types';
import {
  INITIAL_MARKETING,
  NEW_POLE_COST,
  NOC_COORDINATES,
  ODP_UPGRADE_COST,
  SHOP_CATALOG,
  SUBSCRIPTION_PLANS,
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
import { MikrotikSetupModal } from './juragan-isp/MikrotikSetupModal';

type XY = { x: number; z: number };
type Positioned = { x?: number; z?: number; position?: { x?: number; z?: number } };

type Customer = Positioned & {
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
  hasSecondRouter?: boolean;
  mainWifiChannel?: 1 | 6 | 11;
  pppoeUser?: string;
  pppoePass?: string;
  isDedicatedB2B?: boolean;
  slaUptime?: number;
  faultDistanceMeters?: number;
};

type Pole = Positioned & {
  id: string;
  name?: string;
  label?: string;
  regionId?: RegionId;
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
  company: CompanyState | null;
  cash: number;
  reputation: number;
  day: number;
  hour: number;
  weather: 'cerah' | 'mendung' | 'hujan_badai';
  activeRegion: RegionId;
  villaBranchUnlocked: boolean;
  marketing: MarketingCampaignState;
  upstreamMbps: number;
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
const monthly = (p?: Plan) => p?.monthlyFee ?? p?.monthlyPrice ?? p?.price ?? 150000;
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

  return {
    ...r,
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
    upstreamMbps: r.upstreamMbps ?? r.noc?.upstreamMbps ?? 200,
    hasTechnician: r.hasTechnician ?? (r.noc?.technicianCount ?? 0) > 0,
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
  const r = calculateNetworkPerformance(
    g.customers as unknown as CustomerHouse[],
    g.upstreamMbps,
    g.hour,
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
  outage_device: { label: 'GANGGUAN LAN', cls: 'bg-rose-100 text-rose-900 border-rose-400' },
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
  logs: [{ id: `${Date.now()}-${Math.random()}`, message }, ...g.logs].slice(0, 16),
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

    // 1. Tagihan mingguan dari seluruh wilayah aktif (Kota Utama + Cabang Villa)
    if (g.day % 7 === 0) {
      const income = g.customers
        .filter((c) => c.status === 'active')
        .reduce((sum, c) => sum + monthly(planOf(c)), 0);
      const cost = g.upstreamMbps * 600 + (g.hasTechnician ? 250000 : 0);
      g.cash += income - cost;
      g = addLog(g, `Tagihan hari ${g.day}: masuk ${rupiah(income)}, biaya ${rupiah(cost)}`);
    }

    // 2. Spawn calon pelanggan dinamis jika slot antrean < 4 dan reputasi cukup
    const spawnInterval = mkt.freeInstallDaysLeft > 0 ? 1 : 2;
    if (g.day % spawnInterval === 0 && g.reputation >= 55) {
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
  }

  // 3. Tekanan kompetitor ISP saat jam sibuk padat atau gangguan dibiarkan lama
  const perf = performanceOf(g);
  const unresolvedOutages = g.customers.filter((c) => c.status.startsWith('outage')).length;
  if ((isPeak(g.hour) && perf.isCongested) || unresolvedOutages >= 2) {
    g.reputation = clamp(g.reputation - 2);
    g.marketing = {
      ...g.marketing,
      rivalSharePct: Math.min(65, (g.marketing.rivalSharePct ?? 18) + 1),
    };
    g.customers = g.customers.map((c) =>
      c.status === 'active' ? { ...c, satisfaction: clamp((c.satisfaction ?? 80) - 3) } : c,
    );
    if (g.hour === 19) {
      g = addLog(
        g,
        `Ping melonjak! ${g.marketing.rivalName} merebut pangsa pasar (${g.marketing.rivalSharePct}%).`,
      );
    }
  }

  // 4. Gangguan cuaca & Failover Otomatis jalur backup B2B
  const active = g.customers.filter((c) => c.status === 'active');
  const target = active[Math.floor(Math.random() * active.length)];
  const risk = g.weather === 'hujan_badai' ? 0.11 : g.weather === 'mendung' ? 0.035 : 0.012;

  if (target && Math.random() < risk) {
    const cable = Math.random() < 0.62;
    const hasBackup = (target.backupCablePathPoleIds?.length ?? 0) > 0;
    if (cable && target.isDedicatedB2B && hasBackup) {
      g = addLog(
        g,
        `🛡️ Auto-Failover B2B: Jalur backup menjaga ${target.name} tetap ONLINE (SLA 99%)!`,
      );
    } else {
      const faultMeter = 18 + Math.floor(Math.random() * 88);
      const slaPenalty = target.isDedicatedB2B ? 5 : 0;
      if (slaPenalty) g.reputation = clamp(g.reputation - slaPenalty);
      g = patch(
        g,
        target.id,
        cable
          ? {
              status: 'outage_cable',
              attenuationDbm: -(27 + Math.random() * 4),
              faultDistanceMeters: faultMeter,
              slaUptime: Math.max(85, (target.slaUptime ?? 100) - 2),
            }
          : { status: 'outage_device', needsLanCrimping: true, lanCableReady: false },
      );
      g = addLog(
        g,
        `${target.name}: ${
          cable ? `kabel putus (~${faultMeter}m, cek OTDR)` : 'perangkat/LAN bermasalah'
        }`,
      );
    }
  } else if (target && !target.isDedicatedB2B && !target.hasSecondRouter && Math.random() < 0.018) {
    g = patch(g, target.id, {
      status: 'upsell_pending',
      needsLanCrimping: true,
      lanCableReady: false,
    });
    g = addLog(g, `${target.name} minta router tambahan di lantai 2`);
  }

  const broken = g.customers.find((c) => c.status.startsWith('outage'));
  if (g.hasTechnician && broken && Math.random() < 0.35) {
    g = patch(g, broken.id, {
      status: 'active',
      attenuationDbm: healthy(),
      lanCableReady: true,
      faultDistanceMeters: undefined,
    });
    g = addLog(g, `Teknisi memperbaiki jaringan ${broken.name}`);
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
  const [game, setGame] = useState<Game>(() => buildInitialState());
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [color, setColor] = useState('#64F7B8');
  const [speed, setSpeed] = useState(1);
  const [drawer, setDrawer] = useState<'tiket' | 'tiang' | 'toko' | 'log' | null>(null);
  const [shopTab, setShopTab] = useState<'material' | 'promo'>('material');
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [poleId, setPoleId] = useState<string | null>(null);
  const [cabling, setCabling] = useState(false);
  const [placingPole, setPlacingPole] = useState(false);
  const [draftPolePos, setDraftPolePos] = useState<XY | null>(null);
  const [returnToCablingAfterPole, setReturnToCablingAfterPole] = useState(false);
  const [cablingTargetMode, setCablingTargetMode] = useState<'primary' | 'reroute' | 'backup'>('primary');
  const [draft, setDraft] = useState<string[]>([]);
  const [sag, setSag] = useState(5.0);
  const [jobId, setJobId] = useState<string | null>(null);
  const [splicingId, setSplicingId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [coinsDisplay, setCoinsDisplay] = useState<number>(portalCoins ?? 0);
  const rewarding = useRef(false);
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
    let alive = true;
    (async () => {
      let saved: Partial<Game> | undefined;
      try {
        const r = await api<{ saveData?: Game; state?: Game }>(SAVE_URL);
        saved = r?.saveData ?? r?.state;
      } catch {
        /* mode tamu/offline */
      }
      if (!saved?.company) {
        try {
          saved = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? 'null') ?? undefined;
        } catch {
          /* abaikan */
        }
      }
      if (!alive) return;
      if (saved?.company) setGame(normalize(saved));
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (loading || !game.company) return;
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(game));
    } catch {
      /* abaikan */
    }
  }, [game, loading]);

  useEffect(() => {
    if (loading || !game.company || !speed || jobId || splicingId) return;
    const timer = setInterval(() => setGame(tick), 3000 / speed);
    return () => clearInterval(timer);
  }, [loading, game.company, speed, jobId, splicingId]);

  const regionPoles = useMemo(
    () => game.poles.filter((p) => (p.regionId ?? 'kota_utama') === game.activeRegion),
    [game.poles, game.activeRegion],
  );

  const regionCustomers = useMemo(
    () => game.customers.filter((c) => (c.regionId ?? 'kota_utama') === game.activeRegion),
    [game.customers, game.activeRegion],
  );

  // Hitung port ODP terpakai secara akurat dari jalur utama + backup pelanggan di wilayah aktif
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
    try {
      await api(SAVE_URL, 'PUT', { saveData: game as unknown as JuraganIspSaveState });
      setNotice('Progres tersimpan di cloud.');
    } catch {
      setNotice('Tersimpan lokal di perangkat.');
    }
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
              attenuationDbm: attenuation(totalFromNoc) - penaltyDbm,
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
            attenuationDbm: attenuation(totalFromNoc) - penaltyDbm,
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
        const used = portUsageMap.get(p.id) ?? 0;
        const cap = p.odpCapacity ?? 8;
        setNotice(
          `${p.label ?? p.name ?? p.id} • ${
            p.unlocked ? (p.hasOdp ? `ODP ${used}/${cap} Port` : 'Tiang Gantung Terbuka') : 'Terkunci'
          }`,
        );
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
    setJobId(c.id);
  };

  const splicingCustomer = game.customers.find((c) => c.id === splicingId) ?? null;

  const finishJob = () => {
    if (!job) return;
    const upsell = job.status === 'upsell_pending';
    const install = job.status === 'mikrotik_setup';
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
            inventory: upsell
              ? {
                  ...inv,
                  routerUnits: inv.routerUnits - 1,
                  lanCableMeters: inv.lanCableMeters - 10,
                }
              : inv,
          },
          job.id,
          {
            status: 'active',
            satisfaction: 94,
            lanCableReady: true,
            hasSecondRouter: upsell || job.hasSecondRouter,
          },
        ),
        `${job.name} online${fee ? `, ${rupiah(fee)} masuk kas` : freePromo ? ' (Promo Gratis Pasang +5% Rep)' : ''}`,
      ),
    );
    setJobId(null);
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
    else if (/teknisi|technician|npc/.test(key)) {
      if (game.hasTechnician) return setNotice('Teknisi sudah direkrut.');
      next.hasTechnician = true;
    } else if (/dropcore/.test(key)) add('dropcoreMeters', 250);
    else if (/clamp/.test(key)) add('sClampPcs', 20);
    else if (/\b(ont|onu)\b/.test(key.replace(/[_-]/g, ' '))) add('ontUnits', 2);
    else if (/rj45|konektor|connector/.test(key)) add('rj45Pcs', 20);
    else if (/router/.test(key)) add('routerUnits', 2);
    else if (/lan|utp/.test(key)) add('lanCableMeters', 100);
    else return setNotice('Barang ini belum dikenali sistem stok.');

    setGame(addLog(next, `Beli ${item.name}`));
    setNotice(`Berhasil membeli ${item.name}`);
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
    setNotice('Ketuk titik tanah di peta 3D untuk memilih lokasi tiang baru.');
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
      label: `Tiang Ekspansi #${idx} (ODP)`,
      regionId: game.activeRegion,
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
  const activeCount = game.customers.filter((c) => c.status === 'active').length;
  const unlockedPolesCount = regionPoles.filter((p) => p.unlocked).length;

  const weeklyIncome = game.customers
    .filter((c) => c.status === 'active')
    .reduce((sum, c) => sum + monthly(planOf(c)), 0);
  const weeklyCost = game.upstreamMbps * 600 + (game.hasTechnician ? 250000 : 0);
  const weeklyNet = weeklyIncome - weeklyCost;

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

    if (c.status === 'opm_check' || c.status === 'outage_cable') {
      if (dbm < -24.5) {
        return (
          <button
            type="button"
            className={`${CTA_BASE} bg-[#FF5A5F] text-white`}
            onClick={() => setSplicingId(c.id)}
          >
            {c.status === 'outage_cable'
              ? `📡 Lacak OTDR & Splicing (${dbm.toFixed(1)} dBm)`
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
          🛠️ Krimping & Setup MikroTik{bonusLabel}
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
    <div className="fixed inset-0 overflow-hidden bg-[#5EA7C4] select-none">
      {/* 1. KANVAS 3D LAYAR PENUH */}
      <div className="absolute inset-0">
        {!jobId && !splicingId && (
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
            <span className="text-[11px] font-extrabold text-slate-600">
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
            <div className="mt-1 inline-flex items-center gap-1 rounded-full border border-[#0B1E22] bg-amber-100 px-2 py-0.5 text-[10px] font-black text-[#0B1E22]">
              <Coins size={11} className="text-amber-600" />
              {coinsDisplay.toLocaleString('id-ID')}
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
        </div>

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
            { id: 'tiang', icon: RadioTower, label: 'Tiang', badge: `${unlockedPolesCount}/${regionPoles.length}` },
            { id: 'toko', icon: Store, label: 'Toko', badge: null },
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
              <span className="absolute -left-1.5 -top-1.5 rounded-full border border-[#0B1E22] bg-[#FF9F1C] px-1.5 py-0.2 text-[9px] font-black text-[#0B1E22]">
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
          <div className="mx-auto flex max-h-[70dvh] w-full max-w-[520px] flex-col rounded-t-3xl border-t-2 border-x-2 border-[#0B1E22] bg-white text-[#0B1E22] shadow-2xl">
            <div className="flex items-center justify-between border-b-2 border-[#0B1E22]/10 px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#2EC4B6]" />
                <h2 className="text-sm font-black uppercase tracking-wide">
                  {drawer === 'tiket' &&
                    `Pelanggan ${game.activeRegion === 'kota_utama' ? 'Kota' : 'Villa'} (${regionCustomers.length})`}
                  {drawer === 'tiang' && `Tiang, ODP & Ekspansi (${unlockedPolesCount}/${regionPoles.length})`}
                  {drawer === 'toko' && 'Toko Material, NOC & Marketing'}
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
                  const badge = STATUS_BADGE[c.status] ?? {
                    label: 'BUTUH KABEL',
                    cls: 'bg-amber-100 text-amber-900 border-amber-400',
                  };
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
                        </div>
                        <div className="mt-0.5 text-xs font-bold text-slate-600">
                          {p?.name ?? 'Paket Fiber'} ({p?.speedMbps ?? 30} Mbps) •{' '}
                          <span className="text-emerald-700">{rupiahShort(monthly(p))}/mgg</span>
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
                      Tanam Tiang ({rupiahShort(NEW_POLE_COST).replace('+', '')})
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
                    return (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 rounded-2xl border-2 border-[#0B1E22] bg-white p-3 shadow-[0_2px_0_#0B1E22]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-black">{p.label ?? p.name ?? p.id}</div>
                          <div className="text-xs font-bold text-slate-500">
                            {p.unlocked
                              ? p.hasOdp
                                ? `ODP Terpakai: ${used}/${cap} Port`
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
                        ) : canUpgradeOdp ? (
                          <button
                            type="button"
                            disabled={game.cash < ODP_UPGRADE_COST}
                            onClick={() => upgradeOdpCapacity(p)}
                            className="shrink-0 rounded-xl border-2 border-[#0B1E22] bg-sky-200 px-2.5 py-1.5 text-[11px] font-black text-[#0B1E22] disabled:opacity-40"
                          >
                            ODP 1:16 ({rupiahShort(ODP_UPGRADE_COST).replace('+', '')})
                          </button>
                        ) : (
                          <span className="shrink-0 rounded-full border border-emerald-500 bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-800">
                            Aktif
                          </span>
                        )}
                      </div>
                    );
                  })}
                </>
              )}

              {drawer === 'toko' && (
                <>
                  <div className="grid grid-cols-2 gap-1.5 rounded-2xl border-2 border-[#0B1E22] bg-slate-100 p-1 text-xs font-black">
                    <button
                      type="button"
                      onClick={() => setShopTab('material')}
                      className={`rounded-xl py-2 ${
                        shopTab === 'material' ? 'bg-[#0B1E22] text-white' : 'text-[#0B1E22]'
                      }`}
                    >
                      Material & NOC
                    </button>
                    <button
                      type="button"
                      onClick={() => setShopTab('promo')}
                      className={`rounded-xl py-2 ${
                        shopTab === 'promo' ? 'bg-[#0B1E22] text-white' : 'text-[#0B1E22]'
                      }`}
                    >
                      Promo & Kompetitor
                    </button>
                  </div>

                  {shopTab === 'material' ? (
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
                  ) : (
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
                      <span>Pendapatan Langganan (Semua Wilayah)</span>
                      <span className="text-emerald-700">+{rupiah(weeklyIncome)}</span>
                    </div>
                    <div className="mt-1 flex justify-between">
                      <span>Biaya Bandwidth & Teknisi</span>
                      <span className="text-rose-600">-{rupiah(weeklyCost)}</span>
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
                  <span>Pilih Lokasi Tanam Tiang ODP</span>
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
                  Ketuk area tanah hijau di peta 3D untuk menggeser tiang.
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

      {/* 5. KARTU MISI AKTIF + TOMBOL CTA BESAR DI BAWAH */}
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
                      className={`w-12 text-right ${sag >= 4.5 ? 'text-emerald-700' : 'text-rose-600'}`}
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
                            {rupiahShort(monthly(planOf(selectedCustomer)))}/mgg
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

                    {hasCable && (
                      <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-200 pt-2 text-[11px]">
                        <span
                          className={`font-extrabold ${
                            existingTidy?.tidy ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {existingTidy?.tidy
                            ? `🪢 Rapi di ${existingPoles.length} tiang`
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

      {/* 6. MODAL MEJA KERJA 3D & MIKROTIK */}
      {splicingCustomer && (
        <FusionSplicingModal
          customerName={splicingCustomer.name}
          currentDbm={splicingCustomer.attenuationDbm ?? -28}
          faultDistanceMeters={
            splicingCustomer.status === 'outage_cable'
              ? (splicingCustomer.faultDistanceMeters ?? 42)
              : undefined
          }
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

      {job && (!job.needsLanCrimping || job.lanCableReady) && mikrotikTask && (
        <MikrotikSetupModal
          task={mikrotikTask}
          companyDomain={companyDomain}
          onComplete={finishJob}
          onClose={() => setJobId(null)}
        />
      )}
    </div>
  );
}

export default JuraganIspGame;
