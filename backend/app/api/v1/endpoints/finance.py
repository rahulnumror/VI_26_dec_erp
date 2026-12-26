import time
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query
from typing import List, Optional
from ....core.database import db_manager
from ....core.currency import aggregate_money, get_base_currency
from ....repositories import get_repository
from ....core.deps import get_current_user, require_permissions
from ....models.common import ApiResponse
from ....models.finance import (
    SalesOrderCreate, SalesOrderResponse, SalesOrderStatusUpdate,
    SalesOrderItemResponse,
    AccountCreate, AccountResponse,
    JournalEntryCreate, JournalEntryResponse,
    SalesInvoiceCreate, SalesInvoiceResponse, InvoiceItemResponse,
    PaymentEntryCreate, PaymentEntryResponse,
    FinanceSummary
)

router = APIRouter(
    prefix="/finance",
    tags=["Finance & Accounting"],
    dependencies=[Depends(require_permissions(
        "ACCOUNTRECEIVABLES_ACCESS", "ACCOUNTPAYABLES_ACCESS", "ACCOUNTDASHBOARDS_ACCESS",
        "CFODASHBOARDS_ACCESS", "SALESORDERS_ACCESS", "PAYMENTLEDGERS_ACCESS",
        "ACCOUNTAGINGS_ACCESS", "ACCOUNTS_EXPORT_INVOICE_RECEIVABLE_ACCESS", "EXPORTPIS_ACCESS"
    ))],
)
so_repo = get_repository("sales_orders")
so_items_repo = get_repository("sales_order_items")
coa_repo = get_repository("chart_of_accounts")
journal_repo = get_repository("journal_entries")
invoice_repo = get_repository("sales_invoices")
invoice_items_repo = get_repository("invoice_items")
payment_repo = get_repository("payment_entries")


# ─────────────── Sales Orders ───────────────

@router.get("/sales-orders", response_model=ApiResponse[List[SalesOrderResponse]])
def get_sales_orders(
    status: Optional[str] = None,
    customer_id: Optional[str] = None
):
    filters = {}
    if status:
        filters["status"] = status
    if customer_id:
        filters["customer_id"] = customer_id
    sos = so_repo.get_all(filters=filters if filters else None, limit=200)

    result = []
    for so in sos:
        items = so_items_repo.get_all(filters={"so_id": so["id"]}, limit=100)
        result.append(SalesOrderResponse(
            **so,
            items=[SalesOrderItemResponse(**i) for i in items]
        ))
    return ApiResponse(data=result)


@router.get("/sales-orders/{so_id}", response_model=ApiResponse[SalesOrderResponse])
def get_sales_order(so_id: str):
    so = so_repo.get_by_id(so_id)
    if not so:
        raise HTTPException(status_code=404, detail=f"Sales Order {so_id} not found")
    items = so_items_repo.get_all(filters={"so_id": so_id}, limit=100)
    return ApiResponse(data=SalesOrderResponse(
        **so,
        items=[SalesOrderItemResponse(**i) for i in items]
    ))


@router.post("/sales-orders", response_model=ApiResponse[SalesOrderResponse], status_code=201, dependencies=[Depends(require_permissions("SALESORDERS_CREATE", "EXPORTPIS_CREATE"))])
def create_sales_order(so_in: SalesOrderCreate):
    from .studio import get_next_document_number
    ts = int(time.time() * 1000) % 100000
    so_id = f"SO-{ts}"
    so_number = get_next_document_number("SO")

    subtotal = 0.0
    item_records = []
    for idx, item in enumerate(so_in.items):
        item_amount = item.quantity * item.rate * (1 - item.discount_percent / 100)
        subtotal += item_amount
        item_id = f"SOI-{ts}-{idx + 1}"
        item_records.append({
            "id": item_id,
            "so_id": so_id,
            "item_code": item.item_code,
            "item_name": item.item_name,
            "description": item.description,
            "quantity": item.quantity,
            "delivered_qty": 0.0,
            "billed_qty": 0.0,
            "uom": item.uom,
            "rate": item.rate,
            "discount_percent": item.discount_percent,
            "amount": round(item_amount, 2),
            "warehouse": item.warehouse,
        })

    grand_total = subtotal

    so_data = so_in.model_dump(exclude={"items"})
    so_data.update({
        "id": so_id,
        "so_number": so_number,
        "subtotal": round(subtotal, 2),
        "tax_amount": 0.0,
        "shipping_charges": 0.0,
        "grand_total": round(grand_total, 2),
        "paid_amount": 0.0,
        "outstanding_amount": round(grand_total, 2),
        "status": "DRAFT",
    })

    so_repo.create(so_data)
    for item_rec in item_records:
        so_items_repo.create(item_rec)

    created = so_repo.get_by_id(so_id)
    items = so_items_repo.get_all(filters={"so_id": so_id}, limit=100)
    return ApiResponse(
        message="Sales Order created",
        data=SalesOrderResponse(**created, items=[SalesOrderItemResponse(**i) for i in items])
    )


