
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

  const PANEL = 'rounded-3xl border border-cyan-400/20 bg-slate-900/65 backdrop-blur-xl';
  const TILE = 'rounded-2xl border border-white/5 bg-slate-950/60';
  const LABEL = 'text-[9px] font-semibold uppercase tracking-widest text-slate-400';
  const NUM = 'font-mono tabular-nums';
  const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300';
  const PRESS = `transition active:translate-y-px active:scale-[0.99] disabled:active:scale-100 ${FOCUS}`;
  const BTN_PRIMARY = `${PRESS} inline-flex items-center justify-center gap-2 rounded-2xl bg-cyan-400 font-bold text-slate-950 shadow-[0_0_20px_rgba(34,211,238,0.25)]`;
  const BTN_GHOST = `${PRESS} inline-flex items-center justify-center gap-2 rounded-2xl border border-cyan-400/25 bg-cyan-400/5 font-semibold text-cyan-200`;

  const fitUi = {
    optimal: { badge: 'IDEAL', chip: 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300', bar: 'bg-emerald-400' },
    overkill: { badge: 'OVERKILL', chip: 'border-amber-400/40 bg-amber-400/10 text-amber-300', bar: 'bg-amber-400' },
    invalid: { badge: 'KURANG', chip: 'border-rose-400/40 bg-rose-400/10 text-rose-300', bar: 'bg-rose-500' },
  }[contractFit.status];

  const fitChip = (
    <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[9px] font-bold tracking-widest ${fitUi.chip}`}>
      {fitUi.badge}
    </span>
  );

  const payloadName = { satellite: 'Satelit', crew: 'Astronot', lander: 'Lander', none: 'Kosong' }[specs.payloadKind];

  const flightStatus =
    telemetry.phase === 'countdown'
      ? `Hitung mundur peluncuran: T-${Math.ceil(telemetry.countdownSec)} detik`
      : telemetry.phase === 'stage_sep'
        ? 'Pemisahan Stage 1 & booster. Mesin vakum Stage 2 menyala.'
        : telemetry.phase === 'orbiting'
          ? `Mengorbit Bumi di ${formatAltitude(telemetry.altitudeKm)} (${Math.round(telemetry.orbitProgress * 100)}% putaran)`
          : telemetry.phase === 'deploying'
            ? 'Fairing terbuka. Satelit meluncur ke lintasan orbit.'
            : telemetry.phase === 'landing_burn'
              ? 'Landing burn aktif. Kaki pendarat membentang di atas drone ship.'
              : telemetry.phase === 'reentry'
                ? telemetry.usesParachuteOnly
                  ? 'Parasut mengembang untuk pendaratan lembut.'
                  : 'Booster memasuki atmosfer menuju drone ship.'
                : `Mendaki menuju target ${formatAltitude(Math.min(telemetry.maxPossibleKm, telemetry.targetAltitudeKm))}`;

  const corners = (children: React.ReactNode) => (
    <div className="relative p-1.5">
      {[
        'left-0 top-0 rounded-tl-xl border-l-2 border-t-2',
        'right-0 top-0 rounded-tr-xl border-r-2 border-t-2',
        'bottom-0 left-0 rounded-bl-xl border-b-2 border-l-2',
        'bottom-0 right-0 rounded-br-xl border-b-2 border-r-2',
      ].map((pos) => (
        <span key={pos} aria-hidden className={`pointer-events-none absolute h-5 w-5 border-cyan-400/70 ${pos}`} />
      ))}
      {children}
    </div>
  );

  const bar = (pct: number, fill: string, height = 'h-1.5') => (
    <div className={`${height} w-full overflow-hidden rounded-full bg-slate-800/80`}>
      <div className={`h-full rounded-full transition-all duration-300 ${fill}`} style={{ width: `${pct}%` }} />
    </div>
  );

  const rewards = (cash: number, xp: number, coins: number) => (
    <div className={`${TILE} grid grid-cols-3 divide-x divide-white/5 py-2 text-center`}>
      <div>
        <div className={LABEL}>Dana</div>
        <div className={`${NUM} text-sm font-bold text-emerald-300`}>+{formatAgencyCash(cash)}</div>
      </div>
      <div>
        <div className={LABEL}>XP</div>
        <div className={`${NUM} text-sm font-bold text-cyan-300`}>+{xp}</div>
      </div>
      <div>
        <div className={LABEL}>Koin</div>
        <div className={`${NUM} text-sm font-bold text-amber-300`}>+{coins}</div>
      </div>
    </div>
  );

  const sectionHead = (title: string, sub: string, aside?: React.ReactNode) => (
    <div className="flex items-end justify-between gap-3 px-1">
      <div>
        <h2 className="text-lg font-bold tracking-tight text-white">{title}</h2>
        <p className="text-[11px] leading-relaxed text-slate-400">{sub}</p>
      </div>
      {aside}
    </div>
  );

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[480px] flex-col bg-[#030712] bg-[radial-gradient(ellipse_at_top,#060D1A,#030712_70%)] text-slate-100">
      {/* Top Command Bar */}
      <header className="sticky top-0 z-30 border-b border-cyan-400/20 bg-[#060D1A]/85 pt-[env(safe-area-inset-top,0px)] backdrop-blur-xl">
        <div className="space-y-2.5 px-4 py-3">
          <div className="flex items-center gap-2">
            <button type="button" onClick={handleExitGame} className={`${BTN_GHOST} h-9 px-3 text-xs`}>
              <ArrowLeft className="h-4 w-4" />
              Portal
            </button>
            <button type="button" onClick={toggleSound} aria-label={muted ? 'Nyalakan suara' : 'Matikan suara'} className={`${BTN_GHOST} h-9 w-9`}>
              {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <div className="ml-auto flex items-center gap-1.5">
              <div className={`${NUM} flex h-9 items-center rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 text-xs font-bold text-emerald-300`}>
                {formatAgencyCash(save.cash)}
              </div>
              <div className={`${NUM} flex h-9 items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-400/10 px-3 text-xs font-bold text-amber-300`}>
                <Coins className="h-3.5 w-3.5" />
                {livePortalCoins.toLocaleString('id-ID')}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <span className={`${NUM} shrink-0 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-2 py-1 text-[11px] font-bold text-cyan-300`}>
              LV.{save.level}{save.level >= 10 ? ' MAX' : ''}
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-sm font-bold text-white">{save.agencyName}</h1>
              <p className="truncate text-[10px] text-slate-400">
                {currentLevelTier.zoneName} ({currentLevelTier.maxRangeHint})
              </p>
            </div>
            <span className={`${NUM} shrink-0 text-[10px] text-slate-400`}>
              {nextLevelTier ? `${save.xp}/${nextLevelTier.xpRequired} XP` : 'XP MAKS'}
            </span>
          </div>
        </div>
        {bar(xpProgressPct, 'bg-gradient-to-r from-cyan-400 to-emerald-400', 'h-0.5')}
      </header>

      {toast && (
        <div role="status" className="pointer-events-none fixed inset-x-0 bottom-[calc(6.5rem+env(safe-area-inset-bottom,0px))] z-40 mx-auto max-w-[480px] px-4">
          <div className="rounded-2xl border border-cyan-400/40 bg-slate-900/95 px-4 py-3 text-xs font-semibold text-cyan-100 shadow-[0_0_24px_rgba(34,211,238,0.15)] backdrop-blur-xl">
            {toast}
          </div>
        </div>
      )}

      <main className="flex-1 space-y-4 px-4 pb-32 pt-4">
        {activeTab === 'launchpad' && (
          <>
            {corners(
              <SpaceFlightCanvas
                loadout={save.loadout}
                telemetry={telemetry}
                destinationName={activeContract?.title || selectedMilestone.name}
                satellitesInOrbit={save.satellitesInOrbit}
              />
            )}

            {isFlying && (
              <section className={`${PANEL} space-y-3 p-4`} aria-live="polite">
                <div className="flex items-start gap-2.5">
                  <span className="mt-1 h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-400 motion-reduce:animate-none" />
                  <p className="text-xs font-semibold leading-relaxed text-cyan-100">{flightStatus}</p>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    ['Altitud', formatAltitude(telemetry.altitudeKm)],
                    ['Kecepatan', `${telemetry.velocityKmS.toFixed(2)} km/s`],
                    ['Bahan bakar', `${Math.round(telemetry.fuelPct)}%`],
                  ].map(([k, v]) => (
                    <div key={k} className={`${TILE} p-2.5`}>
                      <div className={LABEL}>{k}</div>
                      <div className={`${NUM} mt-1 truncate text-sm font-bold text-white`}>{v}</div>
                    </div>
                  ))}
                </div>
                {bar(telemetry.fuelPct, 'bg-emerald-400')}
              </section>
            )}

            {telemetry.phase === 'landed' && telemetry.outcomeTitle && (
              <section className={`rounded-3xl border p-4 ${telemetry.outcomeSuccess ? 'border-emerald-400/40 bg-emerald-400/10' : 'border-amber-400/40 bg-amber-400/10'}`}>
                <h3 className={`text-sm font-bold ${telemetry.outcomeSuccess ? 'text-emerald-300' : 'text-amber-300'}`}>
                  {telemetry.outcomeTitle}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">{telemetry.outcomeSummary}</p>
                <button type="button" onClick={handleResetPad} className={`${BTN_GHOST} mt-3 w-full py-2.5 text-xs`}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  Siapkan roket
                </button>
              </section>
            )}

            {canDeploySatNow && (
              <button type="button" onClick={handleDeploySatellite} className={`${PRESS} flex w-full animate-pulse items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-400 to-emerald-400 py-4 text-sm font-black tracking-wider text-slate-950 shadow-[0_0_32px_rgba(52,211,153,0.45)] motion-reduce:animate-none`}>
                <Satellite className="h-5 w-5" />
                DEPLOY SATELIT · {formatAltitude(telemetry.altitudeKm)}
              </button>
            )}

            {!isFlying && (
              <div className="flex gap-2.5">
                <button type="button" onClick={handleLaunchRocket} className={`${BTN_PRIMARY} min-h-[60px] flex-1 px-3`}>
                  <Flame className="h-5 w-5" />
                  <span className="text-left leading-tight">
                    <span className="block text-sm font-black tracking-wider">LUNCURKAN ROKET</span>
                    <span className={`${NUM} block text-[10px] font-semibold opacity-70`}>Biaya {formatAgencyCash(specs.buildCost)}</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    spaceSound.playUiClick(680);
                    setActiveTab('hangar');
                  }}
                  className={`${BTN_GHOST} flex-col !gap-1 px-4 text-[10px]`}
                >
                  <Wrench className="h-4 w-4" />
                  Rakit
                </button>
              </div>
            )}

            {activeContract && (
              <section className={`${PANEL} space-y-3 p-4`}>
                <div className="flex items-center justify-between gap-2">
                  <span className={LABEL}>
                    {activeContract.type === 'satellite' ? 'Kontrak satelit' : activeContract.type === 'astronaut' ? 'Misi astronot' : 'Kontrak kargo'}
                  </span>
                  {fitChip}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">{activeContract.title}</h3>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{activeContract.description}</p>
                </div>
                {rewards(activeContract.rewardCash, activeContract.rewardXp, activeContract.rewardPortalCoins)}
                {!isFlying && contractFit.status !== 'optimal' && (
                  <div className={`flex items-center gap-3 rounded-2xl border p-2.5 ${fitUi.chip}`}>
                    <span className="flex-1 text-[10px] leading-relaxed">{contractFit.detail}</span>
                    <button type="button" onClick={handleAutoBuildForContract} className={`${BTN_PRIMARY} shrink-0 px-3 py-2 text-[11px]`}>
                      <Sparkles className="h-3.5 w-3.5" />
                      Auto-Build
                    </button>
                  </div>
                )}
              </section>
            )}

            <div className="grid grid-cols-3 gap-2">
              {[
                ['Target', formatAltitude(activeContract?.targetAltitudeKm || specs.effectiveMaxKm), 'text-cyan-300'],
                ['Mendarat', specs.usesParachuteOnly ? 'Parasut' : 'Propulsif', 'text-emerald-300'],
                ['Muatan', payloadName, specs.payloadKind === 'none' ? 'text-slate-400' : 'text-amber-300'],
              ].map(([k, v, color]) => (
                <div key={k} className={`${TILE} p-3`}>
                  <div className={LABEL}>{k}</div>
                  <div className={`${NUM} mt-1 truncate text-xs font-bold ${color}`}>{v}</div>
                </div>
              ))}
            </div>

            <div className={`${PANEL} grid grid-cols-3 divide-x divide-white/5 py-3 text-center`}>
              {[
                ['Rekor', formatAltitude(save.highestAltitudeKm)],
                ['Satelit', save.satellitesInOrbit],
                ['Astronot', save.astronautsReturned],
              ].map(([k, v]) => (
                <div key={k}>
                  <div className={LABEL}>{k}</div>
                  <div className={`${NUM} mt-1 text-sm font-bold text-white`}>{v}</div>
                </div>
              ))}
            </div>
          </>
        )}

        {activeTab === 'hangar' && (
          <>
            {corners(
              <HangarAssemblyCanvas
                loadout={save.loadout}
                selectedSlot={selectedSlot}
                assemblyPulseId={assemblyPulseId}
                lastAssembledSlot={lastAssembledSlot}
              />
            )}

            <section className={`${PANEL} space-y-3 p-4`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white">Kesesuaian kontrak</h2>
                {fitChip}
              </div>
              <p className="text-[11px] leading-relaxed text-slate-400">{contractFit.detail}</p>
              {activeContract && (
                <div>
                  <div className="mb-2 flex justify-between gap-2">
                    <div>
                      <div className={LABEL}>Jangkauan roket</div>
                      <div className={`${NUM} text-base font-bold text-white`}>{formatAltitude(specs.effectiveMaxKm)}</div>
                    </div>
                    <div className="text-right">
                      <div className={LABEL}>Target</div>
                      <div className={`${NUM} text-base font-bold text-cyan-300`}>{formatAltitude(activeContract.targetAltitudeKm)}</div>
                    </div>
                  </div>
                  <div className="relative">
                    {bar(Math.min(100, Math.max(8, (specs.effectiveMaxKm / Math.max(1, activeContract.targetAltitudeKm * 1.5)) * 100)), fitUi.bar, 'h-2.5')}
                    {/* Penanda target: skala gauge = 150% target */}
                    <span aria-hidden className="absolute -top-1 left-[66.67%] h-[18px] w-0.5 rounded bg-white" />
                  </div>
                </div>
              )}
              <div className="grid grid-cols-4 gap-1.5 text-center">
                {[
                  ['Massa', `${specs.totalMassTon}t`, 'text-white'],
                  ['Dorong', `${specs.totalThrustKn}kN`, 'text-cyan-300'],
                  ['TWR', `${specs.twr}x`, specs.canLiftOff ? 'text-emerald-300' : 'text-rose-400'],
                  ['BBM', formatAgencyCash(specs.buildCost), 'text-amber-300'],
                ].map(([k, v, color]) => (
                  <div key={k} className={`${TILE} px-1 py-2.5`}>
                    <div className={LABEL}>{k}</div>
                    <div className={`${NUM} mt-1 truncate text-xs font-bold ${color}`}>{v}</div>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={handleAutoBuildForContract} className={`${BTN_PRIMARY} flex-1 py-2.5 text-xs`}>
                  <Sparkles className="h-4 w-4" />
                  Auto-Build Kontrak
                </button>
                <button type="button" onClick={handleResetToStarterBuild} className={`${BTN_GHOST} px-4 py-2.5 text-xs`}>
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
              </div>
            </section>

            <div className="grid grid-cols-5 gap-1 rounded-2xl border border-cyan-400/20 bg-slate-900/65 p-1 backdrop-blur-xl">
              {(
                [
                  { id: 'nose', label: 'Muatan' },
                  { id: 'upper', label: 'Stage-2' },
                  { id: 'core', label: 'Tangki' },
                  { id: 'engine', label: 'Mesin' },
                  { id: 'booster', label: 'Booster' },
                ] as Array<{ id: RocketPartSlot; label: string }>
              ).map((sl) => (
                <button
                  key={sl.id}
                  type="button"
                  aria-pressed={selectedSlot === sl.id}
                  onClick={() => {
                    spaceSound.playUiClick(680);
                    setSelectedSlot(sl.id);
                  }}
                  className={`${PRESS} rounded-xl py-2 text-[10px] font-bold ${selectedSlot === sl.id ? 'bg-cyan-400 text-slate-950' : 'text-slate-400'}`}
                >
                  {sl.label}
                </button>
              ))}
            </div>

            <div className="space-y-3">
              {ROCKET_PARTS.filter((p) => p.slot === selectedSlot).map((part) => {
                const isEquipped = save.loadout[selectedSlot] === part.id;
                const isUnlocked = save.unlockedParts.includes(part.id);
                const levelLocked = save.level < part.unlockLevel;
                const targetKm = activeContract?.targetAltitudeKm ?? 0;
                const isOverkillPart = targetKm > 0 && part.maxAltitudeKm > targetKm * 2.5;

                return (
                  <article key={part.id} className={`rounded-3xl border p-4 backdrop-blur-xl ${isEquipped ? 'border-emerald-400/60 bg-emerald-400/10' : 'border-cyan-400/20 bg-slate-900/65'} ${levelLocked ? 'opacity-60' : ''}`}>
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: part.accentColor }} />
                      <span className={LABEL}>{part.tierLabel}</span>
                      {isOverkillPart && (
                        <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-bold text-amber-300">
                          <AlertTriangle className="h-3 w-3" />
                          Overkill
                        </span>
                      )}
                    </div>
                    <h4 className="mt-1.5 text-sm font-bold text-white">{part.name}</h4>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{part.description}</p>
                    <div className={`${NUM} mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] font-semibold`}>
                      <span className="text-emerald-300">+{formatAltitude(part.maxAltitudeKm)}</span>
                      {part.thrustKn > 0 && <span className="text-cyan-300">+{part.thrustKn} kN</span>}
                      <span className="text-slate-400">{part.massTon} ton</span>
                      {part.payloadKind !== 'none' && <span className="uppercase text-amber-300">Muatan: {part.payloadKind}</span>}
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/5 pt-3">
                      <span className={`${NUM} text-xs font-bold text-slate-300`}>
                        {isUnlocked ? 'Dimiliki' : formatAgencyCash(part.cost)}
                      </span>
                      {levelLocked ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400">
                          <Lock className="h-3.5 w-3.5" />
                          Terbuka Lv.{part.unlockLevel}
                        </span>
                      ) : isEquipped ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
                          <CheckCircle2 className="h-4 w-4" />
                          Terpasang
                        </span>
                      ) : (
                        <button type="button" onClick={() => handleBuyOrEquipPart(part.id)} className={`${BTN_PRIMARY} px-4 py-2 text-[11px]`}>
                          {isUnlocked ? 'Pasang' : 'Beli & pasang'}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}

        {activeTab === 'contracts' && (
          <>
            {sectionHead('Papan kontrak', 'Ambil kontrak dan roket otomatis dirakit sesuai target. Bisa diubah di Hangar.')}
            {save.availableContracts.map((ctr) => {
              const isSelected = activeContract?.id === ctr.id;
              const isDone = save.completedContractIds.includes(ctr.id);
              const TypeIcon = ctr.type === 'satellite' ? Satellite : ctr.type === 'astronaut' ? Users : Shield;
              return (
                <article key={ctr.id} className={`${PANEL} space-y-3 p-4 ${isSelected ? '!border-emerald-400/60' : ''}`}>
                  <div className="flex items-center gap-2">
                    <TypeIcon className="h-4 w-4 text-cyan-300" />
                    <span className={LABEL}>{ctr.client}</span>
                    {isDone && <span className="ml-auto text-[9px] font-bold tracking-widest text-emerald-300">SELESAI</span>}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white">{ctr.title}</h3>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{ctr.description}</p>
                    <p className={`${NUM} mt-2 text-xs font-bold text-cyan-300`}>Target {formatAltitude(ctr.targetAltitudeKm)}</p>
                  </div>
                  {rewards(ctr.rewardCash, ctr.rewardXp, ctr.rewardPortalCoins)}
                  <button
                    type="button"
                    onClick={() => {
                      const auto = buildOptimalLoadoutForContract(ctr, save.unlockedParts, save.level, save.cash, save.researchLevels);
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
                      setActiveTab('launchpad');
                      showNotice(
                        auto.loadout
                          ? `Kontrak "${ctr.title}" aktif & roket otomatis dirakit sesuai target!`
                          : `Kontrak "${ctr.title}" aktif! Cek Hangar untuk menyesuaikan roket.`
                      );
                    }}
                    className={`${isSelected ? BTN_GHOST : BTN_PRIMARY} w-full py-2.5 text-xs`}
                  >
                    {isSelected ? 'Kontrak aktif' : 'Ambil kontrak'}
                  </button>
                </article>
              );
            })}
          </>
        )}

        {activeTab === 'research' && (
          <>
            {sectionHead(
              'Lab riset',
              `${save.activeResearch.length} dari ${save.researchSlotsUnlocked} slot paralel aktif`,
              save.researchSlotsUnlocked < 3 ? (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const nextCoins = await onSpendPortalCoins(25, 'Unlock Research Slot 3 NalarSpace', 'nalar-space');
                      spaceSound.playSuccessFanfare();
                      setLivePortalCoins(nextCoins);
                      onCoinsChanged?.(nextCoins);
                      commitSave((prev) => ({ ...prev, researchSlotsUnlocked: 3 }));
                      showNotice('Slot Riset ke-3 berhasil dibuka!');
                    } catch (err) {
                      showNotice(err instanceof Error ? err.message : 'Butuh 25 Koin NalarPlay.');
                    }
                  }}
                  className={`${PRESS} inline-flex shrink-0 items-center gap-1.5 rounded-2xl border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-[10px] font-bold text-amber-300`}
                >
                  <Diamond className="h-3.5 w-3.5" />
                  Slot 3 · 25 Koin
                </button>
              ) : null
            )}

            {save.activeResearch.map((job) => {
              const node = RESEARCH_NODES.find((n) => n.id === job.nodeId);
              const totalMs = Math.max(1, job.endsAtMs - job.startedAtMs);
              const remSec = Math.max(0, Math.ceil((job.endsAtMs - nowMs) / 1000));
              const pct = Math.min(100, Math.max(0, ((nowMs - job.startedAtMs) / totalMs) * 100));
              return (
                <div key={job.nodeId} className={`${PANEL} space-y-3 p-4`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{node?.name} (Lv.{job.targetLevel})</span>
                    <span className={`${NUM} text-sm font-bold text-cyan-300`}>{remSec}d</span>
                  </div>
                  {bar(pct, 'bg-gradient-to-r from-cyan-400 to-emerald-400 ease-linear !duration-1000')}
                  <button type="button" disabled={busyReward} onClick={() => void handleInstantFinishResearch(job.nodeId)} className={`${BTN_GHOST} w-full py-2 text-[11px] disabled:opacity-50`}>
                    <Zap className="h-3.5 w-3.5" />
                    Percepat · 5 Koin
                  </button>
                </div>
              );
            })}

            <div className="space-y-3">
              {RESEARCH_NODES.map((node) => {
                const lv = save.researchLevels[node.id] || 0;
                const isMax = lv >= node.maxLevel;
                const running = save.activeResearch.some((j) => j.nodeId === node.id);
                const cost = Math.round(node.baseCost * Math.pow(node.costMultiplier, lv));
                return (
                  <article key={node.id} className={`${PANEL} p-4`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <span className={`${LABEL} ${node.branch === 'rocket' ? '!text-cyan-300' : '!text-amber-300'}`}>
                          {node.branch === 'rocket' ? 'Roket' : 'Agensi'}
                        </span>
                        <h4 className="mt-1 text-xs font-bold text-white">{node.name}</h4>
                        <p className="mt-0.5 text-[11px] text-emerald-300">{node.effectLabel}</p>
                      </div>
                      <button
                        type="button"
                        disabled={isMax || running}
                        onClick={() => handleStartResearch(node.id)}
                        className={`${isMax || running ? BTN_GHOST : BTN_PRIMARY} ${NUM} shrink-0 px-3 py-2 text-[11px]`}
                      >
                        {isMax ? 'MAX' : running ? 'Proses' : formatAgencyCash(cost)}
                      </button>
                    </div>
                    <div className="mt-3 flex items-center gap-3">
                      {bar((lv / node.maxLevel) * 100, 'bg-cyan-400', 'h-1')}
                      <span className={`${NUM} shrink-0 text-[10px] text-slate-400`}>Lv {lv}/{node.maxLevel}</span>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}

        {activeTab === 'starmap' && (
          <>
            {sectionHead(
              'Peta bintang',
              'Dari awan (5 KM) hingga Mars (55M KM).',
              <span className={`${NUM} shrink-0 text-xs font-bold text-emerald-300`}>
                {save.claimedMilestones.length}/{STAR_MILESTONES.length} klaim
              </span>
            )}
            <ol className="relative space-y-3 before:absolute before:bottom-4 before:left-[7px] before:top-4 before:w-px before:bg-cyan-400/25">
              {STAR_MILESTONES.map((ms) => {
                const reached = save.highestAltitudeKm >= ms.altitudeKm;
                const claimed = save.claimedMilestones.includes(ms.id);
                const levelUnlocked = save.level >= ms.unlockLevel;
                const isTarget = save.selectedDestinationId === ms.id;
                const progress = Math.min(100, (save.highestAltitudeKm / Math.max(1, ms.altitudeKm)) * 100);

                return (
                  <li key={ms.id} className="relative pl-7">
                    <span aria-hidden className={`absolute left-0 top-5 h-[15px] w-[15px] rounded-full border-2 ${reached ? 'border-emerald-400 bg-emerald-400' : isTarget ? 'border-cyan-400 bg-cyan-400/30 shadow-[0_0_10px_#22D3EE]' : 'border-slate-600 bg-[#030712]'}`} />
                    <div className={`${PANEL} space-y-3 p-4 ${isTarget ? '!border-cyan-400/70' : ''}`}>
                      <div>
                        <div className={`${LABEL} !text-cyan-300`}>{ms.zoneLabel}</div>
                        <h3 className="mt-1 text-sm font-bold text-white">{ms.name}</h3>
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{ms.description}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        {bar(progress, reached ? 'bg-emerald-400' : 'bg-cyan-400', 'h-1')}
                        <span className={`${NUM} shrink-0 text-[10px] text-slate-400`}>
                          {reached ? '100%' : `${(Math.floor(progress * 10) / 10).toFixed(1)}%`}
                        </span>
                      </div>
                      {rewards(ms.rewardCash, ms.rewardXp, ms.rewardPortalCoins)}
                      {!levelUnlocked ? (
                        <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold text-slate-400">
                          <Lock className="h-3.5 w-3.5" />
                          Terbuka Lv.{ms.unlockLevel}
                        </div>
                      ) : claimed ? (
                        <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold text-emerald-300">
                          <Trophy className="h-3.5 w-3.5" />
                          Hadiah diklaim
                        </div>
                      ) : reached ? (
                        <button type="button" onClick={() => void handleClaimMilestone(ms.id)} className={`${BTN_PRIMARY} w-full py-2.5 text-xs`}>
                          Klaim hadiah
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
                          className={`${BTN_GHOST} w-full py-2.5 text-xs`}
                        >
                          {isTarget ? 'Target saat ini' : 'Jadikan target'}
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-1/2 z-30 w-full max-w-[480px] -translate-x-1/2 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">
        <div className="grid grid-cols-5 gap-1 rounded-3xl border border-cyan-400/20 bg-slate-900/80 p-1.5 shadow-2xl backdrop-blur-xl">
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
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  spaceSound.playUiClick(620);
                  setActiveTab(tab.id);
                }}
                className={`${PRESS} flex flex-col items-center gap-1 rounded-2xl py-2 text-[10px] font-semibold ${active ? 'bg-cyan-400/10 text-cyan-300 shadow-[0_0_18px_rgba(34,211,238,0.18)]' : 'text-slate-500'}`}
              >
                <Icon className="h-[18px] w-[18px]" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

