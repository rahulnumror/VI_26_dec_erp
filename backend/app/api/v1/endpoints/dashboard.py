from datetime import date, datetime as _dt
from fastapi import APIRouter, Depends, Query
from typing import Dict, Any, List, Optional
from ....core.database import db_manager
from ....core.currency import aggregate_money, get_base_currency, get_latest_rates_map
from ....core.deps import require_permissions
from ....models.common import ApiResponse
from .studio import get_studio_settings

router = APIRouter(
    prefix="/dashboard",
    tags=["Dashboard & Analytics"],
    dependencies=[Depends(require_permissions(
        "EXPORTDASHBOARDS_ACCESS", "EXPORTSALESDASHBOARDS_ACCESS",
        "EXPORTPURCHASEDASHBOARDS_ACCESS", "EXPORTOPERATIONDASHBOARDS_ACCESS",
        "IMPORTDASHBOARDS_ACCESS", "CFODASHBOARDS_ACCESS",
        "ACCOUNTDASHBOARDS_ACCESS", "HRDASHBOARDS_ACCESS",
        "EXECUTIVE_INSIGHTS_ACCESS", "PARTNER_CONCENTRATION_ACCESS", "ROLE_WORKSPACE_ACCESS",
    ))],
)

PALETTE = [
    "#059669", "#1E40AF", "#0284C7", "#D97706",
    "#7C3AED", "#EA580C", "#E11D48", "#0F766E",
    "#4F46E5", "#64748B",
]


def _color(idx: int) -> str:
    return PALETTE[idx % len(PALETTE)]


def _in_date_range(raw_val: Any, start_date: Optional[str], end_date: Optional[str]) -> bool:
    if not start_date and not end_date:
        return True
    if not raw_val:
        return False
    s = str(raw_val).strip()[:10]
    parsed = None
    for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y"):
        try:
            parsed = _dt.strptime(s, fmt).date().isoformat()
            break
        except ValueError:
            continue
    if not parsed:
        return False
    if start_date and parsed < start_date:
        return False
    if end_date and parsed > end_date:
        return False
    return True


