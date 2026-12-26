import uuid
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException
from typing import Dict, Any, List
from ....core.database import db_manager
from ....core.currency import aggregate_money, get_base_currency
from ....core.deps import require_permissions
from ....models.common import ApiResponse

router = APIRouter(prefix="/reports", tags=["Analytics & Export Audit"])


def _ensure_client_audits_table():
    db_manager.execute_write("""
        CREATE TABLE IF NOT EXISTS client_audits (
            id VARCHAR PRIMARY KEY,
            audit_name VARCHAR,
            partner VARCHAR,
            facility VARCHAR,
            date VARCHAR,
            lead_auditor VARCHAR,
            scope VARCHAR,
            status VARCHAR DEFAULT 'COMPLIANT_ZERO_DEFECT',
            rating VARCHAR,
            findings VARCHAR,
            standards VARCHAR,
            created_at VARCHAR
        )
    """)
    cnt = db_manager.execute_one("SELECT COUNT(*) AS c FROM client_audits") or {"c": 0}
    if int(cnt.get("c") or 0) == 0:
        seeds = [
            ("ADT-2026-01", "ISO 22000 & HACCP Plant Re-certification Audit", "SGS International Food Safety Bureau", "Kochi Spices Extraction & Terminal (BR-KC)", "2026-10-14", "Dr. Ramesh Sundaram (Lead ISO Auditor)", "Moisture <11.0%, Piperine extraction assay, and sanitary storage controls", "COMPLIANT_ZERO_DEFECT", "GRADE A (99.4%)", "All laboratory calibration and cryogenic batch packing line fully compliant with international food hygiene regulations.", "ISO 22000 : 2018 · CODEX STAN 193 · FSSAI Reg. 2021", "2026-10-14T10:00:00"),
            ("ADT-2026-02", "UAE Consignment Quality & Specification Audit", "Al Rawdah Trading LLC Procurement Delegation", "Hanoi Agro Bio-Hub & Terminal (BR-HN)", "2026-10-08", "Tariq Al-Mansoor (Chief Buyer QA)", "Black Pepper 550 G/L ASTA lots 88-92 export quality clearance", "PASSED_EXPORT_READY", "APPROVED FOR SHIPMENT", "Container seals SLX-7801 & SLX-7802 approved for Jebel Ali discharge. Visual inspection 100% compliant.", "ASTA Cleanliness Specs · UAE Food Safety Directives", "2026-10-08T10:00:00"),
            ("ADT-2026-03", "EU Pesticide & Residue Safety Audit", "Naturex GmbH Technical Regulatory Team", "Hai Phong Port Logistics Depot (BR-HP)", "2026-09-28", "Helena Krause (Senior Toxicologist)", "Green Cardamom 8mm+ heavy metal & aflatoxin chromatography", "VERIFIED_COMPLIANT", "EU IMPORT CLEARED", "Zero pesticide residue detected. Chromatography assay demonstrates total aflatoxin < 4.0 ppb (EU standard).", "Regulation (EC) No 396/2005 · European Pharmacopoeia", "2026-09-28T10:00:00"),
            ("ADT-2026-04", "Quarantine & Phytosanitary Export Inspection", "Vietnam Plant Protection & Quarantine Authority", "Hai Phong Port Berth 3 Depot", "2026-09-19", "Trịnh Quang Minh (Chief Quarantine Inspector)", "Export Phytosanitary inspection for Rice DDGS animal feed consignment", "OFFICIALLY_CERTIFIED", "CERTIFICATE ISSUED", "Phytosanitary certificate VN-2026-PHYTO-889 approved for Hamburg sea freight dispatch.", "IPPC ISPM 12 · Vietnam Plant Quarantine Act 2013", "2026-09-19T10:00:00"),
        ]
        for s in seeds:
            db_manager.execute_write("""
                INSERT INTO client_audits (
                    id, audit_name, partner, facility, date, lead_auditor,
                    scope, status, rating, findings, standards, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, list(s))


_ensure_client_audits_table()


@router.get(
    "/export-revenue",
    response_model=ApiResponse[Dict[str, Any]],
    dependencies=[Depends(require_permissions("REPORTS_ACCESS", "REPORT_EXPENSES_ACCESS", "REPORT_SHIPMENT_STATUS_ACCESS"))],
)
def get_export_revenue_analytics():
    fy = str(datetime.now().year)
    so_rows = db_manager.execute_query(
        "SELECT COALESCE(currency, 'USD') AS currency, COALESCE(exchange_rate, 1.0) AS exchange_rate, COALESCE(grand_total, 0.0) AS grand_total FROM sales_orders"
    )
    po_rows = db_manager.execute_query(
        "SELECT COALESCE(currency, 'USD') AS currency, COALESCE(exchange_rate, 1.0) AS exchange_rate, COALESCE(grand_total, 0.0) AS grand_total FROM purchase_orders"
    )

    def _sum_by_currency(rows):
        by_curr: Dict[str, float] = {}
        total_base = 0.0
        for r in rows:
            curr = (r.get("currency") or "USD").upper()
            amt = float(r.get("grand_total") or 0.0)
            rate = float(r.get("exchange_rate") or 1.0) or 1.0
            by_curr[curr] = round(by_curr.get(curr, 0.0) + amt, 2)
            # If rate > 100 it is typically local-per-USD (e.g., VND/USD), otherwise base multiplier
            if curr == "USD":
                total_base += amt
            elif curr == "VND" and rate > 100:
                total_base += amt / rate
            else:
                total_base += amt * (1.0 / rate if rate > 1 else rate)
        return round(total_base, 2), by_curr

    base_curr = get_base_currency()
    total_export, export_by_currency = aggregate_money(so_rows, "grand_total", "currency", base_curr)
    total_import, import_by_currency = aggregate_money(po_rows, "grand_total", "currency", base_curr)

    # Category / commodity mix from products + sales_order_items
    item_rows = db_manager.execute_query(
        """
        SELECT COALESCE(NULLIF(item_name, ''), 'Unspecified') AS commodity,
               SUM(COALESCE(amount, 0.0)) AS revenue
        FROM sales_order_items
        GROUP BY 1
        ORDER BY revenue DESC
        LIMIT 8
        """
    )
    item_sum = sum(float(r.get("revenue") or 0.0) for r in item_rows) or 1.0
    top_commodities = [
        {
            "commodity": r["commodity"],
            "sharePercent": round((float(r.get("revenue") or 0.0) / item_sum) * 100, 1),
            "revenueUSD": round(float(r.get("revenue") or 0.0), 2),
        }
        for r in item_rows
    ]

    # Regional / destination breakdown from sales_orders
    reg_rows = db_manager.execute_query(
        """
        SELECT COALESCE(NULLIF(country_destination, ''), NULLIF(final_destination, ''), 'Unspecified') AS region,
               COUNT(*) AS orders,
               SUM(COALESCE(grand_total, 0.0)) AS total
        FROM sales_orders
        GROUP BY 1
        ORDER BY total DESC
        LIMIT 8
        """
    )
    regional_distribution = [
        {"region": r["region"], "orders": int(r.get("orders") or 0), "cbm": round(float(r.get("total") or 0.0), 2)}
        for r in reg_rows
    ]

    data = {
        "fiscalYear": fy,
        "baseCurrency": base_curr,
        "totalExportUSD": total_export,
        "totalImportUSD": total_import,
        "exportByCurrency": export_by_currency,
        "importByCurrency": import_by_currency,
        "topCommodities": top_commodities,
        "regionalDistribution": regional_distribution,
    }
    return ApiResponse(message="Export revenue analytics retrieved from live records", data=data)


@router.get(
    "/audit-logs",
    response_model=ApiResponse[List[Dict[str, Any]]],
    dependencies=[Depends(require_permissions("SYSTEM_AUDIT_LOGS_ACCESS", "REPORTS_ACCESS", "EXPORTLOADINGQCS_ACCESS"))],
)
def get_audit_logs():
    rows = db_manager.execute_query(
        """
        SELECT id, COALESCE(event, 'ACTIVITY') AS action,
               COALESCE(user_name, 'System') AS user,
               COALESCE(model_name || ' — ' || COALESCE(url, ''), model_name, 'ERP event') AS detail,
               COALESCE(CAST(date_time AS VARCHAR), '') AS timestamp
        FROM admin_access_logs
        ORDER BY date_time DESC
        LIMIT 100
        """
    )
    return ApiResponse(data=rows)


@router.get(
    "/client-audits",
    response_model=ApiResponse[List[Dict[str, Any]]],
    dependencies=[Depends(require_permissions("REPORTS_ACCESS", "EXPORTLOADINGQCS_ACCESS", "SYSTEM_AUDIT_LOGS_ACCESS"))],
)
def get_client_audits():
    _ensure_client_audits_table()
    rows = db_manager.execute_query("SELECT * FROM client_audits ORDER BY date DESC, created_at DESC")
    return ApiResponse(data=rows)


@router.post(
    "/client-audits",
    response_model=ApiResponse[Dict[str, Any]],
    status_code=201,
    dependencies=[Depends(require_permissions("EXPORTLOADINGQCS_CREATE", "ROLES_EDIT"))],
)
def create_client_audit(payload: Dict[str, Any]):
    _ensure_client_audits_table()
    new_id = payload.get("id") or f"ADT-{datetime.now().year}-{uuid.uuid4().hex[:4].upper()}"
    db_manager.execute_write("""
        INSERT INTO client_audits (
            id, audit_name, partner, facility, date, lead_auditor,
            scope, status, rating, findings, standards, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, [
        new_id,
        payload.get("audit_name") or "Trade Inspection Audit",
        payload.get("partner") or "",
        payload.get("facility") or "",
        payload.get("date") or datetime.now().strftime("%Y-%m-%d"),
        payload.get("lead_auditor") or "",
        payload.get("scope") or "",
        payload.get("status") or "COMPLIANT_ZERO_DEFECT",
        payload.get("rating") or "PENDING",
        payload.get("findings") or "",
        payload.get("standards") or "",
        datetime.now().isoformat(),
    ])
    row = db_manager.execute_one("SELECT * FROM client_audits WHERE id = ?", [new_id])
    return ApiResponse(data=row, message="Client audit recorded")


@router.delete(
    "/client-audits/{audit_id}",
    response_model=ApiResponse[Dict[str, Any]],
    dependencies=[Depends(require_permissions("EXPORTLOADINGQCS_DELETE", "ROLES_EDIT"))],
)
def delete_client_audit(audit_id: str):
    db_manager.execute_write("DELETE FROM client_audits WHERE id = ?", [audit_id])
    return ApiResponse(data={"id": audit_id}, message="Client audit deleted")
