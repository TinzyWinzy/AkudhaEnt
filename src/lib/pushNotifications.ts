import { apiFetch, readApiError } from './api';

function base64UrlToUint8Array(value: string): Uint8Array {
  const padding = '='.repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  return Uint8Array.from(raw, character => character.charCodeAt(0));
}

export function pushSupportStatus(): { supported: boolean; permission: NotificationPermission | 'unsupported'; secure: boolean } {
  const supported = typeof navigator !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  return { supported, permission: supported ? Notification.permission : 'unsupported', secure: typeof window !== 'undefined' ? window.isSecureContext : false };
}

export async function enablePushNotifications(): Promise<void> {
  const support = pushSupportStatus();
  if (!support.supported) throw Error('This browser does not support push notifications. On iPhone, install Akudha to your home screen first.');
  if (!support.secure) throw Error('Push notifications need a secure HTTPS connection.');

  const keyResponse = await apiFetch('/api/push/vapid-public-key');
  if (!keyResponse.ok) throw Error(await readApiError(keyResponse));
  const { publicKey, configured } = await keyResponse.json() as { publicKey: string; configured: boolean };
  if (!configured || !publicKey) throw Error('Push notifications are not configured on the server yet.');

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw Error('Notification permission was not granted.');

  if (!navigator.serviceWorker.controller) {
    await navigator.serviceWorker.register('/sw.js');
  }
  const registration = await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  const subscription = existing ?? await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: base64UrlToUint8Array(publicKey) as BufferSource,
  });
  const response = await apiFetch('/api/push/subscribe', { method: 'POST', body: JSON.stringify(subscription.toJSON()) });
  if (!response.ok) throw Error(await readApiError(response));
  localStorage.setItem('akudha-push-enabled', '1');
}

export async function disablePushNotifications(): Promise<void> {
  const registration = await navigator.serviceWorker?.ready;
  const subscription = await registration?.pushManager.getSubscription();
  if (subscription) {
    await apiFetch('/api/push/unsubscribe', { method: 'POST', body: JSON.stringify({ endpoint: subscription.endpoint }) }).catch(() => undefined);
    await subscription.unsubscribe();
  }
  localStorage.removeItem('akudha-push-enabled');
}

export async function sendTestPushNotification(): Promise<string> {
  const response = await apiFetch('/api/push/test', { method: 'POST' });
  if (!response.ok) throw Error(await readApiError(response));
  const result = await response.json() as { result?: { sent?: number; failed?: number }; configured?: boolean };
  return `Test push requested. Sent ${result.result?.sent ?? 0}, failed ${result.result?.failed ?? 0}.`;
}
