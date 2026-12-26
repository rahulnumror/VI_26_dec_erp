# ERP Technical Documentation Suite

> **Codebase:** `VI_22_nd_dec/` (React 18 + Vite 5 + Tailwind CSS 3 | FastAPI + DuckDB + ReportLab)  
> **Live API Inventory:** **260 paths / 398 operations** across **32 endpoint modules** (verified from `GET /api/v1/openapi.json`)  
> **Companion User Guides:** [ERP Master User Guide & SOP](../ERP_MASTER_USER_SOP.md) · [Modern UI & Workspace UX Guide](../UI_UX_AND_WORKSPACE_GUIDE.md)

## Documentation Index

| # | Document | Covers |
|---|---|---|
| 00 | [Architecture Overview & Production Guide](00_ARCHITECTURE_OVERVIEW.md) | Stack, Mermaid request flow, auth/RBAC barriers, DuckDB manager & transaction model, PostgreSQL migration path, env vars, security & deployment checklist |
| 01 | [Auth, RBAC & Administration](01_AUTH_RBAC_AND_ADMIN.md) | `/auth/*`, `/admin/*`, **25 system roles / 415 permissions** (incl. 12 `WORKSPACE UX` perms), `AuthContext`, `rbac.js`, `LoginPage`, `UserManagementView`, `MastersAdminView` |
| 02 | [Settings Studio, Multi-Currency & PDF Engine](02_SETTINGS_STUDIO_CURRENCY_AND_PDF.md) | `/studio/*`, `/currencies/*`, `/pdf/*`, file uploads, atomic document sequencing, `BusinessConfigContext`, `CurrencyContext`, `SettingsStudioView` |
| 03 | [Trade, Procurement & Operations](03_TRADE_PROCUREMENT_AND_OPERATIONS.md) | `/proforma-invoices/*`, `/trade/*`, `/procurement/*`, `/operations/*`, `ProformaInvoiceView`, `TradeView`, `ProcurementView`, `OrderExecutionView`, `OrderExecutionModal`, `LoadingExecutionModal`, `DriverEntryView` |
| 04 | [Inventory, Products & Partners](04_INVENTORY_PRODUCTS_AND_PARTNERS.md) | `/inventory/*`, `/products/*`, `/partners/*`, `WarehouseInventory`, `ProductCatalog`, `PartnersView` |
| 05 | [Finance, Accounts, Transactions & Reports](05_FINANCE_ACCOUNTS_AND_TRANSACTIONS.md) | `/finance/*`, `/accounts/*`, `/transactions/*`, `/reports/*`, `/dashboard/*` (incl. `business-insights` & date-range filters), multi-currency Buyer Aging, `MainDashboard` Module Pulse Cards, `ImportDashboard` |
| 06 | [HR, Payroll, Assets & Workspace](06_HR_PAYROLL_ASSETS_AND_WORKSPACE.md) | `/employees/*`, `/attendance/*`, `/overtime/*`, `/payroll/*`, `/performance/*`, `/recruitment/*`, `/assets/*`, `/calendar/*`, `/tasks/*`, `HrDashboard`, `EmployeeList`, `EmployeeProfile`, `DocumentGeneratorModal`, `AttendanceView`, `PayrollView`, `PerformanceView`, `RecruitmentView`, `EmployeePortal`, `AssetManagement`, `RealtimeCalendar`, `TodoPlanner` |

## Additional Platform Modules & Guides
- `backend/app/api/v1/endpoints/workspace_ux.py` — Unified Approval Inbox (`/workspace-ux/approval-inbox`), Record Activity Timeline & `@mentions` (`record_activity_notes`), Record Quick-View preview, and Setup Readiness checklist.
- `backend/app/api/v1/endpoints/docs.py` — Markdown Docs Center API (`/docs`, `/content`, `/search`, `/download`) plus DuckDB-backed **Enhancement Plans & Dev Learning Log** (`/docs/enhancements`, table `doc_enhancement_plans`).
- `backend/app/api/v1/endpoints/builder.py`, `platform.py`, `enterprise.py`, `attachments.py`, `search.py` — Low-Code App Builder, workflow controls, attachments, and global search.
- Companion Docs: [Low-Code App Builder Guide](../sops/LOW_CODE_APP_BUILDER_GUIDE.md) · [AI Agent Architecture](../AI_AGENT_ARCHITECTURE.md) · [UI Platform Change Log](../CHANGELOG_UI.md).

## Shared Frontend Core Files
- `src/App.jsx` — Root provider stack (`ThemeProvider` → `BusinessConfigProvider` → `FeedbackProvider` → `AuthProvider` → `CurrencyProvider` → `AuthenticatedApp`; `CurrencyProvider` sits inside `AuthProvider` to prevent pre-auth `/currencies` `401` calls).
- `src/services/api.js` — Fetch wrapper (`/api/v1` via Vite proxy in dev, `VITE_API_URL` in prod), envelope unwrapping, `downloadPdf()`, FX/Studio/Docs/Workspace-UX/Enhancement helpers.
- `src/index.css` — Theme CSS variables (`aurora`, `indigo`, `obsidian`, etc.), `Cozy / Compact` density rules, sidebar accordions/Title Case/tinted icon chips, glassmorphic pop-up/toast/shimmer keyframes, `:has(.print-document)` print stylesheet.
- `src/components/ui/` — Shared UI kit (`Button`, `Badge`, `Card`, `PageHeader`, `KpiCard`, `Tabs` with `More ▾` single-row overflow, `Drawer`, `Modal`, `FeedbackProvider` with frosted countdown toasts + rich confirm/alert dialogs, `States`, `FormField`, `HelpHint`).
- `src/components/common/DataTable.jsx` — Sticky header, density tokens, column visibility toggle, auto status quick-filter chips, `Save View` presets (`localStorage`), sorting, pagination, safe CSV export.
- `src/components/layout/` — `AppShell.jsx` (explicit `calc(100% - sidebar)` width math, Back/Forward history stack, `⌘K` / `⌘J` / `⌘\` / `Alt+←→` shortcuts), `Navbar.jsx` (responsive `< 1400px` search icon, `+ New` Quick-Create, Approval Inbox bell, density toggle, FX switcher), `Sidebar.jsx` (App icon expand/collapse toggle, module search, collapsible accordions, Pinned/Recent shortcuts, collapsed-only interactive hover flyouts), `ApprovalInboxDrawer.jsx`, `RecordQuickViewDrawer.jsx`, `CommandPalette.jsx`.
- `src/components/docs/` — `DocsCenterView.jsx` & `EnhancementPlansPanel.jsx` (live Markdown reader + editable DuckDB Enhancement Plans & Dev Learning Log).
- `src/components/dashboard/` — `MainDashboard.jsx` (Executive Brief, Needs Attention Today, `Revenue vs. Purchase Spend Trend`, Partner Concentration, Modern Module Pulse Cards, Role Workspace switcher, Global Period filter), `OnboardingChecklist.jsx`, `PieDonutChart.jsx`, `ExecutivePresentationModal.jsx`, `ImportDashboard.jsx`.
- `src/components/copilot/AiCopilotDrawer.jsx` — **Live DuckDB-backed AI Copilot (`⌘J`)** with API source citations, live quick prompts, Copy Response, and 1-click module CTAs (zero hardcoded placeholder data).
