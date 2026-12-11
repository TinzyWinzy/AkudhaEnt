import { test, expect } from '@playwright/test';
import { ADMIN_USER, TEST_PIN, stubApiWithUser } from './helpers';

test.beforeEach(async ({ page }) => {
  await stubApiWithUser(page, ADMIN_USER);
});

test('landing page shows staff sign in entry', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Staff sign in' }).first()).toBeVisible();
});

test('sign in overlay validates id and pin before submit', async ({ page }) => {
  await page.goto('/sign-in').catch(() => {});
  await page.goto('/');
  await page.getByRole('button', { name: 'Staff sign in' }).first().click();
  await expect(page.getByText('Staff ID').first()).toBeVisible();
  await expect(page.getByPlaceholder('AKU-ADMIN')).toBeVisible();
  const submit = page.getByRole('button', { name: /Sign in securely/i });
  await expect(submit).toBeDisabled();
  await page.getByPlaceholder('AKU-ADMIN').fill('AKU-ADMIN');
  await page.locator('label:has-text("Six-digit PIN") input').fill(TEST_PIN);
  await expect(submit).toBeEnabled();
});

test('successful login reaches the operations workspace', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Staff sign in' }).first().click();
  await page.getByPlaceholder('AKU-ADMIN').fill('AKU-ADMIN');
  await page.locator('label:has-text("Six-digit PIN") input').fill(TEST_PIN);
  await page.getByRole('button', { name: /Sign in securely/i }).click();
  await expect(page).toHaveURL(/\/app/);
});
