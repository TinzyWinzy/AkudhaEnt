import { test, expect } from '@playwright/test';
import { ADMIN_USER, FIELD_USER, loginViaUi, stubApiWithUser } from './helpers';

async function expectNoHorizontalOverflow(page: import('@playwright/test').Page) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return { scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth };
  });
  expect(overflow.scrollWidth, `scrollWidth ${overflow.scrollWidth} exceeds clientWidth ${overflow.clientWidth}`).toBeLessThanOrEqual(overflow.clientWidth + 1);
}

test('landing hero and product range are visible without horizontal overflow', async ({ page }) => {
  await stubApiWithUser(page, ADMIN_USER);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Botanical care/i })).toBeVisible();
  await page.getByRole('link', { name: /Explore the range/i }).click();
  await expect(page.getByRole('heading', { name: /Oils and butters from remarkable African botanicals/i })).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test('landing has no horizontal overflow from phone to desktop widths', async ({ page }) => {
  await stubApiWithUser(page, ADMIN_USER);
  await page.goto('/');
  for (const width of [390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expectNoHorizontalOverflow(page);
  }
});

test('keyboard only sign in reaches the operations workspace', async ({ page }) => {
  await stubApiWithUser(page, ADMIN_USER);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Botanical care/i })).toBeVisible();

  let focused = false;
  for (let attempt = 0; attempt < 16 && !focused; attempt += 1) {
    await page.keyboard.press('Tab');
    focused = await page.evaluate(() => {
      const el = document.activeElement;
      return el?.tagName === 'BUTTON' && (el.textContent ?? '').trim() === 'Staff sign in';
    });
  }
  expect(focused, 'Staff sign in never received keyboard focus').toBe(true);

  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: /Staff sign in/i })).toBeVisible();
  await page.keyboard.type('AKU-ADMIN');
  await page.keyboard.press('Tab');
  await page.keyboard.type('208785');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/app/);
});

test('command palette jumps to inventory and closes on Escape', async ({ page }) => {
  await stubApiWithUser(page, ADMIN_USER);
  await loginViaUi(page, 'AKU-ADMIN');

  await page.keyboard.press('Control+K');
  const palette = page.getByRole('dialog', { name: /Jump to workspace/i });
  await expect(palette).toBeVisible();
  await page.getByLabel('Search workspaces').fill('inventory');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/app\/inventory/);
  await expect(page.getByRole('heading', { name: /Products & inventory/i })).toBeVisible();

  await page.keyboard.press('Control+K');
  await expect(page.getByRole('dialog', { name: /Jump to workspace/i })).toBeVisible();
  await page.getByLabel('Search workspaces').fill('sourcing');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: /Jump to workspace/i })).toBeHidden();
  await expect(page).toHaveURL(/\/app\/inventory/);
});

test('field coordinator is redirected away from inventory they cannot access', async ({ page }) => {
  await stubApiWithUser(page, FIELD_USER);
  await loginViaUi(page, 'AKU-FIELD');
  // Signing in lands on the Today queue, which is valid for every role.
  await expect(page).toHaveURL(/\/app$/);

  await page.goto('/app/inventory');
  await expect(page).toHaveURL(/\/app\/sourcing/);
  await expect(page.getByRole('button', { name: /Inventory/ })).toHaveCount(0);
});

test('reduced motion keeps landing content immediately visible', async ({ page }) => {
  await stubApiWithUser(page, ADMIN_USER);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Botanical care/i })).toBeVisible();
  const opacity = await page.evaluate(() => {
    const reveal = document.querySelector('.reveal');
    return reveal ? getComputedStyle(reveal).opacity : 'missing';
  });
  expect(opacity).toBe('1');
});

test('receiving stock in inventory writes a movement receipt', async ({ page }) => {
  await stubApiWithUser(page, ADMIN_USER);
  await loginViaUi(page, 'AKU-ADMIN');
  await page.goto('/app/inventory');
  await expect(page.getByRole('heading', { name: /Products & inventory/i })).toBeVisible();

  // On the phone layout the form lives in the product drill-in, so open it first.
  await page.getByRole('button', { name: /Baobab Oil/ }).first().click();
  await page.getByLabel(/Batch \/ lot reference/i).fill('BAO-TEST-001');
  await page.getByLabel(/Expiry date/i).fill('2027-12-31');
  await page.getByLabel(/Quantity \(units\)/i).fill('5');
  await page.getByRole('button', { name: /Receive batch/i }).click();

  const receipt = page.locator('.stock-receipt');
  await expect(receipt).toBeVisible();
  await expect(receipt).toContainText(/Stock received/i);
  await expect(receipt).toContainText(/BAO-TEST-001/);
});

