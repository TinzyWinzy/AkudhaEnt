import { describe, it, expect } from 'vitest';
import { addToCartItems, buildOrderPayload, buildWhatsAppOrderUrl, cartTotalUsd, setCartItemQty } from '../../src/lib/shop';

describe('Shop cart', () => {
  it('adds items and increments quantity for the same product', () => {
    const baobab = { id: 'baobab-oil', name: 'Baobab Oil', size: '100 ml', priceUsd: 5 };
    let cart = addToCartItems([], baobab);
    cart = addToCartItems(cart, baobab);
    expect(cart).toEqual([{ ...baobab, qty: 2 }]);
  });

  it('removes an item when quantity reaches zero', () => {
    const cart = [{ id: 'baobab-oil', name: 'Baobab Oil', size: '100 ml', priceUsd: 5, qty: 1 }];
    expect(setCartItemQty(cart, 'baobab-oil', 0)).toEqual([]);
  });

  it('builds a WhatsApp order link with items, prices and total units', () => {
    const items = [
      { id: 'baobab-oil', name: 'Baobab Oil', size: '100 ml', priceUsd: 5, qty: 2 },
      { id: 'mafura-butter', name: 'Mafura Butter', size: '50 g', priceUsd: 3, qty: 1 },
    ];
    const url = buildWhatsAppOrderUrl(items);
    expect(url.startsWith('https://wa.me/263773662537?text=')).toBe(true);
    const text = decodeURIComponent(url.split('?text=')[1]);
    expect(text).toContain('Baobab Oil (100 ml) x 2 at $5.00 = $10.00');
    expect(text).toContain('Mafura Butter (50 g) x 1');
    expect(text).toContain('Total units 3 and total $13.00');
    expect(cartTotalUsd(items)).toBe(13);
    expect(buildOrderPayload(items).items[0]).toMatchObject({ name: 'Baobab Oil', priceUsd: 5, qty: 2 });
  });
});
