'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown, ArrowLeft, ArrowUp, Coins, Dices, FileCheck2, FlaskConical, Hammer,
  Lock, Orbit, Rocket, RotateCcw, Satellite, Settings, Sparkles, Trash2, Trophy, Video, Volume2,
  VolumeX, Warehouse, Wind, X, Zap,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import Spaceport3DCanvas from './nalar-space/Spaceport3DCanvas';
import { spaceSound } from './nalar-space/soundEngine';
import {
  AGENCY_LEVELS,
  CONTRACT_POOL,
  LANDING_RESERVE,
  MAX_STACK_PARTS,
  RESEARCH_NODES,
  ROCKET_PARTS,
  SIM_MINUTES_PER_SECOND,
  SPACEPORT_FACILITIES,
  STARTER_STACK,
  STAR_MILESTONES,
  analyzeContractFit,
  buildAscentProfile,
  buildOptimalStackForContract,
  computeLevelFromXp,
  computeRocketSpecs,
  createDefaultFacilityLevels,
  createInitialSpaceSave,
  findPart,
  formatAgencyCash,
  formatAltitude,
  formatDuration,
  formatSimClock,
  generateContractsForLevel,
  getConstructionDurationSec,
  getConstructionXp,
  getDiscountedCost,
  getFacilityEffects,
  getFacilityUpgradeCost,
  getPartById,
  getSpeedUpCoins,
  getWindKnots,
  splitStages,
} from './nalar-space/constants';
import type { AscentSample } from './nalar-space/constants';
import type {
  ActiveConstruction,
  ActiveResearchJob,
  AgencyContract,
  ComputedRocketSpecs,
  FacilityEffects,
  FacilityId,
  FlightTelemetry,
  NalarSpaceSaveState,
  RadialBooster,
  RocketPartCategory,
  SimSpeed,
} from './nalar-space/types';

interface NalarSpaceGameProps {
  portalCoins: number;
  portalDiamonds?: number;
  initialSaveData?: Record<string, unknown> | null;
  onExit: () => void;
  onSaveProgress: (saveData: Record<string, unknown>, highScore: number) => Promise<void>;
  onSpendPortalCoins: (amount: number, reason: string, gameSlug?: string) => Promise<number>;
  onCoinsChanged?: (nextCoins: number) => void;
}

const LOCAL_BACKUP_KEY = 'nalarplay_nalarspace_local_backup';

type SpaceModal = 'hangar' | 'build' | 'contracts' | 'research' | 'starmap' | 'settings' | null;

const CARD = 'border-2 border-slate-900 bg-white text-slate-900 shadow-[0_3px_0_#0f172a]';
const BTN =
  'border-2 border-slate-900 font-extrabold shadow-[0_3px_0_#0f172a] transition-transform active:translate-y-[2px] active:shadow-[0_1px_0_#0f172a] disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600';

const BURN_SECONDS = 7;
const SEP_SECONDS = 1.6;
const BOOSTER_RETURN_SECONDS = 11;
const FREEFALL_SECONDS = 6;
const LANDING_BURN_SECONDS = 3.5;

const NAME_PREFIX = ['Garuda', 'Nusantara', 'Komodo', 'Rajawali', 'Bintang', 'Merapi', 'Cendrawasih', 'Samudra'];
const NAME_SUFFIX = ['Aerospace', 'Orbital', 'Space Agency', 'Astronautics', 'Launch Works', 'Antariksa'];
const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)];
const randomAgencyName = () => `${pick(NAME_PREFIX)} ${pick(NAME_SUFFIX)}`;

/** Konversi save sistem 5 slot lama ke part modular. */
const LEGACY_UPPER: Record<string, string[]> = {
  'upper-leo': ['tank-vac-s', 'engine-vac', 'decoupler-tr18'],
  'upper-cryo': ['core-orbital', 'engine-cryo', 'decoupler-heavy'],
  'upper-starship': ['core-antimatter', 'engine-ion', 'decoupler-heavy'],
};

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  const n = Number(value ?? fallback);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function normalizeFacilities(raw: unknown): Record<FacilityId, number> {
  const levels = createDefaultFacilityLevels();
  const source = asRecord(raw);
  for (const f of SPACEPORT_FACILITIES) {
    levels[f.id] = Math.round(clampNumber(source[f.id], f.startLevel, f.startLevel, f.maxLevel));
  }
  return levels;
}

function normalizeRocket(raw: Record<string, unknown>): { rocketStack: string[]; radialBooster: RadialBooster } {
  const isStackPart = (id: string) => {
    const part = findPart(id);
    return Boolean(part && part.category !== 'booster');
  };
  let stack: string[] = [];
  let radial: RadialBooster = { partId: 'booster-twin', count: 0 };

  if (Array.isArray(raw.rocketStack)) {
    stack = raw.rocketStack.map(String).filter(isStackPart).slice(0, MAX_STACK_PARTS);
    const r = asRecord(raw.radialBooster);
    const count = r.count === 2 || r.count === 4 ? r.count : 0;
    if (findPart(String(r.partId))?.category === 'booster') radial = { partId: String(r.partId), count };
  } else if (raw.loadout) {
    const old = asRecord(raw.loadout);
    stack = [String(old.nose), ...(LEGACY_UPPER[String(old.upper)] || []), String(old.core), String(old.engine)]
      .filter(isStackPart);
    if (findPart(String(old.booster))?.category === 'booster') radial = { partId: String(old.booster), count: 2 };
  }
  return { rocketStack: stack.length ? stack : [...STARTER_STACK], radialBooster: radial };
}

function normalizeSave(raw?: Record<string, unknown> | null): NalarSpaceSaveState {
  const base = createInitialSpaceSave();
  if (!raw || typeof raw !== 'object') return base;
  const now = Date.now();
  const xp = Math.max(0, Number(raw.xp || 0));
  const level = computeLevelFromXp(xp);
  const totalLaunches = Math.max(0, Number(raw.totalLaunches || 0));

  const oldParts = Array.isArray(raw.unlockedParts) ? raw.unlockedParts.map(String) : [];
  const unlocked = Array.from(
    new Set([...base.unlockedParts, ...oldParts.flatMap((id) => LEGACY_UPPER[id] || [id])])
  ).filter((id) => findPart(id));

  const savedIds = Array.isArray(raw.availableContracts)
    ? raw.availableContracts.map((c) => String(asRecord(c).id))
    : [];
  const known = CONTRACT_POOL.filter((c) => savedIds.includes(c.id) && c.minAgencyLevel <= level);
  const contracts = known.length ? known : generateContractsForLevel(level);

  const research: ActiveResearchJob[] = (Array.isArray(raw.activeResearch) ? raw.activeResearch : []).map(
    (entry, i) => {
      const job = asRecord(entry);
      const legacyDuration = (Number(job.endsAtMs) - Number(job.startedAtMs)) / 1000;
      const legacyRemaining = (Number(job.endsAtMs) - now) / 1000;
      return {
        slotIndex: Number(job.slotIndex || i + 1),
        nodeId: String(job.nodeId),
        targetLevel: Number(job.targetLevel || 1),
        durationSec: clampNumber(job.durationSec ?? legacyDuration, 1, 1, 86400),
        remainingSec: clampNumber(job.remainingSec ?? legacyRemaining, 0, 0, 86400),
      };
    }
  );

  const constructions: ActiveConstruction[] = (
    Array.isArray(raw.activeConstructions) ? raw.activeConstructions : []
  )
    .map((entry) => {
      const job = asRecord(entry);
      return {
        facilityId: String(job.facilityId) as FacilityId,
        targetLevel: Number(job.targetLevel || 1),
        durationSec: clampNumber(job.durationSec, 60, 1, 86400),
        remainingSec: clampNumber(job.remainingSec, 0, 0, 86400),
      };
    })
    .filter((job) => SPACEPORT_FACILITIES.some((f) => f.id === job.facilityId));

  const speed = Number(raw.simSpeed);

  return {
    agencyName:
      typeof raw.agencyName === 'string' && raw.agencyName.trim() ? raw.agencyName.trim() : base.agencyName,
    hasNamedAgency:
      typeof raw.hasNamedAgency === 'boolean' ? raw.hasNamedAgency : xp > 0 || totalLaunches > 0,
    cash: Math.max(0, Number(raw.cash ?? base.cash)),
    xp,
    level,
    highestAltitudeKm: Math.max(0, Number(raw.highestAltitudeKm || 0)),
    totalLaunches,
    satellitesInOrbit: Math.max(0, Number(raw.satellitesInOrbit || 0)),
    astronautsReturned: Math.max(0, Number(raw.astronautsReturned || 0)),
    unlockedParts: unlocked,
    ...normalizeRocket(raw),
    activeContractId:
      typeof raw.activeContractId === 'string' && contracts.some((c) => c.id === raw.activeContractId)
        ? raw.activeContractId
        : contracts[0]?.id || null,
    availableContracts: contracts,
    completedContractIds: Array.isArray(raw.completedContractIds) ? raw.completedContractIds.map(String) : [],
    researchLevels: asRecord(raw.researchLevels) as Record<string, number>,
    researchSlotsUnlocked: Math.min(3, Math.max(2, Number(raw.researchSlotsUnlocked || 2))),
    activeResearch: research,
    activeConstructions: constructions,
    simSpeed: ([0, 1, 2, 4].includes(speed) ? speed : 1) as SimSpeed,
    lastTickMs: clampNumber(raw.lastTickMs, now, 0, now),
    claimedMilestones: Array.isArray(raw.claimedMilestones) ? raw.claimedMilestones.map(String) : [],
    selectedDestinationId:
      typeof raw.selectedDestinationId === 'string' ? raw.selectedDestinationId : 'ms-cloud',
    facilityLevels: normalizeFacilities(raw.facilityLevels),
    simDay: Math.floor(clampNumber(raw.simDay, 1, 1, 1_000_000)),
    simMinutes: clampNumber(raw.simMinutes, 480, 0, 1439),
    reputation: Math.round(clampNumber(raw.reputation, 50, 0, 100)),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date(0).toISOString(),
  };
}

