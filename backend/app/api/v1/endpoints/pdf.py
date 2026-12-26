import hashlib
import io
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import StreamingResponse
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    Image as RLImage,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from ....core.database import db_manager
from .studio import UPLOAD_DIR, get_studio_settings

router = APIRouter(prefix="/pdf", tags=["PDF Document Generator"])


def _safe_hex(val: Optional[str], fallback: str = "#0284c7"):
    if val and isinstance(val, str) and val.startswith("#") and len(val) in (4, 7):
        try:
            return colors.HexColor(val)
        except Exception:
            pass
    return colors.HexColor(fallback)


def _fmt_money(amount: Any, currency: str = "USD") -> str:
    val = float(amount or 0.0)
    cc = (currency or "USD").upper()
    decimals = 0 if cc in ("VND", "JPY", "KRW") else 2
    sym_map = {"USD": "$", "INR": "Rs. ", "EUR": "EUR ", "GBP": "GBP ", "VND": "VND ", "AED": "AED "}
    sym = sym_map.get(cc, f"{cc} ")
    return f"{sym}{val:,.{decimals}f}"


def _fmt_date(val: Any, date_format: str = "YYYY-MM-DD") -> str:
    if not val:
        return "—"
    s = str(val).strip()[:10]
    try:
        dt = datetime.strptime(s, "%Y-%m-%d")
        if date_format == "DD-MM-YYYY":
            return dt.strftime("%d-%m-%Y")
        if date_format == "MM/DD/YYYY":
            return dt.strftime("%m/%d/%Y")
        return dt.strftime("%Y-%m-%d")
    except Exception:
        return s


def _resolve_logo_path(logo_url: str) -> Optional[Path]:
    if not logo_url or "/studio/files/" not in logo_url:
        return None
    fname = logo_url.split("/studio/files/", 1)[1].split("?", 1)[0]
    p = (UPLOAD_DIR / fname).resolve()
    if p.exists() and str(p).startswith(str(UPLOAD_DIR.resolve())):
        return p
    return None


