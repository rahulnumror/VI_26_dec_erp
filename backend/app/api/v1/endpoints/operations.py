import uuid
import json
from typing import Optional, List, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Query, status
from ....core.database import db_manager
from ....core.deps import get_current_user, require_permissions, is_super_admin_user
from ....models.common import ApiResponse
from ....models.operations import (
    OrderExecutionCreate,
    OrderExecutionUpdate,
    DocumentSubmissionCreate,
    DocumentSubmissionUpdate,
    DeliveryClaimCreate,
    DeliveryClaimUpdate
)

router = APIRouter(
    dependencies=[Depends(require_permissions(
        "ORDEREXECUTIONS_ACCESS", "ORDERMANAGEMENT_ACCESS", "ORDERDOCUMENTSUBMISSIONS_ACCESS",
        "EXPORTINVOICEAWBDOCUMENTS_ACCESS", "EXPORTINVOICECLAIMS_ACCESS",
        "IMPORTEXECUTIONS_ACCESS", "IMPORTDOCUMENTSUBMISSIONS_ACCESS", "IMPORTCLAIMS_ACCESS",
        "EXPORTOPERATIONDASHBOARDS_ACCESS", "EXPORTCONTAINERBOOKS_ACCESS",
        "EXPORTDISPATCHPLANS_ACCESS", "EXPORTINVOICEPACKINGS_ACCESS",
        "DRIVERENTRIES_ACCESS", "DRIVERENTRIES_ACCESS_OWN", "DRIVERENTRIES_CREATE",
    ))]
)


