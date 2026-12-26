import re
import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from ....core.currency import get_base_currency, get_latest_rates_map
from ....core.database import db_manager
from ....core.deps import get_current_user, require_permissions
from ....models.common import ApiResponse
from .studio import get_studio_settings

router = APIRouter(prefix="/workspace-ux", tags=["Workspace UX & Approvals"])

_schema_ready = False


def _ensure_activity_schema() -> None:
    global _schema_ready
    if _schema_ready:
        return
    db_manager.execute_write(
        """
        CREATE TABLE IF NOT EXISTS record_activity_notes (
            id VARCHAR PRIMARY KEY,
            entity_type VARCHAR NOT NULL,
            entity_id VARCHAR NOT NULL,
            action_type VARCHAR DEFAULT 'NOTE',
            message VARCHAR NOT NULL,
            author_name VARCHAR,
            author_email VARCHAR,
            author_role VARCHAR,
            mentions VARCHAR,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        """
    )
    _schema_ready = True


def _to_base(val: float, curr: str, base_curr: str, rates_map: Dict[str, float]) -> float:
    c = (curr or base_curr).upper()
    if c == base_curr:
        return val
    r = rates_map.get(c)
    return (val / r) if r and r > 0 else val


class ApprovalActionRequest(BaseModel):
    entity_type: str  # 'sales_order' | 'purchase_order' | 'leave_request' | 'container'
    entity_id: str
    decision: str  # 'APPROVE' | 'REJECT'
    comment: Optional[str] = None


class ActivityNoteCreate(BaseModel):
    entity_type: str
    entity_id: str
    message: str