def _build_pdf_bytes(
    title: str,
    doc_no: str,
    doc_date: str,
    meta_pairs: List[Tuple[str, str]],
    table_headers: List[str],
    table_rows: List[List[str]],
    totals: Optional[List[Tuple[str, str]]] = None,
    terms_text: str = "",
    subtitle: str = "",
    bank_info: Optional[str] = None,
    col_widths: Optional[List[float]] = None,
    extra_sections: Optional[List[Tuple[str, List[str]]]] = None,
) -> Tuple[bytes, str]:
    settings = get_studio_settings()
    pdf_cfg = settings.get("pdf_layout") or {}
    show_bank = bool(pdf_cfg.get("show_bank_details", True))
    show_terms = bool(pdf_cfg.get("show_terms", True))
    show_stamp = bool(pdf_cfg.get("show_stamp", True))
    show_sig = bool(pdf_cfg.get("show_signature", True))
    show_footer_meta = bool(pdf_cfg.get("show_footer_meta", True))
    if not show_bank:
        bank_info = None
    if not show_terms:
        terms_text = ""
    primary = _safe_hex(settings.get("primary_color"), "#0284c7")
    dark = colors.HexColor("#0f172a")
    muted = colors.HexColor("#64748b")
    light_bg = colors.HexColor("#f8fafc")
    border_c = colors.HexColor("#cbd5e1")

    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=14 * mm,
        rightMargin=14 * mm,
        topMargin=14 * mm,
        bottomMargin=16 * mm,
        title=f"{title} - {doc_no}",
        author=settings.get("company_name", "ERP"),
    )
    styles = getSampleStyleSheet()
    s_company = ParagraphStyle("Comp", parent=styles["Heading1"], fontSize=14, textColor=primary, spaceAfter=2, leading=16)
    s_title = ParagraphStyle("DocTitle", parent=styles["Heading1"], fontSize=15, textColor=dark, alignment=2, spaceAfter=2)
    s_small = ParagraphStyle("Small", parent=styles["Normal"], fontSize=8, textColor=muted, leading=10.5)
    s_norm = ParagraphStyle("Norm", parent=styles["Normal"], fontSize=8.5, textColor=dark, leading=11.5)
    s_bold = ParagraphStyle("Bold", parent=styles["Normal"], fontSize=8.5, textColor=dark, fontName="Helvetica-Bold", leading=11.5)
    s_th = ParagraphStyle("TH", parent=styles["Normal"], fontSize=7.5, textColor=colors.white, fontName="Helvetica-Bold", leading=9.5)
    s_td = ParagraphStyle("TD", parent=styles["Normal"], fontSize=7.8, textColor=dark, leading=10)

    story: List[Any] = []

    # Header block: Company info (with optional uploaded logo) | Document title & number
    logo_path = _resolve_logo_path(settings.get("logo_url", "")) if bool(pdf_cfg.get("show_logo", True)) else None
    left_parts: List[Any] = []
    if logo_path:
        try:
            left_parts.append(RLImage(str(logo_path), width=28 * mm, height=12 * mm, kind="proportional"))
            left_parts.append(Spacer(1, 2))
        except Exception:
            pass
    left_parts.append(Paragraph(str(settings.get("company_name") or "Your Company Name"), s_company))
    left_parts.append(Paragraph(str(settings.get("tagline") or ""), s_small))
    left_parts.append(Paragraph(str(settings.get("address") or ""), s_small))
    contact_line = " | ".join(filter(None, [settings.get("phone"), settings.get("email"), settings.get("website")]))
    if contact_line:
        left_parts.append(Paragraph(contact_line, s_small))
    if settings.get("tax_id"):
        left_parts.append(Paragraph(f"{settings.get('tax_label', 'Tax ID')}: {settings.get('tax_id')}", s_small))

    date_fmt = settings.get("date_format") or "YYYY-MM-DD"
    doc_date = _fmt_date(doc_date, date_fmt)
    right_parts = [
        Paragraph(title.upper(), s_title),
        Paragraph(f"<b>Ref No:</b> {doc_no}", ParagraphStyle("R1", parent=s_norm, alignment=2)),
        Paragraph(f"<b>Date:</b> {doc_date}", ParagraphStyle("R2", parent=s_norm, alignment=2)),
    ]
    if subtitle:
        right_parts.append(Paragraph(subtitle, ParagraphStyle("R3", parent=s_small, alignment=2)))

    header_tbl = Table([[left_parts, right_parts]], colWidths=[112 * mm, 70 * mm])
    header_tbl.setStyle(
        TableStyle([
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LINEBELOW", (0, 0), (-1, 0), 2, primary),
            ("BOTTOMPADDING", (0, 0), (-1, 0), 8),
        ])
    )
    story.append(header_tbl)
    story.append(Spacer(1, 8))

    # Meta pairs grid (2 columns of label/value pairs)
    if meta_pairs:
        meta_rows = []
        for i in range(0, len(meta_pairs), 2):
            k1, v1 = meta_pairs[i]
            left = Paragraph(f"<b>{k1}:</b> {v1 or '—'}", s_norm)
            if i + 1 < len(meta_pairs):
                k2, v2 = meta_pairs[i + 1]
                right = Paragraph(f"<b>{k2}:</b> {v2 or '—'}", s_norm)
            else:
                right = Paragraph("", s_norm)
            meta_rows.append([left, right])
        meta_tbl = Table(meta_rows, colWidths=[91 * mm, 91 * mm])
        meta_tbl.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, -1), light_bg),
                ("BOX", (0, 0), (-1, -1), 0.5, border_c),
                ("INNERGRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#e2e8f0")),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ])
        )
        story.append(meta_tbl)
        story.append(Spacer(1, 8))

    # Main data table (repeats header row across multiple pages automatically)
    if table_headers:
        data = [[Paragraph(str(h), s_th) for h in table_headers]]
        for r in table_rows:
            data.append([Paragraph(str(c if c is not None else "—"), s_td) for c in r])
        if len(data) == 1:
            data.append([Paragraph("No line items recorded.", s_small)] + [""] * (len(table_headers) - 1))
        total_w = 182 * mm
        cw = col_widths if col_widths and len(col_widths) == len(table_headers) else [total_w / len(table_headers)] * len(table_headers)
        tbl = Table(data, colWidths=cw, repeatRows=1)
        tbl.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), primary),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, light_bg]),
                ("GRID", (0, 0), (-1, -1), 0.35, border_c),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ])
        )
        story.append(tbl)
        story.append(Spacer(1, 8))

    # Totals summary
    if totals:
        t_rows = []
        for idx, (label, val) in enumerate(totals):
            is_last = idx == len(totals) - 1
            lbl_style = s_bold if is_last else s_norm
            val_style = ParagraphStyle("TV", parent=lbl_style, alignment=2)
            t_rows.append([Paragraph(label, lbl_style), Paragraph(val, val_style)])
        tot_tbl = Table([[Paragraph(bank_info or "", s_small), Table(t_rows, colWidths=[45 * mm, 37 * mm])]], colWidths=[100 * mm, 82 * mm])
        tot_tbl.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP")]))
        story.append(tot_tbl)
        story.append(Spacer(1, 8))
    elif bank_info:
        story.append(Paragraph(f"<b>Bank Details:</b> {bank_info}", s_small))
        story.append(Spacer(1, 6))

    # Extra narrative sections (e.g., HR letter paragraphs)
    if extra_sections:
        for heading, paras in extra_sections:
            if heading:
                story.append(Paragraph(heading, s_bold))
                story.append(Spacer(1, 2))
            for p_text in paras:
                story.append(Paragraph(p_text, s_norm))
                story.append(Spacer(1, 4))

    # Terms & Conditions
    if terms_text:
        story.append(Spacer(1, 6))
        story.append(Paragraph("<b>Terms & Conditions</b>", s_bold))
        for line in terms_text.splitlines():
            if line.strip():
                story.append(Paragraph(line.strip(), s_small))

    # Signatory + Company Stamp area
    story.append(Spacer(1, 14))
    sig_img_path = _resolve_logo_path(settings.get("signature_url", "")) if show_sig else None
    stamp_img_path = _resolve_logo_path(settings.get("stamp_url", "")) if show_stamp else None
    sig_cell: List[Any] = []
    if sig_img_path or stamp_img_path:
        img_row = []
        if stamp_img_path:
            try:
                img_row.append(RLImage(str(stamp_img_path), width=20 * mm, height=20 * mm, kind="proportional"))
            except Exception:
                pass
        if sig_img_path:
            try:
                img_row.append(RLImage(str(sig_img_path), width=32 * mm, height=11 * mm, kind="proportional"))
            except Exception:
                pass
        if img_row:
            sig_cell.append(Table([img_row], colWidths=[26 * mm] * len(img_row)))
    sig_cell.append(Paragraph("______________________________", s_small))
    sig_cell.append(Paragraph(f"<b>{settings.get('signatory_name', 'Authorized Signatory')}</b>", s_norm))
    sig_cell.append(Paragraph(str(settings.get("signatory_title", "")), s_small))
    sig_tbl = Table([[Paragraph(str(settings.get("footer_note") or ""), s_small), sig_cell]], colWidths=[112 * mm, 70 * mm])
    sig_tbl.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "BOTTOM")]))
    story.append(sig_tbl)

    def _on_page(canvas, _doc):
        if not show_footer_meta:
            return
        canvas.saveState()
        canvas.setFont("Helvetica", 7)
        canvas.setFillColor(muted)
        canvas.drawString(14 * mm, 9 * mm, f"{settings.get('company_name', 'ERP')}  |  {doc_no}  |  Generated {datetime.utcnow().strftime('%Y-%m-%d %H:%M UTC')}")
        canvas.drawRightString(A4[0] - 14 * mm, 9 * mm, f"Page {canvas.getPageNumber()}")
        canvas.restoreState()

    doc.build(story, onFirstPage=_on_page, onLaterPages=_on_page)
    pdf_bytes = buf.getvalue()
    sha = hashlib.sha256(pdf_bytes).hexdigest()
    return pdf_bytes, sha


