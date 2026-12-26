import ast
import json
import operator
import re
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from fastapi import APIRouter, Depends, HTTPException, Query

from ....core.database import db_manager
from ....core.deps import get_current_user, is_super_admin_user, require_permissions
from ....models.common import ApiResponse

router = APIRouter(prefix="/builder", tags=["Low-Code Platform Builder"])

DOCS_ROOT = (Path(__file__).resolve().parents[5] / "docs").resolve()
GENERATED_DIR = DOCS_ROOT / "generated"
CHANGELOG_FILE = DOCS_ROOT / "CHANGELOG_UI.md"

KEY_RE = re.compile(r"^[a-z][a-z0-9_]{1,40}$")
ALLOWED_FIELD_TYPES = {"text", "textarea", "number", "currency", "date", "select", "checkbox", "relation", "computed"}
ALLOWED_OPS = {"eq", "neq", "gt", "gte", "lt", "lte", "contains", "empty", "not_empty"}

# Strictly allow-listed live ERP lookup sources (no arbitrary SQL/table names from client)
LOOKUP_SOURCES: Dict[str, Dict[str, str]] = {
    "buyer": {
        "label": "Buyers (Partners)",
        "sql": "SELECT id, name AS label, COALESCE(country, '') AS meta FROM partners WHERE UPPER(type) = 'BUYER' ORDER BY name LIMIT ?",
        "search_sql": "SELECT id, name AS label, COALESCE(country, '') AS meta FROM partners WHERE UPPER(type) = 'BUYER' AND (LOWER(name) LIKE ? OR LOWER(id) LIKE ?) ORDER BY name LIMIT ?",
    },
    "supplier": {
        "label": "Suppliers (Partners)",
        "sql": "SELECT id, name AS label, COALESCE(country, '') AS meta FROM partners WHERE UPPER(type) = 'SUPPLIER' ORDER BY name LIMIT ?",
        "search_sql": "SELECT id, name AS label, COALESCE(country, '') AS meta FROM partners WHERE UPPER(type) = 'SUPPLIER' AND (LOWER(name) LIKE ? OR LOWER(id) LIKE ?) ORDER BY name LIMIT ?",
    },
    "broker": {
        "label": "Brokers (Partners)",
        "sql": "SELECT id, name AS label, COALESCE(country, '') AS meta FROM partners WHERE UPPER(type) = 'BROKER' ORDER BY name LIMIT ?",
        "search_sql": "SELECT id, name AS label, COALESCE(country, '') AS meta FROM partners WHERE UPPER(type) = 'BROKER' AND (LOWER(name) LIKE ? OR LOWER(id) LIKE ?) ORDER BY name LIMIT ?",
    },
    "product": {
        "label": "Products & Commodities",
        "sql": "SELECT id, name AS label, COALESCE(category, '') || ' · ' || COALESCE(grade, '') AS meta FROM products ORDER BY name LIMIT ?",
        "search_sql": "SELECT id, name AS label, COALESCE(category, '') || ' · ' || COALESCE(grade, '') AS meta FROM products WHERE LOWER(name) LIKE ? OR LOWER(category) LIKE ? OR LOWER(id) LIKE ? ORDER BY name LIMIT ?",
    },
    "employee": {
        "label": "Employees",
        "sql": "SELECT id, full_name AS label, COALESCE(employee_code, '') || ' · ' || COALESCE(department, '') AS meta FROM employees ORDER BY full_name LIMIT ?",
        "search_sql": "SELECT id, full_name AS label, COALESCE(employee_code, '') || ' · ' || COALESCE(department, '') AS meta FROM employees WHERE LOWER(full_name) LIKE ? OR LOWER(employee_code) LIKE ? OR LOWER(department) LIKE ? ORDER BY full_name LIMIT ?",
    },
    "sales_order": {
        "label": "Sales Orders",
        "sql": "SELECT id, so_number AS label, COALESCE(customer_name, '') AS meta FROM sales_orders ORDER BY order_date DESC LIMIT ?",
        "search_sql": "SELECT id, so_number AS label, COALESCE(customer_name, '') AS meta FROM sales_orders WHERE LOWER(so_number) LIKE ? OR LOWER(customer_name) LIKE ? ORDER BY order_date DESC LIMIT ?",
    },
    "purchase_order": {
        "label": "Purchase Orders",
        "sql": "SELECT id, po_number AS label, COALESCE(supplier_name, '') AS meta FROM purchase_orders ORDER BY order_date DESC LIMIT ?",
        "search_sql": "SELECT id, po_number AS label, COALESCE(supplier_name, '') AS meta FROM purchase_orders WHERE LOWER(po_number) LIKE ? OR LOWER(supplier_name) LIKE ? ORDER BY order_date DESC LIMIT ?",
    },
    "proforma_invoice": {
        "label": "Proforma Invoices",
        "sql": "SELECT id, pi_no AS label, COALESCE(buyer_name, '') AS meta FROM proforma_invoices ORDER BY date DESC LIMIT ?",
        "search_sql": "SELECT id, pi_no AS label, COALESCE(buyer_name, '') AS meta FROM proforma_invoices WHERE LOWER(pi_no) LIKE ? OR LOWER(buyer_name) LIKE ? ORDER BY date DESC LIMIT ?",
    },
    "warehouse_item": {
        "label": "Warehouse Stock Items",
        "sql": "SELECT id, item_name AS label, COALESCE(warehouse_name, '') || ' · ' || CAST(COALESCE(stock_mt, 0) AS VARCHAR) || ' MT' AS meta FROM warehouse_inventory ORDER BY item_name LIMIT ?",
        "search_sql": "SELECT id, item_name AS label, COALESCE(warehouse_name, '') || ' · ' || CAST(COALESCE(stock_mt, 0) AS VARCHAR) || ' MT' AS meta FROM warehouse_inventory WHERE LOWER(item_name) LIKE ? OR LOWER(warehouse_name) LIKE ? OR LOWER(item_code) LIKE ? ORDER BY item_name LIMIT ?",
    },
}

_BIN_OPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: lambda a, b: a / b if b != 0 else 0.0,
    ast.Mod: lambda a, b: a % b if b != 0 else 0.0,
}
_UNARY_OPS = {
    ast.UAdd: operator.pos,
    ast.USub: operator.neg,
}
_SAFE_FUNCS = {
    "round": lambda *args: round(float(args[0]), int(args[1]) if len(args) > 1 else 2),
    "min": lambda *args: min(args) if args else 0.0,
    "max": lambda *args: max(args) if args else 0.0,
    "abs": lambda x: abs(float(x)),
}


def _eval_ast_node(node: ast.AST, data: Dict[str, Any]) -> float:
    if isinstance(node, ast.Expression):
        return _eval_ast_node(node.body, data)
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)) and not isinstance(node.value, bool):
        return float(node.value)
    if isinstance(node, ast.Name):
        raw = data.get(node.id)
        try:
            return float(raw) if raw not in (None, "") else 0.0
        except (TypeError, ValueError):
            return 0.0
    if isinstance(node, ast.BinOp) and type(node.op) in _BIN_OPS:
        left = _eval_ast_node(node.left, data)
        right = _eval_ast_node(node.right, data)
        return float(_BIN_OPS[type(node.op)](left, right))
    if isinstance(node, ast.UnaryOp) and type(node.op) in _UNARY_OPS:
        return float(_UNARY_OPS[type(node.op)](_eval_ast_node(node.operand, data)))
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in _SAFE_FUNCS:
        if node.keywords:
            raise ValueError("Keyword arguments are not allowed in formulas.")
        args = [_eval_ast_node(a, data) for a in node.args]
        return float(_SAFE_FUNCS[node.func.id](*args))
    raise ValueError(f"Disallowed formula syntax: {type(node).__name__}")


def safe_eval_formula(formula: str, data: Dict[str, Any]) -> float:
    """Safely evaluates an arithmetic formula via AST whitelist (ZERO eval/exec)."""
    expr = str(formula or "").strip()
    if not expr:
        return 0.0
    if len(expr) > 240:
        raise ValueError("Formula too long (max 240 chars).")
    tree = ast.parse(expr, mode="eval")
    val = _eval_ast_node(tree, data)
    if val != val or val in (float("inf"), float("-inf")):
        return 0.0
    return round(val, 2)


def validate_formula_syntax(formula: str) -> None:
    try:
        safe_eval_formula(formula, {})
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid formula '{formula}': {exc}")


def apply_computed_fields(entity_key: str, variant_key: str, data: Dict[str, Any]) -> Dict[str, Any]:
    """Evaluates all `computed` fields in the entity's layout and stores fresh results in `data`."""
    lay = db_manager.execute_one(
        "SELECT layout_json FROM meta_layouts WHERE entity_key = ? AND variant_key IN (?, 'default') ORDER BY CASE WHEN variant_key = ? THEN 0 ELSE 1 END LIMIT 1",
        [entity_key, variant_key, variant_key],
    )
    if not lay or not lay.get("layout_json"):
        return data
    layout_obj = json.loads(lay["layout_json"])
    computed_fields: List[Dict[str, Any]] = []
    for sec in layout_obj.get("sections") or []:
        for sub in sec.get("subsections") or []:
            for f in sub.get("fields") or []:
                if str(f.get("type") or "").lower() == "computed" and f.get("formula"):
                    computed_fields.append(f)
    # Two passes so one computed field can safely reference another
    for _ in range(2 if len(computed_fields) > 1 else 1):
        for cf in computed_fields:
            try:
                data[cf["key"]] = safe_eval_formula(cf["formula"], data)
            except Exception:
                data[cf["key"]] = 0.0
    return data
ALLOWED_ACTION_STEPS = {
    "set_field",
    "increment_field",
    "set_status",
    "transition_workflow",
    "show_message",
    "create_task",
    "log_event",
}


# ──────────────────── Schema & Seeding ────────────────────