@router.get(
    "/approval-inbox",
    response_model=ApiResponse[Dict[str, Any]],
    dependencies=[Depends(require_permissions("APPROVAL_INBOX_ACCESS"))],
)
def get_approval_inbox():
    """Unified live Approval & Alerts Inbox across SOs, POs, Leave Requests, and Customs."""
    _ensure_activity_schema()
    base_curr = get_base_currency()
    rates_map = get_latest_rates_map(base_curr)
    items: List[Dict[str, Any]] = []

    so_rows = db_manager.execute_query(
        """
        SELECT id, so_number, customer_name, order_date, currency, grand_total, status
        FROM sales_orders
        WHERE UPPER(COALESCE(status, '')) IN ('DRAFT', 'PENDING_APPROVAL', 'BOG_APPROVAL')
        ORDER BY order_date DESC
        LIMIT 25
        """
    )
    for r in so_rows:
        curr = str(r.get("currency") or base_curr).upper()
        amt_base = _to_base(float(r.get("grand_total") or 0.0), curr, base_curr, rates_map)
        items.append({
            "id": f"so-{r['id']}",
            "entity_type": "sales_order",
            "entity_id": r["id"],
            "code": r.get("so_number") or r["id"],
            "title": f"Sales Order {r.get('so_number') or r['id']}",
            "subtitle": r.get("customer_name") or "Buyer",
            "status": str(r.get("status") or "PENDING").upper(),
            "date": str(r.get("order_date") or ""),
            "amount_base": round(amt_base, 2),
            "amount_raw": round(float(r.get("grand_total") or 0.0), 2),
            "currency": curr,
            "base_currency": base_curr,
            "target_tab": "finance",
            "target_sub_tab": "sales_orders",
            "priority": "high",
        })

    po_rows = db_manager.execute_query(
        """
        SELECT id, po_number, supplier_name, order_date, currency, grand_total, status
        FROM purchase_orders
        WHERE UPPER(COALESCE(status, '')) IN ('DRAFT', 'PENDING_APPROVAL', 'BOG_APPROVAL')
        ORDER BY order_date DESC
        LIMIT 25
        """
    )
    for r in po_rows:
        curr = str(r.get("currency") or base_curr).upper()
        amt_base = _to_base(float(r.get("grand_total") or 0.0), curr, base_curr, rates_map)
        items.append({
            "id": f"po-{r['id']}",
            "entity_type": "purchase_order",
            "entity_id": r["id"],
            "code": r.get("po_number") or r["id"],
            "title": f"Purchase Order {r.get('po_number') or r['id']}",
            "subtitle": r.get("supplier_name") or "Supplier",
            "status": str(r.get("status") or "PENDING").upper(),
            "date": str(r.get("order_date") or ""),
            "amount_base": round(amt_base, 2),
            "amount_raw": round(float(r.get("grand_total") or 0.0), 2),
            "currency": curr,
            "base_currency": base_curr,
            "target_tab": "procurement",
            "target_sub_tab": "purchase_orders",
            "priority": "high",
        })

    leave_rows = db_manager.execute_query(
        """
        SELECT id, employee_name, leave_type, start_date, end_date, total_days, reason, status
        FROM leave_requests
        WHERE UPPER(COALESCE(status, '')) = 'PENDING'
        ORDER BY created_at DESC
        LIMIT 25
        """
    )
    for r in leave_rows:
        items.append({
            "id": f"lv-{r['id']}",
            "entity_type": "leave_request",
            "entity_id": r["id"],
            "code": r["id"],
            "title": f"Leave Request · {r.get('employee_name') or 'Employee'}",
            "subtitle": f"{r.get('leave_type') or 'Leave'} · {r.get('total_days') or 1}d ({r.get('start_date')} → {r.get('end_date')})",
            "status": "PENDING",
            "date": str(r.get("start_date") or ""),
            "amount_base": None,
            "currency": None,
            "base_currency": base_curr,
            "target_tab": "attendance",
            "target_sub_tab": None,
            "priority": "medium",
        })

    cn_rows = db_manager.execute_query(
        """
        SELECT id, container_no, commodity, status, last_updated
        FROM containers
        WHERE UPPER(COALESCE(status, '')) IN ('PENDING_CUSTOMS', 'CUSTOMS_INSPECTION')
        ORDER BY last_updated DESC
        LIMIT 25
        """
    )
    for r in cn_rows:
        items.append({
            "id": f"cn-{r['id']}",
            "entity_type": "container",
            "entity_id": r["id"],
            "code": r.get("container_no") or r["id"],
            "title": f"Customs Clearance · {r.get('container_no') or r['id']}",
            "subtitle": r.get("commodity") or "Shipment Container",
            "status": str(r.get("status") or "PENDING_CUSTOMS").upper(),
            "date": str(r.get("last_updated") or "")[:10],
            "amount_base": None,
            "currency": None,
            "base_currency": base_curr,
            "target_tab": "operations",
            "target_sub_tab": None,
            "priority": "medium",
        })

    cc_rows: List[Dict[str, Any]] = []
    try:
        from .customs_clearance import ensure_customs_schema
        ensure_customs_schema()
        cc_rows = db_manager.execute_query(
            """
            SELECT id, clearance_no, commodity, stage, hold_flag, hold_reason, updated_at
            FROM customs_clearances
            WHERE hold_flag = TRUE OR UPPER(COALESCE(stage, '')) = 'RESOLUTION'
            ORDER BY updated_at DESC
            LIMIT 25
            """
        )
    except Exception:
        cc_rows = []
    for r in cc_rows:
        items.append({
            "id": f"cc-{r['id']}",
            "entity_type": "customs_clearance",
            "entity_id": r["id"],
            "code": r.get("clearance_no") or r["id"],
            "title": f"Customs Hold · {r.get('clearance_no') or r['id']}",
            "subtitle": r.get("hold_reason") or r.get("commodity") or "Resolution required",
            "status": "ON_HOLD" if r.get("hold_flag") else str(r.get("stage") or "RESOLUTION").upper(),
            "date": str(r.get("updated_at") or "")[:10],
            "amount_base": None,
            "currency": None,
            "base_currency": base_curr,
            "target_tab": "customs_clearance",
            "target_sub_tab": r["id"],
            "priority": "high",
        })

    return ApiResponse(
        message="Live approval inbox retrieved",
        data={
            "currency": base_curr,
            "total": len(items),
            "counts": {
                "sales_order": len(so_rows),
                "purchase_order": len(po_rows),
                "leave_request": len(leave_rows),
                "container": len(cn_rows) + len(cc_rows),
            },
            "items": items,
        },
    )


