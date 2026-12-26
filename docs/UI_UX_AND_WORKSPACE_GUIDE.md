# Modern UI, Executive Insights & Workspace UX Guide

This guide documents the enterprise UI system, executive analytics, multi-currency reporting fixes, RBAC `WORKSPACE UX` permissions/roles, and market-leader usability upgrades built into the ERP.

---

## 1. Visual System & Layout Density

- **Themes (configured in Settings Studio):**
  - **Aurora Light:** Spatial frosted-glass light surfaces with soft indigo/sky accents.
  - **Obsidian Dark:** High-contrast dark dot-matrix surface with dark-mode-safe semantic badges, icons, and pills.
- **Density Toggle (`Cozy` / `Compact`) in the top navbar:**
  - Switches `data-density` on `<html>` (persisted in `localStorage` under `erp_ui_density_v1`).
  - **Cozy:** Relaxed padding (`32px` dashboard padding, `10px 14px` table cells, `13px` table font).
  - **Compact:** High-density mode (`12px` dashboard padding, `12px` card padding, `5px 10px` table cells, `11.5px` table font) across dashboards, cards, and all non-print tables. PDF/print layouts are excluded.

---

## 2. Executive Dashboard & Business Intelligence

All metrics on `MainDashboard` are 100% live from DuckDB — zero hardcoded placeholder values.

1. **Top KPI Row:** Sales Orders, Invoiced Revenue (with outstanding balance), Purchase Orders, and Active Workforce.
2. **Needs Attention Today:** Live clickable queues (`SO approvals pending`, `PO approvals pending`, `Overdue AR (61+ days)`, `Pending customs`) plus Quick Actions (`Sales Orders`, `Purchase Orders`, `Stock Levels`, `AR Aging Report`).
3. **Executive Brief:**
   - **Cash Collection Rate** bar (`Collected` vs `Due`).
   - **Receivables Aging Split** stacked bar (`0–30d`, `31–60d`, `61+d`).
   - Plain-English computed top product and top region takeaways.
4. **Revenue vs. Purchase Spend Trend (`GET /api/v1/dashboard/business-insights`):**
   - Monthly grouped bar chart comparing billed invoice revenue vs. PO commitments in the active display currency.
   - Displays **`Net Spread`** (billed revenue minus PO spend — distinct from accounting COGS gross margin because unsold inventory is excluded).
5. **Partner Concentration Leaderboard (`Buyers | Suppliers`):**
   - Live Top 5 buyers (with invoice count, share `%`, and outstanding/settled status) and Top 5 suppliers (PO count, spend, share `%`).
6. **Live Module Overview (Modern Module Pulse Cards):**
   - Flipped **Title → Hero Metric → Mini Segmented Status Bar → Clickable Sub-Chips** layout.
   - Filterable by `All`, `Commercial`, `Supply Chain`, and `Directory & HR`.
   - Every breakdown chip routes straight into its filtered sub-tab (`sales_orders`, `invoices`, `buyer_aging`, `purchase_orders`, `pi_purchase`, `suppliers`).

### Multi-Currency Buyer Aging Fix
- `GET /api/v1/finance/buyer-aging` converts every unpaid invoice into the company **base currency** while preserving `byCurrency` and per-row `source_currencies`.
- `GET /api/v1/pdf/buyer-aging` formats all totals using the report's base currency.
- `MainDashboard`, `BuyerAgingReportView`, and PDF reports all reconcile to the exact same value.

---

## 3. Navigation & Left Sidebar Redesign

