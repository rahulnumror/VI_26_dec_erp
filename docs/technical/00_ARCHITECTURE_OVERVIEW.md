# 00 — System Architecture Overview & Production Guide

## 1. Technology Stack

| Layer | Technology | Version / Notes |
|---|---|---|
| Frontend | React + Vite + Tailwind CSS | React `18.3.1`, Vite `5.4.21`, Tailwind `3.4.11`, `lucide-react` |
| Backend | FastAPI + Pydantic v2 + Uvicorn | FastAPI `0.168.4`, Python `3.12.15` |
| Database | DuckDB (embedded) | DuckDB `2.0.1` (`backend/data/soilex.duckdb`) via Repository Pattern |
| Auth | JWT (`HS256`, `python-jose`) + `PBKDF2-HMAC-SHA256` | 12-hour access token expiry (`core/security.py`) |
| PDF Engine | ReportLab | `5.2.0` (pure Python, zero native OS deps, `pillow` for logo/signature embedding) |
| FX Sync | `open.er-api.com` (fallback `frankfurter.app`) | Free public endpoints, stdlib `urllib.request`, 8s timeout |
| Local HTTPS | Auto-generated self-signed PEM cert | `certs/localhost-{cert,key}.pem` created by `backend/run.py` |

## 2. Request & Provider Flow

```mermaid
flowchart LR
    U["Browser (https://localhost:3000)"] --> V["Vite Dev Server / Proxy (/api → :8000)"]
    V --> F["FastAPI App (app/main.py)"]
    F --> M["CORS + Auth Barrier (get_current_user)"]
    M --> R["RBAC Dependency (require_permissions)"]
    R --> E["Endpoint Router (253 routes)"]
    E --> REPO["DuckDBRepository / db_manager.transaction()"]
    REPO --> DB[("DuckDB (backend/data/soilex.duckdb)")]
    E --> PDF["ReportLab PDF Builder (pdf.py)"]
    E --> FX["Live FX Sync (open.er-api.com / frankfurter.app)"]
    E --> UP["Uploads (backend/uploads/)"]
```

## 3. Repository Structure

```text
VI_22_nd_dec/
├── src/
│   ├── context/          # ThemeContext, BusinessConfigContext, CurrencyContext, AuthContext
│   ├── services/api.js   # Unified API & PDF download client
│   ├── utils/rbac.js     # Role aliases, fallback matrix, tab permission map
│   └── components/       # 19 feature domains + layout + common
├── backend/
│   ├── run.py            # HTTPS dev cert generator & Uvicorn launcher
│   ├── requirements.txt  # Python dependencies (incl. reportlab>=4.2.0)
│   ├── data/             # DuckDB database file (single-process lock)
│   ├── uploads/          # Uploaded logo, favicon, signature, stamp assets
│   └── app/
│       ├── main.py       # FastAPI app, lifespan schema init & seeding, CORS, /health
│       ├── core/         # config, database, security, deps, permissions, currency
│       ├── db/           # schema_migration.py, seed_data.py
│       ├── models/       # Pydantic request/response schemas
│       ├── repositories/ # base.py (abstract), duckdb_repo.py (validated SQL CRUD)
│       └── api/v1/
│           ├── api.py    # Central router registry
│           └── endpoints/# 25 endpoint modules
└── docs/
    ├── ERP_MASTER_USER_SOP.md
    ├── sops/             # Quick-reference department handouts
    └── technical/        # Module technical documentation (this suite)
```

## 4. Database Layer & Transaction Model

### `DuckDBManager` (`backend/app/core/database.py`)
- Singleton connection manager using `threading.RLock()` (re-entrant lock).
- **`transaction()` context manager:** Executes multi-statement mutations atomically inside `BEGIN TRANSACTION` / `COMMIT` / `ROLLBACK`.
- `execute_script()` executes SQL scripts inside `transaction()`.
- **Important Constraint:** DuckDB enforces an **exclusive file lock per OS process**. Always run **1 Uvicorn worker** on DuckDB and stop the backend before running external backup/migration scripts.