def _ensure_builder_schema():
    db_manager.execute_write("""
        CREATE TABLE IF NOT EXISTS meta_entities (
            entity_key VARCHAR PRIMARY KEY,
            label VARCHAR NOT NULL,
            description VARCHAR,
            icon VARCHAR DEFAULT 'Layers',
            is_custom BOOLEAN DEFAULT TRUE,
            is_active BOOLEAN DEFAULT TRUE,
            variant_key VARCHAR DEFAULT 'default',
            show_in_sidebar BOOLEAN DEFAULT FALSE,
            allowed_roles_json VARCHAR DEFAULT '["*"]',
            sidebar_group VARCHAR DEFAULT 'CUSTOM APPS',
            updated_at VARCHAR
        )
    """)
    # Safe additive migration for existing DuckDB databases
    for col_sql in (
        "ALTER TABLE meta_entities ADD COLUMN IF NOT EXISTS show_in_sidebar BOOLEAN DEFAULT FALSE",
        "ALTER TABLE meta_entities ADD COLUMN IF NOT EXISTS allowed_roles_json VARCHAR DEFAULT '[\"*\"]'",
        "ALTER TABLE meta_entities ADD COLUMN IF NOT EXISTS sidebar_group VARCHAR DEFAULT 'CUSTOM APPS'",
    ):
        try:
            db_manager.execute_write(col_sql)
        except Exception:
            pass
    db_manager.execute_write("""
        CREATE TABLE IF NOT EXISTS meta_layouts (
            id VARCHAR PRIMARY KEY,
            entity_key VARCHAR NOT NULL,
            variant_key VARCHAR DEFAULT 'default',
            layout_json VARCHAR NOT NULL,
            active_revision INTEGER DEFAULT 1,
            status VARCHAR DEFAULT 'PUBLISHED',
            updated_at VARCHAR
        )
    """)
    db_manager.execute_write("""
        CREATE TABLE IF NOT EXISTS meta_workflows (
            id VARCHAR PRIMARY KEY,
            entity_key VARCHAR NOT NULL,
            variant_key VARCHAR DEFAULT 'default',
            workflow_json VARCHAR NOT NULL,
            active_revision INTEGER DEFAULT 1,
            status VARCHAR DEFAULT 'PUBLISHED',
            updated_at VARCHAR
        )
    """)
    db_manager.execute_write("""
        CREATE TABLE IF NOT EXISTS meta_actions (
            id VARCHAR PRIMARY KEY,
            entity_key VARCHAR NOT NULL,
            variant_key VARCHAR DEFAULT 'default',
            label VARCHAR NOT NULL,
            color VARCHAR DEFAULT '#0284c7',
            placement VARCHAR DEFAULT 'row',
            allowed_roles_json VARCHAR,
            confirm_message VARCHAR,
            condition_json VARCHAR,
            steps_json VARCHAR NOT NULL,
            sort_order INTEGER DEFAULT 0,
            is_active BOOLEAN DEFAULT TRUE,
            updated_at VARCHAR
        )
    """)
    db_manager.execute_write("""
        CREATE TABLE IF NOT EXISTS meta_variants (
            variant_key VARCHAR PRIMARY KEY,
            label VARCHAR NOT NULL,
            description VARCHAR,
            role_keys_json VARCHAR,
            theme_preset VARCHAR DEFAULT 'aurora',
            base_currency VARCHAR,
            is_default BOOLEAN DEFAULT FALSE,
            updated_at VARCHAR
        )
    """)
    db_manager.execute_write("""
        CREATE TABLE IF NOT EXISTS meta_revisions (
            id VARCHAR PRIMARY KEY,
            revision_no INTEGER,
            scope VARCHAR NOT NULL,
            target_key VARCHAR NOT NULL,
            variant_key VARCHAR DEFAULT 'default',
            before_json VARCHAR,
            after_json VARCHAR,
            author VARCHAR,
            reason VARCHAR,
            status VARCHAR DEFAULT 'PUBLISHED',
            created_at VARCHAR
        )
    """)
    db_manager.execute_write("""
        CREATE TABLE IF NOT EXISTS meta_records (
            id VARCHAR PRIMARY KEY,
            entity_key VARCHAR NOT NULL,
            variant_key VARCHAR DEFAULT 'default',
            status VARCHAR DEFAULT 'DRAFT',
            data_json VARCHAR NOT NULL,
            created_by VARCHAR,
            created_at VARCHAR,
            updated_at VARCHAR
        )
    """)

    # Seed starter variant + example parameterized custom app (Service Requests) once
    cv = db_manager.execute_one("SELECT COUNT(*) AS c FROM meta_variants") or {"c": 0}
    if int(cv.get("c") or 0) == 0:
        now = datetime.now().isoformat()
        for v in [
            ("default", "Standard ERP", "Default layout and workflow for all users", ["*"], "aurora", None, True),
            ("executive", "Executive Simplified", "Streamlined high-level view for directors", ["ADMIN", "CFO"], "ocean", None, False),
            ("operations", "Operations Floor", "Focused data-entry layout for ops/warehouse", ["OPERATIONS", "WAREHOUSE_MANAGER", "DRIVER"], "slate", None, False),
        ]:
            db_manager.execute_write(
                "INSERT INTO meta_variants (variant_key, label, description, role_keys_json, theme_preset, base_currency, is_default, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                [v[0], v[1], v[2], json.dumps(v[3]), v[4], v[5], v[6], now],
            )

    ce = db_manager.execute_one("SELECT COUNT(*) AS c FROM meta_entities") or {"c": 0}
    if int(ce.get("c") or 0) == 0:
        now = datetime.now().isoformat()
        db_manager.execute_write(
            "INSERT INTO meta_entities (entity_key, label, description, icon, is_custom, is_active, variant_key, updated_at) VALUES (?, ?, ?, ?, TRUE, TRUE, 'default', ?)",
            ["service_request", "Service Requests", "Sample low-code app built 100% from JSON metadata (sections, placeholders, symbols, buttons, workflow).", "ClipboardList", now],
        )
        starter_layout = {
            "sections": [
                {
                    "id": "sec_general",
                    "title": "Request Details",
                    "subtitle": "Core customer & priority information",
                    "columns": 2,
                    "collapsible": False,
                    "subsections": [
                        {
                            "id": "sub_basics",
                            "title": "Overview",
                            "fields": [
                                {"key": "subject", "label": "Subject", "type": "text", "placeholder": "e.g. Container seal mismatch", "prefix": "", "suffix": "", "required": True, "default": "", "span": 2, "visible_if": None},
                                {"key": "priority", "label": "Priority", "type": "select", "placeholder": "Choose priority", "options": ["LOW", "MEDIUM", "HIGH", "URGENT"], "required": True, "default": "MEDIUM", "span": 1, "visible_if": None},
                                {"key": "due_date", "label": "Target Date", "type": "date", "placeholder": "YYYY-MM-DD", "required": False, "default": "", "span": 1, "visible_if": None},
                            ],
                        },
                    ],
                },
                {
                    "id": "sec_costing",
                    "title": "Financial Impact",
                    "subtitle": "Parameterized symbols & conditional fields",
                    "columns": 2,
                    "collapsible": True,
                    "subsections": [
                        {
                            "id": "sub_est",
                            "title": "Estimate",
                            "fields": [
                                {"key": "estimated_cost", "label": "Estimated Cost", "type": "currency", "placeholder": "0.00", "prefix": "$", "suffix": "USD", "required": False, "default": "0", "span": 1, "visible_if": None},
                                {"key": "discount_pct", "label": "Tolerance / Margin", "type": "number", "placeholder": "0", "prefix": "", "suffix": "%", "required": False, "default": "0", "span": 1, "visible_if": None},
                                {"key": "escalation_note", "label": "Urgent Escalation Note", "type": "textarea", "placeholder": "Explain urgency for director sign-off…", "required": False, "default": "", "span": 2, "visible_if": {"field": "priority", "op": "eq", "value": "URGENT"}},
                            ],
                        }
                    ],
                },
            ]
        }
        db_manager.execute_write(
            "INSERT INTO meta_layouts (id, entity_key, variant_key, layout_json, active_revision, status, updated_at) VALUES (?, 'service_request', 'default', ?, 1, 'PUBLISHED', ?)",
            [f"LAY-{uuid.uuid4().hex[:6].upper()}", json.dumps(starter_layout), now],
        )
        starter_wf = {
            "initial_state": "DRAFT",
            "states": ["DRAFT", "IN_REVIEW", "APPROVED", "RESOLVED", "REJECTED"],
            "transitions": [
                {"id": "tr_submit", "from": "DRAFT", "to": "IN_REVIEW", "label": "Submit for Review", "color": "#0284c7", "allowed_roles": ["*"], "condition": None, "on_enter": [{"type": "show_message", "text": "Request submitted for review."}]},
                {"id": "tr_approve", "from": "IN_REVIEW", "to": "APPROVED", "label": "Approve", "color": "#059669", "allowed_roles": ["ADMIN", "CFO", "HR"], "condition": None, "on_enter": [{"type": "show_message", "text": "Approved successfully."}]},
                {"id": "tr_resolve", "from": "APPROVED", "to": "RESOLVED", "label": "Mark Resolved", "color": "#4f46e5", "allowed_roles": ["*"], "condition": None, "on_enter": [{"type": "show_message", "text": "Marked resolved."}]},
                {"id": "tr_reject", "from": "IN_REVIEW", "to": "REJECTED", "label": "Reject", "color": "#dc2626", "allowed_roles": ["ADMIN", "CFO"], "condition": None, "on_enter": [{"type": "show_message", "text": "Request rejected."}]},
            ],
        }
        db_manager.execute_write(
            "INSERT INTO meta_workflows (id, entity_key, variant_key, workflow_json, active_revision, status, updated_at) VALUES (?, 'service_request', 'default', ?, 1, 'PUBLISHED', ?)",
            [f"MWF-{uuid.uuid4().hex[:6].upper()}", json.dumps(starter_wf), now],
        )
        starter_actions = [
            (
                "ACT-ESCALATE", "service_request", "default", "Escalate to Urgent", "#d97706", "row",
                ["*"], "Escalate this request to URGENT priority?",
                {"field": "priority", "op": "neq", "value": "URGENT"},
                [{"type": "set_field", "field": "priority", "value": "URGENT"}, {"type": "set_status", "status": "IN_REVIEW"}, {"type": "show_message", "text": "Escalated to URGENT & sent to review."}],
                1,
            ),
            (
                "ACT-ADD-FEE", "service_request", "default", "+$100 Fee", "#7c3aed", "row",
                ["ADMIN", "CFO"], "",
                None,
                [{"type": "increment_field", "field": "estimated_cost", "by": 100}, {"type": "show_message", "text": "Added 100 to Estimated Cost."}],
                2,
            ),
        ]
        for a in starter_actions:
            db_manager.execute_write(
                """INSERT INTO meta_actions (id, entity_key, variant_key, label, color, placement, allowed_roles_json, confirm_message, condition_json, steps_json, sort_order, is_active, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, ?)""",
                [a[0], a[1], a[2], a[3], a[4], a[5], json.dumps(a[6]), a[7], json.dumps(a[8]) if a[8] else None, json.dumps(a[9]), a[10], now],
            )
        db_manager.execute_write(
            "INSERT INTO meta_records (id, entity_key, variant_key, status, data_json, created_by, created_at, updated_at) VALUES (?, 'service_request', 'default', 'DRAFT', ?, 'System', ?, ?)",
            ["REC-SR-001", json.dumps({"subject": "Sample QC inspection request", "priority": "HIGH", "due_date": "2026-12-30", "estimated_cost": 250, "discount_pct": 5, "escalation_note": ""}), now, now],
        )


