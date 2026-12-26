from fastapi import APIRouter, Depends
from ...core.deps import get_current_user
from .endpoints import (
    auth,
    dashboard,
    products,
    trade,
    partners,
    employees,
    attendance,
    payroll,
    calendar,
    tasks,
    reports,
    admin,
    recruitment,
    performance,
    procurement,
    finance,
    assets,
    inventory,
    operations,
    proforma_invoices,
    transactions,
    accounts,
    currencies,
    studio,
    pdf,
    docs,
    attachments,
    search,
    platform,
    enterprise,
    builder,
    workspace_ux,
    customs_clearance,
)

api_router = APIRouter()

# Authentication router handles public /login & /config, plus auth-gated /me, /switch, /users
api_router.include_router(auth.router)

# Public studio branding & uploaded asset routes (non-sensitive), with auth inside mutating routes
api_router.include_router(studio.router)

# Global authentication barrier across ALL enterprise business routers
_auth_deps = [Depends(get_current_user)]

api_router.include_router(currencies.router, dependencies=_auth_deps)
api_router.include_router(pdf.router, dependencies=_auth_deps)
api_router.include_router(docs.router, dependencies=_auth_deps)
api_router.include_router(attachments.router, dependencies=_auth_deps)
api_router.include_router(search.router, dependencies=_auth_deps)
api_router.include_router(platform.router, dependencies=_auth_deps)
api_router.include_router(enterprise.router, dependencies=_auth_deps)
api_router.include_router(builder.router, dependencies=_auth_deps)
api_router.include_router(workspace_ux.router, dependencies=_auth_deps)
api_router.include_router(customs_clearance.router, dependencies=_auth_deps)

api_router.include_router(dashboard.router, dependencies=_auth_deps)
api_router.include_router(products.router, dependencies=_auth_deps)
api_router.include_router(trade.router, dependencies=_auth_deps)
api_router.include_router(partners.router, dependencies=_auth_deps)
api_router.include_router(employees.router, dependencies=_auth_deps)
api_router.include_router(attendance.router, dependencies=_auth_deps)
api_router.include_router(attendance.overtime_router, dependencies=_auth_deps)
api_router.include_router(payroll.router, dependencies=_auth_deps)
api_router.include_router(calendar.router, dependencies=_auth_deps)
api_router.include_router(tasks.router, dependencies=_auth_deps)
api_router.include_router(reports.router, dependencies=_auth_deps)
api_router.include_router(admin.router, dependencies=_auth_deps)
api_router.include_router(recruitment.router, dependencies=_auth_deps)
api_router.include_router(performance.router, dependencies=_auth_deps)
api_router.include_router(procurement.router, dependencies=_auth_deps)
api_router.include_router(finance.router, dependencies=_auth_deps)
api_router.include_router(assets.router, dependencies=_auth_deps)
api_router.include_router(inventory.router, prefix="/inventory", tags=["Warehouse & Inventory"], dependencies=_auth_deps)
api_router.include_router(operations.router, prefix="/operations", tags=["Operations & Order Execution"], dependencies=_auth_deps)
api_router.include_router(proforma_invoices.router, dependencies=_auth_deps)
api_router.include_router(transactions.router, dependencies=_auth_deps)
api_router.include_router(accounts.router, dependencies=_auth_deps)
