# Enterprise ERP — Master User Guide & Standard Operating Procedure (SOP)

> **Version:** 2.0 (Post-Audit & Customization Release)  
> **Applies To:** All ERP users — Administrators, Sales, Procurement, Operations, Warehouse/QC, Finance/Accounts, HR/Payroll, Drivers, and Employees  
> **Application URLs (Local Dev):** Frontend `https://localhost:3000/` • API & Swagger Docs `https://localhost:8000/docs`

---

## Table of Contents

1. [Purpose & Scope](#1-purpose--scope)
2. [First-Time Setup & Login](#2-first-time-setup--login)
3. [Customizing the ERP for Your Business (Settings Studio)](#3-customizing-the-erp-for-your-business-settings-studio)
4. [Multi-Currency & Auto-Sync FX Rates SOP](#4-multi-currency--auto-sync-fx-rates-sop)
5. [Downloading Official PDFs & CSV Reports](#5-downloading-official-pdfs--csv-reports)
6. [Role-Based Access Control (RBAC) & User Management](#6-role-based-access-control-rbac--user-management)
7. [End-to-End Business Workflow Overview](#7-end-to-end-business-workflow-overview)
8. [Module-by-Module Operating Procedures](#8-module-by-module-operating-procedures)
   - 8.1 Executive & Import Dashboards
   - 8.2 Proforma Invoices (PI) → Sales Order (SO)
   - 8.3 Trade Contracts, Shipments & Containers
   - 8.4 Procurement: Purchase Orders (PO) & GRNs
   - 8.5 Operations: Order Execution, Loading & Driver Entries
   - 8.6 Warehouse & Inventory Management
   - 8.7 Product Catalog & Partners Directory
   - 8.8 Finance: Sales Orders, Invoices, CoA, Journals, Debit/Credit Notes & Buyer Aging
   - 8.9 Accounts & Payments Pipeline
   - 8.10 Transactions & Financial Ledgers
   - 8.11 HR Dashboard, Employee Directory & Profiles
   - 8.12 Attendance, Leaves, Shifts, Overtime & Timesheets
   - 8.13 Payroll Runs, Payslips & Bank Files
   - 8.14 Performance, OKRs & 9-Box Appraisals
   - 8.15 Recruitment & Onboarding
   - 8.16 Employee Self-Service Portal
   - 8.17 Asset Management
   - 8.18 Real-Time Calendar & Task Planner (Workspace)
   - 8.19 Reports & Audit Logs
9. [Current Preview / Mock Areas to Be Aware Of](#9-current-preview--mock-areas-to-be-aware-of)
10. [Daily / Weekly / Monthly Operational Checklists](#10-daily--weekly--monthly-operational-checklists)
11. [Troubleshooting & FAQ](#11-troubleshooting--faq)

---

## 1. Purpose & Scope

This Standard Operating Procedure (SOP) explains **how to set up, customize, operate, and govern** the ERP day-to-day. It is written for business owners, department leads, and end users — no coding knowledge is required.

For developers and technical owners maintaining the codebase, see the companion [Technical Documentation Suite](technical/README.md).

---

## 2. First-Time Setup & Login

### 2.1 Accessing the Application
1. Ensure both servers are running:
   - **Backend (FastAPI + DuckDB):** `https://localhost:8000` (health check: `/api/v1/health`)
   - **Frontend (Vite + React):** `https://localhost:3000`
2. On first visit in your browser, accept the self-signed local development HTTPS certificate warning (`Advanced` → `Proceed to localhost`).
3. On the **Sign In** screen, enter your corporate **Email Address** and **Password**, then click **Sign In**.
   - Use the **eye icon** to verify your password before submitting.
   - In development mode (`ENV=development`), quick-fill buttons populate email addresses only — you must always type the password.
   - In production mode (`ENV=production`), development accounts are automatically hidden.

### 2.2 Navigation Basics
- **Left Sidebar:** Permission-filtered module tree. Click the collapse arrow to maximize screen space; active modules highlight automatically.
- **Top Navbar:**
  - **Module switcher dropdown** (quick jump across major modules)
  - **Display Currency selector + FX Auto-Sync icon** (switches your view currency globally)
  - **Theme Switcher** (`Aurora Blue Modern`, `Executive Indigo`, `Midnight Aurora Dark`)
  - **Live Session Timer** (optional toggle)
  - **Profile / Account Switcher** (Admins can test other roles safely) & **Sign Out**

> **Important Security Note:** Role switching (`Test Role` / `POST /api/v1/auth/switch`) is strictly restricted to **Executive Administrators** (`ADMIN` / `IV_ADMIN`). Non-admin users receive `403 Forbidden`.

---

## 3. Customizing the ERP for Your Business (Settings Studio)

Admins and users with `ROLES_EDIT` can click **Settings Studio** at the bottom of the left sidebar to rebrand and configure the entire ERP **from the UI — zero code edits required**.

### Tab 1: Company & Branding
1. Update **Legal Company Name**, **Short Brand / Sidebar Label**, **Tagline**, **Website**, **Official Email**, **Phone**, and **Registered Business Address**.
2. Set your **Tax ID Label** (e.g., `GSTIN`, `VAT No`, `TIN`, `Tax Code`) and **Tax Registration Number**.
3. Enter **Authorized Signatory Name** and **Signatory Designation** (printed automatically on every generated PDF).
4. Pick your **Brand Accent Color** (updates both UI primary buttons and PDF header/table colors) and **Default Theme**.
5. Upload your branding images (PNG/JPG/WebP/SVG, max 5 MB each):
   - **Company Logo** (shown on Login Page, Sidebar, and PDF letterheads)
   - **Favicon / Icon** (browser tab icon)
   - **Authorized Signature** (embedded on PDFs)
   - **Company Stamp / Seal**
6. Click **Save Settings**. The browser title, sidebar, login screen, and PDF generator update immediately.

### Tab 2: Currencies & FX
See [Section 4](#4-multi-currency--auto-sync-fx-rates-sop) below.

### Tab 3: PDF Templates & Terms
1. Customize boilerplate **Terms & Conditions** for:
   - Proforma Invoices (`PI`)
   - Purchase Orders (`PO`)
   - Commercial Sales Invoices (`INV`)
2. Edit the **Global PDF Footer Disclaimer**.
3. Click **Download Branded Sample PDF** to immediately inspect a live ReportLab-generated PDF using your current logo, color, address, tax label, currency, and terms.

### Tab 4: Numbering & Fiscal Year
1. Select your **Fiscal Year Start Month** (e.g., `January`, `April` for India/UK, `July`, or `October`).
2. Select your **Display Date Format** (`YYYY-MM-DD`, `DD-MM-YYYY`, `MM/DD/YYYY`).
3. Customize document prefixes (`PI`, `PO`, `GRN`, `SO`, `INV`, `DN`, `CN`, `PAY`, `LED`, `ELP`, `DRV`, `EMP`).
4. Click **Test #** on any prefix to verify atomic sequence generation (e.g., `PI/2026-27/0001`).

### Tab 5: Modules & HR Quotas
1. Toggle unused modules **on/off** (for example, turn off `AI Copilot` until a live LLM backend is connected, or hide `Import Dashboard` if your business is domestic only).
2. Set your company's default **Annual / Sick / Casual Leave Quotas**.
3. Click **Save Settings**.

---

## 4. Multi-Currency & Auto-Sync FX Rates SOP

### 4.1 Pre-Enabled Currencies
Out of the box, the ERP ships with **6 active ISO-4217 currencies**:
- `USD` (US Dollar — default base reporting currency)
- `INR` (Indian Rupee)
- `EUR` (Euro)
- `VND` (Vietnamese Dong — 0 decimals)
- `AED` (UAE Dirham)
- `GBP` (British Pound)

### 4.2 Daily FX Auto-Sync Procedure
1. Click the **refresh icon (`↻`)** next to the Currency selector in the top Navbar **OR** open **Settings Studio → Currencies & FX → Auto-Sync Live FX Rates**.
2. The backend queries free live public exchange-rate providers (`open.er-api.com`, automatic fallback to `frankfurter.app` if unreachable) and saves effective-dated rates into the `exchange_rates` table.
3. If the server is offline, existing saved rates are preserved safely with no errors or data loss.

### 4.3 Adding a New Currency
1. Open **Settings Studio → Currencies & FX → Add / Update Currency**.
2. Enter the 3-letter ISO-4217 **Code** (e.g., `SGD`, `JPY`, `CAD`), **Name**, and **Symbol** (`S$`, `¥`, `C$`).
3. Click **Enable Currency**.

### 4.4 Manual Exchange Rate Override
1. Under **Manual FX Rate Override**, enter `FROM` (e.g., `USD`), `TO` (e.g., `INR`), and the contracted/bank **Rate**.
2. Click **Save Rate**. Manual entries are preserved separately and are **not** overwritten by daily auto-sync.

### 4.5 Switching Base Reporting Currency
1. In **Settings Studio → Currencies & FX**, change **Base Reporting Currency** to your legal reporting currency (e.g., `INR` or `USD`).
2. Click **Save Settings**.
3. Run **Auto-Sync Live FX Rates** immediately afterward to populate pairs relative to the new base currency.

---

## 5. Downloading Official PDFs & CSV Reports

### 5.1 Real Downloadable PDFs (ReportLab Engine)
The ERP generates **true, selectable, downloadable A4 `.pdf` files** server-side (not fragile screenshots). Every downloaded PDF includes:
- Your live Company Logo, Name, Address, Tax ID, Contact Details & Brand Color from **Settings Studio**
- Repeating table headers across multi-page documents
- Formatted amounts in the document's currency
- Embedded Authorized Signature (if uploaded)
- Footer with generation timestamp, page numbers, and real `X-Document-SHA256` checksum header

**Available PDF Download Buttons / Endpoints:**

| Document | UI Location | Backend Endpoint |
|---|---|---|
| Proforma Invoice (PI) | `Proforma Invoices → Preview → DOWNLOAD PDF` | `GET /api/v1/pdf/proforma-invoice/{pi_id}` |
| Purchase Order (PO) | `Procurement → View/PDF → Download PDF` | `GET /api/v1/pdf/purchase-order/{po_id}` |
| Goods Receipt Note (GRN) | API / Swagger | `GET /api/v1/pdf/grn/{grn_id}` |
| Sales Order (SO) | `Finance → Sales Orders → Preview → Download PDF` | `GET /api/v1/pdf/sales-order/{so_id}` |
| Commercial Sales Invoice | `Finance → Invoices → Preview → Download PDF` | `GET /api/v1/pdf/invoice/{invoice_id}` |
| Debit / Credit Note | API / Swagger | `GET /api/v1/pdf/note/{note_id}` |
| Payment Voucher | API / Swagger | `GET /api/v1/pdf/payment/{payment_id}` |
| Employee Payslip | `Employee Portal → Payroll → Slip → Download PDF` | `GET /api/v1/pdf/payslip/{record_id}` |
| HR Letters (Offer / Increment / Relieving) | `Employee Profile / Performance → Generate Letter → Download PDF` | `GET /api/v1/pdf/hr-letter/{emp_id}?doc_type=...` |
| Buyer AR Aging Report | `Finance → Buyer Aging → Download PDF Report` | `GET /api/v1/pdf/buyer-aging` |
| Warehouse Inventory Report | API / Swagger | `GET /api/v1/pdf/inventory-report` |
| Asset Handover Receipt | API / Swagger | `GET /api/v1/pdf/asset-handover/{asset_id}` |
| Branded Sample Preview | `Settings Studio → Preview Branded PDF` | `GET /api/v1/pdf/sample-preview` |

### 5.2 Browser Print & CSV Exports
- **Browser Print (`window.print()`)** now works cleanly across every modal with `.print-document` (PI, PO, SO, Invoice, Order Execution, HR Letters, F&F Statements, Timesheet Audits, Payslips) without printing blank pages.
- **CSV Exports** automatically include UTF-8 BOM (for Excel compatibility), exclude `ACTIONS` columns, escape embedded quotes, and neutralize spreadsheet formula-injection characters (`=`, `+`, `-`, `@`).

---

## 6. Role-Based Access Control (RBAC) & User Management

Admins manage access inside **User Management** (`PERMISSIONS`, `ROLES`, `USERS` tabs):

1. **Create / Edit Permissions:** Fine-grained codes following `<MODULE>_<ACTION>` (e.g., `EXPORTPIS_CREATE`, `EXPORTPIS_CONFIRM_ACCESS`, `EXPORTPIS_DELETE`).
2. **Create / Edit Roles:** Bundle permissions into roles (`ADMIN`, `CFO`, `SALES`, `PURCHASE`, `OPERATIONS`, `QC`, `WAREHOUSE_MANAGER`, `HR`, `ACCOUNTANT`, `ACCOUNT_PAYMENT`, `ACCOUNT_EXPENSE`, `IMPORT_MANAGER`, `DRIVER`, `EMPLOYEE`, or custom roles).
3. **Create / Edit Users:** Assign a primary role, optional secondary roles, department, and `ACTIVE`/`INACTIVE` status.
   - Users set to `INACTIVE` are immediately blocked from logging in and viewing any module.
4. **Bulk Import Users (CSV):** Download/prepare a CSV with user rows and specify a **strong temporary password** (no weak hardcoded defaults).
5. **Testing a Role (Admin Only):** Admins may click **Test Role** in the `USERS` table to verify what a specific role sees in the sidebar and tabs. Sign out or switch back to Admin when done.

---

## 7. End-to-End Business Workflow Overview

```mermaid
flowchart LR
    PI["1. Proforma Invoice (Sales)"] --> SO["2. Sales Order (Finance)"]
    SO --> PO["3. Purchase Order (Procurement)"]
    PO --> GRN["4. Goods Receipt Note (GRN)"]
    GRN --> INVT["5. Warehouse Inventory"]
    SO --> OPS["6. Order Execution & Shipping"]
    SO --> INV["7. Commercial Invoice"]
    INV --> PAY["8. Payment Collection & Ledger"]
    PAY --> RPT["9. Buyer Aging & Revenue Reports"]
```

---

## 8. Module-by-Module Operating Procedures

### 8.1 Executive & Import Dashboards
- **Main Dashboard:** Review high-level sales, procurement, HR, and operational donut charts and navigate directly into modules.
- **Import Dashboard:** Currently marked **`DEMO PREVIEW`** (static preview metrics). Use Procurement, Operations, and Finance for live figures.

### 8.2 Proforma Invoices (PI) → Sales Order (SO)
1. Go to **Proforma Invoice**.
2. Click **Create PI**, select Buyer, Bank, Incoterms, Ports, Payment Terms, Exchange Rate, and Advance (`FLAT` or `PERCENT`).
3. Add line items (select Product, enter Quantity, Unit, Rate). Totals, Advance deduction, Balance Due, and secondary VND equivalent recalculate automatically.
4. Save → Preview → **DOWNLOAD PDF** to send to the buyer.
5. Once confirmed by the buyer, transition status (`DRAFT → CONFIRMED → APPROVED`).
6. Click **Convert to SO** to create a linked Commercial Sales Order with exact quantities, rates, and terms.

### 8.3 Trade Contracts, Shipments & Containers
1. Open **Export / Import Operations**.
2. Create **Contracts** (`EXPORT` or `IMPORT`), record **Shipments** (vessel, ports, BL, ETD/ETA), and monitor **Containers** (reefer/dry status).
3. Update container statuses as cargo moves through loading, sailing, customs, and delivery.

### 8.4 Procurement: Purchase Orders (PO) & GRNs
1. Open **Procurement → Purchase Orders**.
2. Click **New PO**, select supplier, currency, delivery date, incoterms, payment terms, and line items.
3. Progress the PO lifecycle: `DRAFT → APPROVED → SENT → RECEIVED`.
4. Download the official **PO PDF** or **Export CSV** for supplier dispatch.
5. When goods arrive, create a **Goods Receipt Note (GRN)** capturing Ordered, Received, Accepted, and Rejected quantities plus QC status.

### 8.5 Operations: Order Execution, Loading & Driver Entries
1. Open **Order Execution** to track execution milestones, document submissions, and delivery claims.
2. Export CSV manifests (ensure you check the active tab).
3. **Note:** Container Loading Slips (`LoadingExecutionModal`) and **Driver Entries** currently retain local state/mock rows — back them up externally until Phase 2 persistence is enabled.

### 8.6 Warehouse & Inventory Management
1. Open **Warehouse Inventory**.
2. Register new stock lots (`item_code`, warehouse, category, quantity in MT, reorder level).
3. Review **Transactions** and **Damages** tabs. Export CSV anytime or download the Inventory PDF via `/api/v1/pdf/inventory-report`.

### 8.7 Product Catalog & Partners Directory
- **Product Catalog:** Add/Edit/Delete SKUs. KPI cards (total MT and top categories) calculate live from your database. Click **EXPORT CATALOG** to download CSV.
- **Partners (Buyers / Suppliers / Brokers):** Add/Edit/Delete partner records with country, payment terms, credit limit, and contact details.

### 8.8 Finance: Sales Orders, Invoices, CoA, Journals, Debit/Credit Notes & Buyer Aging
- **Overview:** Asset/Liability/Equity/Income/Expense totals exclude group parent accounts to prevent double-counting.
- **Sales Orders:** Manage lifecycle (`DRAFT → CONFIRMED → INVOICED → PARTIALLY_PAID → PAID`). Download official **SO PDF**.
- **Sales Invoices:** Issue invoices from SOs and download **Commercial Sales Invoice PDF**.
- **Chart of Accounts & Journal Entries:** Maintain accounts and post ledger entries.
- **Debit / Credit Notes:** Issue adjustments referencing invoices/orders.
- **Buyer Aging Report:** Calculated **live** from unpaid/partially paid `sales_invoices` into `0-30`, `31-60`, `61-90`, and `90+` day buckets. Click **Download PDF Report** for credit reviews.

### 8.9 Accounts & Payments Pipeline
1. Open **Accounts & Payments**.
2. Toggle `EXPORT` / `IMPORT` scope and sub-tab (`EXPORT_EXPENSE`, `INVOICE_RECEIVABLE`, `ADVANCE_PAYMENT_PI`, `PURCHASE_PAYABLE`, `ADVANCE_PAYMENT_PO`, `TRUCKING_PAYMENT`, `CONTAINER_PAYMENT`, `ALL_PAYMENT`).
3. Record payment details (party, bank, mode, reference, amount) and approve/settle status.

### 8.10 Transactions & Financial Ledgers
1. Open **Transactions** (`GENERAL`, `EMPLOYEE`, `VENDOR`, `BUYER`, `SUPPLIER`, `EMPLOYEE_EXPENSE`, `OFFICE_EXPENSE`, `SALARY_PAYMENT`).
2. Record debit/credit lines and click **POST** to finalize draft entries.

### 8.11 HR Dashboard, Employee Directory & Profiles
1. Open **HR Dashboard** for workforce summary, attendance breakdown, and pending leave approvals.
2. Open **Employee Directory** to onboard/edit/deactivate staff and export CSV.
3. Click an employee to open **Employee Profile** (`Overview`, `Attendance`, `Leaves`, `Payroll`, `Onboarding`, `History`, `Compliance`, `Exit & F&F`):
   - Toggle onboarding checklist items (persisted live with automatic rollback on error).
   - Print **F&F Settlement Statement** (shows live IT / Finance / Admin clearance status).
   - Click **Generate Official Letter** to preview, print, or **Download PDF** (`Offer`, `Increment`, `Relieving`).

### 8.12 Attendance, Leaves, Shifts, Overtime & Timesheets
- Review daily attendance logs, approve/reject leaves, assign shifts, and approve overtime hours.
- Review weekly timesheets (zero-hour days now display accurately as `0h` instead of `8h`), print audit slips cleanly, and export CSV.

### 8.13 Payroll Runs, Payslips & Bank Files
1. Configure each employee's salary structure (basic, allowances, statutory deductions).
2. Run **Generate Payroll** for the target month (e.g., `December 2026`). Approved overtime logs are scoped to the matching month.
3. Review totals, **Approve** the run, and **Download Bank Transfer CSV**. (If the backend fails, the app now clearly reports an error instead of downloading fake bank data.)
4. Employees and HR can view, print, and **Download PDF Payslips**.

### 8.14 Performance, OKRs & 9-Box Appraisals
- Track quarterly OKRs/goals, submit competency appraisals (unified rubric scoring across `okr_achievement`, `functional_quality`, `collaboration_values`, `innovation_efficiency`, `learning_agility`, `strategic_leadership`), calibrate into the 9-Box grid, export CSVs, and launch **Increment Letters**.

### 8.15 Recruitment & Onboarding
- Manage job requisitions, track candidates across ATS stages (`APPLIED → SCREENING → INTERVIEW → OFFER → HIRED / REJECTED`), schedule interviews, and convert hired candidates to employees.

### 8.16 Employee Self-Service Portal
- Employees view their own attendance, leave balances, weekly timesheets, exit status, and **download real PDF payslips** (Gross Pay now accurately includes approved `overtime_pay`).

### 8.17 Asset Management
- Track fixed assets and asset types (`GET`/`POST`/`PUT`/`DELETE`), branch assignments, and export CSV via the toolbar.

### 8.18 Real-Time Calendar & Task Planner (Workspace)
- **Calendar:** Opens on today's actual system date, supports AM/PM → 24-hour event creation with distinct end times, and syncs holidays.
- **Todo Planner / My Day:** Create tickets (`ASSIGNED → ACCEPTED → IN_PROGRESS → ON_HOLD → COMPLETED / REOPENED`), add comments, hold with reason, and close with resolution notes.

### 8.19 Reports & Audit Logs
- **Export Revenue Report:** Live DuckDB aggregation over `sales_orders` and `purchase_orders` with per-currency breakdown.
- **Audit Logs:** Live query over `admin_access_logs`.
- **Client Visits:** Currently static preview records.

---

## 9. Current Preview / Mock Areas to Be Aware Of

Before relying on these for audited financial or operational decisions, note:
- `Import Dashboard` (labeled **`DEMO PREVIEW`**)
- `AI Copilot Drawer` (labeled **`Demo / Preview Mode`**, disabled by default in **Settings Studio**)
- `Procurement` → **Supplier PIs** & **Production Plans** tabs (browser memory only)
- `Operations` → **Loading Slips** modal & **Driver Entries** (local state only)
- `Reports` → **Client Visits** tab (static preview)
- Some `Main Dashboard` spotlight numbers still display baseline placeholders until wired to live aggregates.

---

## 10. Daily / Weekly / Monthly Operational Checklists

### Daily
- [ ] Click **FX Auto-Sync (`↻`)** in the top Navbar (or verify latest rates in Settings Studio).
- [ ] Sales: Confirm open Proforma Invoices, download PDFs, and convert approved PIs to Sales Orders.
- [ ] Procurement / Warehouse: Confirm incoming PO deliveries and record GRNs / stock lots.
- [ ] HR / Ops: Review pending leave requests, overtime approvals, and assigned tickets.

### Weekly
- [ ] Finance: Review live **Buyer Aging Report PDF** and follow up on `31-60` / `61-90` / `90+` overdue accounts.
- [ ] Operations: Audit container statuses, document submissions, and open claims.
- [ ] Managers: Approve submitted weekly timesheets.

### Monthly
- [ ] HR / Payroll: Verify approved overtime logs for the month → Run Payroll → Approve → Download Bank Transfer CSV → Distribute PDF Payslips.
- [ ] Finance: Post pending ledger entries, reconcile multi-currency bank accounts, review Export Revenue analytics.
- [ ] Admin: Back up `backend/data/soilex.duckdb` and `backend/uploads/` to secure off-machine storage (stop the backend briefly while copying the DuckDB file to avoid lock errors).

---

## 11. Troubleshooting & FAQ

| Issue | Likely Cause | Fix |
|---|---|---|
| Browser shows "Your connection is not private" | Self-signed dev HTTPS cert | Click `Advanced → Proceed to localhost` (both `:3000` and `:8000`) |
| `FX sync unavailable` message | No internet access on backend host | Rates are safely preserved; check network or add manual rate overrides in Settings Studio |
| PDF download shows `401 Unauthorized` | Session expired | Sign out and sign back in |
| Button returns `403 Forbidden` | Role lacks write permission | Ask Admin to grant the required `*_CREATE` / `*_EDIT` / `*_DELETE` permission in User Management |
| `DuckDB IOException: Conflicting lock` | Two Python processes opening `soilex.duckdb` | Stop duplicate backend processes; run a single uvicorn worker on DuckDB (or migrate to PostgreSQL for multi-worker production) |
| Need to remove unused modules from sidebar | Business doesn't use them | Open **Settings Studio → Modules & HR Quotas**, uncheck modules, and click **Save Settings** |
| Forgot how to revert a theme or color | Customized accent color | Open **Settings Studio → Company & Branding**, reset color to `#0284c7`, choose `Aurora Blue Modern`, and click **Save Settings** |

---

## Quick Department Handout SOPs
- [Admin & Settings Studio Quick SOP](sops/ADMIN_AND_SETTINGS_STUDIO_SOP.md)
- [Sales Team SOP](sops/SALES_TEAM_SOP.md)
- [Purchase Team SOP](sops/PURCHASE_TEAM_SOP.md)
- [Operations & Driver SOP](sops/OPERATIONS_AND_DRIVER_SOP.md)
- [Warehouse & QC SOP](sops/WAREHOUSE_AND_QC_SOP.md)
- [Finance & Accounts SOP](sops/FINANCE_AND_ACCOUNTS_SOP.md)
- [HR & Admin SOP](sops/HR_AND_ADMIN_SOP.md)
- [Employee Self-Service SOP](sops/EMPLOYEE_SELF_SERVICE_SOP.md)
