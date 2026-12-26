# 03 — Trade, Procurement & Operations

Covers export/import commercial workflows from Proforma Invoice through Procurement, GRN, Container Logistics, and Order Execution.

---

## 1. Proforma Invoices (`/api/v1/proforma-invoices`)
- **Backend:** `backend/app/api/v1/endpoints/proforma_invoices.py`, `models/proforma_invoice.py`
- **Frontend:** `src/components/trade/ProformaInvoiceView.jsx`
- **Tables:** `proforma_invoices`, `proforma_invoice_items`

### Endpoints (6)
- `GET /api/v1/proforma-invoices` (filters: `status`, `buyer_id`, `search`)
- `GET /api/v1/proforma-invoices/{pi_id}`
- `POST /api/v1/proforma-invoices` (`EXPORTPIS_CREATE`)
- `PUT /api/v1/proforma-invoices/{pi_id}` (`EXPORTPIS_EDIT`) — transactional item replace via `db_manager.transaction()`
- `PATCH /api/v1/proforma-invoices/{pi_id}/status?status=` (`EXPORTPIS_CONFIRM_ACCESS` / `EXPORTPIS_EDIT` / `EXPORTSALESPIS_CLOSE_SHORT`)
- `DELETE /api/v1/proforma-invoices/{pi_id}` (`EXPORTPIS_DELETE`)
- **PDF:** `GET /api/v1/pdf/proforma-invoice/{pi_id}` (wired to **DOWNLOAD PDF** button in `PreviewPIModal`)

### Key Fixes Applied
- `advance_type == 'PERCENT'` now computes `grand_total * (advance / 100)` instead of flat deduction (`_compute_advance_usd()`).
- `PUT` recalculates `grand_total_vnd` and `to_be_paid` whenever totals, FX rate, or advance change (even when `items` is omitted).
- `handleConvertToSalesOrder()` now maps `quantity` & `rate_usd` (with `qty`/`price_usd` fallbacks) and checks API response before alerting success.
- `handleItemChange()` accepts atomic patch objects to eliminate stale-closure overwrites when selecting a product.
- `PreviewPIModal` includes `.print-document`, uses `??` so legitimate `0` balance due renders `$0.00`, and supports real PDF download.
- Create/Edit button label distinguishes `CREATE PROFORMA INVOICE` vs `UPDATE`.

### Remaining Backlog
- Load buyer, bank, and product `<select>` options from `/partners`, `/admin/banks`, and `/products` instead of `SAMPLE_BUYERS`/`SAMPLE_PRODUCTS`.
- Add full currency selector (`USD`/`EUR`/`INR`/`VND`/`AED`/`GBP`) on `proforma_invoices`.

---

## 2. Trade & Logistics (`/api/v1/trade`)
- **Backend:** `backend/app/api/v1/endpoints/trade.py`, `models/trade.py`
- **Frontend:** `src/components/trade/TradeView.jsx`
- **Tables:** `trade_contracts`, `trade_shipments`, `trade_containers`

### Endpoints (7)
- `GET/POST /api/v1/trade/contracts`
- `GET/POST /api/v1/trade/shipments`
- `GET/POST /api/v1/trade/containers`
- `PATCH /api/v1/trade/containers/{id}/status?new_status=`

### Remaining Backlog
- Add `PUT`/`DELETE` for contracts, shipments, and containers; add `currency` column to `trade_contracts` (currently `total_usd`).
- Wire `VIEW`, `TRACK`, and `EXPORT MANIFEST` buttons to real drawers/CSV download and load all 3 tabs for accurate KPIs.

---

## 3. Procurement (`/api/v1/procurement`)
- **Backend:** `backend/app/api/v1/endpoints/procurement.py`, `models/procurement.py`
- **Frontend:** `src/components/procurement/ProcurementView.jsx`
- **Tables:** `purchase_orders`, `purchase_order_items`, `goods_receipt_notes`, `grn_items`, `supplier_pis`, `production_plans`

### Endpoints (16)
- `GET/POST /api/v1/procurement/purchase-orders` (write guards enforce `*_CREATE`)
- `GET/DELETE /api/v1/procurement/purchase-orders/{po_id}` (`*_DELETE` / `ROLES_EDIT`)
- `PATCH /api/v1/procurement/purchase-orders/{po_id}/status` (`*_EDIT` / `*_APPROVE_ACCESS`)
- `GET/POST /api/v1/procurement/grns` (`STOCKIN_GRN_CREATE` / `EXPORTPURCHASEORDERS_EDIT`)
- `GET /api/v1/procurement/summary` (multi-currency aggregated via `aggregate_money` into `base_currency`)
- `GET/POST/PATCH/DELETE /api/v1/procurement/supplier-pis` (**now live DuckDB**)
- `GET/POST/PATCH/DELETE /api/v1/procurement/production-plans` (**now live DuckDB**)
- **PDFs:** `GET /api/v1/pdf/purchase-order/{po_id}` (wired in `PurchaseOrderPDFModal`), `GET /api/v1/pdf/grn/{grn_id}`

### Key Upgrades Applied
- `ProcurementView.jsx`: wired `useCurrency()` across Dashboard, PO List, Create PO Modal (with live FX rate input), GRN selector, Drawer, PO PDF Preview, and Supplier PIs.
- **Supplier PIs** and **Production Plans** are persisted in DuckDB (`supplier_pis`, `production_plans`) with one-time initial seeding if empty.

### Remaining Backlog
- Automatically increment `warehouse_inventory` inside a transaction when creating a GRN.

---

## 4. Operations & Order Execution (`/api/v1/operations`)
- **Backend:** `backend/app/api/v1/endpoints/operations.py`, `models/operations.py`
- **Frontend:** `src/components/operations/OrderExecutionView.jsx`, `OrderExecutionModal.jsx`, `LoadingExecutionModal.jsx`, `DriverEntryView.jsx`
- **Tables:** `order_executions`, `document_submissions`, `delivery_claims`, `loading_slips`, `driver_entries`

### Endpoints (14)
- `GET/POST /api/v1/operations/executions` (write-permission guarded)
- `GET/POST /api/v1/operations/documents` (write-permission guarded)
- `GET/POST /api/v1/operations/claims` (write-permission guarded)
- `GET/POST/PUT/PATCH/DELETE /api/v1/operations/loading-slips` (**now live DuckDB**)
- `GET/POST/PATCH/DELETE /api/v1/operations/driver-entries` (**now live DuckDB**, backend `DRIVER` own-only scoping)

### Key Fixes Applied
- `OrderExecutionView.jsx` (`loading` tab) & `LoadingExecutionModal.jsx`: connected to real `/operations/loading-slips` CRUD (Create / Edit / Delete).
- `OrderExecutionModal.jsx`: Added `.print-document` and wired **Sections 3–5** (Execution, Containers, Document Submission) directly to live DuckDB data with clean empty states.
- `DriverEntryView.jsx`: Replaced hardcoded array with live `/operations/driver-entries` CRUD, `useCurrency()`, and backend + frontend RBAC own-only scoping.

### Remaining Backlog
- Add `PUT`/`PATCH`/`DELETE` endpoints for executions, documents, and claims.
- Wire real BL document file attachments/downloads.
