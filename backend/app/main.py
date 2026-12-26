import asyncio
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .core.config import settings
from .core.database import db_manager
from .core.audit_middleware import AuditTrailMiddleware
from .core.module_gate_middleware import ModuleGateMiddleware
from .core.security_middleware import SecurityHardeningMiddleware
from .core.currency import ensure_currency_schema, sync_fx_rates
from .db.schema_migration import init_db_schema
from .db.seed_data import seed_database
from .api.v1.api import api_router
from .api.v1.endpoints.studio import ensure_studio_schema, get_studio_settings

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("soilex.app")


async def _daily_fx_sync_loop():
    """Runs live FX auto-sync once at startup (if enabled in Settings Studio) and every 24h thereafter."""
    await asyncio.sleep(3)
    while True:
        try:
            studio = get_studio_settings()
            if studio.get("fx_auto_sync", True):
                result = await asyncio.to_thread(sync_fx_rates, studio.get("base_currency") or "USD")
                logger.info(
                    "FX auto-sync: synced=%s source=%s updated=%s",
                    result.get("synced"),
                    result.get("source"),
                    result.get("updatedCount"),
                )
        except Exception as exc:
            logger.warning("FX auto-sync loop skipped: %s", exc)
        await asyncio.sleep(60 * 60 * 24)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Initialize schema and seed DuckDB
    logger.info("Starting ERP API...")
    init_db_schema()
    seed_database()
    ensure_currency_schema()
    ensure_studio_schema()
    fx_task = asyncio.create_task(_daily_fx_sync_loop())
    logger.info("ERP Backend ready on port 8000 with DuckDB data engine!")
    yield
    # Shutdown: Cancel background sync & close database
    fx_task.cancel()
    try:
        await fx_task
    except asyncio.CancelledError:
        pass
    logger.info("Shutting down ERP API...")
    db_manager.close()

_is_prod = settings.ENV == "production"
app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="Enterprise Backend for SOILEX Life Science (Whole Spices, Agro Commodities & Animal Feed). Uses embedded DuckDB with seamless on-prem migration abstraction.",
    openapi_url=None if _is_prod else f"{settings.API_V1_STR}/openapi.json",
    docs_url=None if _is_prod else "/docs",
    redoc_url=None if _is_prod else "/redoc",
    lifespan=lifespan
)

# Order matters: Starlette runs the LAST added middleware FIRST (outermost).
# Desired order: CORSMiddleware -> SecurityHardeningMiddleware -> ModuleGateMiddleware -> AuditTrailMiddleware -> Routes
app.add_middleware(AuditTrailMiddleware)
app.add_middleware(ModuleGateMiddleware)
app.add_middleware(SecurityHardeningMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount API routers
app.include_router(api_router, prefix=settings.API_V1_STR)

@app.get(f"{settings.API_V1_STR}/health", tags=["Health"])
def health_check():
    import shutil
    db_ok = False
    try:
        row = db_manager.execute_one("SELECT 1 AS ok")
        db_ok = bool(row and row.get("ok") == 1)
    except Exception:
        db_ok = False
    disk = shutil.disk_usage(".")
    return {
        "status": "online" if db_ok else "degraded",
        "databaseConnected": db_ok,
        "env": settings.ENV,
        "service": "ERP Backend",
        "version": settings.VERSION,
        "databaseEngine": settings.DATABASE_TYPE,
        "freeDiskGb": round(disk.free / (1024 ** 3), 2),
    }

@app.get("/", include_in_schema=False)
def root():
    return {
        "message": "Welcome to SOILEX Life Science ERP API. Navigate to /docs for interactive Swagger UI.",
        "docsUrl": "/docs",
        "health": f"{settings.API_V1_STR}/health"
    }
