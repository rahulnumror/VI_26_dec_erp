import hashlib
import os
import re
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from fastapi.responses import FileResponse
from pydantic import BaseModel

from ....core.config import BASE_DIR
from ....core.database import db_manager
from ....core.deps import require_permissions, get_current_user
from ....models.common import ApiResponse

router = APIRouter(prefix="/studio", tags=["Settings & Branding Studio"])

UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_UPLOAD_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".svg"}
ALLOWED_UPLOAD_KINDS = {"logo", "favicon", "signature", "stamp"}

DEFAULT_SETTINGS: Dict[str, Any] = {
    "company_name": "Your Company Name",
    "company_short_name": "ERP",
    "tagline": "Enterprise Resource Planning",
    "address": "Your Business Address, City, Country",
    "phone": "+00 000 000 0000",
    "email": "info@yourcompany.com",
    "website": "https://yourcompany.com",
    "tax_label": "Tax ID / GST / VAT",
    "tax_id": "TAX-ID-000000",
    "signatory_name": "Authorized Signatory",
    "signatory_title": "Director",
    "primary_color": "#0284c7",
    "default_theme": "aurora",
    "base_currency": "USD",
    "fiscal_year_start_month": 4,
    "date_format": "YYYY-MM-DD",
    "logo_url": "",
    "favicon_url": "",
    "signature_url": "",
    "stamp_url": "",
    "terms_pi": "1. Prices are valid for 15 days from date of issue.\n2. Payment terms as mutually agreed.\n3. Goods remain property of seller until paid in full.",
    "terms_po": "1. Please confirm receipt of this Purchase Order within 48 hours.\n2. Goods must match agreed quality specifications.\n3. Invoices must quote the PO number.",
    "terms_invoice": "1. Please remit payment using the bank details provided.\n2. Late payments may attract interest as per agreed terms.",
    "footer_note": "Computer-generated document. Subject to company terms and jurisdiction.",
    "doc_prefixes": {
        "PI": "PI",
        "PO": "PO",
        "GRN": "GRN",
        "SO": "SO",
        "INV": "INV",
        "DN": "DN",
        "CN": "CN",
        "PAY": "PAY",
        "LED": "LED",
        "ELP": "ELP",
        "DRV": "DRV",
        "EMP": "EMP",
    },
    "module_flags": {
        "import_dashboard": True,
        "proforma_invoice": True,
        "export": True,
        "import": True,
        "procurement": True,
        "operations": True,
        "customs_clearance": True,
        "inventory": True,
        "finance": True,
        "transactions": True,
        "accounts": True,
        "products": True,
        "partners": True,
        "hr": True,
        "payroll": True,
        "assets": True,
        "performance": True,
        "recruitment": True,
        "reports": True,
        "visits": True,
        "driver_entry": True,
        "workspace": True,
        "calendar": True,
        "ai_copilot": False,
    },
    "leave_quotas": {
        "annual": 18,
        "sick": 12,
        "casual": 6,
    },
    "fx_auto_sync": True,
    "pdf_layout": {
        "preset": "modern",
        "show_logo": True,
        "show_stamp": True,
        "show_signature": True,
        "show_bank_details": True,
        "show_terms": True,
        "show_footer_meta": True,
    },
    "menu_labels": {},
}


def ensure_studio_schema():
    db_manager.execute_write(
        """
        CREATE TABLE IF NOT EXISTS erp_studio_settings (
            key VARCHAR PRIMARY KEY,
            value_json VARCHAR NOT NULL,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        """
    )
    db_manager.execute_write(
        """
        CREATE TABLE IF NOT EXISTS erp_doc_sequences (
            doc_type VARCHAR PRIMARY KEY,
            prefix VARCHAR NOT NULL,
            next_number INTEGER DEFAULT 1,
            padding INTEGER DEFAULT 4,
            reset_cycle VARCHAR DEFAULT 'YEARLY',
            last_period VARCHAR DEFAULT '',
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        """
    )