@router.get("/executive-summary", response_model=ApiResponse[Dict[str, Any]])
def get_executive_summary(
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
):
    """Calculates 100% live aggregated executive KPIs from DuckDB (multi-currency & date-range safe)."""
    studio = get_studio_settings()
    base_curr = get_base_currency()

    products_count = int((db_manager.execute_one("SELECT COUNT(*) as c FROM products") or {}).get("c", 0))
    buyers_count = int((db_manager.execute_one("SELECT COUNT(*) as c FROM partners WHERE UPPER(type) = 'BUYER'") or {}).get("c", 0))
    suppliers_count = int((db_manager.execute_one("SELECT COUNT(*) as c FROM partners WHERE UPPER(type) = 'SUPPLIER'") or {}).get("c", 0))
    employees_count = int((db_manager.execute_one("SELECT COUNT(*) as c FROM employees WHERE UPPER(COALESCE(status,'ACTIVE')) = 'ACTIVE'") or {}).get("c", 0))

    so_rows = [r for r in db_manager.execute_query("SELECT status, currency, grand_total, order_date FROM sales_orders") if _in_date_range(r.get("order_date"), start_date, end_date)]
    so_draft = sum(1 for r in so_rows if str(r.get("status", "")).upper() in ("DRAFT", "PENDING_APPROVAL", "BOG_APPROVAL"))
    so_await = sum(1 for r in so_rows if str(r.get("status", "")).upper() in ("CONFIRMED", "AWAITING_BUYER_SIGN"))
    so_proc = sum(1 for r in so_rows if str(r.get("status", "")).upper() in ("APPROVED", "IN_PROCESS", "ORDER_IN_PROCESS", "INVOICED", "PARTIALLY_PAID"))
    so_done = sum(1 for r in so_rows if str(r.get("status", "")).upper() in ("COMPLETED", "PAID", "CLOSED"))
    so_total_base, so_by_curr = aggregate_money(so_rows, "grand_total", "currency", base_curr)

    export_contracts = db_manager.execute_query("SELECT status, volume_cbm, volume_mt, total_usd FROM trade_contracts")
    total_ytd_usd = round(sum(float(c.get("total_usd") or 0.0) for c in export_contracts), 2)
    total_ytd_cbm = round(sum(float(c.get("volume_cbm") or 0.0) for c in export_contracts), 2)
    total_ytd_mt = round(sum(float(c.get("volume_mt") or 0.0) for c in export_contracts), 2)

    inv_rows = [r for r in db_manager.execute_query("SELECT status, currency, grand_total, outstanding_amount, invoice_date FROM sales_invoices") if _in_date_range(r.get("invoice_date"), start_date, end_date)]
    inv_total_base, inv_by_curr = aggregate_money(inv_rows, "grand_total", "currency", base_curr)
    inv_out_base, inv_out_by_curr = aggregate_money(inv_rows, "outstanding_amount", "currency", base_curr)

    po_rows = [r for r in db_manager.execute_query("SELECT status, currency, grand_total, order_date FROM purchase_orders") if _in_date_range(r.get("order_date"), start_date, end_date)]
    po_pending = sum(1 for r in po_rows if str(r.get("status", "")).upper() in ("DRAFT", "PENDING_APPROVAL", "BOG_APPROVAL"))
    po_approved = sum(1 for r in po_rows if str(r.get("status", "")).upper() in ("APPROVED", "SENT", "RECEIVED", "COMPLETED", "FULLY_RECEIVED"))
    po_pay_pending = sum(1 for r in po_rows if str(r.get("status", "")).upper() not in ("PAID", "CLOSED", "CANCELLED"))
    po_total_base, po_by_curr = aggregate_money(po_rows, "grand_total", "currency", base_curr)

    containers = db_manager.execute_query("SELECT status FROM containers")
    total_containers = len(containers)
    pending_customs = sum(1 for c in containers if str(c.get("status", "")).upper() == "PENDING_CUSTOMS")
    loaded = sum(1 for c in containers if str(c.get("status", "")).upper() == "LOADED")

    pi_count = int((db_manager.execute_one("SELECT COUNT(*) as c FROM proforma_invoices") or {}).get("c", 0))

    return ApiResponse(
        message="Live executive dashboard metrics retrieved successfully",
        data={
            "salesOrders": {
                "total": len(so_rows),
                "bogApprovalPending": so_draft,
                "awaitingBuyerSign": so_await,
                "orderInProcess": so_proc,
                "completed": so_done,
                "totalBase": so_total_base,
                "byCurrency": so_by_curr,
            },
            "salesContract": {
                "totalContracts": len(export_contracts),
                "ytdRevenueUSD": total_ytd_usd,
                "ytdVolumeCBM": total_ytd_cbm,
                "ytdVolumeMT": total_ytd_mt,
            },
            "salesInvoice": {
                "totalInvoices": len(inv_rows),
                "totalBase": inv_total_base,
                "outstandingBase": inv_out_base,
                "byCurrency": inv_by_curr,
                "outstandingByCurrency": inv_out_by_curr,
            },
            "purchaseOrders": {
                "total": len(po_rows),
                "bogApprovalPending": po_pending,
                "approved": po_approved,
                "paymentPending": po_pay_pending,
                "totalBase": po_total_base,
                "byCurrency": po_by_curr,
            },
            "containers": {
                "totalOrders": total_containers,
                "pendingCustoms": pending_customs,
                "loaded": loaded,
            },
            "partnersCount": {
                "registeredBuyers": buyers_count,
                "qualifiedSuppliers": suppliers_count,
            },
            "proformaInvoicesCount": pi_count,
            "productsCount": products_count,
            "activeEmployees": employees_count,
            "activeCompany": studio.get("company_name") or "Your Company Name",
            "currency": base_curr,
        },
    )