def _pdf_response(pdf_bytes: bytes, sha: str, filename: str) -> StreamingResponse:
    safe_name = "".join(c if c.isalnum() or c in "-_." else "_" for c in filename)
    return StreamingResponse(
        io.BytesIO(pdf_bytes),
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{safe_name}"',
            "X-Document-SHA256": sha,
        },
    )


@router.get("/proforma-invoice/{pi_id}")
def download_pi_pdf(pi_id: str):
    pi = db_manager.execute_one("SELECT * FROM proforma_invoices WHERE id = ? OR pi_no = ?", [pi_id, pi_id])
    if not pi:
        raise HTTPException(status_code=404, detail="Proforma Invoice not found")
    items = db_manager.execute_query("SELECT * FROM proforma_invoice_items WHERE pi_id = ?", [pi["id"]])
    settings = get_studio_settings()
    curr = pi.get("currency") or "USD"
    rows = [
        [
            it.get("product_name", ""),
            str(it.get("quantity", 0)),
            it.get("unit", ""),
            _fmt_money(it.get("rate_usd", 0), curr),
            _fmt_money(it.get("amount_usd", 0), curr),
        ]
        for it in items
    ]
    bank_info = f"<b>Bank:</b> {pi.get('bank_name') or '—'} | <b>Account:</b> {pi.get('bank_account_no') or '—'}"
    totals = [
        ("Grand Total", _fmt_money(pi.get("grand_total_usd", 0), curr)),
        ("Advance", _fmt_money(pi.get("advance_amount", 0), curr)),
        ("Balance Due", _fmt_money(pi.get("to_be_paid", pi.get("grand_total_usd", 0)), curr)),
    ]
    if pi.get("grand_total_vnd"):
        totals.append((f"VND Equiv (@{pi.get('exchange_rate', 1)})", _fmt_money(pi.get("grand_total_vnd"), "VND")))

    pdf_bytes, sha = _build_pdf_bytes(
        title="Proforma Invoice",
        doc_no=pi.get("pi_no") or pi["id"],
        doc_date=str(pi.get("date") or datetime.now().date()),
        subtitle=f"Status: {pi.get('status', 'DRAFT')}",
        meta_pairs=[
            ("Buyer", pi.get("buyer_name", "")),
            ("Incoterms", pi.get("terms", "")),
            ("Port of Loading", pi.get("port_of_loading", "")),
            ("Port of Discharge", pi.get("port_of_discharge", "")),
            ("Country of Origin", pi.get("country_origin", "")),
            ("Final Destination", pi.get("final_destination", "")),
            ("Payment Terms", pi.get("payment_terms", "")),
            ("Tolerance", pi.get("tolerance_percent", "")),
        ],
        table_headers=["Product / Description", "Qty", "Unit", f"Rate ({curr})", f"Amount ({curr})"],
        table_rows=rows,
        col_widths=[78 * mm, 22 * mm, 20 * mm, 30 * mm, 32 * mm],
        totals=totals,
        bank_info=bank_info,
        terms_text=settings.get("terms_pi", ""),
    )
    return _pdf_response(pdf_bytes, sha, f"PI_{pi.get('pi_no') or pi['id']}.pdf")


