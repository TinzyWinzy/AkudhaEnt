import { expect, type Page, type Route } from '@playwright/test';

export const TEST_PIN = '208785';

export interface StubUser {
  id: string;
  organizationId: string;
  staffId: string;
  email: string;
  name: string;
  role: string;
  region: string;
  hubId: string;
}

export const ADMIN_USER: StubUser = {
  id: 'u1', organizationId: 'akudha', staffId: 'AKU-ADMIN', email: 'admin@akudha.test',
  name: 'Admin', role: 'super_admin', region: '', hubId: '',
};

export const FIELD_USER: StubUser = {
  id: 'u2', organizationId: 'akudha', staffId: 'AKU-FIELD', email: 'field@akudha.test',
  name: 'Field Coordinator', role: 'field_coordinator', region: 'Chimanimani', hubId: '',
};

const SEED_CATALOGUE = {
  version: 1,
  batches: [],
  movements: [],
  products: [
    ['Baobab Oil', '100 ml', 'AKU-BAO-100'],
    ['Kalahari Melon Oil', '100 ml', 'AKU-KAL-100'],
    ['Mongongo Oil', '100 ml', 'AKU-MON-100'],
    ['Mafura Butter', '250 g', 'AKU-MAF-250'],
  ].map(([name, variant, sku]) => ({ id: sku, name, variant, sku, gtin: '', price: 0, cost: 0, reorder: 0 })),
};

export async function stubApiWithUser(page: Page, user: StubUser, options: { meDelayMs?: number } = {}) {
  let loggedIn = false;
  let serverCatalogue: unknown = SEED_CATALOGUE;
  await page.route('**/api/**', async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/me' && options.meDelayMs) {
      await new Promise(resolve => setTimeout(resolve, options.meDelayMs));
    }
    if (path === '/api/auth/me') {
      return route.fulfill({
        status: loggedIn ? 200 : 401,
        contentType: 'application/json',
        body: JSON.stringify(loggedIn ? { user } : { error: 'Not signed in' }),
      });
    }
    if (path === '/api/auth/login') {
      const body = route.request().postDataJSON();
      if (body && body.staffId === user.staffId && body.pin === TEST_PIN) {
        loggedIn = true;
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user }) });
      }
      return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'Invalid credentials' }) });
    }
    if (path === '/api/inventory/sync' && route.request().method() === 'POST') {
      const body = route.request().postDataJSON();
      if (body && typeof body === 'object' && 'catalogue' in body) serverCatalogue = body.catalogue;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, catalogue: serverCatalogue }) });
    }
    if (path === '/api/orders' && route.request().method() === 'POST') {
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ ok: true, id: 'order-1', orderRef: 'AK-TEST123', totalAmountUsd: 10 }) });
    }
    if (path === '/api/orders/order-1/payment-link') {
      return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Card payments are being set up. Please order on WhatsApp.', configured: false }) });
    }
    if (/^\/api\/orders\/[^/]+\/status$/.test(path)) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ orderRef: 'AK-TEST123', status: 'new', totalUnits: 2, totalAmountUsd: 10 }) });
    }
    if (path === '/api/inventory/snapshot') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ catalogue: serverCatalogue }) });
    }
    if (path.startsWith('/api/')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, data: [], items: [], catalogue: serverCatalogue }) });
    }
    return route.continue();
  });
}

export async function loginViaUi(page: Page, staffId: string) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Staff sign in' }).first().click();
  await page.getByPlaceholder('AKU-ADMIN').fill(staffId);
  await page.locator('label:has-text("Six-digit PIN") input').fill(TEST_PIN);
  await page.getByRole('button', { name: /Sign in securely/i }).click();
  await expect(page).toHaveURL(/\/app/);
}
