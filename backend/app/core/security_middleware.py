import time
from collections import defaultdict, deque
from typing import Deque, Dict

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

from .config import settings

# In-memory sliding-window login rate limiter (per client IP)
_LOGIN_ATTEMPTS: Dict[str, Deque[float]] = defaultdict(deque)
_MAX_LOGIN_PER_WINDOW = 15
_WINDOW_SECONDS = 60.0


class SecurityHardeningMiddleware(BaseHTTPMiddleware):
    """Adds standard HTTP security headers and rate-limits /auth/login against brute-force attacks."""

    async def dispatch(self, request: Request, call_next):
        if request.method.upper() == "POST" and request.url.path.rstrip("/") == "/api/v1/auth/login":
            client_ip = request.client.host if request.client else "unknown"
            now = time.monotonic()
            bucket = _LOGIN_ATTEMPTS[client_ip]
            while bucket and (now - bucket[0]) > _WINDOW_SECONDS:
                bucket.popleft()
            if len(bucket) >= _MAX_LOGIN_PER_WINDOW:
                return JSONResponse(
                    status_code=429,
                    content={
                        "success": False,
                        "code": "RATE_LIMITED",
                        "detail": "Too many login attempts. Please wait 60 seconds and try again.",
                    },
                )
            bucket.append(now)

        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        if settings.ENV == "production":
            response.headers.setdefault(
                "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
            )
        return response
