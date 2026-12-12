import { Router, type Response } from 'express';
import { syncPayloadsSchema } from '../lib/schemas.js';
import { validateBody } from '../lib/validation.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { HarvesterSourcingModel, ProcessingBatchModel, VendorDispatchModel, StockCountModel } from '../models/index.js';
import { sendPushToOrganization } from '../lib/push.js';

function notify(organizationId: string, notification: { title: string; body: string; url: string; tag: string; kind: string }) {
  void sendPushToOrganization(organizationId, notification).catch(error => console.error('[PUSH] Dispatch failed', (error as Error).message));
}

async function checkNegativeBalances(organizationId: string) {
  const [harvests, batches, dispatches] = await Promise.all([
    HarvesterSourcingModel.find({ organizationId }).select('weightKg').lean(),
    ProcessingBatchModel.find({ organizationId }).select('inputRawWeightKg outputSachetCount').lean(),
    VendorDispatchModel.find({ organizationId }).select('sachetsDispatched sachetsSold sachetsReturnedSpoiled').lean(),
  ]);
  const rawReceivedKg = harvests.reduce((sum, h) => sum + (h.weightKg ?? 0), 0);
  const rawUsedKg = batches.reduce((sum, b) => sum + b.inputRawWeightKg, 0);
  const sachetsProduced = batches.reduce((sum, b) => sum + b.outputSachetCount, 0);
  const sachetsDispatched = dispatches.reduce((sum, d) => sum + d.sachetsDispatched, 0);
  const rawBalanceKg = 400 + rawReceivedKg - rawUsedKg;
  const sachetBalance = 250 + sachetsProduced - sachetsDispatched;
  if (rawBalanceKg < 0) notify(organizationId, { title: 'Negative raw pulp balance', body: `Raw pulp balance is ${rawBalanceKg.toFixed(1)} kg. More was processed than received. Review intake and processing.`, url: '/app', tag: 'negative-raw-balance', kind: 'negative-balance' });
  if (sachetBalance < 0) notify(organizationId, { title: 'Negative finished stock balance', body: `Finished sachet balance is ${sachetBalance}. More was dispatched than produced. Review finished stock check in.`, url: '/app', tag: 'negative-sachet-balance', kind: 'negative-balance' });
  const vendorStockUnits = sachetsDispatched - dispatches.reduce((sum, d) => sum + d.sachetsSold, 0) - dispatches.reduce((sum, d) => sum + d.sachetsReturnedSpoiled, 0);
  if (vendorStockUnits < 0) notify(organizationId, { title: 'Vendor stock negative', body: `Vendor sold and returned totals exceed dispatched stock by ${Math.abs(vendorStockUnits)} units. Review consignments.`, url: '/app/distribution', tag: 'vendor-negative', kind: 'negative-balance' });
}

const router = Router();
type SyncType = 'HARVEST' | 'PROCESSING' | 'CONSIGNMENT' | 'STOCK_COUNT';
const allowedTypes: Record<string, SyncType[]> = {
  field_coordinator: ['HARVEST'],
  processing_admin: ['PROCESSING', 'STOCK_COUNT'],
  distribution_manager: ['CONSIGNMENT'],
  super_admin: ['HARVEST', 'PROCESSING', 'CONSIGNMENT', 'STOCK_COUNT'],
};