@router.get("/purchase-order/{po_id}")
def download_po_pdf(po_id: str):
    po = db_manager.execute_one("SELECT * FROM purchase_orders WHERE id = ? OR po_number = ?", [po_id, po_id])
    if not po:
        raise HTTPException(status_code=404, detail="Purchase Order not found")
    items = db_manager.execute_query("SELECT * FROM purchase_order_items WHERE po_id = ?", [po["id"]])
    settings = get_studio_settings()
    curr = po.get("currency") or "USD"
    rows = [
        [it.get("item_name", ""), str(it.get("quantity", 0)), it.get("uom", ""), _fmt_money(it.get("rate", 0), curr), _fmt_money(it.get("amount", 0), curr)]
        for it in items
    ]
    pdf_bytes, sha = _build_pdf_bytes(
        title="Purchase Order",
        doc_no=po.get("po_number") or po["id"],
        doc_date=str(po.get("order_date") or datetime.now().date()),
        subtitle=f"Status: {po.get('status', 'DRAFT')}",
        meta_pairs=[
            ("Supplier", po.get("supplier_name", "")),
            ("Currency / FX", f"{curr} @ {po.get('exchange_rate', 1.0)}"),
            ("Delivery Date", str(po.get("delivery_date") or "")),
            ("Incoterms", po.get("incoterms", "")),
            ("Payment Terms", po.get("payment_terms", "")),
            ("Warehouse", po.get("warehouse", "")),
        ],
        table_headers=["Item", "Qty", "UOM", f"Rate ({curr})", f"Amount ({curr})"],
        table_rows=rows,
        col_widths=[78 * mm, 22 * mm, 20 * mm, 30 * mm, 32 * mm],
        totals=[
            ("Subtotal", _fmt_money(po.get("subtotal", po.get("grand_total", 0)), curr)),
            ("Tax", _fmt_money(po.get("tax_amount", 0), curr)),
            ("Shipping", _fmt_money(po.get("shipping_charges", 0), curr)),
            ("Grand Total", _fmt_money(po.get("grand_total", 0), curr)),
        ],
        terms_text=settings.get("terms_po", ""),
    )
    return _pdf_response(pdf_bytes, sha, f"PO_{po.get('po_number') or po['id']}.pdf")


@router.get("/grn/{grn_id}")
def download_grn_pdf(grn_id: str):
    grn = db_manager.execute_one("SELECT * FROM goods_receipt_notes WHERE id = ? OR grn_number = ?", [grn_id, grn_id])
    if not grn:
        raise HTTPException(status_code=404, detail="GRN not found")
    items = db_manager.execute_query("SELECT * FROM grn_items WHERE grn_id = ?", [grn["id"]])
    rows = [
        [it.get("item_name", ""), str(it.get("ordered_qty", 0)), str(it.get("received_qty", 0)), str(it.get("accepted_qty", 0)), str(it.get("rejected_qty", 0))]
        for it in items
    ]
    pdf_bytes, sha = _build_pdf_bytes(
        title="Goods Receipt Note",
        doc_no=grn.get("grn_number") or grn["id"],
        doc_date=str(grn.get("receipt_date") or datetime.now().date()),
        subtitle=f"QC Status: {grn.get('qc_status', 'PENDING')}",
        meta_pairs=[
            ("PO Reference", grn.get("po_number", "")),
            ("Supplier", grn.get("supplier_name", "")),
            ("Received By", grn.get("received_by", "")),
            ("Warehouse", grn.get("warehouse", "")),
        ],
        table_headers=["Item", "Ordered", "Received", "Accepted", "Rejected"],
        table_rows=rows,
        col_widths=[82 * mm, 25 * mm, 25 * mm, 25 * mm, 25 * mm],
    )
    return _pdf_response(pdf_bytes, sha, f"GRN_{grn.get('grn_number') or grn['id']}.pdf")


@router.get("/sales-order/{so_id}")
def download_so_pdf(so_id: str):
    so = db_manager.execute_one("SELECT * FROM sales_orders WHERE id = ? OR so_number = ?", [so_id, so_id])
    if not so:
        raise HTTPException(status_code=404, detail="Sales Order not found")
    items = db_manager.execute_query("SELECT * FROM sales_order_items WHERE so_id = ?", [so["id"]])
    settings = get_studio_settings()
    curr = so.get("currency") or "USD"
    rows = [
        [it.get("item_name", ""), str(it.get("quantity", 0)), it.get("uom", ""), _fmt_money(it.get("rate", 0), curr), _fmt_money(it.get("amount", 0), curr)]
        for it in items
    ]
    pdf_bytes, sha = _build_pdf_bytes(
        title="Sales Order",
        doc_no=so.get("so_number") or so["id"],
        doc_date=str(so.get("order_date") or datetime.now().date()),
        subtitle=f"Status: {so.get('status', 'DRAFT')}",
        meta_pairs=[
            ("Customer", so.get("customer_name", "")),
            ("Currency / FX", f"{curr} @ {so.get('exchange_rate', 1.0)}"),
            ("Customer PO", so.get("customer_po_number", "")),
            ("Incoterms", so.get("incoterms", "")),
            ("Port of Loading", so.get("port_of_loading", "")),
            ("Port of Discharge", so.get("port_of_discharge", "")),
        ],
        table_headers=["Item", "Qty", "UOM", f"Rate ({curr})", f"Amount ({curr})"],
        table_rows=rows,
        col_widths=[78 * mm, 22 * mm, 20 * mm, 30 * mm, 32 * mm],
        totals=[
            ("Subtotal", _fmt_money(so.get("subtotal", so.get("grand_total", 0)), curr)),
            ("Tax", _fmt_money(so.get("tax_amount", 0), curr)),
            ("Shipping", _fmt_money(so.get("shipping_charges", 0), curr)),
            ("Grand Total", _fmt_money(so.get("grand_total", 0), curr)),
        ],
        terms_text=settings.get("terms_invoice", ""),
    )
    return _pdf_response(pdf_bytes, sha, f"SO_{so.get('so_number') or so['id']}.pdf")