@router.post(
    "/approval-inbox/action",
    response_model=ApiResponse[Dict[str, Any]],
    dependencies=[Depends(require_permissions("APPROVAL_INBOX_ACTION"))],
)
def take_approval_action(
    payload: ApprovalActionRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Approve or Reject an inbox item directly and record an activity timeline entry."""
    _ensure_activity_schema()
    etype = payload.entity_type.strip().lower()
    decision = payload.decision.strip().upper()
    if decision not in ("APPROVE", "REJECT"):
        raise HTTPException(status_code=400, detail="decision must be APPROVE or REJECT")

    if etype == "customs_clearance":
        from .customs_clearance import _record_event, ensure_customs_schema
        ensure_customs_schema()
        rec = db_manager.execute_one(
            "SELECT id, clearance_no, stage, hold_flag, hold_reason FROM customs_clearances WHERE id = ? OR clearance_no = ?",
            [entity_id := payload.entity_id, payload.entity_id],
        )
        if not rec:
            raise HTTPException(status_code=404, detail="Customs clearance dossier not found")
        comment_txt = (payload.comment or "").strip()
        if decision == "APPROVE":
            new_status = "HOLD_CLEARED"
            db_manager.execute_write(
                """
                UPDATE customs_clearances
                SET hold_flag = FALSE, resolution_status = 'RESOLVED',
                    resolution_notes = COALESCE(NULLIF(?, ''), resolution_notes),
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
                """,
                [comment_txt, rec["id"]],
            )
            _record_event(
                rec["id"],
                "HOLD_RELEASED",
                f"Hold approved & released via Approval Inbox" + (f": {comment_txt}" if comment_txt else "."),
                current_user,
                rec.get("stage"),
                rec.get("stage"),
            )
        else:
            new_status = "RESOLUTION"
            db_manager.execute_write(
                """
                UPDATE customs_clearances
                SET hold_flag = TRUE, stage = 'RESOLUTION', resolution_status = 'OPEN',
                    hold_reason = COALESCE(NULLIF(?, ''), hold_reason),
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
                """,
                [comment_txt, rec["id"]],
            )
            _record_event(
                rec["id"],
                "HOLD_PLACED",
                f"Escalated to Resolution via Approval Inbox" + (f": {comment_txt}" if comment_txt else "."),
                current_user,
                rec.get("stage"),
                "RESOLUTION",
            )
        return ApiResponse(
            message=f"Customs dossier {decision.lower()}d successfully",
            data={"entity_type": etype, "entity_id": rec["id"], "new_status": new_status},
        )

    status_map = {
        "sales_order": ("CONFIRMED", "CANCELLED", "sales_orders"),
        "purchase_order": ("APPROVED", "CANCELLED", "purchase_orders"),
        "leave_request": ("APPROVED", "REJECTED", "leave_requests"),
        "container": ("CLEARED", "PENDING_CUSTOMS", "containers"),
    }
    if etype not in status_map:
        raise HTTPException(status_code=400, detail=f"Unsupported entity_type: {etype}")

    approve_st, reject_st, table_name = status_map[etype]
    existing = db_manager.execute_one(f"SELECT id, status FROM {table_name} WHERE id = ?", [payload.entity_id])
    if not existing:
        raise HTTPException(status_code=404, detail="Record not found")

    new_status = approve_st if decision == "APPROVE" else reject_st
    if etype == "container":
        db_manager.execute_write(
            f"UPDATE {table_name} SET status = ?, last_updated = CURRENT_TIMESTAMP WHERE id = ?",
            [new_status, payload.entity_id],
        )
    else:
        db_manager.execute_write(
            f"UPDATE {table_name} SET status = ? WHERE id = ?",
            [new_status, payload.entity_id],
        )

    note_id = f"ACT-{uuid.uuid4().hex[:10].upper()}"
    comment_txt = (payload.comment or "").strip()
    msg = f"{decision.title()}d via Approval Inbox → {new_status}" + (f": {comment_txt}" if comment_txt else "")
    mentions = ",".join(re.findall(r"@([a-zA-Z0-9._-]+)", msg))
    db_manager.execute_write(
        """
        INSERT INTO record_activity_notes
            (id, entity_type, entity_id, action_type, message, author_name, author_email, author_role, mentions)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        [
            note_id,
            etype,
            payload.entity_id,
            decision,
            msg,
            current_user.get("name") or current_user.get("email") or "System",
            current_user.get("email") or "",
            current_user.get("role") or "",
            mentions,
        ],
    )

    return ApiResponse(
        message=f"Record {decision.lower()}d successfully",
        data={"entity_type": etype, "entity_id": payload.entity_id, "new_status": new_status, "activity_id": note_id},
    )