@router.patch("/sales-orders/{so_id}/status", response_model=ApiResponse[SalesOrderResponse], dependencies=[Depends(require_permissions("SALESORDERS_EDIT", "EXPORTINVOICES_CREATE"))])
def update_so_status(so_id: str, update: SalesOrderStatusUpdate, current_user: dict = Depends(get_current_user)):
    existing = so_repo.get_by_id(so_id)
    if not existing:
        raise HTTPException(status_code=404, detail=f"Sales Order {so_id} not found")

    new_st = (update.status or "DRAFT").upper()
    if new_st in ("APPROVED", "CONFIRMED"):
        from .platform import enforce_approval_threshold
        enforce_approval_threshold("sales_order", float(existing.get("grand_total") or 0.0), current_user)
        new_st = "CONFIRMED"

    update_data = {"status": new_st}
    grand_total = float(existing.get("grand_total") or 0.0)

    if new_st == "FULLY_DELIVERED":
        items = so_items_repo.get_all(filters={"so_id": so_id}, limit=100)
        for item in items:
            so_items_repo.update(item["id"], {"delivered_qty": item.get("quantity", 0.0)})
    elif new_st == "PARTIALLY_DELIVERED":
        items = so_items_repo.get_all(filters={"so_id": so_id}, limit=100)
        for item in items:
            if item.get("delivered_qty", 0.0) == 0.0:
                so_items_repo.update(item["id"], {"delivered_qty": round(item.get("quantity", 0.0) * 0.5, 2)})
    elif new_st == "INVOICED":
        items = so_items_repo.get_all(filters={"so_id": so_id}, limit=100)
        for item in items:
            so_items_repo.update(item["id"], {"billed_qty": item.get("quantity", 0.0)})

        # Check if invoice exists, if not auto-create
        existing_invoices = invoice_repo.get_all(filters={"sales_order_id": so_id}, limit=5)
        if not existing_invoices and existing.get("so_number"):
            existing_invoices = invoice_repo.get_all(filters={"so_number": existing.get("so_number")}, limit=5)

        if not existing_invoices:
            ts = int(time.time() * 1000) % 100000
            inv_id = f"INV-{ts}"
            inv_number = f"INV-2026-{ts:05d}"
            today_str = datetime.now().strftime("%Y-%m-%d")
            inv_data = {
                "id": inv_id,
                "invoice_number": inv_number,
                "customer_id": existing.get("customer_id") or "CUST-001",
                "customer_name": existing.get("customer_name") or "Commercial Customer",
                "sales_order_id": so_id,
                "so_number": existing.get("so_number") or "",
                "invoice_date": today_str,
                "due_date": today_str,
                "currency": existing.get("currency") or "USD",
                "exchange_rate": 1.0,
                "payment_terms": existing.get("payment_terms") or "Net 30",
                "remarks": f"Commercial invoice generated for Sales Order {existing.get('so_number')}",
                "subtotal": round(float(existing.get("subtotal") or grand_total), 2),
                "tax_amount": round(float(existing.get("tax_amount") or 0.0), 2),
                "grand_total": round(grand_total, 2),
                "paid_amount": 0.0,
                "outstanding_amount": round(grand_total, 2),
                "status": "SUBMITTED",
            }
            invoice_repo.create(inv_data)
            for idx, it in enumerate(items):
                item_tax = (it.get("quantity", 0) * it.get("rate", 0)) * (it.get("tax_rate", 0) / 100.0)
                invoice_items_repo.create({
                    "id": f"INVI-{ts}-{idx+1}",
                    "invoice_id": inv_id,
                    "item_code": it.get("item_code") or f"ITM-{idx+1}",
                    "item_name": it.get("item_name") or "Item",
                    "description": it.get("description") or "",
                    "quantity": it.get("quantity", 0.0),
                    "rate": it.get("rate", 0.0),
                    "tax_rate": it.get("tax_rate", 0.0),
                    "tax_amount": round(item_tax, 2),
                    "amount": round(it.get("amount", 0.0), 2)
                })
    elif new_st == "PARTIALLY_PAID":
        half = round(grand_total * 0.5, 2)
        update_data["paid_amount"] = half
        update_data["outstanding_amount"] = round(grand_total - half, 2)
        # Synchronize linked invoice
        invoices = invoice_repo.get_all(filters={"sales_order_id": so_id}, limit=5)
        if not invoices and existing.get("so_number"):
            invoices = invoice_repo.get_all(filters={"so_number": existing.get("so_number")}, limit=5)
        for inv in invoices:
            invoice_repo.update(inv["id"], {
                "paid_amount": half,
                "outstanding_amount": round(grand_total - half, 2),
                "status": "PARTIALLY_PAID"
            })
    elif new_st == "PAID":
        update_data["paid_amount"] = grand_total
        update_data["outstanding_amount"] = 0.0
        items = so_items_repo.get_all(filters={"so_id": so_id}, limit=100)
        for item in items:
            so_items_repo.update(item["id"], {
                "delivered_qty": item.get("quantity", 0.0),
                "billed_qty": item.get("quantity", 0.0)
            })
        # Synchronize linked invoice
        invoices = invoice_repo.get_all(filters={"sales_order_id": so_id}, limit=5)
        if not invoices and existing.get("so_number"):
            invoices = invoice_repo.get_all(filters={"so_number": existing.get("so_number")}, limit=5)
        for inv in invoices:
            invoice_repo.update(inv["id"], {
                "paid_amount": grand_total,
                "outstanding_amount": 0.0,
                "status": "PAID"
            })
    elif new_st == "CLOSED":
        if float(existing.get("paid_amount") or 0.0) >= grand_total or existing.get("status") == "PAID":
            update_data["paid_amount"] = grand_total
            update_data["outstanding_amount"] = 0.0
    elif new_st == "DRAFT":
        update_data["paid_amount"] = 0.0
        update_data["outstanding_amount"] = grand_total

    so_repo.update(so_id, update_data)
    updated = so_repo.get_by_id(so_id)
    items = so_items_repo.get_all(filters={"so_id": so_id}, limit=100)
    return ApiResponse(
        message=f"Sales Order status updated to {update.status}",
        data=SalesOrderResponse(**updated, items=[SalesOrderItemResponse(**i) for i in items])
    )


