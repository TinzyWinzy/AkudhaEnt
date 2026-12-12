import * as webPush from 'web-push';
import { PushSubscriptionModel } from '../models/index.js';

export interface PushNotification {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  kind?: string;
}

const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY ?? '';
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY ?? '';
const VAPID_SUBJECT = process.env.VAPID_SUBJECT ?? 'mailto:akudhaenterprises@gmail.com';

export function pushConfigured(): boolean {
  return !!VAPID_PUBLIC_KEY && !!VAPID_PRIVATE_KEY;
}

if (pushConfigured()) {
  webPush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
}

export function vapidPublicKey(): string {
  return VAPID_PUBLIC_KEY;
}

export async function sendPushToOrganization(organizationId: string, notification: PushNotification): Promise<{ sent: number; failed: number }> {
  if (!pushConfigured() || !PushSubscriptionModel.db?.readyState) return { sent: 0, failed: 0 };
  const subscriptions = await PushSubscriptionModel.find({ organizationId }).lean();
  return sendToSubscriptions(subscriptions.map(subscription => ({
    endpoint: subscription.endpoint,
    keys: subscription.keys,
  })), notification);
}

export async function sendPushToUser(organizationId: string, actorId: string, notification: PushNotification): Promise<{ sent: number; failed: number }> {
  if (!pushConfigured() || !PushSubscriptionModel.db?.readyState) return { sent: 0, failed: 0 };
  const subscriptions = await PushSubscriptionModel.find({ organizationId, actorId }).lean();
  return sendToSubscriptions(subscriptions.map(subscription => ({
    endpoint: subscription.endpoint,
    keys: subscription.keys,
  })), notification);
}

async function sendToSubscriptions(subscriptions: Array<{ endpoint: string; keys: { p256dh: string; auth: string } }>, notification: PushNotification) {
  if (subscriptions.length === 0) return { sent: 0, failed: 0 };
  const payload = JSON.stringify({
    title: notification.title,
    body: notification.body,
    url: notification.url ?? '/app',
    tag: notification.tag ?? notification.kind ?? 'akudha',
    kind: notification.kind ?? 'akudha',
  });
  let sent = 0;
  let failed = 0;
  await Promise.all(subscriptions.map(async subscription => {
    try {
      await webPush.sendNotification({ endpoint: subscription.endpoint, keys: subscription.keys }, payload);
      sent += 1;
    } catch (error) {
      failed += 1;
      const statusCode = (error as { statusCode?: number }).statusCode;
      if (statusCode === 404 || statusCode === 410) {
        await PushSubscriptionModel.deleteOne({ endpoint: subscription.endpoint });
      }
      console.error('[PUSH] Notification failed', statusCode ?? (error as Error).message);
    }
  }));
  return { sent, failed };
}
