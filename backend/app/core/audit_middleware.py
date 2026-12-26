import logging
import uuid
from datetime import datetime
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request

from .database import db_manager
from .security import decode_access_token

logger = logging.getLogger("soilex.audit")

MUTATING_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
SKIP_PREFIXES = (
    "/api/v1/auth/login",
    "/api/v1/currencies/sync",
    "/api/v1/docs",
    "/openapi.json",
)


class AuditTrailMiddleware(BaseHTTPMiddleware):
    """Automatically records every mutating API request into admin_access_logs."""

    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)

        try:
            method = request.method.upper()
            path = request.url.path
            if method not in MUTATING_METHODS or not path.startswith("/api/v1/"):
                return response
            if any(path.startswith(p) for p in SKIP_PREFIXES):
                return response
            if response.status_code >= 500:
                return response

            user_label = "Anonymous"
            auth_hdr = request.headers.get("authorization") or ""
            if auth_hdr.lower().startswith("bearer "):
                token = auth_hdr[7:].strip()
                payload = decode_access_token(token)
                if payload:
                    user_label = payload.get("email") or payload.get("sub") or "Authenticated"

            parts = [p for p in path.replace("/api/v1/", "").split("/") if p]
            model_name = (parts[0] if parts else "API").replace("-", "_").upper()
            event = f"{method}_{response.status_code}"
            client_ip = request.client.host if request.client else "127.0.0.1"
            now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            log_id = f"AUD-{uuid.uuid4().hex[:8].upper()}"

            db_manager.execute_write(
                """
                INSERT INTO admin_access_logs (id, date_time, user_name, model_name, event, url, ip_address)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                [log_id, now_str, user_label, model_name, event, path, client_ip],
            )
        except Exception as exc:
            logger.debug("Audit log skipped: %s", exc)

        return response