@router.delete("/sales-orders/{so_id}", response_model=ApiResponse, dependencies=[Depends(require_permissions("SALESORDERS_DELETE", "ROLES_EDIT"))])
def delete_sales_order(so_id: str):
    existing = so_repo.get_by_id(so_id)
    if not existing:
        raise HTTPException(status_code=404, detail=f"Sales Order {so_id} not found")
    if existing.get("status") not in ("DRAFT", "CANCELLED"):
        raise HTTPException(status_code=400, detail="Can only delete DRAFT or CANCELLED sales orders")

    from ....core.database import db_manager
    db_manager.execute_write("DELETE FROM sales_order_items WHERE so_id = ?", [so_id])
    so_repo.delete(so_id)
    return ApiResponse(message=f"Sales Order {so_id} deleted")


# ─────────────── Chart of Accounts ───────────────

@router.get("/chart-of-accounts", response_model=ApiResponse[List[AccountResponse]])
def get_chart_of_accounts(
    account_type: Optional[str] = None
):
    filters = {"account_type": account_type} if account_type else None
    accounts = coa_repo.get_all(filters=filters, limit=500)
    return ApiResponse(data=[AccountResponse(**a) for a in accounts])


@router.post("/chart-of-accounts", response_model=ApiResponse[AccountResponse], status_code=201, dependencies=[Depends(require_permissions("ROLES_EDIT", "EXPENSES_ACCOUNT_APPROVE"))])
def create_account(acc_in: AccountCreate):
    ts = int(time.time() * 1000) % 100000
    acc_id = f"ACC-{ts}"
    data = acc_in.model_dump()
    data["id"] = acc_id
    data["balance"] = 0.0
    data["is_frozen"] = False
    coa_repo.create(data)
    created = coa_repo.get_by_id(acc_id)
    return ApiResponse(message="Account created", data=AccountResponse(**created))


