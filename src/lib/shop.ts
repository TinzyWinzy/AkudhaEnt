export interface ShopProductRef {
  id: string;
  name: string;
  size: string;
}

export interface CartItem extends ShopProductRef {
  qty: number;
}

export const AKUDHA_WHATSAPP_NUMBER = '263773662537';

export function buildWhatsAppOrderUrl(items: CartItem[]): string {
  const totalUnits = items.reduce((sum, item) => sum + item.qty, 0);
  const lines = [
    'Hi Akudha, I would like to order',
    ...items.map(item => `- ${item.name} (${item.size}) x ${item.qty}`),
    `Total units ${totalUnits}. Please confirm price and delivery. Thank you.`,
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