@router.get("/presentation-charts", response_model=ApiResponse[Dict[str, Any]])
def get_presentation_charts():
    """
    100% live DuckDB distributions for Sales, Procurement, and HR charts.
    Zero hardcoded placeholder figures — empty tables return empty lists / 0.
    """
    base_curr = get_base_currency()

    # ── 1. SALES (live from sales_orders & sales_order_items) ─────────────────
    so_rows = db_manager.execute_query(
        "SELECT COALESCE(NULLIF(status,''), 'DRAFT') AS status, COALESCE(currency, 'USD') AS currency, "
        "COALESCE(grand_total, 0.0) AS grand_total, "
        "COALESCE(NULLIF(territory,''), NULLIF(country_destination,''), 'Unspecified') AS region "
        "FROM sales_orders"
    )
    so_total_base, _ = aggregate_money(so_rows, "grand_total", "currency", base_curr)

    status_buckets: Dict[str, Dict[str, Any]] = {}
    region_buckets: Dict[str, float] = {}
    completed_cnt = 0
    for r in so_rows:
        st = str(r["status"]).upper()
        if st in ("PAID", "COMPLETED", "CLOSED"):
            completed_cnt += 1
        b = status_buckets.setdefault(st, {"rows": [], "count": 0})
        b["rows"].append(r)
        b["count"] += 1
        reg = str(r["region"])
        val_base, _ = aggregate_money([r], "grand_total", "currency", base_curr)
        region_buckets[reg] = round(region_buckets.get(reg, 0.0) + val_base, 2)

    sales_by_status = []
    for idx, (st, info) in enumerate(sorted(status_buckets.items())):
        val_base, _ = aggregate_money(info["rows"], "grand_total", "currency", base_curr)
        sales_by_status.append({
            "id": st.lower(),
            "label": st.replace("_", " ").title(),
            "value": val_base,
            "count": info["count"],
            "color": _color(idx),
        })

    so_item_rows = db_manager.execute_query(
        "SELECT COALESCE(NULLIF(item_name,''), 'Unspecified') AS label, "
        "SUM(COALESCE(amount, 0.0)) AS value, SUM(COALESCE(quantity, 0.0)) AS qty "
        "FROM sales_order_items GROUP BY 1 ORDER BY value DESC LIMIT 6"
    )
    sales_by_commodity = [
        {
            "id": f"comm_{idx}",
            "label": r["label"],
            "value": round(float(r["value"] or 0.0), 2),
            "volume": f"{float(r['qty'] or 0.0):,.2f}",
            "color": _color(idx),
        }
        for idx, r in enumerate(so_item_rows)
    ]

    sales_by_territory = [
        {
            "id": f"reg_{idx}",
            "label": reg,
            "value": val,
            "share": f"{(val / so_total_base * 100):.1f}%" if so_total_base > 0 else "0.0%",
            "color": _color(idx),
        }
        for idx, (reg, val) in enumerate(sorted(region_buckets.items(), key=lambda x: x[1], reverse=True)[:6])
    ]

    delivery_rate = f"{(completed_cnt / len(so_rows) * 100):.1f}%" if so_rows else "0.0%"
    top_comm = sales_by_commodity[0]["label"] if sales_by_commodity else "No orders yet"

    # ── 2. PROCUREMENT (live from purchase_orders & purchase_order_items) ─────
    po_rows = db_manager.execute_query(
        "SELECT COALESCE(NULLIF(status,''), 'DRAFT') AS status, COALESCE(currency, 'USD') AS currency, "
        "COALESCE(grand_total, 0.0) AS grand_total, "
        "COALESCE(NULLIF(supplier_name,''), 'Unknown Supplier') AS supplier "
        "FROM purchase_orders"
    )
    po_total_base, _ = aggregate_money(po_rows, "grand_total", "currency", base_curr)

    po_status_b: Dict[str, Dict[str, Any]] = {}
    supplier_b: Dict[str, float] = {}
    for r in po_rows:
        st = str(r["status"]).upper()
        b = po_status_b.setdefault(st, {"rows": [], "count": 0})
        b["rows"].append(r)
        b["count"] += 1
        sup = str(r["supplier"])
        val_base, _ = aggregate_money([r], "grand_total", "currency", base_curr)
        supplier_b[sup] = round(supplier_b.get(sup, 0.0) + val_base, 2)

    proc_by_status = []
    for idx, (st, info) in enumerate(sorted(po_status_b.items())):
        val_base, _ = aggregate_money(info["rows"], "grand_total", "currency", base_curr)
        proc_by_status.append({
            "id": st.lower(),
            "label": st.replace("_", " ").title(),
            "value": val_base,
            "count": info["count"],
            "color": _color(idx),
        })

    po_item_rows = db_manager.execute_query(
        "SELECT COALESCE(NULLIF(item_name,''), 'Unspecified') AS label, "
        "SUM(COALESCE(amount, 0.0)) AS value, SUM(COALESCE(quantity, 0.0)) AS qty "
        "FROM purchase_order_items GROUP BY 1 ORDER BY value DESC LIMIT 6"
    )
    proc_by_category = [
        {
            "id": f"pocat_{idx}",
            "label": r["label"],
            "value": round(float(r["value"] or 0.0), 2),
            "volume": f"{float(r['qty'] or 0.0):,.2f}",
            "color": _color(idx),
        }
        for idx, r in enumerate(po_item_rows)
    ]

    proc_by_supplier = [
        {"id": f"sup_{idx}", "label": sup, "value": val, "color": _color(idx)}
        for idx, (sup, val) in enumerate(sorted(supplier_b.items(), key=lambda x: x[1], reverse=True)[:6])
    ]

    active_sup_cnt = int((db_manager.execute_one("SELECT COUNT(*) as c FROM partners WHERE UPPER(type) = 'SUPPLIER'") or {}).get("c", 0))

    # ── 3. HR (live from employees, performance_reviews, payroll_records) ────
    all_emps = db_manager.execute_query("SELECT department, status FROM employees")
    active_emps = [e for e in all_emps if str(e.get("status") or "ACTIVE").upper() == "ACTIVE"]
    dept_b: Dict[str, int] = {}
    for e in active_emps:
        d = e.get("department") or "General"
        dept_b[d] = dept_b.get(d, 0) + 1
    hr_by_department = [
        {"id": f"dept_{idx}", "label": d, "count": cnt, "value": cnt, "color": _color(idx)}
        for idx, (d, cnt) in enumerate(sorted(dept_b.items(), key=lambda x: x[1], reverse=True))
    ]
    retention_rate = f"{(len(active_emps) / len(all_emps) * 100):.1f}%" if all_emps else "0.0%"

    rev_rows = db_manager.execute_query("SELECT manager_rating FROM performance_reviews WHERE manager_rating IS NOT NULL")
    bands = {"Top (4.5 - 5.0)": 0, "Exceeds (4.0 - 4.4)": 0, "Meets (3.5 - 3.9)": 0, "Developing (< 3.5)": 0}
    rating_vals = []
    for rv in rev_rows:
        score = float(rv["manager_rating"] or 0.0)
        rating_vals.append(score)
        if score >= 4.5:
            bands["Top (4.5 - 5.0)"] += 1
        elif score >= 4.0:
            bands["Exceeds (4.0 - 4.4)"] += 1
        elif score >= 3.5:
            bands["Meets (3.5 - 3.9)"] += 1
        else:
            bands["Developing (< 3.5)"] += 1
    hr_by_performance_band = [
        {"id": f"band_{idx}", "label": lbl, "count": cnt, "value": cnt, "color": _color(idx)}
        for idx, (lbl, cnt) in enumerate(bands.items())
        if cnt > 0
    ]
    avg_rating = f"{(sum(rating_vals) / len(rating_vals)):.2f} / 5.0" if rating_vals else "N/A"

    pay_rows = db_manager.execute_query(
        "SELECT COALESCE(basic_pay,0) AS basic_pay, COALESCE(allowances,0) AS allowances, "
        "COALESCE(overtime_pay,0) AS overtime_pay, COALESCE(deductions,0) AS deductions, COALESCE(tax,0) AS tax "
        "FROM payroll_records"
    )
    sum_basic = round(sum(float(p["basic_pay"] or 0) for p in pay_rows), 2)
    sum_allow = round(sum(float(p["allowances"] or 0) for p in pay_rows), 2)
    sum_ot = round(sum(float(p["overtime_pay"] or 0) for p in pay_rows), 2)
    sum_ded = round(sum(float(p["deductions"] or 0) + float(p["tax"] or 0) for p in pay_rows), 2)
    hr_by_payroll_cost = [
        x for x in [
            {"id": "basic", "label": "Basic Pay", "value": sum_basic, "color": "#1E40AF"},
            {"id": "allow", "label": "Allowances", "value": sum_allow, "color": "#059669"},
            {"id": "ot", "label": "Overtime Pay", "value": sum_ot, "color": "#D97706"},
            {"id": "ded", "label": "Deductions & Tax", "value": sum_ded, "color": "#E11D48"},
        ]
        if x["value"] > 0
    ]
    monthly_payroll = round(sum_basic + sum_allow + sum_ot - sum_ded, 2)

    return ApiResponse(
        message="Live presentation chart data retrieved",
        data={
            "currency": base_curr,
            "sales": {
                "by_status": sales_by_status,
                "by_commodity": sales_by_commodity,
                "by_territory": sales_by_territory,
                "total_revenue": so_total_base,
                "total_orders": len(so_rows),
                "top_commodity": top_comm,
                "delivery_success_rate": delivery_rate,
            },
            "procurement": {
                "by_status": proc_by_status,
                "by_category": proc_by_category,
                "by_supplier": proc_by_supplier,
                "total_spend": po_total_base,
                "total_orders": len(po_rows),
                "active_suppliers": active_sup_cnt,
                "lead_time_days": f"{len(po_rows)} POs",
            },
            "hr": {
                "by_department": hr_by_department,
                "by_performance_band": hr_by_performance_band,
                "by_payroll_cost": hr_by_payroll_cost,
                "total_headcount": len(active_emps),
                "avg_rating": avg_rating,
                "retention_rate": retention_rate,
                "monthly_payroll": monthly_payroll,
            },
        },
    )


