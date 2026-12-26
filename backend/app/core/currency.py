import json
import logging
import urllib.request
import uuid
from datetime import date, datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from .database import db_manager

logger = logging.getLogger("erp.currency")

DEFAULT_CURRENCIES: List[Dict[str, Any]] = [
    {"code": "USD", "name": "US Dollar", "symbol": "$", "decimal_places": 2, "locale": "en-US", "is_base": True, "is_active": True},
    {"code": "INR", "name": "Indian Rupee", "symbol": "₹", "decimal_places": 2, "locale": "en-IN", "is_base": False, "is_active": True},
    {"code": "EUR", "name": "Euro", "symbol": "€", "decimal_places": 2, "locale": "de-DE", "is_base": False, "is_active": True},
    {"code": "VND", "name": "Vietnamese Dong", "symbol": "₫", "decimal_places": 0, "locale": "vi-VN", "is_base": False, "is_active": True},
    {"code": "AED", "name": "UAE Dirham", "symbol": "AED", "decimal_places": 2, "locale": "en-AE", "is_base": False, "is_active": True},
    {"code": "GBP", "name": "British Pound", "symbol": "£", "decimal_places": 2, "locale": "en-GB", "is_base": False, "is_active": True},
]

# Seed baseline rates relative to 1 USD (updated automatically by sync_fx_rates)
DEFAULT_USD_RATES: Dict[str, float] = {
    "USD": 1.0,
    "INR": 84.50,
    "EUR": 0.92,
    "VND": 25450.0,
    "AED": 3.6725,
    "GBP": 0.79,
}


