import time
from fastapi import APIRouter, Depends, HTTPException, Query
from typing import List, Optional
from ....core.currency import aggregate_money, get_base_currency
from ....repositories import get_repository
from ....core.deps import get_current_user, require_permissions
from ....models.common import ApiResponse
from ....models.procurement import (
    PurchaseOrderCreate, PurchaseOrderResponse, PurchaseOrderStatusUpdate,
    PurchaseOrderItemResponse,
    GRNCreate, GRNResponse, GRNItemResponse,
    ProcurementSummary
)

router = APIRouter(
    prefix="/procurement",
    tags=["Procurement"],
    dependencies=[Depends(require_permissions(
        "EXPORTPURCHASEORDERS_ACCESS", "EXPORTPURCHASEORDERS_ACCESS_OWN",
        "IMPORTPURCHASEORDERS_ACCESS", "EXPORTPIPURCHASES_ACCESS",
        "EXPORTPRODUCTIONS_ACCESS", "EXPORTCONFIRMPRODUCTIONS_ACCESS",
        "EXPORTPURCHASEDASHBOARDS_ACCESS", "STOCKIN_GRN_ACCESS"
    ))],
)
po_repo = get_repository("purchase_orders")
po_items_repo = get_repository("purchase_order_items")
grn_repo = get_repository("goods_receipt_notes")
grn_items_repo = get_repository("grn_items")
supplier_repo = get_repository("partners")


# ─────────────── Purchase Orders ───────────────

@router.get("/purchase-orders", response_model=ApiResponse[List[PurchaseOrderResponse]])
def get_purchase_orders(
    status: Optional[str] = None,
    supplier_id: Optional[str] = None
):
    filters = {}
    if status:
        filters["status"] = status
    if supplier_id:
        filters["supplier_id"] = supplier_id
    pos = po_repo.get_all(filters=filters if filters else None, limit=200)

    result = []
    for po in pos:
        # Fetch line items for each PO
        items = po_items_repo.get_all(filters={"po_id": po["id"]}, limit=100)
        po_data = PurchaseOrderResponse(
            **po,
            items=[PurchaseOrderItemResponse(**i) for i in items]
        )
        result.append(po_data)
    return ApiResponse(data=result)


@router.get("/purchase-orders/{po_id}", response_model=ApiResponse[PurchaseOrderResponse])
def get_purchase_order(po_id: str):
    po = po_repo.get_by_id(po_id)
    if not po:
        raise HTTPException(status_code=404, detail=f"Purchase Order {po_id} not found")
    items = po_items_repo.get_all(filters={"po_id": po_id}, limit=100)
    return ApiResponse(data=PurchaseOrderResponse(
        **po,
        items=[PurchaseOrderItemResponse(**i) for i in items]
    ))


@router.post(
    "/purchase-orders",
    response_model=ApiResponse[PurchaseOrderResponse],
    status_code=201,
    dependencies=[Depends(require_permissions("EXPORTPURCHASEORDERS_CREATE", "IMPORTPURCHASEORDERS_CREATE"))],
)
def create_purchase_order(po_in: PurchaseOrderCreate):
    from .studio import get_next_document_number
    ts = int(time.time() * 1000) % 100000
    po_id = f"PO-{ts}"
    po_number = get_next_document_number("PO")

    # Calculate totals from items
    subtotal = 0.0
    item_records = []
    for idx, item in enumerate(po_in.items):
        item_amount = item.quantity * item.rate * (1 - item.discount_percent / 100)
        subtotal += item_amount
        item_id = f"POI-{ts}-{idx + 1}"
        item_records.append({
            "id": item_id,
            "po_id": po_id,
            "item_code": item.item_code,
            "item_name": item.item_name,
            "description": item.description,
            "quantity": item.quantity,
            "received_qty": 0.0,
            "uom": item.uom,
            "rate": item.rate,
            "discount_percent": item.discount_percent,
            "amount": round(item_amount, 2),
            "quality_grade": item.quality_grade,
            "required_by_date": item.required_by_date,
        })

    grand_total = subtotal  # V1: no tax calculation

    po_data = po_in.model_dump(exclude={"items"})
    po_data.update({
        "id": po_id,
        "po_number": po_number,
        "subtotal": round(subtotal, 2),
        "tax_amount": 0.0,
        "shipping_charges": 0.0,
        "grand_total": round(grand_total, 2),
        "status": "DRAFT",
        "approval_status": "PENDING",
    })

    po_repo.create(po_data)
    for item_rec in item_records:
        po_items_repo.create(item_rec)

    created = po_repo.get_by_id(po_id)
    items = po_items_repo.get_all(filters={"po_id": po_id}, limit=100)
    return ApiResponse(
        message="Purchase Order created",
        data=PurchaseOrderResponse(**created, items=[PurchaseOrderItemResponse(**i) for i in items])
    )


