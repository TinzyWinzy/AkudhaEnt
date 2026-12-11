import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

// Visual proof for the Release 5 journeys. Starts a preview of the current
// production build, stubs the API, signs in, and captures the landing page,
// sign in overlay, operations home and inventory at phone and desktop sizes.
// Run npm run build first, then npm run screenshots.
const PORT = 3101;
const BASE = `http://localhost:${PORT}`;
const OUT = 'test-results/10x';
mkdirSync(OUT, { recursive: true });

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], {
  stdio: 'ignore',
  shell: true,
});

async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(BASE);
      if (response.ok) return;
    } catch {
      // Preview server is still starting.
    }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  throw new Error('Preview server did not start.');
}

const user = {
  id: 'u1', organizationId: 'akudha', staffId: 'AKU-ADMIN', email: 'admin@akudha.test',
  name: 'Admin', role: 'super_admin', region: '', hubId: '',
};

let browser;
try {
  await waitForServer();
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  let loggedIn = false;
  await context.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/me') {
      return route.fulfill({
        status: loggedIn ? 200 : 401,
        contentType: 'application/json',
        body: JSON.stringify(loggedIn ? { user } : { error: 'Not signed in' }),
      });
    }
    if (path === '/api/auth/login') {
      loggedIn = true;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user }) });
    }
    if (path === '/api/inventory/snapshot') {
      const seed = {
        version: 1, batches: [], movements: [],
        products: [['Baobab Oil', '100 ml', 'AKU-BAO-100'], ['Kalahari Melon Oil', '100 ml', 'AKU-KAL-100'], ['Mongongo Oil', '100 ml', 'AKU-MON-100'], ['Mafura Butter', '250 g', 'AKU-MAF-250']]
          .map(([name, variant, sku]) => ({ id: sku, name, variant, sku, gtin: '', price: 0, cost: 0, reorder: 0 })),
      };
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ catalogue: seed }) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, data: [], items: [], catalogue: null }) });
  });
  const page = await context.newPage();

  await page.goto(BASE);
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.screenshot({ path: `${OUT}/landing-1440.png` });

  await page.getByRole('button', { name: 'Staff sign in' }).first().click();
  await page.getByPlaceholder('AKU-ADMIN').fill('AKU-ADMIN');
  await page.locator('label:has-text("Six-digit PIN") input').fill('208785');
  await page.getByRole('button', { name: /Sign in securely/i }).click();
  await page.waitForURL(/\/app/);
  await page.getByRole('heading', { name: /Good day/i }).waitFor();
  await page.screenshot({ path: `${OUT}/operations-home-1440.png` });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/`);
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.screenshot({ path: `${OUT}/landing-390.png` });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${BASE}/app/inventory`);
  await page.getByRole('heading', { name: /Products & inventory/i }).waitFor();
  await page.screenshot({ path: `${OUT}/inventory-1440.png` });

  console.log(`Screenshots written to ${OUT}`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