# ─────────────── Journal Entries (General Ledger) ───────────────

@router.get("/journal-entries", response_model=ApiResponse[List[JournalEntryResponse]])
def get_journal_entries(
    account_id: Optional[str] = None,
    party_name: Optional[str] = None,
    reference_type: Optional[str] = None
):
    filters = {}
    if account_id:
        filters["account_id"] = account_id
    if party_name:
        filters["party_name"] = party_name
    if reference_type:
        filters["reference_type"] = reference_type
    entries = journal_repo.get_all(filters=filters if filters else None, limit=500)
    return ApiResponse(data=[JournalEntryResponse(**e) for e in entries])


@router.post("/journal-entries", response_model=ApiResponse[JournalEntryResponse], status_code=201, dependencies=[Depends(require_permissions("EXPENSES_ACCOUNT_APPROVE", "ROLES_EDIT"))])
def create_journal_entry(entry_in: JournalEntryCreate):
    debit = round(float(entry_in.debit or 0.0), 2)
    credit = round(float(entry_in.credit or 0.0), 2)
    if debit < 0 or credit < 0:
        raise HTTPException(status_code=400, detail="Debit and credit amounts must be non-negative.")
    if debit == 0 and credit == 0:
        raise HTTPException(status_code=400, detail="Journal line must have a non-zero debit or credit amount.")
    if debit > 0 and credit > 0:
        raise HTTPException(status_code=400, detail="A single journal line cannot carry both debit and credit.")

    from .enterprise import get_period_lock_date
    lock_date = get_period_lock_date()
    if lock_date and str(entry_in.entry_date)[:10] <= lock_date:
        raise HTTPException(status_code=400, detail=f"Fiscal period is locked through {lock_date}. Cannot post on {entry_in.entry_date}.")

    import uuid
    entry_id = f"JE-{uuid.uuid4().hex[:8].upper()}"
    entry_number = f"JE-{datetime.now().year}-{uuid.uuid4().hex[:6].upper()}"
    data = entry_in.model_dump()
    data.update({
        "id": entry_id,
        "entry_number": entry_number,
        "debit": debit,
        "credit": credit,
    })
    with db_manager.transaction():
        journal_repo.create(data)
        account = coa_repo.get_by_id(entry_in.account_id)
        if account:
            new_balance = float(account.get("balance") or 0.0) + debit - credit
            coa_repo.update(entry_in.account_id, {"balance": round(new_balance, 2)})

    created = journal_repo.get_by_id(entry_id)
    return ApiResponse(message="Journal Entry created", data=JournalEntryResponse(**created))


@router.post("/journal-entries/batch", response_model=ApiResponse[List[JournalEntryResponse]], status_code=201, dependencies=[Depends(require_permissions("EXPENSES_ACCOUNT_APPROVE", "ROLES_EDIT"))])
def create_balanced_journal_batch(lines: List[JournalEntryCreate]):
    """Strict double-entry batch posting: total debits MUST equal total credits."""
    if not lines or len(lines) < 2:
        raise HTTPException(status_code=400, detail="Double-entry batch requires at least 2 journal lines.")

    total_debit = 0.0
    total_credit = 0.0
    for idx, line in enumerate(lines, start=1):
        d = round(float(line.debit or 0.0), 2)
        c = round(float(line.credit or 0.0), 2)
        if d < 0 or c < 0 or (d == 0 and c == 0) or (d > 0 and c > 0):
            raise HTTPException(status_code=400, detail=f"Invalid debit/credit on line {idx}.")
        total_debit += d
        total_credit += c

    if abs(round(total_debit - total_credit, 2)) > 0.009:
        raise HTTPException(
            status_code=400,
            detail=f"Unbalanced journal entry: Total Debit ({total_debit:.2f}) != Total Credit ({total_credit:.2f}).",
        )

    from .enterprise import get_period_lock_date
    lock_date = get_period_lock_date()
    if lock_date:
        for line in lines:
            if str(line.entry_date)[:10] <= lock_date:
                raise HTTPException(status_code=400, detail=f"Fiscal period locked through {lock_date}. Cannot post on {line.entry_date}.")

    import uuid
    batch_tag = uuid.uuid4().hex[:6].upper()
    created_ids: List[str] = []
    with db_manager.transaction():
        for idx, line in enumerate(lines, start=1):
            d = round(float(line.debit or 0.0), 2)
            c = round(float(line.credit or 0.0), 2)
            eid = f"JE-{batch_tag}-{idx}"
            eno = f"JE-{datetime.now().year}-{batch_tag}-{idx}"
            rec = line.model_dump()
            rec.update({"id": eid, "entry_number": eno, "debit": d, "credit": c})
            journal_repo.create(rec)
            created_ids.append(eid)
            account = coa_repo.get_by_id(line.account_id)
            if account:
                new_balance = float(account.get("balance") or 0.0) + d - c
                coa_repo.update(line.account_id, {"balance": round(new_balance, 2)})

    out = [JournalEntryResponse(**journal_repo.get_by_id(eid)) for eid in created_ids]
    return ApiResponse(message=f"Balanced double-entry batch posted ({total_debit:.2f})", data=out)