@router.get("/invoice/{invoice_id}")
def download_invoice_pdf(invoice_id: str):
    inv = db_manager.execute_one("SELECT * FROM sales_invoices WHERE id = ? OR invoice_number = ?", [invoice_id, invoice_id])
    if not inv:
        raise HTTPException(status_code=404, detail="Invoice not found")
    items = db_manager.execute_query("SELECT * FROM invoice_items WHERE invoice_id = ?", [inv["id"]])
    settings = get_studio_settings()
    curr = inv.get("currency") or "USD"
    rows = [
        [it.get("item_name", ""), str(it.get("quantity", 0)), it.get("uom", ""), _fmt_money(it.get("rate", 0), curr), _fmt_money(it.get("amount", 0), curr)]
        for it in items
    ]
    pdf_bytes, sha = _build_pdf_bytes(
        title="Commercial Sales Invoice",
        doc_no=inv.get("invoice_number") or inv["id"],
        doc_date=str(inv.get("invoice_date") or datetime.now().date()),
        subtitle=f"Status: {inv.get('status', 'UNPAID')}",
        meta_pairs=[
            ("Bill To", inv.get("customer_name", "")),
            ("Due Date", str(inv.get("due_date") or "")),
            ("Currency / FX", f"{curr} @ {inv.get('exchange_rate', 1.0)}"),
            ("Sales Order Ref", inv.get("so_number", "")),
        ],
        table_headers=["Description", "Qty", "UOM", f"Rate ({curr})", f"Amount ({curr})"],
        table_rows=rows,
        col_widths=[78 * mm, 22 * mm, 20 * mm, 30 * mm, 32 * mm],
        totals=[
            ("Subtotal", _fmt_money(inv.get("subtotal", inv.get("grand_total", 0)), curr)),
            ("Tax", _fmt_money(inv.get("tax_amount", 0), curr)),
            ("Grand Total", _fmt_money(inv.get("grand_total", 0), curr)),
            ("Paid Amount", _fmt_money(inv.get("paid_amount", 0), curr)),
            ("Outstanding Due", _fmt_money(inv.get("outstanding_amount", inv.get("grand_total", 0)), curr)),
        ],
        terms_text=settings.get("terms_invoice", ""),
    )
    return _pdf_response(pdf_bytes, sha, f"INV_{inv.get('invoice_number') or inv['id']}.pdf")


@router.get("/note/{note_id}")
def download_note_pdf(note_id: str):
    note = db_manager.execute_one("SELECT * FROM debit_credit_notes WHERE id = ? OR note_no = ?", [note_id, note_id])
    if not note:
        raise HTTPException(status_code=404, detail="Debit/Credit Note not found")
    curr = note.get("currency") or "USD"
    ntype = str(note.get("note_type") or "DEBIT").upper()
    pdf_bytes, sha = _build_pdf_bytes(
        title=f"{ntype} NOTE",
        doc_no=note.get("note_no") or note["id"],
        doc_date=str(note.get("date") or datetime.now().date()),
        subtitle=f"Status: {note.get('payment_status', 'UNSETTLED')}",
        meta_pairs=[
            ("Party Name", note.get("party_name", "")),
            ("Party Type", note.get("party_type", "")),
            ("Invoice / Order Ref", note.get("invoice_ref", "")),
            ("Currency", curr),
        ],
        table_headers=["Reason / Description", "Currency", "Amount"],
        table_rows=[[note.get("reason") or "Adjustment", curr, _fmt_money(note.get("amount", 0), curr)]],
        col_widths=[112 * mm, 28 * mm, 42 * mm],
        totals=[("Total Note Amount", _fmt_money(note.get("amount", 0), curr))],
    )
    return _pdf_response(pdf_bytes, sha, f"{ntype}_NOTE_{note.get('note_no') or note['id']}.pdf")


