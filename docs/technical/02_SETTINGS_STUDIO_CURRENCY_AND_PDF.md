# 02 — Settings Studio, Multi-Currency & PDF Engine

This document covers the three major new platform engines added to make the ERP customizable, multi-currency, and capable of producing real downloadable PDFs.

---

## 1. Settings & Branding Studio (`/api/v1/studio`)

### Files
- **Backend:** `backend/app/api/v1/endpoints/studio.py`
- **Frontend:** `src/context/BusinessConfigContext.jsx`, `src/components/admin/SettingsStudioView.jsx`

### Database Tables (created idempotently by `ensure_studio_schema()`)
- **`erp_studio_settings`** (`key VARCHAR PK`, `value_json VARCHAR`, `updated_at TIMESTAMP`): Stores JSON values for company profile, branding color, theme, uploaded asset URLs, tax label/ID, signatory, PDF terms/boilerplate, document prefixes, fiscal year start month, date format, module visibility flags, and leave quotas.
- **`erp_doc_sequences`** (`doc_type VARCHAR PK`, `prefix`, `next_number`, `padding`, `reset_cycle`, `last_period`, `updated_at`): Atomic fiscal-year-aware sequence generator (`PI/2026-27/0001`).

### Routes
| Method | Path | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/v1/studio/branding` | Public | Returns non-sensitive branding (`company_name`, `company_short_name`, `tagline`, `primary_color`, `default_theme`, `base_currency`, `logo_url`, `favicon_url`, `module_flags`) |
| `GET` | `/api/v1/studio/files/{filename}` | Public (path-validated) | Serves uploaded branding images from `backend/uploads/` (blocks `..` & non-matching names) |
| `GET` | `/api/v1/studio/settings` | Bearer | Returns full merged settings object |
| `PUT` | `/api/v1/studio/settings` | `ROLES_EDIT` | Updates allow-listed setting keys in a transaction; syncs `base_currency` flag into `currencies` table |
| `POST` | `/api/v1/studio/upload/{kind}` | `ROLES_EDIT` | Uploads `logo`, `favicon`, `signature`, or `stamp` (`.png/.jpg/.jpeg/.webp/.svg`, ≤ 5 MB) |
| `GET` | `/api/v1/studio/next-number/{doc_type}` | Bearer | Atomically increments and returns `{PREFIX}/{FY}/{SEQ:04d}` |

### Frontend Integration
- `BusinessConfigProvider` runs above `AuthProvider`, dynamically setting `document.title`, `--erp-primary`, and `<link rel="icon">`, and providing `isModuleEnabled(key)`.
- `Sidebar.jsx` renders dynamic logo/name/tagline + Settings Studio button (Admin / Master Editors).
- `AppShell.jsx` gates the floating Copilot pill on `isModuleEnabled('ai_copilot')` (default `false`).

---

## 2. Multi-Currency & Live Auto-Sync FX Engine (`/api/v1/currencies`)

### Files
- **Backend:** `backend/app/core/currency.py`, `backend/app/api/v1/endpoints/currencies.py`
- **Frontend:** `src/context/CurrencyContext.jsx`, `Navbar.jsx` global selector, `SettingsStudioView.jsx` FX tab

### Database Tables (created idempotently by `ensure_currency_schema()`)
- **`currencies`**: `code PK` (ISO-4217), `name`, `symbol`, `decimal_places`, `locale`, `is_base`, `is_active`, `updated_at`.
  - Pre-seeded: `USD` (base), `INR`, `EUR`, `VND` (0 decimals), `AED`, `GBP`.
- **`exchange_rates`**: `id PK`, `from_currency`, `to_currency`, `rate DOUBLE`, `rate_type`, `effective_date`, `source` (`SEED`, `MANUAL`, `AUTO:open.er-api.com`, `AUTO:frankfurter.app`), `created_at`.

### Routes
| Method | Path | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/v1/currencies` | Bearer | Active currencies (`?include_inactive=true`), `baseCurrency`, and `latestRates` map |
| `POST` | `/api/v1/currencies` | `BANKMASTERS_EDIT` / `ROLES_EDIT` | Upsert/enable ISO-4217 currency |
| `PUT` | `/api/v1/currencies/{code}` | same | Update metadata, toggle active, or set new base currency |
| `GET` | `/api/v1/currencies/rates` | Bearer | Latest rates map + historical rate records |
| `POST` | `/api/v1/currencies/rates` | Write perm | Record manual FX rate override (preserved during auto-sync) |
| `POST` | `/api/v1/currencies/sync` | Write perm | Live auto-sync from `open.er-api.com` (fallback `frankfurter.app`); preserves existing rates on offline/failure |
| `GET` | `/api/v1/currencies/convert` | Bearer | `?amount=100&from=USD&to=INR` → returns rate + converted value |