@router.patch(
    "/purchase-orders/{po_id}/status",
    response_model=ApiResponse[PurchaseOrderResponse],
    dependencies=[Depends(require_permissions("EXPORTPURCHASEORDERS_EDIT", "EXPORTPURCHASEORDERS_APPROVE_ACCESS", "IMPORTPURCHASEORDERS_EDIT", "IMPORTPURCHASEORDERS_APPROVE_ACCESS"))],
)
def update_po_status(po_id: str, update: PurchaseOrderStatusUpdate, current_user: dict = Depends(get_current_user)):
    existing = po_repo.get_by_id(po_id)
    if not existing:
        raise HTTPException(status_code=404, detail=f"Purchase Order {po_id} not found")

    new_st = (update.status or "DRAFT").upper()
    update_data = {"status": new_st}

    if new_st in ("APPROVED", "CONFIRMED"):
        from .platform import enforce_approval_threshold
        po_amt = float(existing.get("grand_total") or existing.get("total_amount") or 0.0)
        enforce_approval_threshold("purchase_order", po_amt, current_user)
        update_data["status"] = "APPROVED"
        update_data["approval_status"] = "APPROVED"
        update_data["approved_by"] = update.approved_by or current_user.get("email") or "admin"
        import datetime as dt
        update_data["approved_date"] = dt.date.today().isoformat()
    elif new_st == "REJECTED":
        update_data["status"] = "REJECTED"
        update_data["approval_status"] = "REJECTED"
    elif new_st == "PENDING_APPROVAL":
        update_data["status"] = "PENDING_APPROVAL"
        update_data["approval_status"] = "PENDING"
    elif new_st == "FULLY_RECEIVED":
        items = po_items_repo.get_all(filters={"po_id": po_id}, limit=100)
        for item in items:
            po_items_repo.update(item["id"], {"received_qty": item.get("quantity", 0.0)})
    elif new_st == "PARTIALLY_RECEIVED":
        items = po_items_repo.get_all(filters={"po_id": po_id}, limit=100)
        for item in items:
            if item.get("received_qty", 0.0) == 0.0:
                po_items_repo.update(item["id"], {"received_qty": round(item.get("quantity", 0.0) * 0.5, 2)})

    po_repo.update(po_id, update_data)
    updated = po_repo.get_by_id(po_id)
    items = po_items_repo.get_all(filters={"po_id": po_id}, limit=100)
    return ApiResponse(
        message=f"Purchase Order status updated to {update.status}",
        data=PurchaseOrderResponse(**updated, items=[PurchaseOrderItemResponse(**i) for i in items])
    )


@router.delete(
    "/purchase-orders/{po_id}",
    response_model=ApiResponse,
    dependencies=[Depends(require_permissions("EXPORTPURCHASEORDERS_DELETE", "ROLES_EDIT"))],
)
def delete_purchase_order(po_id: str):
    existing = po_repo.get_by_id(po_id)
    if not existing:
        raise HTTPException(status_code=404, detail=f"Purchase Order {po_id} not found")
    if existing.get("status") not in ("DRAFT", "CANCELLED"):
        raise HTTPException(status_code=400, detail="Can only delete DRAFT or CANCELLED purchase orders")

    # Delete line items first
    from ....core.database import db_manager
    db_manager.execute_write("DELETE FROM purchase_order_items WHERE po_id = ?", [po_id])
    po_repo.delete(po_id)
    return ApiResponse(message=f"Purchase Order {po_id} deleted")


# ─────────────── Goods Receipt Notes ───────────────

@router.get("/grns", response_model=ApiResponse[List[GRNResponse]])
def get_grns(po_id: Optional[str] = None):
    filters = {"po_id": po_id} if po_id else None
    grns = grn_repo.get_all(filters=filters, limit=200)

    result = []
    for grn in grns:
        items = grn_items_repo.get_all(filters={"grn_id": grn["id"]}, limit=100)
        result.append(GRNResponse(**grn, items=[GRNItemResponse(**i) for i in items]))
    return ApiResponse(data=result)


