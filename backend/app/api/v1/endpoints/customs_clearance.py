"""
Enterprise Customs Clearance Module (SAP GTS / Odoo Enterprise 6-Stage Workflow)
================================================================================
Manages end-to-end import/export clearance across six strictly validated stages:
  ARRIVAL -> CUSTOMS -> QUALITY -> ROUTING -> RESOLUTION -> CLOSED
With clean fast-track support (ROUTING -> CLOSED when no holds/exceptions exist),
per-stage compliance document checklist, multi-currency duty/landed-cost totals,
demurrage free-days SLA monitoring, immutable audit events, and live syncing to
trade_shipments, containers, and global record_activity_notes chatter.
"""
from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from ....core.currency import get_base_currency, get_latest_rates_map
from ....core.database import db_manager
from ....core.deps import get_current_user, require_permissions
from ....models.common import ApiResponse

router = APIRouter(prefix="/customs-clearance", tags=["Customs Clearance"])

STAGES: List[str] = ["ARRIVAL", "CUSTOMS", "QUALITY", "ROUTING", "RESOLUTION", "CLOSED"]
ALLOWED_TRANSITIONS: Dict[str, List[str]] = {
    "ARRIVAL": ["CUSTOMS", "RESOLUTION"],
    "CUSTOMS": ["ARRIVAL", "QUALITY", "RESOLUTION"],
    "QUALITY": ["CUSTOMS", "ROUTING", "RESOLUTION"],
    "ROUTING": ["QUALITY", "RESOLUTION", "CLOSED"],
    "RESOLUTION": ["ARRIVAL", "CUSTOMS", "QUALITY", "ROUTING", "CLOSED"],
    "CLOSED": ["RESOLUTION"],
}

DEFAULT_CHECKLIST: List[Dict[str, str]] = [
    {"stage": "ARRIVAL", "doc_type": "BILL_OF_LADING", "doc_name": "Bill of Lading / Airway Bill"},
    {"stage": "ARRIVAL", "doc_type": "ARRIVAL_NOTICE", "doc_name": "Carrier Arrival Notice & Manifest"},
    {"stage": "CUSTOMS", "doc_type": "COMMERCIAL_INVOICE", "doc_name": "Commercial Invoice & Packing List"},
    {"stage": "CUSTOMS", "doc_type": "BILL_OF_ENTRY", "doc_name": "Bill of Entry / Customs Declaration"},
    {"stage": "QUALITY", "doc_type": "PHYTOSANITARY_CERT", "doc_name": "Phytosanitary / Fumigation Certificate"},
    {"stage": "QUALITY", "doc_type": "COA_LAB_REPORT", "doc_name": "Certificate of Analysis (COA / Lab)"},
    {"stage": "ROUTING", "doc_type": "DELIVERY_ORDER", "doc_name": "Delivery Order & Carrier Gate Pass"},
    {"stage": "RESOLUTION", "doc_type": "DISCREPANCY_MEMO", "doc_name": "Hold / Discrepancy Resolution Memo"},
    {"stage": "CLOSED", "doc_type": "OUT_OF_CHARGE", "doc_name": "Final Customs Release (Out of Charge)"},
]

_schema_initialized = False


def _now_iso() -> str:
    return datetime.utcnow().isoformat()


def _parse_date(val: Optional[str]) -> Optional[date]:
    if not val:
        return None
    s = str(val).strip()[:10]
    try:
        return datetime.strptime(s, "%Y-%m-%d").date()
    except ValueError:
        return None


def _to_base(val: float, curr: str, base_curr: str, rates_map: Dict[str, float]) -> float:
    c = (curr or base_curr).upper()
    if c == base_curr:
        return val
    r = rates_map.get(c)
    return (val / r) if r and r > 0 else val


def _actor_info(user: Optional[Dict[str, Any]]) -> Dict[str, str]:
    if not user:
        return {"name": "System", "email": "system@erp.local", "role": "SYSTEM"}
    return {
        "name": str(user.get("full_name") or user.get("name") or user.get("email") or "User"),
        "email": str(user.get("email") or ""),
        "role": str(user.get("role") or "USER"),
    }


