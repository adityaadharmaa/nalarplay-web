'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, CheckCircle2, Coins, FileCheck2, FlaskConical, Hammer, Lock, Orbit,
  Rocket, RotateCcw, Satellite, Sparkles, Trophy, Volume2, VolumeX, Warehouse, Wind, X, Zap,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import Spaceport3DCanvas from './nalar-space/Spaceport3DCanvas';
import { spaceSound } from './nalar-space/soundEngine';
import {
  AGENCY_LEVELS,
  RESEARCH_NODES,
  ROCKET_PARTS,
  SIM_MINUTES_PER_SECOND,
  SPACEPORT_FACILITIES,
  STAR_MILESTONES,
  analyzeContractFit,
  buildOptimalLoadoutForContract,
  computeLevelFromXp,
  computeRocketSpecs,
  createDefaultFacilityLevels,
  createInitialSpaceSave,
  formatAgencyCash,
  formatAltitude,
  formatSimClock,
  generateContractsForLevel,
  getDiscountedCost,
  getFacilityEffects,
  getFacilityUpgradeCost,
  getPartById,
  getWindKnots,
} from './nalar-space/constants';
import type {
  AgencyContract,
  FacilityId,
  FlightTelemetry,
  NalarSpaceSaveState,
  RocketPartSlot,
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

type SpaceModal = 'hangar' | 'build' | 'contracts' | 'research' | 'starmap' | null;

const CARD = 'border-2 border-slate-900 bg-white text-slate-900 shadow-[0_3px_0_#0f172a]';
const BTN =
  'border-2 border-slate-900 font-extrabold shadow-[0_3px_0_#0f172a] transition-transform active:translate-y-[2px] active:shadow-[0_1px_0_#0f172a] disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600';

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  const n = Number(value ?? fallback);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

function normalizeFacilities(raw: unknown): Record<FacilityId, number> {
  const levels = createDefaultFacilityLevels();
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  for (const f of SPACEPORT_FACILITIES) {
    levels[f.id] = Math.round(clampNumber(source[f.id], f.startLevel, f.startLevel, f.maxLevel));
  }
  return levels;
}

function normalizeSave(raw?: Record<string, unknown> | null): NalarSpaceSaveState {
  const base = createInitialSpaceSave();
  if (!raw || typeof raw !== 'object') return base;
  const xp = Math.max(0, Number(raw.xp || 0));
  const level = computeLevelFromXp(xp);
  const unlocked = Array.isArray(raw.unlockedParts)
    ? Array.from(new Set([...base.unlockedParts, ...raw.unlockedParts.map(String)]))
    : base.unlockedParts;
  const contracts =
    Array.isArray(raw.availableContracts) && raw.availableContracts.length > 0
      ? (raw.availableContracts as AgencyContract[])
      : generateContractsForLevel(level);

  return {
    agencyName:
      typeof raw.agencyName === 'string' && raw.agencyName.trim()
        ? raw.agencyName.trim()
        : base.agencyName,
    cash: Math.max(0, Number(raw.cash ?? base.cash)),
    xp,
    level,
    highestAltitudeKm: Math.max(0, Number(raw.highestAltitudeKm || 0)),
    totalLaunches: Math.max(0, Number(raw.totalLaunches || 0)),
    satellitesInOrbit: Math.max(0, Number(raw.satellitesInOrbit || 0)),
    astronautsReturned: Math.max(0, Number(raw.astronautsReturned || 0)),
    unlockedParts: unlocked,
    loadout:
      raw.loadout && typeof raw.loadout === 'object'
        ? { ...base.loadout, ...(raw.loadout as Partial<NalarSpaceSaveState['loadout']>) }
        : base.loadout,
    activeContractId:
      typeof raw.activeContractId === 'string'
        ? raw.activeContractId
        : contracts[0]?.id || null,
    availableContracts: contracts,
    completedContractIds: Array.isArray(raw.completedContractIds)
      ? raw.completedContractIds.map(String)
      : [],
    researchLevels:
      raw.researchLevels && typeof raw.researchLevels === 'object'
        ? (raw.researchLevels as Record<string, number>)
        : {},
    researchSlotsUnlocked: Math.min(3, Math.max(2, Number(raw.researchSlotsUnlocked || 2))),
    activeResearch: Array.isArray(raw.activeResearch)
      ? (raw.activeResearch as NalarSpaceSaveState['activeResearch'])
      : [],
    claimedMilestones: Array.isArray(raw.claimedMilestones)
      ? raw.claimedMilestones.map(String)
      : [],
    selectedDestinationId:
      typeof raw.selectedDestinationId === 'string' ? raw.selectedDestinationId : 'ms-cloud',
    facilityLevels: normalizeFacilities(raw.facilityLevels),
    simDay: Math.floor(clampNumber(raw.simDay, 1, 1, 1_000_000)),
    simMinutes: clampNumber(raw.simMinutes, 480, 0, 1439),
    reputation: Math.round(clampNumber(raw.reputation, 50, 0, 100)),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
  };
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
          if (local.xp > cloud.xp || local.totalLaunches > cloud.totalLaunches) {
            return local;
          }
        }
      } catch {}
    }
    return cloud;
  });

  const [livePortalCoins, setLivePortalCoins] = useState(portalCoins);
  const [modal, setModal] = useState<SpaceModal>(null);
  const [focusFacility, setFocusFacility] = useState<FacilityId | null>(null);
  const [simSpeed, setSimSpeed] = useState<SimSpeed>(1);
  const fuelPaidRef = useRef(0);
  const [selectedSlot, setSelectedSlot] = useState<RocketPartSlot>('engine');
  const [muted, setMuted] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [busyReward, setBusyReward] = useState(false);

  const sessionTicketRef = useRef<{ sessionId: string; nonce: string } | null>(null);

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
        const next = updater(prev);
        const nextLevel = computeLevelFromXp(next.xp);
        const upgradedContracts =
          nextLevel > prev.level
            ? generateContractsForLevel(nextLevel)
            : next.availableContracts;
        const finalState: NalarSpaceSaveState = {
          ...next,
          level: nextLevel,
          availableContracts: upgradedContracts,
          updatedAt: new Date().toISOString(),
        };

        if (typeof window !== 'undefined') {
          try {
            window.localStorage.setItem(LOCAL_BACKUP_KEY, JSON.stringify(finalState));
          } catch {}
        }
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
    () => computeRocketSpecs(save.loadout, save.researchLevels),
    [save.loadout, save.researchLevels]
  );

  const effects = useMemo(() => getFacilityEffects(save.facilityLevels), [save.facilityLevels]);
  const fuelCost = getDiscountedCost(specs.buildCost, effects.fuelDiscount);
  const windKnots = getWindKnots(save.simDay, save.simMinutes);
  const satTech = save.researchLevels['res-orbital-income'] || 0;
  const passivePerSec = Math.round(
    save.satellitesInOrbit * (8 + satTech * 18) * effects.satelliteIncomeMult +
      effects.padIncomePerSec
  );
  const passivePerHour = passivePerSec * (60 / SIM_MINUTES_PER_SECOND);

  const activeContract = useMemo(
    () =>
      save.availableContracts.find((c) => c.id === save.activeContractId) ||
      save.availableContracts[0] ||
      null,
    [save.availableContracts, save.activeContractId]
  );

  const contractFit = useMemo(
    () => analyzeContractFit(specs, activeContract),
    [specs, activeContract]
  );

  const selectedMilestone = useMemo(
    () =>
      STAR_MILESTONES.find((m) => m.id === save.selectedDestinationId) || STAR_MILESTONES[0],
    [save.selectedDestinationId]
  );

  const currentLevelTier = useMemo(
    () => AGENCY_LEVELS.find((t) => t.level === save.level) || AGENCY_LEVELS[0],
    [save.level]
  );

  const nextLevelTier = useMemo(
    () => AGENCY_LEVELS.find((t) => t.level === save.level + 1) || null,
    [save.level]
  );

  const [telemetry, setTelemetry] = useState<FlightTelemetry>(() => ({
    phase: 'idle',
    countdownSec: 0,
    altitudeKm: 0,
    targetAltitudeKm: activeContract?.targetAltitudeKm || selectedMilestone.altitudeKm,
    maxPossibleKm: specs.effectiveMaxKm,
    velocityKmS: 0,
    fuelPct: 100,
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
    usesParachuteOnly: specs.usesParachuteOnly,
    launchDurationSec: 0,
  }));

  const flightRef = useRef<FlightTelemetry>(telemetry);
  useEffect(() => {
    flightRef.current = telemetry;
  }, [telemetry]);

  useEffect(() => {
    setTelemetry((prev) => {
      if (prev.phase !== 'idle') return prev;
      const next: FlightTelemetry = {
        ...prev,
        targetAltitudeKm: activeContract?.targetAltitudeKm || selectedMilestone.altitudeKm,
        maxPossibleKm: specs.effectiveMaxKm,
        usesParachuteOnly: specs.usesParachuteOnly,
      };
      flightRef.current = next;
      return next;
    });
  }, [activeContract, selectedMilestone, specs.effectiveMaxKm, specs.usesParachuteOnly]);

  // Jam simulasi, pendapatan pasif, dan timer riset
  useEffect(() => {
    const timer = window.setInterval(() => {
      const currentNow = Date.now();
      setNowMs(currentNow);

      setSave((prev) => {
        let changed = false;
        let { cash, simDay, simMinutes, researchLevels, activeResearch } = prev;

        if (simSpeed > 0) {
          const fx = getFacilityEffects(prev.facilityLevels);
          const satTechLv = prev.researchLevels['res-orbital-income'] || 0;
          const perSec = Math.round(
            prev.satellitesInOrbit * (8 + satTechLv * 18) * fx.satelliteIncomeMult +
              fx.padIncomePerSec
          );
          cash += perSec * simSpeed;
          const total = simMinutes + SIM_MINUTES_PER_SECOND * simSpeed;
          simDay += Math.floor(total / 1440);
          simMinutes = total % 1440;
          changed = true;
        }

        const done = prev.activeResearch.filter((j) => currentNow >= j.endsAtMs);
        if (done.length > 0) {
          researchLevels = { ...prev.researchLevels };
          for (const job of done) researchLevels[job.nodeId] = job.targetLevel;
          activeResearch = prev.activeResearch.filter((j) => currentNow < j.endsAtMs);
          changed = true;
        }

        return changed
          ? { ...prev, cash, simDay, simMinutes, researchLevels, activeResearch }
          : prev;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [simSpeed]);

  // 60 FPS Smooth Flight Physics Loop:
  // Countdown -> Gradual Ascent -> Stage Separation -> Orbital Loop -> Payload Fairing Deploy -> Reentry -> SpaceX Landing Burn
  useEffect(() => {
    if (telemetry.phase === 'idle' || telemetry.phase === 'landed') return;

    let rafId = 0;
    let lastTime = performance.now();
    let lastBeepSecond = 4;
    let stageSepSoundPlayed = false;

    const step = (now: number) => {
      const dt = Math.min(0.033, (now - lastTime) / 1000);
      lastTime = now;

      const prev = flightRef.current;
      if (prev.phase === 'idle' || prev.phase === 'landed') return;

      let next: FlightTelemetry = { ...prev };

      if (prev.phase === 'countdown') {
        const nextCd = Math.max(0, prev.countdownSec - dt);
        const ceilSec = Math.ceil(nextCd);
        if (ceilSec < lastBeepSecond && ceilSec >= 1) {
          lastBeepSecond = ceilSec;
          spaceSound.playCountdownBeep(false);
        }
        if (nextCd <= 0.85) {
          spaceSound.startEngineRumble(0.55);
        }
        if (nextCd <= 0) {
          spaceSound.playCountdownBeep(true);
          spaceSound.startEngineRumble(0.95);
          next = {
            ...prev,
            phase: 'ascent',
            countdownSec: 0,
            velocityKmS: 0.08,
          };
        } else {
          next = { ...prev, countdownSec: nextCd };
        }
      } else if (prev.phase === 'ascent' || prev.phase === 'stage_sep') {
        // Rocket climbs specifically up to the contract's target altitude (capped by rocket max range)
        const ceilingKm = Math.min(prev.maxPossibleKm, prev.targetAltitudeKm);
        // Smooth, measured ascent (~11 seconds so staging & climb are clearly visible!)
        const fuelDrainRate = 8.8;
        const nextFuel = Math.max(0, prev.fuelPct - fuelDrainRate * dt);
        const progress = 1 - nextFuel / 100;

        // Smooth S-curve acceleration (starts gentle past launch tower, accelerates smoothly into orbit)
        const smoothCurve =
          progress < 0.5
            ? 2 * progress * progress
            : 1 - Math.pow(-2 * progress + 2, 2) / 2;
        const nextAlt = Math.min(ceilingKm, ceilingKm * smoothCurve);

        const hasStagingParts =
          specs.hasStage2 ||
          save.loadout.booster === 'booster-twin' ||
          save.loadout.booster === 'booster-heavy-reusable';

        const stageSepTriggered =
          hasStagingParts && !prev.stageSeparated && progress >= 0.48;

        if (stageSepTriggered && !stageSepSoundPlayed) {
          stageSepSoundPlayed = true;
          spaceSound.playStageSep();
        }

        const nextStageSepAnim =
          prev.stageSeparated || stageSepTriggered
            ? Math.min(1, prev.stageSepAnimProgress + dt * 0.65)
            : 0;

        const nextPitch =
          progress <= 0.2 ? 0 : Math.min(68, ((progress - 0.2) / 0.8) * 68);
        const nextVel = Math.max(
          0.15,
          Math.min(11.2, (ceilingKm / 35) * Math.pow(progress, 1.15) + 0.4)
        );

        spaceSound.updateEngineRumble(Math.max(0.35, 1 - progress * 0.45));

        if (nextFuel <= 0) {
          const reachedTarget = ceilingKm >= prev.targetAltitudeKm * 0.99;
          spaceSound.updateEngineRumble(0.18);
          next = {
            ...prev,
            phase: 'orbiting',
            altitudeKm: ceilingKm,
            fuelPct: 0,
            velocityKmS: ceilingKm >= 90 ? 7.8 : 0.4,
            pitchDeg: 85,
            stageSeparated: hasStagingParts ? true : prev.stageSeparated,
            stageSepAnimProgress: nextStageSepAnim,
            orbitProgress: 0,
            reachedContractAltitude: reachedTarget,
            launchDurationSec: prev.launchDurationSec + dt,
          };
        } else {
          next = {
            ...prev,
            phase:
              (prev.stageSeparated || stageSepTriggered) && nextStageSepAnim < 0.7
                ? 'stage_sep'
                : 'ascent',
            altitudeKm: nextAlt,
            fuelPct: nextFuel,
            velocityKmS: nextVel,
            pitchDeg: nextPitch,
            stageSeparated: prev.stageSeparated || stageSepTriggered,
            stageSepAnimProgress: nextStageSepAnim,
            launchDurationSec: prev.launchDurationSec + dt,
          };
        }
      } else if (prev.phase === 'orbiting') {
        // Rocket completes an orbital pass around Earth at the contract's target altitude!
        const nextOrbit = prev.orbitProgress + dt * 0.22; // ~4.5 seconds per orbital pass
        spaceSound.updateEngineRumble(0.1);

        if (nextOrbit >= 1.0) {
          spaceSound.stopEngineRumble();
          next = {
            ...prev,
            phase: 'reentry',
            orbitProgress: 1.0,
            heatShieldActive: specs.hasHeatShield && prev.altitudeKm >= 80,
            pitchDeg: 0,
            launchDurationSec: prev.launchDurationSec + dt,
          };
        } else {
          next = {
            ...prev,
            orbitProgress: nextOrbit,
            launchDurationSec: prev.launchDurationSec + dt,
          };
        }
      } else if (prev.phase === 'deploying') {
        // Fairing opens & Satellite physically ejects into orbit!
        const nextDeploy = Math.min(1, prev.deployAnimProgress + dt * 0.65);
        const nextOrbit = prev.orbitProgress + dt * 0.16;

        if (nextDeploy >= 1) {
          spaceSound.stopEngineRumble();
          next = {
            ...prev,
            phase: 'reentry',
            deployAnimProgress: 1,
            satelliteDeployed: true,
            orbitProgress: nextOrbit,
            heatShieldActive: specs.hasHeatShield && prev.altitudeKm >= 80,
            pitchDeg: 0,
            launchDurationSec: prev.launchDurationSec + dt,
          };
        } else {
          next = {
            ...prev,
            deployAnimProgress: nextDeploy,
            orbitProgress: nextOrbit,
            launchDurationSec: prev.launchDurationSec + dt,
          };
        }
      } else if (prev.phase === 'reentry' || prev.phase === 'landing_burn') {
        const burnThresholdKm = prev.usesParachuteOnly
          ? Math.max(2.5, prev.targetAltitudeKm * 0.25)
          : Math.max(6, Math.min(28, prev.targetAltitudeKm * 0.18));

        const inFinalLandingPhase = prev.altitudeKm <= burnThresholdKm;
        const descentRate = inFinalLandingPhase
          ? Math.max(1.2, prev.altitudeKm * 0.65)
          : Math.max(3.5, prev.altitudeKm * 0.55);

        const nextAlt = Math.max(0, prev.altitudeKm - descentRate * dt);

        if (prev.usesParachuteOnly) {
          const chuteOpen = nextAlt <= burnThresholdKm;
          next = {
            ...prev,
            phase: 'reentry',
            altitudeKm: nextAlt,
            velocityKmS: chuteOpen ? 0.12 : descentRate,
            parachuteDeployed: chuteOpen,
            pitchDeg: 0,
          };
        } else {
          const legsTarget = nextAlt <= burnThresholdKm * 0.65 ? 1 : 0;
          const nextLegs =
            legsTarget > prev.landingLegsProgress
              ? Math.min(1, prev.landingLegsProgress + dt * 1.45)
              : prev.landingLegsProgress;

          if (inFinalLandingPhase) {
            spaceSound.startEngineRumble(0.82);
          }

          next = {
            ...prev,
            phase: inFinalLandingPhase ? 'landing_burn' : 'reentry',
            altitudeKm: nextAlt,
            velocityKmS: inFinalLandingPhase ? Math.max(0.05, nextAlt * 0.12) : descentRate,
            heatShieldActive: specs.hasHeatShield && nextAlt > 18,
            parachuteDeployed: false,
            landingBurnActive: inFinalLandingPhase,
            landingLegsProgress: nextLegs,
            pitchDeg: 0,
          };
        }

        if (nextAlt <= 0) {
          spaceSound.stopEngineRumble();
          spaceSound.playTouchdown();

          const reachedKm = Math.min(prev.maxPossibleKm, prev.targetAltitudeKm);
          const targetKm = prev.targetAltitudeKm;
          const reachedTarget = prev.reachedContractAltitude || reachedKm >= targetKm * 0.99;
          const contractNeedsSat = activeContract?.type === 'satellite';
          const contractNeedsCrew = activeContract?.requiresSafeReturn;

          const satOk = !contractNeedsSat || prev.satelliteDeployed;
          const crewOk =
            !contractNeedsCrew ||
            specs.payloadKind === 'crew' ||
            specs.payloadKind === 'lander';
          const contractSucceeded = Boolean(
            activeContract && reachedTarget && satOk && crewOk
          );

          if (contractSucceeded || reachedTarget) {
            window.setTimeout(() => spaceSound.playSuccessFanfare(), 240);
          }

          const contractBonusMult = 1 + (save.researchLevels['res-contract'] || 0) * 0.12;
          const recoveryBonusMult = 1 + (save.researchLevels['res-recovery'] || 0) * 0.1;

          const baseFlightCash = Math.round(
            (45 + Math.log10(Math.max(2, reachedKm)) * 95) * recoveryBonusMult * effects.flightCashMult
          );
          const contractCash = contractSucceeded
            ? Math.round(
                (activeContract?.rewardCash || 0) *
                  contractBonusMult *
                  (1 + (save.reputation - 50) / 500)
              )
            : 0;
          const landingRefund = prev.usesParachuteOnly
            ? 0
            : Math.round(fuelPaidRef.current * effects.landingRefundPct);
          const totalCashEarned = baseFlightCash + contractCash + landingRefund;
          const totalXpEarned = Math.round(
            (Math.round(25 + Math.log10(Math.max(2, reachedKm)) * 35) +
              (contractSucceeded ? activeContract?.rewardXp || 0 : 0)) *
              effects.xpMult
          );
          const reputationDelta = contractSucceeded ? 4 : reachedTarget ? 1 : -3;

          const portalCoinsWon = contractSucceeded
            ? activeContract?.rewardPortalCoins || 5
            : reachedTarget
              ? 3
              : 1;

          commitSave((s) => {
            const nextCompleted =
              contractSucceeded && activeContract
                ? Array.from(new Set([...s.completedContractIds, activeContract.id]))
                : s.completedContractIds;
            const nextActiveCtr =
              contractSucceeded && activeContract
                ? s.availableContracts.find((c) => !nextCompleted.includes(c.id))?.id ||
                  s.availableContracts[0]?.id ||
                  null
                : s.activeContractId;

            return {
              ...s,
              cash: s.cash + totalCashEarned,
              xp: s.xp + totalXpEarned,
              highestAltitudeKm: Math.max(s.highestAltitudeKm, reachedKm),
              totalLaunches: s.totalLaunches + 1,
              satellitesInOrbit: s.satellitesInOrbit + (prev.satelliteDeployed ? 1 : 0),
              astronautsReturned:
                s.astronautsReturned +
                (crewOk &&
                (specs.payloadKind === 'crew' || specs.payloadKind === 'lander') &&
                reachedTarget
                  ? 1
                  : 0),
              activeContractId: nextActiveCtr,
              completedContractIds: nextCompleted,
              reputation: Math.min(100, Math.max(0, s.reputation + reputationDelta)),
            };
          });

          void awardPortalCoins(portalCoinsWon, Math.max(reachedKm, save.xp + totalXpEarned));

          let summary = `Ketinggian: ${formatAltitude(reachedKm)} • +${formatAgencyCash(totalCashEarned)} & +${totalXpEarned} XP`;
          if (contractSucceeded && activeContract) {
            summary = `Kontrak "${activeContract.title}" SUKSES! +${formatAgencyCash(totalCashEarned)} & +${totalXpEarned} XP`;
          } else if (activeContract && !reachedTarget) {
            summary = `Jangkauan roket (${formatAltitude(prev.maxPossibleKm)}) belum mencapai target kontrak (${formatAltitude(targetKm)}).`;
          } else if (activeContract && !satOk) {
            summary = 'Target tercapai, tetapi Satelit belum di-Deploy saat mengorbit!';
          } else if (activeContract && !crewOk) {
            summary = 'Kontrak ini mewajibkan Kapsul Astronot terpasang di Hangar!';
          }

          next = {
            ...next,
            phase: 'landed',
            altitudeKm: 0,
            velocityKmS: 0,
            pitchDeg: 0,
            heatShieldActive: false,
            parachuteDeployed: false,
            landingBurnActive: false,
            landingLegsProgress: prev.usesParachuteOnly ? 0 : 1,
            outcomeTitle: contractSucceeded ? 'MISI & KONTRAK SUKSES!' : 'PENDARATAN SELESAI',
            outcomeSummary: summary,
            outcomeSuccess: contractSucceeded || reachedTarget,
          };
        }
      }

      flightRef.current = next;
      setTelemetry(next);

      if (next.phase !== 'idle' && next.phase !== 'landed') {
        rafId = window.requestAnimationFrame(step);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    telemetry.phase,
    specs,
    save.loadout.booster,
    activeContract,
    save.researchLevels,
    save.xp,
    save.reputation,
    effects,
    commitSave,
    awardPortalCoins,
  ]);

  const handleAutoBuildForContract = () => {
    const res = buildOptimalLoadoutForContract(
      activeContract,
      save.unlockedParts,
      save.level,
      save.cash,
      save.researchLevels,
      effects.partDiscount
    );
    if (!res.loadout) {
      spaceSound.playUiClick(240);
      showNotice('Belum ada kombinasi part yang cukup untuk level/dana saat ini.');
      return;
    }

    spaceSound.playAssembleSound();

    commitSave((prev) => ({
      ...prev,
      cash: Math.max(0, prev.cash - res.totalBuyCost),
      unlockedParts: Array.from(
        new Set([...prev.unlockedParts, ...res.partsToBuy.map((p) => p.id)])
      ),
      loadout: res.loadout!,
    }));

    showNotice(
      res.totalBuyCost > 0
        ? `Roket dirakit otomatis sesuai kontrak! (Beli part: ${formatAgencyCash(res.totalBuyCost)})`
        : 'Roket dirakit otomatis sesuai kontrak (tanpa overkill)!'
    );
  };

  const handleResetToStarterBuild = () => {
    const base = createInitialSpaceSave().loadout;
    spaceSound.playAssembleSound();
    commitSave((prev) => ({
      ...prev,
      loadout: base,
    }));
    showNotice('Roket dikembalikan ke rangka dasar. Silakan rakit sesuai kebutuhan kontrak!');
  };

  const handleLaunchRocket = () => {
    if (telemetry.phase !== 'idle' && telemetry.phase !== 'landed') return;
    if (!specs.canLiftOff) {
      spaceSound.playUiClick(240);
      showNotice('TWR < 1.05! Roket terlalu berat. Pasang mesin lebih kuat di Hangar.');
      return;
    }
    if (windKnots > effects.windLimitKnots) {
      spaceSound.playUiClick(240);
      showNotice(
        `Angin ${windKnots} kn melewati batas ${effects.windLimitKnots} kn. Tunggu reda atau upgrade Pad Alpha.`
      );
      return;
    }
    if (save.cash < fuelCost) {
      spaceSound.playUiClick(240);
      showNotice(`Dana bahan bakar kurang (${formatAgencyCash(fuelCost)} dibutuhkan).`);
      return;
    }

    spaceSound.playCountdownBeep(false);
    commitSave((prev) => ({
      ...prev,
      cash: Math.max(0, prev.cash - fuelCost),
    }));
    fuelPaidRef.current = fuelCost;
    setModal(null);

    const initialFlight: FlightTelemetry = {
      phase: 'countdown',
      countdownSec: 3,
      altitudeKm: 0,
      targetAltitudeKm: activeContract?.targetAltitudeKm || selectedMilestone.altitudeKm,
      maxPossibleKm: specs.effectiveMaxKm,
      velocityKmS: 0,
      fuelPct: 100,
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
      usesParachuteOnly: specs.usesParachuteOnly,
      launchDurationSec: 0,
    };
    flightRef.current = initialFlight;
    setTelemetry(initialFlight);
  };

  const handleDeploySatellite = () => {
    if (telemetry.satelliteDeployed || telemetry.phase === 'deploying') return;
    if (specs.payloadKind !== 'satellite' && specs.payloadKind !== 'lander') {
      showNotice('Pasang Fairing Satelit di Hangar terlebih dahulu!');
      return;
    }
    if (!telemetry.reachedContractAltitude || telemetry.phase !== 'orbiting') {
      showNotice(
        `Tunggu roket mencapai ketinggian kontrak (${formatAltitude(telemetry.targetAltitudeKm)}) dan masuk orbit!`
      );
      return;
    }
    spaceSound.playSatelliteDeploy();
    const updated: FlightTelemetry = {
      ...flightRef.current,
      phase: 'deploying',
      deployAnimProgress: 0.02,
    };
    flightRef.current = updated;
    setTelemetry(updated);
    showNotice('Membuka fairing & melepaskan satelit ke orbit Bumi!');
  };

  const handleResetPad = () => {
    spaceSound.playUiClick(620);
    const resetState: FlightTelemetry = {
      phase: 'idle',
      countdownSec: 0,
      altitudeKm: 0,
      targetAltitudeKm: activeContract?.targetAltitudeKm || selectedMilestone.altitudeKm,
      maxPossibleKm: specs.effectiveMaxKm,
      velocityKmS: 0,
      fuelPct: 100,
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
      usesParachuteOnly: specs.usesParachuteOnly,
      launchDurationSec: 0,
    };
    flightRef.current = resetState;
    setTelemetry(resetState);
  };

  const handleBuyOrEquipPart = (partId: string) => {
    const part = getPartById(partId);
    if (save.level < part.unlockLevel) {
      spaceSound.playUiClick(240);
      showNotice(`Terbuka pada Agensi Level ${part.unlockLevel}!`);
      return;
    }

    const price = getDiscountedCost(part.cost, effects.partDiscount);
    const alreadyUnlocked = save.unlockedParts.includes(part.id);
    if (!alreadyUnlocked) {
      if (save.cash < price) {
        spaceSound.playUiClick(240);
        showNotice(`Dana tidak cukup. Butuh ${formatAgencyCash(price)}.`);
        return;
      }
      spaceSound.playAssembleSound();
      commitSave((prev) => ({
        ...prev,
        cash: prev.cash - price,
        unlockedParts: [...prev.unlockedParts, part.id],
        loadout: { ...prev.loadout, [part.slot]: part.id },
      }));
      showNotice(`Merakit & memasang ${part.name}!`);
      return;
    }

    spaceSound.playAssembleSound();
    commitSave((prev) => ({
      ...prev,
      loadout: { ...prev.loadout, [part.slot]: part.id },
    }));
    showNotice(`${part.name} terpasang di VAB Hangar.`);
  };

  const handleStartResearch = (nodeId: string) => {
    const node = RESEARCH_NODES.find((n) => n.id === nodeId);
    if (!node) return;
    const currentLv = save.researchLevels[nodeId] || 0;
    if (currentLv >= node.maxLevel) {
      showNotice('Riset ini sudah mencapai Level Maksimal!');
      return;
    }
    if (save.activeResearch.some((j) => j.nodeId === nodeId)) {
      showNotice('Riset ini sedang berjalan di lab.');
      return;
    }
    if (save.activeResearch.length >= save.researchSlotsUnlocked) {
      showNotice('Semua slot riset paralel sedang penuh!');
      return;
    }

    const cost = Math.round(node.baseCost * Math.pow(node.costMultiplier, currentLv));
    if (save.cash < cost) {
      showNotice(`Dana riset kurang (${formatAgencyCash(cost)} dibutuhkan).`);
      return;
    }

    spaceSound.playUiClick(820);
    const speedLv = save.researchLevels['res-speed'] || 0;
    const speedFactor = Math.max(0.35, 1 - speedLv * 0.08);
    const durationMs = Math.round((node.baseDurationSec + currentLv * 5) * speedFactor * 1000);
    const startedAtMs = Date.now();

    commitSave((prev) => ({
      ...prev,
      cash: prev.cash - cost,
      activeResearch: [
        ...prev.activeResearch,
        {
          slotIndex: prev.activeResearch.length + 1,
          nodeId,
          targetLevel: currentLv + 1,
          startedAtMs,
          endsAtMs: startedAtMs + durationMs,
        },
      ],
    }));
    showNotice(`Riset ${node.name} Lv.${currentLv + 1} dimulai!`);
  };

  const handleInstantFinishResearch = async (nodeId: string) => {
    const job = save.activeResearch.find((j) => j.nodeId === nodeId);
    if (!job || busyReward) return;
    setBusyReward(true);
    try {
      const nextCoins = await onSpendPortalCoins(5, `Instant Research: ${nodeId}`, 'nalar-space');
      spaceSound.playSuccessFanfare();
      setLivePortalCoins(nextCoins);
      onCoinsChanged?.(nextCoins);
      commitSave((prev) => ({
        ...prev,
        researchLevels: {
          ...prev.researchLevels,
          [nodeId]: job.targetLevel,
        },
        activeResearch: prev.activeResearch.filter((j) => j.nodeId !== nodeId),
      }));
      showNotice('Riset selesai seketika!');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Koin NalarPlay tidak mencukupi (5 Koin).');
    } finally {
      setBusyReward(false);
    }
  };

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
    ? Math.min(
        100,
        Math.max(
          0,
          ((save.xp - currentLevelTier.xpRequired) /
            Math.max(1, nextLevelTier.xpRequired - currentLevelTier.xpRequired)) *
            100
        )
      )
    : 100;

  const isFlying =
    telemetry.phase === 'countdown' ||
    telemetry.phase === 'ascent' ||
    telemetry.phase === 'stage_sep' ||
    telemetry.phase === 'orbiting' ||
    telemetry.phase === 'deploying' ||
    telemetry.phase === 'reentry' ||
    telemetry.phase === 'landing_burn';

  // Deploy button unlocks ONLY when rocket has reached the contract's altitude and entered orbit!
  const canDeploySatNow =
    telemetry.phase === 'orbiting' &&
    telemetry.reachedContractAltitude &&
    !telemetry.satelliteDeployed &&
    (specs.payloadKind === 'satellite' || specs.payloadKind === 'lander');


  const flightBusy = !['idle', 'landed'].includes(telemetry.phase);

  const openModal = (next: Exclude<SpaceModal, null>, facility: FacilityId | null = null) => {
    if (flightBusy && (next === 'hangar' || next === 'build' || next === 'contracts')) {
      showNotice('Tunggu roket mendarat sebelum mengubah bandar antariksa.');
      return;
    }
    spaceSound.playUiClick(660);
    setFocusFacility(facility);
    setModal(next);
  };

  const handleSelectFacility = (id: FacilityId) => {
    if (id === 'hangar_vab') openModal('hangar');
    else openModal('build', id);
  };

  const handleUpgradeFacility = (id: FacilityId) => {
    const def = SPACEPORT_FACILITIES.find((f) => f.id === id);
    if (!def || flightBusy) return;
    const current = save.facilityLevels[id];
    if (current >= def.maxLevel) return;
    if (save.level < def.unlockLevel) {
      showNotice(`Terbuka pada Agensi Level ${def.unlockLevel}.`);
      return;
    }
    const cost = getFacilityUpgradeCost(def, current);
    if (save.cash < cost) {
      spaceSound.playUiClick(240);
      showNotice(`Dana tidak cukup. Butuh ${formatAgencyCash(cost)}.`);
      return;
    }
    spaceSound.playAssembleSound();
    commitSave((prev) => ({
      ...prev,
      cash: prev.cash - cost,
      facilityLevels: { ...prev.facilityLevels, [id]: prev.facilityLevels[id] + 1 },
    }));
    showNotice(`${def.name} sekarang Lv.${current + 1}.`);
  };

  const handleTakeContract = (ctr: AgencyContract) => {
    const auto = buildOptimalLoadoutForContract(
      ctr,
      save.unlockedParts,
      save.level,
      save.cash,
      save.researchLevels,
      effects.partDiscount
    );
    spaceSound.playAssembleSound();
    commitSave((prev) => ({
      ...prev,
      activeContractId: ctr.id,
      cash: auto.loadout ? Math.max(0, prev.cash - auto.totalBuyCost) : prev.cash,
      unlockedParts: auto.loadout
        ? Array.from(new Set([...prev.unlockedParts, ...auto.partsToBuy.map((p) => p.id)]))
        : prev.unlockedParts,
      loadout: auto.loadout ?? prev.loadout,
    }));
    setModal(null);
    showNotice(
      auto.loadout
        ? `Kontrak "${ctr.title}" aktif dan roket sudah dirakit.`
        : `Kontrak "${ctr.title}" aktif. Sesuaikan roket di Hangar.`
    );
  };

  const handleUnlockThirdSlot = async () => {
    if (busyReward) return;
    setBusyReward(true);
    try {
      const nextCoins = await onSpendPortalCoins(25, 'Unlock Research Slot 3 NalarSpace', 'nalar-space');
      spaceSound.playSuccessFanfare();
      setLivePortalCoins(nextCoins);
      onCoinsChanged?.(nextCoins);
      commitSave((prev) => ({ ...prev, researchSlotsUnlocked: 3 }));
      showNotice('Slot riset ke-3 terbuka.');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Butuh 25 Koin NalarPlay.');
    } finally {
      setBusyReward(false);
    }
  };

  const fitTone =
    contractFit.status === 'optimal'
      ? 'bg-emerald-200 text-emerald-900'
      : contractFit.status === 'overkill'
        ? 'bg-amber-200 text-amber-900'
        : 'bg-rose-200 text-rose-900';

  const flightMessage: Record<FlightTelemetry['phase'], string> = {
    idle: '',
    countdown: `Hitung mundur: T-${Math.ceil(telemetry.countdownSec)}`,
    ascent: 'Roket mendaki menuju target',
    stage_sep: 'Booster samping terpisah',
    orbiting: `Mengorbit (${Math.round(telemetry.orbitProgress * 100)}% putaran)`,
    deploying: 'Fairing terbuka, satelit dilepas',
    reentry: telemetry.usesParachuteOnly ? 'Parasut menuju Drone Ship' : 'Masuk atmosfer',
    landing_burn: 'Landing burn di atas Drone Ship',
    landed: '',
  };

  const modalTitle: Record<Exclude<SpaceModal, null>, string> = {
    hangar: 'VAB Hangar',
    build: 'Bangun dan upgrade',
    contracts: 'Papan kontrak',
    research: 'Lab riset',
    starmap: 'Star Map',
  };

  const rail = [
    { id: 'hangar', label: 'Hangar', icon: Warehouse },
    { id: 'build', label: 'Bangun', icon: Hammer },
    { id: 'contracts', label: 'Kontrak', icon: FileCheck2 },
    { id: 'research', label: 'Riset', icon: FlaskConical },
    { id: 'starmap', label: 'Star Map', icon: Orbit },
  ] as const;

  const openContracts = save.availableContracts.filter(
    (c) => !save.completedContractIds.includes(c.id)
  ).length;

  return (
    <div className="relative mx-auto h-[100dvh] w-full max-w-[480px] select-none overflow-hidden bg-[#CBEFE5] text-slate-900 md:max-w-none">
      <Spaceport3DCanvas
        loadout={save.loadout}
        telemetry={telemetry}
        facilityLevels={save.facilityLevels}
        satellitesInOrbit={save.satellitesInOrbit}
        onSelectFacility={handleSelectFacility}
      />

      {/* HUD atas */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 space-y-2 p-2.5 pt-[calc(env(safe-area-inset-top,0px)+10px)]">
        <div className="flex items-center gap-2">
          <button type="button" onClick={handleExitGame} className={`${BTN} pointer-events-auto flex items-center gap-1 rounded-xl bg-white px-2.5 py-1.5 text-xs`}>
            <ArrowLeft className="h-3.5 w-3.5" /> Portal
          </button>
          <button type="button" onClick={toggleSound} aria-label={muted ? 'Nyalakan suara' : 'Matikan suara'} className={`${BTN} pointer-events-auto rounded-xl bg-white p-1.5`}>
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <div className={`${CARD} ml-auto flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-[11px] font-black`}>
            <span>Lv.{save.level}</span>
            <span className="h-2 w-16 overflow-hidden rounded-full border border-slate-900 bg-slate-100">
              <span className="block h-full bg-sky-400" style={{ width: `${xpProgressPct}%` }} />
            </span>
            <span>{nextLevelTier ? `${save.xp}/${nextLevelTier.xpRequired} XP` : 'MAX'}</span>
          </div>
        </div>

        <div className="flex items-start justify-between gap-2">
          <div className={`${CARD} flex min-w-0 items-center gap-2 rounded-2xl px-2.5 py-2`}>
            <Rocket className="h-6 w-6 shrink-0 text-orange-500" />
            <div className="min-w-0">
              <div className="truncate text-xs font-black">{save.agencyName}</div>
              <div className="text-[11px] font-bold text-slate-500">
                Hari {save.simDay} • {formatSimClock(save.simMinutes)}
              </div>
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

        <div className="flex flex-wrap items-center gap-1.5">
          <div className={`${CARD} pointer-events-auto flex rounded-xl p-0.5`}>
            {([0, 1, 2, 4] as SimSpeed[]).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={simSpeed === s}
                aria-label={s === 0 ? 'Jeda simulasi' : `Kecepatan ${s}x`}
                onClick={() => {
                  spaceSound.playUiClick(600 + s * 60);
                  setSimSpeed(s);
                }}
                className={`min-w-[30px] rounded-lg px-1.5 py-1 text-[11px] font-black ${simSpeed === s ? 'bg-slate-900 text-white' : ''}`}
              >
                {s === 0 ? '||' : `${s}x`}
              </button>
            ))}
          </div>
          <div className={`flex items-center gap-1 rounded-full border-2 border-slate-900 px-2 py-1 text-[11px] font-black ${windKnots > effects.windLimitKnots ? 'bg-rose-200' : 'bg-white'}`}>
            <Wind className="h-3 w-3" /> Angin {windKnots} kn
          </div>
          <div className="rounded-full border-2 border-slate-900 bg-white px-2 py-1 text-[11px] font-black">
            Kepercayaan {save.reputation}
          </div>
        </div>

        {toast && (
          <div role="status" className={`${CARD} mx-auto max-w-sm rounded-xl !bg-yellow-100 px-3 py-2 text-xs font-bold`}>
            {toast}
          </div>
        )}
      </div>

      {/* Rail menu kanan */}
      <nav className="absolute right-2.5 top-[42%] z-20 flex -translate-y-1/2 flex-col gap-2">
        {rail.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" onClick={() => openModal(id)} className={`${BTN} relative flex h-[52px] w-[52px] flex-col items-center justify-center rounded-2xl bg-white text-[9px]`}>
            <Icon className="mb-0.5 h-5 w-5" />
            {label}
            {id === 'contracts' && openContracts > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-slate-900 bg-orange-400 text-[10px]">
                {openContracts}
              </span>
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
            <button type="button" onClick={handleResetPad} className={`${BTN} mt-2 w-full rounded-xl bg-emerald-300 py-2.5 text-xs`}>
              Siapkan roket
            </button>
          </div>
        ) : isFlying ? (
          <div className={`${CARD} rounded-2xl p-3`}>
            <div className="text-xs font-black">{flightMessage[telemetry.phase]}</div>
            <div className="mt-1.5 grid grid-cols-3 text-[11px] font-bold text-slate-600">
              <span>{formatAltitude(telemetry.altitudeKm)}</span>
              <span className="text-center">{telemetry.velocityKmS.toFixed(2)} km/s</span>
              <span className="text-right">BBM {Math.round(telemetry.fuelPct)}%</span>
            </div>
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
                <span className={`shrink-0 rounded-md border border-slate-900 px-1.5 py-0.5 text-[10px] font-black ${fitTone}`}>
                  {contractFit.label}
                </span>
              </button>
            )}
            <button type="button" onClick={handleLaunchRocket} className={`${BTN} flex w-full items-center justify-center gap-2 rounded-2xl bg-orange-400 py-3.5 text-sm`}>
              <Rocket className="h-5 w-5" /> LUNCURKAN ROKET
              <span className="text-xs">({formatAgencyCash(fuelCost)})</span>
            </button>
          </>
        )}
      </div>

      {/* Modal */}
      {modal && (
        <div className="absolute inset-0 z-40 flex items-end justify-center bg-slate-900/40 sm:items-center" onClick={() => setModal(null)}>
          <div role="dialog" aria-modal="true" aria-label={modalTitle[modal]} onClick={(e) => e.stopPropagation()} className="flex max-h-[82dvh] w-full max-w-[460px] flex-col rounded-t-3xl border-2 border-slate-900 bg-[#F4FBF8] shadow-[0_3px_0_#0f172a] sm:rounded-3xl">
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
                    <span className={`rounded-md border border-slate-900 px-1.5 py-0.5 text-[10px] font-black ${fitTone}`}>{contractFit.label}</span>
                    <p className="mt-1.5 text-[11px] font-semibold text-slate-600">{contractFit.detail}</p>
                    {activeContract && (
                      <>
                        <div className="mt-2 flex justify-between text-[10px] font-bold">
                          <span>Jangkauan {formatAltitude(specs.effectiveMaxKm)}</span>
                          <span>Target {formatAltitude(activeContract.targetAltitudeKm)}</span>
                        </div>
                        <div className="mt-1 h-3 overflow-hidden rounded-full border-2 border-slate-900 bg-white">
                          <div className="h-full bg-emerald-400" style={{ width: `${Math.min(100, Math.max(6, (specs.effectiveMaxKm / Math.max(1, activeContract.targetAltitudeKm * 1.5)) * 100))}%` }} />
                        </div>
                      </>
                    )}
                    <div className="mt-2 grid grid-cols-4 gap-1 text-center text-[10px] font-bold">
                      <span>Massa<br /><b>{specs.totalMassTon} t</b></span>
                      <span>Dorong<br /><b>{specs.totalThrustKn} kN</b></span>
                      <span>TWR<br /><b className={specs.canLiftOff ? 'text-emerald-600' : 'text-rose-600'}>{specs.twr}x</b></span>
                      <span>Bahan bakar<br /><b>{formatAgencyCash(fuelCost)}</b></span>
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-2">
                      <button type="button" onClick={handleAutoBuildForContract} className={`${BTN} flex items-center justify-center gap-1 rounded-xl bg-emerald-300 py-2 text-xs`}>
                        <Sparkles className="h-3.5 w-3.5" /> Auto-Build
                      </button>
                      <button type="button" onClick={handleResetToStarterBuild} className={`${BTN} flex items-center justify-center gap-1 rounded-xl bg-white py-2 text-xs`}>
                        <RotateCcw className="h-3.5 w-3.5" /> Rakit dari awal
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-5 gap-1">
                    {(
                      [
                        { id: 'nose', label: 'Nose' },
                        { id: 'upper', label: 'Stage-2' },
                        { id: 'core', label: 'Tangki' },
                        { id: 'engine', label: 'Mesin' },
                        { id: 'booster', label: 'Booster' },
                      ] as Array<{ id: RocketPartSlot; label: string }>
                    ).map((sl) => (
                      <button key={sl.id} type="button" aria-pressed={selectedSlot === sl.id} onClick={() => { spaceSound.playUiClick(680); setSelectedSlot(sl.id); }} className={`rounded-xl border-2 border-slate-900 py-1.5 text-[11px] font-black ${selectedSlot === sl.id ? 'bg-slate-900 text-white' : 'bg-white'}`}>
                        {sl.label}
                      </button>
                    ))}
                  </div>

                  {ROCKET_PARTS.filter((p) => p.slot === selectedSlot).map((part) => {
                    const equipped = save.loadout[selectedSlot] === part.id;
                    const owned = save.unlockedParts.includes(part.id);
                    const locked = save.level < part.unlockLevel;
                    const overkill = !!activeContract && part.maxAltitudeKm > activeContract.targetAltitudeKm * 2.5;
                    return (
                      <div key={part.id} className={`${CARD} flex items-start justify-between gap-2 rounded-2xl p-3 ${equipped ? '!bg-emerald-100' : ''}`}>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="h-3 w-3 rounded-full border border-slate-900" style={{ backgroundColor: part.accentColor }} />
                            <h4 className="text-xs font-black">{part.name}</h4>
                            {overkill && <span className="rounded bg-amber-200 px-1 text-[9px] font-black">Overkill</span>}
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-600">{part.description}</p>
                          <p className="mt-1 text-[10px] font-bold text-slate-500">
                            +{formatAltitude(part.maxAltitudeKm)} • {part.thrustKn} kN • {part.massTon} ton
                          </p>
                        </div>
                        {locked ? (
                          <span className="flex shrink-0 items-center gap-1 text-[11px] font-black text-slate-400"><Lock className="h-3 w-3" /> Lv.{part.unlockLevel}</span>
                        ) : equipped ? (
                          <span className="flex shrink-0 items-center gap-1 text-[11px] font-black text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" /> Terpasang</span>
                        ) : (
                          <button type="button" onClick={() => handleBuyOrEquipPart(part.id)} className={`${BTN} shrink-0 rounded-xl bg-emerald-300 px-3 py-1.5 text-[11px]`}>
                            {owned ? 'Rakit' : formatAgencyCash(getDiscountedCost(part.cost, effects.partDiscount))}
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
                    return (
                      <div key={f.id} className={`${CARD} rounded-2xl p-3 ${f.id === focusFacility ? '!bg-yellow-100' : ''}`}>
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-black">{f.name}</h4>
                          <span className="text-[11px] font-black">Lv.{lv}/{f.maxLevel}</span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-600">{f.description}</p>
                        <p className="mt-1 text-[11px] font-bold text-emerald-700">Per level: {f.effectLabel}</p>
                        <button type="button" disabled={max || locked} onClick={() => handleUpgradeFacility(f.id)} className={`${BTN} mt-2 w-full rounded-xl bg-emerald-300 py-2 text-xs`}>
                          {max ? 'Level maksimal' : locked ? `Butuh Agensi Lv.${f.unlockLevel}` : `${lv === 0 ? 'Bangun' : 'Upgrade'} ${formatAgencyCash(getFacilityUpgradeCost(f, lv))}`}
                        </button>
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
                    const pct = job ? Math.min(100, Math.max(0, ((nowMs - job.startedAtMs) / Math.max(1, job.endsAtMs - job.startedAtMs)) * 100)) : 0;
                    return (
                      <div key={node.id} className={`${CARD} rounded-2xl p-3`}>
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="text-xs font-black">{node.name}</h4>
                            <p className="text-[11px] font-bold text-emerald-700">{node.effectLabel}</p>
                            <p className="text-[10px] text-slate-500">Level {lv}/{node.maxLevel}</p>
                          </div>
                          {job ? (
                            <button type="button" disabled={busyReward} onClick={() => void handleInstantFinishResearch(node.id)} className={`${BTN} flex shrink-0 items-center gap-1 rounded-xl bg-yellow-300 px-2.5 py-1.5 text-[11px]`}>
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
                            {Math.max(0, Math.ceil((job.endsAtMs - nowMs) / 1000))} dtk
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
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

