from typing import Any, Dict, List
from fastapi import APIRouter, Query

from ....core.database import db_manager
from ....models.common import ApiResponse

router = APIRouter(tags=["Global Search & Document Links"])


@router.get("/search", response_model=ApiResponse[List[Dict[str, Any]]])
def global_search(q: str = Query(..., min_length=1)):
    """Cross-module global search powering the ERP-wide Cmd+K Command Palette."""
    pattern = f"%{q.strip()}%"
    results: List[Dict[str, Any]] = []

    def _safe_query(sql: str, params: List[Any], mapper):
        try:
            for r in db_manager.execute_query(sql, params):
                results.append(mapper(r))
        except Exception:
            pass

    _safe_query(
        "SELECT id, so_number, customer_name, status, currency, grand_total FROM sales_orders WHERE so_number ILIKE ? OR customer_name ILIKE ? LIMIT 5",
        [pattern, pattern],
        lambda r: {
            "type": "Sales Order",
            "id": r["id"],
            "title": r.get("so_number") or r["id"],
            "subtitle": f"{r.get('customer_name') or ''} · {r.get('status') or ''} · {r.get('currency') or 'USD'} {r.get('grand_total') or 0:,.2f}",
            "tab": "finance",
            "subTab": "sales_orders",
        },
    )
    _safe_query(
        "SELECT id, po_number, supplier_name, status, currency, grand_total FROM purchase_orders WHERE po_number ILIKE ? OR supplier_name ILIKE ? LIMIT 5",
        [pattern, pattern],
        lambda r: {
            "type": "Purchase Order",
            "id": r["id"],
            "title": r.get("po_number") or r["id"],
            "subtitle": f"{r.get('supplier_name') or ''} · {r.get('status') or ''} · {r.get('currency') or 'USD'} {r.get('grand_total') or 0:,.2f}",
            "tab": "procurement",
            "subTab": "purchase_orders",
        },
    )
    _safe_query(
        "SELECT id, invoice_number, customer_name, status, currency, grand_total FROM sales_invoices WHERE invoice_number ILIKE ? OR customer_name ILIKE ? LIMIT 5",
        [pattern, pattern],
        lambda r: {
            "type": "Invoice",
            "id": r["id"],
            "title": r.get("invoice_number") or r["id"],
            "subtitle": f"{r.get('customer_name') or ''} · {r.get('status') or ''} · {r.get('currency') or 'USD'} {r.get('grand_total') or 0:,.2f}",
            "tab": "finance",
            "subTab": "invoices",
        },
    )
    _safe_query(
        "SELECT id, pi_no, buyer_name, status FROM proforma_invoices WHERE pi_no ILIKE ? OR buyer_name ILIKE ? LIMIT 5",
        [pattern, pattern],
        lambda r: {
            "type": "Proforma Invoice",
            "id": r["id"],
            "title": r.get("pi_no") or r["id"],
            "subtitle": f"{r.get('buyer_name') or ''} · {r.get('status') or ''}",
            "tab": "proforma_invoice",
            "subTab": None,
        },
    )
    _safe_query(
        "SELECT id, name, category, grade, origin FROM products WHERE name ILIKE ? OR category ILIKE ? OR grade ILIKE ? OR origin ILIKE ? LIMIT 5",
        [pattern, pattern, pattern, pattern],
        lambda r: {
            "type": "Product",
            "id": r["id"],
            "title": r.get("name") or r["id"],
            "subtitle": f"{r.get('category') or ''} · {r.get('grade') or ''} · {r.get('origin') or ''}",
            "tab": "products",
            "subTab": None,
        },
    )
    _safe_query(
        "SELECT id, name, type, country FROM partners WHERE name ILIKE ? OR type ILIKE ? OR country ILIKE ? LIMIT 5",
        [pattern, pattern, pattern],
        lambda r: {
            "type": f"Partner ({r.get('type') or 'TRADE'})",
            "id": r["id"],
            "title": r.get("name") or r["id"],
            "subtitle": r.get("country") or "",
            "tab": "suppliers" if str(r.get("type", "")).upper() == "SUPPLIER" else "buyers",
            "subTab": None,
        },
    )
    _safe_query(
        "SELECT id, employee_code, full_name, email, department, designation FROM employees WHERE full_name ILIKE ? OR employee_code ILIKE ? OR email ILIKE ? OR department ILIKE ? LIMIT 5",
        [pattern, pattern, pattern, pattern],
        lambda r: {
            "type": "Employee",
            "id": r["id"],
            "title": r.get("full_name") or r["id"],
            "subtitle": f"{r.get('employee_code') or ''} · {r.get('department') or ''} · {r.get('designation') or ''}",
            "tab": "employees",
            "subTab": None,
        },
    )

    return ApiResponse(data=results[:30])


