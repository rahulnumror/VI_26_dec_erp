import uuid
from datetime import date
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from typing import Optional, List, Dict, Any
from ....core.database import db_manager
from ....core.currency import (
    ensure_currency_schema,
    get_base_currency,
    get_latest_rates_map,
    get_rate,
    convert_amount,
    sync_fx_rates,
)
from ....core.deps import require_permissions
from ....models.common import ApiResponse

router = APIRouter(prefix="/currencies", tags=["Currencies & FX Rates"])


class CurrencyPayload(BaseModel):
    code: str
    name: str
    symbol: str
    decimal_places: int = 2
    locale: str = "en-US"
    is_base: bool = False
    is_active: bool = True


class CurrencyUpdatePayload(BaseModel):
    name: Optional[str] = None
    symbol: Optional[str] = None
    decimal_places: Optional[int] = None
    locale: Optional[str] = None
    is_base: Optional[bool] = None
    is_active: Optional[bool] = None


class ExchangeRatePayload(BaseModel):
    from_currency: str
    to_currency: str
    rate: float
    rate_type: str = "MID"
    effective_date: Optional[str] = None


@router.get("", response_model=ApiResponse[Dict[str, Any]])
def list_currencies(include_inactive: bool = False):
    ensure_currency_schema()
    if include_inactive:
        rows = db_manager.execute_query("SELECT * FROM currencies ORDER BY is_base DESC, code ASC")
    else:
        rows = db_manager.execute_query("SELECT * FROM currencies WHERE is_active = TRUE ORDER BY is_base DESC, code ASC")
    base = get_base_currency()
    return ApiResponse(
        data={
            "baseCurrency": base,
            "currencies": rows,
            "latestRates": get_latest_rates_map(base),
        }
    )


@router.post(
    "",
    response_model=ApiResponse[Dict[str, Any]],
    status_code=201,
    dependencies=[Depends(require_permissions("BANKMASTERS_EDIT", "ROLES_EDIT"))],
)
def upsert_currency(payload: CurrencyPayload):
    ensure_currency_schema()
    code = payload.code.strip().upper()
    if len(code) != 3 or not code.isalpha():
        raise HTTPException(status_code=400, detail="Currency code must be a 3-letter ISO-4217 code (e.g., USD, INR, EUR).")

    with db_manager.transaction() as tx:
        if payload.is_base:
            tx.execute("UPDATE currencies SET is_base = FALSE")
        existing = tx.execute("SELECT code FROM currencies WHERE code = ?", [code]).fetchone()
        if existing:
            tx.execute(
                """
                UPDATE currencies
                SET name = ?, symbol = ?, decimal_places = ?, locale = ?, is_base = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
                WHERE code = ?
                """,
                [payload.name, payload.symbol, payload.decimal_places, payload.locale, payload.is_base, payload.is_active, code],
            )
        else:
            tx.execute(
                """
                INSERT INTO currencies (code, name, symbol, decimal_places, locale, is_base, is_active)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                [code, payload.name, payload.symbol, payload.decimal_places, payload.locale, payload.is_base, payload.is_active],
            )
    row = db_manager.execute_one("SELECT * FROM currencies WHERE code = ?", [code])
    return ApiResponse(data=row, message=f"Currency {code} saved")


@router.put(
    "/{code}",
    response_model=ApiResponse[Dict[str, Any]],
    dependencies=[Depends(require_permissions("BANKMASTERS_EDIT", "ROLES_EDIT"))],
)
def update_currency(code: str, payload: CurrencyUpdatePayload):
    ensure_currency_schema()
    cc = code.strip().upper()
    existing = db_manager.execute_one("SELECT * FROM currencies WHERE code = ?", [cc])
    if not existing:
        raise HTTPException(status_code=404, detail=f"Currency {cc} not found")

    new_name = payload.name if payload.name is not None else existing["name"]
    new_sym = payload.symbol if payload.symbol is not None else existing["symbol"]
    new_dec = payload.decimal_places if payload.decimal_places is not None else existing["decimal_places"]
    new_loc = payload.locale if payload.locale is not None else existing["locale"]
    new_base = payload.is_base if payload.is_base is not None else existing["is_base"]
    new_act = payload.is_active if payload.is_active is not None else existing["is_active"]

    with db_manager.transaction() as tx:
        if new_base:
            tx.execute("UPDATE currencies SET is_base = FALSE")
            new_act = True
        tx.execute(
            """
            UPDATE currencies
            SET name = ?, symbol = ?, decimal_places = ?, locale = ?, is_base = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
            WHERE code = ?
            """,
            [new_name, new_sym, new_dec, new_loc, new_base, new_act, cc],
        )
    row = db_manager.execute_one("SELECT * FROM currencies WHERE code = ?", [cc])
    return ApiResponse(data=row, message=f"Currency {cc} updated")


@router.get("/rates", response_model=ApiResponse[Dict[str, Any]])
def list_exchange_rates(limit: int = Query(100, ge=1, le=500)):
    ensure_currency_schema()
    base = get_base_currency()
    rows = db_manager.execute_query(
        f"SELECT * FROM exchange_rates ORDER BY effective_date DESC, created_at DESC LIMIT {int(limit)}"
    )
    return ApiResponse(
        data={
            "baseCurrency": base,
            "latestRates": get_latest_rates_map(base),
            "history": rows,
        }
    )


@router.post(
    "/rates",
    response_model=ApiResponse[Dict[str, Any]],
    status_code=201,
    dependencies=[Depends(require_permissions("BANKMASTERS_EDIT", "ROLES_EDIT"))],
)
def set_exchange_rate(payload: ExchangeRatePayload):
    ensure_currency_schema()
    if payload.rate <= 0:
        raise HTTPException(status_code=400, detail="Exchange rate must be greater than 0")
    fc = payload.from_currency.strip().upper()
    tc = payload.to_currency.strip().upper()
    eff = payload.effective_date or date.today().isoformat()
    new_id = f"FX-{uuid.uuid4().hex[:8].upper()}"
    db_manager.execute_write(
        """
        INSERT INTO exchange_rates (id, from_currency, to_currency, rate, rate_type, effective_date, source)
        VALUES (?, ?, ?, ?, ?, ?, 'MANUAL')
        """,
        [new_id, fc, tc, float(payload.rate), payload.rate_type.upper(), eff],
    )
    row = db_manager.execute_one("SELECT * FROM exchange_rates WHERE id = ?", [new_id])
    return ApiResponse(data=row, message=f"Manual FX rate saved: 1 {fc} = {payload.rate} {tc}")


@router.post(
    "/sync",
    response_model=ApiResponse[Dict[str, Any]],
    dependencies=[Depends(require_permissions("BANKMASTERS_EDIT", "ROLES_EDIT"))],
)
def trigger_fx_sync(base_currency: Optional[str] = None):
    ensure_currency_schema()
    result = sync_fx_rates(base_currency)
    return ApiResponse(
        data=result,
        message=result.get("message") or f"Synced {result.get('updatedCount', 0)} FX rates from {result.get('source')}",
    )


@router.get("/convert", response_model=ApiResponse[Dict[str, Any]])
def convert_currency(
    amount: float = Query(...),
    from_currency: str = Query(..., alias="from"),
    to_currency: str = Query(..., alias="to"),
):
    ensure_currency_schema()
    fc = from_currency.strip().upper()
    tc = to_currency.strip().upper()
    rate = get_rate(fc, tc)
    converted = convert_amount(amount, fc, tc)
    return ApiResponse(
        data={
            "amount": amount,
            "from": fc,
            "to": tc,
            "rate": rate,
            "converted": converted,
        }
    )