function getPassivePerSec(state: NalarSpaceSaveState): number {
  const fx = getFacilityEffects(state.facilityLevels);
  const satTech = state.researchLevels['res-orbital-income'] || 0;
  return Math.round(state.satellitesInOrbit * (8 + satTech * 18) * fx.satelliteIncomeMult + fx.padIncomePerSec);
}

/** Majukan seluruh timer sesuai waktu nyata yang berlalu dikali kecepatan simulasi. */
function advanceSimulation(prev: NalarSpaceSaveState, now: number) {
  const elapsed = Math.max(0, (now - prev.lastTickMs) / 1000);
  const jobSec = elapsed * prev.simSpeed;
  // Pendapatan & jam tidak menumpuk selama gim ditutup
  const liveSec = Math.min(elapsed, 5) * prev.simSpeed;
  const total = prev.simMinutes + SIM_MINUTES_PER_SECOND * liveSec;

  const researchLevels = { ...prev.researchLevels };
  const facilityLevels = { ...prev.facilityLevels };
  let xp = prev.xp;
  const finished: string[] = [];

  const activeResearch: ActiveResearchJob[] = [];
  for (const job of prev.activeResearch) {
    const remainingSec = job.remainingSec - jobSec;
    if (remainingSec > 0) activeResearch.push({ ...job, remainingSec });
    else {
      researchLevels[job.nodeId] = job.targetLevel;
      finished.push(`Riset Lv.${job.targetLevel} selesai.`);
    }
  }

  const activeConstructions: ActiveConstruction[] = [];
  for (const job of prev.activeConstructions) {
    const remainingSec = job.remainingSec - jobSec;
    if (remainingSec > 0) activeConstructions.push({ ...job, remainingSec });
    else {
      facilityLevels[job.facilityId] = job.targetLevel;
      const gained = getConstructionXp(job.durationSec);
      xp += gained;
      const name = SPACEPORT_FACILITIES.find((f) => f.id === job.facilityId)?.name;
      finished.push(`${name} Lv.${job.targetLevel} selesai dibangun. +${gained} XP`);
    }
  }

  const next: NalarSpaceSaveState = {
    ...prev,
    cash: prev.cash + Math.round(getPassivePerSec(prev) * liveSec),
    xp,
    simDay: prev.simDay + Math.floor(total / 1440),
    simMinutes: total % 1440,
    researchLevels,
    facilityLevels,
    activeResearch,
    activeConstructions,
    lastTickMs: now,
  };
  return { next, finished };
}

function finalizeSave(prev: NalarSpaceSaveState, next: NalarSpaceSaveState): NalarSpaceSaveState {
  const level = computeLevelFromXp(next.xp);
  return {
    ...next,
    level,
    availableContracts: level > prev.level ? generateContractsForLevel(level) : next.availableContracts,
    updatedAt: new Date().toISOString(),
  };
}

function writeLocal(state: NalarSpaceSaveState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_BACKUP_KEY, JSON.stringify(state));
  } catch {}
}

function createIdleTelemetry(specs: ComputedRocketSpecs, targetKm: number): FlightTelemetry {
  return {
    phase: 'idle',
    countdownSec: 0,
    altitudeKm: 0,
    targetAltitudeKm: targetKm,
    maxPossibleKm: specs.effectiveMaxKm,
    velocityKmS: 0,
    fuelPct: 100,
    stage1FuelPct: 100,
    stage2FuelPct: specs.stages.length > 1 ? 100 : 0,
    stageIndex: 0,
    stageCount: specs.stages.length,
    boostersSeparated: false,
    boosterReturnProgress: 0,
    pitchDeg: 0,
    stageSeparated: false,
    stageSepAnimProgress: 0,
    orbitProgress: 0,
    deployAnimProgress: 0,
    satelliteDeployed: false,
    reachedContractAltitude: false,
    heatShieldActive: false,
    parachuteDeployed: false,
    landingLegsProgress: 0,
    landingBurnActive: false,
    usesParachuteOnly: false,
    launchDurationSec: 0,
  };
}

/** Data misi yang dibekukan saat peluncuran agar tidak berubah di tengah penerbangan. */
interface Mission {
  specs: ComputedRocketSpecs;
  profile: AscentSample[][];
  contract: AgencyContract | null;
  effects: FacilityEffects;
  researchLevels: Record<string, number>;
  reputation: number;
  fuelPaid: number;
  boosterCount: number;
  xpAtLaunch: number;
  /** progres 0..1 dalam fase berjalan */
  t: number;
  lastBeep: number;
}