def get_studio_settings() -> Dict[str, Any]:
    ensure_studio_schema()
    merged = {**DEFAULT_SETTINGS}
    rows = db_manager.execute_query("SELECT key, value_json FROM erp_studio_settings")
    import json

    for r in rows:
        k = r["key"]
        try:
            merged[k] = json.loads(r["value_json"])
        except Exception:
            merged[k] = r["value_json"]
    # Seed initial company_name from existing admin_company_profiles if never saved
    if not rows:
        comp = db_manager.execute_one(
            "SELECT name_en, address_en, phone, email, logo_url, favicon_url FROM admin_company_profiles LIMIT 1"
        )
        if comp:
            if comp.get("name_en"):
                merged["company_name"] = comp["name_en"]
            if comp.get("address_en"):
                merged["address"] = comp["address_en"]
            if comp.get("phone"):
                merged["phone"] = comp["phone"]
            if comp.get("email"):
                merged["email"] = comp["email"]
            if comp.get("logo_url"):
                merged["logo_url"] = comp["logo_url"]
            if comp.get("favicon_url"):
                merged["favicon_url"] = comp["favicon_url"]
    return merged


def get_next_document_number(doc_type: str) -> str:
    """Atomic configurable sequence generator: e.g. PI/2026-27/0001."""
    ensure_studio_schema()
    import json

    dt = doc_type.strip().upper()
    settings = get_studio_settings()
    prefixes = settings.get("doc_prefixes") or {}
    fy_start = int(settings.get("fiscal_year_start_month") or 4)
    now = datetime.now()
    fy_label = (
        f"{now.year}-{str(now.year + 1)[-2:]}"
        if now.month >= fy_start
        else f"{now.year - 1}-{str(now.year)[-2:]}"
    )

    with db_manager.transaction() as tx:
        row = tx.execute(
            "SELECT prefix, next_number, padding, reset_cycle, last_period FROM erp_doc_sequences WHERE doc_type = ?",
            [dt],
        ).fetchone()
        if not row:
            prefix = prefixes.get(dt, dt)
            seq = 1
            padding = 4
            tx.execute(
                """
                INSERT INTO erp_doc_sequences (doc_type, prefix, next_number, padding, reset_cycle, last_period)
                VALUES (?, ?, ?, ?, 'YEARLY', ?)
                """,
                [dt, prefix, 2, padding, fy_label],
            )
        else:
            prefix, next_num, padding, reset_cycle, last_period = row
            prefix = prefixes.get(dt, prefix)
            if reset_cycle == "YEARLY" and last_period != fy_label:
                seq = 1
            else:
                seq = int(next_num or 1)
            tx.execute(
                """
                UPDATE erp_doc_sequences
                SET prefix = ?, next_number = ?, last_period = ?, updated_at = CURRENT_TIMESTAMP
                WHERE doc_type = ?
                """,
                [prefix, seq + 1, fy_label, dt],
            )
    return f"{prefix}/{fy_label}/{str(seq).zfill(int(padding))}"


@router.get("/branding")
def get_public_branding():
    """Public non-sensitive branding endpoint for LoginPage, Sidebar, Navbar & PDFs."""
    s = get_studio_settings()
    return ApiResponse(
        data={
            "company_name": s.get("company_name"),
            "company_short_name": s.get("company_short_name"),
            "tagline": s.get("tagline"),
            "primary_color": s.get("primary_color"),
            "default_theme": s.get("default_theme"),
            "base_currency": s.get("base_currency"),
            "date_format": s.get("date_format"),
            "leave_quotas": s.get("leave_quotas"),
            "logo_url": s.get("logo_url"),
            "favicon_url": s.get("favicon_url"),
            "module_flags": s.get("module_flags"),
            "pdf_layout": s.get("pdf_layout"),
            "menu_labels": s.get("menu_labels") or {},
        }
    )


@router.get("/settings", dependencies=[Depends(get_current_user)])
def get_all_studio_settings():
    return ApiResponse(data=get_studio_settings())


class StudioSettingsUpdate(BaseModel):
    updates: Dict[str, Any]