@router.get("/links", response_model=ApiResponse[List[Dict[str, Any]]])
def get_linked_documents(
    entity_type: str = Query(..., description="sales_order | purchase_order | invoice | proforma_invoice"),
    entity_id: str = Query(...),
):
    """Returns live upstream/downstream linked document counts (Odoo Smart Buttons / ERPNext Dashboard Map)."""
    links: List[Dict[str, Any]] = []

    def _count(sql: str, params: List[Any]) -> int:
        try:
            row = db_manager.execute_one(sql, params)
            return int((row or {}).get("c") or 0)
        except Exception:
            return 0

    et = entity_type.lower()
    if et == "sales_order":
        so = db_manager.execute_one("SELECT id, so_number FROM sales_orders WHERE id = ? OR so_number = ?", [entity_id, entity_id])
        so_no = (so or {}).get("so_number") or entity_id
        so_id = (so or {}).get("id") or entity_id
        links = [
            {"label": "Invoices", "count": _count("SELECT COUNT(*) AS c FROM sales_invoices WHERE sales_order_id = ? OR so_number = ?", [so_id, so_no]), "tab": "finance", "subTab": "invoices"},
            {"label": "Payments", "count": _count("SELECT COUNT(*) AS c FROM accounts_payments WHERE reference_no ILIKE ?", [f"%{so_no}%"]), "tab": "accounts", "subTab": "ALL_PAYMENT"},
            {"label": "Doc Packs", "count": _count("SELECT COUNT(*) AS c FROM document_submissions WHERE ref_no ILIKE ? OR contract_no ILIKE ?", [f"%{so_no}%", f"%{so_no}%"]), "tab": "operations", "subTab": "documents"},
            {"label": "Notes", "count": _count("SELECT COUNT(*) AS c FROM debit_credit_notes WHERE invoice_ref ILIKE ?", [f"%{so_no}%"]), "tab": "finance", "subTab": "notes"},
            {"label": "Attachments", "count": _count("SELECT COUNT(*) AS c FROM attachments WHERE entity_type = 'sales_order' AND entity_id = ?", [so_id]), "tab": None, "subTab": None},
        ]
    elif et == "purchase_order":
        po = db_manager.execute_one("SELECT id, po_number FROM purchase_orders WHERE id = ? OR po_number = ?", [entity_id, entity_id])
        po_no = (po or {}).get("po_number") or entity_id
        po_id = (po or {}).get("id") or entity_id
        links = [
            {"label": "GRNs", "count": _count("SELECT COUNT(*) AS c FROM goods_receipt_notes WHERE po_id = ?", [po_id]), "tab": "procurement", "subTab": "grn"},
            {"label": "Executions", "count": _count("SELECT COUNT(*) AS c FROM order_executions WHERE po_no ILIKE ?", [f"%{po_no}%"]), "tab": "operations", "subTab": "executions"},
            {"label": "Loading Slips", "count": _count("SELECT COUNT(*) AS c FROM loading_slips WHERE po_numbers ILIKE ?", [f"%{po_no}%"]), "tab": "operations", "subTab": "loading"},
            {"label": "Payments", "count": _count("SELECT COUNT(*) AS c FROM accounts_payments WHERE reference_no ILIKE ?", [f"%{po_no}%"]), "tab": "accounts", "subTab": "ALL_PAYMENT"},
            {"label": "Attachments", "count": _count("SELECT COUNT(*) AS c FROM attachments WHERE entity_type = 'purchase_order' AND entity_id = ?", [po_id]), "tab": None, "subTab": None},
        ]
    elif et == "invoice":
        inv = db_manager.execute_one("SELECT id, invoice_number, sales_order_id FROM sales_invoices WHERE id = ? OR invoice_number = ?", [entity_id, entity_id])
        inv_no = (inv or {}).get("invoice_number") or entity_id
        inv_id = (inv or {}).get("id") or entity_id
        links = [
            {"label": "Sales Orders", "count": 1 if (inv or {}).get("sales_order_id") else 0, "tab": "finance", "subTab": "sales_orders"},
            {"label": "Payments", "count": _count("SELECT COUNT(*) AS c FROM payment_entries WHERE allocated_to_invoice = ? OR allocated_invoice_number = ?", [inv_id, inv_no]), "tab": "accounts", "subTab": "ALL_PAYMENT"},
            {"label": "Notes", "count": _count("SELECT COUNT(*) AS c FROM debit_credit_notes WHERE invoice_ref ILIKE ?", [f"%{inv_no}%"]), "tab": "finance", "subTab": "notes"},
            {"label": "Attachments", "count": _count("SELECT COUNT(*) AS c FROM attachments WHERE entity_type = 'invoice' AND entity_id = ?", [inv_id]), "tab": None, "subTab": None},
        ]

    return ApiResponse(data=links)
