# 04 — Inventory, Products & Partners

---

## 1. Warehouse & Inventory (`/api/v1/inventory`)
- **Backend:** `backend/app/api/v1/endpoints/inventory.py`, `models/inventory.py`
- **Frontend:** `src/components/inventory/WarehouseInventory.jsx`
- **Tables:** `warehouse_inventory`, `warehouse_transactions`, `warehouse_damages`

### Endpoints (6)
- `GET/POST /api/v1/inventory/items`
- `GET/POST /api/v1/inventory/transactions`
- `GET/POST /api/v1/inventory/damages`
- **PDF:** `GET /api/v1/pdf/inventory-report`

### Remaining Backlog
- Replace `UNIQUE(item_code)` with composite `(item_code, warehouse)` so the same SKU can exist across multiple warehouses.
- Add `PUT`/`PATCH`/`DELETE` routes (models already exist) and wrap stock adjustments inside `db_manager.transaction()`.
- Wire UI modals for Stock In, Delivery, Delivery Note, Returns, and Damages (`api.createWarehouseTransaction` / `api.createWarehouseDamage` already exist).
- Load warehouse dropdowns from `/api/v1/admin/master-warehouses` and align categories with `ProductCatalog`.
- Add `currency` column alongside `unit_cost_usd`.

---

## 2. Product Catalog (`/api/v1/products`)
- **Backend:** `backend/app/api/v1/endpoints/products.py`, `models/product.py`
- **Frontend:** `src/components/products/ProductCatalog.jsx`
- **Table:** `products`

### Endpoints (5)
- `GET/POST /api/v1/products`
- `GET/PUT/DELETE /api/v1/products/{id}`

### Key Fixes Applied
- Replaced all 4 hardcoded KPI cards (`8,290 MT`, `680 MT`, `1,410 MT`, `6,200 MT`) with **live dynamic calculations** from `products`.
- Wired dead **`EXPORT CATALOG`** button to download a sanitized UTF-8 BOM CSV (`product_catalog_YYYY-MM-DD.csv`).

### Remaining Backlog
- Migrate `products.price_mt` from formatted `VARCHAR` (e.g., `"$6,400"`) to numeric `DECIMAL(18,4)` + `currency` column.
- Replace hardcoded category `<option>` lists with a configurable backend master.

---

## 3. Partners Directory (`/api/v1/partners`)
- **Backend:** `backend/app/api/v1/endpoints/partners.py`, `models/partner.py`
- **Frontend:** `src/components/partners/PartnersView.jsx`
- **Table:** `partners`

### Endpoints (5)
- `GET/POST /api/v1/partners` (filter: `type=BUYER|SUPPLIER|BROKER`)
- `GET/PUT/DELETE /api/v1/partners/{id}`

### Key Fixes Applied
- `PartnersView.jsx` now calls typed `api.updatePartner()` and `api.deletePartner()` instead of raw `api._request()`.

### Remaining Backlog
- Add `address`, `tax_code`, `bank_account`, and numeric `credit_limit` + `credit_currency` columns so `ProformaInvoiceView` and `ProcurementView` consume live partner records.
- Compute KPI cards from the full partner list rather than only the active tab.
- Remove dead `search`/`filtered` variables (`DataTable` manages search internally).
