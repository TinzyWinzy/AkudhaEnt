export interface ShopProductRef {
  id: string;
  name: string;
  size: string;
  priceUsd: number;
}

import { apiFetch } from './api';

export interface CartItem extends ShopProductRef {
  qty: number;
}

export interface WebsiteOrderPayload {
  items: Array<{ name: string; size: string; qty: number; priceUsd: number }>;
}

export function cartTotalUsd(items: CartItem[]): number {
  return Math.round(items.reduce((sum, item) => sum + (item.priceUsd ?? 0) * item.qty, 0) * 100) / 100;
}

export function buildOrderPayload(items: CartItem[]): WebsiteOrderPayload {
  return { items: items.map(item => ({ name: item.name, size: item.size, qty: item.qty, priceUsd: item.priceUsd ?? 0 })) };
}

const PENDING_ORDERS_KEY = 'akudha-pending-website-orders';

function loadPendingOrders(): WebsiteOrderPayload[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(PENDING_ORDERS_KEY) || '[]') as WebsiteOrderPayload[];
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

function savePendingOrders(payloads: WebsiteOrderPayload[]) {
  try { localStorage.setItem(PENDING_ORDERS_KEY, JSON.stringify(payloads.slice(-20))); } catch { /* in memory cart still works */ }
}

export async function createWebsiteOrder(items: CartItem[]): Promise<{ id: string; orderRef: string; totalAmountUsd: number }> {
  const response = await apiFetch('/api/orders', { method: 'POST', body: JSON.stringify(buildOrderPayload(items)) });
  if (!response.ok) throw new Error(await response.text().then(text => { try { return (JSON.parse(text) as { error?: string }).error ?? 'Order could not be saved'; } catch { return 'Order could not be saved'; } }));
  const result = await response.json() as { id: string; orderRef: string; totalAmountUsd?: number };
  if (!result.id || !result.orderRef) throw new Error('Order could not be saved');
  return { id: result.id, orderRef: result.orderRef, totalAmountUsd: result.totalAmountUsd ?? cartTotalUsd(items) };
}

export async function createOrderPaymentLink(orderId: string): Promise<string> {
  const response = await apiFetch(`/api/orders/${orderId}/payment-link`, { method: 'POST', body: JSON.stringify({ returnUrl: window.location.origin }) });
  if (!response.ok) throw new Error(await response.text().then(text => { try { return (JSON.parse(text) as { error?: string }).error ?? 'Payment link could not be created'; } catch { return 'Payment link could not be created'; } }));
  const result = await response.json() as { checkoutUrl: string };
  if (!result.checkoutUrl) throw new Error('Payment link could not be created');
  return result.checkoutUrl;
}

export async function saveWebsiteOrder(items: CartItem[]): Promise<{ orderRef?: string; id?: string; queued: boolean }> {
  try {
    const created = await createWebsiteOrder(items);
    return { orderRef: created.orderRef, id: created.id, queued: false };
  } catch {
    savePendingOrders([...loadPendingOrders(), buildOrderPayload(items)]);
    return { queued: true };
  }
}

export async function drainPendingWebsiteOrders(): Promise<number> {
  const pending = loadPendingOrders();
  if (pending.length === 0) return 0;
  const remaining: WebsiteOrderPayload[] = [];
  let sent = 0;
  for (const payload of pending) {
    try {
      const response = await apiFetch('/api/orders', { method: 'POST', body: JSON.stringify(payload) });
      if (!response.ok) throw new Error('order save failed');
      sent += 1;
    } catch { remaining.push(payload); }
  }
  savePendingOrders(remaining);
  return sent;
}

export const AKUDHA_WHATSAPP_NUMBER = '263773662537';

export function buildWhatsAppOrderUrl(items: CartItem[]): string {
  const totalUnits = items.reduce((sum, item) => sum + item.qty, 0);
  const totalUsd = cartTotalUsd(items);
  const lines = [
    'Hi Akudha, I would like to order',
    ...items.map(item => `- ${item.name} (${item.size}) x ${item.qty} at $${(item.priceUsd ?? 0).toFixed(2)} = $${(((item.priceUsd ?? 0) * item.qty)).toFixed(2)}`),
    `Total units ${totalUnits} and total $${totalUsd.toFixed(2)}. Please confirm delivery. Thank you.`,
  ];
  return `https://wa.me/${AKUDHA_WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function addToCartItems(items: CartItem[], product: ShopProductRef): CartItem[] {
  const existing = items.find(item => item.id === product.id);
  if (!existing) return [...items, { ...product, qty: 1 }];
  return items.map(item => item.id === product.id ? { ...item, qty: item.qty + 1 } : item);
}

export function setCartItemQty(items: CartItem[], id: string, qty: number): CartItem[] {
  if (qty <= 0) return items.filter(item => item.id !== id);
  return items.map(item => item.id === id ? { ...item, qty } : item);
}
