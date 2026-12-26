# 05 — Finance, Accounts, Transactions & Reports

---

## 1. Finance & Accounting (`/api/v1/finance`)
- **Backend:** `backend/app/api/v1/endpoints/finance.py`, `models/finance.py`
- **Frontend:** `src/components/finance/FinanceView.jsx`, `BuyerAgingReportView.jsx`, `DebitCreditNotesView.jsx`
- **Tables:** `sales_orders`, `sales_order_items`, `chart_of_accounts`, `journal_entries`, `sales_invoices`, `invoice_items`, `payment_entries`, `debit_credit_notes`

### Endpoints (17)
- Sales Orders: `GET/POST /sales-orders`, `GET/DELETE /sales-orders/{so_id}`, `PATCH /sales-orders/{so_id}/status`
- Chart of Accounts: `GET/POST /chart-of-accounts`
- Journal Entries: `GET/POST /journal-entries`
- Sales Invoices: `GET/POST /invoices`
- Payments: `GET/POST /payments`
- Debit / Credit Notes: `GET/POST /notes`
- Summary & Aging: `GET /summary`, `GET /buyer-aging` (**now live SQL**)
- **PDFs:** `GET /api/v1/pdf/sales-order/{so_id}`, `/invoice/{invoice_id}`, `/note/{note_id}`, `/buyer-aging`

### Key Fixes Applied
- **`GET /api/v1/finance/summary`:** Now converts and aggregates Sales Orders, Invoices, and Payments into `base_currency` via `aggregate_money()`.
- **`GET /api/v1/finance/buyer-aging`:** Live aging buckets (`0-30`, `31-60`, `61-90`, `90+` days) calculated from unpaid/partially paid `sales_invoices`, plus `byCurrency` breakdown.
- **Multi-Currency UI:** `useCurrency()` wired across `FinanceView.jsx` (Dashboard, SO/Invoice/GL tables, `AddAccountModal` currency selector, PDF modals), `BuyerAgingReportView.jsx`, `DebitCreditNotesView.jsx` (with currency selector & `/pdf/note/{id}` button), `AccountsView.jsx` (with currency/FX rate inputs & `/pdf/payment/{id}` voucher button), and `TransactionsView.jsx`.
- **RBAC Write Guards:** Mutating routes in `finance.py`, `accounts.py`, and `transactions.py` strictly enforce `*_CREATE`/`*_EDIT`/`*_DELETE`/`*_APPROVE` permissions (no read-only `*_ACCESS` bypass).

### Remaining Backlog
- Enforce double-entry balance check (`sum(debit) == sum(credit)`) on journal postings.
- Check/convert currency during `create_payment()` invoice allocation and post realized FX Gain/Loss.
- Add `PUT`/`DELETE` for SOs/Invoices/COA/Notes and wire `api.createJournalEntry` UI modal.
- Wire `onExportCsv` prop in `SalesOrderList`/`InvoiceList` onto `DataTable`.

---

## 2. Accounts & Payments (`/api/v1/accounts`)
- **Backend:** `backend/app/api/v1/endpoints/accounts.py`
- **Frontend:** `src/components/accounts/AccountsView.jsx`
- **Table:** `accounts_payments`

### Endpoints (3)
- `GET /api/v1/accounts/payments` (filters: `type`, `direction`, `status`, `search`)
- `POST /api/v1/accounts/payments`
- `PATCH /api/v1/accounts/payments/{payment_id}/status?status=`
- **PDF:** `GET /api/v1/pdf/payment/{payment_id}`

### Key Fixes Applied
- Fixed `pfx_map` mismatch: accepts both `ADVANCE_PI`/`ADVANCE_PO` and `ADVANCE_PAYMENT_PI`/`ADVANCE_PAYMENT_PO` → generates `ADV-PI-*` / `ADV-PO-*` correctly.
- Replaced colliding timestamp-modulo IDs with `uuid4().hex[:8]`.
- Removed read-only `ACCOUNTS_EXPORT_ALL_PAYMENT_ACCESS` from write/status guards.
- `AccountsView.jsx` now filters `ALL_PAYMENT` by `tradeScope` (`EXPORT`/`IMPORT`) and alerts on failed API calls.