def ensure_currency_schema():
    """Creates currencies and exchange_rates tables idempotently and seeds defaults."""
    db_manager.execute_write(
        """
        CREATE TABLE IF NOT EXISTS currencies (
            code VARCHAR PRIMARY KEY,
            name VARCHAR NOT NULL,
            symbol VARCHAR NOT NULL,
            decimal_places INTEGER DEFAULT 2,
            locale VARCHAR DEFAULT 'en-US',
            is_base BOOLEAN DEFAULT FALSE,
            is_active BOOLEAN DEFAULT TRUE,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        """
    )
    db_manager.execute_write(
        """
        CREATE TABLE IF NOT EXISTS exchange_rates (
            id VARCHAR PRIMARY KEY,
            from_currency VARCHAR NOT NULL,
            to_currency VARCHAR NOT NULL,
            rate DOUBLE NOT NULL,
            rate_type VARCHAR DEFAULT 'MID',
            effective_date VARCHAR NOT NULL,
            source VARCHAR DEFAULT 'MANUAL',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        """
    )
    count_row = db_manager.execute_one("SELECT COUNT(*) AS cnt FROM currencies")
    if not count_row or count_row["cnt"] == 0:
        for c in DEFAULT_CURRENCIES:
            db_manager.execute_write(
                """
                INSERT INTO currencies (code, name, symbol, decimal_places, locale, is_base, is_active)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                [c["code"], c["name"], c["symbol"], c["decimal_places"], c["locale"], c["is_base"], c["is_active"]],
            )

    rate_cnt = db_manager.execute_one("SELECT COUNT(*) AS cnt FROM exchange_rates")
    if not rate_cnt or rate_cnt["cnt"] == 0:
        today = date.today().isoformat()
        for to_code, rate in DEFAULT_USD_RATES.items():
            if to_code == "USD":
                continue
            db_manager.execute_write(
                """
                INSERT INTO exchange_rates (id, from_currency, to_currency, rate, rate_type, effective_date, source)
                VALUES (?, 'USD', ?, ?, 'MID', ?, 'SEED')
                """,
                [f"FX-{uuid.uuid4().hex[:8].upper()}", to_code, rate, today],
            )


def get_base_currency() -> str:
    row = db_manager.execute_one("SELECT code FROM currencies WHERE is_base = TRUE LIMIT 1")
    return (row["code"] if row else "USD").upper()


def get_latest_rates_map(base_currency: Optional[str] = None) -> Dict[str, float]:
    """Returns {currency_code: units_per_1_base} using latest exchange_rates records."""
    base = (base_currency or get_base_currency()).upper()
    rows = db_manager.execute_query(
        """
        SELECT from_currency, to_currency, rate, effective_date, created_at
        FROM exchange_rates
        ORDER BY effective_date DESC, created_at DESC
        """
    )
    direct: Dict[Tuple[str, str], float] = {}
    for r in rows:
        pair = (str(r["from_currency"]).upper(), str(r["to_currency"]).upper())
        if pair not in direct and float(r["rate"] or 0) > 0:
            direct[pair] = float(r["rate"])

    rates: Dict[str, float] = {base: 1.0}
    # Direct from base
    for (fc, tc), val in direct.items():
        if fc == base and tc not in rates:
            rates[tc] = val
    # Inverse to base
    for (fc, tc), val in direct.items():
        if tc == base and fc not in rates and val > 0:
            rates[fc] = 1.0 / val
    # Cross via USD if base != USD
    if base != "USD" and "USD" in rates:
        usd_per_base = rates["USD"]
        for (fc, tc), val in direct.items():
            if fc == "USD" and tc not in rates:
                rates[tc] = usd_per_base * val
    return rates


def get_rate(from_currency: str, to_currency: str) -> float:
    fc = (from_currency or "USD").upper()
    tc = (to_currency or "USD").upper()
    if fc == tc:
        return 1.0
    # Check direct latest
    row = db_manager.execute_one(
        """
        SELECT rate FROM exchange_rates
        WHERE UPPER(from_currency) = ? AND UPPER(to_currency) = ?
        ORDER BY effective_date DESC, created_at DESC
        LIMIT 1
        """,
        [fc, tc],
    )
    if row and float(row["rate"] or 0) > 0:
        return float(row["rate"])
    # Check inverse
    inv = db_manager.execute_one(
        """
        SELECT rate FROM exchange_rates
        WHERE UPPER(from_currency) = ? AND UPPER(to_currency) = ?
        ORDER BY effective_date DESC, created_at DESC
        LIMIT 1
        """,
        [tc, fc],
    )
    if inv and float(inv["rate"] or 0) > 0:
        return 1.0 / float(inv["rate"])
    # Triangulate via base currency
    base = get_base_currency()
    rates = get_latest_rates_map(base)
    if fc in rates and tc in rates and rates[fc] > 0:
        return rates[tc] / rates[fc]
    return 1.0


def convert_amount(
    amount: float,
    from_currency: str,
    to_currency: str,
    override_rate: Optional[float] = None,
) -> float:
    amt = float(amount or 0.0)
    fc = (from_currency or "USD").upper()
    tc = (to_currency or "USD").upper()
    if fc == tc:
        return round(amt, 2)
    if override_rate and float(override_rate) > 0:
        rate = float(override_rate)
        # Heuristic: stored PO/SO/PI exchange_rate is often local-per-USD (> 100 for VND)
        if fc == "VND" and tc == "USD" and rate > 100:
            return round(amt / rate, 2)
        return round(amt * rate, 2)
    return round(amt * get_rate(fc, tc), 2)


def aggregate_money(
    rows: List[Dict[str, Any]],
    amount_key: str,
    currency_key: str = "currency",
    target_currency: Optional[str] = None,
) -> Tuple[float, Dict[str, float]]:
    """Safely sums mixed-currency records into (base_total, by_currency_dict)."""
    target = (target_currency or get_base_currency()).upper()
    rates_map = get_latest_rates_map(target)
    by_curr: Dict[str, float] = {}
    total_base = 0.0

    for r in rows:
        amt = float(r.get(amount_key) or 0.0)
        curr = str(r.get(currency_key) or target).upper()
        by_curr[curr] = round(by_curr.get(curr, 0.0) + amt, 2)
        if curr == target:
            total_base += amt
        elif curr in rates_map and rates_map[curr] > 0:
            total_base += amt / rates_map[curr]
        else:
            total_base += amt
    return round(total_base, 2), by_curr


def sync_fx_rates(base_currency: Optional[str] = None) -> Dict[str, Any]:
    """
    Fetches live FX rates from free no-key public APIs:
    1) https://open.er-api.com/v6/latest/{base}
    2) fallback: https://api.frankfurter.app/latest?from={base}
    Stores updated rates in `exchange_rates` table.
    """
    base = (base_currency or get_base_currency()).upper()
    active_rows = db_manager.execute_query("SELECT code FROM currencies WHERE is_active = TRUE")
    active_codes = {str(r["code"]).upper() for r in active_rows} or set(DEFAULT_USD_RATES.keys())
    today = date.today().isoformat()

    providers = [
        (f"https://open.er-api.com/v6/latest/{base}", "open.er-api.com"),
        (f"https://api.frankfurter.app/latest?from={base}", "frankfurter.app"),
    ]

    fetched_rates: Optional[Dict[str, float]] = None
    used_source = None
    errors: List[str] = []

    for url, source_name in providers:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Enterprise-ERP-FX-Sync/1.0"})
            with urllib.request.urlopen(req, timeout=8) as resp:
                payload = json.loads(resp.read().decode("utf-8"))
                rates = payload.get("rates")
                if isinstance(rates, dict) and rates:
                    fetched_rates = rates
                    used_source = source_name
                    break
        except Exception as exc:
            errors.append(f"{source_name}: {exc}")
            logger.warning("FX sync provider %s failed: %s", source_name, exc)

    if not fetched_rates:
        return {
            "synced": False,
            "baseCurrency": base,
            "source": None,
            "updatedCount": 0,
            "errors": errors,
            "message": "Unable to reach live FX providers. Existing rates preserved.",
        }

    updated: Dict[str, float] = {}
    with db_manager.transaction() as tx:
        for code in sorted(active_codes):
            if code == base:
                continue
            rate_val = fetched_rates.get(code)
            if rate_val is None or float(rate_val) <= 0:
                continue
            rate_f = float(rate_val)
            tx.execute(
                "DELETE FROM exchange_rates WHERE from_currency = ? AND to_currency = ? AND effective_date = ? AND source != 'MANUAL'",
                [base, code, today],
            )
            tx.execute(
                """
                INSERT INTO exchange_rates (id, from_currency, to_currency, rate, rate_type, effective_date, source)
                VALUES (?, ?, ?, ?, 'MID', ?, ?)
                """,
                [f"FX-{uuid.uuid4().hex[:8].upper()}", base, code, rate_f, today, f"AUTO:{used_source}"],
            )
            updated[code] = rate_f

    return {
        "synced": True,
        "baseCurrency": base,
        "source": used_source,
        "effectiveDate": today,
        "syncedAt": datetime.now(timezone.utc).isoformat(),
        "updatedCount": len(updated),
        "rates": updated,
    }
