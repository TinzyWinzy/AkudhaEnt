import { describe, it, expect } from 'vitest';
import { addToCartItems, buildWhatsAppOrderUrl, setCartItemQty } from '../../src/lib/shop';

describe('Shop cart', () => {
  it('adds items and increments quantity for the same product', () => {
    const baobab = { id: 'baobab-oil', name: 'Baobab Oil', size: '100 ml' };
    let cart = addToCartItems([], baobab);
    cart = addToCartItems(cart, baobab);
    expect(cart).toEqual([{ ...baobab, qty: 2 }]);
  });

  it('removes an item when quantity reaches zero', () => {
    const cart = [{ id: 'baobab-oil', name: 'Baobab Oil', size: '100 ml', qty: 1 }];
    expect(setCartItemQty(cart, 'baobab-oil', 0)).toEqual([]);
  });

  it('builds a WhatsApp order link with items and total units', () => {
    const url = buildWhatsAppOrderUrl([
      { id: 'baobab-oil', name: 'Baobab Oil', size: '100 ml', qty: 2 },
      { id: 'mafura-butter', name: 'Mafura Butter', size: '250 g', qty: 1 },
    ]);
    expect(url.startsWith('https://wa.me/263773662537?text=')).toBe(true);
    const text = decodeURIComponent(url.split('?text=')[1]);
    expect(text).toContain('Baobab Oil (100 ml) x 2');
    expect(text).toContain('Mafura Butter (250 g) x 1');
    expect(text).toContain('Total units 3');
  });
});