### Core Helpers (`backend/app/core/currency.py`)
- `get_base_currency()`, `get_latest_rates_map(base)`, `get_rate(from, to)` (direct, inverse, or triangulated via base).
- `convert_amount(amount, from, to, override_rate)`.
- `aggregate_money(rows, amount_key, currency_key, target_currency)` → returns `(base_total, by_currency_dict)` to eliminate mixed-currency summation bugs.

### Frontend `useCurrency()` Hook
Exposes `currencies`, `baseCurrency`, `displayCurrency`, `setDisplayCurrency`, `rates`, `getRate`, `convert`, `formatMoney(amount, currencyCode)`, `formatInDisplay(amount, fromCode)`, `syncRates()`, `syncing`, `refreshCurrencies()`.

### Next Enhancement
- Add explicit `currency`, `exchange_rate`, `base_amount` columns to the remaining 17 legacy tables (products/partners numeric migration, payroll, assets, journal_entries) and post automated realized FX gain/loss lines on cross-rate invoice settlements.

---

## 3. ReportLab PDF Engine (`/api/v1/pdf`)

### Files
- **Backend:** `backend/app/api/v1/endpoints/pdf.py` (dependency: `reportlab>=4.2.0`, `pillow`)
- **Frontend:** `api.downloadPdf(path, fallbackFilename)` in `src/services/api.js`

### Design Highlights
- Pure Python (zero OS Pango/Cairo requirements — reliable on macOS, Linux, Docker, Windows).
- Dynamically reads company profile, brand hex color, logo, signature, tax label/ID, signatory, terms, and footer disclaimer from `get_studio_settings()`.
- Repeats table headers across multi-page tables (`repeatRows=1`).
- Computes real **SHA-256** hash of generated PDF bytes and returns it in the `X-Document-SHA256` response header.
- Returns `Content-Disposition: attachment; filename="..."` with `application/pdf`.

### All 14 Live PDF Endpoints
| Endpoint | Source Table(s) | UI Button Wired |
|---|---|---|
| `GET /api/v1/pdf/proforma-invoice/{pi_id}` | `proforma_invoices`, `proforma_invoice_items` | `ProformaInvoiceView` (`PreviewPIModal`) |
| `GET /api/v1/pdf/purchase-order/{po_id}` | `purchase_orders`, `purchase_order_items` | `ProcurementView` (`PurchaseOrderPDFModal`) |
| `GET /api/v1/pdf/grn/{grn_id}` | `goods_receipt_notes`, `grn_items` | Ready (API) |
| `GET /api/v1/pdf/sales-order/{so_id}` | `sales_orders`, `sales_order_items` | `FinanceView` (`SalesOrderPDFModal`) |
| `GET /api/v1/pdf/invoice/{invoice_id}` | `sales_invoices`, `invoice_items` | `FinanceView` (`SalesInvoicePDFModal`) |
| `GET /api/v1/pdf/note/{note_id}` | `debit_credit_notes` | `DebitCreditNotesView` (row PDF button) |
| `GET /api/v1/pdf/payment/{payment_id}` | `accounts_payments` | `AccountsView` (row PDF button) |
| `GET /api/v1/pdf/payslip/{record_id}` | `payroll_records` | `EmployeePortal` (Salary Slip Modal) |
| `GET /api/v1/pdf/hr-letter/{emp_id}` | `employees` + query params | `DocumentGeneratorModal` |
| `GET /api/v1/pdf/buyer-aging` | Live `sales_invoices` aging report | `BuyerAgingReportView` |
| `GET /api/v1/pdf/inventory-report` | `warehouse_inventory` (`warehouse_name`, `stock_mt`) | Ready (API) |
| `GET /api/v1/pdf/asset-handover/{asset_id}` | `assets` | `AssetManagement` (row Handover PDF button) |
| `GET /api/v1/pdf/executive-summary` | Live `sales_orders`, `purchase_orders`, `sales_invoices`, `warehouse_inventory` | `MainDashboard`, `ExecutivePresentationModal` |
| `GET /api/v1/pdf/sample-preview` | Live `studio` settings | `SettingsStudioView` |

> **Daily Auto-Sync FX:** `backend/app/main.py` runs `_daily_fx_sync_loop()` on startup and every 24 hours, refreshing active pairs from `open.er-api.com` (fallback `frankfurter.app`). The top navbar includes a manual `↻` sync button with live status feedback.
