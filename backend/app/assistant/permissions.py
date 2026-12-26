"""Authoritative role-based permission matrix for assistant intents.

Mirrors backend FastAPI endpoint require_roles(...) guards exactly.
There is NO farmer login role in this repository.
"""

from app.assistant.schemas import AssistantIntent
from app.models.user import UserRole

ALL_STAFF = frozenset({
    UserRole.ADMIN.value,
    UserRole.MANAGER.value,
    UserRole.OPERATOR.value,
    UserRole.MECHANIC.value,
})

ADMIN_MANAGER = frozenset({UserRole.ADMIN.value, UserRole.MANAGER.value})
ADMIN_MANAGER_MECHANIC = frozenset({
    UserRole.ADMIN.value,
    UserRole.MANAGER.value,
    UserRole.MECHANIC.value,
})
ADMIN_MANAGER_OPERATOR = frozenset({
    UserRole.ADMIN.value,
    UserRole.MANAGER.value,
    UserRole.OPERATOR.value,
})

INTENT_ALLOWED_ROLES: dict[AssistantIntent, frozenset[str]] = {
    "navigation": ALL_STAFF,
    "create_booking": ADMIN_MANAGER,
    "check_availability": ADMIN_MANAGER,
    "job_completion": ADMIN_MANAGER_OPERATOR,
    "diesel_entry": ADMIN_MANAGER_OPERATOR,
    "breakdown_report": ALL_STAFF,
    "machine_status": ALL_STAFF,
    "revenue_report": ADMIN_MANAGER,
    "booking_report": ADMIN_MANAGER,
    "operator_hours": ADMIN_MANAGER,
    "outstanding_dues": ADMIN_MANAGER,
    "general_question": ALL_STAFF,
    "unknown": ALL_STAFF,
}

# Navigation targets permitted per role (mirrors frontend/src/utils/roleRoutes.js)
PAGE_ROUTES: dict[str, tuple[str, frozenset[str]]] = {
    "dashboard": ("/", ADMIN_MANAGER),
    "bookings": ("/bookings", ADMIN_MANAGER),
    "new_booking": ("/bookings/new", ADMIN_MANAGER),
    "schedule": ("/schedule", ADMIN_MANAGER),
    "farmers": ("/farmers", ADMIN_MANAGER),
    "services": ("/services", ALL_STAFF),
    "machines": ("/machines", ADMIN_MANAGER_MECHANIC),
    "operators": ("/operators", ADMIN_MANAGER),
    "jobs": ("/jobs", ADMIN_MANAGER_OPERATOR),
    "invoices": ("/invoices", ADMIN_MANAGER),
    "tools": ("/tools", ADMIN_MANAGER_MECHANIC),
    "diesel": ("/diesel", ADMIN_MANAGER_MECHANIC),
    "diesel_new": ("/diesel/new", ADMIN_MANAGER_OPERATOR),
    "maintenance": ("/maintenance", ADMIN_MANAGER_MECHANIC),
    "breakdowns": ("/breakdowns", ADMIN_MANAGER_MECHANIC),
    "spare_parts": ("/spare-parts", ADMIN_MANAGER_MECHANIC),
    "operator_pay": ("/operator-pay", ADMIN_MANAGER),
    "subsidy_claims": ("/subsidy-claims", ADMIN_MANAGER),
    "reports": ("/reports", ADMIN_MANAGER),
}


def is_intent_allowed(role: str, intent: AssistantIntent) -> bool:
    allowed = INTENT_ALLOWED_ROLES.get(intent, frozenset())
    return role in allowed


def resolve_navigation_route(role: str, target_page: str | None) -> tuple[str | None, bool]:
    """Return (route, permitted). If unknown page, returns (None, True)."""
    if not target_page:
        return None, True
    key = target_page.strip().lower().replace("-", "_").replace(" ", "_")
    aliases = {
        "home": "dashboard",
        "booking": "bookings",
        "create_booking": "new_booking",
        "queue": "bookings",
        "calendar": "schedule",
        "farmer": "farmers",
        "catalogue": "services",
        "catalog": "services",
        "machine": "machines",
        "fleet": "machines",
        "operator": "operators",
        "job": "jobs",
        "invoice": "invoices",
        "payments": "invoices",
        "dues": "invoices",
        "tool": "tools",
        "small_tools": "tools",
        "diesel_logs": "diesel",
        "log_diesel": "diesel_new",
        "diesel_entry": "diesel_new",
        "breakdown": "breakdowns",
        "spare": "spare_parts",
        "parts": "spare_parts",
        "payroll": "operator_pay",
        "pay": "operator_pay",
        "subsidy": "subsidy_claims",
        "report": "reports",
        "analytics": "reports",
    }
    key = aliases.get(key, key)
    entry = PAGE_ROUTES.get(key)
    if not entry:
        return None, True
    route, allowed_roles = entry
    return (route, role in allowed_roles)