def _ensure_ops_extra_tables():
    db_manager.execute_write("""
        CREATE TABLE IF NOT EXISTS loading_slips (
            id VARCHAR PRIMARY KEY,
            loading_no VARCHAR,
            date VARCHAR,
            suppliers VARCHAR,
            po_numbers VARCHAR,
            transports VARCHAR,
            driver_name VARCHAR,
            vehicle_no VARCHAR,
            driver_mobile VARCHAR,
            container_type VARCHAR,
            container_size VARCHAR,
            container_no VARCHAR,
            booking_no VARCHAR,
            line_seal VARCHAR,
            self_seal VARCHAR,
            lr_no VARCHAR,
            net_weight DOUBLE DEFAULT 0.0,
            gross_weight DOUBLE DEFAULT 0.0,
            products_json VARCHAR,
            status VARCHAR DEFAULT 'LOADED',
            created_at VARCHAR
        )
    """)
    db_manager.execute_write("""
        CREATE TABLE IF NOT EXISTS driver_entries (
            id VARCHAR PRIMARY KEY,
            date VARCHAR,
            driver_name VARCHAR,
            driver_id VARCHAR,
            driver_email VARCHAR,
            vehicle_no VARCHAR,
            container_no VARCHAR,
            bl_no VARCHAR,
            route VARCHAR,
            cargo VARCHAR,
            status VARCHAR DEFAULT 'IN_TRANSIT',
            expenses_usd DOUBLE DEFAULT 0.0,
            currency VARCHAR DEFAULT 'USD',
            remarks VARCHAR,
            created_at VARCHAR
        )
    """)
    c_ls = db_manager.execute_one("SELECT COUNT(*) as c FROM loading_slips") or {"c": 0}
    if int(c_ls.get("c") or 0) == 0:
        sample_products = json.dumps([{
            "selected": True,
            "product": "CORE VENEER | EUCALYPTUS CORE VENEER 2.0 MM",
            "pcs": 1,
            "pi_qty": 100.0,
            "variance": "+10%",
            "total_loadable": 110,
            "already_dispatched": 0,
            "source_po": "PO-2026-00101",
            "load_qty": 100,
            "per_container": 28500,
            "net_weight": 90.0,
            "gross_weight": 94.5
        }])
        db_manager.execute_write("""
            INSERT INTO loading_slips (
                id, loading_no, date, suppliers, po_numbers, transports, driver_name,
                vehicle_no, driver_mobile, container_type, container_size, container_no,
                booking_no, line_seal, self_seal, lr_no, net_weight, gross_weight,
                products_json, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, [
            "ELP-001", "EXP/IV/ELP/2026-338", "2026-11-18",
            "Cochin Spices, Mekong Millers", "PO-2026-00101, PO-2026-00102",
            "MSC Overland Logistics", "Nguyen Van Minh", "29C-882.14",
            "+84 912 345 678", "FCL", "40 FT", "MSCU-884102-3",
            "BK-HPH-2026-091", "SLX-7801-MSC", "SLX-QC-09", "LR-2026-9921",
            90.0, 94.5, sample_products, "LOADED", "2026-11-18T10:00:00"
        ])

    c_drv = db_manager.execute_one("SELECT COUNT(*) as c FROM driver_entries") or {"c": 0}
    if int(c_drv.get("c") or 0) == 0:
        seeds = [
            ("DRV-2026-041", "2026-12-05", "Lê Văn Tài", "", "", "51C-884.12", "MSCU-4829104", "MEDU-VN-99104", "Binh Duong Hub → Cat Lai Port Terminal", "Black Pepper FAQ 550g/l (24.5 MT)", "DELIVERED", 145.0, "USD", "", "2026-12-05T08:00:00"),
            ("DRV-2026-040", "2026-12-05", "Trần Minh Quân", "", "", "29H-412.90", "MAEU-7731092", "MAEU-HN-44210", "Hanoi Bio-Hub → Hai Phong Berth 3", "Cassia Split Cinnamon (22.0 MT)", "IN_TRANSIT", 210.0, "USD", "", "2026-12-05T09:00:00"),
            ("DRV-2026-039", "2026-12-04", "Suresh Menon", "", "", "KL-07-CD-9102", "CMAU-1192834", "CMA-IN-30811", "Kochi Spice Extraction Lab → Vallarpadam ICTT", "Green Cardamom Bold 8mm+ (14.2 MT)", "DELIVERED", 98.0, "USD", "", "2026-12-04T11:30:00"),
            ("DRV-2026-038", "2026-12-03", "Lê Văn Tài", "", "", "51C-884.12", "HLXU-5512098", "HLC-VN-77120", "Dong Nai Warehouse → Cai Mep Deep Sea Port", "Star Anise Autumn Crop (18.0 MT)", "PENDING_GATE_IN", 165.0, "USD", "", "2026-12-03T14:00:00"),
        ]
        for s in seeds:
            db_manager.execute_write("""
                INSERT INTO driver_entries (
                    id, date, driver_name, driver_id, driver_email, vehicle_no,
                    container_no, bl_no, route, cargo, status, expenses_usd,
                    currency, remarks, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, list(s))


_ensure_ops_extra_tables()

# ─────────────────────────────────────────────────────────────
# Order Executions
# ─────────────────────────────────────────────────────────────
@router.get("/executions", response_model=ApiResponse[Dict[str, Any]])
def get_order_executions(
    status_filter: Optional[str] = Query(None, alias="status"),
    search: Optional[str] = Query(None)
):
    """Retrieve PO milestone execution status and container assignments"""
    sql = "SELECT * FROM order_executions WHERE 1=1"
    params = []
    
    if status_filter and status_filter != "ALL":
        sql += " AND execution_status = ?"
        params.append(status_filter)
    if search and isinstance(search, str) and search.strip():
        sql += " AND (po_no ILIKE ? OR supplier_name ILIKE ? OR contract_no ILIKE ? OR bl_no ILIKE ?)"
        s = f"%{search.strip()}%"
        params.extend([s, s, s, s])
        
    sql += " ORDER BY date DESC"
    executions = db_manager.execute_query(sql, params)
    
    # Milestone Metrics
    total_val = sum(float(e.get('total_amount') or 0) for e in executions)
    completed_count = sum(1 for e in executions if e.get('execution_status') == 'COMPLETED')
    in_process_count = sum(1 for e in executions if e.get('execution_status') == 'IN_PROCESS')
    pending_count = sum(1 for e in executions if e.get('execution_status') == 'PENDING')
    
    return ApiResponse(
        data={
            "executions": executions,
            "metrics": {
                "totalOrders": len(executions),
                "totalValueUsd": round(total_val, 2),
                "completed": completed_count,
                "inProcess": in_process_count,
                "pending": pending_count
            }
        },
        message="Order executions fetched successfully"
    )

@router.post(
    "/executions",
    response_model=ApiResponse[Dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_permissions("ORDEREXECUTIONS_CREATE", "EXPORTDISPATCHORDERS_CREATE"))],
)
def create_order_execution(payload: OrderExecutionCreate):
    """Create new order execution milestone"""
    new_id = f"EXEC-{uuid.uuid4().hex[:6].upper()}"
    sql = """
    INSERT INTO order_executions (id, po_no, date, supplier_name, purchase_manager, contract_no, quantity_mt, total_amount, currency, execution_status, container_no, bl_no)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """
    db_manager.execute_write(
        sql,
        [new_id, payload.po_no, payload.date, payload.supplier_name, payload.purchase_manager, payload.contract_no, payload.quantity_mt, payload.total_amount, payload.currency, payload.execution_status, payload.container_no, payload.bl_no]
    )
    row = db_manager.execute_one("SELECT * FROM order_executions WHERE id = ?", [new_id])
    return ApiResponse(data=row, message="Order execution milestone created")