router.post('/', validateBody(syncPayloadsSchema), async (req: AuthenticatedRequest, res: Response) => {
  const { payloads } = syncPayloadsSchema.parse(req.body);
  if (!HarvesterSourcingModel.db?.readyState) { res.status(503).json({ error: 'Database unavailable' }); return; }
  const user = req.user!;
  const results: Array<{ uuid: string; status: 'synced' | 'duplicate' | 'error'; error?: string }> = [];
  for (const item of payloads) {
    const organizationId = user.organizationId;
    try {
      if (!allowedTypes[user.role]?.includes(item.type)) { results.push({ uuid: item.uuid, status: 'error', error: `Role cannot synchronize ${item.type.toLowerCase()} records` }); continue; }
      if (item.type === 'HARVEST' && user.role === 'field_coordinator' && item.payload.region !== user.region) { results.push({ uuid: item.uuid, status: 'error', error: 'Harvest is outside the assigned region' }); continue; }
      // Handled in the per item catch below when database operations fail.
      if (item.type === 'CONSIGNMENT' && user.role === 'distribution_manager' && item.payload.hub_id !== user.hubId) { results.push({ uuid: item.uuid, status: 'error', error: 'Consignment is outside the assigned hub' }); continue; }
      if (item.type === 'HARVEST') {
        if (await HarvesterSourcingModel.exists({ organizationId, syncId: item.uuid })) { results.push({ uuid: item.uuid, status: 'duplicate' }); continue; }
        const p = item.payload;
        await HarvesterSourcingModel.create({ organizationId, actorId: user.sub, harvesterId: p.harvester_id, name: p.harvester_name, region: p.region, phone: '', weightKg: p.raw_weight_kg, bagCount: p.bag_count, qualityGrade: p.quality_grade, payoutUsd: p.payout_amount_usd, offlineCreatedAt: p.offline_created_at, syncId: item.uuid });
        void checkNegativeBalances(organizationId).catch(error => console.error('[PUSH] Balance check failed', (error as Error).message));
      } else if (item.type === 'PROCESSING') {
        if (await ProcessingBatchModel.exists({ organizationId, syncId: item.uuid })) { results.push({ uuid: item.uuid, status: 'duplicate' }); continue; }
        const p = item.payload;
        await ProcessingBatchModel.create({ organizationId, actorId: user.sub, syncId: item.uuid, batchId: p.batch_id, inputRawWeightKg: p.raw_weight_kg, outputSachetCount: p.total_175ml_sachets_produced, processingDate: p.date_processed, operatorId: user.sub, varianceNote: p.variance_note, mixerOperator: p.mixer_operator, packedBy: p.packed_by, checkedBy: p.checked_by, checkedIntoStorage: p.checked_into_storage });
        const yieldRatio = p.total_175ml_sachets_produced / p.raw_weight_kg;
        if (yieldRatio < 8.5 || yieldRatio > 11.5) {
          notify(organizationId, { title: 'Anomalous batch recorded', body: `${p.batch_id} yield is ${yieldRatio.toFixed(1)} per kg. Reason recorded. Open Processing.`, url: '/app/processing', tag: `batch-${p.batch_id}`, kind: 'anomalous-batch' });
        }
        void checkNegativeBalances(organizationId).catch(error => console.error('[PUSH] Balance check failed', (error as Error).message));
      } else if (item.type === 'STOCK_COUNT') {
        if (await StockCountModel.exists({ organizationId, syncId: item.uuid })) { results.push({ uuid: item.uuid, status: 'duplicate' }); continue; }
        const p = item.payload;
        await StockCountModel.create({ organizationId, actorId: user.sub, syncId: item.uuid, countDate: p.count_date ? `${p.count_date}T12:00:00.000Z` : p.offline_created_at, rawCountedKg: p.raw_counted_kg, finishedCountedUnits: p.finished_counted_units, rawSystemKg: p.raw_system_kg, finishedSystemUnits: p.finished_system_units, rawVarianceKg: p.raw_variance_kg, finishedVarianceUnits: p.finished_variance_units, countedBy: p.counted_by, secondCounter: p.second_counter, flagged: p.flagged });
        if (p.flagged) notify(organizationId, { title: 'Stock count variance flagged', body: `Physical count by ${p.counted_by} differs by more than 3 percent. Review the count.`, url: '/app/processing', tag: `stock-count-${item.uuid}`, kind: 'stock-count-variance' });
      } else {
        if (await VendorDispatchModel.exists({ organizationId, syncId: item.uuid })) { results.push({ uuid: item.uuid, status: 'duplicate' }); continue; }
        const p = item.payload;
        await VendorDispatchModel.create({ organizationId, actorId: user.sub, syncId: item.uuid, dispatchId: p.consignment_id, vendorId: p.vendor_id, hubLocation: p.hub_id, sachetsDispatched: p.sachets_dispatched, sachetsReturnedSpoiled: p.sachets_returned_spoiled, sachetsSold: p.sachets_sold });
        void checkNegativeBalances(organizationId).catch(error => console.error('[PUSH] Balance check failed', (error as Error).message));
      }
      results.push({ uuid: item.uuid, status: 'synced' });
    } catch (error) {
      const issue = error as { code?: number; message?: string };
      if (issue.code === 11000) { results.push({ uuid: item.uuid, status: 'duplicate' }); continue; }
      const message = issue.message || 'Synchronization failed';
      results.push({ uuid: item.uuid, status: 'error', error: message });
      notify(organizationId, { title: 'Sync needs attention', body: `${item.type} record failed to sync. ${message.slice(0, 180)}`, url: '/app/operations', tag: `sync-failed-${item.uuid}`, kind: 'failed-sync' });
    }
  }
  res.json({ results });
});

export default router;
