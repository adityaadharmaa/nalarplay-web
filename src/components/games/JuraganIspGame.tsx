'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  Cable,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudLightning,
  Coins,
  FastForward,
  FileText,
  Pause,
  Play,
  RadioTower,
  Wand2,
  Save,
  Store,
  Sun,
  Ticket,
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
  MikrotikConfigTask,
  PoleNode,
  ShopItemSpec,
  SubscriptionPlanId,
  WeatherType,
} from './juragan-isp/types';
import {
  NOC_COORDINATES,
  SHOP_CATALOG,
  SUBSCRIPTION_PLANS,
  calculateCableAttenuation,
  calculateCableDistanceMeters,
  calculateNetworkPerformance,
  createInitialSaveState,
  shuffleWiresForMinigame,
} from './juragan-isp/constants';
import { IspWorld3DCanvas, getStreetAxes, segmentCrossesStreet } from './juragan-isp/IspWorld3DCanvas';
import { LanCrimpingModal } from './juragan-isp/LanCrimpingModal';
import { FusionSplicingModal } from './juragan-isp/FusionSplicingModal';
import { MikrotikSetupModal } from './juragan-isp/MikrotikSetupModal';

type XY = { x: number; z: number };
type Positioned = { x?: number; z?: number; position?: { x?: number; z?: number } };

type Customer = Positioned & {
  id: string;
  name: string;
  segment?: string;
  status: string;
  planId?: SubscriptionPlanId;
  satisfaction?: number;
  needsLanCrimping?: boolean;
  lanCableReady?: boolean;
  attenuationDbm?: number;
  cablePath?: string[];
  cablePathPoleIds?: string[];
  sagHeight?: number;
  hasSecondRouter?: boolean;
  mainWifiChannel?: 1 | 6 | 11;
  pppoeUser?: string;
  pppoePass?: string;
};

