'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { sfx } from '@/lib/soundEffects';
import { WORLD_EVENTS, type OjolGameState, type SimSpeed } from '@/types/ojol-game';
import { OFFICE_TIERS, buildScenarioTask, hydrateState } from './constants';

export function useOjolEngine(
  initialSaveData: Record<string, unknown> | null | undefined,
  onSaveProgress: (saveData: Record<string, unknown>, highScore: number) => Promise<void>,
  isReady: boolean
) {
  const [state, setState] = useState<OjolGameState>(() => hydrateState(initialSaveData));
  const [speed, setSpeed] = useState<SimSpeed>(1);
  const [toast, setToast] = useState<string | null>(null);

  const tickRef = useRef(0);
  const latestRef = useRef(state);
  latestRef.current = state;

  useEffect(() => {
    sfx.enabled = state.settings.soundEnabled;
  }, [state.settings.soundEnabled]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  }, []);

  const triggerCloudSave = useCallback(
    async (target: OjolGameState, silent = false) => {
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
    [onSaveProgress, showToast]
  );

  useEffect(() => {
    if (!isReady || !state.isSetupComplete || speed === 0) return;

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
        const officeTier = OFFICE_TIERS[prev.officeLevel - 1] ?? OFFICE_TIERS[0];

        // Rating memengaruhi daya tarik order & pertumbuhan user/mitra
        const ratingDemandMult = 0.75 + (prev.rating / 5) * 0.55; // 0.75x di 0.0★ s.d. 1.30x di 5.0★
        const campaignDemandBoost = prev.activeCampaigns.reduce((s, c) => s + c.demandBoost, 0);
        const campaignUsersPerDay = prev.activeCampaigns.reduce((s, c) => s + c.userGainPerDay, 0);

        const hour = Math.floor(nextMinute / 60);
        const isPeakHour = (hour >= 7 && hour <= 9) || (hour >= 16 && hour <= 19);
        const peakMult = isPeakHour ? 1.45 : hour >= 0 && hour <= 5 ? 0.2 : 0.95;

        const expectedDailyOrders =
          prev.activeUsers *
          0.11 *
          prev.currentEvent.demandMult *
          ratingDemandMult *
          (1 + campaignDemandBoost);
        const demandThisTick = (expectedDailyOrders / 144) * peakMult;

        const strikePenalty = prev.currentEvent.id === 'fuel_hike' && prev.commissionRate > 15 ? 0.5 : 1.0;
        const commSupplyPenalty = prev.commissionRate > 20 ? 0.75 : 1.0;
        const effectiveDrivers = totalDrivers * prev.currentEvent.supplyMult * strikePenalty * commSupplyPenalty;
        const driverCapacityThisTick = effectiveDrivers * 0.085;

        const serverMaxPerTick = prev.staff.itServer * 0.7 + 0.5;
        const loadPct = Math.min(100, Math.round((demandThisTick / Math.max(0.2, serverMaxPerTick)) * 100));
        const serverCrash = loadPct >= 98;

        const rawCompleted = serverCrash
          ? 0
          : Math.min(demandThisTick, driverCapacityThisTick, serverMaxPerTick);

        const wholeOrders = Math.floor(rawCompleted) + (Math.random() < rawCompleted % 1 ? 1 : 0);
        const unfulfilled = Math.max(0, demandThisTick - driverCapacityThisTick);
        const wholeMissed = unfulfilled > 0.15 && Math.random() < 0.22 ? 1 : 0;

        if (wholeOrders > 0 && speed <= 2) {
          sfx.playOrderPing();
        }

        const avgFare = Math.round(18000 * prev.currentEvent.tariffMult);
        const commissionEarned = Math.round(wholeOrders * avgFare * (prev.commissionRate / 100));

        let rentalEarned = 0;
        const nextFleet = prev.fleet.map((u) => {
          const earn = Math.round(u.dailyRate / 144);
          rentalEarned += earn;
          const nextCond = Math.max(15, Number((u.condition - 0.04).toFixed(2)));
          const autoFixed = prev.settings.autoService && nextCond < 45 && prev.cash > 400000;
          return {
            ...u,
            totalEarned: u.totalEarned + earn,
            odometer: u.odometer + 1,
            condition: autoFixed ? 100 : nextCond,
          };
        });

        const autoServiceCost = nextFleet.reduce((acc, u, idx) => {
          const old = prev.fleet[idx];
          if (old && u.condition === 100 && old.condition < 45) return acc + 350000;
          return acc;
        }, 0);

        let dailyExpenses = autoServiceCost;
        let nextUsers = prev.activeUsers;
        let nextCampaigns = prev.activeCampaigns;
        let nextEvent = prev.currentEvent;
        let nextTargets = prev.targets;
        let nextRating = prev.rating;

        // Dinamika Rating (0.0 -> 5.0) dari kepuasan trip sukses vs trip terlewat
        if (wholeMissed > 0 && prev.rating > 0) {
          nextRating = Math.max(0, Number((nextRating - 0.03).toFixed(2)));
        } else if (wholeOrders > 0) {
          const gainStep = nextRating < 2.0 ? 0.14 : nextRating < 3.5 ? 0.06 : 0.02;
          if (nextRating < 2.0 || step % 3 === 0) {
            nextRating = Math.min(5.0, Number((nextRating + gainStep).toFixed(2)));
          }
        }

        if (isNewDay) {
          const staffPayroll = (prev.staff.adminVerif + prev.staff.csSupport + prev.staff.itServer) * 140000;
          const campaignCost = prev.activeCampaigns.reduce((s, c) => s + c.dailyCost, 0);
          const installmentDue =
            nextDay % 15 === 0
              ? nextFleet.reduce((s, u) => s + (u.remainingInstallment > 0 ? u.monthlyInstallment : 200000), 0)
              : 0;

          dailyExpenses += staffPayroll + campaignCost + installmentDue;

          // Rating memengaruhi pertumbuhan user organik & efektivitas campaign
          const ratingCampaignMult = 0.65 + (nextRating / 5) * 0.7;
          const organicGrowth =
            nextRating >= 4.2 ? 12 : nextRating >= 3.0 ? 5 : nextRating >= 1.5 ? 1 : 0;
          const viralBonus = prev.currentEvent.id === 'viral_story' ? 65 : 0;
          const lowRatingChurn = nextDay > 2 && nextRating < 1.8 ? -6 : 0;
          const missedChurn = prev.dailyMissed > prev.dailyOrders ? -5 : 0;

          nextUsers = Math.max(
            20,
            prev.activeUsers +
              organicGrowth +
              Math.round(campaignUsersPerDay * ratingCampaignMult) +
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

          const targetOrders = Math.max(5, Math.round(nextUsers * 0.09));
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

        const nextCash = Math.max(0, prev.cash + commissionEarned + rentalEarned - dailyExpenses);
        const nextTotalRev = prev.totalRevenue + commissionEarned + rentalEarned;
        const nextCompleted = prev.completedOrders + wholeOrders;
        const nextMissed = prev.missedOrders + wholeMissed;
        const nextDailyOrders = isNewDay ? wholeOrders : prev.dailyOrders + wholeOrders;
        const nextDailyMissed = isNewDay ? wholeMissed : prev.dailyMissed + wholeMissed;
        const nextDailyRev = isNewDay ? commissionEarned + rentalEarned : prev.dailyRevenue + commissionEarned + rentalEarned;

        let nextMotor = prev.motorDrivers;
        let nextCar = prev.carDrivers;
        let nextDailyVerif = isNewDay ? 0 : prev.dailyVerified;

        let nextQueue = prev.queue
          .filter((item) => !(item.kind === 'mitra' && nextMotor + nextCar >= officeTier.maxDrivers))
          .map((item) => ({ ...item, timeLeft: item.timeLeft - 1.5 }))
          .filter((item) => {
            if (item.kind === 'mitra' && (prev.perks.autoAdmin || prev.staff.adminVerif > 0)) {
              if (item.isValidDoc && nextMotor + nextCar < officeTier.maxDrivers) {
                if (item.vehicleType === 'Mobil') nextCar += 1;
                else nextMotor += 1;
                nextDailyVerif += 1;
              }
              return false;
            }
            if (item.kind !== 'mitra' && (prev.perks.autoAdmin || prev.staff.csSupport > 0)) {
              nextRating = Math.min(5.0, Number((nextRating + 0.04).toFixed(2)));
              return false;
            }
            if (item.timeLeft <= 0) {
              if (item.kind !== 'mitra' && nextRating > 0) {
                nextRating = Math.max(0, Number((nextRating - 0.08).toFixed(2)));
              }
              return false;
            }
            return true;
          });

        // Pelamar mitra lebih sering masuk saat rating perusahaan tinggi & komisi bersahabat
        const stillHasVacancy = nextMotor + nextCar < officeTier.maxDrivers;
        const commBonus = prev.commissionRate <= 15 ? 0.1 : -0.08;
        const mitraSpawnChance = Math.min(0.85, Math.max(0.25, 0.35 + (nextRating / 5) * 0.45 + commBonus));

        if (nextQueue.length < 3 && step % 20 === 0) {
          const shouldSpawnMitra = stillHasVacancy && Math.random() < mitraSpawnChance;
          const shouldSpawnIncident = wholeOrders > 0 && Math.random() < prev.currentEvent.complaintChance;
          if (shouldSpawnMitra || shouldSpawnIncident) {
            nextQueue = [...nextQueue, buildScenarioTask(step + nextDay, shouldSpawnMitra)];
            if (!shouldSpawnMitra) sfx.playAlert();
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
        if (nextFleet.length >= 1) ach.add('first_rental');
        if (prev.officeLevel >= 2) ach.add('office_2');
        if (nextRating >= 4.8) ach.add('rating_48');

        return {
          ...prev,
          day: nextDay,
          minuteOfDay: nextMinute,
          cash: nextCash,
          totalRevenue: nextTotalRev,
          rating: nextRating,
          motorDrivers: nextMotor,
          carDrivers: nextCar,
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
          fleet: nextFleet,
          queue: nextQueue,
          targets: nextTargets,
          unlockedAchievements: Array.from(ach),
        };
      });
    }, intervalMs);

    return () => clearInterval(interval);
  }, [isReady, state.isSetupComplete, speed]);

  useEffect(() => {
    if (state.isSetupComplete && state.day > 1 && state.day % 3 === 0 && state.minuteOfDay === 0) {
      triggerCloudSave(latestRef.current, true);
    }
  }, [state.isSetupComplete, state.day, state.minuteOfDay, triggerCloudSave]);

  return { state, setState, speed, setSpeed, toast, showToast, triggerCloudSave };
}
