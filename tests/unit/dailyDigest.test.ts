import { describe, it, expect } from 'vitest';
import { buildDailyDigest, digestFlags, formatDailyDigest } from '../../src/lib/dailyDigest';
import { VAULT_BASELINE_RAW_PULP_KG, VAULT_BASELINE_SACHETS } from '../../src/constants';
import { QualityGrade, type HarvesterRecord, type OutboundConsignment, type ProcessingBatch } from '../../src/types';

const harvest = (overrides: Partial<HarvesterRecord>): HarvesterRecord => ({
  harvester_id: 'H-1', harvester_name: 'Test Harvester', region: 'Mt Darwin', raw_weight_kg: 100,
  quality_grade: QualityGrade.A, payout_amount_usd: 10.5, idempotent_uuid: 'u-h1',
  offline_created_at: '2026-12-11T08:00:00.000Z', is_synced: true, ...overrides,
});

const batch = (overrides: Partial<ProcessingBatch>): ProcessingBatch => ({
  batch_id: 'B-1', raw_weight_kg: 10, total_175ml_sachets_produced: 100, date_processed: '2026-12-11',
  idempotent_uuid: 'u-b1', offline_created_at: '2026-12-11T09:00:00.000Z', is_synced: true,
  yield_ratio: 10, is_anomalous: false, waste_percentage: 0, ...overrides,
});

const consignment = (overrides: Partial<OutboundConsignment>): OutboundConsignment => ({
  consignment_id: 'C-1', hub_id: 'HUB-1', dispatcher_id: 'D-1', vendor_id: 'V-1', vendor_name: 'Vendor',
  sachets_dispatched: 100, sachets_returned_spoiled: 5, sachets_sold: 80,
  idempotent_uuid: 'u-c1', offline_created_at: '2026-12-11T10:00:00.000Z', is_synced: true, ...overrides,
});

describe('Daily owner digest', () => {
  it('summarises today and quantifies anomalous variance in units', () => {
    const digest = buildDailyDigest({
      harvests: [harvest({})],
      batches: [batch({ is_anomalous: true, yield_ratio: 6, total_175ml_sachets_produced: 60, variance_note: 'Scale battery replaced mid batch' })],
      consignments: [consignment({})],
      pendingCount: 0,
      date: '2026-12-11',
    });
    expect(digest.rawReceivedKgToday).toBe(100);
    expect(digest.batchesToday).toBe(1);
    expect(digest.sachetsProducedToday).toBe(60);
    expect(digest.anomalousBatches[0]).toMatchObject({ batchId: 'B-1', expected: 100, varianceUnits: 40 });
    expect(digest.totalVarianceUnits).toBe(40);
    expect(digest.vendorStockUnits).toBe(15);
    expect(digest.rawBalanceKg).toBe(VAULT_BASELINE_RAW_PULP_KG + 90);
    expect(digest.sachetBalance).toBe(VAULT_BASELINE_SACHETS + 60 - 100);
  });

  it('flags negative raw balance instead of clamping it away', () => {
    const digest = buildDailyDigest({
      harvests: [],
      batches: [batch({ raw_weight_kg: VAULT_BASELINE_RAW_PULP_KG + 50, total_175ml_sachets_produced: 5000 })],
      consignments: [],
      pendingCount: 2,
      date: '2026-12-11',
    });
    expect(digest.rawBalanceKg).toBe(-50);
    const flags = digestFlags(digest);
    expect(flags.some(f => f.includes('negative'))).toBe(true);
    expect(flags.some(f => f.includes('waiting to sync'))).toBe(true);
  });

  it('flags consignments that sold more than were dispatched and anomalous batches without a reason', () => {
    const digest = buildDailyDigest({
      harvests: [],
      batches: [batch({ is_anomalous: true, total_175ml_sachets_produced: 50 })],
      consignments: [consignment({ sachets_sold: 90, sachets_returned_spoiled: 20 })],
      pendingCount: 0,
      date: '2026-12-11',
    });
    expect(digest.impossibleConsignments).toEqual(['C-1']);
    const flags = digestFlags(digest);
    expect(flags.some(f => f.includes('more sold and returned'))).toBe(true);
    expect(flags.some(f => f.includes('no recorded reason'))).toBe(true);
  });

  it('counts 50 kg bags and flags intake weight that differs by more than 5 percent', () => {
    const digest = buildDailyDigest({
      harvests: [
        harvest({ raw_weight_kg: 200, bag_count: 4, payout_amount_usd: 300 }),
        harvest({ idempotent_uuid: 'u-h2', raw_weight_kg: 170, bag_count: 4, payout_amount_usd: 255 }),
      ],
      batches: [],
      consignments: [],
      pendingCount: 0,
      date: '2026-12-11',
    });
    expect(digest.bagsReceivedToday).toBe(8);
    expect(digest.bagsReceivedTotal).toBe(8);
    expect(digest.bagVarianceRecords).toHaveLength(1);
    expect(digest.bagVarianceRecords[0]).toMatchObject({ bags: 4, expectedKg: 200, actualKg: 170, varianceKg: -30 });
    expect(digestFlags(digest).some(f => f.includes('50 kg bag count'))).toBe(true);
    expect(formatDailyDigest(digest, { canSeePayout: true, canSeeYield: true })).toContain('8 bags in total');
  });

  it('hides payout and yield lines from roles that cannot read those fields', () => {
    const digest = buildDailyDigest({
      harvests: [harvest({})],
      batches: [batch({ is_anomalous: true, total_175ml_sachets_produced: 60 })],
      consignments: [],
      pendingCount: 0,
      date: '2026-12-11',
    });
    const restricted = formatDailyDigest(digest, { canSeePayout: false, canSeeYield: false });
    expect(restricted).not.toContain('payouts');
    expect(restricted).not.toContain('variance 40');
    const owner = formatDailyDigest(digest, { canSeePayout: true, canSeeYield: true });
    expect(owner).toContain('payouts recorded total');
    expect(owner).toContain('variance 40 units');
  });
});