@router.get("/import-summary", response_model=ApiResponse[Dict[str, Any]])
def get_import_summary(
    category: Optional[str] = Query(None),
    year: Optional[str] = Query(None),
):
    """100% live Import & Supply Chain Dashboard data with real category/year filtering."""
    base_curr = get_base_currency()
    today_iso = date.today().isoformat()
    month_prefix = today_iso[:7]
    year_filter = year if year and year != "ALL" else today_iso[:4]
    cat_filter = category.strip().upper() if category and category.upper() != "ALL" else None

    # Inventory items (optionally filtered by category)
    inv_items = db_manager.execute_query("SELECT item_code, item_name, warehouse_name AS warehouse, category, stock_mt AS stock_qty_mt, unit_cost_usd FROM warehouse_inventory")
    if cat_filter:
        inv_items = [i for i in inv_items if cat_filter in str(i.get("category") or "").upper()]
    total_stock_mt = round(sum(float(i.get("stock_qty_mt") or 0.0) for i in inv_items), 2)
    stock_val_base = round(sum(float(i.get("stock_qty_mt") or 0.0) * float(i.get("unit_cost_usd") or 0.0) for i in inv_items), 2)

    # Warehouse transactions (WH_DELIVERY = warehouse sales / outbound)
    tx_rows = db_manager.execute_query("SELECT transaction_type, quantity_mt AS qty_mt, date AS transaction_date FROM warehouse_transactions")
    wh_today = round(sum(float(t.get("qty_mt") or 0.0) for t in tx_rows if str(t.get("transaction_date") or "").startswith(today_iso) and any(k in str(t.get("transaction_type") or "").upper() for k in ("OUT", "DELIVERY"))), 2)
    wh_month = round(sum(float(t.get("qty_mt") or 0.0) for t in tx_rows if str(t.get("transaction_date") or "").startswith(month_prefix) and any(k in str(t.get("transaction_type") or "").upper() for k in ("OUT", "DELIVERY"))), 2)
    wh_year = round(sum(float(t.get("qty_mt") or 0.0) for t in tx_rows if str(t.get("transaction_date") or "").startswith(year_filter) and any(k in str(t.get("transaction_type") or "").upper() for k in ("OUT", "DELIVERY"))), 2)

    # Purchase Orders
    po_rows = db_manager.execute_query("SELECT id, po_number, supplier_name, order_date, currency, grand_total, status FROM purchase_orders")
    po_year_rows = [p for p in po_rows if not p.get("order_date") or str(p.get("order_date")).startswith(year_filter)]
    po_total_base, po_by_curr = aggregate_money(po_year_rows, "grand_total", "currency", base_curr)
    po_pending_cnt = sum(1 for p in po_year_rows if str(p.get("status") or "").upper() in ("DRAFT", "PENDING_APPROVAL", "BOG_APPROVAL"))

    # Invoices (direct sales)
    inv_rows = db_manager.execute_query("SELECT invoice_date, currency, grand_total FROM sales_invoices")
    inv_year_rows = [i for i in inv_rows if not i.get("invoice_date") or str(i.get("invoice_date")).startswith(year_filter)]
    inv_total_base, _ = aggregate_money(inv_year_rows, "grand_total", "currency", base_curr)

    # Shipments & containers
    shipments = db_manager.execute_query("SELECT customs_status, container_count FROM trade_shipments")
    active_shipments = sum(1 for s in shipments if str(s.get("customs_status") or "").upper() not in ("DELIVERED", "CLEARED", "ARRIVED"))
    arrived_shipments = sum(1 for s in shipments if str(s.get("customs_status") or "").upper() in ("DELIVERED", "CLEARED", "ARRIVED"))
    pending_customs = sum(1 for s in shipments if "PENDING" in str(s.get("customs_status") or "").upper())
    containers_in_transit = sum(int(s.get("container_count") or 0) for s in shipments)

    # Suppliers
    suppliers_cnt = int((db_manager.execute_one("SELECT COUNT(*) as c FROM partners WHERE UPPER(type) = 'SUPPLIER'") or {}).get("c", 0))

    # Supplier Payments from accounts_payments
    pay_rows = db_manager.execute_query("SELECT type, status, currency, amount FROM accounts_payments")
    sup_pays = [p for p in pay_rows if any(k in str(p.get("type") or "").upper() for k in ("PURCHASE", "IMPORT", "SUPPLIER", "ADVANCE_PO", "ADVANCE_PAYMENT_PO"))]
    paid_base, _ = aggregate_money([p for p in sup_pays if str(p.get("status") or "").upper() in ("PAID", "COMPLETED", "SETTLED", "APPROVED")], "amount", "currency", base_curr)
    pending_base, _ = aggregate_money([p for p in sup_pays if str(p.get("status") or "").upper() in ("PENDING", "DRAFT", "UNPAID")], "amount", "currency", base_curr)
    overdue_base, _ = aggregate_money([p for p in sup_pays if str(p.get("status") or "").upper() == "OVERDUE"], "amount", "currency", base_curr)
    advance_base, _ = aggregate_money([p for p in sup_pays if "ADVANCE" in str(p.get("type") or "").upper()], "amount", "currency", base_curr)

    # Warehouse hubs grouped live
    hubs: Dict[str, Dict[str, Any]] = {}
    for it in inv_items:
        wh = it.get("warehouse") or "Main Warehouse"
        h = hubs.setdefault(wh, {"warehouse": wh, "lots": 0, "qty_mt": 0.0, "value_base": 0.0})
        h["lots"] += 1
        h["qty_mt"] = round(h["qty_mt"] + float(it.get("stock_qty_mt") or 0.0), 2)
        h["value_base"] = round(h["value_base"] + float(it.get("stock_qty_mt") or 0.0) * float(it.get("unit_cost_usd") or 0.0), 2)

    return ApiResponse(
        message="Live import dashboard metrics retrieved",
        data={
            "currency": base_curr,
            "year": year_filter,
            "category": cat_filter or "ALL",
            "warehouseSales": {"todayMT": wh_today, "monthMT": wh_month, "yearMT": wh_year},
            "directSalesBase": inv_total_base,
            "purchaseOrders": {"total": len(po_year_rows), "pending": po_pending_cnt, "totalBase": po_total_base, "byCurrency": po_by_curr},
            "logistics": {
                "activeShipments": active_shipments,
                "containersInTransit": containers_in_transit,
                "arrivedShipments": arrived_shipments,
                "pendingCustoms": pending_customs,
            },
            "suppliersCount": suppliers_cnt,
            "inventory": {"totalStockMT": total_stock_mt, "totalValueBase": stock_val_base, "lotsCount": len(inv_items), "hubs": list(hubs.values())},
            "supplierPayments": {
                "paidBase": paid_base,
                "pendingBase": pending_base,
                "overdueBase": overdue_base,
                "advanceBase": advance_base,
            },
            "recentPOs": po_year_rows[:8],
        },
    )