@router.get(
    "/activity/{entity_type}/{entity_id}",
    response_model=ApiResponse[List[Dict[str, Any]]],
    dependencies=[Depends(require_permissions("ACTIVITY_TIMELINE_ACCESS"))],
)
def get_record_activity(entity_type: str, entity_id: str):
    _ensure_activity_schema()
    rows = db_manager.execute_query(
        """
        SELECT id, entity_type, entity_id, action_type, message, author_name, author_email, author_role, mentions, created_at
        FROM record_activity_notes
        WHERE LOWER(entity_type) = ? AND entity_id = ?
        ORDER BY created_at DESC
        LIMIT 100
        """,
        [entity_type.strip().lower(), entity_id],
    )
    for r in rows:
        if r.get("created_at"):
            r["created_at"] = str(r["created_at"])
    return ApiResponse(data=rows, message="Activity timeline retrieved")


@router.post(
    "/activity",
    status_code=201,
    response_model=ApiResponse[Dict[str, Any]],
    dependencies=[Depends(require_permissions("ACTIVITY_TIMELINE_CREATE"))],
)
def create_record_activity(
    payload: ActivityNoteCreate,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    _ensure_activity_schema()
    msg = (payload.message or "").strip()
    if not msg:
        raise HTTPException(status_code=400, detail="Message cannot be empty")
    note_id = f"ACT-{uuid.uuid4().hex[:10].upper()}"
    mentions = ",".join(re.findall(r"@([a-zA-Z0-9._-]+)", msg))
    db_manager.execute_write(
        """
        INSERT INTO record_activity_notes
            (id, entity_type, entity_id, action_type, message, author_name, author_email, author_role, mentions)
        VALUES (?, ?, ?, 'NOTE', ?, ?, ?, ?, ?)
        """,
        [
            note_id,
            payload.entity_type.strip().lower(),
            payload.entity_id,
            msg,
            current_user.get("name") or current_user.get("email") or "User",
            current_user.get("email") or "",
            current_user.get("role") or "",
            mentions,
        ],
    )
    row = db_manager.execute_one("SELECT * FROM record_activity_notes WHERE id = ?", [note_id])
    if row and row.get("created_at"):
        row["created_at"] = str(row["created_at"])
    return ApiResponse(data=row, message="Activity note posted")


@router.get(
    "/record-preview/{entity_type}/{entity_id}",
    response_model=ApiResponse[Dict[str, Any]],
    dependencies=[Depends(require_permissions("RECORD_DRAWER_ACCESS"))],
)
def get_record_preview(entity_type: str, entity_id: str):
    etype = entity_type.strip().lower()
    if etype == "sales_order":
        rec = db_manager.execute_one("SELECT * FROM sales_orders WHERE id = ? OR so_number = ?", [entity_id, entity_id])
        if not rec:
            raise HTTPException(status_code=404, detail="Sales Order not found")
        return ApiResponse(
            data={
                "entity_type": etype,
                "id": rec["id"],
                "code": rec.get("so_number") or rec["id"],
                "title": rec.get("customer_name") or "Sales Order",
                "status": str(rec.get("status") or "DRAFT").upper(),
                "currency": str(rec.get("currency") or "USD").upper(),
                "total": float(rec.get("grand_total") or 0.0),
                "date": str(rec.get("order_date") or ""),
                "meta": [
                    {"label": "Customer PO", "value": rec.get("customer_po_number") or "—"},
                    {"label": "Delivery Date", "value": str(rec.get("delivery_date") or "—")},
                    {"label": "Payment Terms", "value": rec.get("payment_terms") or "—"},
                    {"label": "Incoterms", "value": f"{rec.get('incoterms') or ''} {rec.get('incoterms_location') or ''}".strip() or "—"},
                    {"label": "Territory", "value": rec.get("territory") or "—"},
                    {"label": "Salesperson", "value": rec.get("salesperson") or "—"},
                ],
                "target_tab": "finance",
                "target_sub_tab": "sales_orders",
                "pdf_url": f"/pdf/sales-order/{rec['id']}",
            }
        )
    if etype == "purchase_order":
        rec = db_manager.execute_one("SELECT * FROM purchase_orders WHERE id = ? OR po_number = ?", [entity_id, entity_id])
        if not rec:
            raise HTTPException(status_code=404, detail="Purchase Order not found")
        return ApiResponse(
            data={
                "entity_type": etype,
                "id": rec["id"],
                "code": rec.get("po_number") or rec["id"],
                "title": rec.get("supplier_name") or "Purchase Order",
                "status": str(rec.get("status") or "DRAFT").upper(),
                "currency": str(rec.get("currency") or "USD").upper(),
                "total": float(rec.get("grand_total") or 0.0),
                "date": str(rec.get("order_date") or ""),
                "meta": [
                    {"label": "Expected Delivery", "value": str(rec.get("expected_delivery_date") or "—")},
                    {"label": "Warehouse", "value": rec.get("delivery_warehouse") or "—"},
                    {"label": "Payment Terms", "value": rec.get("payment_terms") or "—"},
                    {"label": "Incoterms", "value": f"{rec.get('incoterms') or ''} {rec.get('incoterms_location') or ''}".strip() or "—"},
                ],
                "target_tab": "procurement",
                "target_sub_tab": "purchase_orders",
                "pdf_url": f"/pdf/purchase-order/{rec['id']}",
            }
        )
    if etype == "leave_request":
        rec = db_manager.execute_one("SELECT * FROM leave_requests WHERE id = ?", [entity_id])
        if not rec:
            raise HTTPException(status_code=404, detail="Leave Request not found")
        return ApiResponse(
            data={
                "entity_type": etype,
                "id": rec["id"],
                "code": rec["id"],
                "title": rec.get("employee_name") or "Leave Request",
                "status": str(rec.get("status") or "PENDING").upper(),
                "currency": None,
                "total": None,
                "date": str(rec.get("start_date") or ""),
                "meta": [
                    {"label": "Leave Type", "value": rec.get("leave_type") or "—"},
                    {"label": "Dates", "value": f"{rec.get('start_date')} → {rec.get('end_date')}"},
                    {"label": "Total Days", "value": str(rec.get("total_days") or 1)},
                    {"label": "Reason", "value": rec.get("reason") or "—"},
                ],
                "target_tab": "attendance",
                "target_sub_tab": None,
                "pdf_url": None,
            }
        )
    if etype == "container":
        rec = db_manager.execute_one("SELECT * FROM containers WHERE id = ? OR container_no = ?", [entity_id, entity_id])
        if not rec:
            raise HTTPException(status_code=404, detail="Container not found")
        return ApiResponse(
            data={
                "entity_type": etype,
                "id": rec["id"],
                "code": rec.get("container_no") or rec["id"],
                "title": rec.get("commodity") or "Container",
                "status": str(rec.get("status") or "LOADED").upper(),
                "currency": None,
                "total": None,
                "date": str(rec.get("last_updated") or "")[:10],
                "meta": [
                    {"label": "Seal No", "value": rec.get("seal_no") or "—"},
                    {"label": "Shipment ID", "value": rec.get("shipment_id") or "—"},
                    {"label": "Gross Weight", "value": f"{rec.get('gross_weight_kg') or 0} kg"},
                    {"label": "Net Weight", "value": f"{rec.get('net_weight_kg') or 0} kg"},
                ],
                "target_tab": "operations",
                "target_sub_tab": None,
                "pdf_url": None,
            }
        )
    if etype == "customs_clearance":
        from .customs_clearance import _compute_metrics, ensure_customs_schema
        ensure_customs_schema()
        rec = db_manager.execute_one(
            "SELECT * FROM customs_clearances WHERE id = ? OR clearance_no = ?",
            [entity_id, entity_id],
        )
        if not rec:
            raise HTTPException(status_code=404, detail="Customs clearance dossier not found")
        base_curr = get_base_currency()
        rates_map = get_latest_rates_map(base_curr)
        m = _compute_metrics(rec, base_curr, rates_map)
        meta = [
            {"label": "Stage", "value": str(m.get("stage") or "ARRIVAL")},
            {"label": "Direction", "value": str(m.get("direction") or "IMPORT")},
            {"label": "B/L / AWB", "value": m.get("bl_no") or m.get("awb_no") or "—"},
            {"label": "Container", "value": m.get("container_no") or "—"},
            {"label": "Port of Entry", "value": m.get("port_of_entry") or "—"},
            {"label": "Customs Lane", "value": str(m.get("customs_lane") or "GREEN")},
            {"label": "QC Status", "value": str(m.get("qc_status") or "PENDING")},
            {"label": "Free Days", "value": f"{m.get('free_days_remaining', 0)}d remaining"},
        ]
        if m.get("hold_reason"):
            meta.append({"label": "Hold Reason", "value": m["hold_reason"]})
        if m.get("customs_broker"):
            meta.append({"label": "Broker", "value": m["customs_broker"]})
        return ApiResponse(
            data={
                "entity_type": etype,
                "id": m["id"],
                "code": m.get("clearance_no") or m["id"],
                "title": m.get("commodity") or "Customs Clearance",
                "status": "ON_HOLD" if m.get("hold_flag") else str(m.get("stage") or "ARRIVAL").upper(),
                "currency": str(m.get("currency") or "USD").upper(),
                "total": float(m.get("total_clearance_cost") or 0.0),
                "date": str(m.get("eta") or m.get("updated_at") or "")[:10],
                "meta": meta,
                "target_tab": "customs_clearance",
                "target_sub_tab": m["id"],
                "pdf_url": None,
            }
        )
    raise HTTPException(status_code=400, detail=f"Unsupported entity_type: {etype}")


@router.get(
    "/onboarding-status",
    response_model=ApiResponse[Dict[str, Any]],
    dependencies=[Depends(require_permissions("ONBOARDING_CHECKLIST_ACCESS"))],
)
def get_onboarding_status():
    """Real live DuckDB checklist confirming whether key ERP setup steps are complete."""
    studio = get_studio_settings()
    company_name = str(studio.get("company_name") or "").strip()
    is_branded = bool(company_name and company_name.lower() not in ("your company name", "your company erp"))

    currencies_cnt = int((db_manager.execute_one("SELECT COUNT(*) as c FROM currencies WHERE is_active = TRUE") or {}).get("c", 0))
    partners_cnt = int((db_manager.execute_one("SELECT COUNT(*) as c FROM partners") or {}).get("c", 0))
    products_cnt = int((db_manager.execute_one("SELECT COUNT(*) as c FROM products") or {}).get("c", 0))
    invoices_cnt = int((db_manager.execute_one("SELECT COUNT(*) as c FROM sales_invoices") or {}).get("c", 0))
    employees_cnt = int((db_manager.execute_one("SELECT COUNT(*) as c FROM employees") or {}).get("c", 0))

    steps = [
        {"id": "company", "label": "Configure company branding & base currency", "done": is_branded, "target": "settings_studio", "sub_tab": None},
        {"id": "currencies", "label": "Activate multi-currency exchange rates", "done": currencies_cnt >= 2, "detail": f"{currencies_cnt} active currencies", "target": "settings_studio", "sub_tab": None},
        {"id": "partners", "label": "Add buyers & suppliers", "done": partners_cnt >= 1, "detail": f"{partners_cnt} partners", "target": "buyers", "sub_tab": None},
        {"id": "products", "label": "Load product catalog SKUs", "done": products_cnt >= 1, "detail": f"{products_cnt} SKUs", "target": "products", "sub_tab": None},
        {"id": "employees", "label": "Onboard team & assign RBAC roles", "done": employees_cnt >= 1, "detail": f"{employees_cnt} staff", "target": "employees", "sub_tab": None},
        {"id": "invoice", "label": "Issue your first commercial invoice", "done": invoices_cnt >= 1, "detail": f"{invoices_cnt} invoices", "target": "finance", "sub_tab": "invoices"},
    ]
    completed = sum(1 for s in steps if s["done"])
    return ApiResponse(
        data={
            "completed": completed,
            "total": len(steps),
            "percent": round((completed / len(steps)) * 100) if steps else 100,
            "all_done": completed == len(steps),
            "steps": steps,
            "checked_at": datetime.now().isoformat(),
        }
    )