test('anomalous processing batch needs a variance reason before it saves', async ({ page }) => {
  await stubApiWithUser(page, ADMIN_USER);
  await loginViaUi(page, 'AKU-ADMIN');
  await page.goto('/app/sourcing');
  await page.getByLabel(/Harvester Profile ID/i).fill('H-001');
  await page.getByLabel(/Harvester Name/i).fill('Test harvester');
  await page.getByLabel(/Raw sourced weight/i).fill('100');
  await expect.poll(async () => page.locator('input[disabled]').last().inputValue()).toBe('150.00');
  await page.locator('#harvest-transaction-form').getByRole('button', { name: /Record harvest/i }).click();
  await expect(page.locator('span').filter({ hasText: /1 records/i }).first()).toBeAttached();
  await page.goto('/app/processing');

  await page.getByLabel(/Raw pulp weight/i).fill('10');
  await page.getByLabel(/Produced sachets/i).fill('50');
  await expect(page.getByLabel(/Reason for yield variance/i)).toBeVisible();
  await page.getByRole('button', { name: /Record processing batch/i }).click();
  await expect(page.getByText(/Record a reason of at least 8 characters/i)).toBeVisible();

  await page.getByLabel(/Reason for yield variance/i).fill('Recount after scale battery change');
  await page.getByRole('button', { name: /Record processing batch/i }).click();
  await expect(page.locator('text=Recount after scale battery change').first()).toBeAttached();
});

test('landing renders immediately while the session check is slow', async ({ page }) => {
  await stubApiWithUser(page, ADMIN_USER, { meDelayMs: 6000 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Botanical care/i })).toBeVisible({ timeout: 4000 });
});

test('owner daily update is visible on the Today workspace', async ({ page }) => {
  await stubApiWithUser(page, ADMIN_USER);
  await loginViaUi(page, 'AKU-ADMIN');
  await expect(page.getByRole('heading', { name: /Owner daily update/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /Copy update/i })).toBeVisible();
  await expect(page.getByText(/Raw received today/i)).toBeVisible();
});

test('sourcing records bag count against the weighed kilograms', async ({ page }) => {
  await stubApiWithUser(page, ADMIN_USER);
  await loginViaUi(page, 'AKU-ADMIN');
  await page.goto('/app/sourcing');

  await page.getByLabel(/Raw sourced weight/i).fill('200');
  await page.getByLabel(/Bags received/i).fill('4');
  await expect(page.getByText(/4 bags expect 200 kg/i)).toBeVisible();
  await page.getByRole('button', { name: /Record harvest/i }).click();
  await expect(page.locator('text=4 bags').first()).toBeAttached();
});

test('weekly two person stock count records a variance flag', async ({ page }) => {
  await stubApiWithUser(page, ADMIN_USER);
  await loginViaUi(page, 'AKU-ADMIN');
  await page.goto('/app/processing');

  const countPanel = page.locator('#stock-count-title').locator('..');
  await page.getByLabel(/Raw pulp counted/i).fill('410');
  await page.getByLabel(/Finished units counted/i).fill('250');
  await page.getByLabel(/Counted by/i).selectOption('Ivan');
  await page.getByLabel(/Second counter/i).fill('Tendai');
  await countPanel.getByRole('button', { name: /Record count/i }).click();
  await expect.poll(async () => page.evaluate(() => {
    const history = JSON.parse(localStorage.getItem('akudha_stock_counts') || '[]') as Array<{ raw_counted_kg?: number; counted_by?: string; second_counter?: string }>;
    return history.some(entry => entry.raw_counted_kg === 410 && entry.counted_by === 'Ivan' && entry.second_counter === 'Tendai');
  })).toBe(true);
});

test('product range shows product photographs with printed labels', async ({ page }) => {
  await stubApiWithUser(page, ADMIN_USER);
  await page.goto('/');
  const range = page.locator('#range');
  await range.scrollIntoViewIfNeeded();
  await expect(range.getByRole('img', { name: /product with printed label/i })).toHaveCount(4);
  await expect(range.locator('img')).toHaveCount(4);
  await expect(range.locator('img').first()).toHaveClass(/object-cover/);
});

test('cart adds items and builds a WhatsApp order', async ({ page }) => {
  await stubApiWithUser(page, ADMIN_USER);
  await page.goto('/');
  await page.locator('#range').scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: /Add Baobab Oil to cart/i }).click();
  await page.getByRole('button', { name: /Add Baobab Oil to cart/i }).click();
  await page.getByRole('button', { name: /Open cart, 2 items/i }).click();
  const cart = page.getByRole('dialog', { name: /Your cart/i });
  await expect(cart).toBeVisible();
  await expect(cart.getByText(/2 items selected/i)).toBeVisible();
  const orderLink = cart.getByRole('link', { name: /Order on WhatsApp/i });
  const href = await orderLink.getAttribute('href');
  expect(href).toContain('https://wa.me/263773662537?text=');
  expect(href).toContain('Baobab%20Oil');
  expect(decodeURIComponent(href ?? '')).toContain('Baobab Oil (100 ml) x 2 at $5.00 = $10.00');
  await expect(cart.getByText(/Total/i)).toBeVisible();
  await expect(cart.getByText('$10.00').first()).toBeVisible();
  await cart.getByRole('button', { name: /Pay with Linkwa/i }).click();
  await expect(cart.getByText(/Card payments are being set up/i)).toBeVisible();
});

test('mobile navigation More sheet reaches administrator operations', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-390', 'mobile navigation only exists on the phone project');
  await stubApiWithUser(page, ADMIN_USER);
  await loginViaUi(page, 'AKU-ADMIN');

  await expect(page.getByRole('navigation', { name: /Mobile navigation/i })).toBeVisible();
  await page.getByRole('button', { name: /^More$/i }).click();
  await page.getByRole('button', { name: /Operations Audit/i }).click();
  await expect(page).toHaveURL(/\/app\/operations/);
  await expect(page.getByRole('heading', { name: /Operations and system health/i })).toBeVisible();
});
