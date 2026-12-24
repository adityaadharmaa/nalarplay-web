import type {
  B2BContract,
  PoleOwnership,
  SplitterRatio,
  WeatherType,
} from './types';

export function evaluateOpticalPowerBudget(
  distanceMeters: number,
  splitter: SplitterRatio,
  oltLevel: number,
  weather: WeatherType,
): { rxDbm: number; isLosRisk: boolean } {
  const oltTx = 2.5 + (oltLevel - 1) * 0.8;
  const fiberLoss = (distanceMeters / 1000) * 0.35;
  const splitterLoss = splitter === '1:8' ? 10.5 : 13.8;
  const spliceLoss = 1.6;
  const rainFade = weather === 'hujan_badai' ? 2.1 : weather === 'mendung' ? 0.6 : 0;
  const rxDbm = Math.round((oltTx - fiberLoss - splitterLoss - spliceLoss - rainFade) * 10) / 10;
  return {
    rxDbm,
    isLosRisk: rxDbm < -25.8,
  };
}

export function evaluateRouteHazardChance(
  ownership: PoleOwnership,
  weather: WeatherType,
  hasMaintenanceTech: boolean,
): number {
  if (ownership === 'ducting_hdpe') {
    // Bawah tanah kebal cuaca & layangan, hanya risiko sangat kecil galian alat berat
    return 0.0015;
  }
  const base = weather === 'hujan_badai' ? 0.11 : weather === 'mendung' ? 0.035 : 0.014;
  const poleFactor = ownership === 'sewa' ? 1.25 : 0.9;
  const techFactor = hasMaintenanceTech ? 0.5 : 1.0;
  return base * poleFactor * techFactor;
}

export function calculateCacheSavingsRatio(hasGoogleCache: boolean, hasSteamCache: boolean): number {
  let ratio = 0;
  if (hasGoogleCache) ratio += 0.25;
  if (hasSteamCache) ratio += 0.12;
  return ratio;
}

export function processB2BWeeklyPayouts(
  contracts: B2BContract[],
  isNetworkHealthy: boolean,
  hasVipPass: boolean,
): {
  netIncome: number;
  penaltyTotal: number;
  updatedContracts: B2BContract[];
} {
  let netIncome = 0;
  let penaltyTotal = 0;
  const updatedContracts = contracts
    .map((c) => {
      const nextUptime = isNetworkHealthy
        ? Math.min(100, c.currentUptimePct + 0.1)
        : Math.max(94.0, c.currentUptimePct - (hasVipPass ? 0.4 : 0.9));
      const metSla = nextUptime >= c.requiredUptimePct;
      if (metSla) {
        netIncome += c.weeklyPayout;
      } else {
        const penalty = Math.round(c.weeklyPayout * 0.35);
        penaltyTotal += penalty;
        netIncome += Math.max(0, c.weeklyPayout - penalty);
      }
      return {
        ...c,
        currentUptimePct: Number(nextUptime.toFixed(2)),
        daysLeft: Math.max(0, c.daysLeft - 7),
      };
    })
    .filter((c) => c.daysLeft > 0);

  return { netIncome, penaltyTotal, updatedContracts };
}
