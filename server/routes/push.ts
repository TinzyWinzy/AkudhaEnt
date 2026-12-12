import { Router, type Response } from 'express';
import { z } from 'zod';
import { PushSubscriptionModel } from '../models/index.js';
import { pushConfigured, sendPushToUser, vapidPublicKey } from '../lib/push.js';
import { validateBody } from '../lib/validation.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

const subscribeSchema = z.object({
  endpoint: z.string().url().max(2000),
  expirationTime: z.number().nullable().optional(),
  keys: z.object({
    p256dh: z.string().min(1).max(500),
    auth: z.string().min(1).max(500),
  }).strict(),
}).strict();

router.get('/vapid-public-key', (_req: AuthenticatedRequest, res: Response) => {
  res.json({ publicKey: vapidPublicKey(), configured: pushConfigured() });
});

router.post('/subscribe', validateBody(subscribeSchema), async (req: AuthenticatedRequest, res: Response) => {
  const body = subscribeSchema.parse(req.body);
  if (!PushSubscriptionModel.db?.readyState) { res.status(503).json({ error: 'Database unavailable. Push subscription was not saved.' }); return; }
  await PushSubscriptionModel.findOneAndUpdate(
    { endpoint: body.endpoint },
    { $set: { organizationId: req.user!.organizationId, actorId: req.user!.sub, endpoint: body.endpoint, keys: body.keys } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  res.status(201).json({ ok: true, configured: pushConfigured() });
});

router.post('/unsubscribe', validateBody(z.object({ endpoint: z.string().url().max(2000) }).strict()), async (req: AuthenticatedRequest, res: Response) => {
  const body = req.body as { endpoint: string };
  if (PushSubscriptionModel.db?.readyState) await PushSubscriptionModel.deleteOne({ endpoint: body.endpoint, organizationId: req.user!.organizationId });
  res.json({ ok: true });
});

router.post('/test', async (req: AuthenticatedRequest, res: Response) => {
  const result = await sendPushToUser(req.user!.organizationId, req.user!.sub, {
    title: 'Akudha notifications are working',
    body: 'This is a test push notification.',
    url: '/app',
    tag: 'akudha-test',
    kind: 'test',
  });
  res.json({ ok: true, configured: pushConfigured(), result });
});

export default router;