@router.post("/journal-entries/{entry_id}/reverse", response_model=ApiResponse[JournalEntryResponse], status_code=201, dependencies=[Depends(require_permissions("EXPENSES_ACCOUNT_APPROVE", "ROLES_EDIT"))])
def reverse_journal_entry(entry_id: str):
    """Creates an immutable reversal journal entry instead of deleting posted history."""
    orig = journal_repo.get_by_id(entry_id)
    if not orig:
        raise HTTPException(status_code=404, detail="Journal entry not found")
    import uuid
    rev_id = f"JE-REV-{uuid.uuid4().hex[:6].upper()}"
    rev_no = f"JE-REV-{datetime.now().year}-{uuid.uuid4().hex[:5].upper()}"
    rev_debit = round(float(orig.get("credit") or 0.0), 2)
    rev_credit = round(float(orig.get("debit") or 0.0), 2)
    rev_data = {
        "id": rev_id,
        "entry_number": rev_no,
        "entry_date": datetime.now().strftime("%Y-%m-%d"),
        "account_id": orig["account_id"],
        "account_name": orig["account_name"],
        "debit": rev_debit,
        "credit": rev_credit,
        "party_type": orig.get("party_type"),
        "party_name": orig.get("party_name"),
        "reference_type": "REVERSAL",
        "reference_id": orig.get("entry_number") or entry_id,
        "narration": f"Reversal of {orig.get('entry_number') or entry_id}",
    }
    with db_manager.transaction():
        journal_repo.create(rev_data)
        account = coa_repo.get_by_id(orig["account_id"])
        if account:
            new_balance = float(account.get("balance") or 0.0) + rev_debit - rev_credit
            coa_repo.update(orig["account_id"], {"balance": round(new_balance, 2)})

    return ApiResponse(message="Reversal entry posted", data=JournalEntryResponse(**journal_repo.get_by_id(rev_id)))


# ─────────────── Sales Invoices ───────────────

@router.get("/invoices", response_model=ApiResponse[List[SalesInvoiceResponse]])
def get_invoices(
    status: Optional[str] = None,
    customer_id: Optional[str] = None
):
    filters = {}
    if status:
        filters["status"] = status
    if customer_id:
        filters["customer_id"] = customer_id
    invoices = invoice_repo.get_all(filters=filters if filters else None, limit=200)

    result = []
    for inv in invoices:
        items = invoice_items_repo.get_all(filters={"invoice_id": inv["id"]}, limit=100)
        result.append(SalesInvoiceResponse(**inv, items=[InvoiceItemResponse(**i) for i in items]))
    return ApiResponse(data=result)


