'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Coins,
  Diamond,
  FileCheck2,
  Flame,
  FlaskConical,
  Lock,
  Orbit,
  RefreshCw,
  Rocket,
  RotateCcw,
  Satellite,
  Shield,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wrench,
  Zap,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import HangarAssemblyCanvas from './nalar-space/HangarAssemblyCanvas';
import SpaceFlightCanvas from './nalar-space/SpaceFlightCanvas';
import { spaceSound } from './nalar-space/soundEngine';
import {
  AGENCY_LEVELS,
  RESEARCH_NODES,
  ROCKET_PARTS,
  STAR_MILESTONES,
  analyzeContractFit,
  buildOptimalLoadoutForContract,
  computeLevelFromXp,
  computeRocketSpecs,
  createInitialSpaceSave,
  formatAgencyCash,
  formatAltitude,
  generateContractsForLevel,
  getPartById,
} from './nalar-space/constants';
import type {
  AgencyContract,
  FlightTelemetry,
  NalarSpaceSaveState,
  RocketPartSlot,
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

type SpaceTab = 'launchpad' | 'hangar' | 'contracts' | 'research' | 'starmap';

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
  const [activeTab, setActiveTab] = useState<SpaceTab>('launchpad');
  const [selectedSlot, setSelectedSlot] = useState<RocketPartSlot>('engine');
  const [assemblyPulseId, setAssemblyPulseId] = useState(0);
  const [lastAssembledSlot, setLastAssembledSlot] = useState<RocketPartSlot | null>(null);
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

  // Passive Satellite Income + Research Timer
  useEffect(() => {
    const timer = window.setInterval(() => {
      const currentNow = Date.now();
      setNowMs(currentNow);

      setSave((prev) => {
        let changed = false;
        let nextCash = prev.cash;
        const nextResearchLevels = { ...prev.researchLevels };
        const remainingJobs: NalarSpaceSaveState['activeResearch'] = [];

        const satTechLv = prev.researchLevels['res-orbital-income'] || 0;
        if (prev.satellitesInOrbit > 0) {
          const perSec = prev.satellitesInOrbit * (8 + satTechLv * 18);
          nextCash += perSec;
          changed = true;
        }

        for (const job of prev.activeResearch) {
          if (currentNow >= job.endsAtMs) {
            nextResearchLevels[job.nodeId] = job.targetLevel;
            changed = true;
          } else {
            remainingJobs.push(job);
          }
        }

        if (!changed) return prev;
        return {
          ...prev,
          cash: nextCash,
          researchLevels: nextResearchLevels,
          activeResearch: remainingJobs,
        };
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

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
            stageSeparated: hasStagingParts ? true : prev.stageSeparated,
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
            (45 + Math.log10(Math.max(2, reachedKm)) * 95) * recoveryBonusMult
          );
          const contractCash = contractSucceeded
            ? Math.round((activeContract?.rewardCash || 0) * contractBonusMult)
            : 0;
          const totalCashEarned = baseFlightCash + contractCash;
          const totalXpEarned =
            Math.round(25 + Math.log10(Math.max(2, reachedKm)) * 35) +
            (contractSucceeded ? activeContract?.rewardXp || 0 : 0);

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
    commitSave,
    awardPortalCoins,
  ]);

  const handleAutoBuildForContract = () => {
    const res = buildOptimalLoadoutForContract(
      activeContract,
      save.unlockedParts,
      save.level,
      save.cash,
      save.researchLevels
    );
    if (!res.loadout) {
      spaceSound.playUiClick(240);
      showNotice('Belum ada kombinasi part yang cukup untuk level/dana saat ini.');
      return;
    }

    spaceSound.playAssembleSound();
    setLastAssembledSlot('nose');
    setAssemblyPulseId((p) => p + 1);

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
    setLastAssembledSlot('core');
    setAssemblyPulseId((p) => p + 1);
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
    if (save.cash < specs.buildCost) {
      spaceSound.playUiClick(240);
      showNotice(`Dana bahan bakar kurang (${formatAgencyCash(specs.buildCost)} dibutuhkan).`);
      return;
    }

    spaceSound.playCountdownBeep(false);
    commitSave((prev) => ({
      ...prev,
      cash: Math.max(0, prev.cash - specs.buildCost),
    }));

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

    const alreadyUnlocked = save.unlockedParts.includes(part.id);
    if (!alreadyUnlocked) {
      if (save.cash < part.cost) {
        spaceSound.playUiClick(240);
        showNotice(`Dana tidak cukup. Butuh ${formatAgencyCash(part.cost)}.`);
        return;
      }
      spaceSound.playAssembleSound();
      setLastAssembledSlot(part.slot);
      setAssemblyPulseId((p) => p + 1);
      commitSave((prev) => ({
        ...prev,
        cash: prev.cash - part.cost,
        unlockedParts: [...prev.unlockedParts, part.id],
        loadout: { ...prev.loadout, [part.slot]: part.id },
      }));
      showNotice(`Merakit & memasang ${part.name}!`);
      return;
    }

    spaceSound.playAssembleSound();
    setLastAssembledSlot(part.slot);
    setAssemblyPulseId((p) => p + 1);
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

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[480px] flex-col bg-[#041012] text-white">
      {/* Top Agency Header */}
      <header className="sticky top-0 z-30 border-b border-[#16464F] bg-[#06181B]/95 px-3.5 py-2.5 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleExitGame}
              className="inline-flex items-center gap-1 rounded-xl border border-[#1E5964] bg-[#0B2A30] px-2.5 py-1.5 text-xs font-extrabold text-[#64F7B8]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Portal</span>
            </button>

            <button
              type="button"
              onClick={toggleSound}
              aria-label="Toggle Sound"
              className="inline-flex h-7 w-7 items-center justify-center rounded-xl border border-[#1E5964] bg-[#0B2A30] text-cyan-300"
            >
              {muted ? (
                <VolumeX className="h-3.5 w-3.5 text-rose-400" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          <div className="min-w-0 text-center">
            <div className="flex items-center justify-center gap-1.5">
              <span className="rounded bg-[#64F7B8]/20 px-1.5 py-0.5 text-[10px] font-black text-[#64F7B8]">
                LV.{save.level} {save.level >= 10 ? 'MAX' : ''}
              </span>
              <h1 className="truncate text-xs font-black tracking-wide text-white">
                {save.agencyName}
              </h1>
            </div>
            <p className="truncate text-[10px] text-zinc-400">
              {currentLevelTier.zoneName} ({currentLevelTier.maxRangeHint})
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-2 py-1 text-[11px] font-black text-[#64F7B8]">
              {formatAgencyCash(save.cash)}
            </div>
            <div className="flex items-center gap-1 rounded-xl border border-amber-400/30 bg-amber-400/10 px-2 py-1 text-[10px] font-black text-amber-300">
              <Coins className="h-3 w-3" />
              <span>{livePortalCoins.toLocaleString('id-ID')}</span>
            </div>
          </div>
        </div>

        {/* XP Bar */}
        <div className="mt-2 flex items-center gap-2 text-[10px]">
          <span className="font-bold text-zinc-400">XP</span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#0C2B30]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#64F7B8] to-cyan-400 transition-all"
              style={{ width: `${xpProgressPct}%` }}
            />
          </div>
          <span className="font-mono font-bold text-cyan-300">
            {nextLevelTier ? `${save.xp}/${nextLevelTier.xpRequired}` : 'MAX LEVEL'}
          </span>
        </div>
      </header>

      {/* Toast Feedback */}
      {toast && (
        <div className="mx-3.5 mt-2.5 rounded-xl border border-[#64F7B8]/40 bg-[#0A2E35] px-3 py-2 text-xs font-bold text-[#64F7B8] shadow-lg">
          {toast}
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 space-y-3.5 px-3.5 pb-24 pt-3">
        {/* TAB 1: LAUNCHPAD & FLIGHT */}
        {activeTab === 'launchpad' && (
          <>
            <SpaceFlightCanvas
              loadout={save.loadout}
              telemetry={telemetry}
              destinationName={activeContract?.title || selectedMilestone.name}
              satellitesInOrbit={save.satellitesInOrbit}
            />

            {/* Active Contract Banner + Fit Badge */}
            {activeContract && (
              <div className="rounded-2xl border border-[#1B525C] bg-[#081F23] p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-cyan-400/15 px-1.5 py-0.5 text-[9px] font-black uppercase text-cyan-300">
                        {activeContract.type === 'satellite'
                          ? 'Kontrak Satelit'
                          : activeContract.type === 'astronaut'
                            ? 'Misi Astronot'
                            : 'Kontrak Kargo'}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] font-black ${
                          contractFit.status === 'optimal'
                            ? 'bg-emerald-500/20 text-[#64F7B8]'
                            : contractFit.status === 'overkill'
                              ? 'bg-amber-400/20 text-amber-300'
                              : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {contractFit.label}
                      </span>
                    </div>
                    <h3 className="mt-1 text-xs font-black text-white">{activeContract.title}</h3>
                    <p className="mt-0.5 text-[11px] text-zinc-400">{activeContract.description}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-xs font-black text-[#64F7B8]">
                      +{formatAgencyCash(activeContract.rewardCash)}
                    </div>
                    <div className="text-[10px] font-bold text-amber-300">
                      +{activeContract.rewardPortalCoins} Koin
                    </div>
                  </div>
                </div>

                {!isFlying && contractFit.status !== 'optimal' && (
                  <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 px-2.5 py-1.5">
                    <span className="text-[10px] font-bold text-amber-200">
                      {contractFit.detail}
                    </span>
                    <button
                      type="button"
                      onClick={handleAutoBuildForContract}
                      className="shrink-0 rounded-lg bg-[#64F7B8] px-2 py-1 text-[10px] font-black text-[#05181B]"
                    >
                      Auto-Build
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Rocket Readiness Strip */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-[#16464F] bg-[#07191C] p-2.5">
                <div className="text-[10px] text-zinc-400">Target / Maks</div>
                <div className="mt-0.5 truncate text-xs font-black text-[#64F7B8]">
                  {formatAltitude(activeContract?.targetAltitudeKm || specs.effectiveMaxKm)}
                </div>
              </div>
              <div className="rounded-xl border border-[#16464F] bg-[#07191C] p-2.5">
                <div className="text-[10px] text-zinc-400">Sistem Mendarat</div>
                <div className="mt-0.5 truncate text-xs font-black text-cyan-300">
                  {specs.usesParachuteOnly ? 'Parasut Awan' : 'SpaceX Propulsive'}
                </div>
              </div>
              <div className="rounded-xl border border-[#16464F] bg-[#07191C] p-2.5">
                <div className="text-[10px] text-zinc-400">Muatan Aktif</div>
                <div className="mt-0.5 truncate text-xs font-black text-amber-300">
                  {specs.payloadKind === 'satellite'
                    ? 'Satelit'
                    : specs.payloadKind === 'crew'
                      ? 'Astronot'
                      : specs.payloadKind === 'lander'
                        ? 'Lander'
                        : 'Kosong'}
                </div>
              </div>
            </div>

            {/* Flight Outcome Card */}
            {telemetry.phase === 'landed' && telemetry.outcomeTitle && (
              <div
                className={`rounded-2xl border p-3.5 ${
                  telemetry.outcomeSuccess
                    ? 'border-[#64F7B8]/50 bg-[#082A2F]'
                    : 'border-amber-400/40 bg-[#23190B]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-black text-white">{telemetry.outcomeTitle}</h3>
                  <button
                    type="button"
                    onClick={handleResetPad}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#64F7B8] px-2.5 py-1 text-[11px] font-black text-[#05181B]"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Siapkan Roket
                  </button>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-zinc-300">
                  {telemetry.outcomeSummary}
                </p>
              </div>
            )}

            {/* Primary Action Buttons */}
            <div className="space-y-2">
              {canDeploySatNow && (
                <button
                  type="button"
                  onClick={handleDeploySatellite}
                  className="flex w-full animate-pulse items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-400 to-[#64F7B8] py-3 text-xs font-black text-[#05181B] shadow-lg"
                >
                  <Satellite className="h-4 w-4" />
                  <span>DEPLOY SATELIT DI ORBIT ({formatAltitude(telemetry.altitudeKm)})!</span>
                </button>
              )}

              {!isFlying ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleLaunchRocket}
                    className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#64F7B8] to-[#2DD4BF] py-3.5 text-xs font-black text-[#05181B] shadow-[0_8px_24px_rgba(100,247,184,0.28)]"
                  >
                    <Flame className="h-4 w-4" />
                    <span>LUNCURKAN ROKET ({formatAgencyCash(specs.buildCost)})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      spaceSound.playUiClick(680);
                      setActiveTab('hangar');
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-2xl border border-[#1E5964] bg-[#0A252A] px-4 py-3.5 text-xs font-extrabold text-[#64F7B8]"
                  >
                    <Wrench className="h-4 w-4" />
                    <span>Rakit</span>
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl border border-cyan-400/30 bg-[#082026] p-3 text-center text-xs font-bold text-cyan-300">
                  {telemetry.phase === 'countdown'
                    ? `Hitung Mundur Peluncuran: T-${Math.ceil(telemetry.countdownSec)} detik...`
                    : telemetry.phase === 'stage_sep'
                      ? 'Pemisahan Stage 1 & Booster! Menyalakan mesin vakum Stage 2...'
                      : telemetry.phase === 'orbiting'
                        ? `Mengorbit Bumi di ${formatAltitude(telemetry.altitudeKm)} (${Math.round(telemetry.orbitProgress * 100)}% putaran)...`
                        : telemetry.phase === 'deploying'
                          ? 'Fairing terbuka! Satelit meluncur keluar menuju lintasan orbit...'
                          : telemetry.phase === 'landing_burn'
                            ? 'SpaceX Landing Burn aktif! Kaki pendarat membentang di atas Drone Ship...'
                            : telemetry.phase === 'reentry'
                              ? telemetry.usesParachuteOnly
                                ? 'Parasut eksperimen mengembang untuk pendaratan lembut...'
                                : 'Booster kembali memasuki atmosfer menuju Offshore Drone Ship...'
                              : `Roket mendaki mulus menuju target ${formatAltitude(Math.min(telemetry.maxPossibleKm, telemetry.targetAltitudeKm))}...`}
                </div>
              )}
            </div>

            {/* Agency Quick Stats */}
            <div className="flex items-center justify-between rounded-2xl border border-[#143D44] bg-[#06181B] px-3.5 py-2.5 text-[11px] text-zinc-400">
              <span>
                Rekor: <strong className="text-white">{formatAltitude(save.highestAltitudeKm)}</strong>
              </span>
              <span>
                Satelit: <strong className="text-cyan-300">{save.satellitesInOrbit}</strong>
              </span>
              <span>
                Astronot: <strong className="text-amber-300">{save.astronautsReturned}</strong>
              </span>
            </div>
          </>
        )}

        {/* TAB 2: CUSTOM ROCKET BUILDER (HANGAR WITH AUTO-BUILD & OVERKILL INDICATOR) */}
        {activeTab === 'hangar' && (
          <div className="space-y-3">
            <HangarAssemblyCanvas
              loadout={save.loadout}
              selectedSlot={selectedSlot}
              assemblyPulseId={assemblyPulseId}
              lastAssembledSlot={lastAssembledSlot}
            />

            {/* Contract Fit & Anti-Overkill Gauge Card */}
            <div className="rounded-2xl border border-[#1B525C] bg-[#081F23] p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-xs font-black text-white">Indikator Kesesuaian Kontrak</h2>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-black ${
                        contractFit.status === 'optimal'
                          ? 'bg-emerald-500/20 text-[#64F7B8]'
                          : contractFit.status === 'overkill'
                            ? 'bg-amber-400/20 text-amber-300'
                            : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {contractFit.label}
                    </span>
                  </div>
                  <p className="mt-1 text-[10px] leading-relaxed text-zinc-300">
                    {contractFit.detail}
                  </p>
                </div>
              </div>

              {/* Visual Range vs Target Gauge */}
              {activeContract && (
                <div className="mt-2.5">
                  <div className="flex justify-between text-[10px] font-bold">
                    <span className="text-zinc-400">
                      Jangkauan Roket: <strong className="text-white">{formatAltitude(specs.effectiveMaxKm)}</strong>
                    </span>
                    <span className="text-cyan-300">
                      Target Kontrak: {formatAltitude(activeContract.targetAltitudeKm)}
                    </span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#051417]">
                    <div
                      className={`h-full rounded-full transition-all ${
                        contractFit.status === 'optimal'
                          ? 'bg-[#64F7B8]'
                          : contractFit.status === 'overkill'
                            ? 'bg-amber-400'
                            : 'bg-rose-500'
                      }`}
                      style={{
                        width: `${Math.min(100, Math.max(8, (specs.effectiveMaxKm / Math.max(1, activeContract.targetAltitudeKm * 1.5)) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Quick Builder Buttons: Auto-Build Optimal vs Manual Reset */}
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleAutoBuildForContract}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-[#64F7B8] px-2.5 py-2 text-[11px] font-black text-[#05181B]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Auto-Build Kontrak</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetToStarterBuild}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-[#1E5964] bg-[#0B2A30] px-2.5 py-2 text-[11px] font-extrabold text-zinc-200"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Rakit dari Awal</span>
                </button>
              </div>

              {/* Telemetry Specs Grid */}
              <div className="mt-2.5 grid grid-cols-4 gap-1.5 text-center text-[10px]">
                <div className="rounded-lg bg-[#051417] p-1.5">
                  <span className="text-zinc-400">Massa</span>
                  <div className="font-black text-white">{specs.totalMassTon}t</div>
                </div>
                <div className="rounded-lg bg-[#051417] p-1.5">
                  <span className="text-zinc-400">Dorong</span>
                  <div className="font-black text-cyan-300">{specs.totalThrustKn}kN</div>
                </div>
                <div className="rounded-lg bg-[#051417] p-1.5">
                  <span className="text-zinc-400">TWR</span>
                  <div
                    className={`font-black ${
                      specs.canLiftOff ? 'text-[#64F7B8]' : 'text-rose-400'
                    }`}
                  >
                    {specs.twr}x
                  </div>
                </div>
                <div className="rounded-lg bg-[#051417] p-1.5">
                  <span className="text-zinc-400">Bahan Bakar</span>
                  <div className="truncate font-black text-amber-300">
                    {formatAgencyCash(specs.buildCost)}
                  </div>
                </div>
              </div>
            </div>

            {/* Slot Selector */}
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {(
                [
                  { id: 'nose', label: 'Nose / Muatan' },
                  { id: 'upper', label: 'Stage-2' },
                  { id: 'core', label: 'Tangki Utama' },
                  { id: 'engine', label: 'Mesin' },
                  { id: 'booster', label: 'Booster / Kaki' },
                ] as Array<{ id: RocketPartSlot; label: string }>
              ).map((sl) => (
                <button
                  key={sl.id}
                  type="button"
                  onClick={() => {
                    spaceSound.playUiClick(680);
                    setSelectedSlot(sl.id);
                  }}
                  className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                    selectedSlot === sl.id
                      ? 'bg-[#64F7B8] text-[#05181B]'
                      : 'border border-[#184B54] bg-[#081E22] text-zinc-300'
                  }`}
                >
                  {sl.label}
                </button>
              ))}
            </div>

            {/* Parts List with Contract Suitability Hint */}
            <div className="space-y-2">
              {ROCKET_PARTS.filter((p) => p.slot === selectedSlot).map((part) => {
                const isEquipped = save.loadout[selectedSlot] === part.id;
                const isUnlocked = save.unlockedParts.includes(part.id);
                const levelLocked = save.level < part.unlockLevel;
                const targetKm = activeContract?.targetAltitudeKm ?? 0;
                const isOverkillPart =
                  targetKm > 0 && part.maxAltitudeKm > targetKm * 2.5;

                return (
                  <div
                    key={part.id}
                    className={`rounded-2xl border p-3 transition ${
                      isEquipped
                        ? 'border-[#64F7B8] bg-[#0A2D33]'
                        : levelLocked
                          ? 'border-[#143D44] bg-[#051417]/80 opacity-75'
                          : 'border-[#184B54] bg-[#081E22]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="rounded px-1.5 py-0.5 text-[9px] font-black text-[#05181B]"
                            style={{ backgroundColor: part.accentColor }}
                          >
                            {part.tierLabel}
                          </span>
                          <h4 className="truncate text-xs font-black text-white">{part.name}</h4>
                          {isOverkillPart && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-amber-400/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                              <AlertTriangle className="h-2.5 w-2.5" />
                              Overkill
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] text-zinc-400">{part.description}</p>
                        <div className="mt-1.5 flex flex-wrap gap-2 text-[10px] font-bold">
                          <span className="text-[#64F7B8]">
                            +{formatAltitude(part.maxAltitudeKm)}
                          </span>
                          {part.thrustKn > 0 && (
                            <span className="text-cyan-300">+{part.thrustKn} kN</span>
                          )}
                          <span className="text-zinc-400">{part.massTon} ton</span>
                          {part.payloadKind !== 'none' && (
                            <span className="uppercase text-amber-300">
                              Muatan: {part.payloadKind}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0">
                        {levelLocked ? (
                          <span className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[10px] font-bold text-zinc-400">
                            <Lock className="h-3 w-3" />
                            Lv.{part.unlockLevel}
                          </span>
                        ) : isEquipped ? (
                          <span className="inline-flex items-center gap-1 rounded-xl bg-[#64F7B8]/20 px-2.5 py-1.5 text-[10px] font-black text-[#64F7B8]">
                            <CheckCircle2 className="h-3 w-3" />
                            Terpasang
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleBuyOrEquipPart(part.id)}
                            className="rounded-xl bg-[#64F7B8] px-3 py-1.5 text-[11px] font-black text-[#05181B]"
                          >
                            {isUnlocked ? 'Rakit' : formatAgencyCash(part.cost)}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: CONTRACTS (AUTO-BUILDS OPTIMAL ROCKET WHEN ACCEPTED!) */}
        {activeTab === 'contracts' && (
          <div className="space-y-3">
            <div className="rounded-2xl border border-[#1B525C] bg-[#081F23] p-3.5">
              <h2 className="text-sm font-black text-white">Papan Kontrak Agensi</h2>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                Saat mengambil kontrak, roket otomatis dirakit sesuai spesifikasi target (atau ubah manual di Hangar).
              </p>
            </div>

            <div className="space-y-2.5">
              {save.availableContracts.map((ctr) => {
                const isSelected = activeContract?.id === ctr.id;
                const isDone = save.completedContractIds.includes(ctr.id);
                return (
                  <div
                    key={ctr.id}
                    className={`rounded-2xl border p-3.5 transition ${
                      isSelected
                        ? 'border-[#64F7B8] bg-[#0A2D33]'
                        : 'border-[#184B54] bg-[#081E22]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {ctr.type === 'satellite' ? (
                            <Satellite className="h-3.5 w-3.5 text-cyan-300" />
                          ) : ctr.type === 'astronaut' ? (
                            <Users className="h-3.5 w-3.5 text-amber-300" />
                          ) : (
                            <Shield className="h-3.5 w-3.5 text-[#64F7B8]" />
                          )}
                          <span className="text-[10px] font-bold text-zinc-400">{ctr.client}</span>
                          {isDone && (
                            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-black text-emerald-300">
                              SELESAI
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1 text-xs font-black text-white">{ctr.title}</h3>
                        <p className="mt-0.5 text-[11px] text-zinc-300">{ctr.description}</p>
                        <div className="mt-2 flex flex-wrap gap-2 text-[10px] font-bold">
                          <span className="rounded bg-[#051417] px-2 py-0.5 text-cyan-300">
                            Target: {formatAltitude(ctr.targetAltitudeKm)}
                          </span>
                          <span className="rounded bg-[#051417] px-2 py-0.5 text-[#64F7B8]">
                            +{formatAgencyCash(ctr.rewardCash)}
                          </span>
                          <span className="rounded bg-[#051417] px-2 py-0.5 text-amber-300">
                            +{ctr.rewardXp} XP • +{ctr.rewardPortalCoins} Koin
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const auto = buildOptimalLoadoutForContract(
                            ctr,
                            save.unlockedParts,
                            save.level,
                            save.cash,
                            save.researchLevels
                          );
                          spaceSound.playAssembleSound();
                          commitSave((prev) => ({
                            ...prev,
                            activeContractId: ctr.id,
                            cash: auto.loadout
                              ? Math.max(0, prev.cash - auto.totalBuyCost)
                              : prev.cash,
                            unlockedParts: auto.loadout
                              ? Array.from(
                                  new Set([
                                    ...prev.unlockedParts,
                                    ...auto.partsToBuy.map((p) => p.id),
                                  ])
                                )
                              : prev.unlockedParts,
                            loadout: auto.loadout ?? prev.loadout,
                          }));
                          setActiveTab('launchpad');
                          showNotice(
                            auto.loadout
                              ? `Kontrak "${ctr.title}" aktif & roket otomatis dirakit sesuai target!`
                              : `Kontrak "${ctr.title}" aktif! Cek Hangar untuk menyesuaikan roket.`
                          );
                        }}
                        className={`shrink-0 rounded-xl px-3 py-2 text-[11px] font-black ${
                          isSelected
                            ? 'bg-[#64F7B8] text-[#05181B]'
                            : 'border border-[#64F7B8]/40 bg-[#0B2E35] text-[#64F7B8]'
                        }`}
                      >
                        {isSelected ? 'Aktif' : 'Ambil'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 4: RESEARCH LAB */}
        {activeTab === 'research' && (
          <div className="space-y-3">
            <div className="rounded-2xl border border-[#1B525C] bg-[#081F23] p-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-black text-white">Research Lab</h2>
                  <p className="text-[11px] text-zinc-400">
                    Slot Riset Paralel: {save.activeResearch.length} / {save.researchSlotsUnlocked} aktif
                  </p>
                </div>
                {save.researchSlotsUnlocked < 3 && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const nextCoins = await onSpendPortalCoins(
                          25,
                          'Unlock Research Slot 3 NalarSpace',
                          'nalar-space'
                        );
                        spaceSound.playSuccessFanfare();
                        setLivePortalCoins(nextCoins);
                        onCoinsChanged?.(nextCoins);
                        commitSave((prev) => ({ ...prev, researchSlotsUnlocked: 3 }));
                        showNotice('Slot Riset ke-3 berhasil dibuka!');
                      } catch (err) {
                        showNotice(err instanceof Error ? err.message : 'Butuh 25 Koin NalarPlay.');
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-amber-400/20 px-2.5 py-1.5 text-[10px] font-black text-amber-300 ring-1 ring-amber-400/40"
                  >
                    <Diamond className="h-3 w-3" />
                    <span>+Slot 3 (25 Koin)</span>
                  </button>
                )}
              </div>

              {save.activeResearch.length > 0 && (
                <div className="mt-3 space-y-2">
                  {save.activeResearch.map((job) => {
                    const node = RESEARCH_NODES.find((n) => n.id === job.nodeId);
                    const totalMs = Math.max(1, job.endsAtMs - job.startedAtMs);
                    const remSec = Math.max(0, Math.ceil((job.endsAtMs - nowMs) / 1000));
                    const pct = Math.min(
                      100,
                      Math.max(0, ((nowMs - job.startedAtMs) / totalMs) * 100)
                    );
                    return (
                      <div
                        key={job.nodeId}
                        className="rounded-xl border border-cyan-400/35 bg-[#051417] p-2.5"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-black text-white">
                            {node?.name} (Lv.{job.targetLevel})
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-cyan-300">{remSec}d</span>
                            <button
                              type="button"
                              disabled={busyReward}
                              onClick={() => void handleInstantFinishResearch(job.nodeId)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#64F7B8] px-2 py-0.5 text-[10px] font-black text-[#05181B]"
                            >
                              <Zap className="h-2.5 w-2.5" />
                              5 Koin
                            </button>
                          </div>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#0E2F36]">
                          <div
                            className="h-full bg-cyan-400 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-2">
              {RESEARCH_NODES.map((node) => {
                const lv = save.researchLevels[node.id] || 0;
                const isMax = lv >= node.maxLevel;
                const running = save.activeResearch.some((j) => j.nodeId === node.id);
                const cost = Math.round(node.baseCost * Math.pow(node.costMultiplier, lv));

                return (
                  <div
                    key={node.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-[#184B54] bg-[#081E22] p-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-black uppercase ${
                            node.branch === 'rocket'
                              ? 'bg-cyan-400/20 text-cyan-300'
                              : 'bg-amber-400/20 text-amber-300'
                          }`}
                        >
                          {node.branch === 'rocket' ? 'Roket' : 'Agensi'}
                        </span>
                        <h4 className="truncate text-xs font-black text-white">{node.name}</h4>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#64F7B8]">{node.effectLabel}</p>
                      <p className="text-[10px] text-zinc-400">
                        Level {lv} / {node.maxLevel}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isMax || running}
                      onClick={() => handleStartResearch(node.id)}
                      className={`shrink-0 rounded-xl px-3 py-2 text-[11px] font-black ${
                        isMax
                          ? 'bg-zinc-800 text-zinc-400'
                          : running
                            ? 'bg-cyan-400/20 text-cyan-300'
                            : 'bg-[#64F7B8] text-[#05181B]'
                      }`}
                    >
                      {isMax ? 'MAX' : running ? 'Proses...' : formatAgencyCash(cost)}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 5: STAR MAP & MILESTONES */}
        {activeTab === 'starmap' && (
          <div className="space-y-3">
            <div className="rounded-2xl border border-[#1B525C] bg-[#081F23] p-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-black text-white">Star Map & Orbit Milestones</h2>
                  <p className="text-[11px] text-zinc-400">
                    Buka zona orbit & planet baru dari Awan (5 KM) hingga Mars (55M KM).
                  </p>
                </div>
                <span className="rounded-lg bg-[#64F7B8]/15 px-2 py-1 text-[10px] font-black text-[#64F7B8]">
                  {save.claimedMilestones.length}/{STAR_MILESTONES.length} Klaim
                </span>
              </div>
            </div>

            <div className="space-y-2.5">
              {STAR_MILESTONES.map((ms) => {
                const reached = save.highestAltitudeKm >= ms.altitudeKm;
                const claimed = save.claimedMilestones.includes(ms.id);
                const levelUnlocked = save.level >= ms.unlockLevel;
                const isTarget = save.selectedDestinationId === ms.id;

                return (
                  <div
                    key={ms.id}
                    className={`rounded-2xl border p-3.5 transition ${
                      isTarget
                        ? 'border-cyan-400 bg-[#092830]'
                        : 'border-[#184B54] bg-[#081E22]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[10px] font-black tracking-wider text-cyan-300">
                          {ms.zoneLabel}
                        </div>
                        <h3 className="mt-0.5 text-xs font-black text-white">{ms.name}</h3>
                        <p className="mt-0.5 text-[11px] text-zinc-400">{ms.description}</p>
                        <div className="mt-1.5 flex flex-wrap gap-2 text-[10px] font-bold text-[#64F7B8]">
                          <span>+{formatAgencyCash(ms.rewardCash)}</span>
                          <span>+{ms.rewardXp} XP</span>
                          <span className="text-amber-300">+{ms.rewardPortalCoins} Koin</span>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        {!levelUnlocked ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2 py-1 text-[10px] font-bold text-zinc-400">
                            <Lock className="h-3 w-3" />
                            Lv.{ms.unlockLevel}
                          </span>
                        ) : claimed ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2 py-1 text-[10px] font-black text-emerald-300">
                            <Trophy className="h-3 w-3" />
                            Diklaim
                          </span>
                        ) : reached ? (
                          <button
                            type="button"
                            onClick={() => void handleClaimMilestone(ms.id)}
                            className="rounded-xl bg-[#64F7B8] px-3 py-1.5 text-[11px] font-black text-[#05181B]"
                          >
                            Klaim Hadiah
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              spaceSound.playUiClick(740);
                              commitSave((prev) => ({ ...prev, selectedDestinationId: ms.id }));
                              setActiveTab('launchpad');
                              showNotice(`Tujuan ditetapkan ke ${ms.name}`);
                            }}
                            className="rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-2.5 py-1.5 text-[10px] font-bold text-cyan-300"
                          >
                            Set Target
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* Bottom 5-Tab Navigation Bar */}
      <nav className="fixed bottom-0 left-1/2 z-30 grid w-full max-w-[480px] -translate-x-1/2 grid-cols-5 border-t border-[#184B54] bg-[#06181B]/95 px-1.5 py-1.5 backdrop-blur-md">
        {(
          [
            { id: 'launchpad', label: 'Launchpad', icon: Rocket },
            { id: 'hangar', label: 'Hangar', icon: Wrench },
            { id: 'contracts', label: 'Kontrak', icon: FileCheck2 },
            { id: 'research', label: 'Riset', icon: FlaskConical },
            { id: 'starmap', label: 'Star Map', icon: Orbit },
          ] as Array<{ id: SpaceTab; label: string; icon: React.ComponentType<{ className?: string }> }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                spaceSound.playUiClick(620);
                setActiveTab(tab.id);
              }}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-extrabold transition ${
                active ? 'bg-[#64F7B8]/15 text-[#64F7B8]' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