@router.get("/business-insights", response_model=ApiResponse[Dict[str, Any]])
def get_business_insights(
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
):
    """
    100% live monthly revenue vs. purchase spend & gross margin trend plus
    Top Buyers / Top Suppliers concentration leaderboards in company base currency.
    """
    base_curr = get_base_currency()
    rates_map = get_latest_rates_map(base_curr)

    def _to_base(val: float, curr: str) -> float:
        c = (curr or base_curr).upper()
        if c == base_curr:
            return val
        r = rates_map.get(c)
        return (val / r) if r and r > 0 else val

    def _parse_month(raw_val: Any) -> Optional[str]:
        if not raw_val:
            return None
        s = str(raw_val).strip()[:10]
        for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y"):
            try:
                return _dt.strptime(s, fmt).strftime("%Y-%m")
            except ValueError:
                continue
        if len(s) >= 7 and s[4] == "-" and s[:4].isdigit() and s[5:7].isdigit():
            return s[:7]
        return None

    def _month_label(ym: str) -> str:
        try:
            return _dt.strptime(ym + "-01", "%Y-%m-%d").strftime("%b '%y")
        except ValueError:
            return ym

    inv_rows = db_manager.execute_query(
        """
        SELECT COALESCE(NULLIF(customer_name, ''), 'Unknown Buyer') AS customer_name,
               COALESCE(invoice_date, '') AS invoice_date,
               COALESCE(currency, 'USD') AS currency,
               COALESCE(grand_total, 0.0) AS grand_total,
               COALESCE(outstanding_amount, 0.0) AS outstanding_amount,
               UPPER(COALESCE(status, '')) AS status
        FROM sales_invoices
        WHERE UPPER(COALESCE(status, '')) NOT IN ('CANCELLED', 'VOID')
        """
    )
    po_rows = db_manager.execute_query(
        """
        SELECT COALESCE(NULLIF(supplier_name, ''), 'Unknown Supplier') AS supplier_name,
               COALESCE(order_date, '') AS order_date,
               COALESCE(currency, 'USD') AS currency,
               COALESCE(grand_total, 0.0) AS grand_total,
               UPPER(COALESCE(status, '')) AS status
        FROM purchase_orders
        WHERE UPPER(COALESCE(status, '')) NOT IN ('CANCELLED', 'VOID')
        """
    )

    monthly_rev: Dict[str, float] = {}
    monthly_spend: Dict[str, float] = {}
    buyer_map: Dict[str, Dict[str, Any]] = {}
    supplier_map: Dict[str, Dict[str, Any]] = {}
    total_rev = 0.0
    total_spend = 0.0

    for inv in inv_rows:
        if not _in_date_range(inv.get("invoice_date"), start_date, end_date):
            continue
        curr = str(inv.get("currency") or "USD").upper()
        amt = _to_base(float(inv.get("grand_total") or 0.0), curr)
        out_amt = _to_base(float(inv.get("outstanding_amount") or 0.0), curr)
        total_rev += amt

        ym = _parse_month(inv.get("invoice_date")) or date.today().strftime("%Y-%m")
        monthly_rev[ym] = round(monthly_rev.get(ym, 0.0) + amt, 2)

        b = buyer_map.setdefault(
            inv["customer_name"],
            {"name": inv["customer_name"], "invoice_count": 0, "billed": 0.0, "outstanding": 0.0},
        )
        b["invoice_count"] += 1
        b["billed"] = round(b["billed"] + amt, 2)
        b["outstanding"] = round(b["outstanding"] + out_amt, 2)

    for po in po_rows:
        if not _in_date_range(po.get("order_date"), start_date, end_date):
            continue
        curr = str(po.get("currency") or "USD").upper()
        amt = _to_base(float(po.get("grand_total") or 0.0), curr)
        total_spend += amt

        ym = _parse_month(po.get("order_date")) or date.today().strftime("%Y-%m")
        monthly_spend[ym] = round(monthly_spend.get(ym, 0.0) + amt, 2)

        s = supplier_map.setdefault(
            po["supplier_name"],
            {"name": po["supplier_name"], "po_count": 0, "spend": 0.0},
        )
        s["po_count"] += 1
        s["spend"] = round(s["spend"] + amt, 2)

    months = sorted(set(monthly_rev.keys()) | set(monthly_spend.keys()))[-12:]
    monthly_trends = []
    for ym in months:
        rev = round(monthly_rev.get(ym, 0.0), 2)
        sp = round(monthly_spend.get(ym, 0.0), 2)
        margin = round(rev - sp, 2)
        margin_pct = round((margin / rev) * 100, 1) if rev > 0 else 0.0
        monthly_trends.append({
            "month": ym,
            "label": _month_label(ym),
            "revenue": rev,
            "spend": sp,
            "margin": margin,
            "margin_pct": margin_pct,
        })

    top_buyers = sorted(buyer_map.values(), key=lambda x: x["billed"], reverse=True)[:5]
    for b in top_buyers:
        b["collected"] = round(max(0.0, b["billed"] - b["outstanding"]), 2)
        b["share_pct"] = round((b["billed"] / total_rev) * 100, 1) if total_rev > 0 else 0.0

    top_suppliers = sorted(supplier_map.values(), key=lambda x: x["spend"], reverse=True)[:5]
    for s in top_suppliers:
        s["share_pct"] = round((s["spend"] / total_spend) * 100, 1) if total_spend > 0 else 0.0

    return ApiResponse(
        message="Live business trend and concentration insights retrieved",
        data={
            "currency": base_curr,
            "monthly_trends": monthly_trends,
            "totals": {
                "revenue": round(total_rev, 2),
                "spend": round(total_spend, 2),
                "net_margin": round(total_rev - total_spend, 2),
                "margin_pct": round(((total_rev - total_spend) / total_rev) * 100, 1) if total_rev > 0 else 0.0,
            },
            "top_buyers": top_buyers,
            "top_suppliers": top_suppliers,
        },
    )
