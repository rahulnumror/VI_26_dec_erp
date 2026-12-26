import json
import logging
import time
from typing import Dict, Optional, Tuple

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

from .database import db_manager

logger = logging.getLogger("soilex.module_gate")

# Always-reachable system/platform prefixes (never blocked even if business modules are off)
ALWAYS_ALLOWED_PREFIXES: Tuple[str, ...] = (
    "/api/v1/auth",
    "/api/v1/studio",
    "/api/v1/docs",
    "/api/v1/health",
    "/api/v1/currencies",
    "/api/v1/admin",
    "/api/v1/search",
    "/api/v1/links",
    "/api/v1/attachments",
    "/api/v1/platform",
    "/api/v1/builder",
    "/api/v1/enterprise",
    "/api/v1/pdf",
    "/api/v1/reports/audit-logs",
    "/api/v1/dashboard/executive-summary",
    "/api/v1/dashboard/presentation-charts",
)

# Specific sub-route overrides (checked BEFORE general prefix map)
SPECIFIC_ROUTE_FLAGS: Tuple[Tuple[str, str], ...] = (
    ("/api/v1/dashboard/import-summary", "import_dashboard"),
    ("/api/v1/operations/driver-entries", "driver_entry"),
    ("/api/v1/reports/client-audits", "visits"),
    ("/api/v1/reports/export-revenue", "reports"),
)

# Direct 1-to-1 router prefix -> Settings Studio module_flags key
PREFIX_MODULE_FLAGS: Tuple[Tuple[str, str], ...] = (
    ("/api/v1/proforma-invoices", "proforma_invoice"),
    ("/api/v1/procurement", "procurement"),
    ("/api/v1/operations", "operations"),
    ("/api/v1/customs-clearance", "customs_clearance"),
    ("/api/v1/inventory", "inventory"),
    ("/api/v1/finance", "finance"),
    ("/api/v1/transactions", "transactions"),
    ("/api/v1/accounts", "accounts"),
    ("/api/v1/products", "products"),
    ("/api/v1/partners", "partners"),
    ("/api/v1/employees", "hr"),
    ("/api/v1/attendance", "hr"),
    ("/api/v1/overtime", "hr"),
    ("/api/v1/payroll", "payroll"),
    ("/api/v1/assets", "assets"),
    ("/api/v1/performance", "performance"),
    ("/api/v1/recruitment", "recruitment"),
    ("/api/v1/tasks", "workspace"),
    ("/api/v1/calendar", "calendar"),
)

_CACHE: Dict[str, object] = {"ts": 0.0, "flags": {}}
_CACHE_TTL_SECONDS = 2.0


def invalidate_module_flags_cache() -> None:
    """Clears the in-memory module_flags cache immediately after Settings Studio saves."""
    _CACHE["ts"] = 0.0
    _CACHE["flags"] = {}


def _get_module_flags() -> Dict[str, bool]:
    now = time.monotonic()
    cached = _CACHE.get("flags")
    if isinstance(cached, dict) and (now - float(_CACHE.get("ts") or 0.0)) < _CACHE_TTL_SECONDS and cached:
        return cached
    try:
        row = db_manager.execute_one(
            "SELECT value_json FROM erp_studio_settings WHERE key = 'module_flags'"
        )
        raw = json.loads(row["value_json"]) if row and row.get("value_json") else {}
        flags = raw if isinstance(raw, dict) else {}
    except Exception as exc:
        logger.debug("Module gate DB read skipped (table may not exist yet): %s", exc)
        flags = {}
    _CACHE["ts"] = now
    _CACHE["flags"] = flags
    return flags


def _matches_prefix(path: str, prefix: str) -> bool:
    return path == prefix or path.startswith(prefix + "/")


def resolve_required_module(path: str, query_params: Dict[str, str]) -> Tuple[Optional[str], Optional[str]]:
    """
    Returns (disabled_module_key, detail_message) if the request must be blocked,
    or (None, None) if allowed.
    """
    if not path.startswith("/api/v1/"):
        return None, None

    for prefix in ALWAYS_ALLOWED_PREFIXES:
        if _matches_prefix(path, prefix):
            return None, None

    flags = _get_module_flags()
    if not flags:
        return None, None

    # Shared Trade router: handles both Export & Import contracts/shipments/containers
    if _matches_prefix(path, "/api/v1/trade"):
        exp_on = bool(flags.get("export", True))
        imp_on = bool(flags.get("import", True))
        trade_type = str(query_params.get("type") or "").strip().upper()
        if trade_type == "EXPORT" and not exp_on:
            return "export", "Module 'export' is disabled in Settings Studio."
        if trade_type == "IMPORT" and not imp_on:
            return "import", "Module 'import' is disabled in Settings Studio."
        if not exp_on and not imp_on:
            return "export/import", "Both 'export' and 'import' modules are disabled in Settings Studio."
        return None, None

    for prefix, flag_key in SPECIFIC_ROUTE_FLAGS:
        if _matches_prefix(path, prefix):
            if flag_key in flags and not bool(flags[flag_key]):
                return flag_key, f"Module '{flag_key}' is disabled in Settings Studio."
            return None, None

    for prefix, flag_key in PREFIX_MODULE_FLAGS:
        if _matches_prefix(path, prefix):
            if flag_key in flags and not bool(flags[flag_key]):
                return flag_key, f"Module '{flag_key}' is disabled in Settings Studio."
            return None, None

    return None, None


class ModuleGateMiddleware(BaseHTTPMiddleware):
    """Enforces Settings Studio module_flags on backend API routes (403 MODULE_DISABLED)."""

    async def dispatch(self, request: Request, call_next):
        if request.method.upper() == "OPTIONS":
            return await call_next(request)

        disabled_mod, detail = resolve_required_module(request.url.path, dict(request.query_params))
        if disabled_mod:
            return JSONResponse(
                status_code=403,
                content={
                    "success": False,
                    "code": "MODULE_DISABLED",
                    "module": disabled_mod,
                    "detail": detail,
                },
            )

        return await call_next(request)
