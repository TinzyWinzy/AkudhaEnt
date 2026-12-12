import type { HarvesterRecord, OutboundConsignment, ProcessingBatch } from '../types';
import { BAG_VARIANCE_TOLERANCE_PERCENT, BAG_WEIGHT_KG, OPTIMAL_YIELD_RATIO, VAULT_BASELINE_RAW_PULP_KG, VAULT_BASELINE_SACHETS } from '../constants';

export interface BagVarianceRecord {
  harvesterName: string;
  bags: number;
  expectedKg: number;
  actualKg: number;
  varianceKg: number;
}

export interface AnomalousBatchSummary {
  batchId: string;
  rawWeightKg: number;
  produced: number;
  expected: number;
  varianceUnits: number;
  varianceNote?: string;
}

export interface DailyDigest {
  date: string;
  rawReceivedKgToday: number;
  rawReceivedKgTotal: number;
  bagsReceivedToday: number;
  bagsReceivedTotal: number;
  bagVarianceRecords: BagVarianceRecord[];
  payoutUsdTotal: number;
  batchesToday: number;
  rawUsedTodayKg: number;
  sachetsProducedToday: number;
  packingByToday: Array<{ packedBy: string; units: number }>;
  uncheckedBatchesToday: number;
  anomalousBatches: AnomalousBatchSummary[];
  totalVarianceUnits: number;
  dispatchedTotal: number;
  soldTotal: number;
  spoiledReturnedTotal: number;
  vendorStockUnits: number;
  impossibleConsignments: string[];
  rawBalanceKg: number;
  sachetBalance: number;
  pendingSyncCount: number;
}