- **Single App Icon Toggle:** Removed the duplicate navbar hamburger **and** the floating circular `<` / `>` border slider; click the **App icon (`ER` / company logo)** or press **`⌘\`** / **`Ctrl+\`** to smoothly expand/collapse the sidebar.
- **Back & Forward History (`<` | `>` in Navbar):** Tracks visited screens and sub-tabs (up to 30 entries) with **`Alt+←`** and **`Alt+→`** shortcuts.
- **Market-Leader Sidebar UX:**
  - Embedded **`Filter modules…`** quick search box to filter any module or sub-item instantly.
  - **Title Case friendly names** replacing shouty ALL-CAPS labels.
  - **Collapsible accordion section groups** persisted in `localStorage` so only active/needed groups stay open.
  - **Rich hover info & interactive flyout menus** (`position: fixed`, never clipped): hovering any module shows its title, category, description, and direct quick-jump links when collapsed.
  - **Pinned Favorites & Recent 5:** `★ Pin page` stores personal shortcuts at the top of the sidebar.

---

## 4. The 10 Market-Leader UX Features

| Feature | Permission Code | Dedicated Role | Where It Lives |
|---|---|---|---|
| Global `+ New` Quick-Create | `QUICK_CREATE_ACCESS` | `QUICK_CREATE_USER` (`19`) | Top Navbar |
| Unified Approval & Alerts Inbox | `APPROVAL_INBOX_ACCESS` / `APPROVAL_INBOX_ACTION` | `APPROVAL_INBOX_APPROVER` (`20`) | Navbar Bell Drawer (`GET/POST /workspace-ux/approval-inbox`) |
| Pinned Favorites & Recent 5 | `SIDEBAR_FAVORITES_ACCESS` | `SIDEBAR_PERSONALIZER` (`21`) | Top of Sidebar |
| Role-Specific Home Switcher | `ROLE_WORKSPACE_ACCESS` | `ROLE_WORKSPACE_USER` (`22`) | Dashboard Lens Bar (`Executive · Sales · Procurement · Finance · Warehouse`) |
| Single-Row `More ▾` Tabs | Built-in | All Users | `src/components/ui/Tabs.jsx` (`ResizeObserver`) |
| Quick Filter Pills & Saved Views | Built-in | All Users | `src/components/common/DataTable.jsx` (`localStorage` presets) |
| Slide-Over Record Quick-View Drawer | `RECORD_DRAWER_ACCESS` | `RECORD_DRAWER_VIEWER` (`23`) | Global Drawer (`erp:open_record_drawer` event) |
| Global Date-Range Filter | `GLOBAL_DATE_FILTER_ACCESS` | `ROLE_WORKSPACE_USER` (`22`) | Dashboard Period Bar (`All Time · MTD · QTD · YTD · Custom`) |
| Record Activity Timeline (Chatter) | `ACTIVITY_TIMELINE_ACCESS` / `ACTIVITY_TIMELINE_CREATE` | `ACTIVITY_COLLABORATOR` (`24`) | Inside Record Drawer (`record_activity_notes` DuckDB table) |
| First-Run Setup Checklist & `<HelpHint />` | `ONBOARDING_CHECKLIST_ACCESS` | `ONBOARDING_GUIDE_USER` (`25`) | Dashboard top strip (auto-collapses at `6/6` live milestones) |

Executive dashboard insights and concentration leaderboards are gated by `EXECUTIVE_INSIGHTS_ACCESS` and `PARTNER_CONCENTRATION_ACCESS` (role **`EXECUTIVE_INSIGHTS_VIEWER`**, ID `18`). **`ADMIN`** and **`IV_ADMIN`** automatically receive all 12 `WORKSPACE UX` permissions.

---

## 5. Dev Enhancement Plans & Learning Log

Developers and Admins can use the **Enhancement Plans & Dev Notes** tab inside the Documentation Center (`GET/POST/PATCH/DELETE /api/v1/docs/enhancements`) to:

- Capture new UI, performance, or architecture enhancement ideas.
- Track status (`IDEA` → `PLANNED` → `IN_PROGRESS` → `DONE`) and priority (`LOW` · `MEDIUM` · `HIGH`).
- Record **Dev Learning Notes** explaining *why* a change was made, key trade-offs, and patterns to reuse.

---

## 6. Pop-Ups, Alert Boxes, Responsive Navbar & Live AI Copilot

- **Glassmorphic Feedback & Pop-Ups (`FeedbackProvider.jsx`, `Modal.jsx`, `Drawer.jsx`):**
  - Frosted toasts positioned at `top-[68px] right-4` (clearing both Navbar and AI Copilot pill) with hover-pausable countdown progress bar, copy-error button, optional action button, and `ai` sparkle tone.
  - Rich confirm and alert dialogs (`feedback.confirm` / `feedback.alert`) with tinted semantic icon badge, optional inline `hint` callout, and `Enter` / `Escape` keyboard support.
  - Modals and drawers use `backdrop-blur`, inner rim highlights, optional `icon` / `badge` / `tone="ai"` headers, and smooth entrance keyframes (`index.css`).
- **Live AI Copilot (`AiCopilotDrawer.jsx`, shortcut `⌘J` / `Ctrl+J`):**
  - Replaces static placeholder data with **100% live DuckDB queries** (`Executive Brief`, `Overdue AR`, `Pending Approvals`, `Setup Status`, and free-text `GET /api/v1/search`).
  - Displays verified API source citation chips, live KPI cards, Copy Response, Reset chat, and 1-click navigation CTAs.
- **Responsive Horizontal Navbar (`AppShell.jsx`, `Navbar.jsx`):**
  - Main area uses explicit `width: calc(100% - 258px)` (expanded) / `calc(100% - 72px)` (collapsed) so horizontal bars and `Tabs` never overflow.
  - Below `1400px` (`1024px`, `1280px`, `1366px`), search shows as a compact `🔍` icon trigger; at `1400px+` it expands to the full `Search records… ⌘K` pill.
  - Top KPI row uses `sm:grid-cols-2 xl:grid-cols-4` so `1024px` renders a balanced 2×2 grid without truncating currency totals.
  - Sidebar floating flyout menu displays **only** when collapsed (`isCollapsed === true`), never blocking expanded workspaces.