@router.post(
    "/grns",
    response_model=ApiResponse[GRNResponse],
    status_code=201,
    dependencies=[Depends(require_permissions("STOCKIN_GRN_CREATE", "EXPORTPURCHASEORDERS_EDIT"))],
)
def create_grn(grn_in: GRNCreate):
    # Verify PO exists
    po = po_repo.get_by_id(grn_in.po_id)
    if not po:
        raise HTTPException(status_code=404, detail=f"Purchase Order {grn_in.po_id} not found")

    from .studio import get_next_document_number
    from ....core.database import db_manager
    import uuid

    ts = int(time.time() * 1000) % 100000
    grn_id = f"GRN-{uuid.uuid4().hex[:6].upper()}"
    grn_number = get_next_document_number("GRN")

    grn_data = grn_in.model_dump(exclude={"items"})
    grn_data.update({
        "id": grn_id,
        "grn_number": grn_number,
        "status": "SUBMITTED",
    })

    wh_name = grn_data.get("receiving_warehouse") or po.get("delivery_warehouse") or "Main Warehouse"
    receipt_date = str(grn_data.get("receipt_date") or time.strftime("%Y-%m-%d"))

    with db_manager.transaction():
        grn_repo.create(grn_data)

        # Create GRN items, update PO received_qty, and atomically post STOCK_IN to inventory
        for idx, item in enumerate(grn_in.items):
            item_id = f"GRNI-{grn_id}-{idx + 1}"
            item_data = item.model_dump()
            item_data.update({
                "id": item_id,
                "grn_id": grn_id,
            })
            grn_items_repo.create(item_data)

            # Update received_qty on PO item
            if item.po_item_id:
                po_item = po_items_repo.get_by_id(item.po_item_id)
                if po_item:
                    new_received = float(po_item.get("received_qty") or 0) + float(item.accepted_qty or 0)
                    po_items_repo.update(item.po_item_id, {"received_qty": new_received})

            accepted = float(item.accepted_qty or 0.0)
            if accepted > 0:
                code_base = (item.item_code or item.item_name or f"ITEM-{idx+1}").strip().upper().replace(" ", "-")[:24]
                existing_inv = db_manager.execute_one(
                    "SELECT * FROM warehouse_inventory WHERE item_code = ? OR LOWER(item_name) = LOWER(?)",
                    [code_base, item.item_name or ""],
                )
                if existing_inv:
                    new_stock = float(existing_inv.get("stock_mt") or 0.0) + accepted
                    new_avail = max(0.0, new_stock - float(existing_inv.get("allocated_mt") or 0.0))
                    db_manager.execute_write(
                        "UPDATE warehouse_inventory SET stock_mt = ?, available_mt = ?, status = 'IN_STOCK' WHERE id = ?",
                        [round(new_stock, 3), round(new_avail, 3), existing_inv["id"]],
                    )
                    inv_item_code = existing_inv["item_code"]
                else:
                    inv_id = f"INV-{uuid.uuid4().hex[:6].upper()}"
                    inv_item_code = code_base
                    db_manager.execute_write(
                        """
                        INSERT INTO warehouse_inventory (id, item_code, item_name, category, warehouse_name, stock_mt, allocated_mt, available_mt, reorder_level_mt, unit_cost_usd, status)
                        VALUES (?, ?, ?, ?, ?, ?, 0.0, ?, 5.0, 0.0, 'IN_STOCK')
                        """,
                        [inv_id, inv_item_code, item.item_name or inv_item_code, "COMMODITY", wh_name, round(accepted, 3), round(accepted, 3)],
                    )

                tx_id = f"WTX-{uuid.uuid4().hex[:6].upper()}"
                tx_no = f"STK-IN-{grn_number}-{idx + 1}"
                db_manager.execute_write(
                    """
                    INSERT INTO warehouse_transactions (id, transaction_no, transaction_type, item_code, item_name, warehouse_name, quantity_mt, reference_order_no, partner_name, driver_truck_no, date, remarks, status)
                    VALUES (?, ?, 'STOCK_IN', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'COMPLETED')
                    """,
                    [
                        tx_id, tx_no, inv_item_code, item.item_name or inv_item_code, wh_name,
                        round(accepted, 3), grn_number, po.get("supplier_name") or "",
                        grn_data.get("vehicle_no") or "", receipt_date,
                        f"Auto-posted from GRN {grn_number} (PO {po.get('po_number') or po['id']})",
                    ],
                )

        # Check if PO is fully received
        po_items = po_items_repo.get_all(filters={"po_id": grn_in.po_id}, limit=100)
        all_received = all(
            float(i.get("received_qty") or 0) >= float(i.get("quantity") or 0)
            for i in po_items
        )
        some_received = any(float(i.get("received_qty") or 0) > 0 for i in po_items)

        if all_received:
            po_repo.update(grn_in.po_id, {"status": "FULLY_RECEIVED"})
        elif some_received:
            po_repo.update(grn_in.po_id, {"status": "PARTIALLY_RECEIVED"})

    created = grn_repo.get_by_id(grn_id)
    items = grn_items_repo.get_all(filters={"grn_id": grn_id}, limit=100)
    return ApiResponse(
        message="Goods Receipt Note created",
        data=GRNResponse(**created, items=[GRNItemResponse(**i) for i in items])
    )