# ─────────────────────────────────────────────────────────────
# Document Submissions
# ─────────────────────────────────────────────────────────────
@router.get("/documents", response_model=ApiResponse[List[Dict[str, Any]]])
def get_document_submissions(
    status_filter: Optional[str] = Query(None, alias="status"),
    search: Optional[str] = Query(None)
):
    """Retrieve compliance document submissions and status"""
    sql = "SELECT * FROM document_submissions WHERE 1=1"
    params = []
    
    if status_filter and status_filter != "ALL":
        sql += " AND status = ?"
        params.append(status_filter)
    if search and isinstance(search, str) and search.strip():
        sql += " AND (submission_no ILIKE ? OR supplier_name ILIKE ? OR ref_no ILIKE ?)"
        s = f"%{search.strip()}%"
        params.extend([s, s, s])
        
    sql += " ORDER BY date DESC"
    docs = db_manager.execute_query(sql, params)
    return ApiResponse(data=docs, message="Document submissions fetched successfully")

@router.post(
    "/documents",
    response_model=ApiResponse[Dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_permissions("EXPORTINVOICEAWBDOCUMENTS_CREATE", "ORDEREXECUTIONS_CREATE"))],
)
def create_document_submission(payload: DocumentSubmissionCreate):
    """Record shipping document compliance pack"""
    new_id = f"SUB-{uuid.uuid4().hex[:6].upper()}"
    sql = """
    INSERT INTO document_submissions (id, submission_no, date, ref_no, contract_no, supplier_name, document_types, status, reviewer, remarks)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """
    db_manager.execute_write(
        sql,
        [new_id, payload.submission_no, payload.date, payload.ref_no, payload.contract_no, payload.supplier_name, payload.document_types, payload.status, payload.reviewer, payload.remarks]
    )
    row = db_manager.execute_one("SELECT * FROM document_submissions WHERE id = ?", [new_id])
    return ApiResponse(data=row, message="Document submission recorded")

# ─────────────────────────────────────────────────────────────
# Delivery Claims
# ─────────────────────────────────────────────────────────────
@router.get("/claims", response_model=ApiResponse[List[Dict[str, Any]]])
def get_delivery_claims(
    status_filter: Optional[str] = Query(None, alias="status"),
    search: Optional[str] = Query(None)
):
    """Retrieve customer delivery dispute and quality claims"""
    sql = "SELECT * FROM delivery_claims WHERE 1=1"
    params = []
    
    if status_filter and status_filter != "ALL":
        sql += " AND status = ?"
        params.append(status_filter)
    if search and isinstance(search, str) and search.strip():
        sql += " AND (claim_no ILIKE ? OR customer_name ILIKE ? OR delivery_ref ILIKE ?)"
        s = f"%{search.strip()}%"
        params.extend([s, s, s])
        
    sql += " ORDER BY date DESC"
    claims = db_manager.execute_query(sql, params)
    return ApiResponse(data=claims, message="Delivery claims fetched successfully")

@router.post(
    "/claims",
    response_model=ApiResponse[Dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_permissions("ORDEREXECUTIONS_CREATE", "EXPORTINVOICEPACKINGS_CREATE"))],
)
def create_delivery_claim(payload: DeliveryClaimCreate):
    """File a customer delivery dispute or claim"""
    new_id = f"CLM-{uuid.uuid4().hex[:6].upper()}"
    sql = """
    INSERT INTO delivery_claims (id, claim_no, date, delivery_ref, customer_name, claim_amount, currency, reason, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    """
    db_manager.execute_write(
        sql,
        [new_id, payload.claim_no, payload.date, payload.delivery_ref, payload.customer_name, payload.claim_amount, payload.currency, payload.reason, payload.status]
    )
    row = db_manager.execute_one("SELECT * FROM delivery_claims WHERE id = ?", [new_id])
    return ApiResponse(data=row, message="Delivery claim filed successfully")