### `DuckDBRepository` (`backend/app/repositories/duckdb_repo.py`)
- Validates every SQL identifier (`table_name`, `id_field`, filter columns, `order_by` column) against `^[A-Za-z_][A-Za-z0-9_]*$`.
- Clamps `limit` (`1..10000`) and `offset` (`>= 0`).
- Rejects unknown columns on `create()` and raises if schema cannot be resolved.
- Supports `allow_null=True` on `update()` when callers need to clear nullable fields.
- Exposes `invalidate_columns_cache()` for use after runtime migrations.

## 5. Response Envelope

Standard endpoints return `ApiResponse[T]`:
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Operation completed successfully",
  "data": { ... },
  "timestamp": "2026-12-22T18:00:00+00:00"
}
```
Exceptions:
- `GET /api/v1/health` returns raw health JSON (handled by `api.js` fallback).
- `GET /api/v1/pdf/*` returns `application/pdf` streaming bytes with `X-Document-SHA256` header.
- `GET /api/v1/payroll/runs/{id}/bank-file` returns `text/csv`.

## 6. Environment Variables (`backend/app/core/config.py`)

| Variable | Default | Production Recommendation |
|---|---|---|
| `ENV` | `development` | Set to `production` |
| `SECRET_KEY` | dev fallback key | Strong random 64-char secret (required when `ENV=production`) |
| `DATABASE_TYPE` | `duckdb` | `postgres` after migrating repository |
| `DATABASE_URL` | `duckdb:///.../soilex.duckdb` | `postgresql://user:pass@host:5432/erp` |
| `ALLOW_DEMO_SWITCH` | `true` in dev, `false` in prod | `false` |
| `EXPOSE_DEMO_LOGIN` | `true` in dev, `false` in prod | `false` |
| `CORS_ORIGINS` | localhost `:3000/:5173/:8000` | Comma-separated exact production origin(s) |
| `VITE_API_URL` (frontend) | `/api/v1` (Vite proxy) | Full API base URL if hosted separately |

## 7. Migrating from DuckDB to PostgreSQL (Free & Open-Source)

PostgreSQL is **100% free** (self-hosted or managed free tiers such as Neon/Supabase). Recommended path before multi-user concurrent production:
1. Create a `PostgresRepository(BaseRepository)` implementing the same interface as `DuckDBRepository`.
2. Switch repository factory (`backend/app/repositories/__init__.py`) based on `settings.DATABASE_TYPE`.
3. Convert `schema_migration.py` into Alembic migrations with real `FOREIGN KEY` constraints and `DECIMAL(18,4)` / `TIMESTAMPTZ` types.
4. Remove duplicated `asset_types` / `assets` `CREATE TABLE` blocks during migration authoring.
5. Migrate `backend/data/soilex.duckdb` rows via CSV/Parquet export → `COPY`.

## 8. Production Security & Hardening Checklist
- [ ] Set `ENV=production`, strong `SECRET_KEY`, `ALLOW_DEMO_SWITCH=false`, `EXPOSE_DEMO_LOGIN=false`.
- [ ] Rotate all seeded demo passwords (`admin123`, `hr123`, `qa123`, `emp123`, etc.) and disable unused demo accounts.
- [ ] Run backend behind a proper TLS reverse proxy (Nginx / Caddy / Cloudflare) with `reload=False`.
- [x] Split read-only `*_ACCESS` permissions out of mutating `POST`/`PUT`/`PATCH`/`DELETE` routes in `admin.py`, `products.py`, `partners.py`, `transactions.py`, `operations.py`, `procurement.py`, `finance.py`, `assets.py`, `inventory.py`, and `reports.py`.
- [x] Full `POST` / `PUT` / `PATCH` / `DELETE` CRUD wired across all 15 editable master tables in `MastersAdminView.jsx` (`access_logs` remains read-only).
- [ ] Add login rate limiting, token revocation/refresh, and real audit-log middleware writing to `admin_access_logs`.
- [ ] Schedule automated backups of the database and `backend/uploads/`.
