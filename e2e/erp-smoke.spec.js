import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const API_BASE = 'https://127.0.0.1:8000/api/v1';

async function loginUI(page, email, password) {
  await page.goto('/');
  await page.fill('#login-email', email);
  await page.fill('#login-password', password);
  await page.getByRole('button', { name: /Sign In/i }).click();
  await expect(page.locator('header')).toBeVisible();
}

async function apiLogin(request, email, password) {
  const res = await request.post(`${API_BASE}/auth/login`, {
    data: { email, password },
  });
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  return body.data.accessToken;
}

test.describe('Enterprise ERP & Low-Code Platform E2E Smoke Suite', () => {
  test('Admin: clean Navbar, unified 7-color Settings Studio & Dev Mode toggle', async ({ page }) => {
    const pageErrors = [];
    const preAuth401s = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    const onPreAuthResp = (res) => {
      if (res.status() === 401 && res.url().includes('/currencies')) {
        preAuth401s.push(`${res.status()} ${res.url()}`);
      }
    };
    page.on('response', onPreAuthResp);
    await page.goto('/');
    await page.waitForTimeout(450);
    expect(preAuth401s).toEqual([]);
    page.off('response', onPreAuthResp);

    await loginUI(page, 'admin@soilexlifescience.com', 'admin123');

    // Clean Navbar: single unified Account Menu (no duplicate role labels, no theme picker)
    await expect(page.locator('header button[title^="Theme:"]')).toHaveCount(0);
    await expect(page.locator('header select[aria-label="Switch Account"]')).toHaveCount(0);
    await page.locator('header button[aria-label^="Account menu"]').click();
    await expect(page.getByLabel('Toggle Developer Mode')).toBeVisible();
    await expect(page.getByTitle('Change My Password')).toBeVisible();
    await expect(page.getByTitle('Sign Out')).toBeVisible();
    await page.keyboard.press('Escape');

    // Open Settings Studio -> verify unified 7-color themes & zero duplicate No-Code Studio tab
    await page.getByRole('button', { name: 'Settings Studio' }).click();
    await expect(page.getByText('Business Settings & Branding Studio')).toBeVisible();
    await expect(page.getByText('Ocean Blue')).toBeVisible();
    await expect(page.getByText('Forest Emerald')).toBeVisible();
    await expect(page.getByText('Royal Violet')).toBeVisible();
    await expect(page.getByText('Midnight Dark')).toBeVisible();
    await expect(page.getByRole('button', { name: /No-Code Studio/i })).toHaveCount(0);

    expect(pageErrors).toEqual([]);
  });

  test('Developer: Dev Mode, Docs Guide, Low-Code Builder, underscore key, live fx formula & Publish to Sidebar', async ({ page, request }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('dialog', (d) => d.accept());

    const TEST_KEY = 'pw_smoke_app';
    const TEST_LABEL = 'PW Smoke App';
    const devToken = await apiLogin(request, 'dev@soilexlifescience.com', 'dev123');

    // Pre-clean if a previous interrupted run left it behind
    await request.delete(`${API_BASE}/builder/entities/${TEST_KEY}`, {
      headers: { Authorization: `Bearer ${devToken}` },
    }).catch(() => {});

    try {
      await loginUI(page, 'dev@soilexlifescience.com', 'dev123');

      // Developer lands directly on Low-Code App Builder
      await expect(page.getByRole('main').getByRole('heading', { name: 'Low-Code App Builder' })).toBeVisible();

      // Open unified Account Menu and toggle Developer Mode ON -> Docs & SOPs appears in Sidebar
      await page.locator('header button[aria-label^="Account menu"]').click();
      await page.getByLabel('Toggle Developer Mode').click();
      await page.keyboard.press('Escape');
      await expect(page.locator('aside').getByRole('button', { name: /Docs & SOPs/i })).toBeVisible();

      // Verify Low-Code Guide loads inside Docs Center
      await page.locator('aside').getByRole('button', { name: /Docs & SOPs/i }).click();
      await expect(page.getByText('Low-Code App Builder — Complete User & Customization Guide').first()).toBeVisible();
      await page.getByText('Low-Code App Builder — Complete User & Customization Guide').first().click();
      await expect(page.getByText('Overview & Architecture').first()).toBeVisible();

      // Return to Low-Code Builder & create a fresh app
      await page.locator('aside').getByRole('button', { name: /Low-Code Builder/i }).click();
      await page.getByRole('button', { name: /New App/i }).click();
      await page.getByPlaceholder('e.g. Quality Incidents').fill(TEST_LABEL);

      // Explicitly verify typing underscores works naturally in Entity Key input
      const keyInput = page.getByPlaceholder('quality_incidents');
      await keyInput.fill('');
      await keyInput.type(TEST_KEY);
      await expect(keyInput).toHaveValue(TEST_KEY);

      await page.getByRole('button', { name: /Create & Auto-Document/i }).click();
      // If a previous run left pw_smoke_app soft-archived, verify inline error displays clearly inside the modal, then restore it cleanly!
      const createdToast = page.getByText(`App "${TEST_LABEL}" created`).first();
      const archivedErr = page.getByText(/already exists in Archived Apps/i).first();
      await expect(createdToast.or(archivedErr).first()).toBeVisible();
      if (await archivedErr.isVisible()) {
        await page.getByRole('button', { name: 'Cancel' }).click();
        await request.post(`${API_BASE}/builder/entities/${TEST_KEY}/restore`, {
          headers: { Authorization: `Bearer ${devToken}` },
        });
        await page.reload();
        await expect(page.getByRole('main').getByRole('heading', { name: 'Low-Code App Builder' })).toBeVisible();
        await page.getByRole('main').locator('select').first().selectOption(TEST_KEY);
        await page.waitForTimeout(350);
      }

      // Design form: add qty (number) + total (computed: qty * 10) if not already present
      await page.getByRole('button', { name: /Form & Fields Builder/i }).click();
      const existingQty = await page.locator('label:has-text("Field Key") + input[value="qty"]').count();
      if (existingQty === 0) {
        await page.getByRole('button', { name: /\+ Add Field/i }).click();
        await page.locator('label:has-text("Field Key") + input').nth(1).fill('qty');
        await page.locator('label:has-text("Label") + input').nth(1).fill('Qty');
        await page.locator('label:has-text("Type") + select').nth(1).selectOption('number');

        await page.getByRole('button', { name: /\+ Add Field/i }).click();
        await page.locator('label:has-text("Field Key") + input').nth(2).fill('total');
        await page.locator('label:has-text("Label") + input').nth(2).fill('Total');
        await page.locator('label:has-text("Type") + select').nth(2).selectOption('computed');
        await page.getByPlaceholder(/fx: qty \* unit_price/i).fill('qty * 10');

        await page.getByRole('button', { name: /Save & Sync Docs/i }).click();
        await expect(page.getByText(/published & synced to docs/i)).toBeVisible();
      }

      // Preview & Publish: create a record and verify live fx formula = 50
      await page.getByRole('button', { name: /Preview & Publish/i }).click();
      await page.getByRole('button', { name: /New Record/i }).click();
      await page.getByPlaceholder(/enter pw smoke app title/i).fill('Playwright Test Quote');
      await page.locator('input[type="number"]').first().fill('5');
      await expect(page.locator('input[readonly][value="50"]')).toBeVisible();
      await page.getByRole('button', { name: /Create Record/i }).click();
      await expect(page.getByText('Playwright Test Quote')).toBeVisible();
      await expect(page.getByText('50').first()).toBeVisible();

      // Publish to main left Sidebar for * roles -> click it in Sidebar!
      await page.getByLabel(/Show in Sidebar/i).check();
      await page.getByRole('button', { name: /Save Publish/i }).click();
      await expect(page.getByText(/Published "PW Smoke App"/i)).toBeVisible();
      const sidebarAppBtn = page.locator('aside').getByRole('button', { name: TEST_LABEL });
      await expect(sidebarAppBtn).toBeVisible();

      // Open standalone published ERP module view
      await sidebarAppBtn.click();
      await expect(page.getByRole('heading', { name: TEST_LABEL })).toBeVisible();
      await expect(page.getByText('Playwright Test Quote')).toBeVisible();

      expect(pageErrors).toEqual([]);
    } finally {
      // Clean up test entity, records, generated doc & changelog entry
      const recsRes = await request.get(`${API_BASE}/builder/records/${TEST_KEY}`, {
        headers: { Authorization: `Bearer ${devToken}` },
      }).catch(() => null);
      if (recsRes && recsRes.ok()) {
        const rows = (await recsRes.json()).data || [];
        for (const r of rows) {
          await request.delete(`${API_BASE}/builder/records/${TEST_KEY}/${r.id}`, {
            headers: { Authorization: `Bearer ${devToken}` },
          });
        }
      }
      await request.delete(`${API_BASE}/builder/entities/${TEST_KEY}`, {
        headers: { Authorization: `Bearer ${devToken}` },
      }).catch(() => {});
      const docPath = path.resolve('docs/generated', `${TEST_KEY}.md`);
      if (fs.existsSync(docPath)) fs.unlinkSync(docPath);
      const clPath = path.resolve('docs/CHANGELOG_UI.md');
      if (fs.existsSync(clPath)) {
        const kept = fs.readFileSync(clPath, 'utf-8').split('\n').filter((ln) => !ln.includes(`\`${TEST_KEY}\``));
        fs.writeFileSync(clPath, kept.join('\n') + '\n', 'utf-8');
      }
    }
  });

  test('Employee: Dev Mode, Builder & Docs are hidden and Cmd+K emits zero 403s', async ({ page }) => {
    const forbiddenResponses = [];
    page.on('response', (res) => {
      if (res.status() === 403 && (res.url().includes('/docs') || res.url().includes('/builder/'))) {
        forbiddenResponses.push(`${res.status()} ${res.url()}`);
      }
    });

    await loginUI(page, 'hoan.vu@soilexlifescience.com', 'emp123');

    await page.locator('header button[aria-label^="Account menu"]').click();
    await expect(page.getByLabel('Toggle Developer Mode')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.locator('aside').getByRole('button', { name: /Low-Code Builder/i })).toHaveCount(0);
    await expect(page.locator('aside').getByRole('button', { name: /Docs & SOPs/i })).toHaveCount(0);

    // Open Cmd+K and type query — must NOT trigger /docs 403
    await page.keyboard.press('Meta+k');
    const searchInput = page.getByPlaceholder(/Jump to module/i);
    await expect(searchInput).toBeVisible();
    await searchInput.fill('sales');
    await page.waitForTimeout(450);
    await expect(page.getByText('Low-Code App Builder')).toHaveCount(0);
    await expect(page.getByText('Documentation & SOP Center')).toHaveCount(0);

    expect(forbiddenResponses).toEqual([]);
  });
});
