import { Router, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { WebsiteOrderModel } from '../models/index.js';
import { websiteOrderPayloadSchema } from '../lib/schemas.js';
import { sendPushToOrganization } from '../lib/push.js';
import { validateBody } from '../lib/validation.js';
import { authenticate, requireRole, type AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

const publicOrderLimiter = rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many orders. Please wait a minute and try again.' } });

router.post('/', publicOrderLimiter, validateBody(websiteOrderPayloadSchema), async (req: AuthenticatedRequest, res: Response) => {
  const body = websiteOrderPayloadSchema.parse(req.body);
  if (!WebsiteOrderModel.db?.readyState) { res.status(503).json({ error: 'Order book unavailable. Please order on WhatsApp.' }); return; }
  const totalUnits = body.items.reduce((sum, item) => sum + item.qty, 0);
  const totalAmountUsd = Math.round(body.items.reduce((sum, item) => sum + (item.priceUsd ?? 0) * item.qty, 0) * 100) / 100;
  const orderRef = `AK-${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 1296).toString(36).toUpperCase().padStart(2, '0')}`;
  try {
    const order = await WebsiteOrderModel.create({
      organizationId: 'akudha',
      orderRef,
      items: body.items,
      totalUnits,
      totalAmountUsd,
      customerNote: body.customerNote || undefined,
      source: 'website-cart',
      status: 'new',
    });
    void sendPushToOrganization('akudha', {
      title: 'New website order',
      body: `${orderRef} for ${totalUnits} units totalling $${totalAmountUsd.toFixed(2)}. ${body.items.map(item => `${item.name} x ${item.qty}`).join(', ')}. Open Operations to fulfil it.`,
      url: '/app/operations',
      tag: `website-order-${orderRef}`,
      kind: 'website-order',
    }).catch(error => console.error('[PUSH] Order notification failed', (error as Error).message));
    res.status(201).json({ ok: true, orderRef, id: order._id, totalUnits, totalAmountUsd });
  } catch (error) {
    console.error('[ORDERS]', error);
    res.status(500).json({ error: 'Order could not be saved. Please order on WhatsApp.' });
  }
});

router.get('/', authenticate, requireRole('super_admin', 'processing_admin'), async (_req: AuthenticatedRequest, res: Response) => {
  if (!WebsiteOrderModel.db?.readyState) { res.status(503).json({ error: 'Database unavailable' }); return; }
  const orders = await WebsiteOrderModel.find({ organizationId: 'akudha' }).sort({ createdAt: -1 }).limit(100).lean();
  res.json({ data: orders });
});

router.post('/:id/fulfill', authenticate, requireRole('super_admin', 'processing_admin'), async (req: AuthenticatedRequest, res: Response) => {
  if (!WebsiteOrderModel.db?.readyState) { res.status(503).json({ error: 'Database unavailable' }); return; }
  const order = await WebsiteOrderModel.findOneAndUpdate(
    { _id: req.params.id, organizationId: 'akudha' },
    { $set: { status: 'fulfilled', fulfilledBy: req.user!.staffId, fulfilledAt: new Date() } },
    { new: true },
  );
  if (!order) { res.status(404).json({ error: 'Order not found' }); return; }
  res.json({ data: order });
});

export default router;