@router.post("/invoices", response_model=ApiResponse[SalesInvoiceResponse], status_code=201, dependencies=[Depends(require_permissions("EXPORTINVOICES_CREATE", "SALESORDERS_EDIT"))])
def create_invoice(inv_in: SalesInvoiceCreate):
    from .studio import get_next_document_number
    ts = int(time.time() * 1000) % 100000
    inv_id = f"INV-{ts}"
    inv_number = get_next_document_number("INV")

    subtotal = 0.0
    total_tax = 0.0
    item_records = []
    for idx, item in enumerate(inv_in.items):
        line_amount = item.quantity * item.rate
        line_tax = line_amount * (item.tax_rate / 100)
        subtotal += line_amount
        total_tax += line_tax
        item_id = f"INVI-{ts}-{idx + 1}"
        item_records.append({
            "id": item_id,
            "invoice_id": inv_id,
            "item_code": item.item_code,
            "item_name": item.item_name,
            "description": item.description,
            "quantity": item.quantity,
            "rate": item.rate,
            "tax_rate": item.tax_rate,
            "tax_amount": round(line_tax, 2),
            "amount": round(line_amount + line_tax, 2),
        })

    grand_total = subtotal + total_tax

    inv_data = inv_in.model_dump(exclude={"items"})
    inv_data.update({
        "id": inv_id,
        "invoice_number": inv_number,
        "subtotal": round(subtotal, 2),
        "tax_amount": round(total_tax, 2),
        "grand_total": round(grand_total, 2),
        "paid_amount": 0.0,
        "outstanding_amount": round(grand_total, 2),
        "status": "SUBMITTED",
    })

    invoice_repo.create(inv_data)
    for item_rec in item_records:
        invoice_items_repo.create(item_rec)

    # Update Sales Order status to INVOICED if linked
    if inv_in.sales_order_id:
        so = so_repo.get_by_id(inv_in.sales_order_id)
        if so and so.get("status") in ("CONFIRMED", "FULLY_DELIVERED"):
            so_repo.update(inv_in.sales_order_id, {"status": "INVOICED"})

    created = invoice_repo.get_by_id(inv_id)
    items = invoice_items_repo.get_all(filters={"invoice_id": inv_id}, limit=100)
    return ApiResponse(
        message="Sales Invoice created",
        data=SalesInvoiceResponse(**created, items=[InvoiceItemResponse(**i) for i in items])
    )


# ─────────────── Payment Entries ───────────────

@router.get("/payments", response_model=ApiResponse[List[PaymentEntryResponse]])
def get_payments(
    payment_type: Optional[str] = None,
    party_type: Optional[str] = None
):
    filters = {}
    if payment_type:
        filters["payment_type"] = payment_type
    if party_type:
        filters["party_type"] = party_type
    payments = payment_repo.get_all(filters=filters if filters else None, limit=200)
    return ApiResponse(data=[PaymentEntryResponse(**p) for p in payments])


@router.post("/payments", response_model=ApiResponse[PaymentEntryResponse], status_code=201, dependencies=[Depends(require_permissions("EXPENSES_CREATE", "EXPENSES_ACCOUNT_APPROVE", "EXPORTPOADVANCEPAYMENTS_PAYMENT_CREATE"))])
def create_payment(pay_in: PaymentEntryCreate):
    ts = int(time.time() * 1000) % 100000
    pay_id = f"PAY-{ts}"
    pay_number = f"PAY-2026-{ts:05d}"

    data = pay_in.model_dump()
    data.update({
        "id": pay_id,
        "payment_number": pay_number,
        "status": "SUBMITTED",
    })

    payment_repo.create(data)

    # If allocated to an invoice, update the invoice's paid/outstanding amounts
    if pay_in.allocated_to_invoice:
        inv = invoice_repo.get_by_id(pay_in.allocated_to_invoice)
        if inv:
            new_paid = inv.get("paid_amount", 0) + pay_in.paid_amount
            new_outstanding = inv.get("grand_total", 0) - new_paid
            inv_status = "PAID" if new_outstanding <= 0 else "PARTIALLY_PAID"
            invoice_repo.update(pay_in.allocated_to_invoice, {
                "paid_amount": round(new_paid, 2),
                "outstanding_amount": round(max(new_outstanding, 0), 2),
                "status": inv_status,
            })

            # Also update the linked Sales Order if fully paid
            if inv_status == "PAID" and inv.get("sales_order_id"):
                so_repo.update(inv["sales_order_id"], {
                    "paid_amount": round(new_paid, 2),
                    "outstanding_amount": round(max(new_outstanding, 0), 2),
                    "status": "PAID",
                })

    created = payment_repo.get_by_id(pay_id)
    return ApiResponse(message="Payment recorded", data=PaymentEntryResponse(**created))