type Pole = Positioned & {
  id: string;
  name?: string;
  isUnlocked?: boolean;
  unlocked?: boolean;
  hasOdp?: boolean;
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
    reputation: r.reputation ?? 70,
    day: r.day ?? 1,
    hour: r.hour ?? 8,
    weather: r.weather ?? 'cerah',
    upstreamMbps: r.upstreamMbps ?? 100,
    hasTechnician: r.hasTechnician ?? false,
    inventory: {
      dropcoreMeters: 300,
      sClampPcs: 20,
      ontUnits: 3,
      rj45Pcs: 20,
      routerUnits: 1,
      lanCableMeters: 50,
      ...r.inventory,
    },
    poles: (r.poles ?? []).map((p, i) => {
      const open = p.unlocked ?? p.isUnlocked ?? i < 2;
      return { ...p, unlocked: open, isUnlocked: open };
    }),
    customers: (r.customers ?? []).map((c) => ({
      ...c,
      cablePathPoleIds: c.cablePathPoleIds ?? c.cablePath ?? [],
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
  const fn = calculateCableDistanceMeters as unknown as (...args: unknown[]) => number;
  try {
    const d = fn(a, b);
    if (Number.isFinite(d) && d > 0) return d;
  } catch {
    /* fallback */
  }
  try {
    const dArr = fn([a, b]);
    if (Number.isFinite(dArr) && dArr > 0) return dArr;
  } catch {
    /* fallback */
  }
  return Math.hypot(a.x - b.x, a.z - b.z) * 4;
}

function attenuation(meters: number) {
  const fn = calculateCableAttenuation as unknown as (m: number) => number;
  try {
    const d = fn(meters);
    if (Number.isFinite(d)) return d;
  } catch {
    /* fallback */
  }
  return -(18 + meters * 0.025);
}

function performanceOf(g: Game) {
  const active = g.customers.filter((c) => c.status === 'active').length;
  const fn = calculateNetworkPerformance as unknown as (s: unknown) => {
    pingMs?: number;
    latencyMs?: number;
    isCongested?: boolean;
  };
  try {
    const r = fn(g);
    if (r && typeof r === 'object') {
      return {
        pingMs: r.pingMs ?? r.latencyMs ?? 8 + active * 3,
        isCongested: r.isCongested ?? active * 20 > g.upstreamMbps,
      };
    }
  } catch {
    /* fallback */
  }
  return {
    pingMs: 8 + active * 3,
    isCongested: active * 20 > g.upstreamMbps,
  };
}

const SLUG = 'juragan-isp';
const SAVE_URL = `/api/games/${SLUG}/save`;
const LOCAL_KEY = 'juragan-isp-save';
const TICKETS = ['opm_check', 'mikrotik_setup', 'upsell_pending', 'outage_cable', 'outage_device'];

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  active: { label: 'ONLINE', cls: 'bg-emerald-100 text-emerald-800 border-emerald-400' },
  opm_check: { label: 'CEK OPM', cls: 'bg-amber-100 text-amber-900 border-amber-400' },
  mikrotik_setup: { label: 'SETUP MIKROTIK', cls: 'bg-sky-100 text-sky-900 border-sky-400' },
  upsell_pending: { label: 'UPSELL LT.2', cls: 'bg-purple-100 text-purple-900 border-purple-400' },
  outage_cable: { label: 'KABEL PUTUS', cls: 'bg-rose-100 text-rose-900 border-rose-400' },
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
  logs: [{ id: `${Date.now()}-${Math.random()}`, message }, ...g.logs].slice(0, 12),
});

const patch = (g: Game, id: string, p: Partial<Customer>): Game => ({
  ...g,
  customers: g.customers.map((c) => (c.id === id ? { ...c, ...p } : c)),
});

function tick(prev: Game): Game {
  let g: Game = { ...prev, hour: (prev.hour + 1) % 24 };
  if (g.hour === 0) {
    g.day += 1;
    if (g.day % 7 === 0) {
      const income = g.customers
        .filter((c) => c.status === 'active')
        .reduce((sum, c) => sum + monthly(planOf(c)), 0);
      const cost = g.upstreamMbps * 1000 + (g.hasTechnician ? 250000 : 0);
      g.cash += income - cost;
      g = addLog(g, `Tagihan hari ${g.day}: masuk ${rupiah(income)}, biaya ${rupiah(cost)}`);
    }
  }

  if (g.hour % 6 === 0) {
    const r = Math.random();
    g.weather = r < 0.6 ? 'cerah' : r < 0.85 ? 'mendung' : 'hujan_badai';
  }

  if (isPeak(g.hour) && performanceOf(g).isCongested) {
    g.reputation = clamp(g.reputation - 2);
    g.customers = g.customers.map((c) =>
      c.status === 'active' ? { ...c, satisfaction: clamp((c.satisfaction ?? 80) - 3) } : c,
    );
    if (g.hour === 19) {
      g = addLog(g, 'Jaringan padat di jam sibuk! Upgrade upstream di Toko & NOC.');
    }
  }

  const active = g.customers.filter((c) => c.status === 'active');
  const target = active[Math.floor(Math.random() * active.length)];
  const risk = g.weather === 'hujan_badai' ? 0.12 : g.weather === 'mendung' ? 0.04 : 0.015;

  if (target && Math.random() < risk) {
    const cable = Math.random() < 0.6;
    g = patch(
      g,
      target.id,
      cable
        ? { status: 'outage_cable', attenuationDbm: -(26 + Math.random() * 5) }
        : { status: 'outage_device', needsLanCrimping: true, lanCableReady: false },
    );
    g = addLog(g, `${target.name}: ${cable ? 'kabel bermasalah' : 'perangkat/LAN bermasalah'}`);
  } else if (target && !target.hasSecondRouter && Math.random() < 0.02) {
    g = patch(g, target.id, {
      status: 'upsell_pending',
      needsLanCrimping: true,
      lanCableReady: false,
    });
    g = addLog(g, `${target.name} minta router tambahan di lantai 2`);
  }

  const broken = g.customers.find((c) => c.status.startsWith('outage'));
  if (g.hasTechnician && broken && Math.random() < 0.35) {
    g = patch(g, broken.id, { status: 'active', attenuationDbm: healthy(), lanCableReady: true });
    g = addLog(g, `Teknisi memperbaiki rumah ${broken.name}`);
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

/* Gaya kartu neo-brutalist ala NalarSpace */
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
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [poleId, setPoleId] = useState<string | null>(null);
  const [cabling, setCabling] = useState(false);
  const [rerouting, setRerouting] = useState(false);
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
      const s = await api<{ sessionId?: string; id?: string; nonce?: string; session?: { id?: string; nonce?: string } }>(
        '/api/games/start',
        'POST',
        { gameSlug: SLUG },
      );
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

  /* Auto-pilih pelanggan pertama agar kartu misi bawah langsung informatif */
  useEffect(() => {
    if (!game.customers.length) return;
    if (!customerId || !game.customers.some((c) => c.id === customerId)) {
      const nextTarget =
        game.customers.find((c) => c.status !== 'active') ?? game.customers[0];
      setCustomerId(nextTarget.id);
    }
  }, [game.customers, customerId]);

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
        ...poleIds.map((id) => pos(game.poles.find((p) => p.id === id)!)),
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
    [game.poles],
  );

  const finishCable = (c: Customer) => {
    if (!draft.length) {
      return setNotice('Ketuk tiang terbuka di peta 3D untuk menggantung kabel.');
    }
    if (sag < 4.5) {
      return setNotice('Tinggi kabel minimal 4,5 m agar aman dari truk!');
    }
    const { meters, clamps, totalFromNoc } = estimateCable(c, draft);
    const routeCheck = checkRouteTidy(c, draft);
    const inv = game.inventory;

    if (rerouting) {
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
      setRerouting(false);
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
    setRerouting(false);
    setDraft([]);
    setNotice(
      routeCheck.tidy
        ? 'Kabel terpasang rapi di tiang! Periksa redaman OPM di kartu bawah.'
        : 'Kabel terpasang, namun melintang jalan (redaman tinggi). Bisa dirapikan kapan saja!',
    );
  };

  const selectCustomer = (id: string) => {
    const c = game.customers.find((x) => x.id === id);
    if (cabling && c && id === customerId) return finishCable(c);
    setCustomerId(id);
    setCabling(false);
    setRerouting(false);
    setDraft([]);
    setDrawer(null);
  };

  const selectPole = (id: string) => {
    setPoleId(id);
    const p = game.poles.find((x) => x.id === id);
    if (!cabling) {
      if (p) {
        setNotice(
          `${p.name ?? p.id} • ${p.unlocked ? (p.hasOdp ? 'Tiang ODP Terbuka' : 'Tiang Gantung Terbuka') : 'Terkunci'}`,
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
        c.status === 'outage_cable' ? { status: 'active' } : { status: 'mikrotik_setup' },
      ),
    );
    if (c.status === 'outage_cable') void claimReward(10, game.reputation);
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

  const job = game.customers.find((c) => c.id === jobId) ?? null;

  const finishJob = () => {
    if (!job) return;
    const upsell = job.status === 'upsell_pending';
    const install = job.status === 'mikrotik_setup';
    const fee = install ? planOf(job)?.installFee ?? 250000 : upsell ? 350000 : 0;
    const inv = game.inventory;
    setGame(
      addLog(
        patch(
          {
            ...game,
            cash: game.cash + fee,
            reputation: clamp(game.reputation + 3),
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
            satisfaction: 90,
            lanCableReady: true,
            hasSecondRouter: upsell || job.hasSecondRouter,
          },
        ),
        `${job.name} online${fee ? `, ${rupiah(fee)} masuk kas` : ''}`,
      ),
    );
    setJobId(null);
    void claimReward(install ? 25 : upsell ? 20 : 10, game.reputation + 3);
  };

  const companyDomain = useMemo(() => {
    const raw = game.company?.companyName ?? 'juraganisp';
    return `${raw.toLowerCase().replace(/[^a-z0-9]/g, '') || 'juraganisp'}.net`;
  }, [game.company?.companyName]);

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

    if (/upstream|bandwidth/.test(key)) next.upstreamMbps += item.quantity ?? 100;
    else if (/teknisi|technician|npc/.test(key)) {
      if (game.hasTechnician) return setNotice('Teknisi sudah direkrut.');
      next.hasTechnician = true;
    } else if (/dropcore/.test(key)) add('dropcoreMeters', 100);
    else if (/clamp/.test(key)) add('sClampPcs', 10);
    else if (/\b(ont|onu)\b/.test(key.replace(/[_-]/g, ' '))) add('ontUnits', 1);
    else if (/rj45|konektor|connector/.test(key)) add('rj45Pcs', 10);
    else if (/router/.test(key)) add('routerUnits', 1);
    else if (/lan|utp/.test(key)) add('lanCableMeters', 50);
    else return setNotice('Barang ini belum dikenali sistem stok.');

    setGame(addLog(next, `Beli ${item.name}`));
    setNotice(`Berhasil membeli ${item.name}`);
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
        `Membuka ${p.name ?? p.id}`,
      ),
    );
    setNotice(`${p.name ?? p.id} terbuka!`);
  };

  /* Layar Setup Perusahaan (senada dengan tema NalarSpace) */
  const streets = useMemo(
    () =>
      getStreetAxes([
        NOC_COORDINATES,
        ...game.poles.map(pos),
        ...game.customers.map(pos),
      ]),
    [game.poles, game.customers],
  );

  const checkRouteTidy = useCallback(
    (c: Customer, poleIds: string[]) => {
      if (!poleIds.length) {
        return { tidy: false, crossesRoad: false, tooFar: false, reason: 'Belum ada tiang dipilih' };
      }
      const lastPole = game.poles.find((p) => p.id === poleIds[poleIds.length - 1]);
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
    [game.poles, streets],
  );

  const buildAutoTidyPath = useCallback(
    (c: Customer): string[] => {
      const unlocked = game.poles.filter((p) => p.unlocked);
      if (!unlocked.length) return [];
      const cPos = pos(c);
      // Pilih tiang terbuka terdekat di sisi jalan yang sama dengan rumah pelanggan
      const sameSide = unlocked.filter((p) => !segmentCrossesStreet(pos(p), cPos, streets));
      const pool = sameSide.length ? sameSide : unlocked;
      const nearest = pool.reduce((best, p) => {
        const dP = Math.hypot(pos(p).x - cPos.x, pos(p).z - cPos.z);
        const dB = Math.hypot(pos(best).x - cPos.x, pos(best).z - cPos.z);
        return dP < dB ? p : best;
      });

      // Telusuri rantai tiang dari ODP sumber ke tiang terdekat rumah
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
      return chain;
    },
    [game.poles, streets],
  );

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

  const perf = performanceOf(game);



  const WeatherIcon =
    game.weather === 'cerah' ? Sun : game.weather === 'mendung' ? Cloud : CloudLightning;

  const sortedCustomers = [...game.customers].sort(
    (a, b) => Number(b.status !== 'active') - Number(a.status !== 'active'),
  );
  const selectedCustomer =
    game.customers.find((c) => c.id === customerId) ?? sortedCustomers[0] ?? null;

  const pendingCount = game.customers.filter((c) => c.status !== 'active').length;
  const activeCount = game.customers.filter((c) => c.status === 'active').length;
  const unlockedPolesCount = game.poles.filter((p) => p.unlocked).length;

  const weeklyIncome = game.customers
    .filter((c) => c.status === 'active')
    .reduce((sum, c) => sum + monthly(planOf(c)), 0);
  const weeklyCost = game.upstreamMbps * 1000 + (game.hasTechnician ? 250000 : 0);
  const weeklyNet = weeklyIncome - weeklyCost;

  const cycleCustomer = (dir: -1 | 1) => {
    if (!sortedCustomers.length) return;
    const idx = sortedCustomers.findIndex((c) => c.id === selectedCustomer?.id);
    const nextIdx = (idx + dir + sortedCustomers.length) % sortedCustomers.length;
    setCustomerId(sortedCustomers[nextIdx].id);
    setCabling(false);
    setRerouting(false);
    setDraft([]);
  };

  const draftEstimate =
    selectedCustomer && cabling ? estimateCable(selectedCustomer, draft) : null;

  /* Tentukan aksi utama pada tombol CTA besar di bawah */
  const renderBottomAction = () => {
    if (!selectedCustomer) return null;
    const c = selectedCustomer;
    const plan = planOf(c);
    const installFee = plan?.installFee ?? 250000;
    const dbm = c.attenuationDbm ?? -28;

    if (c.status === 'opm_check' || c.status === 'outage_cable') {
      if (dbm < -24.5) {
        return (
          <button
            type="button"
            className={`${CTA_BASE} bg-[#FF5A5F] text-white`}
            onClick={() => setSplicingId(c.id)}
          >
            ⚡ Fusion Splicing ({dbm.toFixed(1)} dBm)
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
          ? ` (+${rupiah(installFee)})`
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
            setCabling(true);
            setNotice(`Ketuk tiang ODP terbuka di peta 3D untuk ${c.name}.`);
          }}
        >
          🔌 Tarik Kabel Fiber (+{rupiah(installFee)})
        </button>
      );
    }

    return (
      <button
        type="button"
        className={`${CTA_BASE} bg-white text-[#0B1E22]`}
        onClick={() => {
          const nextTicket = game.customers.find((x) => x.status !== 'active');
          if (nextTicket) {
            setCustomerId(nextTicket.id);
          } else {
            setDrawer('tiang');
          }
        }}
      >
        {pendingCount > 0
          ? `✨ Pelanggan Online • Lanjut Tiket (${pendingCount})`
          : '🌟 Semua Pelanggan Online • Buka Tiang Baru'}
      </button>
    );
  };

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#5EA7C4] select-none">
      {/* 1. KANVAS 3D LAYAR PENUH (100% VIEWPORT) */}
      <div className="absolute inset-0">
        {!jobId && !splicingId && (
        <IspWorld3DCanvas
          company={game.company as unknown as IspCompanyProfile}
          poles={game.poles as unknown as PoleNode[]}
          customers={game.customers as unknown as CustomerHouse[]}
          weather={game.weather as WeatherType}
          selectedPoleId={poleId}
          selectedCustomerId={selectedCustomer?.id ?? customerId}
          cablingModeActive={cabling}
          draftPolePath={draft}
          onSelectPole={selectPole}
          onSelectCustomer={selectCustomer}
        />
        )}
      </div>

      {/* 2. HUD ATAS MENGAMBANG (GAYA NALARSPACE) */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 mx-auto max-w-[520px] space-y-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        {/* Baris 1: Portal + Simpan di Kiri | Reputasi & Ping di Kanan */}
        <div className="flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-2">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className={`${PILL} flex items-center gap-1.5 px-3.5 py-2 text-xs font-black`}
              >
                <ArrowLeft size={15} strokeWidth={2.75} />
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
          </div>

          <div className={`${PILL} pointer-events-auto flex items-center gap-2 px-3 py-1.5 text-xs font-black`}>
            <span>Rep {Math.round(game.reputation)}%</span>
            <div className="h-2.5 w-14 overflow-hidden rounded-full border border-[#0B1E22] bg-slate-200">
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

        {/* Baris 2: Kartu Nama Perusahaan ISP di Kiri | Kartu Saldo Kas & Koin di Kanan */}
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

        {/* Baris 3: Kontrol Waktu (|| 1x 2x 4x) + Pill Cuaca & Upstream */}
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
            onClick={() => setDrawer('toko')}
            className={`${PILL} pointer-events-auto flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-extrabold ${
              isPeak(game.hour) && perf.isCongested ? 'bg-rose-500 text-white' : ''
            }`}
          >
            <Zap size={12} />
            {isPeak(game.hour) && perf.isCongested
              ? 'PADAT!'
              : `${activeCount}/${Math.floor(game.upstreamMbps / 20)} Slot`}
          </button>
        </div>

        {/* Notifikasi Toast Ringkas di Bawah HUD */}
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

      {/* 3. DOCK TOMBOL VERTIKAL DI SISI KANAN (GAYA NALARSPACE) */}
      <div className="pointer-events-none absolute right-3 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-2.5">
        {(
          [
            { id: 'tiket', icon: Ticket, label: 'Tiket', badge: pendingCount > 0 ? pendingCount : null },
            { id: 'tiang', icon: RadioTower, label: 'Tiang', badge: `${unlockedPolesCount}/${game.poles.length}` },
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

      {/* 4. PANEL LACI (BOTTOM SHEET) SAAT MENU KANAN DIKETUK */}
      {drawer && (
        <div className="absolute inset-0 z-30 flex flex-col justify-end bg-[#0B1E22]/45 backdrop-blur-[1px]">
          <div
            className="flex-1"
            onClick={() => setDrawer(null)}
            aria-hidden="true"
          />
          <div className="mx-auto flex max-h-[68dvh] w-full max-w-[520px] flex-col rounded-t-3xl border-t-2 border-x-2 border-[#0B1E22] bg-white text-[#0B1E22] shadow-2xl">
            <div className="flex items-center justify-between border-b-2 border-[#0B1E22]/10 px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#2EC4B6]" />
                <h2 className="text-sm font-black uppercase tracking-wide">
                  {drawer === 'tiket' && `Daftar Pelanggan & Tiket (${game.customers.length})`}
                  {drawer === 'tiang' && `Jaringan Tiang & ODP (${unlockedPolesCount}/${game.poles.length})`}
                  {drawer === 'toko' && 'Toko Material & Upgrade NOC'}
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
                        <div className="truncate text-sm font-black">{c.name}</div>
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

              {drawer === 'tiang' &&
                game.poles.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#0B1E22] bg-white p-3 shadow-[0_2px_0_#0B1E22]"
                  >
                    <div>
                      <div className="text-sm font-black">{p.name ?? p.id}</div>
                      <div className="text-xs font-bold text-slate-500">
                        {p.unlocked ? 'Siap distribusi kabel dropcore' : 'Perluas jangkauan area'}
                      </div>
                    </div>
                    {p.unlocked ? (
                      <span className="rounded-full border border-emerald-500 bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-800">
                        Terbuka
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={game.cash < (p.unlockCost ?? 300000)}
                        onClick={() => unlockPole(p)}
                        className="rounded-xl border-2 border-[#0B1E22] bg-[#FF9F1C] px-3 py-2 text-xs font-black text-[#0B1E22] shadow-[0_2px_0_#0B1E22] disabled:opacity-40"
                      >
                        Buka {rupiah(p.unlockCost ?? 300000)}
                      </button>
                    )}
                  </div>
                ))}

              {drawer === 'toko' && (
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

              {drawer === 'log' && (
                <>
                  <div className="rounded-2xl border-2 border-[#0B1E22] bg-slate-50 p-3 text-xs font-bold">
                    <div className="flex justify-between">
                      <span>Pendapatan Langganan (tiap 7 hari)</span>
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

      {/* 5. KARTU MISI AKTIF + TOMBOL CTA BESAR DI BAWAH (GAYA NALARSPACE) */}
      {!drawer && selectedCustomer && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 mx-auto max-w-[520px] space-y-2.5 p-3 pb-[max(0.85rem,env(safe-area-inset-bottom))]">
          {cabling ? (
            /* Mode Tarik / Gantung & Rapikan Kabel di Tiang */
            (() => {
              const draftTidy = checkRouteTidy(selectedCustomer, draft);
              return (
                <div className={`${CARD} pointer-events-auto space-y-2.5 p-3.5`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-black">
                      <Cable size={15} className="text-amber-600" />
                      <span>
                        {rerouting ? 'Rapikan Kabel' : 'Gantung Kabel'} ➔ {selectedCustomer.name}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const autoPath = buildAutoTidyPath(selectedCustomer);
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

                  {/* Chip urutan tiang yang digantungi kabel */}
                  <div className="flex flex-wrap items-center gap-1 text-[10px] font-black">
                    <span className="rounded bg-slate-200 px-1.5 py-0.5 text-slate-700">ODP</span>
                    {draft.map((pid, idx) => (
                      <button
                        type="button"
                        key={`${pid}-${idx}`}
                        onClick={() => setDraft(draft.filter((x) => x !== pid))}
                        className="rounded border border-[#0B1E22] bg-emerald-100 px-1.5 py-0.5 text-emerald-900"
                        title="Ketuk untuk melepas gantungan tiang ini"
                      >
                        ➔ {pid.replace('pole-', 'T#')} ×
                      </button>
                    ))}
                    <span className="rounded bg-sky-100 px-1.5 py-0.5 text-sky-900">➔ Rumah</span>
                  </div>

                  <div className="text-[11px] font-bold text-slate-600">
                    {draft.length === 0 ? (
                      'Ketuk tiang-tiang di peta 3D secara berurutan atau tekan Auto-Gantung.'
                    ) : (
                      <>
                        <span className={draftTidy.tidy ? 'text-emerald-700' : 'text-amber-700'}>
                          {draftTidy.reason}
                        </span>
                        <div className="mt-0.5 text-slate-600">
                          {rerouting
                            ? `Total rute: ~${draftEstimate?.meters ?? 0}m • Stok: ${game.inventory.dropcoreMeters}m dropcore, ${game.inventory.sClampPcs} clamp`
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
                        setRerouting(false);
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
                      {rerouting ? 'Simpan Jalur Rapi' : 'Pasang Kabel Sekarang'}
                    </button>
                  </div>
                </div>
              );
            })()
          ) : (
            /* Kartu Pelanggan Terpilih + Tombol Aksi Utama */
            (() => {
              const existingPoles = selectedCustomer.cablePathPoleIds ?? selectedCustomer.cablePath ?? [];
              const hasCable = existingPoles.length > 0;
              const existingTidy = hasCable ? checkRouteTidy(selectedCustomer, existingPoles) : null;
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
                  <div className="truncate text-sm font-black leading-tight text-[#0B1E22]">
                    {selectedCustomer.name}
                  </div>
                  <div className="mt-0.5 truncate text-xs font-bold text-slate-600">
                    {planOf(selectedCustomer)?.name ?? 'Paket Fiber'} ({planOf(selectedCustomer)?.speedMbps ?? 30} Mbps) •{' '}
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
                  <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-2 text-[11px]">
                    <span
                      className={`font-extrabold ${
                        existingTidy?.tidy ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {existingTidy?.tidy
                        ? `🪢 Rapi di ${existingPoles.length} tiang`
                        : '⚠️ Kabel melintang jalan / jauh'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setDraft([...existingPoles]);
                        setSag(selectedCustomer.sagHeight ?? 5.0);
                        setRerouting(true);
                        setCabling(true);
                        setNotice(`Ketuk tiang untuk merapikan jalur kabel ${selectedCustomer.name}.`);
                      }}
                      className="flex items-center gap-1 rounded-lg border border-[#0B1E22] bg-amber-100 px-2.5 py-1 text-[10px] font-black text-[#0B1E22] active:scale-95"
                    >
                      <Cable size={11} />
                      Rapikan Kabel
                    </button>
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

      {/* 6. MODAL MINI-GAME KRIMPING LAN & MIKROTIK */}
      {splicingCustomer && (
        <FusionSplicingModal
          customerName={splicingCustomer.name}
          currentDbm={splicingCustomer.attenuationDbm ?? -28}
          onComplete={(newDbm) => {
            setGame((g) =>
              addLog(
                patch(g, splicingCustomer.id, { attenuationDbm: newDbm }),
                `Fusion splicing ${splicingCustomer.name} selesai (${newDbm.toFixed(1)} dBm)`,
              ),
            );
            setNotice(`Fusion splicing selesai! Redaman kini ${newDbm.toFixed(1)} dBm.`);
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