# ─────────────────────────────────────────────────────────────
# Loading Slips (Container Packing / ELP)
# ─────────────────────────────────────────────────────────────
@router.get("/loading-slips", response_model=ApiResponse[List[Dict[str, Any]]])
def get_loading_slips(search: Optional[str] = Query(None)):
    _ensure_ops_extra_tables()
    sql = "SELECT * FROM loading_slips WHERE 1=1"
    params = []
    if search and search.strip():
        sql += " AND (loading_no ILIKE ? OR container_no ILIKE ? OR po_numbers ILIKE ? OR driver_name ILIKE ?)"
        s = f"%{search.strip()}%"
        params.extend([s, s, s, s])
    sql += " ORDER BY date DESC, created_at DESC"
    rows = db_manager.execute_query(sql, params)
    for r in rows:
        try:
            r["products"] = json.loads(r.get("products_json") or "[]")
        except Exception:
            r["products"] = []
    return ApiResponse(data=rows, message="Loading slips fetched")


@router.post(
    "/loading-slips",
    response_model=ApiResponse[Dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_permissions("EXPORTINVOICEPACKINGS_CREATE", "EXPORTLOADINGQCS_CREATE", "ORDEREXECUTIONS_CREATE"))],
)
def create_loading_slip(payload: Dict[str, Any]):
    _ensure_ops_extra_tables()
    from datetime import datetime
    new_id = f"ELP-{uuid.uuid4().hex[:6].upper()}"
    products = payload.get("products") or []
    net_w = sum(float(p.get("net_weight") or 0) for p in products) if products else float(payload.get("net_weight") or 0)
    gross_w = sum(float(p.get("gross_weight") or 0) for p in products) if products else float(payload.get("gross_weight") or 0)
    db_manager.execute_write("""
        INSERT INTO loading_slips (
            id, loading_no, date, suppliers, po_numbers, transports, driver_name,
            vehicle_no, driver_mobile, container_type, container_size, container_no,
            booking_no, line_seal, self_seal, lr_no, net_weight, gross_weight,
            products_json, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, [
        new_id,
        payload.get("loading_no") or new_id,
        payload.get("date") or datetime.now().strftime("%Y-%m-%d"),
        payload.get("suppliers") or "",
        payload.get("po_numbers") or "",
        payload.get("transports") or "",
        payload.get("driver_name") or "",
        payload.get("vehicle_no") or "",
        payload.get("driver_mobile") or "",
        payload.get("container_type") or "FCL",
        payload.get("container_size") or "40 FT",
        payload.get("container_no") or "",
        payload.get("booking_no") or "",
        payload.get("line_seal") or "",
        payload.get("self_seal") or "",
        payload.get("lr_no") or "",
        round(net_w, 2),
        round(gross_w, 2),
        json.dumps(products),
        payload.get("status") or "LOADED",
        datetime.now().isoformat(),
    ])
    row = db_manager.execute_one("SELECT * FROM loading_slips WHERE id = ?", [new_id])
    if row:
        row["products"] = products
    return ApiResponse(data=row, message="Loading slip created")


@router.put(
    "/loading-slips/{slip_id}",
    response_model=ApiResponse[Dict[str, Any]],
    dependencies=[Depends(require_permissions("EXPORTINVOICEPACKINGS_EDIT", "EXPORTLOADINGQCS_EDIT", "ORDEREXECUTIONS_EDIT"))],
)
@router.patch(
    "/loading-slips/{slip_id}",
    response_model=ApiResponse[Dict[str, Any]],
    dependencies=[Depends(require_permissions("EXPORTINVOICEPACKINGS_EDIT", "EXPORTLOADINGQCS_EDIT", "ORDEREXECUTIONS_EDIT"))],
)
def update_loading_slip(slip_id: str, payload: Dict[str, Any]):
    existing = db_manager.execute_one("SELECT * FROM loading_slips WHERE id = ?", [slip_id])
    if not existing:
        raise HTTPException(status_code=404, detail="Loading slip not found")
    products = payload.get("products")
    if products is None:
        try:
            products = json.loads(existing.get("products_json") or "[]")
        except Exception:
            products = []
    net_w = payload.get("net_weight")
    gross_w = payload.get("gross_weight")
    if net_w is None:
        net_w = sum(float(p.get("net_weight") or 0) for p in products) if products else float(existing.get("net_weight") or 0)
    if gross_w is None:
        gross_w = sum(float(p.get("gross_weight") or 0) for p in products) if products else float(existing.get("gross_weight") or 0)
    db_manager.execute_write("""
        UPDATE loading_slips SET
            loading_no=?, date=?, suppliers=?, po_numbers=?, transports=?, driver_name=?,
            vehicle_no=?, driver_mobile=?, container_type=?, container_size=?, container_no=?,
            booking_no=?, line_seal=?, self_seal=?, lr_no=?, net_weight=?, gross_weight=?,
            products_json=?, status=?
        WHERE id=?
    """, [
        payload.get("loading_no", existing.get("loading_no")),
        payload.get("date", existing.get("date")),
        payload.get("suppliers", existing.get("suppliers")),
        payload.get("po_numbers", existing.get("po_numbers")),
        payload.get("transports", existing.get("transports")),
        payload.get("driver_name", existing.get("driver_name")),
        payload.get("vehicle_no", existing.get("vehicle_no")),
        payload.get("driver_mobile", existing.get("driver_mobile")),
        payload.get("container_type", existing.get("container_type")),
        payload.get("container_size", existing.get("container_size")),
        payload.get("container_no", existing.get("container_no")),
        payload.get("booking_no", existing.get("booking_no")),
        payload.get("line_seal", existing.get("line_seal")),
        payload.get("self_seal", existing.get("self_seal")),
        payload.get("lr_no", existing.get("lr_no")),
        round(float(net_w), 2),
        round(float(gross_w), 2),
        json.dumps(products),
        payload.get("status", existing.get("status")),
        slip_id,
    ])
    row = db_manager.execute_one("SELECT * FROM loading_slips WHERE id = ?", [slip_id])
    if row:
        row["products"] = products
    return ApiResponse(data=row, message="Loading slip updated")


@router.delete(
    "/loading-slips/{slip_id}",
    response_model=ApiResponse[Dict[str, Any]],
    dependencies=[Depends(require_permissions("EXPORTINVOICEPACKINGS_DELETE", "EXPORTLOADINGQCS_DELETE", "ORDEREXECUTIONS_DELETE"))],
)
def delete_loading_slip(slip_id: str):
    db_manager.execute_write("DELETE FROM loading_slips WHERE id = ?", [slip_id])
    return ApiResponse(data={"id": slip_id}, message="Loading slip deleted")


# ─────────────────────────────────────────────────────────────
# Driver Entries (Fleet Haulage Logs)
# ─────────────────────────────────────────────────────────────
@router.get("/driver-entries", response_model=ApiResponse[List[Dict[str, Any]]])
def get_driver_entries(
    status_filter: Optional[str] = Query(None, alias="status"),
    search: Optional[str] = Query(None),
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    _ensure_ops_extra_tables()
    sql = "SELECT * FROM driver_entries WHERE 1=1"
    params = []
    if status_filter and status_filter != "ALL":
        sql += " AND status = ?"
        params.append(status_filter)
    if search and search.strip():
        sql += " AND (id ILIKE ? OR driver_name ILIKE ? OR vehicle_no ILIKE ? OR container_no ILIKE ? OR route ILIKE ? OR cargo ILIKE ?)"
        s = f"%{search.strip()}%"
        params.extend([s, s, s, s, s, s])

    perms = set(current_user.get("permissions") or [])
    is_admin = is_super_admin_user(current_user.get("role", ""), current_user.get("secondary_roles"))
    if not is_admin and "DRIVERENTRIES_ACCESS" not in perms and "ORDEREXECUTIONS_ACCESS" not in perms:
        uname = str(current_user.get("name") or "").strip().lower()
        uemail = str(current_user.get("email") or "").strip().lower()
        uid = str(current_user.get("employee_id") or current_user.get("id") or "").strip().lower()
        sql += " AND (LOWER(COALESCE(driver_id,'')) = ? OR LOWER(COALESCE(driver_email,'')) = ? OR LOWER(COALESCE(driver_name,'')) = ?)"
        params.extend([uid, uemail, uname])

    sql += " ORDER BY date DESC, created_at DESC"
    rows = db_manager.execute_query(sql, params)
    return ApiResponse(data=rows, message="Driver entries fetched")


@router.post(
    "/driver-entries",
    response_model=ApiResponse[Dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_permissions("DRIVERENTRIES_CREATE", "ORDEREXECUTIONS_CREATE"))],
)
def create_driver_entry(
    payload: Dict[str, Any],
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    _ensure_ops_extra_tables()
    from datetime import datetime
    new_id = f"DRV-{datetime.now().year}-{uuid.uuid4().hex[:4].upper()}"
    db_manager.execute_write("""
        INSERT INTO driver_entries (
            id, date, driver_name, driver_id, driver_email, vehicle_no,
            container_no, bl_no, route, cargo, status, expenses_usd,
            currency, remarks, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, [
        new_id,
        payload.get("date") or datetime.now().strftime("%Y-%m-%d"),
        payload.get("driver_name") or current_user.get("name") or "Fleet Driver",
        payload.get("driver_id") or str(current_user.get("employee_id") or current_user.get("id") or ""),
        payload.get("driver_email") or str(current_user.get("email") or ""),
        str(payload.get("vehicle_no") or "").upper(),
        str(payload.get("container_no") or "").upper(),
        str(payload.get("bl_no") or "PENDING-BL").upper(),
        payload.get("route") or "",
        payload.get("cargo") or "",
        payload.get("status") or "IN_TRANSIT",
        float(payload.get("expenses_usd") or 0.0),
        str(payload.get("currency") or "USD").upper(),
        payload.get("remarks") or "",
        datetime.now().isoformat(),
    ])
    row = db_manager.execute_one("SELECT * FROM driver_entries WHERE id = ?", [new_id])
    return ApiResponse(data=row, message="Driver entry logged")


@router.patch(
    "/driver-entries/{entry_id}",
    response_model=ApiResponse[Dict[str, Any]],
    dependencies=[Depends(require_permissions("DRIVERENTRIES_EDIT", "ORDEREXECUTIONS_EDIT"))],
)
def update_driver_entry(entry_id: str, payload: Dict[str, Any]):
    existing = db_manager.execute_one("SELECT * FROM driver_entries WHERE id = ?", [entry_id])
    if not existing:
        raise HTTPException(status_code=404, detail="Driver entry not found")
    db_manager.execute_write("""
        UPDATE driver_entries SET
            date=?, driver_name=?, vehicle_no=?, container_no=?, bl_no=?,
            route=?, cargo=?, status=?, expenses_usd=?, currency=?, remarks=?
        WHERE id=?
    """, [
        payload.get("date", existing.get("date")),
        payload.get("driver_name", existing.get("driver_name")),
        str(payload.get("vehicle_no", existing.get("vehicle_no") or "")).upper(),
        str(payload.get("container_no", existing.get("container_no") or "")).upper(),
        str(payload.get("bl_no", existing.get("bl_no") or "")).upper(),
        payload.get("route", existing.get("route")),
        payload.get("cargo", existing.get("cargo")),
        payload.get("status", existing.get("status")),
        float(payload.get("expenses_usd", existing.get("expenses_usd") or 0.0)),
        str(payload.get("currency", existing.get("currency") or "USD")).upper(),
        payload.get("remarks", existing.get("remarks")),
        entry_id,
    ])
    row = db_manager.execute_one("SELECT * FROM driver_entries WHERE id = ?", [entry_id])
    return ApiResponse(data=row, message="Driver entry updated")


@router.delete(
    "/driver-entries/{entry_id}",
    response_model=ApiResponse[Dict[str, Any]],
    dependencies=[Depends(require_permissions("DRIVERENTRIES_DELETE", "ORDEREXECUTIONS_DELETE"))],
)
def delete_driver_entry(entry_id: str):
    db_manager.execute_write("DELETE FROM driver_entries WHERE id = ?", [entry_id])
    return ApiResponse(data={"id": entry_id}, message="Driver entry deleted")