# ─────────────── Finance Dashboard ───────────────

@router.get("/summary", response_model=ApiResponse[FinanceSummary])
def get_finance_summary():
    base_curr = get_base_currency()
    all_sos = so_repo.get_all(limit=500)
    all_invoices = invoice_repo.get_all(limit=500)
    all_payments = payment_repo.get_all(filters={"payment_type": "RECEIVE"}, limit=500)

    active_sos = [so for so in all_sos if so.get("status") not in ("DRAFT", "CANCELLED")]
    open_invoices = [inv for inv in all_invoices if inv.get("status") not in ("PAID", "CANCELLED")]
    total_revenue, _ = aggregate_money(active_sos, "grand_total", "currency", base_curr)
    total_receivable, _ = aggregate_money(open_invoices, "outstanding_amount", "currency", base_curr)
    total_invoices = len(all_invoices)
    overdue_invoices = sum(1 for inv in all_invoices if inv.get("status") == "OVERDUE")
    payments_received, _ = aggregate_money(all_payments, "paid_amount", "currency", base_curr)

    # SO by status
    so_by_status = {}
    for so in all_sos:
        s = so.get("status", "DRAFT")
        so_by_status[s] = so_by_status.get(s, 0) + 1

    # Recent invoices
    recent_inv = sorted(all_invoices, key=lambda x: x.get("created_at", ""), reverse=True)[:5]
    recent_invoices = [SalesInvoiceResponse(**inv, items=[]) for inv in recent_inv]

    # AR Aging (simplified)
    ar_aging = {
        "current": sum(inv.get("outstanding_amount", 0) for inv in all_invoices if inv.get("status") == "SUBMITTED"),
        "30_days": 0,
        "60_days": 0,
        "90_plus": 0,
    }

    return ApiResponse(data=FinanceSummary(
        total_revenue=round(total_revenue, 2),
        total_receivable=round(total_receivable, 2),
        total_payable=0.0,  # V1: AP not yet implemented
        total_sales_orders=len(all_sos),
        total_invoices=total_invoices,
        overdue_invoices=overdue_invoices,
        payments_received=round(payments_received, 2),
        so_by_status=so_by_status,
        recent_invoices=recent_invoices,
        ar_aging=ar_aging,
    ))


# ─────────────── Debit / Credit Notes (Live System Reverse Engineered) ───────────────

@router.get("/notes", response_model=ApiResponse[List[dict]])
def get_debit_credit_notes(
    note_type: Optional[str] = Query(None, alias="type"),
    party_type: Optional[str] = Query(None),
    search: Optional[str] = Query(None)
):
    from ....core.database import db_manager
    sql = "SELECT * FROM debit_credit_notes WHERE 1=1"
    params = []
    
    if note_type and note_type != "ALL":
        sql += " AND note_type = ?"
        params.append(note_type)
    if party_type and party_type != "ALL":
        sql += " AND party_type = ?"
        params.append(party_type)
    if search and isinstance(search, str) and search.strip():
        sql += " AND (note_no ILIKE ? OR party_name ILIKE ? OR invoice_ref ILIKE ?)"
        s = f"%{search.strip()}%"
        params.extend([s, s, s])
        
    sql += " ORDER BY date DESC"
    notes = db_manager.execute_query(sql, params)
    return ApiResponse(data=notes, message="Debit/Credit notes fetched successfully")

@router.post("/notes", response_model=ApiResponse[dict], status_code=201, dependencies=[Depends(require_permissions("EXPORTPURCHASEORDERS_CREDITNOTE_CREATE", "EXPENSES_ACCOUNT_APPROVE", "ROLES_EDIT"))])
def create_debit_credit_note(payload: dict):
    from ....core.database import db_manager
    import uuid
    new_id = f"NOTE-{uuid.uuid4().hex[:6].upper()}"
    sql = """
    INSERT INTO debit_credit_notes (id, note_no, note_type, date, party_type, party_name, invoice_ref, amount, currency, reason, payment_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """
    db_manager.execute_write(
        sql,
        [
            new_id,
            payload.get("note_no", f"NOTE-{int(time.time())%100000}"),
            payload.get("note_type", "DEBIT_NOTE"),
            payload.get("date", datetime.now().strftime("%Y-%m-%d")),
            payload.get("party_type", "BUYER"),
            payload.get("party_name", ""),
            payload.get("invoice_ref", ""),
            float(payload.get("amount", 0.0)),
            payload.get("currency", "USD"),
            payload.get("reason", ""),
            payload.get("payment_status", "UNSETTLED")
        ]
    )
    row = db_manager.execute_one("SELECT * FROM debit_credit_notes WHERE id = ?", [new_id])
    return ApiResponse(data=row, message="Note created successfully")