_ensure_builder_schema()


# ──────────────────── Safe Declarative Rule Engine (NO eval!) ────────────────────

def evaluate_condition(cond: Optional[Dict[str, Any]], data: Dict[str, Any], status: str = "") -> bool:
    if not cond or not isinstance(cond, dict):
        return True
    field = cond.get("field")
    op = str(cond.get("op") or "eq").lower()
    expected = cond.get("value")
    if not field or op not in ALLOWED_OPS:
        return True
    actual = status if field == "status" else data.get(field)
    if op == "empty":
        return actual is None or str(actual).strip() == ""
    if op == "not_empty":
        return actual is not None and str(actual).strip() != ""
    if op == "eq":
        return str(actual) == str(expected)
    if op == "neq":
        return str(actual) != str(expected)
    if op == "contains":
        return str(expected or "").lower() in str(actual or "").lower()
    try:
        a, b = float(actual or 0), float(expected or 0)
        if op == "gt": return a > b
        if op == "gte": return a >= b
        if op == "lt": return a < b
        if op == "lte": return a <= b
    except Exception:
        return False
    return True


def _validate_layout(layout: Dict[str, Any]) -> None:
    sections = layout.get("sections")
    if not isinstance(sections, list):
        raise HTTPException(status_code=400, detail="layout.sections must be a list.")
    seen_keys = set()
    for sec in sections:
        if not sec.get("title"):
            raise HTTPException(status_code=400, detail="Every section must have a title.")
        for sub in sec.get("subsections") or []:
            for f in sub.get("fields") or []:
                fk = str(f.get("key") or "").strip().lower()
                if not KEY_RE.match(fk):
                    raise HTTPException(status_code=400, detail=f"Invalid field key '{fk}'. Use lowercase letters, numbers, underscores.")
                if fk in seen_keys:
                    raise HTTPException(status_code=400, detail=f"Duplicate field key '{fk}'.")
                seen_keys.add(fk)
                ftype = str(f.get("type") or "text").lower()
                if ftype not in ALLOWED_FIELD_TYPES:
                    raise HTTPException(status_code=400, detail=f"Unsupported field type '{f.get('type')}'.")
                if ftype == "relation":
                    src = str(f.get("lookup_source") or "").strip().lower()
                    if src not in LOOKUP_SOURCES:
                        raise HTTPException(status_code=400, detail=f"Invalid lookup_source '{src}'. Allowed: {sorted(LOOKUP_SOURCES)}")
                if ftype == "computed":
                    formula = str(f.get("formula") or "").strip()
                    if not formula:
                        raise HTTPException(status_code=400, detail=f"Computed field '{fk}' requires a formula expression.")
                    validate_formula_syntax(formula)


def _next_revision_no(scope: str, target_key: str, variant_key: str) -> int:
    row = db_manager.execute_one(
        "SELECT COALESCE(MAX(revision_no), 0) AS m FROM meta_revisions WHERE scope = ? AND target_key = ? AND variant_key = ?",
        [scope, target_key, variant_key],
    )
    return int((row or {}).get("m") or 0) + 1


def _record_revision(scope: str, target_key: str, variant_key: str, before_obj: Any, after_obj: Any, author: str, reason: str) -> int:
    rev_no = _next_revision_no(scope, target_key, variant_key)
    db_manager.execute_write(
        """INSERT INTO meta_revisions (id, revision_no, scope, target_key, variant_key, before_json, after_json, author, reason, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PUBLISHED', ?)""",
        [
            f"REV-{uuid.uuid4().hex[:8].upper()}", rev_no, scope, target_key, variant_key,
            json.dumps(before_obj) if before_obj is not None else None,
            json.dumps(after_obj) if after_obj is not None else None,
            author, reason or "Updated via Low-Code Builder", datetime.now().isoformat(),
        ],
    )
    return rev_no


# ──────────────────── Automatic Doc Sync Pipeline ────────────────────

def sync_entity_doc(entity_key: str, variant_key: str = "default", change_summary: str = "") -> str:
    """Regenerates docs/generated/{entity_key}.md and appends to docs/CHANGELOG_UI.md."""
    safe_key = re.sub(r"[^a-z0-9_]", "_", str(entity_key or "").strip().lower()).strip("_")
    if not KEY_RE.match(safe_key):
        raise HTTPException(status_code=400, detail="Invalid entity_key for documentation sync.")
    GENERATED_DIR.mkdir(parents=True, exist_ok=True)
    doc_suffix = "" if variant_key == "default" else f"__{re.sub(r'[^a-z0-9_]', '_', variant_key.lower())}"
    doc_path = (GENERATED_DIR / f"{safe_key}{doc_suffix}.md").resolve()
    try:
        doc_path.relative_to(GENERATED_DIR.resolve())
    except ValueError:
        raise HTTPException(status_code=400, detail="Documentation path outside generated directory.")
    entity_key = safe_key
    ent = db_manager.execute_one("SELECT * FROM meta_entities WHERE entity_key = ?", [entity_key])
    lay = db_manager.execute_one("SELECT * FROM meta_layouts WHERE entity_key = ? AND variant_key = ?", [entity_key, variant_key])
    wf = db_manager.execute_one("SELECT * FROM meta_workflows WHERE entity_key = ? AND variant_key = ?", [entity_key, variant_key])
    acts = db_manager.execute_query("SELECT * FROM meta_actions WHERE entity_key = ? AND variant_key = ? ORDER BY sort_order", [entity_key, variant_key])

    label = (ent or {}).get("label") or entity_key
    desc = (ent or {}).get("description") or "Low-code parameterized ERP entity."
    layout_obj = json.loads((lay or {}).get("layout_json") or '{"sections":[]}')
    wf_obj = json.loads((wf or {}).get("workflow_json") or '{"states":[],"transitions":[]}')

    lines = [
        f"# {label} (`{entity_key}`)",
        "",
        f"> **Auto-generated from Low-Code Platform Metadata** — Variant: `{variant_key}` · Revision: `v{(lay or {}).get('active_revision', 1)}` · Updated: `{datetime.now().strftime('%Y-%m-%d %H:%M')}`",
        "",
        desc,
        "",
        "## Form Sections, Subsections & Fields",
        "",
    ]
    for sec in layout_obj.get("sections") or []:
        lines.append(f"### Section: {sec.get('title')}")
        if sec.get("subtitle"):
            lines.append(f"*{sec['subtitle']}*")
        lines.append("")
        for sub in sec.get("subsections") or []:
            lines.append(f"#### Subsection: {sub.get('title')}")
            lines.append("")
            lines.append("| Field Key | Label | Type | Placeholder / Config | Symbol (Prefix/Suffix) | Required | Condition |")
            lines.append("|---|---|---|---|---|---|---|")
            for f in sub.get("fields") or []:
                sym = " / ".join(x for x in [f.get("prefix", ""), f.get("suffix", "")] if x) or "—"
                cond = json.dumps(f["visible_if"]) if f.get("visible_if") else "Always"
                ftype = f.get("type")
                if ftype == "relation":
                    meta_col = f"lookup: `{f.get('lookup_source')}`"
                elif ftype == "computed":
                    meta_col = f"formula: `{f.get('formula')}`"
                else:
                    meta_col = f.get("placeholder") or "—"
                lines.append(
                    f"| `{f.get('key')}` | {f.get('label')} | `{ftype}` | {meta_col} | {sym} | {'Yes' if f.get('required') else 'No'} | `{cond}` |"
                )
            lines.append("")

    lines.extend(["## Workflow States & Transitions", ""])
    lines.append(f"- **Initial State:** `{wf_obj.get('initial_state', 'DRAFT')}`")
    lines.append(f"- **States:** {', '.join(f'`{s}`' for s in (wf_obj.get('states') or []))}")
    lines.append("")
    if wf_obj.get("transitions"):
        lines.append("| Button Label | From | To | Allowed Roles | Actions |")
        lines.append("|---|---|---|---|---|")
        for tr in wf_obj["transitions"]:
            roles = ", ".join(tr.get("allowed_roles") or ["*"])
            acts_txt = ", ".join(s.get("type", "") for s in (tr.get("on_enter") or [])) or "—"
            lines.append(f"| **{tr.get('label')}** | `{tr.get('from')}` | `{tr.get('to')}` | `{roles}` | {acts_txt} |")
        lines.append("")

    lines.extend(["## Custom Buttons & Functional Logic", ""])
    if acts:
        lines.append("| Button | Placement | Allowed Roles | Condition | Logic Steps |")
        lines.append("|---|---|---|---|---|")
        for a in acts:
            roles = ", ".join(json.loads(a.get("allowed_roles_json") or '["*"]'))
            steps = ", ".join(f"`{s.get('type')}`" for s in json.loads(a.get("steps_json") or "[]"))
            cond = a.get("condition_json") or "Always"
            lines.append(f"| **{a['label']}** | `{a['placement']}` | `{roles}` | `{cond}` | {steps} |")
    else:
        lines.append("No custom buttons configured yet.")
    lines.append("")
    lines.extend([
        "## Generic API Endpoints (MCP-Ready)",
        "",
        f"- `GET /api/v1/builder/schema/{entity_key}?variant={variant_key}`",
        f"- `GET /api/v1/builder/records/{entity_key}`",
        f"- `POST /api/v1/builder/records/{entity_key}`",
        f"- `PUT /api/v1/builder/records/{entity_key}/{{record_id}}`",
        f"- `POST /api/v1/builder/execute/{entity_key}/{{record_id}}/{{action_id}}`",
        "",
    ])

    doc_path.write_text("\n".join(lines), encoding="utf-8")

    # Append human-readable entry to CHANGELOG_UI.md
    if not CHANGELOG_FILE.exists():
        CHANGELOG_FILE.write_text("# UI Platform Change Log\n\nEvery low-code schema, workflow, button, or variant change saved from the UI is recorded here automatically.\n\n", encoding="utf-8")
    if change_summary:
        with CHANGELOG_FILE.open("a", encoding="utf-8") as fh:
            fh.write(f"- **{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}** — `{entity_key}` (`{variant_key}`): {change_summary}\n")

    return f"generated/{safe_key}{doc_suffix}.md"