# ─────────────── Procurement Dashboard ───────────────

@router.get("/summary", response_model=ApiResponse[ProcurementSummary])
def get_procurement_summary():
    base_curr = get_base_currency()
    all_pos = po_repo.get_all(limit=500)

    total_pos = len(all_pos)
    open_pos = [
        po for po in all_pos
        if po.get("status") not in ("CLOSED", "CANCELLED", "FULLY_RECEIVED")
    ]
    open_po_value, _ = aggregate_money(open_pos, "grand_total", "currency", base_curr)
    pending_approvals = sum(1 for po in all_pos if po.get("status") == "PENDING_APPROVAL")
    closed_pos = [
        po for po in all_pos
        if po.get("status") in ("FULLY_RECEIVED", "CLOSED")
    ]
    total_spend, _ = aggregate_money(closed_pos, "grand_total", "currency", base_curr)

    all_grns = grn_repo.get_all(limit=500)
    grns_this_month = len(all_grns)  # Simplified for V1

    suppliers = supplier_repo.get_all(filters={"type": "SUPPLIER"}, limit=200)
    suppliers_active = len(suppliers)

    # POs by status
    pos_by_status = {}
    for po in all_pos:
        s = po.get("status", "DRAFT")
        pos_by_status[s] = pos_by_status.get(s, 0) + 1

    # Recent POs (last 5)
    recent = sorted(all_pos, key=lambda x: x.get("created_at", ""), reverse=True)[:5]
    recent_pos = [PurchaseOrderResponse(**po, items=[]) for po in recent]

    return ApiResponse(data=ProcurementSummary(
        total_pos=total_pos,
        open_po_value=round(open_po_value, 2),
        pending_approvals=pending_approvals,
        total_spend=round(total_spend, 2),
        grns_this_month=grns_this_month,
        suppliers_active=suppliers_active,
        pos_by_status=pos_by_status,
        recent_pos=recent_pos,
    ))


# ─────────────── Supplier PIs & Production Plans (Live DuckDB) ───────────────