@router.get("/buyer-aging", response_model=ApiResponse[dict])
def get_buyer_aging_report():
    from datetime import date, datetime as _dt
    from ....core.currency import get_base_currency, get_latest_rates_map

    base_curr = get_base_currency()
    rates_map = get_latest_rates_map(base_curr)

    def _to_base(val: float, curr: str) -> float:
        c = (curr or base_curr).upper()
        if c == base_curr:
            return val
        r = rates_map.get(c)
        return (val / r) if r and r > 0 else val

    invoices = db_manager.execute_query(
        """
        SELECT COALESCE(NULLIF(customer_name, ''), 'Unknown Customer') AS customer,
               COALESCE(currency, 'USD') AS currency,
               COALESCE(exchange_rate, 1.0) AS exchange_rate,
               COALESCE(invoice_date, '') AS invoice_date,
               COALESCE(due_date, '') AS due_date,
               COALESCE(outstanding_amount, grand_total - COALESCE(paid_amount, 0.0), 0.0) AS outstanding,
               UPPER(COALESCE(status, 'UNPAID')) AS status
        FROM sales_invoices
        WHERE UPPER(COALESCE(status, 'UNPAID')) NOT IN ('PAID', 'CANCELLED', 'VOID')
          AND COALESCE(outstanding_amount, grand_total - COALESCE(paid_amount, 0.0), 0.0) > 0
        """
    )

    today = date.today()
    grouped: dict = {}
    by_currency: dict = {}
    customer_currencies: dict = {}

    def _parse_date(val):
        if not val:
            return None
        s = str(val).strip()[:10]
        for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y"):
            try:
                return _dt.strptime(s, fmt).date()
            except ValueError:
                continue
        return None

    for inv in invoices:
        cust = inv["customer"]
        curr = str(inv.get("currency") or "USD").upper()
        raw_amt = float(inv.get("outstanding") or 0.0)
        amt = _to_base(raw_amt, curr)
        by_currency[curr] = round(by_currency.get(curr, 0.0) + raw_amt, 2)
        customer_currencies.setdefault(cust, set()).add(curr)

        due = _parse_date(inv.get("due_date")) or _parse_date(inv.get("invoice_date")) or today
        age_days = max(0, (today - due).days)

        row = grouped.setdefault(
            cust,
            {
                "customer": cust,
                "currency": base_curr,
                "current_usd": 0.0,
                "days_30": 0.0,
                "days_60": 0.0,
                "days_90_plus": 0.0,
                "total": 0.0,
            },
        )
        if age_days <= 30:
            row["current_usd"] = round(row["current_usd"] + amt, 2)
        elif age_days <= 60:
            row["days_30"] = round(row["days_30"] + amt, 2)
        elif age_days <= 90:
            row["days_60"] = round(row["days_60"] + amt, 2)
        else:
            row["days_90_plus"] = round(row["days_90_plus"] + amt, 2)
        row["total"] = round(row["total"] + amt, 2)

    for cust, row in grouped.items():
        row["source_currencies"] = sorted(customer_currencies.get(cust, set()))

    customers = sorted(grouped.values(), key=lambda x: x["total"], reverse=True)
    return ApiResponse(
        data={
            "currency": base_curr,
            "breakdown": customers,
            "byCurrency": by_currency,
            "summary": {
                "totalCurrent": round(sum(c["current_usd"] for c in customers), 2),
                "total30Days": round(sum(c["days_30"] for c in customers), 2),
                "total60Days": round(sum(c["days_60"] for c in customers), 2),
                "total90Plus": round(sum(c["days_90_plus"] for c in customers), 2),
                "grandTotal": round(sum(c["total"] for c in customers), 2),
            },
        },
        message="Buyer Aging Report calculated from live invoices (converted to base currency)",
    )