---

## 3. Transactions & Ledgers (`/api/v1/transactions`)
- **Backend:** `backend/app/api/v1/endpoints/transactions.py`
- **Frontend:** `src/components/transactions/TransactionsView.jsx`
- **Table:** `transactions_ledger`

### Endpoints (10)
- Core: `GET/POST /ledger`, `PATCH /ledger/{entry_id}/status?status=`
- Convenience read routes: `/buyer-ledger`, `/supplier-ledger`, `/vendor-ledger`, `/employee-ledger`, `/employee-expense`, `/office-expense`, `/salary-payment`

### Key Fixes Applied
- Removed hardcoded `badge: 1` on `EMPLOYEE_EXPENSE`.
- Fixed falsy `0` balance rendering (`item.balance ?? ...`).
- Wired dead `handleStatusUpdate` to inline **`POST`** action button for unposted entries.

---

## 4. Analytics, Reports & Dashboards (`/api/v1/reports`, `/api/v1/dashboard`)
- **Backend:** `backend/app/api/v1/endpoints/reports.py`, `dashboard.py`
- **Frontend:** `src/components/analytics/ReportsView.jsx`, `MainDashboard.jsx`, `ImportDashboard.jsx`, `PieDonutChart.jsx`

### Endpoints (8)
- `GET /api/v1/reports/export-revenue` — live DuckDB aggregation using `aggregate_money(..., base_currency)` with `exportByCurrency` and `importByCurrency`.
- `GET /api/v1/reports/audit-logs` — live DuckDB query over `admin_access_logs`.
- `GET/POST/DELETE /api/v1/reports/client-audits` — **now live DuckDB** (`client_audits` table).
- `GET /api/v1/dashboard/executive-summary` — 100% live DuckDB multi-currency KPIs (supports optional `?start_date=&end_date=`).
- `GET /api/v1/dashboard/business-insights` — live monthly billed revenue vs. PO commitments (`Net Spread`) and Top 5 Buyers / Suppliers concentration leaderboards (supports optional `?start_date=&end_date=`).
- `GET /api/v1/dashboard/presentation-charts` — live chart series for the 5-slide fullscreen Executive Presentation Deck.
- `GET /api/v1/dashboard/import-summary?category=&year=` — 100% live DuckDB backend powering `ImportDashboard.jsx`.

### Recent Multi-Currency & UX Fixes
- **`GET /api/v1/finance/buyer-aging`:** Now converts every unpaid invoice to the company **base currency** (`currency`, `byCurrency`, per-row `source_currencies`) so `MainDashboard`, `BuyerAgingReportView`, and `GET /api/v1/pdf/buyer-aging` reconcile identically.
- **`MainDashboard.jsx`:** Upgraded with **Needs Attention Today**, **Executive Brief**, **Revenue vs. Purchase Spend Trend (`Net Spread`)**, **Partner Concentration**, **Modern Module Pulse Cards** (clickable drill-down chips & category pills), **Role Workspace Switcher**, **Global Period Filter**, and **Setup Readiness Checklist**.

### Key Fixes Applied
- `ReportsView.jsx`: Removed `FALLBACK_ANALYTICS`, `FALLBACK_AUDIT_LOGS`, and `FALLBACK_CLIENT_AUDITS`; wired live **Record Audit** modal on `VISITS` tab and fixed `isVisits` `useEffect` reset.
- `AppShell.jsx`: Passes `activeSubTab` to `ReportsView` and enforces `isModuleEnabled()` fallback screen for disabled modules.
- `MainDashboard.jsx` & `ExecutivePresentationModal.jsx`: 100% live data, fullscreen 5-slide boardroom deck (`←`/`→`/`Space`/`F`/`Esc`, auto-play, print, **Download PDF** via `/pdf/executive-summary`).
- `ImportDashboard.jsx`: Rebuilt from static mock into 100% live backend-driven dashboard with real category/year filters, clickable KPIs, live hubs/POs, CSV export, and `useCurrency()`.
- `PieDonutChart.jsx`: React `useId()` filter IDs, dark-mode theme vars, `??` zero-safety, wired `onSliceClick`/`onDetailsClick`.
