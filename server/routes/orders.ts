import { Router, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { WebsiteOrderModel } from '../models/index.js';
import { websiteOrderPayloadSchema } from '../lib/schemas.js';
import { sendPushToOrganization } from '../lib/push.js';
import { validateBody } from '../lib/validation.js';
import { authenticate, requireRole, type AuthenticatedRequest } from '../middleware/auth.js';
import { linkwaCheckPaymentStatus, linkwaConfigured, linkwaCreatePaymentLink, LinkwaError } from '../lib/linkwa.js';

export async function settleWebsiteOrderPaid(orderId: unknown, paymentReference: string, paidAt?: string | null, eventId?: string): Promise<boolean> {
  const order = await WebsiteOrderModel.findById(orderId);
  if (!order) return false;
  if (eventId && !order.webhookEventIds?.includes(eventId)) order.webhookEventIds = [...(order.webhookEventIds ?? []), eventId];
  if (order.status === 'paid') { await order.save(); return false; }
  order.paidAt = paidAt ? new Date(paidAt) : new Date();
  order.paymentReference = paymentReference || order.paymentReference;
  order.paymentStatus = 'PAID';
  if (order.status !== 'fulfilled') order.status = 'paid';
  await order.save();
  void sendPushToOrganization(order.organizationId, {
    title: 'Website order paid',
    body: `${order.orderRef} paid $${(order.totalAmountUsd ?? 0).toFixed(2)} for ${order.totalUnits} units. Open Operations to fulfil it.`,
    url: '/app/operations',
    tag: `paid-${order.orderRef}`,
    kind: 'order-paid',
  }).catch(error => console.error('[PUSH] Paid notice failed', (error as Error).message));
  return true;
}

const router = Router();

const publicOrderLimiter = rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many orders. Please wait a minute and try again.' } });

router.post('/', publicOrderLimiter, validateBody(websiteOrderPayloadSchema), async (req: AuthenticatedRequest, res: Response) => {
  const body = websiteOrderPayloadSchema.parse(req.body);
  if (!WebsiteOrderModel.db?.readyState) { res.status(503).json({ error: 'Order book unavailable. Please order on WhatsApp.' }); return; }
  const totalUnits = body.items.reduce((sum, item) => sum + item.qty, 0);
  const totalAmountUsd = Math.round(body.items.reduce((sum, item) => sum + (item.priceUsd ?? 0) * item.qty, 0) * 100) / 100;
  const { randomBytes } = await import('node:crypto');
  const orderRef = `AK-${randomBytes(4).toString('hex').toUpperCase()}`;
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

const paymentLinkLimiter = rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many payment attempts. Please wait a minute.' } });

router.post('/:id/payment-link', publicOrderLimiter, paymentLinkLimiter, async (req: AuthenticatedRequest, res: Response) => {
  if (!WebsiteOrderModel.db?.readyState) { res.status(503).json({ error: 'Order book unavailable' }); return; }
  if (!linkwaConfigured()) { res.status(503).json({ error: 'Card payments are being set up. Please order on WhatsApp.', configured: false }); return; }
  const order = await WebsiteOrderModel.findOne({ _id: req.params.id, organizationId: 'akudha' });
  if (!order) { res.status(404).json({ error: 'Order not found' }); return; }
  if (order.status === 'paid') { res.status(409).json({ error: 'Order already paid' }); return; }
  if (order.paymentCheckoutUrl && order.paymentLinkId) {
    res.json({ checkoutUrl: order.paymentCheckoutUrl, orderRef: order.orderRef, reused: true });
    return;
  }
  const body = (req.body ?? {}) as { returnUrl?: string };
  const origin = typeof body.returnUrl === 'string' && /^https?:\/\//.test(body.returnUrl) ? body.returnUrl.split('?')[0] : 'https://akudhaent.nexusagronomics.co.zw';
  const returnUrl = `${origin}?order=${order.orderRef}`;
  try {
    const amountMinor = Math.round((order.totalAmountUsd ?? 0) * 100);
    const link = await linkwaCreatePaymentLink({
      amountMinor,
      currencyCode: 'USD',
      paymentLinkName: `Akudha order ${order.orderRef}`,
      description: order.items.map(item => `${item.name} (${item.size}) x ${item.qty}`).join(', '),
      returnUrl,
    });
    order.paymentLinkId = link.externalPaymentLinkId;
    order.paymentCheckoutUrl = link.checkoutUrl;
    order.paymentShortUrl = link.checkoutUrl.split('/').pop() ?? undefined;
    order.paymentStatus = 'PENDING';
    await order.save();
    res.status(201).json({ checkoutUrl: link.checkoutUrl, qrCode: link.qrCode, orderRef: order.orderRef });
  } catch (error) {
    if (error instanceof LinkwaError) { res.status(error.status === 429 ? 429 : 502).json({ error: `Payment link could not be created. ${error.message}` }); return; }
    throw error;
  }
});

router.get('/:orderRef/status', async (req: AuthenticatedRequest, res: Response) => {
  if (!WebsiteOrderModel.db?.readyState) { res.status(503).json({ error: 'Order book unavailable' }); return; }
  let order = await WebsiteOrderModel.findOne({ orderRef: req.params.orderRef, organizationId: 'akudha' });
  if (!order) { res.status(404).json({ error: 'Order not found' }); return; }
  if (order.status === 'new' && order.paymentShortUrl && order.paymentLinkId && linkwaConfigured()) {
    try {
      const paymentStatus = await linkwaCheckPaymentStatus(order.paymentShortUrl, order.paymentLinkId);
      if (paymentStatus.status === 'PAID') await settleWebsiteOrderPaid(order._id, paymentStatus.paymentReference, paymentStatus.paymentDateTime);
      else { order.paymentStatus = paymentStatus.status; await order.save(); }
      order = await WebsiteOrderModel.findById(order._id) ?? order;
    } catch (error) {
      if (error instanceof LinkwaError && error.status === 429) { res.status(429).json({ error: 'Payment status check is busy. Please try again shortly.' }); return; }
      console.error('[ORDERS] Status check failed', (error as Error).message);
    }
  }
  res.json({ orderRef: order.orderRef, status: order.status, totalUnits: order.totalUnits, totalAmountUsd: order.totalAmountUsd ?? 0, paidAt: order.paidAt ?? null });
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