@router.get("/payment/{payment_id}")
def download_payment_voucher_pdf(payment_id: str):
    pay = db_manager.execute_one("SELECT * FROM accounts_payments WHERE id = ? OR payment_no = ?", [payment_id, payment_id])
    if not pay:
        raise HTTPException(status_code=404, detail="Payment record not found")
    curr = pay.get("currency") or "USD"
    pdf_bytes, sha = _build_pdf_bytes(
        title="Payment Voucher",
        doc_no=pay.get("payment_no") or pay["id"],
        doc_date=str(pay.get("date") or datetime.now().date()),
        subtitle=f"Status: {pay.get('status', 'PENDING')}",
        meta_pairs=[
            ("Party", pay.get("party_name", "")),
            ("Payment Type", pay.get("type", "")),
            ("Bank Account", pay.get("bank_name", "")),
            ("Payment Mode", pay.get("payment_mode", "")),
            ("Reference No", pay.get("reference_no", "")),
            ("Currency / FX", f"{curr} @ {pay.get('exchange_rate', 1.0)}"),
        ],
        table_headers=["Particulars", "Reference", "Amount"],
        table_rows=[[pay.get("remarks") or pay.get("type") or "Payment Settlement", pay.get("reference_no") or "—", _fmt_money(pay.get("amount", 0), curr)]],
        col_widths=[102 * mm, 40 * mm, 40 * mm],
        totals=[("Total Amount", _fmt_money(pay.get("amount", 0), curr))],
    )
    return _pdf_response(pdf_bytes, sha, f"VOUCHER_{pay.get('payment_no') or pay['id']}.pdf")


@router.get("/payslip/{record_id}")
def download_payslip_pdf(record_id: str):
    rec = db_manager.execute_one("SELECT * FROM payroll_records WHERE id = ?", [record_id])
    if not rec:
        raise HTTPException(status_code=404, detail="Payroll record not found")
    curr = rec.get("currency") or "USD"
    gross = float(rec.get("basic_pay") or 0) + float(rec.get("allowances") or 0) + float(rec.get("overtime_pay") or 0)
    ded = float(rec.get("deductions") or 0) + float(rec.get("tax") or 0)
    pdf_bytes, sha = _build_pdf_bytes(
        title="Salary Payslip",
        doc_no=rec["id"],
        doc_date=str(rec.get("month_year") or datetime.now().strftime("%B %Y")),
        subtitle=f"Status: {rec.get('status', 'APPROVED')}",
        meta_pairs=[
            ("Employee", rec.get("employee_name", "")),
            ("Employee ID", rec.get("employee_id", "")),
            ("Pay Period", rec.get("month_year", "")),
            ("Currency", curr),
        ],
        table_headers=["Component", "Category", "Amount"],
        table_rows=[
            ["Basic Pay", "Earnings", _fmt_money(rec.get("basic_pay", 0), curr)],
            ["Allowances", "Earnings", _fmt_money(rec.get("allowances", 0), curr)],
            [f"Overtime ({rec.get('overtime_hours', 0)}h)", "Earnings", _fmt_money(rec.get("overtime_pay", 0), curr)],
            ["Deductions", "Deductions", f"-{_fmt_money(rec.get('deductions', 0), curr)}"],
            ["Tax Withholding", "Deductions", f"-{_fmt_money(rec.get('tax', 0), curr)}"],
        ],
        col_widths=[90 * mm, 45 * mm, 47 * mm],
        totals=[
            ("Gross Earnings", _fmt_money(gross, curr)),
            ("Total Deductions", _fmt_money(ded, curr)),
            ("Net Pay", _fmt_money(rec.get("net_salary", gross - ded), curr)),
        ],
    )
    return _pdf_response(pdf_bytes, sha, f"PAYSLIP_{rec['id']}.pdf")


@router.get("/hr-letter/{emp_id}")
def download_hr_letter_pdf(
    emp_id: str,
    doc_type: str = Query("INCREMENT_LETTER"),
    designation: Optional[str] = None,
    revised_ctc: Optional[str] = None,
    effective_date: Optional[str] = None,
    conduct: Optional[str] = "Exemplary & Meritorious",
    currency: Optional[str] = None,
):
    emp = db_manager.execute_one("SELECT * FROM employees WHERE id = ? OR employee_code = ?", [emp_id, emp_id])
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found")
    settings = get_studio_settings()
    comp = settings.get("company_name", "Your Company Name")
    curr = currency or settings.get("base_currency", "USD")
    desig = designation or emp.get("designation") or "Team Member"
    dt = doc_type.upper()

    if dt == "OFFER_LETTER":
        title = "Offer & Appointment Letter"
        paras = [
            f"Dear {emp.get('full_name')},",
            f"We are pleased to offer you the position of <b>{desig}</b> in the <b>{emp.get('department', 'Operations')}</b> department at <b>{comp}</b>, effective <b>{effective_date or datetime.now().date()}</b>.",
            f"Your total compensation will be communicated as <b>{curr} {revised_ctc or 'per agreed package'}</b> per annum, subject to applicable statutory deductions and company policies.",
            "We look forward to welcoming you to our team.",
        ]
    elif dt == "RELIEVING_LETTER":
        title = "Service & Relieving Certificate"
        paras = [
            f"To Whom It May Concern,",
            f"This certifies that <b>{emp.get('full_name')}</b> ({emp.get('employee_code') or emp['id']}) served with <b>{comp}</b> as <b>{desig}</b> in <b>{emp.get('department', '')}</b> until <b>{effective_date or datetime.now().date()}</b>.",
            f"During their tenure, their conduct and performance were found to be <b>{conduct}</b>. All statutory and departmental clearances have been duly recorded.",
            "We wish them every success in their future endeavors.",
        ]
    else:
        title = "Appraisal & Increment Letter"
        paras = [
            f"Dear {emp.get('full_name')},",
            f"In recognition of your contributions to <b>{comp}</b>, management is pleased to revise your annual compensation to <b>{curr} {revised_ctc or 'as approved'}</b>, effective <b>{effective_date or datetime.now().date()}</b>, in the role of <b>{desig}</b>.",
            "Thank you for your continued commitment and excellence.",
        ]

    pdf_bytes, sha = _build_pdf_bytes(
        title=title,
        doc_no=f"HR-{emp.get('employee_code') or emp['id']}-{dt[:3]}",
        doc_date=str(datetime.now().date()),
        meta_pairs=[
            ("Employee Name", emp.get("full_name", "")),
            ("Employee Code", emp.get("employee_code") or emp["id"]),
            ("Department", emp.get("department", "")),
            ("Branch", emp.get("branch", "")),
        ],
        table_headers=[],
        table_rows=[],
        extra_sections=[(title, paras)],
    )
    return _pdf_response(pdf_bytes, sha, f"{dt}_{emp.get('employee_code') or emp['id']}.pdf")


