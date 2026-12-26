import json
import uuid
from datetime import date, datetime
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from ....core.currency import aggregate_money, convert_amount, get_base_currency
from ....core.database import db_manager
from ....core.deps import require_permissions
from ....models.common import ApiResponse

router = APIRouter(prefix="/enterprise", tags=["Enterprise Financial & Trade Controls"])


def _ensure_enterprise_schema():
    db_manager.execute_write("""
        CREATE TABLE IF NOT EXISTS fiscal_locks (
            id VARCHAR PRIMARY KEY,
            lock_date VARCHAR,
            reason VARCHAR,
            updated_by VARCHAR,
            updated_at VARCHAR
        )
    """)
    db_manager.execute_write("""
        CREATE TABLE IF NOT EXISTS landed_costs (
            id VARCHAR PRIMARY KEY,
            po_id VARCHAR NOT NULL,
            po_number VARCHAR,
            method VARCHAR DEFAULT 'value',
            freight_cost DOUBLE DEFAULT 0.0,
            insurance_cost DOUBLE DEFAULT 0.0,
            customs_duty DOUBLE DEFAULT 0.0,
            port_handling DOUBLE DEFAULT 0.0,
            other_cost DOUBLE DEFAULT 0.0,
            total_cost DOUBLE DEFAULT 0.0,
            currency VARCHAR DEFAULT 'USD',
            allocations_json VARCHAR,
            created_at VARCHAR
        )
    """)
    db_manager.execute_write("""
        CREATE TABLE IF NOT EXISTS inventory_batches (
            id VARCHAR PRIMARY KEY,
            batch_no VARCHAR UNIQUE NOT NULL,
            item_code VARCHAR NOT NULL,
            item_name VARCHAR NOT NULL,
            warehouse_name VARCHAR NOT NULL,
            qty_mt DOUBLE DEFAULT 0.0,
            mfg_date VARCHAR,
            expiry_date VARCHAR,
            supplier_name VARCHAR,
            qc_status VARCHAR DEFAULT 'APPROVED',
            notes VARCHAR,
            created_at VARCHAR
        )
    """)
    db_manager.execute_write("""
        CREATE TABLE IF NOT EXISTS bank_reconciliations (
            id VARCHAR PRIMARY KEY,
            stmt_date VARCHAR NOT NULL,
            description VARCHAR,
            reference_no VARCHAR,
            amount DOUBLE DEFAULT 0.0,
            currency VARCHAR DEFAULT 'USD',
            direction VARCHAR DEFAULT 'INFLOW',
            match_status VARCHAR DEFAULT 'UNMATCHED',
            matched_entity_type VARCHAR,
            matched_entity_id VARCHAR,
            matched_ref VARCHAR,
            created_at VARCHAR
        )
    """)

    # Seed starter batches once if empty
    cb = db_manager.execute_one("SELECT COUNT(*) AS c FROM inventory_batches") or {"c": 0}
    if int(cb.get("c") or 0) == 0:
        now = datetime.now().isoformat()
        for b in [
            ("BAT-001", "LOT-2026-BP01", "SP-001", "Black Pepper FAQ 550g/l", "Hanoi Bio-Hub", 18.5, "2026-08-01", "2027-08-01", "Mekong Spices Co.", "APPROVED", "Moisture 11.2%"),
            ("BAT-002", "LOT-2026-GC04", "SP-002", "Green Cardamom 8mm+", "Kochi Spice Depot", 6.2, "2026-02-15", "2027-01-25", "Western Ghats Growers", "APPROVED", "Upcoming expiry window"),
            ("BAT-003", "LOT-2026-RB09", "AG-001", "De-Oiled Rice Bran", "Hai Phong Port WH", 145.0, "2026-10-10", "2027-04-10", "Joy Ma Tara Agro Oil", "QUARANTINE", "Awaiting moisture re-test"),
        ]:
            db_manager.execute_write(
                """INSERT INTO inventory_batches (id, batch_no, item_code, item_name, warehouse_name, qty_mt, mfg_date, expiry_date, supplier_name, qc_status, notes, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                list(b) + [now],
            )


_ensure_enterprise_schema()


def get_period_lock_date() -> Optional[str]:
    _ensure_enterprise_schema()
    row = db_manager.execute_one("SELECT lock_date FROM fiscal_locks WHERE id = 'GLOBAL'")
    val = (row or {}).get("lock_date")
    return str(val).strip()[:10] if val else None


# ──────────────────── 1. Fiscal Period Lock ────────────────────

@router.get("/period-lock", response_model=ApiResponse[Dict[str, Any]])
def read_period_lock():
    _ensure_enterprise_schema()
    row = db_manager.execute_one("SELECT * FROM fiscal_locks WHERE id = 'GLOBAL'")
    return ApiResponse(data=row or {"id": "GLOBAL", "lock_date": None, "reason": ""})


@router.put("/period-lock", response_model=ApiResponse[Dict[str, Any]], dependencies=[Depends(require_permissions("ROLES_EDIT"))])
def set_period_lock(payload: Dict[str, Any]):
    _ensure_enterprise_schema()
    lock_date = (payload.get("lock_date") or "").strip()[:10] or None
    reason = str(payload.get("reason") or "")
    now = datetime.now().isoformat()
    existing = db_manager.execute_one("SELECT id FROM fiscal_locks WHERE id = 'GLOBAL'")
    if existing:
        db_manager.execute_write(
            "UPDATE fiscal_locks SET lock_date=?, reason=?, updated_by=?, updated_at=? WHERE id='GLOBAL'",
            [lock_date, reason, "Admin", now],
        )
    else:
        db_manager.execute_write(
            "INSERT INTO fiscal_locks (id, lock_date, reason, updated_by, updated_at) VALUES ('GLOBAL', ?, ?, ?, ?)",
            [lock_date, reason, "Admin", now],
        )
    return ApiResponse(data=db_manager.execute_one("SELECT * FROM fiscal_locks WHERE id = 'GLOBAL'"), message="Fiscal period lock updated")


# ──────────────────── 2. Realized FX Gain / Loss ────────────────────

@router.post("/fx-gain-loss", response_model=ApiResponse[Dict[str, Any]])
def compute_fx_gain_loss(payload: Dict[str, Any]):
    base_curr = get_base_currency()
    curr = str(payload.get("currency") or "USD").upper()
    amount = float(payload.get("amount") or 0.0)
    booking_rate = float(payload.get("booking_rate") or 1.0)
    settlement_rate = float(payload.get("settlement_rate") or 1.0)
    direction = str(payload.get("direction") or "RECEIVABLE").upper()

    if booking_rate <= 0 or settlement_rate <= 0:
        raise HTTPException(status_code=400, detail="Rates must be positive numbers.")

    booked_base = amount * booking_rate
    settled_base = amount * settlement_rate
    raw_diff = settled_base - booked_base
    # For receivable: higher settlement rate in base currency = GAIN. For payable: opposite.
    realized = raw_diff if direction == "RECEIVABLE" else -raw_diff
    label = "FX_GAIN" if realized >= 0 else "FX_LOSS"

    post_je = bool(payload.get("post_journal", False))
    je_ids: List[str] = []
    if post_je and abs(round(realized, 2)) > 0:
        lock_date = get_period_lock_date()
        settle_date = str(payload.get("settlement_date") or date.today().isoformat())[:10]
        if lock_date and settle_date <= lock_date:
            raise HTTPException(status_code=400, detail=f"Period locked through {lock_date}. Cannot post FX entry on {settle_date}.")

        accounts = db_manager.execute_query("SELECT id, account_name FROM chart_of_accounts LIMIT 5")
        if len(accounts) >= 2:
            amt = round(abs(realized), 2)
            tag = uuid.uuid4().hex[:6].upper()
            a_bank, a_fx = accounts[0], accounts[-1]
            with db_manager.transaction():
                id1, id2 = f"JE-FX-{tag}-1", f"JE-FX-{tag}-2"
                d1, c1 = (amt, 0.0) if realized >= 0 else (0.0, amt)
                d2, c2 = (0.0, amt) if realized >= 0 else (amt, 0.0)
                db_manager.execute_write(
                    "INSERT INTO journal_entries (id, entry_number, entry_date, account_id, account_name, debit, credit, reference_type, reference_id, narration) VALUES (?, ?, ?, ?, ?, ?, ?, 'FX_DIFF', ?, ?)",
                    [id1, f"JE-FX-{tag}-1", settle_date, a_bank["id"], a_bank["account_name"], d1, c1, str(payload.get("reference_no") or curr), f"Realized {label} ({curr} {amount:,.2f})"],
                )
                db_manager.execute_write(
                    "INSERT INTO journal_entries (id, entry_number, entry_date, account_id, account_name, debit, credit, reference_type, reference_id, narration) VALUES (?, ?, ?, ?, ?, ?, ?, 'FX_DIFF', ?, ?)",
                    [id2, f"JE-FX-{tag}-2", settle_date, a_fx["id"], a_fx["account_name"], d2, c2, str(payload.get("reference_no") or curr), f"Realized {label} ({curr} {amount:,.2f})"],
                )
                je_ids = [id1, id2]

    return ApiResponse(data={
        "baseCurrency": base_curr,
        "currency": curr,
        "amount": round(amount, 2),
        "bookingRate": booking_rate,
        "settlementRate": settlement_rate,
        "bookedBase": round(booked_base, 2),
        "settledBase": round(settled_base, 2),
        "realizedDiff": round(realized, 2),
        "classification": label,
        "postedJournalIds": je_ids,
    })


# ──────────────────── 3. 3-Way Matching (PO <-> GRN <-> Bill) ────────────────────

@router.get("/three-way-match", response_model=ApiResponse[List[Dict[str, Any]]])
def get_three_way_match():
    pos = db_manager.execute_query("SELECT id, po_number, supplier_name, currency, grand_total, status FROM purchase_orders ORDER BY created_at DESC LIMIT 100")
    out: List[Dict[str, Any]] = []
    for po in pos:
        po_id = po["id"]
        po_no = po.get("po_number") or po_id
        items = db_manager.execute_query("SELECT COALESCE(SUM(quantity),0) AS ord, COALESCE(SUM(received_qty),0) AS rec FROM purchase_order_items WHERE po_id = ?", [po_id])
        ordered_qty = float((items[0] if items else {}).get("ord") or 0.0)
        received_qty = float((items[0] if items else {}).get("rec") or 0.0)

        grns = db_manager.execute_one("SELECT COUNT(*) AS c FROM goods_receipt_notes WHERE po_id = ?", [po_id])
        grn_count = int((grns or {}).get("c") or 0)

        bills = db_manager.execute_one(
            "SELECT COALESCE(SUM(amount),0) AS s, COUNT(*) AS c FROM accounts_payments WHERE reference_no ILIKE ? AND direction = 'OUTFLOW'",
            [f"%{po_no}%"],
        )
        billed_amt = float((bills or {}).get("s") or 0.0)
        bill_count = int((bills or {}).get("c") or 0)
        po_total = float(po.get("grand_total") or 0.0)

        if billed_amt > po_total * 1.02 and po_total > 0:
            match_status = "OVERBILLED"
        elif grn_count == 0 and received_qty == 0:
            match_status = "PENDING_GRN"
        elif ordered_qty > 0 and received_qty < ordered_qty * 0.99:
            match_status = "QTY_VARIANCE"
        else:
            match_status = "MATCHED"

        out.append({
            "po_id": po_id,
            "po_number": po_no,
            "supplier_name": po.get("supplier_name") or "",
            "currency": po.get("currency") or "USD",
            "po_total": round(po_total, 2),
            "ordered_qty": round(ordered_qty, 2),
            "received_qty": round(received_qty, 2),
            "grn_count": grn_count,
            "billed_amount": round(billed_amt, 2),
            "bill_count": bill_count,
            "variance_amount": round(billed_amt - po_total, 2),
            "match_status": match_status,
        })
    return ApiResponse(data=out)


# ──────────────────── 4. Landed Cost Allocation ────────────────────

@router.get("/landed-costs", response_model=ApiResponse[List[Dict[str, Any]]])
def list_landed_costs():
    _ensure_enterprise_schema()
    rows = db_manager.execute_query("SELECT * FROM landed_costs ORDER BY created_at DESC")
    for r in rows:
        try:
            r["allocations"] = json.loads(r.get("allocations_json") or "[]")
        except Exception:
            r["allocations"] = []
    return ApiResponse(data=rows)


@router.post("/landed-costs", response_model=ApiResponse[Dict[str, Any]], status_code=201, dependencies=[Depends(require_permissions("EXPORTPURCHASEORDERS_EDIT", "ROLES_EDIT"))])
def create_landed_cost(payload: Dict[str, Any]):
    _ensure_enterprise_schema()
    po_id = payload.get("po_id")
    po = db_manager.execute_one("SELECT * FROM purchase_orders WHERE id = ? OR po_number = ?", [po_id, po_id])
    if not po:
        raise HTTPException(status_code=404, detail="Purchase Order not found")
    items = db_manager.execute_query("SELECT * FROM purchase_order_items WHERE po_id = ?", [po["id"]])
    if not items:
        raise HTTPException(status_code=400, detail="Selected PO has no line items to allocate costs across.")

    freight = float(payload.get("freight_cost") or 0.0)
    ins = float(payload.get("insurance_cost") or 0.0)
    duty = float(payload.get("customs_duty") or 0.0)
    port = float(payload.get("port_handling") or 0.0)
    other = float(payload.get("other_cost") or 0.0)
    total_extra = round(freight + ins + duty + port + other, 2)
    method = str(payload.get("method") or "value").lower()

    if method == "weight":
        denom = sum(float(i.get("quantity") or 0.0) for i in items) or 1.0
        shares = [float(i.get("quantity") or 0.0) / denom for i in items]
    elif method == "equal":
        shares = [1.0 / len(items)] * len(items)
    else:
        denom = sum(float(i.get("amount") or 0.0) for i in items) or 1.0
        shares = [float(i.get("amount") or 0.0) / denom for i in items]

    allocs = []
    for item, share in zip(items, shares):
        qty = float(item.get("quantity") or 1.0) or 1.0
        extra = round(total_extra * share, 2)
        base_amt = float(item.get("amount") or 0.0)
        landed_total = round(base_amt + extra, 2)
        allocs.append({
            "item_name": item.get("item_name"),
            "quantity": qty,
            "uom": item.get("uom") or "MT",
            "base_unit_cost": round(base_amt / qty, 2),
            "allocated_extra": extra,
            "landed_total": landed_total,
            "landed_unit_cost": round(landed_total / qty, 2),
        })

    lcid = f"LC-{uuid.uuid4().hex[:6].upper()}"
    db_manager.execute_write(
        """INSERT INTO landed_costs (id, po_id, po_number, method, freight_cost, insurance_cost, customs_duty, port_handling, other_cost, total_cost, currency, allocations_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        [
            lcid, po["id"], po.get("po_number") or po["id"], method,
            freight, ins, duty, port, other, total_extra,
            po.get("currency") or "USD", json.dumps(allocs), datetime.now().isoformat(),
        ],
    )
    row = db_manager.execute_one("SELECT * FROM landed_costs WHERE id = ?", [lcid])
    row["allocations"] = allocs
    return ApiResponse(data=row, message="Landed cost allocated")


@router.delete("/landed-costs/{lc_id}", response_model=ApiResponse[Dict[str, Any]], dependencies=[Depends(require_permissions("EXPORTPURCHASEORDERS_DELETE", "ROLES_EDIT"))])
def delete_landed_cost(lc_id: str):
    db_manager.execute_write("DELETE FROM landed_costs WHERE id = ?", [lc_id])
    return ApiResponse(data={"id": lc_id}, message="Landed cost removed")


# ──────────────────── 5. Shipment Margin & Profitability P&L ────────────────────

@router.get("/shipment-margin", response_model=ApiResponse[Dict[str, Any]])
def get_shipment_margin():
    base_curr = get_base_currency()
    sos = db_manager.execute_query("SELECT id, so_number, customer_name, currency, subtotal, shipping_charges, grand_total, status FROM sales_orders")
    pos = db_manager.execute_query("SELECT currency, grand_total FROM purchase_orders WHERE status NOT IN ('CANCELLED','DRAFT')")
    so_rev_total, _ = aggregate_money(sos, "grand_total", "currency", base_curr)
    po_cost_total, _ = aggregate_money(pos, "grand_total", "currency", base_curr)
    # Derive live average COGS ratio from real PO/SO totals when available (else 0)
    cogs_ratio = min(0.95, (po_cost_total / so_rev_total)) if so_rev_total > 0 and po_cost_total > 0 else 0.0

    rows = []
    for so in sos:
        curr = so.get("currency") or "USD"
        rev_base = convert_amount(float(so.get("grand_total") or 0.0), curr, base_curr)
        freight_base = convert_amount(float(so.get("shipping_charges") or 0.0), curr, base_curr)
        est_cogs = round(rev_base * cogs_ratio, 2)
        net_margin = round(rev_base - est_cogs - freight_base, 2)
        pct = round((net_margin / rev_base) * 100, 1) if rev_base > 0 else 0.0
        rows.append({
            "so_id": so["id"],
            "so_number": so.get("so_number") or so["id"],
            "customer_name": so.get("customer_name") or "",
            "status": so.get("status") or "",
            "revenue_base": round(rev_base, 2),
            "freight_base": round(freight_base, 2),
            "allocated_cogs_base": est_cogs,
            "net_margin_base": net_margin,
            "margin_pct": pct,
        })
    return ApiResponse(data={
        "baseCurrency": base_curr,
        "portfolioCogsRatio": round(cogs_ratio * 100, 1),
        "totalRevenue": round(sum(r["revenue_base"] for r in rows), 2),
        "totalMargin": round(sum(r["net_margin_base"] for r in rows), 2),
        "rows": rows,
    })


# ──────────────────── 6. Batch / Lot & Expiry Tracking ────────────────────

@router.get("/batches", response_model=ApiResponse[List[Dict[str, Any]]])
def list_batches():
    _ensure_enterprise_schema()
    today = date.today()
    rows = db_manager.execute_query("SELECT * FROM inventory_batches ORDER BY expiry_date ASC")
    for r in rows:
        exp = str(r.get("expiry_date") or "")[:10]
        try:
            days = (date.fromisoformat(exp) - today).days
            r["days_to_expiry"] = days
            r["expiry_flag"] = "EXPIRED" if days < 0 else ("EXPIRING_SOON" if days <= 60 else "OK")
        except Exception:
            r["days_to_expiry"] = None
            r["expiry_flag"] = "UNKNOWN"
    return ApiResponse(data=rows)


@router.post("/batches", response_model=ApiResponse[Dict[str, Any]], status_code=201, dependencies=[Depends(require_permissions("STOCKIN_GRN_CREATE", "ROLES_EDIT"))])
def create_batch(payload: Dict[str, Any]):
    _ensure_enterprise_schema()
    bid = f"BAT-{uuid.uuid4().hex[:6].upper()}"
    batch_no = str(payload.get("batch_no") or bid).strip().upper()
    db_manager.execute_write(
        """INSERT INTO inventory_batches (id, batch_no, item_code, item_name, warehouse_name, qty_mt, mfg_date, expiry_date, supplier_name, qc_status, notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        [
            bid, batch_no, str(payload.get("item_code") or "ITEM").upper(),
            str(payload.get("item_name") or ""), str(payload.get("warehouse_name") or "Main Warehouse"),
            float(payload.get("qty_mt") or 0.0), str(payload.get("mfg_date") or ""),
            str(payload.get("expiry_date") or ""), str(payload.get("supplier_name") or ""),
            str(payload.get("qc_status") or "QUARANTINE").upper(), str(payload.get("notes") or ""),
            datetime.now().isoformat(),
        ],
    )
    return ApiResponse(data=db_manager.execute_one("SELECT * FROM inventory_batches WHERE id = ?", [bid]), message="Batch created")


@router.patch("/batches/{batch_id}", response_model=ApiResponse[Dict[str, Any]], dependencies=[Depends(require_permissions("EXPORTLOADINGQCS_EDIT", "STOCKIN_GRN_CREATE", "ROLES_EDIT"))])
def update_batch(batch_id: str, payload: Dict[str, Any]):
    existing = db_manager.execute_one("SELECT * FROM inventory_batches WHERE id = ?", [batch_id])
    if not existing:
        raise HTTPException(status_code=404, detail="Batch not found")
    db_manager.execute_write(
        "UPDATE inventory_batches SET qc_status=?, qty_mt=?, notes=? WHERE id=?",
        [
            str(payload.get("qc_status", existing["qc_status"])).upper(),
            float(payload.get("qty_mt", existing["qty_mt"] or 0.0)),
            payload.get("notes", existing.get("notes") or ""),
            batch_id,
        ],
    )
    return ApiResponse(data=db_manager.execute_one("SELECT * FROM inventory_batches WHERE id = ?", [batch_id]), message="Batch updated")


@router.delete("/batches/{batch_id}", response_model=ApiResponse[Dict[str, Any]], dependencies=[Depends(require_permissions("ROLES_EDIT", "EXPORTLOADINGQCS_DELETE"))])
def delete_batch(batch_id: str):
    db_manager.execute_write("DELETE FROM inventory_batches WHERE id = ?", [batch_id])
    return ApiResponse(data={"id": batch_id}, message="Batch deleted")


# ──────────────────── 7. Bank Statement CSV Reconciliation ────────────────────

@router.get("/reconciliation", response_model=ApiResponse[List[Dict[str, Any]]])
def list_reconciliation():
    _ensure_enterprise_schema()
    return ApiResponse(data=db_manager.execute_query("SELECT * FROM bank_reconciliations ORDER BY stmt_date DESC, created_at DESC"))


@router.post("/reconciliation/import", response_model=ApiResponse[Dict[str, Any]], status_code=201, dependencies=[Depends(require_permissions("EXPENSES_ACCOUNT_APPROVE", "ROLES_EDIT"))])
def import_bank_statement(payload: Dict[str, Any]):
    _ensure_enterprise_schema()
    lines = payload.get("lines") or []
    if not isinstance(lines, list) or not lines:
        raise HTTPException(status_code=400, detail="Provide non-empty statement 'lines' array.")

    invs = db_manager.execute_query("SELECT id, invoice_number, grand_total, outstanding_amount FROM sales_invoices")
    pays = db_manager.execute_query("SELECT id, payment_no, reference_no, amount, direction FROM accounts_payments")
    now = datetime.now().isoformat()
    imported = 0
    matched = 0

    for ln in lines:
        amt = float(ln.get("amount") or 0.0)
        ref = str(ln.get("reference_no") or "").strip()
        desc = str(ln.get("description") or "").strip()
        direction = "INFLOW" if amt >= 0 else "OUTFLOW"
        abs_amt = abs(amt)
        hay = f"{ref} {desc}".lower()

        m_status, m_type, m_id, m_ref = "UNMATCHED", None, None, None
        for inv in invs:
            ino = str(inv.get("invoice_number") or "")
            if (ino and ino.lower() in hay) or abs(float(inv.get("grand_total") or 0) - abs_amt) < 0.05:
                m_status, m_type, m_id, m_ref = "AUTO_MATCHED", "invoice", inv["id"], ino
                matched += 1
                break
        if m_status == "UNMATCHED":
            for p in pays:
                pno = str(p.get("payment_no") or "")
                if (pno and pno.lower() in hay) or abs(float(p.get("amount") or 0) - abs_amt) < 0.05:
                    m_status, m_type, m_id, m_ref = "AUTO_MATCHED", "payment", p["id"], pno
                    matched += 1
                    break

        rid = f"REC-{uuid.uuid4().hex[:6].upper()}"
        db_manager.execute_write(
            """INSERT INTO bank_reconciliations (id, stmt_date, description, reference_no, amount, currency, direction, match_status, matched_entity_type, matched_entity_id, matched_ref, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            [rid, str(ln.get("date") or date.today().isoformat()), desc, ref, round(abs_amt, 2), str(ln.get("currency") or "USD").upper(), direction, m_status, m_type, m_id, m_ref, now],
        )
        imported += 1

    return ApiResponse(data={"imported": imported, "autoMatched": matched}, message=f"Imported {imported} statement line(s); auto-matched {matched}.")


@router.patch("/reconciliation/{rec_id}/match", response_model=ApiResponse[Dict[str, Any]], dependencies=[Depends(require_permissions("EXPENSES_ACCOUNT_APPROVE", "ROLES_EDIT"))])
def update_reconciliation_match(rec_id: str, payload: Dict[str, Any]):
    db_manager.execute_write(
        "UPDATE bank_reconciliations SET match_status=?, matched_ref=? WHERE id=?",
        [str(payload.get("match_status") or "RECONCILED").upper(), str(payload.get("matched_ref") or ""), rec_id],
    )
    return ApiResponse(data=db_manager.execute_one("SELECT * FROM bank_reconciliations WHERE id = ?", [rec_id]), message="Reconciliation updated")


@router.delete("/reconciliation/{rec_id}", response_model=ApiResponse[Dict[str, Any]], dependencies=[Depends(require_permissions("EXPENSES_ACCOUNT_APPROVE", "ROLES_EDIT"))])
def delete_reconciliation(rec_id: str):
    db_manager.execute_write("DELETE FROM bank_reconciliations WHERE id = ?", [rec_id])
    return ApiResponse(data={"id": rec_id}, message="Statement line deleted")