interface DigestInput {
  harvests: HarvesterRecord[];
  batches: ProcessingBatch[];
  consignments: OutboundConsignment[];
  pendingCount: number;
  date: string;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

export function buildDailyDigest({ harvests, batches, consignments, pendingCount, date }: DigestInput): DailyDigest {
  const rawReceivedKgToday = round2(harvests
    .filter(h => h.offline_created_at.slice(0, 10) === date)
    .reduce((sum, h) => sum + h.raw_weight_kg, 0));
  const rawReceivedKgTotal = round2(harvests.reduce((sum, h) => sum + h.raw_weight_kg, 0));
  const payoutUsdTotal = harvests.reduce((sum, h) => sum + Math.round(h.payout_amount_usd * 100), 0) / 100;
  const bagsOf = (h: HarvesterRecord) => h.bag_count ?? 0;
  const bagsReceivedToday = harvests.filter(h => h.offline_created_at.slice(0, 10) === date).reduce((sum, h) => sum + bagsOf(h), 0);
  const bagsReceivedTotal = harvests.reduce((sum, h) => sum + bagsOf(h), 0);
  const bagVarianceRecords: BagVarianceRecord[] = harvests
    .filter(h => (h.bag_count ?? 0) > 0)
    .map(h => {
      const expectedKg = (h.bag_count ?? 0) * BAG_WEIGHT_KG;
      return {
        harvesterName: h.harvester_name,
        bags: h.bag_count ?? 0,
        expectedKg,
        actualKg: h.raw_weight_kg,
        varianceKg: round2(h.raw_weight_kg - expectedKg),
      };
    })
    .filter(record => Math.abs(record.varianceKg) > record.expectedKg * (BAG_VARIANCE_TOLERANCE_PERCENT / 100));

  const todayBatches = batches.filter(b => b.date_processed === date);
  const packingByToday = Object.entries(todayBatches.reduce((totals, b) => {
    const key = b.packed_by?.trim() || 'Not recorded';
    totals[key] = (totals[key] ?? 0) + b.total_175ml_sachets_produced;
    return totals;
  }, {} as Record<string, number>)).map(([packedBy, units]) => ({ packedBy, units }));
  const uncheckedBatchesToday = todayBatches.filter(b => !b.mixer_operator || !b.packed_by || !b.checked_by || !b.checked_into_storage).length;
  const anomalousBatches: AnomalousBatchSummary[] = batches
    .filter(b => b.is_anomalous)
    .map(b => {
      const expected = Math.round(b.raw_weight_kg * OPTIMAL_YIELD_RATIO);
      return {
        batchId: b.batch_id,
        rawWeightKg: b.raw_weight_kg,
        produced: b.total_175ml_sachets_produced,
        expected,
        varianceUnits: expected - b.total_175ml_sachets_produced,
        varianceNote: b.variance_note?.trim() || undefined,
      };
    });

  const dispatchedTotal = consignments.reduce((sum, c) => sum + c.sachets_dispatched, 0);
  const soldTotal = consignments.reduce((sum, c) => sum + c.sachets_sold, 0);
  const spoiledReturnedTotal = consignments.reduce((sum, c) => sum + c.sachets_returned_spoiled, 0);
  const impossibleConsignments = consignments
    .filter(c => c.sachets_sold + c.sachets_returned_spoiled > c.sachets_dispatched)
    .map(c => c.consignment_id);

  const processedRawKg = batches.reduce((sum, b) => sum + b.raw_weight_kg, 0);
  const producedTotal = batches.reduce((sum, b) => sum + b.total_175ml_sachets_produced, 0);

  return {
    date,
    rawReceivedKgToday,
    rawReceivedKgTotal,
    bagsReceivedToday,
    bagsReceivedTotal,
    bagVarianceRecords,
    payoutUsdTotal,
    batchesToday: todayBatches.length,
    rawUsedTodayKg: round2(todayBatches.reduce((sum, b) => sum + b.raw_weight_kg, 0)),
    sachetsProducedToday: todayBatches.reduce((sum, b) => sum + b.total_175ml_sachets_produced, 0),
    packingByToday,
    uncheckedBatchesToday,
    anomalousBatches,
    totalVarianceUnits: anomalousBatches.reduce((sum, b) => sum + b.varianceUnits, 0),
    dispatchedTotal,
    soldTotal,
    spoiledReturnedTotal,
    vendorStockUnits: dispatchedTotal - soldTotal - spoiledReturnedTotal,
    impossibleConsignments,
    rawBalanceKg: round2(VAULT_BASELINE_RAW_PULP_KG + rawReceivedKgTotal - processedRawKg),
    sachetBalance: VAULT_BASELINE_SACHETS + producedTotal - dispatchedTotal,
    pendingSyncCount: pendingCount,
  };
}

export function digestFlags(digest: DailyDigest): string[] {
  const flags: string[] = [];
  if (digest.rawBalanceKg < 0) flags.push(`Raw pulp balance is negative at ${digest.rawBalanceKg.toFixed(1)} kg. More was processed than was ever received.`);
  if (digest.sachetBalance < 0) flags.push(`Finished sachet balance is negative at ${digest.sachetBalance} units. More was dispatched than was produced.`);
  if (digest.anomalousBatches.length > 0) flags.push(`${digest.anomalousBatches.length} anomalous batches need owner review with a combined variance of ${digest.totalVarianceUnits} units.`);
  const missingNote = digest.anomalousBatches.filter(b => !b.varianceNote);
  if (missingNote.length > 0) flags.push(`${missingNote.length} anomalous batches have no recorded reason.`);
  if (digest.impossibleConsignments.length > 0) flags.push(`${digest.impossibleConsignments.length} consignments record more sold and returned than were dispatched.`);
  if (digest.vendorStockUnits < 0) flags.push(`Vendor stock is negative at ${digest.vendorStockUnits} units.`);
  if (digest.bagVarianceRecords.length > 0) flags.push(`${digest.bagVarianceRecords.length} intake records differ from the ${BAG_WEIGHT_KG} kg bag count by more than ${BAG_VARIANCE_TOLERANCE_PERCENT} percent.`);
  if (digest.uncheckedBatchesToday > 0) flags.push(`${digest.uncheckedBatchesToday} batches today are missing mixer, packer, checker or storage check in details.`);
  if (digest.pendingSyncCount > 0) flags.push(`${digest.pendingSyncCount} records are still waiting to sync from this device.`);
  return flags;
}

export function formatDailyDigest(digest: DailyDigest, visibility: { canSeePayout: boolean; canSeeYield: boolean }): string {
  const usd = (value: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
  const lines = [
    `Akudha owner daily update for ${digest.date}`,
    `Raw baobab received today ${digest.rawReceivedKgToday.toFixed(1)} kg in ${digest.bagsReceivedToday} bags and ${digest.rawReceivedKgTotal.toFixed(1)} kg in ${digest.bagsReceivedTotal} bags in total.`,
    `Processing today used ${digest.rawUsedTodayKg.toFixed(1)} kg in ${digest.batchesToday} batches and produced ${digest.sachetsProducedToday} sachets.`,
    `Raw pulp balance ${digest.rawBalanceKg.toFixed(1)} kg and finished sachet balance ${digest.sachetBalance} units.`,
    `Dispatched ${digest.dispatchedTotal} units with ${digest.soldTotal} sold and ${digest.spoiledReturnedTotal} returned spoiled. Vendor stock held is ${digest.vendorStockUnits} units.`,
  ];
  if (visibility.canSeePayout) lines.push(`Harvester payouts recorded total ${usd(digest.payoutUsdTotal)}.`);
  if (visibility.canSeeYield) {
    lines.push(digest.anomalousBatches.length === 0
      ? 'No anomalous processing batches need review.'
      : `Anomalous batches ${digest.anomalousBatches.map(b => `${b.batchId} variance ${b.varianceUnits} units${b.varianceNote ? ` reason ${b.varianceNote}` : ''}`).join('; ')}.`);
  }
  for (const flag of digestFlags(digest)) lines.push(`Flag. ${flag}`);
  return lines.join('\n');
}
