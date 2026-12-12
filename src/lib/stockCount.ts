import { BAG_WEIGHT_KG, STOCK_COUNT_TOLERANCE_PERCENT } from '../constants';
import type { StockCountRecord } from '../types';

export interface StockCountComparison {
  rawExpectedKg: number;
  rawCountedKg: number;
  rawVarianceKg: number;
  rawVariancePercent: number;
  finishedExpectedUnits: number;
  finishedCountedUnits: number;
  finishedVarianceUnits: number;
  finishedVariancePercent: number;
  flags: string[];
}

const percent = (variance: number, expected: number) => {
  if (expected === 0) return variance === 0 ? 0 : 100;
  return Math.round((variance / Math.abs(expected)) * 1000) / 10;
};

// Compares a two person physical count against the system balances.
// Tendai confirmed that a 3 percent loss is acceptable, so a count beyond
// that tolerance on either raw bags or finished units raises a flag for
// owner review instead of silently adjusting the system balance.
export function compareStockCount(
  count: StockCountRecord,
  system: { rawBalanceKg: number; sachetBalance: number },
): StockCountComparison {
  const rawVarianceKg = Math.round((count.raw_kg_counted - system.rawBalanceKg) * 10) / 10;
  const finishedVarianceUnits = count.finished_units_counted - system.sachetBalance;
  const rawVariancePercent = percent(rawVarianceKg, system.rawBalanceKg);
  const finishedVariancePercent = percent(finishedVarianceUnits, system.sachetBalance);
  const flags: string[] = [];
  if (Math.abs(rawVariancePercent) > STOCK_COUNT_TOLERANCE_PERCENT) {
    flags.push(`Raw count differs from the system balance by ${rawVariancePercent} percent, beyond the ${STOCK_COUNT_TOLERANCE_PERCENT} percent acceptable loss.`);
  }
  if (Math.abs(finishedVariancePercent) > STOCK_COUNT_TOLERANCE_PERCENT) {
    flags.push(`Finished units count differs from the system balance by ${finishedVariancePercent} percent, beyond the ${STOCK_COUNT_TOLERANCE_PERCENT} percent acceptable loss.`);
  }
  return {
    rawExpectedKg: system.rawBalanceKg,
    rawCountedKg: count.raw_kg_counted,
    rawVarianceKg,
    rawVariancePercent,
    finishedExpectedUnits: system.sachetBalance,
    finishedCountedUnits: count.finished_units_counted,
    finishedVarianceUnits,
    finishedVariancePercent,
    flags,
  };
}

export function expectedRawKgFromBags(bags: number): number {
  return bags * BAG_WEIGHT_KG;
}