def _record_event(
    clearance_id: str,
    event_type: str,
    message: str,
    user: Optional[Dict[str, Any]] = None,
    from_stage: Optional[str] = None,
    to_stage: Optional[str] = None,
) -> None:
    actor = _actor_info(user)
    ev_id = f"CCE-{uuid.uuid4().hex[:8].upper()}"
    db_manager.execute_write(
        """
        INSERT INTO customs_clearance_events
            (id, clearance_id, event_type, from_stage, to_stage, message, actor_name, actor_role)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        [ev_id, clearance_id, event_type, from_stage, to_stage, message, actor["name"], actor["role"]],
    )
    # Mirror key actions into global record_activity_notes chatter table if present
    try:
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
        db_manager.execute_write(
            """
            INSERT INTO record_activity_notes
                (id, entity_type, entity_id, action_type, message, author_name, author_email, author_role)
            VALUES (?, 'customs_clearance', ?, ?, ?, ?, ?, ?)
            """,
            [f"ACT-{uuid.uuid4().hex[:8].upper()}", clearance_id, event_type, message, actor["name"], actor["email"], actor["role"]],
        )
    except Exception:
        pass


def ensure_customs_schema() -> None:
    global _schema_initialized
    if _schema_initialized:
        return

    db_manager.execute_write(
        """
        CREATE TABLE IF NOT EXISTS customs_clearances (
            id VARCHAR PRIMARY KEY,
            clearance_no VARCHAR UNIQUE NOT NULL,
            direction VARCHAR DEFAULT 'IMPORT',
            stage VARCHAR DEFAULT 'ARRIVAL',
            priority VARCHAR DEFAULT 'MEDIUM',
            hold_flag BOOLEAN DEFAULT FALSE,
            hold_reason VARCHAR,
            shipment_id VARCHAR,
            shipment_no VARCHAR,
            container_id VARCHAR,
            container_no VARCHAR,
            bl_no VARCHAR,
            awb_no VARCHAR,
            carrier VARCHAR,
            vessel_name VARCHAR,
            commodity VARCHAR NOT NULL,
            hs_code VARCHAR,
            origin_port VARCHAR,
            port_of_entry VARCHAR,
            terminal VARCHAR,
            etd VARCHAR,
            eta VARCHAR,
            ata VARCHAR,
            free_days INTEGER DEFAULT 7,
            sla_due_date VARCHAR,
            -- Stage 2: Customs
            boe_number VARCHAR,
            customs_broker VARCHAR,
            customs_lane VARCHAR DEFAULT 'GREEN',
            duty_payment_status VARCHAR DEFAULT 'PENDING',
            currency VARCHAR DEFAULT 'USD',
            declared_value DOUBLE DEFAULT 0.0,
            duty_amount DOUBLE DEFAULT 0.0,
            vat_amount DOUBLE DEFAULT 0.0,
            -- Stage 3: Quality
            qc_status VARCHAR DEFAULT 'PENDING',
            qc_inspector VARCHAR,
            qc_cert_ref VARCHAR,
            qc_inspected_date VARCHAR,
            qc_notes VARCHAR,
            inspection_fee DOUBLE DEFAULT 0.0,
            -- Stage 4: Routing
            destination_type VARCHAR DEFAULT 'MAIN_HUB',
            destination_hub VARCHAR,
            inland_carrier VARCHAR,
            driver_name VARCHAR,
            vehicle_no VARCHAR,
            delivery_order_no VARCHAR,
            dispatch_date VARCHAR,
            haulage_cost DOUBLE DEFAULT 0.0,
            -- Stage 5: Resolution
            issue_type VARCHAR,
            issue_owner VARCHAR,
            root_cause VARCHAR,
            demurrage_amount DOUBLE DEFAULT 0.0,
            resolution_status VARCHAR DEFAULT 'NONE',
            resolution_notes VARCHAR,
            resolved_date VARCHAR,
            -- Stage 6: Closed
            release_order_no VARCHAR,
            released_date VARCHAR,
            assigned_to VARCHAR,
            notes VARCHAR,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        """
    )

    db_manager.execute_write(
        """
        CREATE TABLE IF NOT EXISTS customs_clearance_events (
            id VARCHAR PRIMARY KEY,
            clearance_id VARCHAR NOT NULL,
            event_type VARCHAR NOT NULL,
            from_stage VARCHAR,
            to_stage VARCHAR,
            message VARCHAR NOT NULL,
            actor_name VARCHAR,
            actor_role VARCHAR,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        """
    )

    db_manager.execute_write(
        """
        CREATE TABLE IF NOT EXISTS customs_clearance_documents (
            id VARCHAR PRIMARY KEY,
            clearance_id VARCHAR NOT NULL,
            stage VARCHAR NOT NULL,
            doc_type VARCHAR NOT NULL,
            doc_name VARCHAR NOT NULL,
            reference_no VARCHAR,
            status VARCHAR DEFAULT 'MISSING',
            verified_by VARCHAR,
            verified_at VARCHAR,
            notes VARCHAR
        )
        """
    )

    # Seed realistic records ONLY when table is empty (linked to real shipments/containers!)
    cnt_row = db_manager.execute_one("SELECT COUNT(*) AS cnt FROM customs_clearances")
    if cnt_row and int(cnt_row.get("cnt") or 0) == 0:
        _seed_initial_clearances()

    _schema_initialized = True


def _seed_documents(clearance_id: str, verified_stages: List[str], submitted_stages: List[str] | None = None, prefix: str = "DOC") -> None:
    sub = submitted_stages or []
    for idx, d in enumerate(DEFAULT_CHECKLIST, start=1):
        st = "MISSING"
        vby = None
        vat = None
        ref = None
        if d["stage"] in verified_stages:
            st = "VERIFIED"
            vby = "Compliance Desk"
            vat = "2026-12-20"
            ref = f"{prefix}-{idx:02d}"
        elif d["stage"] in sub:
            st = "SUBMITTED"
            ref = f"{prefix}-{idx:02d}"
        db_manager.execute_write(
            """
            INSERT INTO customs_clearance_documents
                (id, clearance_id, stage, doc_type, doc_name, reference_no, status, verified_by, verified_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [f"CCD-{uuid.uuid4().hex[:8].upper()}", clearance_id, d["stage"], d["doc_type"], d["doc_name"], ref, st, vby, vat],
        )


def _seed_initial_clearances() -> None:
    seeds = [
        {
            "id": "CLR-2026-001",
            "clearance_no": "CC-2026-0001",
            "direction": "EXPORT",
            "stage": "CLOSED",
            "priority": "MEDIUM",
            "hold_flag": False,
            "shipment_id": "SH-901",
            "shipment_no": "EXP-2026-4401",
            "container_id": "CN-001",
            "container_no": "MSCU-884102-1",
            "bl_no": "MEDU-BL-99201",
            "carrier": "Mediterranean Shipping Company (MSC)",
            "vessel_name": "MSC Gülsün",
            "commodity": "Black Pepper 550 G/L",
            "hs_code": "0904.11.10",
            "origin_port": "Hai Phong (VNHPH)",
            "port_of_entry": "Jebel Ali (AEJEA)",
            "terminal": "DP World Terminal 2",
            "etd": "2026-09-10",
            "eta": "2026-09-24",
            "ata": "2026-09-24",
            "free_days": 7,
            "sla_due_date": "2026-09-30",
            "boe_number": "BOE-AE-2026-88412",
            "customs_broker": "Al-Futtaim Customs Services",
            "customs_lane": "GREEN",
            "duty_payment_status": "PAID",
            "currency": "USD",
            "declared_value": 112500.0,
            "duty_amount": 5625.0,
            "vat_amount": 5906.25,
            "qc_status": "PASSED",
            "qc_inspector": "Rajesh Sharma",
            "qc_cert_ref": "PHYTO-VN-2026-904",
            "qc_inspected_date": "2026-09-25",
            "qc_notes": "Moisture 11.4%, aflatoxin absent — cleared for release.",
            "inspection_fee": 420.0,
            "destination_type": "DIRECT_BUYER",
            "destination_hub": "Al-Barakah Cold Hub, Dubai",
            "inland_carrier": "GulfLine Haulage",
            "driver_name": "Tariq Al-Mansoori",
            "vehicle_no": "DXB-T-44912",
            "delivery_order_no": "DO-AE-2026-309",
            "dispatch_date": "2026-09-27",
            "haulage_cost": 890.0,
            "resolution_status": "RESOLVED",
            "release_order_no": "OOC-AE-2026-7710",
            "released_date": "2026-09-27",
            "assigned_to": "Hoàng Minh",
            "notes": "Green-lane priority clearance completed 3 days ahead of free-day limit.",
            "verified": ["ARRIVAL", "CUSTOMS", "QUALITY", "ROUTING", "CLOSED"],
            "submitted": [],
        },
        {
            "id": "CLR-2026-002",
            "clearance_no": "CC-2026-0002",
            "direction": "IMPORT",
            "stage": "CUSTOMS",
            "priority": "HIGH",
            "hold_flag": False,
            "shipment_id": "SH-902",
            "shipment_no": "EXP-2026-4402",
            "container_id": "CN-003",
            "container_no": "MAEU-119402-4",
            "bl_no": "MAEU-BL-33019",
            "carrier": "Maersk Line",
            "vessel_name": "Maersk Sentosa",
            "commodity": "Rice DDGS 45% Protein",
            "hs_code": "2303.30.00",
            "origin_port": "Cochin (INCOK)",
            "port_of_entry": "Cat Lai (VNCLI)",
            "terminal": "Saigon Newport Gate B",
            "etd": "2026-09-15",
            "eta": "2026-12-22",
            "ata": "2026-12-23",
            "free_days": 7,
            "sla_due_date": "2026-12-30",
            "boe_number": "BOE-VN-2026-44108",
            "customs_broker": "Saigon Maritime Brokerage",
            "customs_lane": "YELLOW",
            "duty_payment_status": "PENDING",
            "currency": "USD",
            "declared_value": 64800.0,
            "duty_amount": 3240.0,
            "vat_amount": 5184.0,
            "qc_status": "PENDING",
            "inspection_fee": 350.0,
            "destination_type": "MAIN_HUB",
            "destination_hub": "Hanoi Agro Warehouse",
            "haulage_cost": 620.0,
            "resolution_status": "NONE",
            "assigned_to": "Hoàng Minh",
            "notes": "Yellow lane documentary check requested — HS tariff supporting sheet uploaded.",
            "verified": ["ARRIVAL"],
            "submitted": ["CUSTOMS"],
        },
        {
            "id": "CLR-2026-003",
            "clearance_no": "CC-2026-0003",
            "direction": "EXPORT",
            "stage": "ARRIVAL",
            "priority": "MEDIUM",
            "hold_flag": False,
            "shipment_id": "SH-903",
            "shipment_no": "EXP-2026-4403",
            "container_id": "CN-004",
            "container_no": "TGHU-940182-9",
            "bl_no": "CMA-BL-77120",
            "carrier": "CMA CGM",
            "vessel_name": "CMA CGM Marco Polo",
            "commodity": "Green Cardamom 8mm+",
            "hs_code": "0908.31.10",
            "origin_port": "Cochin (INCOK)",
            "port_of_entry": "Hamburg (DEHAM)",
            "terminal": "HHLA Container Terminal Altenwerder",
            "etd": "2026-12-10",
            "eta": "2026-12-28",
            "ata": None,
            "free_days": 5,
            "sla_due_date": "2027-01-02",
            "customs_broker": "Elbe Customs GmbH",
            "customs_lane": "GREEN",
            "duty_payment_status": "PENDING",
            "currency": "EUR",
            "declared_value": 98500.0,
            "duty_amount": 0.0,
            "vat_amount": 6895.0,
            "qc_status": "PENDING",
            "inspection_fee": 480.0,
            "destination_type": "DIRECT_BUYER",
            "destination_hub": "Hamburg Commodities GmbH",
            "haulage_cost": 740.0,
            "resolution_status": "NONE",
            "assigned_to": "Hoàng Minh",
            "notes": "Pre-arrival manifest filed; awaiting vessel berthing confirmation.",
            "verified": [],
            "submitted": ["ARRIVAL"],
        },
        {
            "id": "CLR-2026-004",
            "clearance_no": "CC-2026-0004",
            "direction": "IMPORT",
            "stage": "QUALITY",
            "priority": "HIGH",
            "hold_flag": False,
            "commodity": "Whole Turmeric Fingers (Curcumin 3.5%)",
            "hs_code": "0910.30.10",
            "bl_no": "HLCU-BL-55890",
            "carrier": "Hapag-Lloyd",
            "vessel_name": "Express Berlin",
            "container_no": "HLXU-339104-7",
            "origin_port": "Tuticorin (INTUT)",
            "port_of_entry": "Hai Phong (VNHPH)",
            "terminal": "Lach Huyen Deepwater Berth 3",
            "etd": "2026-12-08",
            "eta": "2026-12-21",
            "ata": "2026-12-21",
            "free_days": 7,
            "sla_due_date": "2026-12-28",
            "boe_number": "BOE-VN-2026-44915",
            "customs_broker": "Northern Port Customs Co.",
            "customs_lane": "GREEN",
            "duty_payment_status": "PAID",
            "currency": "USD",
            "declared_value": 54000.0,
            "duty_amount": 2700.0,
            "vat_amount": 4320.0,
            "qc_status": "SAMPLING",
            "qc_inspector": "Rajesh Sharma",
            "qc_cert_ref": "LAB-SAMPLE-2026-118",
            "qc_inspected_date": "2026-12-24",
            "qc_notes": "Lab verifying curcumin assay & pesticide residue panel; ETA 24h.",
            "inspection_fee": 520.0,
            "destination_type": "BONDED_WAREHOUSE",
            "destination_hub": "Bac Ninh Bonded Zone",
            "haulage_cost": 460.0,
            "resolution_status": "NONE",
            "assigned_to": "Rajesh Sharma",
            "notes": "Duty paid; release contingent on final phytosanitary lab report.",
            "verified": ["ARRIVAL", "CUSTOMS"],
            "submitted": ["QUALITY"],
        },
        {
            "id": "CLR-2026-005",
            "clearance_no": "CC-2026-0005",
            "direction": "IMPORT",
            "stage": "ROUTING",
            "priority": "MEDIUM",
            "hold_flag": False,
            "commodity": "Star Anise Autumn Crop",
            "hs_code": "0909.61.20",
            "bl_no": "ONEU-BL-62011",
            "carrier": "Ocean Network Express (ONE)",
            "vessel_name": "ONE Integrity",
            "container_no": "ONEY-771203-5",
            "origin_port": "Fangcheng (CNFAN)",
            "port_of_entry": "Hai Phong (VNHPH)",
            "terminal": "Tan Vu Terminal",
            "etd": "2026-12-12",
            "eta": "2026-12-19",
            "ata": "2026-12-19",
            "free_days": 10,
            "sla_due_date": "2026-12-29",
            "boe_number": "BOE-VN-2026-44702",
            "customs_broker": "Northern Port Customs Co.",
            "customs_lane": "GREEN",
            "duty_payment_status": "PAID",
            "currency": "USD",
            "declared_value": 41200.0,
            "duty_amount": 1648.0,
            "vat_amount": 3296.0,
            "qc_status": "PASSED",
            "qc_inspector": "Rajesh Sharma",
            "qc_cert_ref": "PHYTO-2026-771",
            "qc_inspected_date": "2026-12-22",
            "qc_notes": "Clean dry lot; zero broken pods above spec.",
            "inspection_fee": 310.0,
            "destination_type": "MAIN_HUB",
            "destination_hub": "Lang Son Processing Hub",
            "inland_carrier": "Red River Freight",
            "driver_name": "Nguyễn Đức Anh",
            "vehicle_no": "29C-88214",
            "delivery_order_no": "DO-VN-2026-612",
            "dispatch_date": "2026-12-27",
            "haulage_cost": 540.0,
            "resolution_status": "NONE",
            "assigned_to": "Hoàng Minh",
            "notes": "Customs & QC passed. Truck slot confirmed for tomorrow morning.",
            "verified": ["ARRIVAL", "CUSTOMS", "QUALITY"],
            "submitted": ["ROUTING"],
        },
        {
            "id": "CLR-2026-006",
            "clearance_no": "CC-2026-0006",
            "direction": "IMPORT",
            "stage": "RESOLUTION",
            "priority": "URGENT",
            "hold_flag": True,
            "hold_reason": "Red-lane HS reclassification dispute & 3-day demurrage accrual",
            "commodity": "Cassia Cinnamon Split Tubes",
            "hs_code": "0906.19.00",
            "bl_no": "COSU-BL-88401",
            "carrier": "COSCO Shipping",
            "vessel_name": "COSCO Taurus",
            "container_no": "CSNU-504912-8",
            "origin_port": "Yen Bai (VNYBA)",
            "port_of_entry": "Cat Lai (VNCLI)",
            "terminal": "Cat Lai Terminal C",
            "etd": "2026-12-01",
            "eta": "2026-12-14",
            "ata": "2026-12-14",
            "free_days": 7,
            "sla_due_date": "2026-12-21",
            "boe_number": "BOE-VN-2026-43990",
            "customs_broker": "Saigon Maritime Brokerage",
            "customs_lane": "RED",
            "duty_payment_status": "PENDING",
            "currency": "USD",
            "declared_value": 72600.0,
            "duty_amount": 5082.0,
            "vat_amount": 5808.0,
            "qc_status": "QUARANTINE",
            "qc_inspector": "Rajesh Sharma",
            "qc_cert_ref": "HOLD-QC-2026-044",
            "qc_inspected_date": "2026-12-20",
            "qc_notes": "Red-lane physical inspection flagged minor seal discrepancy & packaging dampness.",
            "inspection_fee": 780.0,
            "destination_type": "PORT_HOLD",
            "destination_hub": "Cat Lai Quarantine Yard",
            "haulage_cost": 0.0,
            "issue_type": "HS_CLASSIFICATION_AND_QC_HOLD",
            "issue_owner": "Executive Admin",
            "root_cause": "Commercial invoice stated HS 0906.11 while split-tube spec maps to 0906.19; pallet 4 moisture elevated.",
            "demurrage_amount": 1350.0,
            "resolution_status": "OPEN",
            "resolution_notes": "Submitted amended HS declaration and requested re-fumigation & dry repack quote.",
            "assigned_to": "Executive Admin",
            "notes": "URGENT: Free days expired 2026-12-21 — demurrage accruing $450/day until resolved.",
            "verified": ["ARRIVAL"],
            "submitted": ["CUSTOMS", "RESOLUTION"],
        },
    ]

    for s in seeds:
        verified = s.pop("verified", [])
        submitted = s.pop("submitted", [])
        cols = list(s.keys())
        placeholders = ", ".join(["?"] * len(cols))
        db_manager.execute_write(
            f"INSERT INTO customs_clearances ({', '.join(cols)}) VALUES ({placeholders})",
            [s[c] for c in cols],
        )
        _seed_documents(s["id"], verified, submitted, prefix=s["clearance_no"][-4:])
        _record_event(
            s["id"],
            "CREATED",
            f"Dossier {s['clearance_no']} initialized for {s['commodity']} ({s['direction']}).",
            None,
            None,
            "ARRIVAL",
        )
        if s["stage"] != "ARRIVAL":
            _record_event(
                s["id"],
                "STAGE_TRANSITION",
                f"Progressed to {s['stage']}" + (f" — {s.get('hold_reason')}" if s.get("hold_flag") else "."),
                None,
                "ARRIVAL",
                s["stage"],
            )


def _compute_metrics(row: Dict[str, Any], base_curr: str, rates_map: Dict[str, float]) -> Dict[str, Any]:
    out = dict(row)
    curr = str(out.get("currency") or base_curr).upper()
    duty = float(out.get("duty_amount") or 0.0)
    vat = float(out.get("vat_amount") or 0.0)
    insp = float(out.get("inspection_fee") or 0.0)
    demur = float(out.get("demurrage_amount") or 0.0)
    haul = float(out.get("haulage_cost") or 0.0)
    decl = float(out.get("declared_value") or 0.0)
    total_cost = round(duty + vat + insp + demur + haul, 2)

    out["total_clearance_cost"] = total_cost
    out["declared_value_base"] = round(_to_base(decl, curr, base_curr, rates_map), 2)
    out["total_cost_base"] = round(_to_base(total_cost, curr, base_curr, rates_map), 2)
    out["demurrage_base"] = round(_to_base(demur, curr, base_curr, rates_map), 2)
    out["base_currency"] = base_curr

    # Live demurrage free-days countdown (not applicable once CLOSED)
    ref_date = _parse_date(out.get("ata")) or _parse_date(out.get("eta"))
    free_days = int(out.get("free_days") or 7)
    today = date.today()
    days_elapsed = 0
    free_days_remaining = free_days
    sla_breached = False
    demurrage_at_risk = False
    if ref_date and str(out.get("stage") or "").upper() != "CLOSED":
        days_elapsed = max(0, (today - ref_date).days)
        free_days_remaining = free_days - days_elapsed
        if free_days_remaining < 0:
            demurrage_at_risk = True
            sla_breached = True
        elif free_days_remaining <= 2:
            demurrage_at_risk = True
    sla_dt = _parse_date(out.get("sla_due_date"))
    if sla_dt and str(out.get("stage") or "").upper() != "CLOSED" and today > sla_dt:
        sla_breached = True

    out["days_at_port"] = days_elapsed
    out["free_days_remaining"] = free_days_remaining
    out["demurrage_at_risk"] = demurrage_at_risk
    out["sla_breached"] = sla_breached
    out["allowed_transitions"] = ALLOWED_TRANSITIONS.get(str(out.get("stage") or "ARRIVAL").upper(), [])

    # Document completeness
    docs = db_manager.execute_query(
        "SELECT status FROM customs_clearance_documents WHERE clearance_id = ?",
        [out["id"]],
    )
    out["docs_total"] = len(docs)
    out["docs_verified"] = sum(1 for d in docs if str(d.get("status") or "").upper() == "VERIFIED")
    return out


def _validate_stage_gate(row: Dict[str, Any], target_stage: str) -> List[str]:
    """SAP GTS / Odoo-style gate checks returning actionable missing-requirement messages."""
    blockers: List[str] = []
    cur = str(row.get("stage") or "ARRIVAL").upper()
    tgt = target_stage.upper()

    if tgt == "RESOLUTION":
        return []  # Always allowed to escalate into Resolution

    if tgt == "CUSTOMS" and cur == "ARRIVAL":
        if not (row.get("bl_no") or row.get("awb_no")):
            blockers.append("Add a Bill of Lading (B/L) or Airway Bill (AWB) number before filing Customs.")
        if not row.get("port_of_entry"):
            blockers.append("Specify the Port of Entry / Terminal.")

    elif tgt == "QUALITY" and cur == "CUSTOMS":
        if not row.get("boe_number"):
            blockers.append("Enter the Bill of Entry (BOE) / Declaration number before Quality release.")
        if not row.get("customs_lane"):
            blockers.append("Assign a Customs Selectivity Lane (Green / Yellow / Red).")

    elif tgt == "ROUTING" and cur == "QUALITY":
        qc = str(row.get("qc_status") or "PENDING").upper()
        if qc not in ("PASSED", "WAIVED"):
            blockers.append(
                f"Quality status is '{qc}'. Pass or waive inspection before Routing — or escalate to Resolution."
            )
    elif tgt == "ROUTING" and cur == "RESOLUTION":
        if row.get("hold_flag"):
            blockers.append("Clear the active Compliance Hold before releasing back to Routing.")

    elif tgt == "CLOSED":
        if row.get("hold_flag"):
            blockers.append("Clear the active Compliance Hold before closing this dossier.")
        qc = str(row.get("qc_status") or "PENDING").upper()
        if cur == "ROUTING" and qc not in ("PASSED", "WAIVED"):
            blockers.append("Quality inspection must be Passed or Waived before closing.")
        pay = str(row.get("duty_payment_status") or "PENDING").upper()
        if cur == "ROUTING" and pay not in ("PAID", "EXEMPT", "DEFERRED"):
            blockers.append("Duty payment status must be Paid, Deferred, or Exempt before fast-track closing.")
        if cur == "RESOLUTION":
            if not str(row.get("resolution_notes") or "").strip():
                blockers.append("Record Resolution Notes describing how the hold/discrepancy was resolved.")
            if str(row.get("resolution_status") or "").upper() not in ("RESOLVED", "WAIVED"):
                blockers.append("Mark Resolution Status as Resolved (or Waived) before closing.")

    return blockers


def _sync_linked_trade_records(row: Dict[str, Any], new_stage: str) -> None:
    """Keep linked trade_shipments & containers statuses aligned cleanly."""
    ship_map = {
        "ARRIVAL": "ARRIVED",
        "CUSTOMS": "PENDING_CUSTOMS",
        "QUALITY": "CUSTOMS_INSPECTION",
        "ROUTING": "CLEARED",
        "RESOLUTION": "ON_HOLD",
        "CLOSED": "CLEARED",
    }
    cont_map = {
        "ARRIVAL": "IN_TRANSIT",
        "CUSTOMS": "PENDING_CUSTOMS",
        "QUALITY": "CUSTOMS_INSPECTION",
        "ROUTING": "CLEARED",
        "RESOLUTION": "ON_HOLD",
        "CLOSED": "CLEARED",
    }
    if row.get("shipment_id"):
        try:
            db_manager.execute_write(
                "UPDATE trade_shipments SET customs_status = ? WHERE id = ?",
                [ship_map.get(new_stage, "PENDING_CUSTOMS"), row["shipment_id"]],
            )
        except Exception:
            pass
    if row.get("container_id"):
        try:
            db_manager.execute_write(
                "UPDATE containers SET status = ?, last_updated = CURRENT_TIMESTAMP WHERE id = ?",
                [cont_map.get(new_stage, "PENDING_CUSTOMS"), row["container_id"]],
            )
        except Exception:
            pass


# ──────────────────── Request Schemas ────────────────────
class ClearanceCreate(BaseModel):
    direction: str = "IMPORT"
    priority: str = "MEDIUM"
    shipment_id: Optional[str] = None
    shipment_no: Optional[str] = None
    container_id: Optional[str] = None
    container_no: Optional[str] = None
    bl_no: Optional[str] = None
    awb_no: Optional[str] = None
    carrier: Optional[str] = None
    vessel_name: Optional[str] = None
    commodity: str
    hs_code: Optional[str] = None
    origin_port: Optional[str] = None
    port_of_entry: Optional[str] = None
    terminal: Optional[str] = None
    etd: Optional[str] = None
    eta: Optional[str] = None
    ata: Optional[str] = None
    free_days: int = 7
    sla_due_date: Optional[str] = None
    customs_broker: Optional[str] = None
    customs_lane: str = "GREEN"
    currency: str = "USD"
    declared_value: float = 0.0
    assigned_to: Optional[str] = None
    notes: Optional[str] = None


class ClearanceTransition(BaseModel):
    target_stage: str
    note: Optional[str] = None
    override_hold: bool = False


class ClearanceHoldRequest(BaseModel):
    hold_flag: bool
    hold_reason: Optional[str] = None
    issue_type: Optional[str] = None
    move_to_resolution: bool = True


class DocumentUpdate(BaseModel):
    status: str  # MISSING | SUBMITTED | VERIFIED | REJECTED
    reference_no: Optional[str] = None
    notes: Optional[str] = None


# ──────────────────── Endpoints ────────────────────
@router.get(
    "",
    response_model=ApiResponse[Dict[str, Any]],
    dependencies=[Depends(require_permissions("CUSTOMS_CLEARANCE_ACCESS"))],
)
def list_clearances(
    stage: Optional[str] = Query(None),
    direction: Optional[str] = Query(None),
    lane: Optional[str] = Query(None),
    hold_only: bool = Query(False),
    search: Optional[str] = Query(None),
):
    ensure_customs_schema()
    base_curr = get_base_currency()
    rates_map = get_latest_rates_map(base_curr)

    rows = db_manager.execute_query("SELECT * FROM customs_clearances ORDER BY updated_at DESC, created_at DESC")
    enriched = [_compute_metrics(r, base_curr, rates_map) for r in rows]

    # Live KPI summary across ALL records (never filtered away by stage tab)
    by_stage = {st: 0 for st in STAGES}
    on_hold = 0
    at_risk = 0
    sla_breached_count = 0
    exception_count = 0
    total_cost_base = 0.0
    total_demurrage_base = 0.0
    for item in enriched:
        st = str(item.get("stage") or "ARRIVAL").upper()
        if st in by_stage:
            by_stage[st] += 1
        is_hold = bool(item.get("hold_flag")) or st == "RESOLUTION"
        is_risk = bool(item.get("demurrage_at_risk"))
        is_sla = bool(item.get("sla_breached"))
        is_qc_bad = str(item.get("qc_status") or "").upper() in ("FAILED", "QUARANTINE")
        if is_hold:
            on_hold += 1
        if is_risk:
            at_risk += 1
        if is_sla:
            sla_breached_count += 1
        if is_hold or is_risk or is_sla or is_qc_bad:
            exception_count += 1
        total_cost_base += float(item.get("total_cost_base") or 0.0)
        total_demurrage_base += float(item.get("demurrage_base") or 0.0)

    filtered = enriched
    if stage and stage.upper() != "ALL":
        filtered = [x for x in filtered if str(x.get("stage") or "").upper() == stage.upper()]
    if direction and direction.upper() != "ALL":
        filtered = [x for x in filtered if str(x.get("direction") or "").upper() == direction.upper()]
    if lane and lane.upper() != "ALL":
        filtered = [x for x in filtered if str(x.get("customs_lane") or "").upper() == lane.upper()]
    if hold_only:
        filtered = [
            x
            for x in filtered
            if x.get("hold_flag")
            or x.get("demurrage_at_risk")
            or x.get("sla_breached")
            or str(x.get("stage") or "").upper() == "RESOLUTION"
            or str(x.get("qc_status") or "").upper() in ("FAILED", "QUARANTINE")
        ]
    if search and search.strip():
        q = search.strip().lower()
        filtered = [
            x
            for x in filtered
            if q in str(x.get("clearance_no") or "").lower()
            or q in str(x.get("commodity") or "").lower()
            or q in str(x.get("bl_no") or "").lower()
            or q in str(x.get("container_no") or "").lower()
            or q in str(x.get("boe_number") or "").lower()
            or q in str(x.get("port_of_entry") or "").lower()
            or q in str(x.get("customs_broker") or "").lower()
        ]

    return ApiResponse(
        data={
            "items": filtered,
            "base_currency": base_curr,
            "stages": STAGES,
            "summary": {
                "total": len(enriched),
                "active": len(enriched) - by_stage["CLOSED"],
                "by_stage": by_stage,
                "on_hold": on_hold,
                "demurrage_at_risk": at_risk,
                "sla_breached": sla_breached_count,
                "exception_count": exception_count,
                "total_cost_base": round(total_cost_base, 2),
                "total_demurrage_base": round(total_demurrage_base, 2),
            },
        }
    )


@router.get(
    "/source-options",
    response_model=ApiResponse[Dict[str, Any]],
    dependencies=[Depends(require_permissions("CUSTOMS_CLEARANCE_ACCESS"))],
)
def get_source_options():
    """Live trade_shipments and containers list for 1-click dossier creation."""
    ensure_customs_schema()
    shipments = db_manager.execute_query(
        "SELECT id, shipment_no, bl_no, carrier, port_of_loading, port_of_discharge, etd, eta, customs_status FROM trade_shipments ORDER BY created_at DESC"
    )
    containers = db_manager.execute_query(
        "SELECT id, container_no, shipment_id, commodity, status FROM containers ORDER BY last_updated DESC"
    )
    return ApiResponse(data={"shipments": shipments, "containers": containers})


@router.get(
    "/{clearance_id}",
    response_model=ApiResponse[Dict[str, Any]],
    dependencies=[Depends(require_permissions("CUSTOMS_CLEARANCE_ACCESS"))],
)
def get_clearance_detail(clearance_id: str):
    ensure_customs_schema()
    row = db_manager.execute_one("SELECT * FROM customs_clearances WHERE id = ?", [clearance_id])
    if not row:
        raise HTTPException(status_code=404, detail="Customs clearance dossier not found")
    base_curr = get_base_currency()
    rates_map = get_latest_rates_map(base_curr)
    detail = _compute_metrics(row, base_curr, rates_map)
    detail["documents"] = db_manager.execute_query(
        "SELECT * FROM customs_clearance_documents WHERE clearance_id = ? ORDER BY stage, doc_name",
        [clearance_id],
    )
    detail["events"] = db_manager.execute_query(
        "SELECT * FROM customs_clearance_events WHERE clearance_id = ? ORDER BY created_at DESC",
        [clearance_id],
    )
    return ApiResponse(data=detail)


@router.post(
    "",
    response_model=ApiResponse[Dict[str, Any]],
    dependencies=[Depends(require_permissions("CUSTOMS_CLEARANCE_CREATE"))],
)
def create_clearance(payload: ClearanceCreate, current_user: Dict[str, Any] = Depends(get_current_user)):
    ensure_customs_schema()
    cid = f"CLR-{uuid.uuid4().hex[:8].upper()}"
    cnt = db_manager.execute_one("SELECT COUNT(*) AS cnt FROM customs_clearances")
    seq = int((cnt or {}).get("cnt") or 0) + 1
    cno = f"CC-{date.today().year}-{seq:04d}"
    # Guard uniqueness if previous records were deleted
    while db_manager.execute_one("SELECT id FROM customs_clearances WHERE clearance_no = ?", [cno]):
        seq += 1
        cno = f"CC-{date.today().year}-{seq:04d}"

    db_manager.execute_write(
        """
        INSERT INTO customs_clearances (
            id, clearance_no, direction, stage, priority, hold_flag,
            shipment_id, shipment_no, container_id, container_no,
            bl_no, awb_no, carrier, vessel_name, commodity, hs_code,
            origin_port, port_of_entry, terminal, etd, eta, ata,
            free_days, sla_due_date, customs_broker, customs_lane,
            currency, declared_value, assigned_to, notes
        ) VALUES (?, ?, ?, 'ARRIVAL', ?, FALSE, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        [
            cid,
            cno,
            payload.direction.upper(),
            payload.priority.upper(),
            payload.shipment_id,
            payload.shipment_no,
            payload.container_id,
            payload.container_no,
            payload.bl_no,
            payload.awb_no,
            payload.carrier,
            payload.vessel_name,
            payload.commodity.strip(),
            payload.hs_code,
            payload.origin_port,
            payload.port_of_entry,
            payload.terminal,
            payload.etd,
            payload.eta,
            payload.ata,
            max(0, int(payload.free_days or 7)),
            payload.sla_due_date,
            payload.customs_broker,
            payload.customs_lane.upper(),
            payload.currency.upper(),
            float(payload.declared_value or 0.0),
            payload.assigned_to or _actor_info(current_user)["name"],
            payload.notes,
        ],
    )
    _seed_documents(cid, verified_stages=[], submitted_stages=[])
    _record_event(
        cid,
        "CREATED",
        f"Created customs dossier {cno} for {payload.commodity} ({payload.direction.upper()}).",
        current_user,
        None,
        "ARRIVAL",
    )
    return get_clearance_detail(cid)


_EDITABLE_FIELDS = {
    "direction", "priority", "bl_no", "awb_no", "carrier", "vessel_name",
    "commodity", "hs_code", "origin_port", "port_of_entry", "terminal",
    "etd", "eta", "ata", "free_days", "sla_due_date",
    "boe_number", "customs_broker", "customs_lane", "duty_payment_status",
    "currency", "declared_value", "duty_amount", "vat_amount",
    "qc_status", "qc_inspector", "qc_cert_ref", "qc_inspected_date", "qc_notes", "inspection_fee",
    "destination_type", "destination_hub", "inland_carrier", "driver_name", "vehicle_no",
    "delivery_order_no", "dispatch_date", "haulage_cost",
    "issue_type", "issue_owner", "root_cause", "demurrage_amount",
    "resolution_status", "resolution_notes", "resolved_date",
    "release_order_no", "released_date", "assigned_to", "notes",
}


@router.patch(
    "/{clearance_id}",
    response_model=ApiResponse[Dict[str, Any]],
    dependencies=[Depends(require_permissions("CUSTOMS_CLEARANCE_EDIT"))],
)
def update_clearance(
    clearance_id: str,
    updates: Dict[str, Any],
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    ensure_customs_schema()
    existing = db_manager.execute_one("SELECT * FROM customs_clearances WHERE id = ?", [clearance_id])
    if not existing:
        raise HTTPException(status_code=404, detail="Customs clearance dossier not found")

    if str(existing.get("stage") or "").upper() == "CLOSED" and not current_user.get("is_super_admin"):
        raise HTTPException(status_code=409, detail="Closed clearance dossiers are locked. Reopen first via Resolution.")

    set_parts: List[str] = []
    params: List[Any] = []
    changed_keys: List[str] = []
    for k, v in (updates or {}).items():
        if k not in _EDITABLE_FIELDS:
            continue
        if k in ("duty_amount", "vat_amount", "inspection_fee", "demurrage_amount", "haulage_cost", "declared_value"):
            v = float(v or 0.0)
            if abs(float(existing.get(k) or 0.0) - v) < 1e-6:
                continue
        elif k == "free_days":
            v = max(0, int(v or 0))
            if int(existing.get(k) or 0) == v:
                continue
        else:
            if isinstance(v, str) and k in ("direction", "priority", "customs_lane", "duty_payment_status", "currency", "qc_status", "destination_type", "resolution_status"):
                v = v.upper()
            old_v = existing.get(k)
            if (old_v or "") == (v or ""):
                continue
        set_parts.append(f"{k} = ?")
        params.append(v)
        changed_keys.append(k)

    if not set_parts:
        return get_clearance_detail(clearance_id)

    set_parts.append("updated_at = CURRENT_TIMESTAMP")
    params.append(clearance_id)
    db_manager.execute_write(
        f"UPDATE customs_clearances SET {', '.join(set_parts)} WHERE id = ?",
        params,
    )
    _record_event(
        clearance_id,
        "UPDATED",
        f"Updated fields: {', '.join(changed_keys)}.",
        current_user,
    )
    return get_clearance_detail(clearance_id)


@router.post(
    "/{clearance_id}/transition",
    response_model=ApiResponse[Dict[str, Any]],
    dependencies=[Depends(require_permissions("CUSTOMS_CLEARANCE_EDIT"))],
)
def transition_stage(
    clearance_id: str,
    payload: ClearanceTransition,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    ensure_customs_schema()
    row = db_manager.execute_one("SELECT * FROM customs_clearances WHERE id = ?", [clearance_id])
    if not row:
        raise HTTPException(status_code=404, detail="Customs clearance dossier not found")

    cur_stage = str(row.get("stage") or "ARRIVAL").upper()
    target = str(payload.target_stage or "").upper()
    if target not in STAGES:
        raise HTTPException(status_code=400, detail=f"Invalid stage '{target}'. Must be one of {STAGES}.")
    if target == cur_stage:
        return get_clearance_detail(clearance_id)
    if target not in ALLOWED_TRANSITIONS.get(cur_stage, []):
        raise HTTPException(
            status_code=409,
            detail=f"Cannot transition directly from {cur_stage} to {target}. Allowed: {ALLOWED_TRANSITIONS.get(cur_stage, [])}.",
        )

    # Reopening CLOSED dossier requires APPROVE / super-admin
    if cur_stage == "CLOSED" and target == "RESOLUTION":
        perms = set(current_user.get("permissions") or [])
        if not current_user.get("is_super_admin") and "CUSTOMS_CLEARANCE_APPROVE" not in perms:
            raise HTTPException(status_code=403, detail="Reopening a closed clearance requires CUSTOMS_CLEARANCE_APPROVE.")

    blockers = _validate_stage_gate(row, target)
    if blockers and not (payload.override_hold and current_user.get("is_super_admin")):
        raise HTTPException(status_code=422, detail="; ".join(blockers))

    extra_sets = ["stage = ?", "updated_at = CURRENT_TIMESTAMP"]
    extra_params: List[Any] = [target]

    if target == "CUSTOMS" and not row.get("ata"):
        extra_sets.append("ata = ?")
        extra_params.append(date.today().isoformat())
    elif target == "CLOSED":
        if not row.get("released_date"):
            extra_sets.append("released_date = ?")
            extra_params.append(date.today().isoformat())
        if not row.get("release_order_no"):
            extra_sets.append("release_order_no = ?")
            extra_params.append(f"OOC-{date.today().year}-{uuid.uuid4().hex[:4].upper()}")
        extra_sets.append("hold_flag = FALSE")
    elif target == "RESOLUTION" and cur_stage == "CLOSED":
        extra_sets.append("resolution_status = 'OPEN'")

    extra_params.append(clearance_id)
    db_manager.execute_write(
        f"UPDATE customs_clearances SET {', '.join(extra_sets)} WHERE id = ?",
        extra_params,
    )
    _sync_linked_trade_records(row, target)
    msg = f"Stage moved {cur_stage} → {target}."
    if payload.note and payload.note.strip():
        msg += f" Note: {payload.note.strip()}"
    _record_event(clearance_id, "STAGE_TRANSITION", msg, current_user, cur_stage, target)
    return get_clearance_detail(clearance_id)


@router.post(
    "/{clearance_id}/hold",
    response_model=ApiResponse[Dict[str, Any]],
    dependencies=[Depends(require_permissions("CUSTOMS_CLEARANCE_EDIT"))],
)
def toggle_hold(
    clearance_id: str,
    payload: ClearanceHoldRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    ensure_customs_schema()
    row = db_manager.execute_one("SELECT * FROM customs_clearances WHERE id = ?", [clearance_id])
    if not row:
        raise HTTPException(status_code=404, detail="Customs clearance dossier not found")

    cur_stage = str(row.get("stage") or "ARRIVAL").upper()
    new_stage = "RESOLUTION" if (payload.hold_flag and payload.move_to_resolution and cur_stage != "CLOSED") else cur_stage

    db_manager.execute_write(
        """
        UPDATE customs_clearances
        SET hold_flag = ?,
            hold_reason = ?,
            issue_type = COALESCE(?, issue_type),
            resolution_status = ?,
            stage = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
        """,
        [
            bool(payload.hold_flag),
            payload.hold_reason if payload.hold_flag else None,
            payload.issue_type,
            "OPEN" if payload.hold_flag else "RESOLVED",
            new_stage,
            clearance_id,
        ],
    )
    if new_stage != cur_stage:
        _sync_linked_trade_records(row, new_stage)
    ev_type = "HOLD_PLACED" if payload.hold_flag else "HOLD_RELEASED"
    msg = (
        f"Compliance Hold placed: {payload.hold_reason or 'Review required'}"
        if payload.hold_flag
        else f"Compliance Hold cleared{': ' + payload.hold_reason if payload.hold_reason else ''}."
    )
    _record_event(clearance_id, ev_type, msg, current_user, cur_stage, new_stage)
    return get_clearance_detail(clearance_id)


@router.patch(
    "/{clearance_id}/documents/{doc_id}",
    response_model=ApiResponse[Dict[str, Any]],
    dependencies=[Depends(require_permissions("CUSTOMS_CLEARANCE_EDIT"))],
)
def update_document(
    clearance_id: str,
    doc_id: str,
    payload: DocumentUpdate,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    ensure_customs_schema()
    doc = db_manager.execute_one(
        "SELECT * FROM customs_clearance_documents WHERE id = ? AND clearance_id = ?",
        [doc_id, clearance_id],
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Compliance document not found")

    st = payload.status.upper()
    if st not in ("MISSING", "SUBMITTED", "VERIFIED", "REJECTED"):
        raise HTTPException(status_code=400, detail="Invalid document status")

    actor = _actor_info(current_user)
    db_manager.execute_write(
        """
        UPDATE customs_clearance_documents
        SET status = ?, reference_no = COALESCE(?, reference_no), notes = COALESCE(?, notes),
            verified_by = ?, verified_at = ?
        WHERE id = ?
        """,
        [
            st,
            payload.reference_no,
            payload.notes,
            actor["name"] if st == "VERIFIED" else doc.get("verified_by"),
            date.today().isoformat() if st == "VERIFIED" else doc.get("verified_at"),
            doc_id,
        ],
    )
    _record_event(
        clearance_id,
        "DOCUMENT_UPDATED",
        f"Document '{doc['doc_name']}' marked {st}" + (f" (Ref: {payload.reference_no})" if payload.reference_no else ""),
        current_user,
    )
    return get_clearance_detail(clearance_id)


@router.delete(
    "/{clearance_id}",
    response_model=ApiResponse[Dict[str, Any]],
    dependencies=[Depends(require_permissions("CUSTOMS_CLEARANCE_DELETE"))],
)
def delete_clearance(clearance_id: str, current_user: Dict[str, Any] = Depends(get_current_user)):
    ensure_customs_schema()
    row = db_manager.execute_one("SELECT * FROM customs_clearances WHERE id = ?", [clearance_id])
    if not row:
        raise HTTPException(status_code=404, detail="Customs clearance dossier not found")
    if str(row.get("stage") or "").upper() == "CLOSED" and not current_user.get("is_super_admin"):
        raise HTTPException(status_code=409, detail="Closed clearance records cannot be deleted by non-admins.")
    db_manager.execute_write("DELETE FROM customs_clearance_documents WHERE clearance_id = ?", [clearance_id])
    db_manager.execute_write("DELETE FROM customs_clearance_events WHERE clearance_id = ?", [clearance_id])
    db_manager.execute_write("DELETE FROM customs_clearances WHERE id = ?", [clearance_id])
    return ApiResponse(data={"deleted": clearance_id}, message=f"Deleted customs dossier {row['clearance_no']}")
