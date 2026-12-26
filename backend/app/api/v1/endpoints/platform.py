import json
import re
import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from ....core.database import db_manager
from ....core.deps import require_permissions
from ....models.common import ApiResponse

router = APIRouter(prefix="/platform", tags=["No-Code Platform Studio"])

VALID_ENTITIES = {"product", "partner", "sales_order", "purchase_order", "invoice", "proforma_invoice", "employee", "asset"}
VALID_FIELD_TYPES = {"text", "number", "date", "select", "checkbox", "currency"}
KEY_RE = re.compile(r"^[a-z][a-z0-9_]{1,40}$")


def _ensure_platform_schema():
    db_manager.execute_write("""
        CREATE TABLE IF NOT EXISTS tax_profiles (
            id VARCHAR PRIMARY KEY,
            name VARCHAR NOT NULL,
            code VARCHAR UNIQUE NOT NULL,
            region VARCHAR DEFAULT 'Global',
            tax_type VARCHAR DEFAULT 'VAT',
            rate_percent DOUBLE DEFAULT 0.0,
            is_withholding BOOLEAN DEFAULT FALSE,
            is_active BOOLEAN DEFAULT TRUE,
            components_json VARCHAR,
            description VARCHAR,
            created_at VARCHAR
        )
    """)
    db_manager.execute_write("""
        CREATE TABLE IF NOT EXISTS custom_fields (
            id VARCHAR PRIMARY KEY,
            entity_type VARCHAR NOT NULL,
            field_key VARCHAR NOT NULL,
            label VARCHAR NOT NULL,
            field_type VARCHAR DEFAULT 'text',
            options_json VARCHAR,
            required BOOLEAN DEFAULT FALSE,
            placeholder VARCHAR,
            sort_order INTEGER DEFAULT 0,
            is_active BOOLEAN DEFAULT TRUE,
            created_at VARCHAR
        )
    """)
    db_manager.execute_write("""
        CREATE TABLE IF NOT EXISTS custom_field_values (
            id VARCHAR PRIMARY KEY,
            entity_type VARCHAR NOT NULL,
            entity_id VARCHAR NOT NULL,
            field_key VARCHAR NOT NULL,
            value_text VARCHAR,
            updated_at VARCHAR
        )
    """)
    db_manager.execute_write("""
        CREATE TABLE IF NOT EXISTS approval_rules (
            id VARCHAR PRIMARY KEY,
            name VARCHAR NOT NULL,
            entity_type VARCHAR NOT NULL,
            min_amount DOUBLE DEFAULT 0.0,
            currency VARCHAR DEFAULT 'USD',
            approver_role VARCHAR NOT NULL,
            escalation_role VARCHAR,
            is_active BOOLEAN DEFAULT TRUE,
            notes VARCHAR,
            created_at VARCHAR
        )
    """)

    c_tax = db_manager.execute_one("SELECT COUNT(*) AS c FROM tax_profiles") or {"c": 0}
    if int(c_tax.get("c") or 0) == 0:
        seeds = [
            ("TAX-EXP0", "Zero-Rated Export", "EXPORT_0", "International", "EXPORT", 0.0, False, True, json.dumps([{"name": "Export Tax", "rate": 0.0}]), "Standard zero-rated export supply"),
            ("TAX-UK20", "UK VAT Standard", "UK_VAT_20", "United Kingdom", "VAT", 20.0, False, True, json.dumps([{"name": "VAT", "rate": 20.0}]), "Standard UK Value Added Tax"),
            ("TAX-IN18", "India GST Standard", "IN_GST_18", "India", "GST", 18.0, False, True, json.dumps([{"name": "CGST", "rate": 9.0}, {"name": "SGST", "rate": 9.0}]), "Standard intra-state GST split"),
            ("TAX-IN05", "India GST Reduced", "IN_GST_5", "India", "GST", 5.0, False, True, json.dumps([{"name": "CGST", "rate": 2.5}, {"name": "SGST", "rate": 2.5}]), "Essential agricultural & food items"),
            ("TAX-VN08", "Vietnam VAT", "VN_VAT_8", "Vietnam", "VAT", 8.0, False, True, json.dumps([{"name": "VAT", "rate": 8.0}]), "Standard Vietnam reduced VAT"),
            ("TAX-TDS2", "TDS Withholding", "TDS_2", "India", "WITHHOLDING", 2.0, True, True, json.dumps([{"name": "TDS", "rate": 2.0}]), "Deducted at source on services/contracts"),
        ]
        now = datetime.now().isoformat()
        for s in seeds:
            db_manager.execute_write(
                """INSERT INTO tax_profiles (id, name, code, region, tax_type, rate_percent, is_withholding, is_active, components_json, description, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                list(s) + [now],
            )

    c_wf = db_manager.execute_one("SELECT COUNT(*) AS c FROM approval_rules") or {"c": 0}
    if int(c_wf.get("c") or 0) == 0:
        now = datetime.now().isoformat()
        for w in [
            ("WF-PO-10K", "High-Value PO Approval", "purchase_order", 10000.0, "USD", "CFO", "ADMIN", True, "Require CFO sign-off for purchase orders above 10,000 USD"),
            ("WF-SO-25K", "Enterprise Sales Order Review", "sales_order", 25000.0, "USD", "ADMIN", "CFO", True, "Director review for large export contracts"),
            ("WF-PAY-5K", "Treasury Payment Release", "payment", 5000.0, "USD", "CFO", "ADMIN", True, "Dual authorization on outflows over 5,000 USD"),
            ("WF-LVE-5D", "Extended Leave Escalation", "leave_request", 5.0, "DAYS", "HR", "ADMIN", True, "HR Head approval required for leave exceeding 5 days"),
        ]:
            db_manager.execute_write(
                """INSERT INTO approval_rules (id, name, entity_type, min_amount, currency, approver_role, escalation_role, is_active, notes, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                list(w) + [now],
            )


_ensure_platform_schema()


# ──────────────────── 1. Tax / GST / VAT Engine ────────────────────

def _decode_tax(row: Dict[str, Any]) -> Dict[str, Any]:
    out = dict(row)
    try:
        out["components"] = json.loads(out.get("components_json") or "[]")
    except Exception:
        out["components"] = []
    return out


@router.get("/taxes", response_model=ApiResponse[List[Dict[str, Any]]])
def list_taxes(active_only: bool = Query(False)):
    _ensure_platform_schema()
    sql = "SELECT * FROM tax_profiles" + (" WHERE is_active = TRUE" if active_only else "") + " ORDER BY region, rate_percent"
    return ApiResponse(data=[_decode_tax(r) for r in db_manager.execute_query(sql)])


@router.post("/taxes", response_model=ApiResponse[Dict[str, Any]], status_code=201, dependencies=[Depends(require_permissions("LOW_CODE_EDIT", "ROLES_EDIT"))])
def create_tax(payload: Dict[str, Any]):
    _ensure_platform_schema()
    name = str(payload.get("name") or "").strip()
    code = str(payload.get("code") or "").strip().upper().replace(" ", "_")
    if not name or not code:
        raise HTTPException(status_code=400, detail="Tax name and code are required.")
    tid = f"TAX-{uuid.uuid4().hex[:6].upper()}"
    rate = float(payload.get("rate_percent") or 0.0)
    comps = payload.get("components") or [{"name": payload.get("tax_type") or "Tax", "rate": rate}]
    db_manager.execute_write(
        """INSERT INTO tax_profiles (id, name, code, region, tax_type, rate_percent, is_withholding, is_active, components_json, description, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        [
            tid, name, code, str(payload.get("region") or "Global"),
            str(payload.get("tax_type") or "VAT").upper(), rate,
            bool(payload.get("is_withholding", False)), bool(payload.get("is_active", True)),
            json.dumps(comps), str(payload.get("description") or ""), datetime.now().isoformat(),
        ],
    )
    row = db_manager.execute_one("SELECT * FROM tax_profiles WHERE id = ?", [tid])
    return ApiResponse(data=_decode_tax(row), message="Tax profile created")


@router.put("/taxes/{tax_id}", response_model=ApiResponse[Dict[str, Any]], dependencies=[Depends(require_permissions("LOW_CODE_EDIT", "ROLES_EDIT"))])
def update_tax(tax_id: str, payload: Dict[str, Any]):
    existing = db_manager.execute_one("SELECT * FROM tax_profiles WHERE id = ?", [tax_id])
    if not existing:
        raise HTTPException(status_code=404, detail="Tax profile not found")
    rate = float(payload.get("rate_percent", existing.get("rate_percent") or 0.0))
    comps = payload.get("components")
    comps_json = json.dumps(comps) if isinstance(comps, list) else (existing.get("components_json") or "[]")
    db_manager.execute_write(
        """UPDATE tax_profiles SET name=?, region=?, tax_type=?, rate_percent=?, is_withholding=?, is_active=?, components_json=?, description=?
           WHERE id=?""",
        [
            payload.get("name", existing["name"]),
            payload.get("region", existing["region"]),
            str(payload.get("tax_type", existing["tax_type"])).upper(),
            rate,
            bool(payload.get("is_withholding", existing["is_withholding"])),
            bool(payload.get("is_active", existing["is_active"])),
            comps_json,
            payload.get("description", existing["description"]),
            tax_id,
        ],
    )
    return ApiResponse(data=_decode_tax(db_manager.execute_one("SELECT * FROM tax_profiles WHERE id = ?", [tax_id])), message="Tax profile updated")


@router.delete("/taxes/{tax_id}", response_model=ApiResponse[Dict[str, Any]], dependencies=[Depends(require_permissions("LOW_CODE_EDIT", "ROLES_EDIT"))])
def delete_tax(tax_id: str):
    db_manager.execute_write("DELETE FROM tax_profiles WHERE id = ?", [tax_id])
    return ApiResponse(data={"id": tax_id}, message="Tax profile deleted")


@router.post("/taxes/calculate", response_model=ApiResponse[Dict[str, Any]])
def calculate_tax(payload: Dict[str, Any]):
    tax_id = payload.get("tax_id")
    amount = float(payload.get("amount") or 0.0)
    inclusive = bool(payload.get("inclusive", False))
    tax = db_manager.execute_one("SELECT * FROM tax_profiles WHERE id = ? OR code = ?", [tax_id, tax_id])
    if not tax:
        raise HTTPException(status_code=404, detail="Tax profile not found")
    rate = float(tax.get("rate_percent") or 0.0)
    is_wh = bool(tax.get("is_withholding"))
    if inclusive and not is_wh and rate > 0:
        base = amount / (1.0 + rate / 100.0)
        tax_amt = amount - base
        total = amount
    else:
        base = amount
        tax_amt = amount * (rate / 100.0)
        total = base - tax_amt if is_wh else base + tax_amt
    decoded = _decode_tax(tax)
    breakdown = [
        {"name": c.get("name", "Tax"), "rate": float(c.get("rate") or 0), "amount": round(base * float(c.get("rate") or 0) / 100.0, 2)}
        for c in decoded["components"]
    ]
    return ApiResponse(data={
        "taxName": tax["name"],
        "taxCode": tax["code"],
        "ratePercent": rate,
        "isWithholding": is_wh,
        "baseAmount": round(base, 2),
        "taxAmount": round(tax_amt, 2),
        "totalAmount": round(total, 2),
        "breakdown": breakdown,
    })


# ──────────────────── 2. Custom Fields Builder ────────────────────

def _decode_cf(row: Dict[str, Any]) -> Dict[str, Any]:
    out = dict(row)
    try:
        out["options"] = json.loads(out.get("options_json") or "[]")
    except Exception:
        out["options"] = []
    return out


@router.get("/custom-fields", response_model=ApiResponse[List[Dict[str, Any]]])
def list_custom_fields(entity_type: Optional[str] = Query(None)):
    _ensure_platform_schema()
    if entity_type:
        rows = db_manager.execute_query(
            "SELECT * FROM custom_fields WHERE entity_type = ? ORDER BY sort_order, created_at",
            [entity_type.lower()],
        )
    else:
        rows = db_manager.execute_query("SELECT * FROM custom_fields ORDER BY entity_type, sort_order, created_at")
    return ApiResponse(data=[_decode_cf(r) for r in rows])


@router.post("/custom-fields", response_model=ApiResponse[Dict[str, Any]], status_code=201, dependencies=[Depends(require_permissions("LOW_CODE_EDIT", "ROLES_EDIT"))])
def create_custom_field(payload: Dict[str, Any]):
    _ensure_platform_schema()
    entity_type = str(payload.get("entity_type") or "").strip().lower()
    if entity_type not in VALID_ENTITIES:
        raise HTTPException(status_code=400, detail=f"entity_type must be one of {sorted(VALID_ENTITIES)}")
    label = str(payload.get("label") or "").strip()
    raw_key = str(payload.get("field_key") or label.lower().replace(" ", "_")).strip().lower()
    field_key = re.sub(r"[^a-z0-9_]", "_", raw_key).strip("_")
    if not label or not KEY_RE.match(field_key):
        raise HTTPException(status_code=400, detail="Valid label and alphanumeric field_key (starting with letter) required.")
    ftype = str(payload.get("field_type") or "text").lower()
    if ftype not in VALID_FIELD_TYPES:
        raise HTTPException(status_code=400, detail=f"field_type must be one of {sorted(VALID_FIELD_TYPES)}")

    dup = db_manager.execute_one("SELECT id FROM custom_fields WHERE entity_type = ? AND field_key = ?", [entity_type, field_key])
    if dup:
        raise HTTPException(status_code=409, detail=f"Field '{field_key}' already exists on {entity_type}.")

    fid = f"CF-{uuid.uuid4().hex[:6].upper()}"
    options = payload.get("options") or []
    if isinstance(options, str):
        options = [o.strip() for o in options.split(",") if o.strip()]

    db_manager.execute_write(
        """INSERT INTO custom_fields (id, entity_type, field_key, label, field_type, options_json, required, placeholder, sort_order, is_active, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        [
            fid, entity_type, field_key, label, ftype, json.dumps(options),
            bool(payload.get("required", False)), str(payload.get("placeholder") or ""),
            int(payload.get("sort_order") or 0), bool(payload.get("is_active", True)),
            datetime.now().isoformat(),
        ],
    )
    return ApiResponse(data=_decode_cf(db_manager.execute_one("SELECT * FROM custom_fields WHERE id = ?", [fid])), message="Custom field added")


@router.put("/custom-fields/{field_id}", response_model=ApiResponse[Dict[str, Any]], dependencies=[Depends(require_permissions("LOW_CODE_EDIT", "ROLES_EDIT"))])
def update_custom_field(field_id: str, payload: Dict[str, Any]):
    existing = db_manager.execute_one("SELECT * FROM custom_fields WHERE id = ?", [field_id])
    if not existing:
        raise HTTPException(status_code=404, detail="Custom field not found")
    options = payload.get("options")
    if isinstance(options, str):
        options = [o.strip() for o in options.split(",") if o.strip()]
    opt_json = json.dumps(options) if isinstance(options, list) else (existing.get("options_json") or "[]")
    db_manager.execute_write(
        """UPDATE custom_fields SET label=?, field_type=?, options_json=?, required=?, placeholder=?, sort_order=?, is_active=? WHERE id=?""",
        [
            payload.get("label", existing["label"]),
            payload.get("field_type", existing["field_type"]),
            opt_json,
            bool(payload.get("required", existing["required"])),
            payload.get("placeholder", existing["placeholder"]),
            int(payload.get("sort_order", existing["sort_order"] or 0)),
            bool(payload.get("is_active", existing["is_active"])),
            field_id,
        ],
    )
    return ApiResponse(data=_decode_cf(db_manager.execute_one("SELECT * FROM custom_fields WHERE id = ?", [field_id])), message="Custom field updated")


@router.delete("/custom-fields/{field_id}", response_model=ApiResponse[Dict[str, Any]], dependencies=[Depends(require_permissions("LOW_CODE_EDIT", "ROLES_EDIT"))])
def delete_custom_field(field_id: str):
    existing = db_manager.execute_one("SELECT * FROM custom_fields WHERE id = ?", [field_id])
    if existing:
        db_manager.execute_write("DELETE FROM custom_field_values WHERE entity_type = ? AND field_key = ?", [existing["entity_type"], existing["field_key"]])
    db_manager.execute_write("DELETE FROM custom_fields WHERE id = ?", [field_id])
    return ApiResponse(data={"id": field_id}, message="Custom field deleted")


@router.get("/custom-values/{entity_type}/{entity_id}", response_model=ApiResponse[Dict[str, str]])
def get_custom_values(entity_type: str, entity_id: str):
    _ensure_platform_schema()
    rows = db_manager.execute_query(
        "SELECT field_key, value_text FROM custom_field_values WHERE entity_type = ? AND entity_id = ?",
        [entity_type.lower(), entity_id],
    )
    return ApiResponse(data={r["field_key"]: r["value_text"] or "" for r in rows})


@router.put("/custom-values/{entity_type}/{entity_id}", response_model=ApiResponse[Dict[str, str]])
def save_custom_values(entity_type: str, entity_id: str, values: Dict[str, Any]):
    _ensure_platform_schema()
    et = entity_type.lower()
    now = datetime.now().isoformat()
    with db_manager.transaction():
        for fk, val in values.items():
            txt = "" if val is None else str(val)
            existing = db_manager.execute_one(
                "SELECT id FROM custom_field_values WHERE entity_type = ? AND entity_id = ? AND field_key = ?",
                [et, entity_id, fk],
            )
            if existing:
                db_manager.execute_write(
                    "UPDATE custom_field_values SET value_text = ?, updated_at = ? WHERE id = ?",
                    [txt, now, existing["id"]],
                )
            else:
                db_manager.execute_write(
                    "INSERT INTO custom_field_values (id, entity_type, entity_id, field_key, value_text, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
                    [f"CFV-{uuid.uuid4().hex[:8].upper()}", et, entity_id, fk, txt, now],
                )
    rows = db_manager.execute_query(
        "SELECT field_key, value_text FROM custom_field_values WHERE entity_type = ? AND entity_id = ?",
        [et, entity_id],
    )
    return ApiResponse(data={r["field_key"]: r["value_text"] or "" for r in rows}, message="Custom field values saved")


# ──────────────────── 3. Approval Workflows ────────────────────

@router.get("/workflows", response_model=ApiResponse[List[Dict[str, Any]]])
def list_workflows(entity_type: Optional[str] = Query(None)):
    _ensure_platform_schema()
    if entity_type:
        rows = db_manager.execute_query("SELECT * FROM approval_rules WHERE entity_type = ? ORDER BY min_amount", [entity_type.lower()])
    else:
        rows = db_manager.execute_query("SELECT * FROM approval_rules ORDER BY entity_type, min_amount")
    return ApiResponse(data=rows)


@router.post("/workflows", response_model=ApiResponse[Dict[str, Any]], status_code=201, dependencies=[Depends(require_permissions("LOW_CODE_EDIT", "ROLES_EDIT"))])
def create_workflow(payload: Dict[str, Any]):
    _ensure_platform_schema()
    name = str(payload.get("name") or "").strip()
    etype = str(payload.get("entity_type") or "purchase_order").lower()
    role = str(payload.get("approver_role") or "ADMIN").upper()
    if not name:
        raise HTTPException(status_code=400, detail="Workflow rule name is required.")
    wid = f"WF-{uuid.uuid4().hex[:6].upper()}"
    db_manager.execute_write(
        """INSERT INTO approval_rules (id, name, entity_type, min_amount, currency, approver_role, escalation_role, is_active, notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        [
            wid, name, etype, float(payload.get("min_amount") or 0.0),
            str(payload.get("currency") or "USD").upper(), role,
            str(payload.get("escalation_role") or "").upper() or None,
            bool(payload.get("is_active", True)), str(payload.get("notes") or ""),
            datetime.now().isoformat(),
        ],
    )
    return ApiResponse(data=db_manager.execute_one("SELECT * FROM approval_rules WHERE id = ?", [wid]), message="Approval rule created")


@router.put("/workflows/{rule_id}", response_model=ApiResponse[Dict[str, Any]], dependencies=[Depends(require_permissions("LOW_CODE_EDIT", "ROLES_EDIT"))])
def update_workflow(rule_id: str, payload: Dict[str, Any]):
    existing = db_manager.execute_one("SELECT * FROM approval_rules WHERE id = ?", [rule_id])
    if not existing:
        raise HTTPException(status_code=404, detail="Workflow rule not found")
    db_manager.execute_write(
        """UPDATE approval_rules SET name=?, entity_type=?, min_amount=?, currency=?, approver_role=?, escalation_role=?, is_active=?, notes=? WHERE id=?""",
        [
            payload.get("name", existing["name"]),
            str(payload.get("entity_type", existing["entity_type"])).lower(),
            float(payload.get("min_amount", existing["min_amount"] or 0.0)),
            str(payload.get("currency", existing["currency"] or "USD")).upper(),
            str(payload.get("approver_role", existing["approver_role"])).upper(),
            str(payload.get("escalation_role", existing.get("escalation_role") or "")).upper() or None,
            bool(payload.get("is_active", existing["is_active"])),
            payload.get("notes", existing.get("notes") or ""),
            rule_id,
        ],
    )
    return ApiResponse(data=db_manager.execute_one("SELECT * FROM approval_rules WHERE id = ?", [rule_id]), message="Approval rule updated")


@router.delete("/workflows/{rule_id}", response_model=ApiResponse[Dict[str, Any]], dependencies=[Depends(require_permissions("LOW_CODE_EDIT", "ROLES_EDIT"))])
def delete_workflow(rule_id: str):
    db_manager.execute_write("DELETE FROM approval_rules WHERE id = ?", [rule_id])
    return ApiResponse(data={"id": rule_id}, message="Approval rule deleted")


@router.post("/workflows/evaluate", response_model=ApiResponse[Dict[str, Any]])
def evaluate_workflow(payload: Dict[str, Any]):
    etype = str(payload.get("entity_type") or "purchase_order").lower()
    amount = float(payload.get("amount") or 0.0)
    rules = db_manager.execute_query(
        "SELECT * FROM approval_rules WHERE entity_type = ? AND is_active = TRUE AND min_amount <= ? ORDER BY min_amount DESC",
        [etype, amount],
    )
    return ApiResponse(data={
        "requiresApproval": len(rules) > 0,
        "matchedRules": rules,
        "primaryApprover": rules[0]["approver_role"] if rules else None,
        "escalationRole": rules[0].get("escalation_role") if rules else None,
    })


def enforce_approval_threshold(entity_type: str, amount: float, user: Dict[str, Any]) -> None:
    """Blocks approving a PO/SO above a configured threshold unless caller holds approver_role/escalation_role or is super-admin."""
    if user.get("is_super_admin"):
        return
    _ensure_platform_schema()
    rules = db_manager.execute_query(
        "SELECT * FROM approval_rules WHERE entity_type = ? AND is_active = TRUE AND min_amount <= ? ORDER BY min_amount DESC",
        [entity_type.lower(), float(amount or 0.0)],
    )
    if not rules:
        return
    top_rule = rules[0]
    allowed = {str(top_rule.get("approver_role") or "").upper()}
    if top_rule.get("escalation_role"):
        allowed.add(str(top_rule["escalation_role"]).upper())
    allowed.discard("")
    if not allowed:
        return
    user_roles = {str(user.get("role") or "").upper()}
    for sr in str(user.get("secondary_roles") or "").split(","):
        if sr.strip():
            user_roles.add(sr.strip().upper())
    if not (user_roles & allowed):
        raise HTTPException(
            status_code=403,
            detail=f"Approval rule '{top_rule['name']}' requires role {sorted(allowed)} for amount >= {top_rule['min_amount']} {top_rule.get('currency') or 'USD'}.",
        )


@router.get("/pending-approvals", response_model=ApiResponse[List[Dict[str, Any]]])
def list_pending_approvals():
    """Live inbox of POs and SOs currently awaiting approval."""
    _ensure_platform_schema()
    items: List[Dict[str, Any]] = []
    pos = db_manager.execute_query(
        "SELECT id, po_number AS ref_no, supplier_name AS party, COALESCE(grand_total, 0) AS amount, COALESCE(currency, 'USD') AS currency, status, order_date FROM purchase_orders WHERE UPPER(COALESCE(status, '')) IN ('PENDING_APPROVAL', 'DRAFT') ORDER BY order_date DESC LIMIT 50"
    )
    for p in pos:
        amt = float(p.get("amount") or 0.0)
        rule = db_manager.execute_one(
            "SELECT name, approver_role, escalation_role FROM approval_rules WHERE entity_type = 'purchase_order' AND is_active = TRUE AND min_amount <= ? ORDER BY min_amount DESC LIMIT 1",
            [amt],
        )
        items.append({**p, "entity_type": "purchase_order", "required_role": rule["approver_role"] if rule else None, "rule_name": rule["name"] if rule else None})
    sos = db_manager.execute_query(
        "SELECT id, so_number AS ref_no, customer_name AS party, COALESCE(grand_total, 0) AS amount, COALESCE(currency, 'USD') AS currency, status, order_date FROM sales_orders WHERE UPPER(COALESCE(status, '')) IN ('PENDING_APPROVAL', 'DRAFT') ORDER BY order_date DESC LIMIT 50"
    )
    for s in sos:
        amt = float(s.get("amount") or 0.0)
        rule = db_manager.execute_one(
            "SELECT name, approver_role, escalation_role FROM approval_rules WHERE entity_type = 'sales_order' AND is_active = TRUE AND min_amount <= ? ORDER BY min_amount DESC LIMIT 1",
            [amt],
        )
        items.append({**s, "entity_type": "sales_order", "required_role": rule["approver_role"] if rule else None, "rule_name": rule["name"] if rule else None})
    return ApiResponse(data=items)
