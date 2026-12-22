'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Coins,
  Compass,
  Diamond,
  FileCheck2,
  Flame,
  FlaskConical,
  Gauge,
  Lock,
  Orbit,
  RefreshCw,
  Rocket,
  Satellite,
  Shield,
  Sparkles,
  Trophy,
  Users,
  Wrench,
  Zap,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import SpaceFlightCanvas from './nalar-space/SpaceFlightCanvas';
import {
  AGENCY_LEVELS,
  RESEARCH_NODES,
  ROCKET_PARTS,
  STAR_MILESTONES,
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
    agencyName: typeof raw.agencyName === 'string' && raw.agencyName.trim() ? raw.agencyName.trim() : base.agencyName,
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
  portalDiamonds = 0,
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
      } catch {
        // Abaikan error localStorage
      }
    }
    return cloud;
  });

  const [livePortalCoins, setLivePortalCoins] = useState(portalCoins);
  const [activeTab, setActiveTab] = useState<SpaceTab>('launchpad');
  const [selectedSlot, setSelectedSlot] = useState<RocketPartSlot>('engine');
  const [toast, setToast] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [busyReward, setBusyReward] = useState(false);

  const sessionTicketRef = useRef<{ sessionId: string; nonce: string } | null>(null);

  useEffect(() => {
    setLivePortalCoins(portalCoins);
  }, [portalCoins]);

  const showNotice = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Issue anti-cheat session ticket for NalarPlay Coin rewards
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
    } catch {
      // Tetap bisa bermain lokal meskipun tiket sesi tertunda
    }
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
      } catch {
        // Jika durasi sesi belum cukup 10 detik, abaikan tanpa mengganggu gameplay
      }
    },
    [onCoinsChanged, refreshSessionTicket]
  );

  // Persist save helper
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
          } catch {
            // Abaikan error quota
          }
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

  // Flight Simulation State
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
    satelliteDeployed: false,
    heatShieldActive: false,
    parachuteDeployed: false,
    launchDurationSec: 0,
  }));

  // Sync idle target altitude when contract or specs change
  useEffect(() => {
    setTelemetry((prev) => {
      if (prev.phase !== 'idle') return prev;
      return {
        ...prev,
        targetAltitudeKm: activeContract?.targetAltitudeKm || selectedMilestone.altitudeKm,
        maxPossibleKm: specs.effectiveMaxKm,
      };
    });
  }, [activeContract, selectedMilestone, specs.effectiveMaxKm]);

  // Passive Satellite Telemetry Income + Research Completion Timer
  useEffect(() => {
    const timer = window.setInterval(() => {
      const currentNow = Date.now();
      setNowMs(currentNow);

      setSave((prev) => {
        let changed = false;
        let nextCash = prev.cash;
        const nextResearchLevels = { ...prev.researchLevels };
        const remainingJobs: NalarSpaceSaveState['activeResearch'] = [];

        // 1. Passive income from satellites in orbit
        const satTechLv = prev.researchLevels['res-orbital-income'] || 0;
        if (prev.satellitesInOrbit > 0) {
          const perSec = prev.satellitesInOrbit * (8 + satTechLv * 18);
          nextCash += perSec;
          changed = true;
        }

        // 2. Check completed parallel research jobs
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

  // Active Flight Physics Loop
  useEffect(() => {
    if (telemetry.phase === 'idle' || telemetry.phase === 'landed') return;

    const tickMs = 80;
    const dt = tickMs / 1000;

    const loop = window.setInterval(() => {
      setTelemetry((prev) => {
        if (prev.phase === 'idle' || prev.phase === 'landed') return prev;

        if (prev.phase === 'countdown') {
          const nextCd = prev.countdownSec - dt;
          if (nextCd <= 0) {
            return {
              ...prev,
              phase: 'ascent',
              countdownSec: 0,
              velocityKmS: 0.4,
            };
          }
          return { ...prev, countdownSec: nextCd };
        }

        if (prev.phase === 'ascent' || prev.phase === 'stage_sep') {
          const fuelDrainRate = Math.max(5.5, 16 - specs.fuelCapacity * 0.055);
          const nextFuel = Math.max(0, prev.fuelPct - fuelDrainRate * dt);
          const progress = 1 - nextFuel / 100;

          // Smooth exponential climb toward effectiveMaxKm
          const curve = Math.pow(progress, 1.35);
          const nextAlt = Math.min(prev.maxPossibleKm, prev.maxPossibleKm * curve);
          const stageSepTriggered =
            specs.hasStage2 && !prev.stageSeparated && progress >= 0.52;

          const nextPitch = Math.min(68, progress * 65);
          const nextVel = Math.max(0.5, (prev.maxPossibleKm / 14) * (0.4 + progress));

          if (nextFuel <= 0) {
            // Reached Apogee!
            return {
              ...prev,
              phase: 'apogee',
              altitudeKm: prev.maxPossibleKm,
              fuelPct: 0,
              velocityKmS: 0.2,
              pitchDeg: 75,
              stageSeparated: specs.hasStage2 ? true : prev.stageSeparated,
            };
          }

          return {
            ...prev,
            phase: stageSepTriggered ? 'stage_sep' : 'ascent',
            altitudeKm: nextAlt,
            fuelPct: nextFuel,
            velocityKmS: nextVel,
            pitchDeg: nextPitch,
            stageSeparated: stageSepTriggered ? true : prev.stageSeparated,
            launchDurationSec: prev.launchDurationSec + dt,
          };
        }

        if (prev.phase === 'apogee') {
          // Hold at apogee briefly so player can click DEPLOY SATELLITE if carrying satellite
          const holdTime = prev.launchDurationSec + dt;
          if (holdTime >= 16.5) {
            return {
              ...prev,
              phase: 'reentry',
              launchDurationSec: holdTime,
              heatShieldActive: specs.hasHeatShield && prev.altitudeKm >= 80,
              pitchDeg: 180,
            };
          }
          return { ...prev, launchDurationSec: holdTime };
        }

        if (prev.phase === 'reentry') {
          const descentSpeed = Math.max(1.5, prev.altitudeKm * 0.22);
          const nextAlt = Math.max(0, prev.altitudeKm - descentSpeed * dt);
          const chute = nextAlt <= Math.max(4, prev.maxPossibleKm * 0.15) && specs.hasRecovery;

          if (nextAlt <= 0) {
            // Flight Completed! Evaluate Contract & Rewards
            const peakKm = prev.maxPossibleKm;
            const targetKm = prev.targetAltitudeKm;
            const reachedTarget = peakKm >= targetKm;
            const contractNeedsSat = activeContract?.type === 'satellite';
            const contractNeedsCrew = activeContract?.requiresSafeReturn;

            const satOk = !contractNeedsSat || prev.satelliteDeployed;
            const crewOk = !contractNeedsCrew || (specs.payloadKind === 'crew' || specs.payloadKind === 'lander');
            const contractSucceeded = Boolean(activeContract && reachedTarget && satOk && crewOk);

            const contractBonusMult = 1 + (save.researchLevels['res-contract'] || 0) * 0.12;
            const recoveryBonusMult = 1 + (save.researchLevels['res-recovery'] || 0) * 0.1;

            const baseFlightCash = Math.round((45 + Math.log10(Math.max(2, peakKm)) * 95) * recoveryBonusMult);
            const contractCash = contractSucceeded
              ? Math.round((activeContract?.rewardCash || 0) * contractBonusMult)
              : 0;
            const totalCashEarned = baseFlightCash + contractCash;
            const totalXpEarned =
              Math.round(25 + Math.log10(Math.max(2, peakKm)) * 35) +
              (contractSucceeded ? activeContract?.rewardXp || 0 : 0);

            const portalCoinsWon = contractSucceeded
              ? activeContract?.rewardPortalCoins || 5
              : reachedTarget
                ? 3
                : 1;

            // Update persistent agency state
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
                highestAltitudeKm: Math.max(s.highestAltitudeKm, peakKm),
                totalLaunches: s.totalLaunches + 1,
                satellitesInOrbit: s.satellitesInOrbit + (prev.satelliteDeployed ? 1 : 0),
                astronautsReturned:
                  s.astronautsReturned +
                  (crewOk && (specs.payloadKind === 'crew' || specs.payloadKind === 'lander') && reachedTarget
                    ? 1
                    : 0),
                activeContractId: nextActiveCtr,
                completedContractIds: nextCompleted,
              };
            });

            void awardPortalCoins(portalCoinsWon, Math.max(peakKm, save.xp + totalXpEarned));

            let summary = `Puncak: ${formatAltitude(peakKm)} • +${formatAgencyCash(totalCashEarned)} & +${totalXpEarned} XP`;
            if (contractSucceeded && activeContract) {
              summary = `Kontrak "${activeContract.title}" SUKSES! +${formatAgencyCash(totalCashEarned)} & +${totalXpEarned} XP`;
            } else if (activeContract && !reachedTarget) {
              summary = `Ketinggian belum mencapai target kontrak (${formatAltitude(targetKm)}). Upgrade komponen di Hangar!`;
            } else if (activeContract && !satOk) {
              summary = 'Target tercapai, tetapi Satelit belum di-Deploy saat di orbit!';
            } else if (activeContract && !crewOk) {
              summary = 'Kontrak ini mewajibkan Kapsul Astronot terpasang di Hangar!';
            }

            return {
              ...prev,
              phase: 'landed',
              altitudeKm: 0,
              velocityKmS: 0,
              pitchDeg: 0,
              heatShieldActive: false,
              parachuteDeployed: false,
              outcomeTitle: contractSucceeded ? 'MISI & KONTRAK SUKSES!' : 'PENERBANGAN SELESAI',
              outcomeSummary: summary,
              outcomeSuccess: contractSucceeded || reachedTarget,
            };
          }

          return {
            ...prev,
            altitudeKm: nextAlt,
            velocityKmS: chute ? 0.3 : descentSpeed,
            heatShieldActive: specs.hasHeatShield && nextAlt > 15,
            parachuteDeployed: chute,
            pitchDeg: 0,
          };
        }

        return prev;
      });
    }, tickMs);

    return () => window.clearInterval(loop);
  }, [
    telemetry.phase,
    specs,
    activeContract,
    save.researchLevels,
    save.xp,
    commitSave,
    awardPortalCoins,
  ]);

  const handleLaunchRocket = () => {
    if (telemetry.phase !== 'idle' && telemetry.phase !== 'landed') return;
    if (!specs.canLiftOff) {
      showNotice('TWR < 1.05! Roket terlalu berat. Pasang mesin lebih kuat atau kurangi beban di Hangar.');
      return;
    }
    if (save.cash < specs.buildCost) {
      showNotice(`Dana bahan bakar kurang (${formatAgencyCash(specs.buildCost)} dibutuhkan).`);
      return;
    }

    commitSave((prev) => ({
      ...prev,
      cash: Math.max(0, prev.cash - specs.buildCost),
    }));

    setTelemetry({
      phase: 'countdown',
      countdownSec: 3,
      altitudeKm: 0,
      targetAltitudeKm: activeContract?.targetAltitudeKm || selectedMilestone.altitudeKm,
      maxPossibleKm: specs.effectiveMaxKm,
      velocityKmS: 0,
      fuelPct: 100,
      pitchDeg: 0,
      stageSeparated: false,
      satelliteDeployed: false,
      heatShieldActive: false,
      parachuteDeployed: false,
      launchDurationSec: 0,
    });
  };

  const handleDeploySatellite = () => {
    if (telemetry.satelliteDeployed) return;
    if (specs.payloadKind !== 'satellite' && specs.payloadKind !== 'lander') {
      showNotice('Pasang Fairing Satelit di Hangar terlebih dahulu!');
      return;
    }
    if (telemetry.altitudeKm < 90) {
      showNotice('Satelit hanya bisa dilepas di atas Garis Kármán (90+ KM)!');
      return;
    }
    setTelemetry((prev) => ({ ...prev, satelliteDeployed: true }));
    showNotice('Satelit berhasil dilepas ke orbit! Pendapatan telemetri aktif.');
  };

  const handleResetPad = () => {
    setTelemetry({
      phase: 'idle',
      countdownSec: 0,
      altitudeKm: 0,
      targetAltitudeKm: activeContract?.targetAltitudeKm || selectedMilestone.altitudeKm,
      maxPossibleKm: specs.effectiveMaxKm,
      velocityKmS: 0,
      fuelPct: 100,
      pitchDeg: 0,
      stageSeparated: false,
      satelliteDeployed: false,
      heatShieldActive: false,
      parachuteDeployed: false,
      launchDurationSec: 0,
    });
  };

  const handleBuyOrEquipPart = (partId: string) => {
    const part = getPartById(partId);
    if (save.level < part.unlockLevel) {
      showNotice(`Terbuka pada Agensi Level ${part.unlockLevel}!`);
      return;
    }

    const alreadyUnlocked = save.unlockedParts.includes(part.id);
    if (!alreadyUnlocked) {
      if (save.cash < part.cost) {
        showNotice(`Dana tidak cukup. Butuh ${formatAgencyCash(part.cost)}.`);
        return;
      }
      commitSave((prev) => ({
        ...prev,
        cash: prev.cash - part.cost,
        unlockedParts: [...prev.unlockedParts, part.id],
        loadout: { ...prev.loadout, [part.slot]: part.id },
      }));
      showNotice(`Membeli & memasang ${part.name}!`);
      return;
    }

    commitSave((prev) => ({
      ...prev,
      loadout: { ...prev.loadout, [part.slot]: part.id },
    }));
    showNotice(`${part.name} dipasang ke roket.`);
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
    telemetry.phase === 'apogee' ||
    telemetry.phase === 'reentry';

  const canDeploySatNow =
    isFlying &&
    !telemetry.satelliteDeployed &&
    (specs.payloadKind === 'satellite' || specs.payloadKind === 'lander') &&
    telemetry.altitudeKm >= 90;

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[480px] flex-col bg-[#041012] text-white">
      {/* Top Agency Header */}
      <header className="sticky top-0 z-30 border-b border-[#16464F] bg-[#06181B]/95 px-3.5 py-2.5 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleExitGame}
            className="inline-flex items-center gap-1 rounded-xl border border-[#1E5964] bg-[#0B2A30] px-2.5 py-1.5 text-xs font-extrabold text-[#64F7B8]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Portal</span>
          </button>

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
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-black text-[#64F7B8]">
              {formatAgencyCash(save.cash)}
            </div>
            <div className="flex items-center gap-1 rounded-xl border border-amber-400/30 bg-amber-400/10 px-2 py-1 text-[10px] font-black text-amber-300">
              <Coins className="h-3 w-3" />
              <span>{livePortalCoins.toLocaleString('id-ID')}</span>
            </div>
          </div>
        </div>

        {/* XP Bar to Next Agency Level */}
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
              destinationName={selectedMilestone.name}
              satellitesInOrbit={save.satellitesInOrbit}
            />

            {/* Active Contract Banner */}
            {activeContract && (
              <div className="rounded-2xl border border-[#1B525C] bg-[#081F23] p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-cyan-400/15 px-1.5 py-0.5 text-[9px] font-black uppercase text-cyan-300">
                        {activeContract.type === 'satellite'
                          ? 'Kontrak Satelit'
                          : activeContract.type === 'astronaut'
                            ? 'Misi Astronot'
                            : 'Kontrak Kargo'}
                      </span>
                      <span className="text-[10px] font-bold text-zinc-400">
                        {activeContract.client}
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
              </div>
            )}

            {/* Rocket Readiness Telemetry Strip */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-[#16464F] bg-[#07191C] p-2.5">
                <div className="text-[10px] text-zinc-400">Daya Jangkau</div>
                <div className="mt-0.5 text-xs font-black text-[#64F7B8]">
                  {formatAltitude(specs.effectiveMaxKm)}
                </div>
              </div>
              <div className="rounded-xl border border-[#16464F] bg-[#07191C] p-2.5">
                <div className="text-[10px] text-zinc-400">Rasio TWR</div>
                <div
                  className={`mt-0.5 text-xs font-black ${
                    specs.canLiftOff ? 'text-cyan-300' : 'text-rose-400'
                  }`}
                >
                  {specs.twr}x {specs.canLiftOff ? '(Siap)' : '(Berat)'}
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

            {/* Flight Outcome Report Card */}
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

            {/* Primary Flight Action Buttons */}
            <div className="space-y-2">
              {canDeploySatNow && (
                <button
                  type="button"
                  onClick={handleDeploySatellite}
                  className="flex w-full animate-pulse items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-400 to-[#64F7B8] py-3 text-xs font-black text-[#05181B] shadow-lg"
                >
                  <Satellite className="h-4 w-4" />
                  <span>DEPLOY SATELIT KE ORBIT SEKARANG!</span>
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
                    <span>
                      LUNCURKAN ROKET ({formatAgencyCash(specs.buildCost)})
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('hangar')}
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
                    : telemetry.phase === 'apogee'
                      ? 'Mencapai Puncak Orbit! Menunggu pelepasan muatan...'
                      : telemetry.phase === 'reentry'
                        ? 'Kapsul & Booster kembali memasuki atmosfer Bumi...'
                        : `Roket sedang meluncur menuju ${formatAltitude(telemetry.maxPossibleKm)}...`}
                </div>
              )}
            </div>

            {/* Agency Quick Stats */}
            <div className="flex items-center justify-between rounded-2xl border border-[#143D44] bg-[#06181B] px-3.5 py-2.5 text-[11px] text-zinc-400">
              <span>Rekor: <strong className="text-white">{formatAltitude(save.highestAltitudeKm)}</strong></span>
              <span>Satelit: <strong className="text-cyan-300">{save.satellitesInOrbit}</strong></span>
              <span>Astronot: <strong className="text-amber-300">{save.astronautsReturned}</strong></span>
            </div>
          </>
        )}

        {/* TAB 2: CUSTOM ROCKET BUILDER (HANGAR) */}
        {activeTab === 'hangar' && (
          <div className="space-y-3">
            <div className="rounded-2xl border border-[#1B525C] bg-[#081F23] p-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-black text-white">Hangar Rakit Roket</h2>
                  <p className="text-[11px] text-zinc-400">
                    Pasang komponen per bagian. Naikkan Level Agensi untuk membuka roket antarplanet!
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-zinc-400">Jangkauan Rakit</span>
                  <div className="text-sm font-black text-[#64F7B8]">
                    {formatAltitude(specs.effectiveMaxKm)}
                  </div>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-4 gap-1.5 text-center text-[10px]">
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
                  <div className={`font-black ${specs.canLiftOff ? 'text-[#64F7B8]' : 'text-rose-400'}`}>
                    {specs.twr}x
                  </div>
                </div>
                <div className="rounded-lg bg-[#051417] p-1.5">
                  <span className="text-zinc-400">2-Stage</span>
                  <div className="font-black text-amber-300">{specs.hasStage2 ? 'YA' : 'TIDAK'}</div>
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
                  onClick={() => setSelectedSlot(sl.id)}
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

            {/* Parts List for Selected Slot */}
            <div className="space-y-2">
              {ROCKET_PARTS.filter((p) => p.slot === selectedSlot).map((part) => {
                const isEquipped = save.loadout[selectedSlot] === part.id;
                const isUnlocked = save.unlockedParts.includes(part.id);
                const levelLocked = save.level < part.unlockLevel;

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
                        <div className="flex items-center gap-1.5">
                          <span
                            className="rounded px-1.5 py-0.5 text-[9px] font-black text-[#05181B]"
                            style={{ backgroundColor: part.accentColor }}
                          >
                            {part.tierLabel}
                          </span>
                          <h4 className="truncate text-xs font-black text-white">{part.name}</h4>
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
                            <span className="text-amber-300 uppercase">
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
                            {isUnlocked ? 'Pasang' : formatAgencyCash(part.cost)}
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

        {/* TAB 3: CONTRACTS (SATELIT & ASTRONOT) */}
        {activeTab === 'contracts' && (
          <div className="space-y-3">
            <div className="rounded-2xl border border-[#1B525C] bg-[#081F23] p-3.5">
              <h2 className="text-sm font-black text-white">Papan Kontrak Agensi</h2>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                Pilih kontrak peluncuran Satelit atau misi Astronot, rakit roket yang sesuai di Hangar, lalu luncurkan!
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
                          commitSave((prev) => ({ ...prev, activeContractId: ctr.id }));
                          setActiveTab('launchpad');
                          showNotice(`Kontrak "${ctr.title}" diaktifkan!`);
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

              {/* Active Parallel Research Slots */}
              {save.activeResearch.length > 0 && (
                <div className="mt-3 space-y-2">
                  {save.activeResearch.map((job) => {
                    const node = RESEARCH_NODES.find((n) => n.id === job.nodeId);
                    const totalMs = Math.max(1, job.endsAtMs - job.startedAtMs);
                    const remSec = Math.max(0, Math.ceil((job.endsAtMs - nowMs) / 1000));
                    const pct = Math.min(100, Math.max(0, ((nowMs - job.startedAtMs) / totalMs) * 100));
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
              onClick={() => setActiveTab(tab.id)}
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