@router.get("/buyer-aging")
def download_buyer_aging_pdf():
    from .finance import get_buyer_aging_report

    report = get_buyer_aging_report().data
    base_curr = report.get("currency", "USD")
    rows = [
        [
            r["customer"],
            r.get("currency", base_curr),
            _fmt_money(r["current_usd"], r.get("currency", base_curr)),
            _fmt_money(r["days_30"], r.get("currency", base_curr)),
            _fmt_money(r["days_60"], r.get("currency", base_curr)),
            _fmt_money(r["days_90_plus"], r.get("currency", base_curr)),
            _fmt_money(r["total"], r.get("currency", base_curr)),
        ]
        for r in report.get("breakdown", [])
    ]
    s = report.get("summary", {})
    pdf_bytes, sha = _build_pdf_bytes(
        title="Buyer AR Aging Report",
        doc_no=f"AR-AGING-{datetime.now().strftime('%Y%m%d')}",
        doc_date=str(datetime.now().date()),
        meta_pairs=[
            ("Base Currency", base_curr),
            ("Total Customers", str(len(rows))),
            ("Grand Total Outstanding", _fmt_money(s.get("grandTotal", 0), base_curr)),
        ],
        table_headers=["Customer", "Curr", "0-30 Days", "31-60 Days", "61-90 Days", "90+ Days", "Total"],
        table_rows=rows,
        col_widths=[54 * mm, 14 * mm, 23 * mm, 23 * mm, 23 * mm, 22 * mm, 23 * mm],
    )
    return _pdf_response(pdf_bytes, sha, f"Buyer_Aging_{datetime.now().strftime('%Y-%m-%d')}.pdf")


@router.get("/inventory-report")
def download_inventory_pdf():
    items = db_manager.execute_query("SELECT * FROM warehouse_inventory LIMIT 300")
    rows = [
        [it.get("item_code", ""), it.get("item_name", ""), it.get("warehouse_name") or it.get("warehouse", ""), str(it.get("stock_mt", it.get("stock_qty_mt", 0))), _fmt_money(it.get("unit_cost_usd", 0), "USD")]
        for it in items
    ]
    pdf_bytes, sha = _build_pdf_bytes(
        title="Warehouse Inventory Report",
        doc_no=f"INV-RPT-{datetime.now().strftime('%Y%m%d')}",
        doc_date=str(datetime.now().date()),
        meta_pairs=[("Total Lots / SKUs", str(len(items)))],
        table_headers=["Code", "Item Name", "Warehouse", "Qty (MT)", "Unit Cost"],
        table_rows=rows,
        col_widths=[28 * mm, 64 * mm, 42 * mm, 22 * mm, 26 * mm],
    )
    return _pdf_response(pdf_bytes, sha, f"Inventory_Report_{datetime.now().strftime('%Y-%m-%d')}.pdf")


@router.get("/asset-handover/{asset_id}")
def download_asset_handover_pdf(asset_id: str):
    asset = db_manager.execute_one("SELECT * FROM assets WHERE id = ? OR code = ?", [asset_id, asset_id])
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")
    pdf_bytes, sha = _build_pdf_bytes(
        title="Asset Handover Receipt",
        doc_no=asset.get("code") or asset["id"],
        doc_date=str(datetime.now().date()),
        meta_pairs=[
            ("Asset Name", asset.get("name", "")),
            ("Asset Type", asset.get("type_name", "")),
            ("Assigned To", asset.get("assigned_to", "Unassigned")),
            ("Branch", asset.get("branch", "")),
            ("Serial Number", asset.get("serial_no", "")),
            ("Status", asset.get("status", "")),
        ],
        table_headers=["Asset Code", "Description", "Purchase Date", "Book Value"],
        table_rows=[[asset.get("code", ""), asset.get("name", ""), str(asset.get("purchase_date") or ""), _fmt_money(asset.get("cost", 0), "USD")]],
        col_widths=[34 * mm, 78 * mm, 35 * mm, 35 * mm],
    )
    return _pdf_response(pdf_bytes, sha, f"ASSET_HANDOVER_{asset.get('code') or asset['id']}.pdf")


