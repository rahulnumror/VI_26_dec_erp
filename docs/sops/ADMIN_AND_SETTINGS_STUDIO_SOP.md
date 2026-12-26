# Admin & Settings Studio — Quick Reference SOP

> **Owner:** Executive Administrator / System Owner  
> **Location:** Sidebar → **Settings Studio** (`settings_studio`), **User Management** (`user_mgmt`), **System Masters** (`masters`)

## 1. Rebrand the ERP for Your Business (5 Minutes)
1. Open **Settings Studio → Company & Branding**.
2. Enter your **Legal Company Name**, **Short Name**, **Tagline**, **Address**, **Email**, **Phone**, **Website**, **Tax ID Label & Number**, and **Signatory Name / Title**.
3. Pick your **Brand Accent Color** and **Default Theme**.
4. Upload **Logo**, **Favicon**, **Signature**, and **Stamp** (PNG/JPG/WebP/SVG, ≤ 5 MB).
5. Click **Save Settings** → Click **Preview Branded PDF** to verify your letterhead.

## 2. Configure Multi-Currency & Live FX Auto-Sync
1. Open **Settings Studio → Currencies & FX**.
2. Confirm your **Base Reporting Currency** (default `USD`).
3. Click **Auto-Sync Live FX Rates** (pulls from `open.er-api.com`, fallback `frankfurter.app`).
4. Add any additional ISO-4217 currency (`Code`, `Name`, `Symbol`) as needed.
5. Enter **Manual FX Rate Overrides** for contracted bank rates — manual entries are never overwritten by auto-sync.

## 3. Configure Document Numbering & Fiscal Year
1. Open **Settings Studio → Numbering & Fiscal Year**.
2. Set **Fiscal Year Start Month** (`January`, `April`, `July`, or `October`) and **Date Format**.
3. Update prefixes (`PI`, `PO`, `GRN`, `SO`, `INV`, `DN`, `CN`, `PAY`, `LED`, `ELP`, `DRV`, `EMP`).
4. Click **Test #** to confirm the generated sequence (e.g., `PI/2026-27/0001`).

## 4. Customize PDF Terms, Modules & Leave Quotas
- **PDF Templates & Terms:** Edit PI, PO, Invoice terms and global footer note → **Save Settings** → **Download Branded Sample PDF**.
- **Modules & HR Quotas:** Toggle unused modules off (e.g., `AI Copilot`, `Import Dashboard`) and set Annual / Sick / Casual leave quotas.

## 5. User & Access Administration
- Manage permissions, roles, and users under **User Management**.
- Set departing staff to `INACTIVE` immediately.
- Never share Admin credentials; use **Test Role** (Admin-only) to verify role views.

## 6. Monthly Backup Routine
1. Stop the FastAPI backend process cleanly (DuckDB holds a single-file lock while running).
2. Copy `backend/data/soilex.duckdb` and `backend/uploads/` to a dated backup archive.
3. Restart the backend and verify `https://localhost:8000/api/v1/health` returns `"status": "online"`.