# ──────────────────── Live ERP Lookup Sources (for `relation` fields) ────────────────────

@router.get("/lookup-sources", response_model=ApiResponse[List[Dict[str, str]]], dependencies=[Depends(require_permissions("DEV_MODE_ACCESS", "LOW_CODE_EDIT", "ROLES_EDIT"))])
def list_lookup_sources():
    return ApiResponse(data=[{"key": k, "label": v["label"]} for k, v in LOOKUP_SOURCES.items()])


@router.get("/lookups/{source}", response_model=ApiResponse[List[Dict[str, Any]]])
def fetch_lookup_options(source: str, q: str = Query(""), limit: int = Query(50, ge=1, le=200)):
    src_key = str(source or "").strip().lower()
    cfg = LOOKUP_SOURCES.get(src_key)
    if not cfg:
        raise HTTPException(status_code=404, detail=f"Unknown lookup source '{src_key}'. Allowed: {sorted(LOOKUP_SOURCES)}")
    query = q.strip().lower()
    if query:
        like = f"%{query}%"
        n_params = cfg["search_sql"].count("?") - 1
        rows = db_manager.execute_query(cfg["search_sql"], [like] * n_params + [limit])
    else:
        rows = db_manager.execute_query(cfg["sql"], [limit])
    return ApiResponse(data=rows)


# ──────────────────── Entities & Variants ────────────────────

def _user_role_set(user: Dict[str, Any]) -> set:
    roles = set()
    primary = str(user.get("role") or "").strip().upper()
    if primary:
        roles.add(primary)
    for sr in str(user.get("secondary_roles") or "").split(","):
        if sr.strip():
            roles.add(sr.strip().upper())
    return roles


def _parse_roles_list(val: Any) -> List[str]:
    if isinstance(val, list):
        out = [str(x).strip().upper() for x in val if str(x).strip()]
        return out or ["*"]
    if isinstance(val, str):
        out = [x.strip().upper() for x in val.split(",") if x.strip()]
        return out or ["*"]
    return ["*"]


