import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SHOTS_DIR = path.join(__dirname, 'audit-shots');
const REPORT_FILE = path.join(__dirname, 'audit-report.json');

async function loginAs(page, email, password) {
  await page.goto('/');
  await page.fill('#login-email', email);
  await page.fill('#login-password', password);
  await page.getByRole('button', { name: /Sign In/i }).click();
  await expect(page.locator('header')).toBeVisible();
  await page.waitForTimeout(800);
}

async function logout(page) {
  const acctBtn = page.locator('header button[aria-label^="Account menu"]').first();
  if ((await acctBtn.count()) > 0 && (await acctBtn.isVisible())) {
    await acctBtn.click();
  }
  const logoutBtn = page.getByTitle(/Sign Out|Logout/i).first();
  if ((await logoutBtn.count()) > 0 && (await logoutBtn.isVisible())) {
    await logoutBtn.click();
    await expect(page.locator('#login-email')).toBeVisible({ timeout: 5000 });
  }
}

async function openViaPalette(page, searchText, pickText) {
  await page.keyboard.press('Meta+k');
  const input = page.getByPlaceholder(/Jump to module/i);
  await expect(input).toBeVisible();
  await input.fill(searchText);
  await page.waitForTimeout(260);
  const btn = page.locator('div.fixed button').filter({ hasText: pickText }).first();
  if ((await btn.count()) > 0) {
    await btn.click();
    return true;
  }
  await page.keyboard.press('Escape');
  return false;
}