export default function NalarSpaceGame({
  portalCoins,
  initialSaveData,
  onExit,
  onSaveProgress,
  onSpendPortalCoins,
  onCoinsChanged,
}: NalarSpaceGameProps) {
  const [save, setSave] = useState<NalarSpaceSaveState>(() => {
    const cloud = normalizeSave(initialSaveData);
    if (typeof window !== 'undefined') {
      try {
        const rawLocal = window.localStorage.getItem(LOCAL_BACKUP_KEY);
        if (rawLocal) {
          const local = normalizeSave(JSON.parse(rawLocal) as Record<string, unknown>);
          if (!initialSaveData || local.updatedAt >= cloud.updatedAt) return local;
        }
      } catch {}
    }
    return cloud;
  });

  const [livePortalCoins, setLivePortalCoins] = useState(portalCoins);
  const [modal, setModal] = useState<SpaceModal>(null);
  const [focusFacility, setFocusFacility] = useState<FacilityId | null>(null);
  const [category, setCategory] = useState<RocketPartCategory>('tank');
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [followBooster, setFollowBooster] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [muted, setMuted] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [busyReward, setBusyReward] = useState(false);

  const sessionTicketRef = useRef<{ sessionId: string; nonce: string } | null>(null);
  const missionRef = useRef<Mission | null>(null);
  const speedRef = useRef<SimSpeed>(save.simSpeed);
  speedRef.current = save.simSpeed;
  const simSpeed = save.simSpeed;

  useEffect(() => {
    setLivePortalCoins(portalCoins);
  }, [portalCoins]);

  useEffect(() => {
    return () => {
      spaceSound.stopEngineRumble();
    };
  }, []);

  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    spaceSound.setMuted(next);
    if (!next) spaceSound.playUiClick(740);
  };

  const showNotice = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(t);
  }, [toast]);

  const refreshSessionTicket = useCallback(async () => {
    try {
      const res = await apiFetch<{
        ok?: boolean;
        sessionId?: string;
        session_id?: string;
        nonce?: string;
      }>('/api/games/start', {
        method: 'POST',
        body: JSON.stringify({ gameSlug: 'nalar-space' }),
      });
      const sessionId = res?.sessionId || res?.session_id || '';
      const nonce = res?.nonce || '';
      if (sessionId && nonce) {
        sessionTicketRef.current = { sessionId, nonce };
      }
    } catch {}
  }, []);

  useEffect(() => {
    void refreshSessionTicket();
  }, [refreshSessionTicket]);

  const awardPortalCoins = useCallback(
    async (coinsToAward: number, highScore: number) => {
      if (coinsToAward <= 0) return;
      try {
        if (!sessionTicketRef.current) {
          await refreshSessionTicket();
        }
        const ticket = sessionTicketRef.current;
        if (!ticket) return;
        const clamped = Math.min(250, Math.max(1, Math.round(coinsToAward)));
        const res = await apiFetch<{
          ok?: boolean;
          wallet?: { coins?: number; diamonds?: number };
        }>('/api/games/reward', {
          method: 'POST',
          body: JSON.stringify({
            gameSlug: 'nalar-space',
            sessionId: ticket.sessionId,
            nonce: ticket.nonce,
            coins: clamped,
            score: Math.round(highScore),
          }),
        });
        sessionTicketRef.current = null;
        void refreshSessionTicket();
        if (typeof res?.wallet?.coins === 'number') {
          setLivePortalCoins(res.wallet.coins);
          onCoinsChanged?.(res.wallet.coins);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('nalarplay:wallet-updated', { detail: res.wallet })
            );
          }
        }
      } catch {}
    },
    [onCoinsChanged, refreshSessionTicket]
  );

  const commitSave = useCallback(
    (updater: (prev: NalarSpaceSaveState) => NalarSpaceSaveState) => {
      setSave((prev) => {
        const finalState = finalizeSave(prev, updater(prev));
        writeLocal(finalState);
        void onSaveProgress(
          finalState as unknown as Record<string, unknown>,
          Math.max(finalState.highestAltitudeKm, finalState.xp)
        ).catch(() => {});
        return finalState;
      });
    },
    [onSaveProgress]
  );

  const specs = useMemo(
    () => computeRocketSpecs(save.rocketStack, save.radialBooster, save.researchLevels),
    [save.rocketStack, save.radialBooster, save.researchLevels]
  );
  const effects = useMemo(() => getFacilityEffects(save.facilityLevels), [save.facilityLevels]);
  const fuelCost = getDiscountedCost(specs.buildCost, effects.fuelDiscount);
  const windKnots = getWindKnots(save.simDay, save.simMinutes);
  const passivePerHour = getPassivePerSec(save) * (60 / SIM_MINUTES_PER_SECOND);

  const activeContract = useMemo(
    () =>
      save.availableContracts.find((c) => c.id === save.activeContractId) || save.availableContracts[0] || null,
    [save.availableContracts, save.activeContractId]
  );
  const contractFit = useMemo(() => analyzeContractFit(specs, activeContract), [specs, activeContract]);
  const selectedMilestone =
    STAR_MILESTONES.find((m) => m.id === save.selectedDestinationId) || STAR_MILESTONES[0];
  const currentLevelTier = AGENCY_LEVELS.find((t) => t.level === save.level) || AGENCY_LEVELS[0];
  const nextLevelTier = AGENCY_LEVELS.find((t) => t.level === save.level + 1) || null;
  const targetKm = activeContract?.targetAltitudeKm || selectedMilestone.altitudeKm;

  const [telemetry, setTelemetry] = useState<FlightTelemetry>(() => createIdleTelemetry(specs, targetKm));
  const flightRef = useRef<FlightTelemetry>(telemetry);

  const applyTelemetry = (next: FlightTelemetry) => {
    flightRef.current = next;
    setTelemetry(next);
  };

  useEffect(() => {
    if (flightRef.current.phase !== 'idle') return;
    applyTelemetry(createIdleTelemetry(specs, targetKm));
  }, [specs, targetKm]);

  // Jam simulasi, pendapatan pasif, riset, dan konstruksi
  useEffect(() => {
    const timer = window.setInterval(() => {
      setSave((prev) => {
        if (!prev.hasNamedAgency) return { ...prev, lastTickMs: Date.now() };
        const { next, finished } = advanceSimulation(prev, Date.now());
        if (finished.length === 0) {
          if (next.activeConstructions.length || next.activeResearch.length) writeLocal(next);
          return next;
        }
        const final = finalizeSave(prev, next);
        writeLocal(final);
        void onSaveProgress(
          final as unknown as Record<string, unknown>,
          Math.max(final.highestAltitudeKm, final.xp)
        ).catch(() => {});
        window.setTimeout(() => {
          spaceSound.playSuccessFanfare();
          setToast(finished.join(' '));
        }, 0);
        return final;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [onSaveProgress]);

  const finishFlight = (mission: Mission, flight: FlightTelemetry): FlightTelemetry => {
    const { specs: ms, contract, effects: fx } = mission;
    const reachedKm = Math.min(flight.maxPossibleKm, flight.targetAltitudeKm);
    const reachedTarget = flight.reachedContractAltitude;
    const crewed = ms.payloadKind === 'crew' || ms.payloadKind === 'lander';
    const satOk = contract?.type !== 'satellite' || flight.satelliteDeployed;
    const crewOk = !contract?.requiresSafeReturn || crewed;
    const succeeded = Boolean(contract && reachedTarget && satOk && crewOk);

    const contractBonus = 1 + (mission.researchLevels['res-contract'] || 0) * 0.12;
    const recoveryBonus = 1 + (mission.researchLevels['res-recovery'] || 0) * 0.1;
    const logKm = Math.log10(Math.max(2, reachedKm));
    const flightCash = Math.round((45 + logKm * 95) * recoveryBonus * fx.flightCashMult);
    const contractCash = succeeded
      ? Math.round((contract?.rewardCash || 0) * contractBonus * (1 + (mission.reputation - 50) / 500))
      : 0;
    const refund = Math.round(mission.fuelPaid * fx.landingRefundPct);
    const cashEarned = flightCash + contractCash + refund;
    const xpEarned = Math.round(
      ((reachedTarget ? 20 + logKm * 20 : 10) + (succeeded ? contract?.rewardXp || 0 : 0)) * fx.xpMult
    );
    const reputationDelta = succeeded ? 4 : reachedTarget ? 1 : -3;
    const coins = succeeded ? contract?.rewardPortalCoins || 5 : reachedTarget ? 3 : 1;

    commitSave((s) => {
      const completed =
        succeeded && contract
          ? Array.from(new Set([...s.completedContractIds, contract.id]))
          : s.completedContractIds;
      return {
        ...s,
        cash: s.cash + cashEarned,
        xp: s.xp + xpEarned,
        highestAltitudeKm: Math.max(s.highestAltitudeKm, reachedKm),
        totalLaunches: s.totalLaunches + 1,
        satellitesInOrbit: s.satellitesInOrbit + (flight.satelliteDeployed ? 1 : 0),
        astronautsReturned: s.astronautsReturned + (crewed && reachedTarget ? 1 : 0),
        completedContractIds: completed,
        activeContractId: succeeded
          ? s.availableContracts.find((c) => !completed.includes(c.id))?.id || s.activeContractId
          : s.activeContractId,
        reputation: Math.min(100, Math.max(0, s.reputation + reputationDelta)),
      };
    });
    void awardPortalCoins(coins, Math.max(reachedKm, mission.xpAtLaunch + xpEarned));
    if (succeeded || reachedTarget) window.setTimeout(() => spaceSound.playSuccessFanfare(), 240);

    let summary = `Ketinggian ${formatAltitude(reachedKm)}. +${formatAgencyCash(cashEarned)} dan +${xpEarned} XP`;
    if (succeeded && contract) summary = `Kontrak "${contract.title}" sukses. +${formatAgencyCash(cashEarned)} dan +${xpEarned} XP`;
    else if (contract && !reachedTarget) summary = `Jangkauan roket (${formatAltitude(flight.maxPossibleKm)}) belum mencapai target ${formatAltitude(flight.targetAltitudeKm)}. +${xpEarned} XP`;
    else if (contract && !satOk) summary = `Target tercapai, tetapi satelit belum di-deploy. +${xpEarned} XP`;
    else if (contract && !crewOk) summary = `Kontrak ini mewajibkan kapsul astronot. +${xpEarned} XP`;

    return {
      ...flight,
      outcomeTitle: succeeded ? 'MISI & KONTRAK SUKSES!' : 'PENDARATAN SELESAI',
      outcomeSummary: summary,
      outcomeSuccess: succeeded || reachedTarget,
    };
  };

  /** Satu langkah fisika penerbangan; dt sudah dikalikan kecepatan simulasi. */
  const stepFlight = (mission: Mission, prev: FlightTelemetry, dt: number): FlightTelemetry => {
    const next: FlightTelemetry = { ...prev, launchDurationSec: prev.launchDurationSec + dt };
    const count = Math.max(1, prev.stageCount);
    const multi = count > 1;
    const ceiling = Math.min(prev.maxPossibleKm, prev.targetAltitudeKm);
    const reserve = LANDING_RESERVE * 100;

    if (prev.stageSeparated || prev.boostersSeparated) {
      next.stageSepAnimProgress = Math.min(1, prev.stageSepAnimProgress + dt * 0.65);
    }
    if (multi && prev.stageSeparated && prev.boosterReturnProgress < 1) {
      const q = Math.min(1, prev.boosterReturnProgress + dt / BOOSTER_RETURN_SECONDS);
      next.boosterReturnProgress = q;
      if (q > 0.75) next.stage1FuelPct = reserve * (1 - (q - 0.75) / 0.25);
    }

    const enterOrbit = () => {
      mission.t = 0;
      next.phase = 'orbiting';
      next.altitudeKm = ceiling;
      next.velocityKmS = ceiling >= 80 ? 7.8 : 0.05;
      next.pitchDeg = 90;
      next.orbitProgress = 0;
      next.reachedContractAltitude = ceiling >= prev.targetAltitudeKm * 0.99;
      if (mission.boosterCount && !prev.boostersSeparated) {
        next.boostersSeparated = true;
        next.stageSepAnimProgress = 0;
      }
    };
    const enterDescent = () => {
      mission.t = 0;
      next.phase = 'reentry';
      next.pitchDeg = 0;
      next.landingBurnActive = false;
    };

    switch (prev.phase) {
      case 'countdown': {
        next.countdownSec = Math.max(0, prev.countdownSec - dt);
        const whole = Math.ceil(next.countdownSec);
        if (whole < mission.lastBeep && whole >= 1) {
          mission.lastBeep = whole;
          spaceSound.playCountdownBeep(false);
        }
        if (next.countdownSec <= 0) {
          spaceSound.playCountdownBeep(true);
          mission.t = 0;
          next.phase = 'ascent';
        }
        break;
      }
      case 'ascent': {
        mission.t = Math.min(1, mission.t + dt / BURN_SECONDS);
        const u = mission.t;
        const samples = mission.profile[prev.stageIndex];
        const sample = samples[Math.round(u * (samples.length - 1))];
        const lastStage = mission.profile[mission.profile.length - 1];
        const endHeight = Math.max(1, lastStage[lastStage.length - 1].heightM);
        next.altitudeKm = Math.max(prev.altitudeKm, ceiling * Math.min(1, sample.heightM / endHeight));
        next.velocityKmS = Math.max(0.02, sample.velocityKmS);
        const overall = (prev.stageIndex + u) / count;
        next.pitchDeg = overall <= 0.15 ? 0 : Math.min(68, ((overall - 0.15) / 0.85) * 68);
        const burnt = 100 - (100 - reserve) * u;
        if (prev.stageIndex === 0) next.stage1FuelPct = burnt;
        else next.stage2FuelPct = 100 - ((100 - reserve) * (prev.stageIndex - 1 + u)) / (count - 1);
        next.fuelPct = prev.stageIndex === 0 ? next.stage1FuelPct : next.stage2FuelPct;

        if (!multi && mission.boosterCount && !prev.boostersSeparated && u >= 0.6) {
          spaceSound.playStageSep();
          next.boostersSeparated = true;
          next.stageSepAnimProgress = 0;
        }
        if (u >= 1) {
          if (prev.stageIndex < count - 1) {
            spaceSound.playStageSep();
            mission.t = 0;
            next.phase = 'stage_sep';
            next.stageIndex = prev.stageIndex + 1;
            next.stageSeparated = true;
            next.boostersSeparated = true;
            next.stageSepAnimProgress = 0;
          } else enterOrbit();
        }
        break;
      }
      case 'stage_sep': {
        mission.t += dt / SEP_SECONDS;
        next.fuelPct = prev.stage2FuelPct;
        if (mission.t >= 1) {
          mission.t = 0;
          next.phase = 'ascent';
        }
        break;
      }
      case 'orbiting': {
        next.orbitProgress = Math.min(1, prev.orbitProgress + dt / (ceiling >= 80 ? 10 : 2.5));
        if (next.orbitProgress >= 1) enterDescent();
        break;
      }
      case 'deploying': {
        next.deployAnimProgress = Math.min(1, prev.deployAnimProgress + dt / 3);
        next.orbitProgress = Math.min(1, prev.orbitProgress + dt / 14);
        if (next.deployAnimProgress >= 1) {
          next.satelliteDeployed = true;
          enterDescent();
        }
        break;
      }
      case 'reentry': {
        mission.t = Math.min(1, mission.t + dt / FREEFALL_SECONDS);
        const u = mission.t;
        // Jatuh bebas: mesin mati, kecepatan bertambah
        next.altitudeKm = 1.19 + Math.max(0, ceiling - 1.19) * (1 - u * u);
        next.velocityKmS = Math.min(7.6, 0.2 + ceiling / 60) * Math.max(0.08, u);
        next.heatShieldActive = mission.specs.hasHeatShield && ceiling >= 100 && next.altitudeKm > 30;
        next.fuelPct = reserve;
        if (u >= 1) {
          mission.t = 0;
          next.phase = 'landing_burn';
          next.altitudeKm = 1.19;
          next.heatShieldActive = false;
          next.landingBurnActive = true;
        }
        break;
      }
      case 'landing_burn': {
        mission.t = Math.min(1, mission.t + dt / LANDING_BURN_SECONDS);
        const u = mission.t;
        next.altitudeKm = u >= 1 ? 0 : 1.19 * (1 - u) * (1 - u);
        next.velocityKmS = 0.3 * (1 - u);
        next.landingLegsProgress = Math.min(1, u * 1.8);
        next.fuelPct = reserve * (1 - u);
        if (multi) next.stage2FuelPct = next.fuelPct;
        else next.stage1FuelPct = next.fuelPct;
        if (u >= 1) {
          next.phase = 'landed';
          next.landingBurnActive = false;
          if (multi) {
            next.boosterReturnProgress = 1;
            next.stage1FuelPct = 0;
          }
          spaceSound.stopEngineRumble();
          spaceSound.playTouchdown();
          return finishFlight(mission, next);
        }
        break;
      }
      default:
        break;
    }
    return next;
  };

  const stepRef = useRef(stepFlight);
  stepRef.current = stepFlight;
  const isFlying = telemetry.phase !== 'idle' && telemetry.phase !== 'landed';

  useEffect(() => {
    if (!isFlying) return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000) * speedRef.current;
      last = now;
      const mission = missionRef.current;
      const prev = flightRef.current;
      if (!mission || prev.phase === 'idle' || prev.phase === 'landed') return;

      if (dt > 0) {
        const next = stepRef.current(mission, prev, dt);
        applyTelemetry(next);
        if (next.phase === 'landed') return;
        if (next.phase === 'ascent' || next.landingBurnActive) spaceSound.startEngineRumble(0.85);
        else if (next.phase === 'countdown' && next.countdownSec < 0.85) spaceSound.startEngineRumble(0.55);
        else spaceSound.stopEngineRumble();
      } else {
        spaceSound.stopEngineRumble();
      }
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, [isFlying]);

  const handleSetSpeed = (speed: SimSpeed) => {
    spaceSound.playUiClick(600 + speed * 60);
    commitSave((prev) => ({ ...advanceSimulation(prev, Date.now()).next, simSpeed: speed }));
  };

  const deny = (message: string) => {
    spaceSound.playUiClick(240);
    showNotice(message);
  };

  const handleResetPad = () => {
    spaceSound.playUiClick(620);
    missionRef.current = null;
    setFollowBooster(false);
    applyTelemetry(createIdleTelemetry(specs, targetKm));
  };

  const openModal = (next: Exclude<SpaceModal, null>, facility: FacilityId | null = null) => {
    if (isFlying && next !== 'research' && next !== 'starmap') {
      showNotice('Tunggu roket mendarat dulu.');
      return;
    }
    if (telemetry.phase === 'landed') handleResetPad();
    spaceSound.playUiClick(660);
    setFocusFacility(facility);
    setSelectedIndex(null);
    setConfirmReset(false);
    setModal(next);
  };

  const handleSelectFacility = (id: FacilityId) => {
    if (id === 'hangar_vab') openModal('hangar');
    else openModal('build', id);
  };

  // ---------- VAB ----------
  const setStack = (stack: string[]) => {
    spaceSound.playAssembleSound();
    commitSave((prev) => ({ ...prev, rocketStack: stack }));
  };

  /** Beli sekali, lalu part boleh dipakai berulang. Mengembalikan false bila tidak bisa. */
  const acquirePart = (partId: string): boolean => {
    const part = getPartById(partId);
    if (save.unlockedParts.includes(partId)) return true;
    if (save.level < part.unlockLevel) {
      deny(`Terbuka pada Agensi Level ${part.unlockLevel}.`);
      return false;
    }
    const price = getDiscountedCost(part.cost, effects.partDiscount);
    if (save.cash < price) {
      deny(`Dana tidak cukup. Butuh ${formatAgencyCash(price)}.`);
      return false;
    }
    commitSave((prev) => ({
      ...prev,
      cash: prev.cash - price,
      unlockedParts: [...prev.unlockedParts, partId],
    }));
    return true;
  };

  const handleAddPart = (partId: string) => {
    const part = getPartById(partId);
    const stack = [...save.rocketStack];
    const hasNose = findPart(stack[0])?.category === 'nose';
    const replacing = part.category === 'nose' && hasNose;
    if (!replacing && stack.length >= MAX_STACK_PARTS) {
      deny(`Stack maksimal ${MAX_STACK_PARTS} part.`);
      return;
    }
    if (!acquirePart(partId)) return;
    if (part.category === 'nose') {
      if (replacing) stack[0] = partId;
      else stack.unshift(partId);
      setSelectedIndex(null);
    } else {
      const at = selectedIndex === null ? stack.length : selectedIndex + 1;
      stack.splice(at, 0, partId);
      setSelectedIndex(selectedIndex === null ? null : at);
    }
    setStack(stack);
  };

  const handleMovePart = (index: number, dir: -1 | 1) => {
    const stack = [...save.rocketStack];
    const other = index + dir;
    if (other < 0 || other >= stack.length) return;
    [stack[index], stack[other]] = [stack[other], stack[index]];
    setSelectedIndex(null);
    setStack(stack);
  };

  const handleRemovePart = (index: number) => {
    setSelectedIndex(null);
    setStack(save.rocketStack.filter((_, i) => i !== index));
  };

  const handleSetBooster = (partId: string, count: 0 | 2 | 4) => {
    if (count > 0 && !acquirePart(partId)) return;
    spaceSound.playAssembleSound();
    commitSave((prev) => ({ ...prev, radialBooster: { partId, count } }));
  };

  const autoBuild = (contract: AgencyContract | null) =>
    buildOptimalStackForContract(
      contract,
      save.unlockedParts,
      save.level,
      save.cash,
      save.researchLevels,
      effects.partDiscount
    );

  const applyAutoBuild = (contract: AgencyContract | null, extra: Partial<NalarSpaceSaveState> = {}) => {
    const result = autoBuild(contract);
    spaceSound.playAssembleSound();
    setSelectedIndex(null);
    commitSave((prev) => ({
      ...prev,
      ...extra,
      ...(result.stack
        ? {
            rocketStack: result.stack,
            radialBooster: result.radial,
            cash: Math.max(0, prev.cash - result.totalBuyCost),
            unlockedParts: Array.from(new Set([...prev.unlockedParts, ...result.partsToBuy.map((p) => p.id)])),
          }
        : {}),
    }));
    return result;
  };

  const handleAutoBuildForContract = () => {
    const result = applyAutoBuild(activeContract);
    if (!result.stack) showNotice('Belum ada susunan yang cukup untuk level atau dana saat ini.');
    else showNotice(result.totalBuyCost > 0 ? `Roket dirakit. Part baru: ${formatAgencyCash(result.totalBuyCost)}` : 'Roket dirakit sesuai kontrak.');
  };

  const handleResetToStarterBuild = () => {
    setSelectedIndex(null);
    spaceSound.playAssembleSound();
    commitSave((prev) => ({
      ...prev,
      rocketStack: [...STARTER_STACK],
      radialBooster: { ...prev.radialBooster, count: 0 },
    }));
  };

  const handleTakeContract = (contract: AgencyContract) => {
    const result = applyAutoBuild(contract, { activeContractId: contract.id });
    setModal(null);
    showNotice(result.stack ? `Kontrak "${contract.title}" aktif, roket sudah dirakit.` : `Kontrak "${contract.title}" aktif. Sesuaikan roket di Hangar.`);
  };

  // ---------- Peluncuran ----------
  const handleLaunchRocket = () => {
    if (isFlying) return;
    if (findPart(save.rocketStack[0])?.category !== 'nose') return deny('Pasang nose cone atau kapsul di puncak stack.');
    if (!specs.canLiftOff) return deny('TWR Stage-1 di bawah 1,05. Perbaiki susunan di Hangar.');
    if (windKnots > effects.windLimitKnots) return deny(`Angin ${windKnots} kn melewati batas ${effects.windLimitKnots} kn.`);
    if (save.cash < fuelCost) return deny(`Dana bahan bakar kurang (${formatAgencyCash(fuelCost)}).`);

    spaceSound.playCountdownBeep(false);
    commitSave((prev) => ({ ...prev, cash: Math.max(0, prev.cash - fuelCost) }));
    missionRef.current = {
      specs,
      profile: buildAscentProfile(specs),
      contract: activeContract,
      effects,
      researchLevels: save.researchLevels,
      reputation: save.reputation,
      fuelPaid: fuelCost,
      boosterCount: save.radialBooster.count,
      xpAtLaunch: save.xp,
      t: 0,
      lastBeep: 3,
    };
    setModal(null);
    setFollowBooster(false);
    applyTelemetry({ ...createIdleTelemetry(specs, targetKm), phase: 'countdown', countdownSec: 3 });
  };

  const handleDeploySatellite = () => {
    const flight = flightRef.current;
    if (flight.phase !== 'orbiting' || flight.satelliteDeployed) return;
    if (specs.payloadKind !== 'satellite') return showNotice('Pasang fairing satelit di Hangar dulu.');
    spaceSound.playSatelliteDeploy();
    if (missionRef.current) missionRef.current.t = 0;
    applyTelemetry({ ...flight, phase: 'deploying', deployAnimProgress: 0.02 });
    showNotice('Fairing terbuka, satelit dilepas.');
  };

  // ---------- Konstruksi ----------
  const handleUpgradeFacility = (id: FacilityId) => {
    const def = SPACEPORT_FACILITIES.find((f) => f.id === id);
    if (!def || save.activeConstructions.some((c) => c.facilityId === id)) return;
    const current = save.facilityLevels[id];
    if (current >= def.maxLevel) return;
    if (save.level < def.unlockLevel) return deny(`Terbuka pada Agensi Level ${def.unlockLevel}.`);
    const cost = getFacilityUpgradeCost(def, current);
    if (save.cash < cost) return deny(`Dana tidak cukup. Butuh ${formatAgencyCash(cost)}.`);
    const durationSec = getConstructionDurationSec(def, current);
    spaceSound.playAssembleSound();
    commitSave((prev) => {
      const synced = advanceSimulation(prev, Date.now()).next;
      return {
        ...synced,
        cash: synced.cash - cost,
        activeConstructions: [
          ...synced.activeConstructions,
          { facilityId: id, targetLevel: current + 1, durationSec, remainingSec: durationSec },
        ],
      };
    });
    showNotice(`Konstruksi ${def.name} dimulai: ${formatDuration(durationSec)}.`);
  };

  const spendCoins = async (amount: number, reason: string, apply: () => void) => {
    if (busyReward) return;
    setBusyReward(true);
    try {
      const coins = await onSpendPortalCoins(amount, reason, 'nalar-space');
      setLivePortalCoins(coins);
      onCoinsChanged?.(coins);
      apply();
    } catch (err) {
      showNotice(err instanceof Error ? err.message : `Butuh ${amount} Koin NalarPlay.`);
    } finally {
      setBusyReward(false);
    }
  };

  const handleSpeedUpConstruction = (job: ActiveConstruction) =>
    spendCoins(getSpeedUpCoins(job.remainingSec), `Percepat konstruksi: ${job.facilityId}`, () => {
      commitSave((prev) => {
        const ready = {
          ...prev,
          activeConstructions: prev.activeConstructions.map((c) =>
            c.facilityId === job.facilityId ? { ...c, remainingSec: 0 } : c
          ),
        };
        // Kecepatan 1 memastikan pekerjaan selesai walau simulasi dijeda
        const { next } = advanceSimulation({ ...ready, simSpeed: 1 }, Date.now());
        return { ...next, simSpeed: prev.simSpeed };
      });
      spaceSound.playSuccessFanfare();
    });

  // ---------- Riset & milestone ----------
  const handleStartResearch = (nodeId: string) => {
    const node = RESEARCH_NODES.find((n) => n.id === nodeId);
    if (!node) return;
    const level = save.researchLevels[nodeId] || 0;
    if (level >= node.maxLevel || save.activeResearch.some((j) => j.nodeId === nodeId)) return;
    if (save.activeResearch.length >= save.researchSlotsUnlocked) return deny('Semua slot riset sedang penuh.');
    const cost = Math.round(node.baseCost * Math.pow(node.costMultiplier, level));
    if (save.cash < cost) return deny(`Dana riset kurang (${formatAgencyCash(cost)}).`);
    spaceSound.playUiClick(820);
    const speedFactor = Math.max(0.35, 1 - (save.researchLevels['res-speed'] || 0) * 0.08);
    const durationSec = Math.round((node.baseDurationSec + level * 5) * speedFactor);
    commitSave((prev) => {
      const synced = advanceSimulation(prev, Date.now()).next;
      return {
        ...synced,
        cash: synced.cash - cost,
        activeResearch: [
          ...synced.activeResearch,
          { slotIndex: synced.activeResearch.length + 1, nodeId, targetLevel: level + 1, durationSec, remainingSec: durationSec },
        ],
      };
    });
  };

  const handleInstantFinishResearch = (job: ActiveResearchJob) =>
    spendCoins(5, `Instant Research: ${job.nodeId}`, () => {
      spaceSound.playSuccessFanfare();
      commitSave((prev) => ({
        ...prev,
        researchLevels: { ...prev.researchLevels, [job.nodeId]: job.targetLevel },
        activeResearch: prev.activeResearch.filter((j) => j.nodeId !== job.nodeId),
      }));
    });

  const handleUnlockThirdSlot = () =>
    spendCoins(25, 'Unlock Research Slot 3 NalarSpace', () => {
      spaceSound.playSuccessFanfare();
      commitSave((prev) => ({ ...prev, researchSlotsUnlocked: 3 }));
    });

  const handleClaimMilestone = async (milestoneId: string) => {
    const ms = STAR_MILESTONES.find((m) => m.id === milestoneId);
    if (!ms) return;
    if (save.claimedMilestones.includes(ms.id)) return;
    if (save.highestAltitudeKm < ms.altitudeKm) {
      showNotice(`Capai ketinggian ${formatAltitude(ms.altitudeKm)} terlebih dahulu!`);
      return;
    }

    spaceSound.playSuccessFanfare();
    commitSave((prev) => ({
      ...prev,
      cash: prev.cash + ms.rewardCash,
      xp: prev.xp + ms.rewardXp,
      claimedMilestones: [...prev.claimedMilestones, ms.id],
    }));
    void awardPortalCoins(ms.rewardPortalCoins, ms.altitudeKm);
    showNotice(`Milestone "${ms.name}" diklaim! +${formatAgencyCash(ms.rewardCash)} & +${ms.rewardXp} XP`);
  };

  const handleExitGame = () => {
    spaceSound.stopEngineRumble();
    void onSaveProgress(
      save as unknown as Record<string, unknown>,
      Math.max(save.highestAltitudeKm, save.xp)
    ).catch(() => {});
    onExit();
  };

  const xpProgressPct = nextLevelTier
    ? Math.min(100, Math.max(0, ((save.xp - currentLevelTier.xpRequired) / Math.max(1, nextLevelTier.xpRequired - currentLevelTier.xpRequired)) * 100))
    : 100;

  const canDeploySatNow =
    telemetry.phase === 'orbiting' &&
    telemetry.reachedContractAltitude &&
    !telemetry.satelliteDeployed &&
    specs.payloadKind === 'satellite';

  const fitTone =
    contractFit.status === 'optimal'
      ? 'bg-emerald-200 text-emerald-900'
      : contractFit.status === 'overkill'
        ? 'bg-amber-200 text-amber-900'
        : 'bg-rose-200 text-rose-900';

  const flightMessage: Record<FlightTelemetry['phase'], string> = {
    idle: '',
    countdown: `Hitung mundur: T-${Math.ceil(telemetry.countdownSec)}`,
    ascent: `Stage ${telemetry.stageIndex + 1} menyala`,
    stage_sep: `Stage ${telemetry.stageIndex} terpisah`,
    orbiting: telemetry.targetAltitudeKm >= 80 && telemetry.maxPossibleKm >= 80
      ? `Mengorbit (${Math.round(telemetry.orbitProgress * 100)}%)`
      : 'Puncak lintasan',
    deploying: 'Fairing terbuka, satelit dilepas',
    reentry: 'Jatuh bebas, mesin mati',
    landing_burn: 'Landing burn!',
    landed: '',
  };

  const boosterStatus =
    telemetry.stageCount > 1 && telemetry.stageSeparated
      ? telemetry.boosterReturnProgress >= 1
        ? 'Stage-1 mendarat di Drone Ship'
        : 'Stage-1 kembali ke Drone Ship'
      : null;

  const modalTitle: Record<Exclude<SpaceModal, null>, string> = {
    hangar: 'VAB Hangar',
    build: 'Bangun dan upgrade',
    contracts: 'Papan kontrak',
    research: 'Lab riset',
    starmap: 'Star Map',
    settings: 'Pengaturan',
  };

  const rail = [
    { id: 'hangar', label: 'Hangar', icon: Warehouse },
    { id: 'build', label: 'Bangun', icon: Hammer },
    { id: 'contracts', label: 'Kontrak', icon: FileCheck2 },
    { id: 'research', label: 'Riset', icon: FlaskConical },
    { id: 'starmap', label: 'Star Map', icon: Orbit },
  ] as const;

  const openContracts = save.availableContracts.filter((c) => !save.completedContractIds.includes(c.id)).length;

  // Nomor stage untuk tiap baris stack (indeks 0 = puncak)
  const stageOfRow: number[] = [];
  splitStages(save.rocketStack).forEach((ids, stageIdx) => ids.forEach(() => stageOfRow.push(stageIdx + 1)));
  stageOfRow.reverse();

  const boosterTypes = ROCKET_PARTS.filter((p) => p.category === 'booster');

  const handleFoundAgency = () => {
    const name = nameDraft.trim().slice(0, 24);
    if (name.length < 3) return showNotice('Nama agensi minimal 3 huruf.');
    spaceSound.playSuccessFanfare();
    commitSave((prev) => ({ ...prev, agencyName: name, hasNamedAgency: true, lastTickMs: Date.now() }));
  };

  const handleResetProgress = () => {
    spaceSound.stopEngineRumble();
    try {
      window.localStorage.removeItem(LOCAL_BACKUP_KEY);
    } catch {}
    const fresh = createInitialSpaceSave();
    missionRef.current = null;
    setModal(null);
    setConfirmReset(false);
    setSelectedIndex(null);
    setNameDraft('');
    setFollowBooster(false);
    commitSave(() => fresh);
    applyTelemetry(
      createIdleTelemetry(
        computeRocketSpecs(fresh.rocketStack, fresh.radialBooster, {}),
        fresh.availableContracts[0]?.targetAltitudeKm || 6
      )
    );
  };

  return (
    <div className="relative mx-auto h-[100dvh] w-full max-w-[480px] select-none overflow-hidden bg-[#CBEFE5] text-slate-900 md:max-w-none">
      <Spaceport3DCanvas
        rocketStack={save.rocketStack}
        radialBooster={save.radialBooster}
        telemetry={telemetry}
        facilityLevels={save.facilityLevels}
        constructions={save.activeConstructions}
        simSpeed={simSpeed}
        followBooster={followBooster}
        onSelectFacility={handleSelectFacility}
      />

      {/* HUD atas */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 space-y-2 p-2.5 pt-[calc(env(safe-area-inset-top,0px)+10px)]">
        <div className="flex items-center gap-2">
          <button type="button" onClick={handleExitGame} className={`${BTN} pointer-events-auto flex items-center gap-1 rounded-xl bg-white px-2.5 py-1.5 text-xs`}>
            <ArrowLeft className="h-3.5 w-3.5" /> Portal
          </button>
          <button type="button" onClick={toggleSound} aria-label={muted ? 'Nyalakan suara' : 'Matikan suara'} className={`${BTN} pointer-events-auto rounded-xl bg-white p-1.5`}>
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button type="button" onClick={() => openModal('settings')} aria-label="Pengaturan" className={`${BTN} pointer-events-auto rounded-xl bg-white p-1.5`}>
            <Settings className="h-4 w-4" />
          </button>
          <div className={`${CARD} ml-auto flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-[11px] font-black`}>
            <span>Lv.{save.level}</span>
            <span className="h-2 w-12 overflow-hidden rounded-full border border-slate-900 bg-slate-100">
              <span className="block h-full bg-sky-400" style={{ width: `${xpProgressPct}%` }} />
            </span>
            <span className="whitespace-nowrap">{nextLevelTier ? `${save.xp.toLocaleString('id-ID')}/${nextLevelTier.xpRequired.toLocaleString('id-ID')}` : 'MAX'} XP</span>
          </div>
        </div>

        <div className="flex items-start justify-between gap-2">
          <div className={`${CARD} flex min-w-0 items-center gap-2 rounded-2xl px-2.5 py-2`}>
            <Rocket className="h-6 w-6 shrink-0 text-orange-500" />
            <div className="min-w-0">
              <div className="truncate text-xs font-black">{save.agencyName}</div>
              <div className="text-[11px] font-bold text-slate-500">Hari {save.simDay} • {formatSimClock(save.simMinutes)}</div>
            </div>
          </div>
          <div className={`${CARD} shrink-0 rounded-2xl px-2.5 py-1.5 text-right`}>
            <div className="text-base font-black leading-tight text-emerald-600">{formatAgencyCash(save.cash)}</div>
            <div className="text-[10px] font-bold text-slate-500">+{formatAgencyCash(passivePerHour)}/jam</div>
            <div className="mt-0.5 inline-flex items-center gap-1 rounded-full border border-slate-900 bg-yellow-300 px-1.5 text-[10px] font-black">
              <Coins className="h-3 w-3" /> {livePortalCoins.toLocaleString('id-ID')}
            </div>
          </div>
        </div>

        <div className="pointer-events-auto relative z-30 flex flex-wrap items-center gap-1.5">
          <div className={`${CARD} flex rounded-xl p-0.5`}>
            {([0, 1, 2, 4] as SimSpeed[]).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={simSpeed === s}
                aria-label={s === 0 ? 'Jeda simulasi' : `Kecepatan ${s}x`}
                onClick={() => handleSetSpeed(s)}
                className={`min-w-[34px] rounded-lg px-1.5 py-1.5 text-[11px] font-black ${simSpeed === s ? 'bg-slate-900 text-white' : ''}`}
              >
                {s === 0 ? '||' : `${s}x`}
              </button>
            ))}
          </div>
          <div className={`flex items-center gap-1 rounded-full border-2 border-slate-900 px-2 py-1 text-[11px] font-black ${windKnots > effects.windLimitKnots ? 'bg-rose-200' : 'bg-white'}`}>
            <Wind className="h-3 w-3" /> Angin {windKnots} kn
          </div>
          <div className="rounded-full border-2 border-slate-900 bg-white px-2 py-1 text-[11px] font-black">Kepercayaan {save.reputation}</div>
        </div>

        {simSpeed === 0 && (
          <div className="mx-auto w-fit rounded-full border-2 border-slate-900 bg-slate-900 px-3 py-1 text-[11px] font-black text-white">SIMULASI DIJEDA</div>
        )}
        {toast && (
          <div role="status" className={`${CARD} mx-auto max-w-sm rounded-xl !bg-yellow-100 px-3 py-2 text-xs font-bold`}>{toast}</div>
        )}
      </div>

      {/* Rail menu kanan */}
      <nav className="absolute right-2.5 top-[48%] z-20 flex -translate-y-1/2 flex-col gap-2">
        {rail.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" onClick={() => openModal(id)} className={`${BTN} relative flex h-[50px] w-[50px] flex-col items-center justify-center rounded-2xl bg-white text-[9px]`}>
            <Icon className="mb-0.5 h-5 w-5" />
            {label}
            {id === 'contracts' && openContracts > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-slate-900 bg-orange-400 text-[10px]">{openContracts}</span>
            )}
          </button>
        ))}
      </nav>

      {/* Aksi bawah */}
      <div className="absolute inset-x-0 bottom-0 z-20 mx-auto max-w-[480px] space-y-2 p-2.5 pb-[calc(env(safe-area-inset-bottom,0px)+10px)]">
        {canDeploySatNow && (
          <button type="button" onClick={handleDeploySatellite} className={`${BTN} flex w-full items-center justify-center gap-2 rounded-2xl bg-sky-300 py-3 text-sm`}>
            <Satellite className="h-5 w-5" /> DEPLOY SATELIT
          </button>
        )}

        {telemetry.phase === 'landed' && telemetry.outcomeTitle ? (
          <div className={`${CARD} rounded-2xl p-3 ${telemetry.outcomeSuccess ? '!bg-emerald-50' : '!bg-amber-50'}`}>
            <h3 className="text-sm font-black">{telemetry.outcomeTitle}</h3>
            <p className="mt-1 text-xs font-semibold text-slate-600">{telemetry.outcomeSummary}</p>
            <button type="button" onClick={handleResetPad} className={`${BTN} mt-2 w-full rounded-xl bg-emerald-300 py-2.5 text-xs`}>Siapkan roket</button>
          </div>
        ) : isFlying ? (
          <div className={`${CARD} rounded-2xl p-3`}>
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-black">{flightMessage[telemetry.phase]}</div>
              {boosterStatus && (
                <button type="button" onClick={() => setFollowBooster((v) => !v)} className={`${BTN} flex shrink-0 items-center gap-1 rounded-lg bg-white px-2 py-1 text-[10px]`}>
                  <Video className="h-3 w-3" /> {followBooster ? 'Kamera wahana' : 'Kamera booster'}
                </button>
              )}
            </div>
            <div className="mt-1.5 grid grid-cols-2 text-[11px] font-bold text-slate-600">
              <span>{telemetry.altitudeKm < 10 ? `${telemetry.altitudeKm.toFixed(2)} KM` : formatAltitude(telemetry.altitudeKm)}</span>
              <span className="text-right">{telemetry.velocityKmS.toFixed(2)} km/s</span>
            </div>
            {[
              { label: 'Stage-1', value: telemetry.stage1FuelPct },
              ...(telemetry.stageCount > 1 ? [{ label: 'Stage-2', value: telemetry.stage2FuelPct }] : []),
            ].map((bar) => (
              <div key={bar.label} className="mt-1 flex items-center gap-2 text-[10px] font-black">
                <span className="w-11">{bar.label}</span>
                <span className="h-2.5 flex-1 overflow-hidden rounded-full border border-slate-900 bg-white">
                  <span className="block h-full bg-orange-400" style={{ width: `${bar.value}%` }} />
                </span>
                <span className="w-8 text-right">{Math.ceil(bar.value)}%</span>
              </div>
            ))}
            {boosterStatus && <p className="mt-1 text-[10px] font-bold text-sky-700">{boosterStatus}</p>}
          </div>
        ) : (
          <>
            {activeContract && (
              <button type="button" onClick={() => openModal('contracts')} className={`${CARD} flex w-full items-center justify-between gap-2 rounded-2xl px-3 py-2 text-left`}>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-black">{activeContract.title}</span>
                  <span className="text-[11px] font-bold text-slate-500">
                    Target {formatAltitude(activeContract.targetAltitudeKm)} • <span className="text-emerald-600">+{formatAgencyCash(activeContract.rewardCash)}</span>
                  </span>
                </span>
                <span className={`shrink-0 rounded-md border border-slate-900 px-1.5 py-0.5 text-[10px] font-black ${fitTone}`}>{contractFit.label}</span>
              </button>
            )}
            <button type="button" onClick={handleLaunchRocket} className={`${BTN} flex w-full items-center justify-center gap-2 rounded-2xl bg-orange-400 py-3.5 text-sm`}>
              <Rocket className="h-5 w-5" /> LUNCURKAN ROKET <span className="text-xs">({formatAgencyCash(fuelCost)})</span>
            </button>
          </>
        )}
      </div>

      {/* Modal */}
      {modal && (
        <div className="absolute inset-0 z-40 flex items-end justify-center bg-slate-900/40 sm:items-center" onClick={() => setModal(null)}>
          <div role="dialog" aria-modal="true" aria-label={modalTitle[modal]} onClick={(e) => e.stopPropagation()} className="flex max-h-[84dvh] w-full max-w-[460px] flex-col rounded-t-3xl border-2 border-slate-900 bg-[#F4FBF8] shadow-[0_3px_0_#0f172a] sm:rounded-3xl">
            <div className="flex items-center justify-between border-b-2 border-slate-900 px-4 py-3">
              <h2 className="text-base font-black">{modalTitle[modal]}</h2>
              <button type="button" aria-label="Tutup" onClick={() => setModal(null)} className={`${BTN} rounded-xl bg-white p-1`}>
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5 overflow-y-auto p-3 pb-6">
              {toast && <div className="rounded-xl border-2 border-slate-900 bg-yellow-100 px-3 py-2 text-xs font-bold">{toast}</div>}

              {modal === 'hangar' && (
                <>
                  <div className={`${CARD} rounded-2xl p-3`}>
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-black">Engineer’s Report</h3>
                      <span className={`rounded-md border border-slate-900 px-1.5 py-0.5 text-[10px] font-black ${fitTone}`}>{contractFit.label}</span>
                    </div>
                    <p className="mt-1 text-[11px] font-semibold text-slate-600">{contractFit.detail}</p>
                    <table className="mt-2 w-full text-right text-[10px] font-bold">
                      <thead className="text-slate-500">
                        <tr><th className="text-left">Stage</th><th>Massa</th><th>TWR</th><th>Δv m/s</th><th>Jangkauan</th></tr>
                      </thead>
                      <tbody>
                        {specs.stages.map((st) => (
                          <tr key={st.stage}>
                            <td className="text-left">{st.stage}</td>
                            <td>{st.massTon.toFixed(1)} t</td>
                            <td className={st.twr < 1.05 ? 'text-rose-600' : 'text-emerald-600'}>{st.twr.toFixed(2)}</td>
                            <td>{st.deltaV.toLocaleString('id-ID')}</td>
                            <td>{formatAltitude(st.rangeKm)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="mt-1.5 border-t border-slate-300 pt-1.5 text-[11px] font-black">
                      Total {specs.stages[0]?.massTon.toFixed(1) ?? 0} t • Δv {specs.totalDeltaV.toLocaleString('id-ID')} m/s • {formatAltitude(specs.effectiveMaxKm)}
                    </div>
                    {specs.stages.map((st) => (
                      <React.Fragment key={st.stage}>
                        {st.thrustKn === 0 && <p className="text-[10px] font-bold text-rose-600">Stage {st.stage} tidak punya mesin.</p>}
                        {st.fuelMassTon === 0 && <p className="text-[10px] font-bold text-rose-600">Stage {st.stage} tidak punya bahan bakar.</p>}
                        {st.coveredEngines > 0 && <p className="text-[10px] font-bold text-amber-700">Stage {st.stage}: mesin yang tertutup tidak menyala. Sisipkan decoupler.</p>}
                      </React.Fragment>
                    ))}
                    <div className="mt-2.5 grid grid-cols-2 gap-2">
                      <button type="button" onClick={handleAutoBuildForContract} className={`${BTN} flex items-center justify-center gap-1 rounded-xl bg-emerald-300 py-2 text-xs`}>
                        <Sparkles className="h-3.5 w-3.5" /> Auto-Build
                      </button>
                      <button type="button" onClick={handleResetToStarterBuild} className={`${BTN} flex items-center justify-center gap-1 rounded-xl bg-white py-2 text-xs`}>
                        <RotateCcw className="h-3.5 w-3.5" /> Reset Dasar
                      </button>
                    </div>
                  </div>

                  <div className={`${CARD} space-y-1 rounded-2xl p-2`}>
                    <p className="px-1 text-[10px] font-bold text-slate-500">
                      Puncak ke bawah ({save.rocketStack.length}/{MAX_STACK_PARTS}). Ketuk part untuk menyisipkan di bawahnya.
                    </p>
                    {save.rocketStack.map((id, i) => {
                      const part = getPartById(id);
                      return (
                        <div key={`${id}-${i}`} className={`flex items-center gap-1 rounded-xl border-2 px-1.5 py-1 ${selectedIndex === i ? 'border-slate-900 bg-yellow-100' : part.category === 'decoupler' ? 'border-dashed border-slate-500' : 'border-slate-200'}`}>
                          <button type="button" aria-pressed={selectedIndex === i} onClick={() => setSelectedIndex(selectedIndex === i ? null : i)} className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
                            <span className="rounded bg-slate-900 px-1 text-[9px] font-black text-white">S{stageOfRow[i]}</span>
                            <span className="h-3 w-3 shrink-0 rounded-full border border-slate-900" style={{ backgroundColor: part.accentColor }} />
                            <span className="truncate text-[11px] font-black">{part.name}</span>
                          </button>
                          <button type="button" aria-label="Naikkan" disabled={i === 0} onClick={() => handleMovePart(i, -1)} className="rounded-lg border border-slate-900 p-1 disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /></button>
                          <button type="button" aria-label="Turunkan" disabled={i === save.rocketStack.length - 1} onClick={() => handleMovePart(i, 1)} className="rounded-lg border border-slate-900 p-1 disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" /></button>
                          <button type="button" aria-label="Hapus" onClick={() => handleRemovePart(i)} className="rounded-lg border border-slate-900 bg-rose-100 p-1"><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                      );
                    })}
                  </div>

                  <div className={`${CARD} rounded-2xl p-2.5`}>
                    <h4 className="text-[11px] font-black">Booster samping</h4>
                    {boosterTypes.map((b) => {
                      const locked = save.level < b.unlockLevel && !save.unlockedParts.includes(b.id);
                      return (
                        <div key={b.id} className="mt-1.5 flex items-center justify-between gap-2 text-[11px] font-bold">
                          <span className="min-w-0">
                            <span className="block truncate">{b.name}</span>
                            <span className="text-[10px] text-slate-500">
                              {locked ? `Butuh Lv.${b.unlockLevel}` : save.unlockedParts.includes(b.id) ? `${b.thrustKn} kN per booster` : formatAgencyCash(getDiscountedCost(b.cost, effects.partDiscount))}
                            </span>
                          </span>
                          <span className="flex shrink-0 gap-1">
                            {([0, 2, 4] as const).map((n) => {
                              const active = n === 0 ? save.radialBooster.count === 0 : save.radialBooster.count === n && save.radialBooster.partId === b.id;
                              return (
                                <button key={n} type="button" disabled={locked && n > 0} aria-pressed={active} onClick={() => handleSetBooster(b.id, n)} className={`rounded-lg border-2 border-slate-900 px-2 py-1 font-black disabled:opacity-30 ${active ? 'bg-slate-900 text-white' : 'bg-white'}`}>
                                  {n}x
                                </button>
                              );
                            })}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-4 gap-1">
                    {(
                      [
                        { id: 'nose', label: 'Nose' },
                        { id: 'tank', label: 'Tangki' },
                        { id: 'engine', label: 'Mesin' },
                        { id: 'decoupler', label: 'Decoupler' },
                      ] as Array<{ id: RocketPartCategory; label: string }>
                    ).map((c) => (
                      <button key={c.id} type="button" aria-pressed={category === c.id} onClick={() => { spaceSound.playUiClick(680); setCategory(c.id); }} className={`rounded-xl border-2 border-slate-900 py-1.5 text-[11px] font-black ${category === c.id ? 'bg-slate-900 text-white' : 'bg-white'}`}>
                        {c.label}
                      </button>
                    ))}
                  </div>

                  {ROCKET_PARTS.filter((p) => p.category === category).map((part) => {
                    const owned = save.unlockedParts.includes(part.id);
                    const locked = !owned && save.level < part.unlockLevel;
                    return (
                      <div key={part.id} className={`${CARD} flex items-start justify-between gap-2 rounded-2xl p-3`}>
                        <div className="min-w-0">
                          <h4 className="text-xs font-black">{part.name}</h4>
                          <p className="text-[11px] text-slate-600">{part.description}</p>
                          <p className="mt-0.5 text-[10px] font-bold text-slate-500">
                            Kering {part.dryMassTon} t{part.fuelMassTon ? ` • BBM ${part.fuelMassTon} t` : ''}{part.thrustKn ? ` • ${part.thrustKn} kN • Isp ${part.ispSec} s` : ''}
                          </p>
                        </div>
                        {locked ? (
                          <span className="flex shrink-0 items-center gap-1 text-[11px] font-black text-slate-400"><Lock className="h-3 w-3" /> Lv.{part.unlockLevel}</span>
                        ) : (
                          <button type="button" onClick={() => handleAddPart(part.id)} className={`${BTN} shrink-0 rounded-xl bg-emerald-300 px-3 py-1.5 text-[11px]`}>
                            {owned ? 'Tambah' : formatAgencyCash(getDiscountedCost(part.cost, effects.partDiscount))}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </>
              )}

              {modal === 'build' &&
                [...SPACEPORT_FACILITIES]
                  .sort((a, b) => Number(b.id === focusFacility) - Number(a.id === focusFacility))
                  .map((f) => {
                    const lv = save.facilityLevels[f.id];
                    const max = lv >= f.maxLevel;
                    const locked = save.level < f.unlockLevel;
                    const job = save.activeConstructions.find((c) => c.facilityId === f.id);
                    const pct = job ? Math.min(100, Math.max(0, (1 - job.remainingSec / job.durationSec) * 100)) : 0;
                    return (
                      <div key={f.id} className={`${CARD} rounded-2xl p-3 ${f.id === focusFacility ? '!bg-yellow-100' : ''}`}>
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-black">{f.name}</h4>
                          <span className="text-[11px] font-black">Lv.{lv}/{f.maxLevel}</span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-600">{f.description}</p>
                        <p className="mt-1 text-[11px] font-bold text-emerald-700">Per level: {f.effectLabel}</p>
                        {job ? (
                          <>
                            <div className="mt-2 flex items-center gap-2 text-[11px] font-black">
                              <span className="h-3 flex-1 overflow-hidden rounded-full border-2 border-slate-900 bg-white">
                                <span className="block h-full bg-yellow-400" style={{ width: `${pct}%` }} />
                              </span>
                              {formatDuration(job.remainingSec)}
                            </div>
                            <button type="button" disabled={busyReward} onClick={() => void handleSpeedUpConstruction(job)} className={`${BTN} mt-2 flex w-full items-center justify-center gap-1 rounded-xl bg-yellow-300 py-2 text-xs`}>
                              <Zap className="h-3.5 w-3.5" /> Percepat {getSpeedUpCoins(job.remainingSec)} Koin
                            </button>
                          </>
                        ) : (
                          <button type="button" disabled={max || locked} onClick={() => handleUpgradeFacility(f.id)} className={`${BTN} mt-2 w-full rounded-xl bg-emerald-300 py-2 text-xs`}>
                            {max ? 'Level maksimal' : locked ? `Butuh Agensi Lv.${f.unlockLevel}` : `${lv === 0 ? 'Bangun' : 'Upgrade'} ${formatAgencyCash(getFacilityUpgradeCost(f, lv))} • ${formatDuration(getConstructionDurationSec(f, lv))}`}
                          </button>
                        )}
                      </div>
                    );
                  })}

              {modal === 'contracts' &&
                save.availableContracts.map((ctr) => {
                  const selected = activeContract?.id === ctr.id;
                  const done = save.completedContractIds.includes(ctr.id);
                  return (
                    <div key={ctr.id} className={`${CARD} rounded-2xl p-3 ${selected ? '!bg-emerald-100' : ''}`}>
                      <div className="text-[10px] font-bold text-slate-500">{ctr.client}{done ? ' (selesai)' : ''}</div>
                      <h4 className="text-xs font-black">{ctr.title}</h4>
                      <p className="mt-0.5 text-[11px] text-slate-600">{ctr.description}</p>
                      <p className="mt-1 text-[11px] font-bold">
                        <span className="text-emerald-700">+{formatAgencyCash(ctr.rewardCash)}</span> • +{ctr.rewardXp} XP • +{ctr.rewardPortalCoins} Koin
                      </p>
                      <button type="button" onClick={() => handleTakeContract(ctr)} className={`${BTN} mt-2 w-full rounded-xl py-2 text-xs ${selected ? 'bg-white' : 'bg-emerald-300'}`}>
                        {selected ? 'Kontrak aktif, rakit ulang' : 'Ambil kontrak'}
                      </button>
                    </div>
                  );
                })}

              {modal === 'research' && (
                <>
                  <div className="flex items-center justify-between text-xs font-black">
                    <span>Slot terpakai {save.activeResearch.length}/{save.researchSlotsUnlocked}</span>
                    {save.researchSlotsUnlocked < 3 && (
                      <button type="button" disabled={busyReward} onClick={() => void handleUnlockThirdSlot()} className={`${BTN} rounded-xl bg-yellow-300 px-2.5 py-1.5 text-[11px]`}>
                        Buka Slot 3 (25 Koin)
                      </button>
                    )}
                  </div>
                  {RESEARCH_NODES.map((node) => {
                    const lv = save.researchLevels[node.id] || 0;
                    const max = lv >= node.maxLevel;
                    const job = save.activeResearch.find((j) => j.nodeId === node.id);
                    const pct = job ? Math.min(100, Math.max(0, (1 - job.remainingSec / job.durationSec) * 100)) : 0;
                    return (
                      <div key={node.id} className={`${CARD} rounded-2xl p-3`}>
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="text-xs font-black">{node.name}</h4>
                            <p className="text-[11px] font-bold text-emerald-700">{node.effectLabel}</p>
                            <p className="text-[10px] text-slate-500">Level {lv}/{node.maxLevel}</p>
                          </div>
                          {job ? (
                            <button type="button" disabled={busyReward} onClick={() => void handleInstantFinishResearch(job)} className={`${BTN} flex shrink-0 items-center gap-1 rounded-xl bg-yellow-300 px-2.5 py-1.5 text-[11px]`}>
                              <Zap className="h-3 w-3" /> Percepat 5 Koin
                            </button>
                          ) : (
                            <button type="button" disabled={max} onClick={() => handleStartResearch(node.id)} className={`${BTN} shrink-0 rounded-xl bg-emerald-300 px-3 py-1.5 text-[11px]`}>
                              {max ? 'MAX' : formatAgencyCash(Math.round(node.baseCost * Math.pow(node.costMultiplier, lv)))}
                            </button>
                          )}
                        </div>
                        {job && (
                          <div className="mt-2 flex items-center gap-2 text-[10px] font-bold">
                            <div className="h-2.5 flex-1 overflow-hidden rounded-full border border-slate-900">
                              <div className="h-full bg-sky-400" style={{ width: `${pct}%` }} />
                            </div>
                            {formatDuration(job.remainingSec)}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </>
              )}

              {modal === 'starmap' && (
                <>
                  <p className="text-xs font-bold text-slate-600">
                    {currentLevelTier.zoneName}. Rekor {formatAltitude(save.highestAltitudeKm)}, satelit {save.satellitesInOrbit}, astronaut {save.astronautsReturned}.
                  </p>
                  {STAR_MILESTONES.map((ms) => {
                    const reached = save.highestAltitudeKm >= ms.altitudeKm;
                    const claimed = save.claimedMilestones.includes(ms.id);
                    const unlocked = save.level >= ms.unlockLevel;
                    return (
                      <div key={ms.id} className={`${CARD} flex items-start justify-between gap-2 rounded-2xl p-3 ${save.selectedDestinationId === ms.id ? '!bg-sky-100' : ''}`}>
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold text-slate-500">{ms.zoneLabel}</div>
                          <h4 className="text-xs font-black">{ms.name}</h4>
                          <p className="text-[11px] text-slate-600">{ms.description}</p>
                          <p className="mt-1 text-[10px] font-bold text-emerald-700">+{formatAgencyCash(ms.rewardCash)} • +{ms.rewardXp} XP • +{ms.rewardPortalCoins} Koin</p>
                        </div>
                        {!unlocked ? (
                          <span className="flex shrink-0 items-center gap-1 text-[11px] font-black text-slate-400"><Lock className="h-3 w-3" /> Lv.{ms.unlockLevel}</span>
                        ) : claimed ? (
                          <span className="flex shrink-0 items-center gap-1 text-[11px] font-black text-emerald-700"><Trophy className="h-3.5 w-3.5" /> Diklaim</span>
                        ) : reached ? (
                          <button type="button" onClick={() => void handleClaimMilestone(ms.id)} className={`${BTN} shrink-0 rounded-xl bg-yellow-300 px-3 py-1.5 text-[11px]`}>Klaim hadiah</button>
                        ) : (
                          <button type="button" onClick={() => { spaceSound.playUiClick(740); commitSave((prev) => ({ ...prev, selectedDestinationId: ms.id })); setModal(null); showNotice(`Tujuan ditetapkan ke ${ms.name}`); }} className={`${BTN} shrink-0 rounded-xl bg-white px-2.5 py-1.5 text-[11px]`}>Set target</button>
                        )}
                      </div>
                    );
                  })}
                </>
              )}

              {modal === 'settings' && (
                <div className={`${CARD} rounded-2xl p-3`}>
                  <h4 className="text-sm font-black">Reset Progress</h4>
                  <p className="mt-1 text-[11px] text-slate-600">
                    Menghapus dana, XP, part, fasilitas, riset, dan nama agensi. Koin NalarPlay tidak ikut terhapus. Tindakan ini tidak bisa dibatalkan.
                  </p>
                  {confirmReset ? (
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button type="button" onClick={() => setConfirmReset(false)} className={`${BTN} rounded-xl bg-white py-2 text-xs`}>Batal</button>
                      <button type="button" onClick={handleResetProgress} className={`${BTN} rounded-xl bg-rose-400 py-2 text-xs`}>Ya, hapus semuanya</button>
                    </div>
                  ) : (
                    <button type="button" onClick={() => setConfirmReset(true)} className={`${BTN} mt-2 w-full rounded-xl bg-rose-200 py-2 text-xs`}>Reset Progress</button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Pendirian agensi */}
      {!save.hasNamedAgency && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div role="dialog" aria-modal="true" aria-label="Dirikan agensi" className={`${CARD} w-full max-w-[360px] rounded-3xl p-5`}>
            <Rocket className="h-9 w-9 text-orange-500" />
            <h2 className="mt-2 text-lg font-black">Dirikan Space Agency Anda</h2>
            <p className="text-xs font-semibold text-slate-600">Beri nama agensi yang akan membawa Nusantara ke antariksa.</p>
            <div className="mt-3 flex gap-2">
              <input
                value={nameDraft}
                maxLength={24}
                onChange={(e) => setNameDraft(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleFoundAgency()}
                aria-label="Nama Space Agency"
                placeholder="Nama Space Agency"
                className="min-w-0 flex-1 rounded-xl border-2 border-slate-900 px-3 py-2 text-sm font-bold"
              />
              <button type="button" aria-label="Acak nama" onClick={() => { spaceSound.playUiClick(700); setNameDraft(randomAgencyName()); }} className={`${BTN} rounded-xl bg-yellow-300 px-3`}>
                <Dices className="h-5 w-5" />
              </button>
            </div>
            {toast && <p className="mt-2 text-xs font-bold text-rose-600">{toast}</p>}
            <button type="button" onClick={handleFoundAgency} className={`${BTN} mt-3 w-full rounded-2xl bg-orange-400 py-3 text-sm`}>DIRIKAN AGENSI</button>
            <button type="button" onClick={handleExitGame} className="mt-2 w-full text-xs font-bold text-slate-500 underline">Kembali ke Portal</button>
          </div>
        </div>
      )}
    </div>
  );
}