@router.get("/executive-summary")
def download_executive_summary_pdf():
    """Live Boardroom Executive Summary PDF built from real DuckDB metrics & branding."""
    from .dashboard import get_executive_summary
    from .finance import get_buyer_aging_report

    summary = get_executive_summary().data
    aging = get_buyer_aging_report().data
    curr = summary.get("currency", "USD")
    so = summary.get("salesOrders", {})
    si = summary.get("salesInvoice", {})
    po = summary.get("purchaseOrders", {})
    sc = summary.get("salesContract", {})
    cn = summary.get("containers", {})
    pc = summary.get("partnersCount", {})
    a_sum = aging.get("summary", {})

    rows = [
        ["Sales Orders", f"{so.get('total', 0)} orders", f"Pending: {so.get('bogApprovalPending', 0)} | In Process: {so.get('orderInProcess', 0)} | Done: {so.get('completed', 0)}", _fmt_money(so.get("totalBase", 0), curr)],
        ["Commercial Invoices", f"{si.get('totalInvoices', 0)} invoices", f"Outstanding: {_fmt_money(si.get('outstandingBase', 0), curr)}", _fmt_money(si.get("totalBase", 0), curr)],
        ["Purchase Orders", f"{po.get('total', 0)} POs", f"Pending: {po.get('bogApprovalPending', 0)} | Approved: {po.get('approved', 0)}", _fmt_money(po.get("totalBase", 0), curr)],
        ["Trade Contracts", f"{sc.get('totalContracts', 0)} contracts", f"{sc.get('ytdVolumeMT', 0):,.2f} MT | {sc.get('ytdVolumeCBM', 0):,.2f} CBM", _fmt_money(sc.get("ytdRevenueUSD", 0), "USD")],
        ["Containers", f"{cn.get('totalOrders', 0)} total", f"Pending Customs: {cn.get('pendingCustoms', 0)} | Loaded: {cn.get('loaded', 0)}", "—"],
        ["AR Aging (0-30 / 31-60 / 61-90 / 90+)", f"{len(aging.get('breakdown', []))} customers", f"{_fmt_money(a_sum.get('totalCurrent', 0), curr)} / {_fmt_money(a_sum.get('total30Days', 0), curr)} / {_fmt_money(a_sum.get('total60Days', 0), curr)} / {_fmt_money(a_sum.get('total90Plus', 0), curr)}", _fmt_money(a_sum.get("grandTotal", 0), curr)],
        ["Partners & Catalog", f"{summary.get('productsCount', 0)} SKUs", f"Buyers: {pc.get('registeredBuyers', 0)} | Suppliers: {pc.get('qualifiedSuppliers', 0)}", "—"],
        ["Active Workforce", f"{summary.get('activeEmployees', 0)} staff", f"Proforma Invoices: {summary.get('proformaInvoicesCount', 0)}", "—"],
    ]

    pdf_bytes, sha = _build_pdf_bytes(
        title="Executive Summary Report",
        doc_no=f"EXEC-{datetime.now().strftime('%Y%m%d')}",
        doc_date=str(datetime.now().date()),
        subtitle=f"Reporting Currency: {curr}",
        meta_pairs=[
            ("Company", summary.get("activeCompany", "")),
            ("Reporting Currency", curr),
            ("Active Personnel", str(summary.get("activeEmployees", 0))),
            ("Catalog SKUs", str(summary.get("productsCount", 0))),
        ],
        table_headers=["Area", "Volume / Count", "Key Breakdown", "Value"],
        table_rows=rows,
        col_widths=[44 * mm, 28 * mm, 76 * mm, 34 * mm],
    )
    return _pdf_response(pdf_bytes, sha, f"Executive_Summary_{datetime.now().strftime('%Y-%m-%d')}.pdf")


@router.get("/sample-preview")
def download_sample_preview_pdf():
    """Live branded sample PDF preview for Settings Studio."""
    settings = get_studio_settings()
    base_curr = settings.get("base_currency", "USD")
    pdf_bytes, sha = _build_pdf_bytes(
        title="Branded Document Preview",
        doc_no="SAMPLE-0001",
        doc_date=str(datetime.now().date()),
        subtitle="Settings Studio Live Preview",
        meta_pairs=[
            ("Customer", "Sample Client Ltd."),
            ("Currency", base_curr),
            ("Tax Label", f"{settings.get('tax_label', 'Tax ID')}: {settings.get('tax_id', '')}"),
            ("Fiscal Year Start", f"Month {settings.get('fiscal_year_start_month', 4)}"),
        ],
        table_headers=["Item Description", "Qty", "Unit Price", "Total"],
        table_rows=[
            ["Sample Product / Service A", "10", _fmt_money(250, base_curr), _fmt_money(2500, base_curr)],
            ["Sample Product / Service B", "5", _fmt_money(180, base_curr), _fmt_money(900, base_curr)],
        ],
        col_widths=[88 * mm, 24 * mm, 34 * mm, 36 * mm],
        totals=[("Grand Total", _fmt_money(3400, base_curr))],
        terms_text=settings.get("terms_pi", ""),
    )
    return _pdf_response(pdf_bytes, sha, "Branded_Sample_Preview.pdf")
