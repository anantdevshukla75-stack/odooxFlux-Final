from fastapi import APIRouter

from app.api.v1.endpoints import (
    allocations,
    assistant,
    auth,
    bookings,
    dashboard,
    diesel,
    farmers,
    fields,
    invoices,
    jobs,
    machines,
    maintenance,
    operators,
    payroll,
    services,
    tools,
    villages,
)

api_router = APIRouter()
api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(villages.router, prefix="/villages", tags=["villages"])
api_router.include_router(farmers.router, prefix="/farmers", tags=["farmers"])
api_router.include_router(fields.router, tags=["fields"])
api_router.include_router(services.router, prefix="/rental-services", tags=["rental-services"])
api_router.include_router(machines.router, prefix="/machines", tags=["machines"])
api_router.include_router(operators.router, prefix="/operators", tags=["operators"])
api_router.include_router(bookings.router, prefix="/bookings", tags=["bookings"])
api_router.include_router(bookings.queue_router, tags=["bookings"])
api_router.include_router(allocations.router, tags=["allocation"])
api_router.include_router(jobs.router, prefix="/jobs", tags=["jobs"])
api_router.include_router(jobs.assignment_router, tags=["jobs"])
api_router.include_router(invoices.router, prefix="/invoices", tags=["invoices"])
api_router.include_router(invoices.payments_router, tags=["payments"])
api_router.include_router(dashboard.router, tags=["dashboard"])
api_router.include_router(tools.router, prefix="/tools", tags=["tools"])
api_router.include_router(tools.rentals_router, tags=["tool-rentals"])
api_router.include_router(diesel.router, prefix="/diesel-logs", tags=["diesel"])
api_router.include_router(diesel.costs_router, tags=["diesel"])
api_router.include_router(maintenance.router, tags=["maintenance"])
api_router.include_router(payroll.router, tags=["payroll"])
api_router.include_router(assistant.router, prefix="/assistant", tags=["assistant"])
