import { Router, type Request, type Response } from 'express';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { WebsiteOrderModel } from '../models/index.js';
import { linkwaCheckPaymentStatus, linkwaConfigured, linkwaStatusToGatewayStatus, LinkwaError } from '../lib/linkwa.js';
import { settleWebsiteOrderPaid } from './orders.js';

const router = Router();

function recordField(body: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = body[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number') return String(value);
  }
  return '';
}

router.post('/', async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const rawBody = (req as typeof req & { rawBody?: Buffer }).rawBody?.toString('utf8') ?? JSON.stringify(body);
  const secret = process.env.LINKWA_WEBHOOK_SECRET ?? '';
  const isProd = process.env.NODE_ENV === 'production' || !!process.env.VERCEL;
  if (isProd && !secret) { res.status(500).json({ error: 'Webhook secret not configured' }); return; }
  if (secret) {
    const signature = req.header('x-linkwa-signature') ?? '';
    if (!signature) { res.status(401).json({ error: 'Missing signature' }); return; }
    const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
    const expectedBuffer = Buffer.from(expected);
    const signatureBuffer = Buffer.from(signature);
    if (expectedBuffer.length !== signatureBuffer.length || !timingSafeEqual(expectedBuffer, signatureBuffer)) {
      res.status(401).json({ error: 'Invalid signature' });
      return;
    }
  }

  if (!WebsiteOrderModel.db?.readyState) { res.status(503).json({ error: 'Database unavailable' }); return; }

  const isGrowthCompleted = recordField(body, 'event') === 'payment.completed';
  const eventId = recordField(body, 'reference', 'receipt_id', 'event_id', 'id');
  if (!eventId) { res.status(400).json({ error: 'Missing event id' }); return; }

  const externalLinkId = recordField(body, 'external_payment_link_id', 'externalPaymentLinkId');
  const shortUrl = recordField(body, 'short_url', 'shortUrl');
  const paymentReference = recordField(body, 'payment_reference', 'paymentReference', 'reference', 'receipt_id');
  const linkName = recordField(body, 'payment_link_name', 'paymentLinkName');
  const orderRefFromName = linkName.match(/AK-[A-Z0-9]{8}/i)?.[0]?.toUpperCase() ?? '';

  let order = null as Awaited<ReturnType<typeof WebsiteOrderModel.findOne>>;
  if (externalLinkId) order = await WebsiteOrderModel.findOne({ paymentLinkId: externalLinkId, organizationId: 'akudha' });
  if (!order && shortUrl) order = await WebsiteOrderModel.findOne({ paymentShortUrl: shortUrl.split('/').pop(), organizationId: 'akudha' });
  if (!order && paymentReference) order = await WebsiteOrderModel.findOne({ $or: [{ paymentReference }, { _id: paymentReference }] }).catch(() => null);
  if (!order && orderRefFromName) order = await WebsiteOrderModel.findOne({ orderRef: orderRefFromName, organizationId: 'akudha' });

  if (!order) {
    console.warn('[LINKWA-WEBHOOK] Unmatched payment event parked in logs', { eventId, externalLinkId });
    res.json({ status: 'unmatched', stored: true });
    return;
  }
  if (order.webhookEventIds?.includes(eventId) || order.paymentReference === eventId && order.status === 'paid') {
    res.json({ status: 'already processed' });
    return;
  }

  const amount = Number(body.amount ?? 0);
  if (amount > 0 && order.totalAmountUsd !== undefined && Math.abs(amount - order.totalAmountUsd) > 0.01) {
    console.warn('[LINKWA-WEBHOOK] Amount mismatch', { eventId, expected: order.totalAmountUsd, received: amount });
    res.json({ status: 'amount mismatch' });
    return;
  }

  let paid = false;
  let paidAt: string | null = typeof body.payment_date_time === 'string' ? body.payment_date_time : null;
  if (shortUrl && paymentReference && linkwaConfigured()) {
    try {
      const authoritative = await linkwaCheckPaymentStatus(shortUrl, paymentReference);
      paid = authoritative.status === 'PAID';
      paidAt = authoritative.paymentDateTime ?? paidAt;
    } catch (error) {
      if (error instanceof LinkwaError && error.status === 429) { res.status(429).json({ error: 'rate limited', retryAfter: error.retryAfter }); return; }
      console.error('[LINKWA-WEBHOOK] Status recheck failed', (error as Error).message);
      res.status(502).json({ error: 'Payment status could not be verified' });
      return;
    }
  } else if (isGrowthCompleted) {
    paid = true;
  } else {
    paid = linkwaStatusToGatewayStatus(recordField(body, 'status', 'payment_status')) === 'PAID';
  }

  if (paid) {
    await settleWebsiteOrderPaid(order._id, paymentReference || eventId, paidAt, eventId);
  } else {
    order.webhookEventIds = [...(order.webhookEventIds ?? []), eventId];
    order.paymentStatus = linkwaStatusToGatewayStatus(recordField(body, 'status', 'payment_status'));
    await order.save();
  }
  res.json({ status: 'ok' });
});

export default router;