def _ensure_procurement_extra_tables():
    from ....core.database import db_manager
    db_manager.execute_write("""
        CREATE TABLE IF NOT EXISTS supplier_pis (
            id VARCHAR PRIMARY KEY,
            pi_number VARCHAR,
            supplier_name VARCHAR,
            contract_no VARCHAR,
            date VARCHAR,
            product_name VARCHAR,
            category_size VARCHAR,
            quantity DOUBLE DEFAULT 0.0,
            uom VARCHAR DEFAULT 'MT',
            rate DOUBLE DEFAULT 0.0,
            total_amount DOUBLE DEFAULT 0.0,
            currency VARCHAR DEFAULT 'USD',
            tolerance_percent VARCHAR,
            port_of_discharge VARCHAR,
            delivery_terms VARCHAR,
            payment_terms VARCHAR,
            status VARCHAR DEFAULT 'PENDING',
            linked_po VARCHAR,
            created_at VARCHAR
        )
    """)
    db_manager.execute_write("""
        CREATE TABLE IF NOT EXISTS production_plans (
            id VARCHAR PRIMARY KEY,
            plan_no VARCHAR,
            batch_name VARCHAR,
            target_product VARCHAR,
            raw_material VARCHAR,
            raw_input_qty DOUBLE DEFAULT 0.0,
            raw_input_uom VARCHAR DEFAULT 'MT',
            planned_output_qty DOUBLE DEFAULT 0.0,
            actual_output_qty DOUBLE DEFAULT 0.0,
            output_uom VARCHAR DEFAULT 'MT',
            expected_yield_pct DOUBLE DEFAULT 0.0,
            actual_yield_pct DOUBLE DEFAULT 0.0,
            plant_location VARCHAR,
            supervisor VARCHAR,
            start_date VARCHAR,
            target_date VARCHAR,
            status VARCHAR DEFAULT 'PLANNED',
            notes VARCHAR,
            created_at VARCHAR
        )
    """)
    c_spi = db_manager.execute_one("SELECT COUNT(*) AS c FROM supplier_pis") or {"c": 0}
    if int(c_spi.get("c") or 0) == 0:
        for s in [
            ("SPI-001", "SUP/IV/PI/2026-882", "JOY MA TARA AGRO OIL", "JMT-D29-25-26", "2026-01-05", "DE OILED RICE BRAN", "COMMODITY", 200.0, "MT", 137.0, 27400.0, "USD", "+-10", "HAI PHONG PORT VIETNAM", "CFR", "DA", "CONFIRMED", "IMP/IV/PO/2026-4", "2026-01-05T09:00:00"),
            ("SPI-002", "SUP/IV/PI/2026-885", "BAC GIANG FORESTRY CO. LTD", "BG-TIMBER-2026-11", "2026-10-12", "CORE VENEER | EUCALYPTUS CORE VENEER 2.0 MM", "COMMODITY", 100.0, "CBM", 185.0, 18500.0, "USD", "+-10", "ONNE PORT", "CIF", "100% TTR AGAINST SCAN", "PENDING", None, "2026-10-12T09:00:00"),
            ("SPI-003", "SUP/IV/PI/2026-891", "YEN BAI CINNAMON & SPICE CO.", "YB-SPICE-2026-04", "2026-10-20", "SPICES | MINI CIGAR CASSIA", "GRADE A", 15.0, "MT", 2870.0, 43050.0, "USD", "+-5", "KOLKATA PORT INDIA", "CIF", "30% ADVANCE / 70% BL", "CONFIRMED", "EXP/IV/PO/2026-19", "2026-10-20T09:00:00"),
        ]:
            db_manager.execute_write("""
                INSERT INTO supplier_pis (
                    id, pi_number, supplier_name, contract_no, date, product_name,
                    category_size, quantity, uom, rate, total_amount, currency,
                    tolerance_percent, port_of_discharge, delivery_terms, payment_terms,
                    status, linked_po, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, list(s))

    c_pp = db_manager.execute_one("SELECT COUNT(*) AS c FROM production_plans") or {"c": 0}
    if int(c_pp.get("c") or 0) == 0:
        for s in [
            ("PRD-001", "PRD/IV/2026-081", "Eucalyptus Core Veneer 2.0mm Peeling & Kiln-Drying #12", "CORE VENEER | EUCALYPTUS CORE VENEER 2.0 MM", "Eucalyptus Timber Logs Grade A", 135.0, "MT", 100.0, 98.5, "CBM", 74.0, 73.0, "Hai Phong Plant 1 - Veneer Line A", "Nguyen Van Thao", "2026-11-01", "2026-11-15", "IN_PROGRESS", "Moisture content controlled below 14% post kiln-drying.", "2026-11-01T08:00:00"),
            ("PRD-002", "PRD/IV/2026-082", "Cassia Cigar Rolling, Grading & Sizing #05", "SPICES | MINI CIGAR CASSIA", "Raw Split Cinnamon Bark (Yen Bai)", 22.0, "MT", 18.0, 18.2, "MT", 82.0, 82.7, "Yen Bai Spice Processing Unit 2", "Tran Duc Duy", "2026-10-15", "2026-10-28", "COMPLETED", "Roll length 8-10cm, volatile oil content 3.2% tested.", "2026-10-15T08:00:00"),
            ("PRD-003", "PRD/IV/2026-083", "Rice Bran De-Oiling, Solvent Extraction & Pelletizing #22", "DE OILED RICE BRAN", "Crude Rice Bran 18% Oil Content", 260.0, "MT", 200.0, 0.0, "MT", 77.0, 0.0, "Joy Ma Tara Agro Solvent Plant (India Unit)", "SKUMAR.PURCHASE", "2026-11-20", "2026-12-05", "PLANNED", "Solvent extraction pellets bulk bagged for container loading.", "2026-11-20T08:00:00"),
        ]:
            db_manager.execute_write("""
                INSERT INTO production_plans (
                    id, plan_no, batch_name, target_product, raw_material, raw_input_qty,
                    raw_input_uom, planned_output_qty, actual_output_qty, output_uom,
                    expected_yield_pct, actual_yield_pct, plant_location, supervisor,
                    start_date, target_date, status, notes, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, list(s))


_ensure_procurement_extra_tables()


@router.get("/supplier-pis", response_model=ApiResponse[List[dict]])
def get_supplier_pis():
    from ....core.database import db_manager
    _ensure_procurement_extra_tables()
    rows = db_manager.execute_query("SELECT * FROM supplier_pis ORDER BY date DESC, created_at DESC")
    return ApiResponse(data=rows)


@router.post(
    "/supplier-pis",
    response_model=ApiResponse[dict],
    status_code=201,
    dependencies=[Depends(require_permissions("EXPORTPURCHASEORDERS_CREATE", "IMPORTPURCHASEORDERS_CREATE"))],
)
def create_supplier_pi(payload: dict):
    import uuid
    from datetime import datetime
    from ....core.database import db_manager
    _ensure_procurement_extra_tables()
    new_id = f"SPI-{uuid.uuid4().hex[:6].upper()}"
    qty = float(payload.get("quantity") or 0.0)
    rate = float(payload.get("rate") or 0.0)
    total = float(payload.get("total_amount") or round(qty * rate, 2))
    db_manager.execute_write("""
        INSERT INTO supplier_pis (
            id, pi_number, supplier_name, contract_no, date, product_name,
            category_size, quantity, uom, rate, total_amount, currency,
            tolerance_percent, port_of_discharge, delivery_terms, payment_terms,
            status, linked_po, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, [
        new_id,
        payload.get("pi_number") or new_id,
        payload.get("supplier_name") or "",
        payload.get("contract_no") or "",
        payload.get("date") or datetime.now().strftime("%Y-%m-%d"),
        payload.get("product_name") or "",
        payload.get("category_size") or "COMMODITY",
        qty,
        payload.get("uom") or "MT",
        rate,
        total,
        str(payload.get("currency") or "USD").upper(),
        payload.get("tolerance_percent") or "+-10",
        payload.get("port_of_discharge") or "",
        payload.get("delivery_terms") or "CFR",
        payload.get("payment_terms") or "DA",
        payload.get("status") or "PENDING",
        payload.get("linked_po"),
        datetime.now().isoformat(),
    ])
    row = db_manager.execute_one("SELECT * FROM supplier_pis WHERE id = ?", [new_id])
    return ApiResponse(data=row, message="Supplier PI recorded")


@router.patch(
    "/supplier-pis/{spi_id}",
    response_model=ApiResponse[dict],
    dependencies=[Depends(require_permissions("EXPORTPURCHASEORDERS_EDIT", "IMPORTPURCHASEORDERS_EDIT"))],
)
def update_supplier_pi(spi_id: str, payload: dict):
    from ....core.database import db_manager
    existing = db_manager.execute_one("SELECT * FROM supplier_pis WHERE id = ?", [spi_id])
    if not existing:
        raise HTTPException(status_code=404, detail="Supplier PI not found")
    db_manager.execute_write(
        "UPDATE supplier_pis SET status=?, linked_po=? WHERE id=?",
        [payload.get("status", existing.get("status")), payload.get("linked_po", existing.get("linked_po")), spi_id],
    )
    row = db_manager.execute_one("SELECT * FROM supplier_pis WHERE id = ?", [spi_id])
    return ApiResponse(data=row, message="Supplier PI updated")


@router.delete(
    "/supplier-pis/{spi_id}",
    response_model=ApiResponse[dict],
    dependencies=[Depends(require_permissions("EXPORTPURCHASEORDERS_DELETE", "ROLES_EDIT"))],
)
def delete_supplier_pi(spi_id: str):
    from ....core.database import db_manager
    db_manager.execute_write("DELETE FROM supplier_pis WHERE id = ?", [spi_id])
    return ApiResponse(data={"id": spi_id}, message="Supplier PI deleted")


@router.get("/production-plans", response_model=ApiResponse[List[dict]])
def get_production_plans():
    from ....core.database import db_manager
    _ensure_procurement_extra_tables()
    rows = db_manager.execute_query("SELECT * FROM production_plans ORDER BY start_date DESC, created_at DESC")
    return ApiResponse(data=rows)


@router.post(
    "/production-plans",
    response_model=ApiResponse[dict],
    status_code=201,
    dependencies=[Depends(require_permissions("EXPORTPRODUCTIONS_CREATE", "EXPORTPURCHASEORDERS_CREATE"))],
)
def create_production_plan(payload: dict):
    import uuid
    from datetime import datetime
    from ....core.database import db_manager
    _ensure_procurement_extra_tables()
    new_id = f"PRD-{uuid.uuid4().hex[:6].upper()}"
    db_manager.execute_write("""
        INSERT INTO production_plans (
            id, plan_no, batch_name, target_product, raw_material, raw_input_qty,
            raw_input_uom, planned_output_qty, actual_output_qty, output_uom,
            expected_yield_pct, actual_yield_pct, plant_location, supervisor,
            start_date, target_date, status, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, [
        new_id,
        payload.get("plan_no") or new_id,
        payload.get("batch_name") or "",
        payload.get("target_product") or "",
        payload.get("raw_material") or "",
        float(payload.get("raw_input_qty") or 0.0),
        payload.get("raw_input_uom") or "MT",
        float(payload.get("planned_output_qty") or 0.0),
        float(payload.get("actual_output_qty") or 0.0),
        payload.get("output_uom") or "MT",
        float(payload.get("expected_yield_pct") or 0.0),
        float(payload.get("actual_yield_pct") or 0.0),
        payload.get("plant_location") or "",
        payload.get("supervisor") or "",
        payload.get("start_date") or datetime.now().strftime("%Y-%m-%d"),
        payload.get("target_date") or datetime.now().strftime("%Y-%m-%d"),
        payload.get("status") or "PLANNED",
        payload.get("notes") or "",
        datetime.now().isoformat(),
    ])
    row = db_manager.execute_one("SELECT * FROM production_plans WHERE id = ?", [new_id])
    return ApiResponse(data=row, message="Production plan created")


@router.patch(
    "/production-plans/{plan_id}",
    response_model=ApiResponse[dict],
    dependencies=[Depends(require_permissions("EXPORTPRODUCTIONS_EDIT", "EXPORTCONFIRMPRODUCTIONS_EDIT"))],
)
def update_production_plan(plan_id: str, payload: dict):
    from ....core.database import db_manager
    existing = db_manager.execute_one("SELECT * FROM production_plans WHERE id = ?", [plan_id])
    if not existing:
        raise HTTPException(status_code=404, detail="Production plan not found")
    new_status = payload.get("status", existing.get("status"))
    actual_out = float(payload.get("actual_output_qty", existing.get("actual_output_qty") or 0.0))
    raw_in = float(existing.get("raw_input_qty") or 0.0)
    actual_yield = float(payload.get("actual_yield_pct", round((actual_out / raw_in) * 100, 1) if raw_in > 0 and actual_out > 0 else (existing.get("actual_yield_pct") or 0.0)))
    db_manager.execute_write(
        "UPDATE production_plans SET status=?, actual_output_qty=?, actual_yield_pct=? WHERE id=?",
        [new_status, actual_out, actual_yield, plan_id],
    )
    row = db_manager.execute_one("SELECT * FROM production_plans WHERE id = ?", [plan_id])
    return ApiResponse(data=row, message="Production plan updated")


@router.delete(
    "/production-plans/{plan_id}",
    response_model=ApiResponse[dict],
    dependencies=[Depends(require_permissions("EXPORTPRODUCTIONS_DELETE", "ROLES_EDIT"))],
)
def delete_production_plan(plan_id: str):
    from ....core.database import db_manager
    db_manager.execute_write("DELETE FROM production_plans WHERE id = ?", [plan_id])
    return ApiResponse(data={"id": plan_id}, message="Production plan deleted")
