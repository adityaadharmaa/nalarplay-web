'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { sfx } from '@/lib/soundEffects';
import { getSupabaseBrowser } from '@/lib/supabaseBrowser';
import { WORLD_EVENTS, type FleetUnit, type IncomingTask, type OjolGameState, type SimSpeed } from '@/types/ojol-game';
import {
  SERVER_TIERS,
  buildScenarioTask,
  evaluateDriverTier,
  formatRp,
  getMaxDrivers,
  hydrateState,
} from './constants';

const LEGACY_BACKUP_KEY = 'nalarplay_ojol_local_backup';
const getScopedBackupKey = (uid: string) => `nalarplay_ojol_local_backup_${uid}`;

export function useOjolEngine(
  initialSaveData: Record<string, unknown> | null | undefined,
  onSaveProgress: (saveData: Record<string, unknown>, highScore: number) => Promise<void>,
  isReady: boolean
) {
  const [activeUid, setActiveUid] = useState<string | null>(null);
  const [state, setState] = useState<OjolGameState>(() => hydrateState(initialSaveData));
  const [speed, setSpeed] = useState<SimSpeed>(1);
  const [toast, setToast] = useState<string | null>(null);

  const tickRef = useRef(0);
  const latestRef = useRef(state);
  latestRef.current = state;
  const uidRef = useRef<string | null>(null);
  uidRef.current = activeUid;

  // Deteksi user aktif agar backup lokal terisolasi ketat per akun
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(LEGACY_BACKUP_KEY);
      } catch {
        // Abaikan
      }
    }
    const supabase = getSupabaseBrowser();
    void supabase.auth.getSession().then(({ data }) => {
      const uid = data.session?.user?.id || 'guest';
      setActiveUid(uid);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_evt, session) => {
      setActiveUid(session?.user?.id || 'guest');
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  // Sinkronkan ulang save data saat user berganti atau initialSaveData dari cloud tiba
  useEffect(() => {
    if (!activeUid) return;
    const cloudHydrated = hydrateState(initialSaveData);
    if (typeof window !== 'undefined') {
      try {
        const rawLocal = window.localStorage.getItem(getScopedBackupKey(activeUid));
        if (rawLocal) {
          const parsedLocal = JSON.parse(rawLocal) as Record<string, unknown>;
          const localHydrated = hydrateState(parsedLocal);
          if (
            localHydrated.isSetupComplete &&
            (localHydrated.day > cloudHydrated.day ||
              (localHydrated.day === cloudHydrated.day &&
                localHydrated.minuteOfDay > cloudHydrated.minuteOfDay))
          ) {
            setState(localHydrated);
            return;
          }
        }
      } catch {
        // Abaikan
      }
    }
    setState(cloudHydrated);
  }, [activeUid, initialSaveData]);

  useEffect(() => {
    sfx.enabled = state.settings.soundEnabled;
  }, [state.settings.soundEnabled]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }, []);

  const persistLocalBackup = useCallback((target: OjolGameState) => {
    const uid = uidRef.current;
    if (typeof window === 'undefined' || !uid || !target.isSetupComplete) return;
    try {
      window.localStorage.setItem(getScopedBackupKey(uid), JSON.stringify(target));
    } catch {
      // Abaikan
    }
  }, []);

  const triggerCloudSave = useCallback(
    async (target: OjolGameState, silent = false) => {
      persistLocalBackup(target);
      try {
        const stamped: OjolGameState = {
          ...target,
          lastSavedAt: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
        };
        setState(stamped);
        await onSaveProgress(stamped as unknown as Record<string, unknown>, Math.floor(stamped.totalRevenue));
        if (!silent) showToast('Progres tersimpan ke cloud NalarPlay!');
      } catch {
        if (!silent) showToast('Gagal menyimpan ke server.');
      }
    },
    [onSaveProgress, persistLocalBackup, showToast]
  );

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden' && latestRef.current.isSetupComplete) {
        persistLocalBackup(latestRef.current);
        void onSaveProgress(
          latestRef.current as unknown as Record<string, unknown>,
          Math.floor(latestRef.current.totalRevenue)
        );
      }
    };
    const handleBeforeUnload = () => {
      if (latestRef.current.isSetupComplete) {
        persistLocalBackup(latestRef.current);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [onSaveProgress, persistLocalBackup]);

  useEffect(() => {
    if (!isReady || !activeUid || !state.isSetupComplete || speed === 0) return;

    const intervalMs = Math.round(1200 / speed);

    const interval = setInterval(() => {
      tickRef.current += 1;
      const step = tickRef.current;

      setState((prev) => {
        const minsPerTick = 10;
        let nextMinute = prev.minuteOfDay + minsPerTick;
        let nextDay = prev.day;
        let isNewDay = false;

        if (nextMinute >= 1440) {
          nextMinute -= 1440;
          nextDay += 1;
          isNewDay = true;
        }

        const totalDrivers = prev.motorDrivers + prev.carDrivers;
        const maxDrivers = getMaxDrivers(prev);

        const ratingDemandMult = 0.75 + (prev.rating / 5) * 0.55;
        const campaignDemandBoost = prev.activeCampaigns.reduce((s, c) => s + c.demandBoost, 0);
        const campaignUsersPerDay = prev.activeCampaigns.reduce((s, c) => s + c.userGainPerDay, 0);

        const hour = Math.floor(nextMinute / 60);
        const isPeakHour = (hour >= 7 && hour <= 9) || (hour >= 16 && hour <= 19);
        const peakMult = isPeakHour ? 1.4 : hour >= 0 && hour <= 5 ? 0.25 : 0.95;

        const dPerks = prev.diamondPerks || {
          tariffSultan: false,
          priorityOrder: false,
          fleetSlotExpansions: 0,
          fuelWorkshopSubsidy: false,
        };
        const diamondDemandMult = dPerks.priorityOrder ? 1.35 : 1.0;
        const expectedDailyOrders =
          prev.activeUsers *
          0.11 *
          prev.currentEvent.demandMult *
          ratingDemandMult *
          (1 + campaignDemandBoost) *
          diamondDemandMult;
        const demandThisTick = (expectedDailyOrders / 144) * peakMult;

        const strikePenalty = prev.currentEvent.id === 'fuel_hike' && prev.commissionRate > 15 ? 0.5 : 1.0;
        const commSupplyPenalty = prev.commissionRate > 20 ? 0.75 : 1.0;

        const fleetDriverIds = new Set(prev.fleet.map((f) => f.renterId).filter(Boolean));
        const weightedDriverUnits = prev.drivers.reduce((sum, drv) => {
          const tierMult = drv.tier === 'prioritas' ? 1.5 : drv.tier === 'andalan' ? 1.25 : 1.0;
          const fleetMult = fleetDriverIds.has(drv.id) ? 1.2 : drv.ownedVehicleBonus ? 1.35 : 1.0;
          return sum + tierMult * fleetMult;
        }, 0);

        const effectiveDriverUnits =
          (weightedDriverUnits > 0 ? weightedDriverUnits : totalDrivers) *
          prev.currentEvent.supplyMult *
          strikePenalty *
          commSupplyPenalty;
        const driverCapacityThisTick = effectiveDriverUnits * 0.16;

        const activeItStaff = prev.staffRoster.filter((s) => s.role === 'itServer' && s.assignment !== 'rest');
        const itEffectiveCapacity = activeItStaff.reduce((sum, s) => {
          const fatigueMult = s.stamina < 30 ? 0.5 : 1.0;
          return sum + (2.4 + (s.skillLevel - 1) * 1.2) * fatigueMult;
        }, 0);
        const itCostDiscount = Math.min(0.3, activeItStaff.reduce((sum, s) => sum + (s.skillLevel - 1) * 0.05, 0));

        let activeServerTier = prev.serverTier;
        let autoScaleSpend = 0;
        const currentSrvCfg = SERVER_TIERS[activeServerTier - 1] ?? SERVER_TIERS[0];
        let serverMaxPerTick = currentSrvCfg.capacityBonus + itEffectiveCapacity;
        let loadPct = Math.min(100, Math.round((demandThisTick / Math.max(0.5, serverMaxPerTick)) * 100));

        if (
          loadPct >= 75 &&
          prev.autoScaleServer &&
          activeServerTier < prev.autoScaleMaxTier &&
          activeServerTier < SERVER_TIERS.length
        ) {
          const nextSrv = SERVER_TIERS[activeServerTier];
          const discountedCost = Math.round((nextSrv?.upgradeCost || 0) * (1 - itCostDiscount));
          if (nextSrv && prev.cash >= discountedCost) {
            activeServerTier = nextSrv.tier;
            autoScaleSpend = discountedCost;
            serverMaxPerTick = nextSrv.capacityBonus + itEffectiveCapacity;
            loadPct = Math.min(100, Math.round((demandThisTick / Math.max(0.5, serverMaxPerTick)) * 100));
          }
        }

        const serverCrash = loadPct >= 99;
        const rawCompleted = serverCrash
          ? 0
          : Math.min(demandThisTick, driverCapacityThisTick, serverMaxPerTick);

        const wholeOrders = Math.floor(rawCompleted) + (Math.random() < rawCompleted % 1 ? 1 : 0);
        const unfulfilled = Math.max(0, demandThisTick - driverCapacityThisTick);
        const wholeMissed = unfulfilled > 0.35 && Math.random() < 0.18 ? 1 : 0;

        if (wholeOrders > 0 && speed <= 2) {
          sfx.playOrderPing();
        }

        const surgeRatio = demandThisTick / Math.max(0.5, driverCapacityThisTick);
        const dynamicSurgeMult = surgeRatio > 1.35 ? 1.3 : surgeRatio > 1.05 ? 1.15 : 1.0;
        const diamondTariffMult = dPerks.tariffSultan ? 1.3 : 1.0;
        const avgFare = Math.round(18000 * prev.currentEvent.tariffMult * dynamicSurgeMult * diamondTariffMult);
        const commissionEarned = Math.round(wholeOrders * avgFare * (prev.commissionRate / 100));

        const evChargerBonus = (prev.garageUpgrades?.evChargerLevel || 0) * 40000;
        const workshopLevel = prev.garageUpgrades?.partnerWorkshopLevel || 0;
        const workshopWearMult = Math.max(0.65, 1 - workshopLevel * 0.1);
        const workshopDiscountMult = Math.max(0.55, 1 - workshopLevel * 0.15);

        let rentalEarned = 0;
        let dashcamRatingBonus = 0;
        const graduatedDriverIds = new Set<string>();
        const survivingFleet: FleetUnit[] = [];

        for (const u of prev.fleet) {
          const isEv = u.artId.includes('cloud') || u.artId.includes('byo') || u.artId.includes('zenix');
          const contractMult = u.contractType === 'rent_to_own' ? 1.25 : 1.0;
          const gpsBonus = u.hasGps ? 15000 : 0;
          const dashBonus = u.hasDashcam ? 20000 : 0;
          const spkluBonus = isEv ? evChargerBonus : 0;
          const insuranceFee = u.hasInsurance ? 20000 : 0;

          const netDaily = Math.max(20000, Math.round(u.dailyRate * contractMult) + gpsBonus + dashBonus + spkluBonus - insuranceFee);
          const earn = Math.round(netDaily / 144);
          rentalEarned += earn;
          if (u.hasDashcam && step % 36 === 0) dashcamRatingBonus += 0.01;

          const discipline = u.driverDiscipline ?? 88;
          const disciplineMult = discipline >= 90 ? 0.65 : discipline >= 80 ? 0.85 : 1.0;
          const baseWear = u.hasGps ? 0.025 : 0.04;
          const wearRate = baseWear * workshopWearMult * disciplineMult;
          const nextCond = Math.max(15, Number((u.condition - wearRate).toFixed(2)));
          const autoFixed = prev.settings.autoService && nextCond < 45 && prev.cash > 400000;

          let nextDaysLeft = u.contractDaysLeft;
          if (isNewDay && u.contractType === 'rent_to_own' && typeof nextDaysLeft === 'number') {
            nextDaysLeft -= 1;
            if (nextDaysLeft <= 0) {
              if (u.renterId) graduatedDriverIds.add(u.renterId);
              continue;
            }
          }

          survivingFleet.push({
            ...u,
            contractDaysLeft: nextDaysLeft,
            totalEarned: u.totalEarned + earn,
            odometer: u.odometer + 1,
            condition: autoFixed ? 100 : nextCond,
          });
        }

        const subsidyMult = dPerks.fuelWorkshopSubsidy ? 0.25 : 1.0;
        const autoServiceCost = survivingFleet.reduce((acc, u, idx) => {
          const old = prev.fleet[idx];
          if (old && u.condition === 100 && old.condition < 45) {
            return acc + Math.round(350000 * workshopDiscountMult * subsidyMult);
          }
          return acc;
        }, 0);

        const nextDrivers = prev.drivers.map((drv, idx) => {
          const gotOrder =
            wholeOrders > 0 &&
            (idx < wholeOrders || Math.random() < wholeOrders / Math.max(1, prev.drivers.length));
          const missedOrder = wholeMissed > 0 && idx === step % Math.max(1, prev.drivers.length);
          const nextOrders = drv.ordersCompleted + (gotOrder ? 1 : 0);
          const nextHours = Number((drv.onlineHours + 0.16).toFixed(2));
          const nextDrvRating = missedOrder
            ? Math.max(3.5, Number((drv.rating - 0.02).toFixed(2)))
            : gotOrder
            ? Math.min(5.0, Number((drv.rating + 0.008).toFixed(2)))
            : drv.rating;
          const nextCompletion = missedOrder
            ? Math.max(70, Number((drv.completionRate - 0.4).toFixed(1)))
            : gotOrder
            ? Math.min(100, Number((drv.completionRate + 0.15).toFixed(1)))
            : drv.completionRate;

          const updated = {
            ...drv,
            ordersCompleted: nextOrders,
            onlineHours: nextHours,
            rating: nextDrvRating,
            completionRate: nextCompletion,
            ownedVehicleBonus: drv.ownedVehicleBonus || graduatedDriverIds.has(drv.id),
          };
          return {
            ...updated,
            tier: evaluateDriverTier(updated),
          };
        });

        const isHighStress =
          loadPct >= 70 ||
          prev.currentEvent.id === 'rain_storm' ||
          prev.currentEvent.id === 'weekend_fest' ||
          prev.currentEvent.id === 'viral_story';
        const staminaDrain = isHighStress ? 0.34 : 0.16;

        let kycHandledTick = 0;
        let kycBlockedTick = 0;
        let csHandledTick = 0;
        let csRatingSavedTick = 0;
        let kycOnboardingBonus = 0;

        let nextMotor = prev.motorDrivers;
        let nextCar = prev.carDrivers;
        let nextDailyVerif = isNewDay ? 0 : prev.dailyVerified;
        const updatedDriversList = [...nextDrivers];

        const activeKyc = prev.staffRoster.filter((s) => s.role === 'adminVerif' && s.assignment !== 'rest');
        const activeCs = prev.staffRoster.filter((s) => s.role === 'csSupport' && s.assignment !== 'rest');
        const kycAvgStamina =
          activeKyc.length > 0 ? activeKyc.reduce((a, b) => a + b.stamina, 0) / activeKyc.length : 100;
        const csAvgStamina =
          activeCs.length > 0 ? activeCs.reduce((a, b) => a + b.stamina, 0) / activeCs.length : 100;
        const kycSkillBonus = activeKyc.reduce((a, b) => a + (b.skillLevel - 1) * 15000, 0);
        const csSkillRatingBonus = activeCs.reduce((a, b) => a + (b.skillLevel - 1) * 0.015, 0);

        let nextRating = Math.min(5.0, Number((prev.rating + dashcamRatingBonus).toFixed(2)));

        let nextQueue = prev.queue
          .filter((item) => !(item.kind === 'mitra' && nextMotor + nextCar >= maxDrivers))
          .map((item) => ({ ...item, timeLeft: item.timeLeft - 1.3 }))
          .filter((item) => {
            if (item.kind === 'mitra' && (prev.perks.autoAdmin || activeKyc.length > 0)) {
              if (!prev.perks.autoAdmin && kycAvgStamina < 30 && Math.random() < 0.5 && item.timeLeft > 15) {
                return true;
              }
              kycHandledTick += 1;
              if (item.isValidDoc && nextMotor + nextCar < maxDrivers) {
                const vType = item.vehicleType === 'Mobil' ? 'Mobil' : 'Motor';
                if (vType === 'Mobil') nextCar += 1;
                else nextMotor += 1;
                nextDailyVerif += 1;
                kycOnboardingBonus += kycSkillBonus;
                updatedDriversList.push({
                  id: `drv-${Date.now()}-${Math.random()}`,
                  name: item.title,
                  vehicleType: vType,
                  tier: 'reguler',
                  ordersCompleted: 0,
                  onlineHours: 0,
                  rating: 4.6,
                  completionRate: 100,
                  ownedVehicleBonus: false,
                });
              } else if (!item.isValidDoc) {
                kycBlockedTick += 1;
              }
              return false;
            }
            if ((item.kind === 'komplain' || item.kind === 'insiden') && (prev.perks.autoAdmin || activeCs.length > 0)) {
              if (!prev.perks.autoAdmin && csAvgStamina < 30 && Math.random() < 0.5 && item.timeLeft > 15) {
                return true;
              }
              csHandledTick += 1;
              csRatingSavedTick += 4;
              nextRating = Math.min(5.0, Number((nextRating + 0.04 + csSkillRatingBonus).toFixed(2)));
              return false;
            }
            if (item.timeLeft <= 0) {
              if (item.kind !== 'mitra' && item.kind !== 'it_proposal' && nextRating > 0) {
                nextRating = Math.max(0, Number((nextRating - 0.08).toFixed(2)));
              }
              return false;
            }
            return true;
          });

        const nextRoster = prev.staffRoster.map((stf, idx) => {
          if (stf.assignment === 'rest') {
            const recovered = Math.min(100, Number((stf.stamina + (isNewDay ? 35 : 1.6)).toFixed(1)));
            return { ...stf, stamina: recovered };
          }
          const drained = Math.max(
            5,
            Number((stf.stamina - staminaDrain + (isNewDay ? 12 : 0)).toFixed(1))
          );
          let addTasks = 0;
          let addSaved = 0;
          if (stf.role === 'adminVerif' && kycHandledTick > 0 && idx % Math.max(1, activeKyc.length) === 0) {
            addTasks = kycHandledTick;
            addSaved = kycBlockedTick;
          } else if (stf.role === 'csSupport' && csHandledTick > 0 && idx % Math.max(1, activeCs.length) === 0) {
            addTasks = csHandledTick;
            addSaved = csRatingSavedTick;
          } else if (stf.role === 'itServer' && step % 6 === 0) {
            addTasks = 1;
            addSaved = Math.round((loadPct / 100) * 25000);
          }
          return {
            ...stf,
            stamina: drained,
            tasksHandled: stf.tasksHandled + addTasks,
            valueSaved: stf.valueSaved + addSaved,
          };
        });

        let dailyExpenses = autoServiceCost + autoScaleSpend;
        let nextUsers = prev.activeUsers;
        let nextCampaigns = prev.activeCampaigns;
        let nextEvent = prev.currentEvent;
        let nextTargets = prev.targets;

        if (wholeMissed > 0 && nextRating > 0) {
          nextRating = Math.max(0, Number((nextRating - 0.02).toFixed(2)));
        } else if (wholeOrders > 0) {
          const gainStep = nextRating < 2.0 ? 0.14 : nextRating < 3.5 ? 0.06 : 0.02;
          if (nextRating < 2.0 || step % 3 === 0) {
            nextRating = Math.min(5.0, Number((nextRating + gainStep).toFixed(2)));
          }
        }

        if (isNewDay) {
          const staffPayroll = prev.staffRoster.reduce((s, stf) => s + stf.dailySalary, 0);
          const serverDailyFee = (SERVER_TIERS[activeServerTier - 1] ?? SERVER_TIERS[0]).dailyCost;
          const hasRegionalLead = prev.staffRoster.some((s) => s.assignment === 'regional_lead');
          const branchUpkeep = Math.round((prev.regionalBranches || 0) * 250000 * (hasRegionalLead ? 0.8 : 1.0));
          const campaignCost = prev.activeCampaigns.reduce((s, c) => s + c.dailyCost, 0);
          const installmentDue =
            nextDay % 15 === 0
              ? survivingFleet.reduce((s, u) => s + (u.remainingInstallment > 0 ? u.monthlyInstallment : 200000), 0)
              : 0;

          dailyExpenses += Math.round((staffPayroll + serverDailyFee + branchUpkeep + campaignCost) * subsidyMult) + installmentDue;

          const usersPerDriver = prev.activeUsers / Math.max(1, totalDrivers);
          const supplySaturationFactor =
            usersPerDriver > 55 ? 0.15 : usersPerDriver > 42 ? 0.45 : usersPerDriver > 32 ? 0.8 : 1.0;

          const ratingCampaignMult = 0.65 + (nextRating / 5) * 0.7;
          const rawOrganic =
            nextRating >= 4.2 ? 12 : nextRating >= 3.0 ? 5 : nextRating >= 1.5 ? 1 : 0;
          const organicGrowth = Math.round(rawOrganic * supplySaturationFactor);
          const viralBonus = prev.currentEvent.id === 'viral_story' ? Math.round(50 * supplySaturationFactor) : 0;
          const lowRatingChurn = nextDay > 2 && nextRating < 1.8 ? -6 : 0;
          const missedChurn = prev.dailyMissed > prev.dailyOrders ? -5 : 0;

          nextUsers = Math.max(
            20,
            prev.activeUsers +
              organicGrowth +
              Math.round(campaignUsersPerDay * ratingCampaignMult * supplySaturationFactor) +
              viralBonus +
              lowRatingChurn +
              missedChurn
          );

          nextCampaigns = prev.activeCampaigns
            .map((c) => ({ ...c, daysLeft: c.daysLeft - 1 }))
            .filter((c) => c.daysLeft > 0);

          if (nextDay % 2 === 1) {
            const candidates = WORLD_EVENTS.filter((e) => e.id !== prev.currentEvent.id);
            nextEvent = candidates[(nextDay + totalDrivers) % candidates.length];
          }

          const maxRealizableTrips = Math.max(8, Math.round(effectiveDriverUnits * 0.16 * 144 * 0.75));
          const targetOrders = Math.max(5, Math.min(maxRealizableTrips, Math.round(nextUsers * 0.075)));
          nextTargets = [
            {
              id: `t1-${nextDay}`,
              label: `Selesaikan ${targetOrders} trip hari ini`,
              target: targetOrders,
              current: 0,
              rewardCash: 250000 + prev.officeLevel * 150000,
              rewardUsers: 20,
              claimed: false,
            },
            {
              id: `t2-${nextDay}`,
              label: `Capai ${nextUsers + 35} pengguna aktif`,
              target: nextUsers + 35,
              current: nextUsers,
              rewardCash: 400000,
              rewardUsers: 30,
              claimed: false,
            },
          ];
        }

        const nextCash = Math.max(0, prev.cash + commissionEarned + rentalEarned + kycOnboardingBonus - dailyExpenses);
        const nextTotalRev = prev.totalRevenue + commissionEarned + rentalEarned + kycOnboardingBonus;
        const nextCompleted = prev.completedOrders + wholeOrders;
        const nextMissed = prev.missedOrders + wholeMissed;
        const nextDailyOrders = isNewDay ? wholeOrders : prev.dailyOrders + wholeOrders;
        const nextDailyMissed = isNewDay ? wholeMissed : prev.dailyMissed + wholeMissed;
        const nextDailyRev = isNewDay
          ? commissionEarned + rentalEarned + kycOnboardingBonus
          : prev.dailyRevenue + commissionEarned + rentalEarned + kycOnboardingBonus;

        const hasItProposal = nextQueue.some((q) => q.kind === 'it_proposal');
        if (
          loadPct >= 75 &&
          !prev.autoScaleServer &&
          !hasItProposal &&
          activeItStaff.length > 0 &&
          activeServerTier < SERVER_TIERS.length
        ) {
          const nextSrv = SERVER_TIERS[activeServerTier];
          const itLead = activeItStaff[0]?.name || 'Tim IT';
          const discountedCost = Math.round(nextSrv.upgradeCost * (1 - itCostDiscount));
          nextQueue = [
            {
              id: `it-prop-${Date.now()}`,
              kind: 'it_proposal',
              title: `Proposal ${nextSrv.name}`,
              subtitle: `Diajukan oleh ${itLead} • Beban Server ${loadPct}%`,
              detail: `Trafik mendekati batas! Upgrade ke ${nextSrv.name} (${formatRp(discountedCost)}) untuk mencegah server down.`,
              badge: 'Usulan Tim IT',
              targetServerTier: nextSrv.tier,
              proposalCost: discountedCost,
              timeLeft: 100,
            },
            ...nextQueue,
          ];
          sfx.playAlert();
        }

        const stillHasVacancy = nextMotor + nextCar < maxDrivers;
        const userPerDriverRatio = nextUsers / Math.max(1, nextMotor + nextCar);
        const spawnCadence = userPerDriverRatio > 28 ? 4 : userPerDriverRatio > 15 ? 7 : 13;

        if (nextQueue.length < 5 && step % spawnCadence === 0) {
          if (stillHasVacancy) {
            nextQueue = [...nextQueue, buildScenarioTask(step + nextDay, true)];
          } else if (survivingFleet.some((f) => f.hasGps || f.hasDashcam) && step % 28 === 0) {
            const teleUnit = survivingFleet.find((f) => f.hasGps || f.hasDashcam)!;
            const teleTask: IncomingTask = teleUnit.hasInsurance
              ? {
                  id: `tele-${Date.now()}`,
                  kind: 'insiden',
                  title: `${teleUnit.model} (${teleUnit.plate})`,
                  subtitle: `Klaim Asuransi All-Risk • Penyewa ${teleUnit.renterName}`,
                  detail: 'Sensor telematik mendeteksi benturan ringan di persimpangan. Polis All-Risk siap dipakai.',
                  badge: 'All-Risk Aktif',
                  options: [
                    { label: 'Klaim Polis All-Risk (Rp0)', cost: 0, ratingDelta: 0.06, desc: 'Perbaikan penuh ditanggung asuransi' },
                    { label: 'Potong Deposit Rp250 rb', cost: 0, ratingDelta: -0.02, desc: 'Gunakan deposit penyewa' },
                  ],
                  timeLeft: 100,
                }
              : {
                  id: `tele-${Date.now()}`,
                  kind: 'insiden',
                  title: `${teleUnit.model} (${teleUnit.plate})`,
                  subtitle: `Alert Telematik • Penyewa ${teleUnit.renterName}`,
                  detail: teleUnit.hasDashcam
                    ? 'Dashcam AI mendeteksi indikasi kelelahan pengemudi setelah 7 jam on-bid.'
                    : 'GPS mendeteksi unit bergerak mendekati batas luar zona layanan.',
                  badge: teleUnit.hasDashcam ? 'Dashcam AI' : 'Telematik GPS',
                  options: [
                    { label: 'Kirim Alert Istirahat (Rp0)', cost: 0, ratingDelta: 0.08, desc: 'Jaga keselamatan & disiplin penyewa' },
                    { label: 'Biarkan Lanjut Narik', cost: 0, ratingDelta: -0.05, desc: 'Risiko keausan unit meningkat' },
                  ],
                  timeLeft: 100,
                };
            nextQueue = [...nextQueue, teleTask];
          } else if (wholeOrders > 0 && Math.random() < prev.currentEvent.complaintChance) {
            nextQueue = [...nextQueue, buildScenarioTask(step + nextDay, false)];
            sfx.playAlert();
          }
        }

        nextTargets = nextTargets.map((t) => {
          if (t.id.startsWith('t1')) return { ...t, current: Math.min(t.target, nextDailyOrders) };
          if (t.id.startsWith('t2')) return { ...t, current: Math.min(t.target, nextUsers) };
          if (t.id === 't3') return { ...t, current: Math.min(t.target, Math.round(nextRating * 10)) };
          return t;
        });

        const ach = new Set(prev.unlockedAchievements);
        if (nextUsers >= 200) ach.add('users_200');
        if (nextUsers >= 1000) ach.add('users_1000');
        if (nextCompleted >= 50) ach.add('orders_50');
        if (nextCompleted >= 300) ach.add('orders_300');
        if (nextMotor + nextCar >= 15) ach.add('drivers_15');
        if (survivingFleet.length >= 1) ach.add('first_rental');
        if (prev.officeLevel >= 2) ach.add('office_2');
        if (nextRating >= 4.8) ach.add('rating_48');

        const nextState: OjolGameState = {
          ...prev,
          day: nextDay,
          minuteOfDay: nextMinute,
          cash: nextCash,
          totalRevenue: nextTotalRev,
          rating: nextRating,
          motorDrivers: nextMotor,
          carDrivers: nextCar,
          drivers: updatedDriversList,
          activeUsers: nextUsers,
          completedOrders: nextCompleted,
          missedOrders: nextMissed,
          dailyRevenue: nextDailyRev,
          dailyOrders: nextDailyOrders,
          dailyMissed: nextDailyMissed,
          dailyVerified: nextDailyVerif,
          activeCampaigns: nextCampaigns,
          currentEvent: nextEvent,
          serverLoad: loadPct,
          serverTier: activeServerTier,
          staffRoster: nextRoster,
          fleet: survivingFleet,
          queue: nextQueue,
          targets: nextTargets,
          unlockedAchievements: Array.from(ach),
        };

        if (step % 6 === 0) {
          persistLocalBackup(nextState);
        }

        return nextState;
      });
    }, intervalMs);

    return () => clearInterval(interval);
  }, [isReady, activeUid, state.isSetupComplete, speed, persistLocalBackup]);

  useEffect(() => {
    if (state.isSetupComplete && state.day > 1 && state.minuteOfDay === 0) {
      triggerCloudSave(latestRef.current, true);
    }
  }, [state.isSetupComplete, state.day, state.minuteOfDay, triggerCloudSave]);

  return { state, setState, speed, setSpeed, toast, showToast, triggerCloudSave };
}
