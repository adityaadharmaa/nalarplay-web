'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  Cable,
  Cloud,
  CloudLightning,
  FastForward,
  Pause,
  Play,
  RadioTower,
  Save,
  Store,
  Sun,
  Ticket,
  Wifi,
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
import { IspWorld3DCanvas } from './juragan-isp/IspWorld3DCanvas';
import { LanCrimpingModal } from './juragan-isp/LanCrimpingModal';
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
const LABEL: Record<string, string> = {
  active: 'Aktif',
  opm_check: 'Cek redaman OPM',
  mikrotik_setup: 'Perlu krimping & MikroTik',
  upsell_pending: 'Minta router lantai 2',
  outage_cable: 'Gangguan kabel putus/redaman',
  outage_device: 'Gangguan perangkat/LAN',
};

const rupiah = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`;
const clamp = (n: number) => Math.max(0, Math.min(100, n));
const healthy = () => -(17 + Math.random() * 4);
const isPeak = (hour: number) => hour >= 19 && hour < 22;

const addLog = (g: Game, message: string): Game => ({
  ...g,
  logs: [{ id: `${Date.now()}-${Math.random()}`, message }, ...g.logs].slice(0, 8),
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
  onBack?: () => void;
  onCoinsEarned?: (coins: number) => void;
}

const BTN =
  'rounded-lg bg-[#64F7B8] px-3 py-2 text-xs font-bold text-[#051214] active:scale-95 disabled:opacity-40';
const ROW = 'flex items-center justify-between gap-3 border-b border-[#64F7B8]/15 py-3';

export function JuraganIspGame({ onBack, onCoinsEarned }: JuraganIspGameProps) {
  const [game, setGame] = useState<Game>(() => buildInitialState());
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [color, setColor] = useState('#64F7B8');
  const [speed, setSpeed] = useState(1);
  const [tab, setTab] = useState<'tiket' | 'tiang' | 'toko'>('tiket');
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [poleId, setPoleId] = useState<string | null>(null);
  const [cabling, setCabling] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);
  const [sag, setSag] = useState(5);
  const [jobId, setJobId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const rewarding = useRef(false);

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
    if (loading || !game.company || !speed || jobId) return;
    const timer = setInterval(() => setGame(tick), 3000 / speed);
    return () => clearInterval(timer);
  }, [loading, game.company, speed, jobId]);

  const save = async () => {
    setSaving(true);
    try {
      await api(SAVE_URL, 'PUT', { saveData: game as unknown as JuraganIspSaveState });
      setNotice('Progres tersimpan di cloud.');
    } catch {
      setNotice('Cloud tidak terjangkau. Progres tersimpan di perangkat.');
    }
    setSaving(false);
  };

  const claimReward = useCallback(
    async (coins: number, score: number) => {
      if (rewarding.current) return;
      rewarding.current = true;
      try {
        const s = await api<{ sessionId: string; nonce: string }>('/api/games/start', 'POST', {
          gameSlug: SLUG,
        });
        const r = await api<{ coins?: number; coinsAwarded?: number }>('/api/games/reward', 'POST', {
          gameSlug: SLUG,
          sessionId: s.sessionId,
          nonce: s.nonce,
          score: Math.round(score),
          coins,
        });
        const got = r?.coinsAwarded ?? r?.coins ?? 0;
        if (got > 0) {
          onCoinsEarned?.(got);
          setNotice(`+${got} Koin NalarPlay`);
        }
      } catch {
        setNotice('Pekerjaan selesai (mode tamu/offline).');
      } finally {
        rewarding.current = false;
      }
    },
    [onCoinsEarned],
  );

  const finishCable = (c: Customer) => {
    if (!draft.length) {
      return setNotice('Ketuk tiang ODP yang terbuka lalu ketuk rumah pelanggan.');
    }
    if (sag < 4.5) {
      return setNotice('Kabel terlalu rendah, bisa tersangkut truk! Minimal 4,5 m.');
    }
    const points = [
      pos(NOC_COORDINATES as unknown as Positioned),
      ...draft.map((id) => pos(game.poles.find((p) => p.id === id)!)),
      pos(c),
    ];
    const meters = Math.max(
      15,
      Math.ceil(points.slice(2).reduce((sum, p, i) => sum + distance(points[i + 1], p), 0)),
    );
    const clamps = draft.length + 1;
    const inv = game.inventory;
    if (inv.dropcoreMeters < meters || inv.sClampPcs < clamps || inv.ontUnits < 1) {
      return setNotice(`Stok kurang: butuh ${meters} m dropcore, ${clamps} S-clamp, 1 ONT.`);
    }
    const total = meters + distance(points[0], points[1]);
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
            attenuationDbm: attenuation(total),
            needsLanCrimping: true,
            lanCableReady: false,
          },
        ),
        `Kabel ${meters} m tersambung ke ${c.name}`,
      ),
    );
    setCabling(false);
    setDraft([]);
    setNotice('Kabel terpasang. Cek redaman OPM di daftar tiket.');
  };

  const selectCustomer = (id: string) => {
    const c = game.customers.find((x) => x.id === id);
    if (cabling && c && id === customerId) return finishCable(c);
    setCustomerId(id);
    setCabling(false);
    setDraft([]);
    setTab('tiket');
  };

  const selectPole = (id: string) => {
    setPoleId(id);
    const p = game.poles.find((x) => x.id === id);
    if (!cabling) return;
    if (!p?.unlocked) return setNotice('Tiang ini belum dibuka. Buka dulu di tab Tiang & ODP.');
    if (!draft.includes(id)) setDraft([...draft, id]);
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
      return setNotice('Butuh 1 router dan 10 m kabel LAN dari Toko & NOC.');
    }
    setJobId(c.id);
  };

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
  };

  const unlockPole = (p: Pole) => {
    const cost = p.unlockCost ?? 300000;
    if (game.cash < cost) return setNotice('Kas tidak cukup.');
    setGame({
      ...game,
      cash: game.cash - cost,
      poles: game.poles.map((x) =>
        x.id === p.id ? { ...x, isUnlocked: true, unlocked: true } : x,
      ),
    });
  };

  const shell = (children: ReactNode) => (
    <div className="mx-auto flex h-dvh w-full max-w-[480px] flex-col overflow-hidden bg-[#051214] text-[#e6fff5]">
      {children}
    </div>
  );

  if (loading) return shell(<p className="m-auto text-sm text-[#9cc9ba]">Memuat jaringan…</p>);

  if (!game.company) {
    return shell(
      <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-6">
        {onBack && (
          <button type="button" onClick={onBack} aria-label="Kembali" className="self-start">
            <ArrowLeft />
          </button>
        )}
        <Wifi size={48} style={{ color }} />
        <h1 className="text-3xl font-black">Bangun ISP rumahanmu</h1>
        <label className="text-sm">
          Nama perusahaan ISP
          <input
            value={name}
            maxLength={24}
            placeholder="Contoh: NalarNet Fiber"
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#64F7B8]/40 bg-transparent p-3 text-base outline-none focus:border-[#64F7B8]"
          />
        </label>
        <div className="flex gap-3" role="group" aria-label="Warna brand">
          {['#64F7B8', '#38BDF8', '#FBBF24', '#F472B6'].map((c) => (
            <button
              type="button"
              key={c}
              aria-label={`Warna ${c}`}
              aria-pressed={color === c}
              onClick={() => setColor(c)}
              className={`h-10 w-10 rounded-full ${color === c ? 'ring-4 ring-white' : ''}`}
              style={{ background: c }}
            />
          ))}
        </div>
        <p className="text-sm text-[#9cc9ba]">
          Modal awal {rupiah(game.cash)}. Stok: {game.inventory.dropcoreMeters} m dropcore,{' '}
          {game.inventory.sClampPcs} S-clamp, {game.inventory.ontUnits} ONT,{' '}
          {game.inventory.rj45Pcs} RJ45, {game.inventory.routerUnits} router.
        </p>
        <button
          type="button"
          className="rounded-xl bg-[#64F7B8] py-3 text-sm font-bold text-[#051214] active:scale-95 disabled:opacity-40"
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
          Mulai usaha
        </button>
      </div>,
    );
  }

  const perf = performanceOf(game);
  const WeatherIcon =
    game.weather === 'cerah' ? Sun : game.weather === 'mendung' ? Cloud : CloudLightning;
  const sorted = [...game.customers].sort(
    (a, b) => Number(TICKETS.includes(b.status)) - Number(TICKETS.includes(a.status)),
  );

  return shell(
    <>
      <header className="space-y-2 border-b border-[#64F7B8]/15 p-3 text-xs">
        <div className="flex items-center gap-2">
          {onBack && (
            <button type="button" onClick={onBack} aria-label="Kembali">
              <ArrowLeft size={18} />
            </button>
          )}
          <strong
            className="flex-1 truncate text-base"
            style={{ color: game.company.brandColor }}
          >
            {game.company.companyName}
          </strong>
          <button type="button" className={BTN} onClick={save} disabled={saving}>
            <Save size={13} className="mr-1 inline" />
            {saving ? 'Menyimpan' : 'Simpan'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <b>{rupiah(game.cash)}</b>
          <span>Rep {Math.round(game.reputation)}%</span>
          <span>
            Hari {game.day}, {String(game.hour).padStart(2, '0')}:00
          </span>
          <span>{Math.round(perf.pingMs)} ms</span>
          <span className="flex items-center gap-1">
            <WeatherIcon size={13} />
            {game.weather.replace('_', ' ')}
          </span>
          {isPeak(game.hour) && (
            <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
              JAM SIBUK
            </span>
          )}
        </div>

        <div className="flex gap-2">
          {(
            [
              [0, Pause, 'Jeda'],
              [1, Play, '1x'],
              [2, FastForward, '2x'],
            ] as const
          ).map(([v, Icon, label]) => (
            <button
              type="button"
              key={label}
              onClick={() => setSpeed(v)}
              aria-pressed={speed === v}
              className={`flex items-center gap-1 rounded px-3 py-1 ${
                speed === v ? 'bg-[#64F7B8] font-bold text-[#051214]' : 'bg-white/10'
              }`}
            >
              <Icon size={12} />
              {label}
            </button>
          ))}
        </div>
      </header>

      <div className="relative h-[40%] shrink-0">
        <IspWorld3DCanvas
          company={game.company as unknown as IspCompanyProfile}
          poles={game.poles as unknown as PoleNode[]}
          customers={game.customers as unknown as CustomerHouse[]}
          weather={game.weather as WeatherType}
          selectedPoleId={poleId}
          selectedCustomerId={customerId}
          cablingModeActive={cabling}
          draftPolePath={draft}
          onSelectPole={selectPole}
          onSelectCustomer={selectCustomer}
        />
        {notice && (
          <button
            type="button"
            onClick={() => setNotice('')}
            role="status"
            className="absolute inset-x-2 bottom-2 rounded-lg border border-[#64F7B8]/40 bg-[#051214]/95 p-2 text-left text-xs"
          >
            {notice}
          </button>
        )}
      </div>

      {cabling && (
        <div className="space-y-1 bg-[#0c2a2e] p-3 text-xs">
          <p>
            <Cable size={14} className="mr-1 inline text-[#64F7B8]" />
            {draft.length} tiang dipilih. Ketuk tiang ODP terbuka, tiang penghubung, lalu ketuk
            rumah pelanggan.
          </p>
          <label className="flex items-center gap-2">
            Tinggi {sag.toFixed(1)} m
            <input
              type="range"
              min={3.5}
              max={6}
              step={0.1}
              value={sag}
              onChange={(e) => setSag(+e.target.value)}
              className="flex-1 accent-[#64F7B8]"
            />
          </label>
          <button
            type="button"
            className="underline"
            onClick={() => {
              setCabling(false);
              setDraft([]);
            }}
          >
            Batalkan tarikan
          </button>
        </div>
      )}

      <main className="flex-1 overflow-y-auto px-3 text-sm">
        {tab === 'tiket' && (
          <>
            {sorted.map((c) => {
              const dbm = c.attenuationDbm;
              const opm = c.status === 'opm_check' || c.status === 'outage_cable';
              const setup = ['mikrotik_setup', 'upsell_pending', 'outage_device'].includes(
                c.status,
              );
              return (
                <div
                  key={c.id}
                  className={`${ROW} ${customerId === c.id ? 'bg-white/5 px-1' : ''}`}
                >
                  <button
                    type="button"
                    className="flex-1 text-left"
                    onClick={() => selectCustomer(c.id)}
                  >
                    <b>{c.name}</b>
                    <span className="block text-xs text-[#9cc9ba]">
                      {LABEL[c.status] ?? 'Menunggu kabel'}
                      {opm && dbm !== undefined && ` · OPM ${dbm.toFixed(1)} dBm`}
                    </span>
                  </button>
                  {opm ? (
                    (dbm ?? -28) < -24.5 ? (
                      <button
                        type="button"
                        className={BTN}
                        onClick={() => setGame(patch(game, c.id, { attenuationDbm: healthy() }))}
                      >
                        Fusion splicing
                      </button>
                    ) : (
                      <button type="button" className={BTN} onClick={() => checkOpm(c)}>
                        Sahkan redaman
                      </button>
                    )
                  ) : setup ? (
                    <button type="button" className={BTN} onClick={() => startJob(c)}>
                      Kerjakan
                    </button>
                  ) : (
                    c.status !== 'active' && (
                      <button
                        type="button"
                        className={BTN}
                        onClick={() => {
                          setCustomerId(c.id);
                          setDraft([]);
                          setCabling(true);
                          setNotice(`Ketuk tiang ODP di peta 3D lalu ketuk rumah ${c.name}.`);
                        }}
                      >
                        Tarik kabel
                      </button>
                    )
                  )}
                </div>
              );
            })}
            {!sorted.length && <p className="py-4 text-[#9cc9ba]">Belum ada calon pelanggan.</p>}
            {game.logs.map((l) => (
              <p key={l.id} className="pt-2 text-xs text-[#9cc9ba]">
                {l.message}
              </p>
            ))}
          </>
        )}

        {tab === 'tiang' &&
          game.poles.map((p) => (
            <div key={p.id} className={ROW}>
              <button type="button" onClick={() => selectPole(p.id)} className="flex-1 text-left">
                {p.name ?? p.id}
              </button>
              {p.unlocked ? (
                <span className="text-xs font-semibold text-[#64F7B8]">Terbuka</span>
              ) : (
                <button type="button" className={BTN} onClick={() => unlockPole(p)}>
                  Buka {rupiah(p.unlockCost ?? 300000)}
                </button>
              )}
            </div>
          ))}

        {tab === 'toko' && (
          <>
            <p className="pt-3 text-xs text-[#9cc9ba]">
              Upstream {game.upstreamMbps} Mbps · Dropcore {game.inventory.dropcoreMeters} m ·
              S-clamp {game.inventory.sClampPcs} · ONT {game.inventory.ontUnits} · RJ45{' '}
              {game.inventory.rj45Pcs} · Router {game.inventory.routerUnits} · LAN{' '}
              {game.inventory.lanCableMeters} m
            </p>
            {SHOP.map((i) => (
              <div key={i.id} className={ROW}>
                <div>
                  <b>{i.name}</b>
                  <span className="block text-xs text-[#9cc9ba]">{i.description}</span>
                </div>
                <button
                  type="button"
                  className={BTN}
                  disabled={game.cash < i.price}
                  onClick={() => buy(i)}
                >
                  {rupiah(i.price)}
                </button>
              </div>
            ))}
          </>
        )}
      </main>

      <nav className="grid grid-cols-3 border-t border-[#64F7B8]/20 pb-[env(safe-area-inset-bottom)] text-xs">
        {(
          [
            ['tiket', Ticket, 'Tiket & Pelanggan'],
            ['tiang', RadioTower, 'Tiang & ODP'],
            ['toko', Store, 'Toko & NOC'],
          ] as const
        ).map(([id, Icon, label]) => (
          <button
            type="button"
            key={id}
            onClick={() => setTab(id)}
            className={`flex flex-col items-center gap-1 py-2 ${
              tab === id ? 'text-[#64F7B8]' : 'text-white/60'
            }`}
          >
            <Icon size={18} />
            {label}
          </button>
        ))}
      </nav>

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
    </>,
  );
}

export default JuraganIspGame;