def _decorate_entity(row: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    if not row:
        return None
    out = dict(row)
    try:
        out["allowed_roles"] = json.loads(out.get("allowed_roles_json") or '["*"]')
    except Exception:
        out["allowed_roles"] = ["*"]
    out["show_in_sidebar"] = bool(out.get("show_in_sidebar", False))
    out["sidebar_group"] = out.get("sidebar_group") or "CUSTOM APPS"
    return out


def _user_can_access_entity(user: Dict[str, Any], ent: Dict[str, Any]) -> bool:
    if is_super_admin_user(user.get("role") or "", user.get("secondary_roles")):
        return True
    allowed = {str(r).strip().upper() for r in (ent.get("allowed_roles") or ["*"])}
    if "*" in allowed:
        return True
    return bool(_user_role_set(user) & allowed)


@router.get("/published-apps", response_model=ApiResponse[List[Dict[str, Any]]])
def list_published_apps(user: Dict[str, Any] = Depends(get_current_user)):
    """Returns active custom apps published to the main ERP sidebar & permitted for the caller's role."""
    _ensure_builder_schema()
    rows = db_manager.execute_query(
        "SELECT * FROM meta_entities WHERE is_active = TRUE AND COALESCE(show_in_sidebar, FALSE) = TRUE ORDER BY label"
    )
    out = []
    for r in rows:
        dec = _decorate_entity(r)
        if dec and _user_can_access_entity(user, dec):
            out.append(dec)
    return ApiResponse(data=out)


@router.get("/runtime-schema/{entity_key}", response_model=ApiResponse[Dict[str, Any]])
def get_runtime_schema(
    entity_key: str,
    variant: str = Query("default"),
    user: Dict[str, Any] = Depends(get_current_user),
):
    """Runtime schema for business users opening a published custom app (no Dev Mode required)."""
    _ensure_builder_schema()
    ent_raw = db_manager.execute_one("SELECT * FROM meta_entities WHERE entity_key = ? AND is_active = TRUE", [entity_key])
    ent = _decorate_entity(ent_raw)
    if not ent:
        raise HTTPException(status_code=404, detail="App not found.")
    perms = user.get("permissions_set") or set()
    is_dev_or_admin = is_super_admin_user(user.get("role") or "", user.get("secondary_roles")) or bool(
        {"DEV_MODE_ACCESS", "LOW_CODE_EDIT", "ROLES_EDIT"} & perms
    )
    if not is_dev_or_admin:
        if not ent.get("show_in_sidebar"):
            raise HTTPException(status_code=403, detail="This app is not published for business users yet.")
        if not _user_can_access_entity(user, ent):
            raise HTTPException(status_code=403, detail="Your role does not have access to this custom app.")
    return _build_schema_response(ent, variant)


@router.get("/entities", response_model=ApiResponse[List[Dict[str, Any]]], dependencies=[Depends(require_permissions("DEV_MODE_ACCESS", "LOW_CODE_EDIT", "ROLES_EDIT"))])
def list_entities(include_hidden: bool = Query(False)):
    _ensure_builder_schema()
    if include_hidden:
        rows = db_manager.execute_query("SELECT * FROM meta_entities ORDER BY is_active DESC, label")
    else:
        rows = db_manager.execute_query("SELECT * FROM meta_entities WHERE COALESCE(is_active, TRUE) = TRUE ORDER BY label")
    return ApiResponse(data=[_decorate_entity(r) for r in rows])


@router.post("/entities", response_model=ApiResponse[Dict[str, Any]], status_code=201, dependencies=[Depends(require_permissions("LOW_CODE_EDIT", "ROLES_EDIT"))])
def create_entity(payload: Dict[str, Any], user: Dict[str, Any] = Depends(get_current_user)):
    _ensure_builder_schema()
    label = str(payload.get("label") or "").strip()
    raw_key = str(payload.get("entity_key") or label.lower().replace(" ", "_")).strip().lower()
    ekey = re.sub(r"[^a-z0-9_]", "_", raw_key).strip("_")
    if not label or not KEY_RE.match(ekey):
        raise HTTPException(status_code=400, detail="Valid label and lowercase alphanumeric entity_key required.")
    existing_ent = db_manager.execute_one("SELECT entity_key, is_active FROM meta_entities WHERE entity_key = ?", [ekey])
    if existing_ent:
        if not existing_ent.get("is_active", True):
            raise HTTPException(
                status_code=409,
                detail=f"Entity '{ekey}' already exists in Archived Apps. Restore it from the Archived Apps panel instead of creating a duplicate.",
            )
        raise HTTPException(status_code=409, detail=f"Entity '{ekey}' already exists.")
    show_in_sidebar = bool(payload.get("show_in_sidebar", False))
    allowed_roles = _parse_roles_list(payload.get("allowed_roles"))
    sidebar_group = str(payload.get("sidebar_group") or "CUSTOM APPS").strip().upper()[:40] or "CUSTOM APPS"
    now = datetime.now().isoformat()
    db_manager.execute_write(
        """INSERT INTO meta_entities (entity_key, label, description, icon, is_custom, is_active, variant_key, show_in_sidebar, allowed_roles_json, sidebar_group, updated_at)
           VALUES (?, ?, ?, ?, TRUE, TRUE, 'default', ?, ?, ?, ?)""",
        [ekey, label, str(payload.get("description") or ""), str(payload.get("icon") or "Layers"), show_in_sidebar, json.dumps(allowed_roles), sidebar_group, now],
    )
    blank_layout = {"sections": [{"id": "sec_main", "title": "Main Details", "subtitle": "", "columns": 2, "collapsible": False, "subsections": [{"id": "sub_1", "title": "General", "fields": [{"key": "title", "label": "Title", "type": "text", "placeholder": f"Enter {label.lower()} title", "prefix": "", "suffix": "", "required": True, "default": "", "span": 2, "visible_if": None}]}]}]}
    blank_wf = {"initial_state": "DRAFT", "states": ["DRAFT", "SUBMITTED", "APPROVED", "CLOSED"], "transitions": [{"id": "tr_1", "from": "DRAFT", "to": "SUBMITTED", "label": "Submit", "color": "#0284c7", "allowed_roles": ["*"], "condition": None, "on_enter": []}]}
    db_manager.execute_write("INSERT INTO meta_layouts (id, entity_key, variant_key, layout_json, active_revision, status, updated_at) VALUES (?, ?, 'default', ?, 1, 'PUBLISHED', ?)", [f"LAY-{uuid.uuid4().hex[:6].upper()}", ekey, json.dumps(blank_layout), now])
    db_manager.execute_write("INSERT INTO meta_workflows (id, entity_key, variant_key, workflow_json, active_revision, status, updated_at) VALUES (?, ?, 'default', ?, 1, 'PUBLISHED', ?)", [f"MWF-{uuid.uuid4().hex[:6].upper()}", ekey, json.dumps(blank_wf), now])
    _record_revision("entity", ekey, "default", None, {"label": label, "show_in_sidebar": show_in_sidebar, "allowed_roles": allowed_roles}, user.get("email") or "Admin", f"Created custom entity '{label}'")
    sync_entity_doc(ekey, "default", f"Created new low-code app **{label}**")
    return ApiResponse(data=_decorate_entity(db_manager.execute_one("SELECT * FROM meta_entities WHERE entity_key = ?", [ekey])), message="Entity created & documented")


@router.patch("/entities/{entity_key}", response_model=ApiResponse[Dict[str, Any]], dependencies=[Depends(require_permissions("LOW_CODE_EDIT", "ROLES_EDIT"))])
def update_entity(entity_key: str, payload: Dict[str, Any], user: Dict[str, Any] = Depends(get_current_user)):
    _ensure_builder_schema()
    existing = _decorate_entity(db_manager.execute_one("SELECT * FROM meta_entities WHERE entity_key = ?", [entity_key]))
    if not existing:
        raise HTTPException(status_code=404, detail="Entity not found")
    label = str(payload.get("label", existing["label"])).strip() or existing["label"]
    description = str(payload.get("description", existing.get("description") or ""))
    show_in_sidebar = bool(payload.get("show_in_sidebar", existing.get("show_in_sidebar", False)))
    allowed_roles = _parse_roles_list(payload.get("allowed_roles", existing.get("allowed_roles") or ["*"]))
    sidebar_group = str(payload.get("sidebar_group", existing.get("sidebar_group") or "CUSTOM APPS")).strip().upper()[:40] or "CUSTOM APPS"
    now = datetime.now().isoformat()
    db_manager.execute_write(
        """UPDATE meta_entities SET label=?, description=?, show_in_sidebar=?, allowed_roles_json=?, sidebar_group=?, updated_at=? WHERE entity_key=?""",
        [label, description, show_in_sidebar, json.dumps(allowed_roles), sidebar_group, now, entity_key],
    )
    _record_revision(
        "entity", entity_key, "default",
        {"label": existing["label"], "show_in_sidebar": existing["show_in_sidebar"], "allowed_roles": existing["allowed_roles"]},
        {"label": label, "show_in_sidebar": show_in_sidebar, "allowed_roles": allowed_roles},
        user.get("email") or "Admin",
        f"Updated publish settings (sidebar={'ON' if show_in_sidebar else 'OFF'}, roles={','.join(allowed_roles)})",
    )
    sync_entity_doc(entity_key, "default", f"Sidebar publish **{'ON' if show_in_sidebar else 'OFF'}** (roles: `{','.join(allowed_roles)}`)")
    return ApiResponse(data=_decorate_entity(db_manager.execute_one("SELECT * FROM meta_entities WHERE entity_key = ?", [entity_key])), message="App publish settings saved")


@router.delete("/entities/{entity_key}", response_model=ApiResponse[Dict[str, Any]], dependencies=[Depends(require_permissions("LOW_CODE_EDIT", "ROLES_EDIT"))])
def delete_entity(entity_key: str):
    """Soft-hides an entity (is_active=FALSE) so it can be restored anytime; records stay untouched."""
    db_manager.execute_write(
        "UPDATE meta_entities SET is_active = FALSE, show_in_sidebar = FALSE, updated_at = ? WHERE entity_key = ?",
        [datetime.now().isoformat(), entity_key],
    )
    return ApiResponse(data={"entity_key": entity_key, "is_active": False}, message="Entity archived (restore anytime; records preserved)")


@router.post("/entities/{entity_key}/restore", response_model=ApiResponse[Dict[str, Any]], dependencies=[Depends(require_permissions("LOW_CODE_EDIT", "ROLES_EDIT"))])
def restore_entity(entity_key: str):
    ent = db_manager.execute_one("SELECT entity_key FROM meta_entities WHERE entity_key = ?", [entity_key])
    if not ent:
        raise HTTPException(status_code=404, detail="Entity not found")
    db_manager.execute_write(
        "UPDATE meta_entities SET is_active = TRUE, updated_at = ? WHERE entity_key = ?",
        [datetime.now().isoformat(), entity_key],
    )
    return ApiResponse(data=_decorate_entity(db_manager.execute_one("SELECT * FROM meta_entities WHERE entity_key = ?", [entity_key])), message="Entity restored")


@router.get("/variants", response_model=ApiResponse[List[Dict[str, Any]]], dependencies=[Depends(require_permissions("DEV_MODE_ACCESS", "LOW_CODE_EDIT", "ROLES_EDIT"))])
def list_variants():
    _ensure_builder_schema()
    rows = db_manager.execute_query("SELECT * FROM meta_variants ORDER BY is_default DESC, label")
    for r in rows:
        try: r["role_keys"] = json.loads(r.get("role_keys_json") or '["*"]')
        except Exception: r["role_keys"] = ["*"]
    return ApiResponse(data=rows)


@router.post("/variants", response_model=ApiResponse[Dict[str, Any]], status_code=201, dependencies=[Depends(require_permissions("LOW_CODE_EDIT", "ROLES_EDIT"))])
def create_variant(payload: Dict[str, Any]):
    _ensure_builder_schema()
    label = str(payload.get("label") or "").strip()
    vkey = re.sub(r"[^a-z0-9_]", "_", str(payload.get("variant_key") or label.lower()).lower()).strip("_")
    if not label or not KEY_RE.match(vkey):
        raise HTTPException(status_code=400, detail="Valid variant label and key required.")
    roles = payload.get("role_keys") or ["*"]
    if isinstance(roles, str):
        roles = [x.strip().upper() for x in roles.split(",") if x.strip()]
    now = datetime.now().isoformat()
    db_manager.execute_write(
        "INSERT INTO meta_variants (variant_key, label, description, role_keys_json, theme_preset, base_currency, is_default, updated_at) VALUES (?, ?, ?, ?, ?, ?, FALSE, ?)",
        [vkey, label, str(payload.get("description") or ""), json.dumps(roles), str(payload.get("theme_preset") or "aurora"), payload.get("base_currency") or None, now],
    )
    return ApiResponse(data=db_manager.execute_one("SELECT * FROM meta_variants WHERE variant_key = ?", [vkey]), message="ERP variant created")


@router.delete("/variants/{variant_key}", response_model=ApiResponse[Dict[str, Any]], dependencies=[Depends(require_permissions("LOW_CODE_EDIT", "ROLES_EDIT"))])
def delete_variant(variant_key: str):
    if variant_key == "default":
        raise HTTPException(status_code=400, detail="Cannot delete default variant.")
    db_manager.execute_write("DELETE FROM meta_variants WHERE variant_key = ?", [variant_key])
    return ApiResponse(data={"variant_key": variant_key}, message="Variant deleted")


# ──────────────────── Combined Schema Read ────────────────────

def _build_schema_response(ent: Dict[str, Any], variant: str = "default") -> ApiResponse[Dict[str, Any]]:
    entity_key = ent["entity_key"]
    lay = db_manager.execute_one("SELECT * FROM meta_layouts WHERE entity_key = ? AND variant_key = ?", [entity_key, variant])
    if not lay and variant != "default":
        lay = db_manager.execute_one("SELECT * FROM meta_layouts WHERE entity_key = ? AND variant_key = 'default'", [entity_key])
    wf = db_manager.execute_one("SELECT * FROM meta_workflows WHERE entity_key = ? AND variant_key = ?", [entity_key, variant])
    if not wf and variant != "default":
        wf = db_manager.execute_one("SELECT * FROM meta_workflows WHERE entity_key = ? AND variant_key = 'default'", [entity_key])
    acts = db_manager.execute_query("SELECT * FROM meta_actions WHERE entity_key = ? AND is_active = TRUE AND variant_key IN (?, 'default') ORDER BY sort_order", [entity_key, variant])
    parsed_acts = []
    for a in acts:
        parsed_acts.append({
            **a,
            "allowed_roles": json.loads(a.get("allowed_roles_json") or '["*"]'),
            "condition": json.loads(a["condition_json"]) if a.get("condition_json") else None,
            "steps": json.loads(a.get("steps_json") or "[]"),
        })
    return ApiResponse(data={
        "entity": _decorate_entity(ent),
        "variant": variant,
        "layout": json.loads((lay or {}).get("layout_json") or '{"sections":[]}'),
        "layoutRevision": (lay or {}).get("active_revision", 1),
        "workflow": json.loads((wf or {}).get("workflow_json") or '{"initial_state":"DRAFT","states":["DRAFT"],"transitions":[]}'),
        "workflowRevision": (wf or {}).get("active_revision", 1),
        "actions": parsed_acts,
    })


@router.get("/schema/{entity_key}", response_model=ApiResponse[Dict[str, Any]], dependencies=[Depends(require_permissions("DEV_MODE_ACCESS", "LOW_CODE_EDIT", "ROLES_EDIT"))])
def get_entity_schema(entity_key: str, variant: str = Query("default")):
    _ensure_builder_schema()
    ent = db_manager.execute_one("SELECT * FROM meta_entities WHERE entity_key = ?", [entity_key])
    if not ent:
        raise HTTPException(status_code=404, detail="Entity not found")
    return _build_schema_response(ent, variant)


# ──────────────────── Layout & Workflow Save (Versioned + Auto-Doc) ────────────────────

@router.put("/layouts/{entity_key}", response_model=ApiResponse[Dict[str, Any]], dependencies=[Depends(require_permissions("LOW_CODE_EDIT", "ROLES_EDIT"))])
def save_layout(entity_key: str, payload: Dict[str, Any], user: Dict[str, Any] = Depends(get_current_user)):
    _ensure_builder_schema()
    if not KEY_RE.match(str(entity_key or "").strip().lower()):
        raise HTTPException(status_code=400, detail="Invalid entity_key.")
    variant = str(payload.get("variant_key") or "default")
    layout = payload.get("layout") or {}
    reason = str(payload.get("reason") or "Updated form layout & fields")
    _validate_layout(layout)

    existing = db_manager.execute_one("SELECT * FROM meta_layouts WHERE entity_key = ? AND variant_key = ?", [entity_key, variant])
    before_obj = json.loads(existing["layout_json"]) if existing else None
    rev_no = _record_revision("layout", entity_key, variant, before_obj, layout, user.get("email") or "Admin", reason)
    now = datetime.now().isoformat()
    if existing:
        db_manager.execute_write(
            "UPDATE meta_layouts SET layout_json=?, active_revision=?, updated_at=? WHERE id=?",
            [json.dumps(layout), rev_no, now, existing["id"]],
        )
    else:
        db_manager.execute_write(
            "INSERT INTO meta_layouts (id, entity_key, variant_key, layout_json, active_revision, status, updated_at) VALUES (?, ?, ?, ?, ?, 'PUBLISHED', ?)",
            [f"LAY-{uuid.uuid4().hex[:6].upper()}", entity_key, variant, json.dumps(layout), rev_no, now],
        )
    doc_rel = sync_entity_doc(entity_key, variant, f"Layout published **v{rev_no}** — {reason}")
    return ApiResponse(data={"revision": rev_no, "docPath": doc_rel}, message=f"Layout saved (v{rev_no}) & docs synced")


@router.put("/workflows/{entity_key}", response_model=ApiResponse[Dict[str, Any]], dependencies=[Depends(require_permissions("LOW_CODE_EDIT", "ROLES_EDIT"))])
def save_workflow(entity_key: str, payload: Dict[str, Any], user: Dict[str, Any] = Depends(get_current_user)):
    _ensure_builder_schema()
    if not KEY_RE.match(str(entity_key or "").strip().lower()):
        raise HTTPException(status_code=400, detail="Invalid entity_key.")
    variant = str(payload.get("variant_key") or "default")
    wf = payload.get("workflow") or {}
    reason = str(payload.get("reason") or "Updated workflow states & transitions")
    if not isinstance(wf.get("states"), list) or not wf["states"]:
        raise HTTPException(status_code=400, detail="Workflow must define at least one state.")

    existing = db_manager.execute_one("SELECT * FROM meta_workflows WHERE entity_key = ? AND variant_key = ?", [entity_key, variant])
    before_obj = json.loads(existing["workflow_json"]) if existing else None
    rev_no = _record_revision("workflow", entity_key, variant, before_obj, wf, user.get("email") or "Admin", reason)
    now = datetime.now().isoformat()
    if existing:
        db_manager.execute_write(
            "UPDATE meta_workflows SET workflow_json=?, active_revision=?, updated_at=? WHERE id=?",
            [json.dumps(wf), rev_no, now, existing["id"]],
        )
    else:
        db_manager.execute_write(
            "INSERT INTO meta_workflows (id, entity_key, variant_key, workflow_json, active_revision, status, updated_at) VALUES (?, ?, ?, ?, ?, 'PUBLISHED', ?)",
            [f"MWF-{uuid.uuid4().hex[:6].upper()}", entity_key, variant, json.dumps(wf), rev_no, now],
        )
    doc_rel = sync_entity_doc(entity_key, variant, f"Workflow published **v{rev_no}** — {reason}")
    return ApiResponse(data={"revision": rev_no, "docPath": doc_rel}, message=f"Workflow saved (v{rev_no}) & docs synced")


# ──────────────────── Custom Buttons / Actions CRUD ────────────────────

@router.post("/actions", response_model=ApiResponse[Dict[str, Any]], status_code=201, dependencies=[Depends(require_permissions("LOW_CODE_EDIT", "ROLES_EDIT"))])
def create_action(payload: Dict[str, Any], user: Dict[str, Any] = Depends(get_current_user)):
    _ensure_builder_schema()
    ekey = str(payload.get("entity_key") or "").strip().lower()
    variant = str(payload.get("variant_key") or "default")
    label = str(payload.get("label") or "").strip()
    steps = payload.get("steps") or []
    if not ekey or not KEY_RE.match(ekey) or not label:
        raise HTTPException(status_code=400, detail="Valid entity_key and button label required.")
    for s in steps:
        if s.get("type") not in ALLOWED_ACTION_STEPS:
            raise HTTPException(status_code=400, detail=f"Unsupported action step '{s.get('type')}'. Allowed: {sorted(ALLOWED_ACTION_STEPS)}")
    aid = f"ACT-{uuid.uuid4().hex[:6].upper()}"
    roles = payload.get("allowed_roles") or ["*"]
    if isinstance(roles, str):
        roles = [x.strip().upper() for x in roles.split(",") if x.strip()]
    now = datetime.now().isoformat()
    db_manager.execute_write(
        """INSERT INTO meta_actions (id, entity_key, variant_key, label, color, placement, allowed_roles_json, confirm_message, condition_json, steps_json, sort_order, is_active, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, ?)""",
        [
            aid, ekey, variant, label, str(payload.get("color") or "#0284c7"),
            str(payload.get("placement") or "row"), json.dumps(roles),
            str(payload.get("confirm_message") or ""),
            json.dumps(payload["condition"]) if payload.get("condition") else None,
            json.dumps(steps), int(payload.get("sort_order") or 0), now,
        ],
    )
    _record_revision("action", ekey, variant, None, {"id": aid, "label": label, "steps": steps}, user.get("email") or "Admin", f"Added button '{label}'")
    sync_entity_doc(ekey, variant, f"Added button **{label}**")
    return ApiResponse(data={"id": aid, "label": label}, message="Button created & documented")


@router.put("/actions/{action_id}", response_model=ApiResponse[Dict[str, Any]], dependencies=[Depends(require_permissions("LOW_CODE_EDIT", "ROLES_EDIT"))])
def update_action(action_id: str, payload: Dict[str, Any], user: Dict[str, Any] = Depends(get_current_user)):
    _ensure_builder_schema()
    existing = db_manager.execute_one("SELECT * FROM meta_actions WHERE id = ?", [action_id])
    if not existing:
        raise HTTPException(status_code=404, detail="Action button not found")
    label = str(payload.get("label", existing["label"])).strip()
    if not label:
        raise HTTPException(status_code=400, detail="Button label cannot be empty.")
    steps = payload.get("steps") if isinstance(payload.get("steps"), list) else json.loads(existing.get("steps_json") or "[]")
    for s in steps:
        if s.get("type") not in ALLOWED_ACTION_STEPS:
            raise HTTPException(status_code=400, detail=f"Unsupported action step '{s.get('type')}'. Allowed: {sorted(ALLOWED_ACTION_STEPS)}")
    roles = _parse_roles_list(payload.get("allowed_roles", json.loads(existing.get("allowed_roles_json") or '["*"]')))
    cond_val = payload["condition"] if "condition" in payload else (json.loads(existing["condition_json"]) if existing.get("condition_json") else None)
    now = datetime.now().isoformat()
    db_manager.execute_write(
        """UPDATE meta_actions SET label=?, color=?, placement=?, allowed_roles_json=?, confirm_message=?, condition_json=?, steps_json=?, updated_at=? WHERE id=?""",
        [
            label,
            str(payload.get("color") or existing.get("color") or "#0284c7"),
            str(payload.get("placement") or existing.get("placement") or "row"),
            json.dumps(roles),
            str(payload.get("confirm_message", existing.get("confirm_message") or "")),
            json.dumps(cond_val) if cond_val else None,
            json.dumps(steps),
            now,
            action_id,
        ],
    )
    ekey = existing["entity_key"]
    variant = existing.get("variant_key") or "default"
    _record_revision("action", ekey, variant, {"id": action_id, "label": existing["label"]}, {"id": action_id, "label": label, "steps": steps}, user.get("email") or "Admin", f"Updated button '{label}'")
    sync_entity_doc(ekey, variant, f"Updated button **{label}**")
    return ApiResponse(data={"id": action_id, "label": label}, message="Button updated & documented")


@router.delete("/actions/{action_id}", response_model=ApiResponse[Dict[str, Any]], dependencies=[Depends(require_permissions("LOW_CODE_EDIT", "ROLES_EDIT"))])
def delete_action(action_id: str, user: Dict[str, Any] = Depends(get_current_user)):
    row = db_manager.execute_one("SELECT * FROM meta_actions WHERE id = ?", [action_id])
    if row:
        db_manager.execute_write("DELETE FROM meta_actions WHERE id = ?", [action_id])
        sync_entity_doc(row["entity_key"], row.get("variant_key") or "default", f"Removed button **{row['label']}**")
    return ApiResponse(data={"id": action_id}, message="Button removed")


# ──────────────────── Revisions, Rollback & Export/Import Bundle ────────────────────

@router.get("/revisions", response_model=ApiResponse[List[Dict[str, Any]]], dependencies=[Depends(require_permissions("DEV_MODE_ACCESS", "LOW_CODE_EDIT", "ROLES_EDIT"))])
def list_revisions(target_key: Optional[str] = Query(None)):
    _ensure_builder_schema()
    if target_key:
        rows = db_manager.execute_query("SELECT * FROM meta_revisions WHERE target_key = ? ORDER BY created_at DESC LIMIT 100", [target_key])
    else:
        rows = db_manager.execute_query("SELECT * FROM meta_revisions ORDER BY created_at DESC LIMIT 100")
    return ApiResponse(data=rows)


@router.post("/revisions/{rev_id}/rollback", response_model=ApiResponse[Dict[str, Any]], dependencies=[Depends(require_permissions("LOW_CODE_EDIT", "ROLES_EDIT"))])
def rollback_revision(rev_id: str, user: Dict[str, Any] = Depends(get_current_user)):
    rev = db_manager.execute_one("SELECT * FROM meta_revisions WHERE id = ?", [rev_id])
    if not rev:
        raise HTTPException(status_code=404, detail="Revision not found")
    target_json = rev.get("after_json") or rev.get("before_json")
    if not target_json:
        raise HTTPException(status_code=400, detail="Revision has no restorable snapshot.")
    now = datetime.now().isoformat()
    if rev["scope"] == "layout":
        db_manager.execute_write(
            "UPDATE meta_layouts SET layout_json=?, active_revision=?, updated_at=? WHERE entity_key=? AND variant_key=?",
            [target_json, rev["revision_no"], now, rev["target_key"], rev["variant_key"]],
        )
    elif rev["scope"] == "workflow":
        db_manager.execute_write(
            "UPDATE meta_workflows SET workflow_json=?, active_revision=?, updated_at=? WHERE entity_key=? AND variant_key=?",
            [target_json, rev["revision_no"], now, rev["target_key"], rev["variant_key"]],
        )
    sync_entity_doc(rev["target_key"], rev["variant_key"], f"Rolled back **{rev['scope']}** to **v{rev['revision_no']}**")
    return ApiResponse(data={"restoredRevision": rev["revision_no"]}, message=f"Rolled back to v{rev['revision_no']}")


@router.get("/export-bundle", response_model=ApiResponse[Dict[str, Any]], dependencies=[Depends(require_permissions("DEV_MODE_ACCESS", "LOW_CODE_EDIT", "ROLES_EDIT"))])
def export_bundle():
    _ensure_builder_schema()
    return ApiResponse(data={
        "exportedAt": datetime.now().isoformat(),
        "entities": db_manager.execute_query("SELECT * FROM meta_entities"),
        "variants": db_manager.execute_query("SELECT * FROM meta_variants"),
        "layouts": db_manager.execute_query("SELECT * FROM meta_layouts"),
        "workflows": db_manager.execute_query("SELECT * FROM meta_workflows"),
        "actions": db_manager.execute_query("SELECT * FROM meta_actions"),
    })


@router.post("/import-bundle", response_model=ApiResponse[Dict[str, Any]], dependencies=[Depends(require_permissions("LOW_CODE_EDIT", "ROLES_EDIT"))])
def import_bundle(payload: Dict[str, Any], user: Dict[str, Any] = Depends(get_current_user)):
    """Additive upsert of an exported Low-Code JSON bundle (Staging -> Production safe)."""
    _ensure_builder_schema()
    now = datetime.now().isoformat()
    counts = {"variants": 0, "entities": 0, "layouts": 0, "workflows": 0, "actions": 0}
    synced_entities = set()

    for v in payload.get("variants") or []:
        vk = str(v.get("variant_key") or "").strip().lower()
        if not KEY_RE.match(vk):
            continue
        roles = v.get("role_keys_json") or json.dumps(v.get("role_keys") or ["*"])
        if db_manager.execute_one("SELECT variant_key FROM meta_variants WHERE variant_key = ?", [vk]):
            db_manager.execute_write(
                "UPDATE meta_variants SET label=?, description=?, role_keys_json=?, theme_preset=?, base_currency=?, updated_at=? WHERE variant_key=?",
                [v.get("label") or vk, v.get("description") or "", roles, v.get("theme_preset") or "aurora", v.get("base_currency"), now, vk],
            )
        else:
            db_manager.execute_write(
                "INSERT INTO meta_variants (variant_key, label, description, role_keys_json, theme_preset, base_currency, is_default, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                [vk, v.get("label") or vk, v.get("description") or "", roles, v.get("theme_preset") or "aurora", v.get("base_currency"), bool(v.get("is_default", False)), now],
            )
        counts["variants"] += 1

    for e in payload.get("entities") or []:
        ek = str(e.get("entity_key") or "").strip().lower()
        if not KEY_RE.match(ek):
            continue
        if db_manager.execute_one("SELECT entity_key FROM meta_entities WHERE entity_key = ?", [ek]):
            db_manager.execute_write(
                "UPDATE meta_entities SET label=?, description=?, icon=?, is_active=?, updated_at=? WHERE entity_key=?",
                [e.get("label") or ek, e.get("description") or "", e.get("icon") or "Layers", bool(e.get("is_active", True)), now, ek],
            )
        else:
            db_manager.execute_write(
                "INSERT INTO meta_entities (entity_key, label, description, icon, is_custom, is_active, variant_key, updated_at) VALUES (?, ?, ?, ?, TRUE, TRUE, ?, ?)",
                [ek, e.get("label") or ek, e.get("description") or "", e.get("icon") or "Layers", e.get("variant_key") or "default", now],
            )
        counts["entities"] += 1
        synced_entities.add(ek)

    for lay in payload.get("layouts") or []:
        ek = str(lay.get("entity_key") or "").strip().lower()
        vk = str(lay.get("variant_key") or "default")
        if not KEY_RE.match(ek):
            continue
        ljson = lay.get("layout_json")
        if isinstance(ljson, dict):
            _validate_layout(ljson)
            ljson = json.dumps(ljson)
        else:
            _validate_layout(json.loads(ljson or '{"sections":[]}'))
        existing = db_manager.execute_one("SELECT id FROM meta_layouts WHERE entity_key=? AND variant_key=?", [ek, vk])
        if existing:
            db_manager.execute_write("UPDATE meta_layouts SET layout_json=?, updated_at=? WHERE id=?", [ljson, now, existing["id"]])
        else:
            db_manager.execute_write(
                "INSERT INTO meta_layouts (id, entity_key, variant_key, layout_json, active_revision, status, updated_at) VALUES (?, ?, ?, ?, ?, 'PUBLISHED', ?)",
                [lay.get("id") or f"LAY-{uuid.uuid4().hex[:6].upper()}", ek, vk, ljson, int(lay.get("active_revision") or 1), now],
            )
        counts["layouts"] += 1
        synced_entities.add(ek)

    for wf in payload.get("workflows") or []:
        ek = str(wf.get("entity_key") or "").strip().lower()
        vk = str(wf.get("variant_key") or "default")
        if not KEY_RE.match(ek):
            continue
        wjson = wf.get("workflow_json")
        if isinstance(wjson, dict):
            wjson = json.dumps(wjson)
        existing = db_manager.execute_one("SELECT id FROM meta_workflows WHERE entity_key=? AND variant_key=?", [ek, vk])
        if existing:
            db_manager.execute_write("UPDATE meta_workflows SET workflow_json=?, updated_at=? WHERE id=?", [wjson, now, existing["id"]])
        else:
            db_manager.execute_write(
                "INSERT INTO meta_workflows (id, entity_key, variant_key, workflow_json, active_revision, status, updated_at) VALUES (?, ?, ?, ?, ?, 'PUBLISHED', ?)",
                [wf.get("id") or f"MWF-{uuid.uuid4().hex[:6].upper()}", ek, vk, wjson, int(wf.get("active_revision") or 1), now],
            )
        counts["workflows"] += 1
        synced_entities.add(ek)

    for a in payload.get("actions") or []:
        ek = str(a.get("entity_key") or "").strip().lower()
        if not KEY_RE.match(ek):
            continue
        aid = a.get("id") or f"ACT-{uuid.uuid4().hex[:6].upper()}"
        steps_json = a.get("steps_json") if isinstance(a.get("steps_json"), str) else json.dumps(a.get("steps") or [])
        parsed_steps = json.loads(steps_json or "[]")
        if any(s.get("type") not in ALLOWED_ACTION_STEPS for s in parsed_steps):
            continue
        roles_json = a.get("allowed_roles_json") if isinstance(a.get("allowed_roles_json"), str) else json.dumps(a.get("allowed_roles") or ["*"])
        cond_json = a.get("condition_json") if isinstance(a.get("condition_json"), str) else (json.dumps(a["condition"]) if a.get("condition") else None)
        if db_manager.execute_one("SELECT id FROM meta_actions WHERE id=?", [aid]):
            db_manager.execute_write(
                "UPDATE meta_actions SET label=?, color=?, placement=?, allowed_roles_json=?, confirm_message=?, condition_json=?, steps_json=?, sort_order=?, is_active=?, updated_at=? WHERE id=?",
                [a.get("label") or aid, a.get("color") or "#0284c7", a.get("placement") or "row", roles_json, a.get("confirm_message") or "", cond_json, steps_json, int(a.get("sort_order") or 0), bool(a.get("is_active", True)), now, aid],
            )
        else:
            db_manager.execute_write(
                """INSERT INTO meta_actions (id, entity_key, variant_key, label, color, placement, allowed_roles_json, confirm_message, condition_json, steps_json, sort_order, is_active, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                [aid, ek, a.get("variant_key") or "default", a.get("label") or aid, a.get("color") or "#0284c7", a.get("placement") or "row", roles_json, a.get("confirm_message") or "", cond_json, steps_json, int(a.get("sort_order") or 0), bool(a.get("is_active", True)), now],
            )
        counts["actions"] += 1
        synced_entities.add(ek)

    for ek in sorted(synced_entities):
        sync_entity_doc(ek, "default", "Imported from JSON bundle")
    _record_revision("bundle", "platform", "default", None, counts, user.get("email") or "Admin", "Imported Low-Code JSON bundle")
    return ApiResponse(data={"imported": counts, "syncedEntities": sorted(synced_entities)}, message="Bundle imported & docs synced")


# ──────────────────── Generic Records CRUD & Logic Runner ────────────────────

def _assert_record_access(entity_key: str, user: Dict[str, Any]) -> Dict[str, Any]:
    """Enforces entity existence, published flag & allowed_roles on ALL /records/* and /execute/* calls."""
    ent_raw = db_manager.execute_one("SELECT * FROM meta_entities WHERE entity_key = ? AND COALESCE(is_active, TRUE) = TRUE", [entity_key])
    ent = _decorate_entity(ent_raw)
    if not ent:
        raise HTTPException(status_code=404, detail="App not found or archived.")
    perms = user.get("permissions_set") or set()
    is_dev_or_admin = is_super_admin_user(user.get("role") or "", user.get("secondary_roles")) or bool(
        {"DEV_MODE_ACCESS", "LOW_CODE_EDIT", "ROLES_EDIT"} & perms
    )
    if not is_dev_or_admin:
        if not ent.get("show_in_sidebar"):
            raise HTTPException(status_code=403, detail="This app is not published for business users yet.")
        if not _user_can_access_entity(user, ent):
            raise HTTPException(status_code=403, detail="Your role does not have access to this custom app.")
    return ent


def _validate_required_fields(entity_key: str, variant_key: str, data: Dict[str, Any], status: str) -> None:
    """Server-side validation of required visible non-computed fields from live metadata."""
    lay = db_manager.execute_one(
        "SELECT layout_json FROM meta_layouts WHERE entity_key = ? AND variant_key IN (?, 'default') ORDER BY CASE WHEN variant_key = ? THEN 0 ELSE 1 END LIMIT 1",
        [entity_key, variant_key, variant_key],
    )
    if not lay or not lay.get("layout_json"):
        return
    layout_obj = json.loads(lay["layout_json"])
    for sec in layout_obj.get("sections") or []:
        for sub in sec.get("subsections") or []:
            for f in sub.get("fields") or []:
                if str(f.get("type") or "").lower() == "computed":
                    continue
                if not f.get("required"):
                    continue
                if not evaluate_condition(f.get("visible_if"), data, status):
                    continue
                val = data.get(f.get("key"))
                if val is None or str(val).strip() == "":
                    raise HTTPException(status_code=400, detail=f"Required field '{f.get('label') or f.get('key')}' cannot be empty.")


@router.get("/records/{entity_key}", response_model=ApiResponse[List[Dict[str, Any]]])
def list_records(entity_key: str, user: Dict[str, Any] = Depends(get_current_user)):
    _ensure_builder_schema()
    _assert_record_access(entity_key, user)
    rows = db_manager.execute_query("SELECT * FROM meta_records WHERE entity_key = ? ORDER BY created_at DESC", [entity_key])
    out = []
    for r in rows:
        out.append({
            "id": r["id"],
            "entity_key": r["entity_key"],
            "variant_key": r["variant_key"],
            "status": r["status"],
            "data": json.loads(r.get("data_json") or "{}"),
            "created_by": r.get("created_by"),
            "created_at": r.get("created_at"),
            "updated_at": r.get("updated_at"),
        })
    return ApiResponse(data=out)


@router.post("/records/{entity_key}", response_model=ApiResponse[Dict[str, Any]], status_code=201)
def create_record(entity_key: str, payload: Dict[str, Any], user: Dict[str, Any] = Depends(get_current_user)):
    _ensure_builder_schema()
    _assert_record_access(entity_key, user)
    variant_key = str(payload.get("variant_key") or "default")
    wf_row = db_manager.execute_one(
        "SELECT workflow_json FROM meta_workflows WHERE entity_key = ? AND variant_key IN (?, 'default') ORDER BY CASE WHEN variant_key = ? THEN 0 ELSE 1 END LIMIT 1",
        [entity_key, variant_key, variant_key],
    )
    init_state = (json.loads(wf_row["workflow_json"]).get("initial_state") if wf_row else None) or "DRAFT"
    rid = f"REC-{uuid.uuid4().hex[:6].upper()}"
    now = datetime.now().isoformat()
    data = payload.get("data") if isinstance(payload.get("data"), dict) else payload
    data = apply_computed_fields(entity_key, variant_key, dict(data))
    _validate_required_fields(entity_key, variant_key, data, init_state)
    db_manager.execute_write(
        "INSERT INTO meta_records (id, entity_key, variant_key, status, data_json, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [rid, entity_key, variant_key, init_state, json.dumps(data), user.get("email") or "User", now, now],
    )
    return ApiResponse(data={"id": rid, "entity_key": entity_key, "status": init_state, "data": data}, message="Record created")


@router.put("/records/{entity_key}/{record_id}", response_model=ApiResponse[Dict[str, Any]])
def update_record(entity_key: str, record_id: str, payload: Dict[str, Any], user: Dict[str, Any] = Depends(get_current_user)):
    _assert_record_access(entity_key, user)
    existing = db_manager.execute_one("SELECT * FROM meta_records WHERE id = ? AND entity_key = ?", [record_id, entity_key])
    if not existing:
        raise HTTPException(status_code=404, detail="Record not found")
    vkey = existing.get("variant_key") or "default"
    data = payload.get("data") if isinstance(payload.get("data"), dict) else payload
    data = apply_computed_fields(entity_key, vkey, dict(data))
    _validate_required_fields(entity_key, vkey, data, existing.get("status") or "DRAFT")
    db_manager.execute_write(
        "UPDATE meta_records SET data_json=?, updated_at=? WHERE id=?",
        [json.dumps(data), datetime.now().isoformat(), record_id],
    )
    return ApiResponse(data={"id": record_id, "entity_key": entity_key, "status": existing["status"], "data": data}, message="Record updated")


@router.delete("/records/{entity_key}/{record_id}", response_model=ApiResponse[Dict[str, Any]])
def delete_record(entity_key: str, record_id: str, user: Dict[str, Any] = Depends(get_current_user)):
    _assert_record_access(entity_key, user)
    db_manager.execute_write("DELETE FROM meta_records WHERE id = ? AND entity_key = ?", [record_id, entity_key])
    return ApiResponse(data={"id": record_id}, message="Record deleted")


def _execute_steps(steps: List[Dict[str, Any]], data: Dict[str, Any], status: str, user: Dict[str, Any], record_id: str) -> Tuple[Dict[str, Any], str, List[str]]:
    messages: List[str] = []
    for step in steps:
        stype = step.get("type")
        if stype == "set_field" and step.get("field"):
            data[step["field"]] = step.get("value")
        elif stype == "increment_field" and step.get("field"):
            try:
                cur = float(data.get(step["field"]) or 0.0)
            except (TypeError, ValueError):
                cur = 0.0
            try:
                delta = float(step.get("by") or 0.0)
            except (TypeError, ValueError):
                delta = 0.0
            data[step["field"]] = round(cur + delta, 2)
        elif stype in ("set_status", "transition_workflow"):
            new_st = step.get("status") or step.get("to_state")
            if new_st:
                status = str(new_st).upper()
        elif stype == "show_message" and step.get("text"):
            messages.append(str(step["text"]))
        elif stype == "create_task":
            db_manager.execute_write(
                """INSERT INTO workspace_tasks (id, title, description, category, priority, status, assigned_by)
                   VALUES (?, ?, ?, 'LOW_CODE', 'MEDIUM', 'ASSIGNED', ?)""",
                [
                    f"TSK-{uuid.uuid4().hex[:6].upper()}",
                    str(step.get("title") or f"Follow-up {record_id}"),
                    f"Auto-created by Low-Code action on record {record_id}",
                    user.get("email") or "System",
                ],
            )
            messages.append("Follow-up task created.")
        elif stype == "log_event":
            db_manager.execute_write(
                "INSERT INTO admin_access_logs (id, date_time, user_name, model_name, event, url) VALUES (?, ?, ?, 'LOW_CODE', ?, ?)",
                [f"AUD-{uuid.uuid4().hex[:8].upper()}", datetime.now().strftime("%Y-%m-%d %H:%M:%S"), user.get("email") or "User", str(step.get("text") or "ACTION"), f"/builder/records/{record_id}"],
            )
    return data, status, messages


@router.post("/execute/{entity_key}/{record_id}/{action_id}", response_model=ApiResponse[Dict[str, Any]])
def execute_button_or_transition(
    entity_key: str,
    record_id: str,
    action_id: str,
    user: Dict[str, Any] = Depends(get_current_user),
):
    """Runs either a custom button (meta_actions) OR a workflow transition safely (zero eval)."""
    _assert_record_access(entity_key, user)
    rec = db_manager.execute_one("SELECT * FROM meta_records WHERE id = ? AND entity_key = ?", [record_id, entity_key])
    if not rec:
        raise HTTPException(status_code=404, detail="Record not found")
    data = json.loads(rec.get("data_json") or "{}")
    status = str(rec.get("status") or "DRAFT")
    role = str(user.get("role") or "").upper()
    user_roles = {role}
    if user.get("secondary_roles"):
        for sr in str(user["secondary_roles"]).split(","):
            if sr.strip():
                user_roles.add(sr.strip().upper())
    is_admin = is_super_admin_user(role, user.get("secondary_roles"))

    # 1. Check custom buttons first
    act = db_manager.execute_one("SELECT * FROM meta_actions WHERE id = ? AND entity_key = ?", [action_id, entity_key])
    if act:
        allowed_roles = {r.upper() for r in json.loads(act.get("allowed_roles_json") or '["*"]')}
        if not is_admin and "*" not in allowed_roles and not (user_roles & allowed_roles):
            raise HTTPException(status_code=403, detail=f"Button requires one of roles: {sorted(allowed_roles)}")
        cond = json.loads(act["condition_json"]) if act.get("condition_json") else None
        if not evaluate_condition(cond, data, status):
            raise HTTPException(status_code=400, detail="Button condition is not met for this record.")
        steps = json.loads(act.get("steps_json") or "[]")
        new_data, new_status, msgs = _execute_steps(steps, data, status, user, record_id)
    else:
        # 2. Check workflow transitions
        rec_variant = rec.get("variant_key") or "default"
        wf_row = db_manager.execute_one(
            "SELECT workflow_json FROM meta_workflows WHERE entity_key = ? AND variant_key IN (?, 'default') ORDER BY CASE WHEN variant_key = ? THEN 0 ELSE 1 END LIMIT 1",
            [entity_key, rec_variant, rec_variant],
        )
        wf = json.loads((wf_row or {}).get("workflow_json") or '{"transitions":[]}')
        tr = next((t for t in wf.get("transitions") or [] if t.get("id") == action_id), None)
        if not tr:
            raise HTTPException(status_code=404, detail="Action or workflow transition not found.")
        if str(tr.get("from")).upper() != status.upper():
            raise HTTPException(status_code=400, detail=f"Transition requires state {tr.get('from')}, current is {status}.")
        allowed_roles = {r.upper() for r in (tr.get("allowed_roles") or ["*"])}
        if not is_admin and "*" not in allowed_roles and not (user_roles & allowed_roles):
            raise HTTPException(status_code=403, detail=f"Transition requires role: {sorted(allowed_roles)}")
        if not evaluate_condition(tr.get("condition"), data, status):
            raise HTTPException(status_code=400, detail="Transition condition not satisfied.")
        new_data, new_status, msgs = _execute_steps(tr.get("on_enter") or [], data, str(tr["to"]).upper(), user, record_id)

    new_data = apply_computed_fields(entity_key, rec.get("variant_key") or "default", dict(new_data))
    db_manager.execute_write(
        "UPDATE meta_records SET data_json=?, status=?, updated_at=? WHERE id=?",
        [json.dumps(new_data), new_status, datetime.now().isoformat(), record_id],
    )
    return ApiResponse(
        data={"id": record_id, "status": new_status, "data": new_data, "messages": msgs},
        message="; ".join(msgs) if msgs else "Executed successfully",
    )