@router.put(
    "/settings",
    dependencies=[Depends(require_permissions("ROLES_EDIT"))],
)
def update_studio_settings(payload: StudioSettingsUpdate):
    ensure_studio_schema()
    import json

    allowed_keys = set(DEFAULT_SETTINGS.keys())
    with db_manager.transaction() as tx:
        for key, value in payload.updates.items():
            if key not in allowed_keys:
                continue
            val_json = json.dumps(value)
            existing = tx.execute("SELECT key FROM erp_studio_settings WHERE key = ?", [key]).fetchone()
            if existing:
                tx.execute(
                    "UPDATE erp_studio_settings SET value_json = ?, updated_at = CURRENT_TIMESTAMP WHERE key = ?",
                    [val_json, key],
                )
            else:
                tx.execute(
                    "INSERT INTO erp_studio_settings (key, value_json) VALUES (?, ?)",
                    [key, val_json],
                )

    # Also sync base currency selection into currencies table if changed
    if "base_currency" in payload.updates:
        bc = str(payload.updates["base_currency"]).strip().upper()
        if len(bc) == 3:
            exists = db_manager.execute_one("SELECT code FROM currencies WHERE code = ?", [bc])
            if exists:
                with db_manager.transaction() as tx:
                    tx.execute("UPDATE currencies SET is_base = FALSE")
                    tx.execute("UPDATE currencies SET is_base = TRUE, is_active = TRUE WHERE code = ?", [bc])

    if "module_flags" in payload.updates:
        from ....core.module_gate_middleware import invalidate_module_flags_cache
        invalidate_module_flags_cache()

    return ApiResponse(data=get_studio_settings(), message="Business settings updated successfully")


@router.post(
    "/upload/{kind}",
    dependencies=[Depends(require_permissions("ROLES_EDIT"))],
)
async def upload_branding_asset(kind: str, file: UploadFile = File(...)):
    ensure_studio_schema()
    import json

    k = kind.strip().lower()
    if k not in ALLOWED_UPLOAD_KINDS:
        raise HTTPException(status_code=400, detail=f"Invalid asset kind. Allowed: {sorted(ALLOWED_UPLOAD_KINDS)}")

    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_UPLOAD_EXTS:
        raise HTTPException(status_code=400, detail=f"Unsupported image format. Allowed: {sorted(ALLOWED_UPLOAD_EXTS)}")

    content = await file.read()
    if len(content) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File size exceeds 5 MB limit")

    safe_name = f"{k}_{uuid.uuid4().hex[:10]}{ext}"
    dest = UPLOAD_DIR / safe_name
    dest.write_bytes(content)

    public_url = f"/api/v1/studio/files/{safe_name}"
    setting_key = f"{k}_url"
    with db_manager.transaction() as tx:
        existing = tx.execute("SELECT key FROM erp_studio_settings WHERE key = ?", [setting_key]).fetchone()
        if existing:
            tx.execute(
                "UPDATE erp_studio_settings SET value_json = ?, updated_at = CURRENT_TIMESTAMP WHERE key = ?",
                [json.dumps(public_url), setting_key],
            )
        else:
            tx.execute(
                "INSERT INTO erp_studio_settings (key, value_json) VALUES (?, ?)",
                [setting_key, json.dumps(public_url)],
            )
    return ApiResponse(data={"kind": k, "url": public_url, "filename": safe_name}, message=f"{k.title()} uploaded successfully")


@router.get("/files/{filename}")
def serve_uploaded_asset(filename: str):
    if not re.match(r"^[A-Za-z0-9_.-]+$", filename) or ".." in filename:
        raise HTTPException(status_code=400, detail="Invalid filename")
    path = (UPLOAD_DIR / filename).resolve()
    if not str(path).startswith(str(UPLOAD_DIR.resolve())) or not path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(path)


@router.get("/next-number/{doc_type}", dependencies=[Depends(get_current_user)])
def preview_or_issue_number(doc_type: str):
    return ApiResponse(data={"doc_type": doc_type.upper(), "number": get_next_document_number(doc_type)})