async function clickExactSidebarButton(page, textRegex) {
  const aside = page.locator('aside').first();
  const btn = aside.locator('button').filter({ hasText: textRegex }).first();
  if ((await btn.count()) > 0) {
    try {
      await btn.scrollIntoViewIfNeeded({ timeout: 4000 });
      await btn.click({ timeout: 4000 });
      await page.waitForTimeout(260);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

async function ensureSidebarExpanded(page, labelRegex) {
  const aside = page.locator('aside').first();
  const btn = aside.locator('button').filter({ hasText: labelRegex }).first();
  if ((await btn.count()) === 0) return false;
  try {
    await btn.scrollIntoViewIfNeeded({ timeout: 4000 });
    // Expand if chevron-right is inside (collapsed)
    const hasDown = (await btn.locator('svg.lucide-chevron-down').count()) > 0;
    if (!hasDown) {
      await btn.click({ timeout: 4000 });
      await page.waitForTimeout(220);
    }
    return true;
  } catch {
    return false;
  }
}

test('Exhaustive module-by-module Chromium audit (Admin + Dev + Employee)', async ({ page }) => {
  test.setTimeout(180_000);
  page.setDefaultTimeout(6000);
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  // Clear old shots
  for (const f of fs.readdirSync(SHOTS_DIR)) {
    fs.unlinkSync(path.join(SHOTS_DIR, f));
  }

  const results = [];
  let curPageErrors = [];
  let curConsoleErrors = [];
  let curHttpErrors = [];

  page.on('pageerror', (err) => {
    curPageErrors.push(err.message);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      curConsoleErrors.push(msg.text());
    }
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      curHttpErrors.push(`${res.status()} ${res.request().method()} ${res.url()}`);
    }
  });

  function resetErrors() {
    curPageErrors = [];
    curConsoleErrors = [];
    curHttpErrors = [];
  }

  async function recordAudit(name, waitMs = 550, extraFn = null, expectedTextRegex = null, allow403 = false) {
    resetErrors();
    await page.waitForTimeout(waitMs);
    let interactionErr = null;
    if (extraFn) {
      try {
        await extraFn();
        await page.waitForTimeout(380);
      } catch (e) {
        interactionErr = e.message;
      }
    }
    const appMain = page.locator('main').first();
    const mainText = (await appMain.innerText().catch(() => '')).trim();
    const errorBoundary = /unexpected issue occurred/i.test(mainText);
    const hasDisabledMsg = /Module Disabled/i.test(mainText);
    const tooShort = mainText.length < 25;
    const mismatch = expectedTextRegex ? !expectedTextRegex.test(mainText) : false;
    const badHttp = curHttpErrors.filter((h) => !(allow403 && h.startsWith('403 ')));
    const badConsole = curConsoleErrors.filter(
      (t) => !t.includes('favicon') && !(allow403 && /403|MODULE_DISABLED/i.test(t))
    );

    const isFailed =
      Boolean(interactionErr) ||
      errorBoundary ||
      tooShort ||
      mismatch ||
      curPageErrors.length > 0 ||
      badHttp.length > 0 ||
      badConsole.length > 0;

    const record = {
      module: name,
      status: isFailed ? 'ISSUE' : hasDisabledMsg ? 'DISABLED_OK' : 'PASS',
      textLen: mainText.length,
      errorBoundary,
      mismatch: mismatch ? `Expected ${expectedTextRegex}` : null,
      interactionErr,
      pageErrors: [...curPageErrors],
      consoleErrors: [...badConsole],
      httpErrors: [...badHttp],
      preview: mainText.slice(0, 120).replace(/\s+/g, ' '),
    };
    results.push(record);
    console.log(`[${record.status}] ${record.module}${record.mismatch ? ` (${record.mismatch})` : ''}${record.interactionErr ? ` (${record.interactionErr.slice(0, 80)})` : ''}`);
    fs.writeFileSync(REPORT_FILE, JSON.stringify(results, null, 2), 'utf-8');
    if (isFailed) {
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 60);
      await page.screenshot({ path: path.join(SHOTS_DIR, `${slug}.png`), fullPage: false }).catch(() => {});
    }
  }

  // ══════════════════════════════════════════════════════════════════
  // PART 1: ADMIN FULL AUDIT
  // ══════════════════════════════════════════════════════════════════
  await loginAs(page, 'admin@soilexlifescience.com', 'admin123');
  await recordAudit('Main Dashboard', 900, null, /DASHBOARD|EXECUTIVE|LIVE/i);

  // Executive Presentation Deck check
  await recordAudit('Main Dashboard -> Executive Presentation', 300, async () => {
    const presBtn = page.locator('main').first().getByRole('button', { name: /EXECUTIVE PRESENTATION|PRESENTATION/i }).first();
    if ((await presBtn.count()) > 0) {
      await presBtn.click();
      await page.waitForTimeout(500);
      const closeBtn = page.locator('div.fixed').getByRole('button', { name: /close|exit|×/i }).first();
      if ((await closeBtn.count()) > 0) await closeBtn.click();
      else await page.keyboard.press('Escape');
    }
  });

  // Import Dashboard
  await openViaPalette(page, 'Import Dashboard', 'Import Dashboard');
  await recordAudit('Import Dashboard', 650, null, /IMPORT/i);

  // Finance & ALL 8 sub-tabs + PDF Modals
  await openViaPalette(page, 'Finance', 'Finance & Sales Orders');
  const finSubTabs = [
    'Financial Overview',
    'Sales Orders',
    'Invoicing & AR',
    'Debit & Credit Notes',
    'Buyer Aging Report',
    'Chart of Accounts & GL',
    'Payment Entries',
    'Controls & Analytics',
  ];
  for (const st of finSubTabs) {
    await recordAudit(`Finance -> ${st}`, 350, async () => {
      const b = page.locator('main').first().getByRole('button', { name: st, exact: false }).first();
      await expect(b).toBeVisible();
      await b.click();
      await page.waitForTimeout(450);
    });
  }
  // Open Sales Order PDF modal if row has PDF button
  await recordAudit('Finance -> SalesOrder PDF Modal', 250, async () => {
    await page.locator('main').first().getByRole('button', { name: 'Sales Orders', exact: false }).first().click();
    await page.waitForTimeout(400);
    const pdfBtn = page.locator('main').first().locator('button[title*="PDF" i], button:has-text("PDF")').first();
    if ((await pdfBtn.count()) > 0) {
      await pdfBtn.click();
      await page.waitForTimeout(450);
      const modal = page.locator('div.fixed.inset-0').last();
      if ((await modal.count()) > 0) {
        const close = modal.locator('button').filter({ has: page.locator('svg.lucide-x') }).first();
        if ((await close.count()) > 0 && (await close.isVisible())) await close.click();
        else await page.keyboard.press('Escape');
      }
    }
  });
  // Open Sales Invoice PDF modal if row has PDF button
  await recordAudit('Finance -> SalesInvoice PDF Modal', 250, async () => {
    await page.locator('main').first().getByRole('button', { name: 'Invoicing & AR', exact: false }).first().click();
    await page.waitForTimeout(400);
    const pdfBtn = page.locator('main').first().locator('button[title*="PDF" i], button:has-text("PDF")').first();
    if ((await pdfBtn.count()) > 0) {
      await pdfBtn.click();
      await page.waitForTimeout(450);
      const modal = page.locator('div.fixed.inset-0').last();
      if ((await modal.count()) > 0) {
        const close = modal.locator('button').filter({ has: page.locator('svg.lucide-x') }).first();
        if ((await close.count()) > 0 && (await close.isVisible())) await close.click();
        else await page.keyboard.press('Escape');
      }
    }
  });

  // Procurement & ALL 5 sub-tabs
  await openViaPalette(page, 'Procurement', 'Procurement & Production');
  for (const st of ['Dashboard', 'Purchase Orders', 'PI For Purchase', 'Production Plan', 'Goods Receipts']) {
    await recordAudit(`Procurement -> ${st}`, 300, async () => {
      const b = page.locator('main').first().getByRole('button', { name: st, exact: false }).first();
      await expect(b).toBeVisible();
      await b.click();
      await page.waitForTimeout(450);
    });
  }

  // Proforma Invoices (List + Confirm)
  await ensureSidebarExpanded(page, /^EXPORT$/i);
  await ensureSidebarExpanded(page, /^SALES$/i);
  await clickExactSidebarButton(page, /^PROFORMA INVOICE/i);
  await recordAudit('Proforma Invoices -> List', 600, null, /PROFORMA INVOICE/i);
  await recordAudit('Proforma Invoices -> PI Confirm', 250, async () => {
    const b = page.locator('main').first().getByRole('button', { name: /PI CONFIRM/i }).first();
    if ((await b.count()) > 0) await b.click();
    await page.waitForTimeout(400);
  });

  // Export Operations (Shipments + Containers)
  await openViaPalette(page, 'Controls', 'Controls & Trade Analytics');
  await ensureSidebarExpanded(page, /^EXPORT$/i);
  await ensureSidebarExpanded(page, /^OPERATIONS$/i);
  await clickExactSidebarButton(page, /CONTAINER BOOKING/i);
  await recordAudit('Export Operations -> Shipments', 600, null, /EXPORT OPERATIONS/i);
  await clickExactSidebarButton(page, /SHIPPING TRACKING/i);
  await recordAudit('Export Operations -> Containers', 500, null, /EXPORT|CONTAINER/i);

  // Warehouse & Inventory ALL 6 sub-tabs
  await openViaPalette(page, 'Inventory', 'Warehouse & Inventory');
  for (const st of ['Current Stock & Lots', 'Stock In (GRN)', 'WH Delivery', 'Delivery Notes', 'Delivery Returns', 'Damage & Loss']) {
    await recordAudit(`Inventory -> ${st}`, 250, async () => {
      const b = page.locator('main').first().getByRole('button', { name: st, exact: false }).first();
      if ((await b.count()) > 0) await b.click();
      await page.waitForTimeout(400);
    });
  }

  // Operations & Order Execution ALL 4 sub-tabs
  await openViaPalette(page, 'Operations', 'Operations & Loading');
  for (const st of ['PO Milestone Execution', 'Document Submissions', 'Delivery Claims', 'Loading & Container Packing']) {
    await recordAudit(`Operations -> ${st}`, 250, async () => {
      const b = page.locator('main').first().getByRole('button', { name: st, exact: false }).first();
      if ((await b.count()) > 0) await b.click();
      await page.waitForTimeout(400);
    });
  }

  // Accounts & Payments (Export + Import sub-tabs)
  await openViaPalette(page, 'Accounts', 'Accounts & Payments');
  for (const st of ['EXPENSE', 'INVOICE RECEIVABLE', 'ADVANCE PAYMENT PI', 'PURCHASE PAYABLE', 'ADVANCE PAYMENT PO', 'TRUCKING PAYMENT', 'CONTAINER PAYMENT', 'ALL PAYMENT']) {
    await recordAudit(`Accounts -> Export ${st}`, 200, async () => {
      const b = page.locator('main').first().getByRole('button', { name: st, exact: true }).first();
      if ((await b.count()) > 0) await b.click();
      await page.waitForTimeout(300);
    });
  }
  await recordAudit('Accounts -> Import Accounts', 250, async () => {
    const b = page.locator('main').first().getByRole('button', { name: /IMPORT ACCOUNTS/i }).first();
    if ((await b.count()) > 0) await b.click();
    await page.waitForTimeout(350);
  });

  // Transactions Ledger ALL 8 sub-tabs
  const txExpanded = await ensureSidebarExpanded(page, /TRANSACTIONS/i);
  const txClicked = await clickExactSidebarButton(page, /^LEDGER$/i);
  if (txExpanded && txClicked) {
    await recordAudit('Transactions -> LEDGER', 550, null, /LEDGER|POST ENTRY/i);
  } else {
    results.push({ module: 'Transactions -> LEDGER', status: 'ISSUE', interactionErr: `txExpanded=${txExpanded} txClicked=${txClicked}`, pageErrors: [], consoleErrors: [], httpErrors: [] });
  }
  for (const st of ['EMPLOYEE LEDGER', 'VENDOR LEDGER', 'BUYER LEDGER', 'SUPPLIER LEDGER', 'EMPLOYEE EXPENSE', 'OFFICE EXPENSE', 'SALARY PAYMENT']) {
    await recordAudit(`Transactions -> ${st}`, 200, async () => {
      const b = page.locator('main').first().getByRole('button', { name: st, exact: true }).first();
      if ((await b.count()) > 0) await b.click();
      await page.waitForTimeout(300);
    });
  }

  // Product Catalog + Edit Modal check
  await openViaPalette(page, 'Product Catalog', 'Product Catalog');
  await recordAudit('Product Catalog', 600, null, /PRODUCT|SPICES|CATALOG/i);
  await recordAudit('Product Catalog -> Add Modal', 250, async () => {
    const btn = page.locator('main').first().getByRole('button', { name: /ADD PRODUCT/i }).first();
    if ((await btn.count()) > 0) {
      await btn.click();
      await page.waitForTimeout(350);
      await page.keyboard.press('Escape');
      const close = page.locator('div.fixed button').filter({ has: page.locator('svg.lucide-x') }).first();
      if ((await close.count()) > 0 && (await close.isVisible())) await close.click({ timeout: 3000 });
    }
  });

  // Partners (Buyers, Suppliers, Brokers) + Add Modal (verify Escape closes cleanly!)
  await clickExactSidebarButton(page, /^BUYERS$/i);
  await recordAudit('Partners -> Buyers', 500, null, /Partners/i);
  await recordAudit('Partners -> Add Modal (Escape closes)', 250, async () => {
    const btn = page.locator('main').first().getByRole('button', { name: /ADD PARTNER/i }).first();
    if ((await btn.count()) > 0) {
      await btn.click();
      await page.waitForTimeout(300);
      await expect(page.locator('div.fixed.inset-0')).toBeVisible();
      await page.keyboard.press('Escape');
      await page.waitForTimeout(250);
      await expect(page.locator('div.fixed.inset-0')).toHaveCount(0);
    }
  });
  await clickExactSidebarButton(page, /^SUPPLIERS$/i);
  await recordAudit('Partners -> Suppliers', 450, null, /Partners/i);
  await clickExactSidebarButton(page, /^BROKERS$/i);
  await recordAudit('Partners -> Brokers', 450, null, /Partners/i);

  // HR Dashboard (EXACT button match!)
  await clickExactSidebarButton(page, /^HR DASHBOARD$/i);
  await recordAudit('HR Dashboard', 700, null, /HR|WORKFORCE|EMPLOYEE|HEADCOUNT/i);

  // HR Employees + Employee Profile Modal
  await clickExactSidebarButton(page, /^EMPLOYEES$/i);
  await recordAudit('HR -> Employees List', 600, null, /EMPLOYEE DIRECTORY/i);
  await recordAudit('HR -> Employee Profile Modal', 300, async () => {
    const firstRow = page.locator('main').first().locator('table tbody tr').first();
    if ((await firstRow.count()) > 0) {
      await firstRow.click();
      await page.waitForTimeout(450);
      // Close modal
      const close = page.locator('div.fixed button').filter({ has: page.locator('svg.lucide-x') }).first();
      if ((await close.count()) > 0 && (await close.isVisible())) await close.click();
      else await page.keyboard.press('Escape');
    }
  });

  // Recruitment (if enabled in sidebar)
  await ensureSidebarExpanded(page, /^EMPLOYEES$/i);
  const hasRec = await clickExactSidebarButton(page, /^RECRUITMENT$/i);
  if (hasRec) {
    await recordAudit('HR -> Recruitment', 600, null, /RECRUITMENT|TALENT|JOB|CANDIDATE|Module Disabled/i);
  } else {
    results.push({ module: 'HR -> Recruitment', status: 'DISABLED_IN_SIDEBAR', textLen: 0, pageErrors: [], consoleErrors: [], httpErrors: [] });
  }

  // Performance (expected DISABLED_IN_SIDEBAR because performance: false)
  const hasPerf = await clickExactSidebarButton(page, /^PERFORMANCE/i);
  if (hasPerf) {
    await recordAudit('HR -> Performance', 500, null, null, true);
  } else {
    results.push({ module: 'HR -> Performance & OKRs (disabled flag)', status: 'DISABLED_OK', textLen: 0, pageErrors: [], consoleErrors: [], httpErrors: [], preview: 'Hidden by module_flags.performance=false' });
  }

  // Attendance
  await clickExactSidebarButton(page, /^ATTENDANCE$/i);
  await recordAudit('HR -> Attendance', 600, null, /Attendance|Timesheet/i);

  // Payroll ALL 4 sub-tabs
  await clickExactSidebarButton(page, /^PAYROLL$/i);
  for (const st of ['SALARY SLIPS', 'CTC MASTER', 'PAYROLL RUNS', 'F&F SETTLEMENTS']) {
    await recordAudit(`HR -> Payroll (${st})`, 250, async () => {
      const b = page.locator('main').first().getByRole('button', { name: st, exact: false }).first();
      if ((await b.count()) > 0) await b.click();
      await page.waitForTimeout(350);
    });
  }

  // Assets
  await clickExactSidebarButton(page, /^ASSETS$/i);
  await recordAudit('HR -> Assets', 600, null, /ASSET MANAGEMENT/i);

  // Employee Self-Service Portal
  await openViaPalette(page, 'Self-Service', 'Employee Self-Service Portal');
  await recordAudit('Employee Self-Service Portal', 650, null, /PORTAL|HOURS|SHIFT/i);

  // Task Management: Todo, My Day, Next 7 Days, Workspace, Calendar
  await clickExactSidebarButton(page, /^TODO DASHBOARD$/i);
  await recordAudit('Tasks -> Todo Dashboard', 600, null, /Task|Work Order|Todo/i);
  await clickExactSidebarButton(page, /^MY DAY$/i);
  await recordAudit('Tasks -> My Day', 500);
  await clickExactSidebarButton(page, /^NEXT 7 DAYS$/i);
  await recordAudit('Tasks -> Next 7 Days', 500);
  await clickExactSidebarButton(page, /^WORKSPACE$/i);
  await recordAudit('Tasks -> Workspace', 500);
  await clickExactSidebarButton(page, /^MY CALENDAR$/i);
  await recordAudit('Tasks -> Calendar', 600, null, /Calendar/i);

  // Reports, Visits, Driver Entry
  await clickExactSidebarButton(page, /^REPORTS$/i);
  await recordAudit('Reports -> BI & Export Reports', 600, null, /REPORTS/i);
  await clickExactSidebarButton(page, /^SHIPMENT STATUS$/i);
  await recordAudit('Reports -> Shipment Status', 500);
  await clickExactSidebarButton(page, /^VISITS$/i);
  await recordAudit('Reports -> Client Visits', 550, null, /VISITS/i);
  await clickExactSidebarButton(page, /^DRIVER ENTRY$/i);
  await recordAudit('Reports -> Driver Entry', 550, null, /DRIVER|HAULAGE/i);

  // System Masters (spot-check key tabs)
  await openViaPalette(page, 'System Masters', 'System Masters');
  await recordAudit('System Masters -> Company Profile', 550, null, /System Masters/i);
  await ensureSidebarExpanded(page, /^MASTERS$/i);
  for (const mt of ['BRANCH', 'VENDORS', 'WAREHOUSE', 'TRANSPORTERS', 'PORTMASTERS', 'BANKS', 'COUNTRY']) {
    await clickExactSidebarButton(page, new RegExp(`^${mt}$`, 'i'));
    await recordAudit(`Masters -> ${mt}`, 300);
  }

  // User Management ALL 3 tabs
  await ensureSidebarExpanded(page, /^USER MANAGEMENT$/i);
  await clickExactSidebarButton(page, /^PERMISSIONS$/i);
  await recordAudit('User Mgmt -> Permissions', 500, null, /PERMISSIONS/i);
  await clickExactSidebarButton(page, /^ROLES$/i);
  await recordAudit('User Mgmt -> Roles', 500, null, /ROLES|DEVELOPER/i);
  await clickExactSidebarButton(page, /^USERS$/i);
  await recordAudit('User Mgmt -> Users', 500, null, /USERS/i);

  // Settings Studio ALL 5 tabs
  await openViaPalette(page, 'Settings & Branding', 'Settings & Branding Studio');
  for (const st of ['Company & Branding', 'Currencies & FX', 'PDF Templates & Terms', 'Numbering & Fiscal Year', 'Modules & Labels']) {
    await recordAudit(`Settings Studio -> ${st}`, 250, async () => {
      const b = page.locator('main').first().getByRole('button', { name: st, exact: false }).first();
      await expect(b).toBeVisible();
      await b.click();
      await page.waitForTimeout(350);
    });
  }

  // Dev Mode -> Low-Code Builder ALL 6 tabs + Core Rules subtabs
  await page.locator('header button[aria-label^="Account menu"]').click();
  await page.waitForTimeout(200);
  const devToggle = page.getByLabel('Toggle Developer Mode');
  if ((await devToggle.count()) > 0) {
    const pressed = await devToggle.getAttribute('aria-pressed');
    if (pressed !== 'true') await devToggle.click();
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  await page.locator('aside').getByRole('button', { name: /Low-Code Builder/i }).first().click();
  for (const t of ['Preview & Publish', 'Form & Fields Builder', 'Workflow Designer', 'Buttons & Logic', 'Core Rules & Taxes', 'Revisions & Export']) {
    await recordAudit(`Low-Code Builder -> ${t}`, 250, async () => {
      const b = page.locator('main').first().getByRole('button', { name: t, exact: false }).first();
      await expect(b).toBeVisible();
      await b.click();
      await page.waitForTimeout(320);
    });
  }
  await page.locator('main').first().getByRole('button', { name: 'Core Rules & Taxes', exact: false }).first().click();
  for (const st of ['Core Custom Fields', 'Approval Rules', 'Tax / GST / VAT Engine']) {
    await recordAudit(`Core Rules -> ${st}`, 250, async () => {
      const b = page.locator('main').first().getByRole('button', { name: st, exact: false }).first();
      if ((await b.count()) > 0) await b.click();
      await page.waitForTimeout(300);
    });
  }

  // Docs & SOP Center (also verify ZERO nested <main> tags!)
  await page.locator('aside').getByRole('button', { name: /Docs & SOPs/i }).first().click();
  await recordAudit('Docs & SOP Center (Home)', 650, async () => {
    const mainCount = await page.locator('main').count();
    expect(mainCount).toBe(1);
  }, /Documentation|ERP Docs|SOP/i);
  await recordAudit('Docs & SOP Center -> Low-Code Guide', 300, async () => {
    const g = page.getByText('Low-Code App Builder — Complete User & Customization Guide').first();
    await expect(g).toBeVisible();
    await g.click();
    await page.waitForTimeout(450);
  }, /Preview & Publish/i);

  // Check if floating AI Copilot opens cleanly
  await recordAudit('AI Copilot Drawer', 250, async () => {
    const pill = page.getByTitle(/Open Executive AI Copilot/i).first();
    if ((await pill.count()) > 0) {
      await pill.click();
      await page.waitForTimeout(450);
      await page.keyboard.press('Escape');
      const closeBtn = page.locator('div.fixed button').filter({ has: page.locator('svg.lucide-x') }).first();
      if ((await closeBtn.count()) > 0 && (await closeBtn.isVisible())) await closeBtn.click();
    }
  });

  // Also verify Accounts sub-tabs wrap without horizontal overflow & Sidebar brand doesn't overlap collapse handle
  await openViaPalette(page, 'Accounts', 'Accounts & Payments');
  await recordAudit('Accounts -> Sub-tabs wrap & theme check', 350, async () => {
    const clipped = await page.locator('main').first().evaluate((m) => {
      const btns = Array.from(m.querySelectorAll('button'));
      const rec = btns.find((b) => /INVOICE RECEIVABLE/i.test(b.innerText || ''));
      if (!rec) return false;
      const rr = rec.getBoundingClientRect();
      const mr = m.getBoundingClientRect();
      return rr.left < mr.left || rr.right > mr.right + 2;
    });
    expect(clipped).toBe(false);
  });

  // ══════════════════════════════════════════════════════════════════
  // PART 2: WRITE REPORT
  // ══════════════════════════════════════════════════════════════════
  fs.writeFileSync(REPORT_FILE, JSON.stringify(results, null, 2), 'utf-8');
  const pass = results.filter((r) => r.status === 'PASS').length;
  const disabledOk = results.filter((r) => r.status === 'DISABLED_OK').length;
  const issues = results.filter((r) => r.status === 'ISSUE');
  console.log(`\nEXHAUSTIVE AUDIT: ${results.length} checked | ${pass} PASS | ${disabledOk} DISABLED_OK | ${issues.length} ISSUES`);
  for (const r of issues) {
    console.log(`ISSUE: ${r.module}`, {
      errorBoundary: r.errorBoundary,
      mismatch: r.mismatch,
      interactionErr: r.interactionErr,
      pageErrors: r.pageErrors,
      consoleErrors: r.consoleErrors,
      httpErrors: r.httpErrors,
      preview: r.preview,
    });
  }
});
