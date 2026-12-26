"""Repeatable seed data for development/demo.

Idempotency: every seeded row gets a deterministic UUID (uuid5 of a stable name),
so re-running the seed never duplicates data.

Run from backend/:
    uv run python -m app.db.seed
"""

import uuid
from collections.abc import Callable
from decimal import Decimal

from sqlmodel import Session

from app.core.security import hash_password
from app.db.session import engine
from app.models.farmer import Farmer
from app.models.fleet import Machine, Operator
from app.models.field import FarmerField
from app.models.maintenance import SparePart
from app.models.service import RentalService
from app.models.tool import Tool
from app.models.user import User, UserRole
from app.models.village import Village

# Fixed namespace so uuid5 IDs are stable across machines and re-runs.
SEED_NAMESPACE = uuid.UUID("6f1a2d3e-4b5c-4d6e-8f90-000000000001")


def seed_id(name: str) -> uuid.UUID:
    return uuid.uuid5(SEED_NAMESPACE, name)


def get_or_create(session: Session, model, obj_id: uuid.UUID, **values):
    """Insert a row with a fixed PK if absent; skip it if the seed already ran."""
    obj = session.get(model, obj_id)
    if obj is None:
        obj = model(id=obj_id, **values)
        session.add(obj)
        return obj, True
    return obj, False


def seed_rental_services(session: Session) -> tuple[int, int]:
    """Baseline catalogue and rates from the challenge (PLAN.md 1.2)."""
    services: list[tuple[str, dict]] = [
        (
            "service:tractor-rotavator",
            {
                "name": "Tractor + Rotavator",
                "description": "Tractor with rotavator; operator and diesel included.",
                "billing_unit": "hour",
                "base_rate": Decimal("1000.00"),
                "requires_machine": True,
                "requires_operator": True,
            },
        ),
        (
            "service:seed-drill",
            {
                "name": "Seed Drill",
                "description": "Seed drill pulled by tractor; operator included.",
                "billing_unit": "acre",
                "base_rate": Decimal("900.00"),
                "requires_machine": True,
                "requires_operator": True,
            },
        ),
        (
            "service:combine-harvester",
            {
                "name": "Combine Harvester",
                "description": "Self-propelled harvester; operator included.",
                "billing_unit": "acre",
                "base_rate": Decimal("2000.00"),
                "requires_machine": True,
                "requires_operator": True,
            },
        ),
        (
            "service:small-tools",
            {
                "name": "Small Tools",
                "description": "Battery sprayers and water pumps; deposit required.",
                "billing_unit": "day",
                "base_rate": Decimal("300.00"),
                "requires_machine": False,
                "requires_operator": False,
            },
        ),
    ]

    created = 0
    for key, values in services:
        _, is_new = get_or_create(session, RentalService, seed_id(key), **values)
        created += int(is_new)
    return created, len(services)


# Representative subset of villages near Indore (demo assumption).
VILLAGE_NAMES = [
    "Simrol",
    "Hatod",
    "Depalpur",
    "Betma",
    "Sanwer",
    "Mhow",
    "Rau",
    "Mangliya",
]


def seed_villages(session: Session) -> tuple[int, int]:
    created = 0
    for name in VILLAGE_NAMES:
        _, is_new = get_or_create(
            session,
            Village,
            seed_id(f"village:{name}"),
            name=name,
            district="Indore",
            state="Madhya Pradesh",
        )
        created += int(is_new)
    return created, len(VILLAGE_NAMES)


# Demo farmers and their fields (acres). Farmer 01 + "North Field" (3.5 acres)
# matches PLAN.md acceptance Scenario 1. Phones are clearly synthetic.
DEMO_FARMERS = [
    (
        "Ramesh Patel",
        "9700000001",
        "Simrol",
        [
            ("North Field", "3.500", "Near the canal"),
            ("Canal Field", "2.000", None),
        ],
    ),
    ("Sunita Devi", "9700000002", "Hatod", [("East Field", "4.250", None)]),
    (
        "Mangal Singh",
        "9700000003",
        "Depalpur",
        [
            ("West Field", "1.750", None),
            ("River Field", "2.500", "Low-lying land near the river"),
        ],
    ),
    ("Kailash Yadav", "9700000004", "Betma", [("Home Field", "5.000", None)]),
    ("Gopal Patidar", "9700000005", "Sanwer", [("Well Field", "3.000", None)]),
    ("Anita Bai", "9700000006", "Mhow", [("Back Field", "2.250", None)]),
]


def seed_farmers_and_fields(session: Session) -> tuple[int, int]:
    created_farmers = 0
    created_fields = 0
    total_fields = 0

    for i, (name, phone, village, fields) in enumerate(DEMO_FARMERS, start=1):
        farmer_id = seed_id(f"farmer:{i:02d}")
        village_id = seed_id(f"village:{village}")
        _, is_new = get_or_create(
            session,
            Farmer,
            farmer_id,
            full_name=name,
            phone=phone,
            village_id=village_id,
            preferred_language="hi",
        )
        created_farmers += int(is_new)

        for j, (field_name, acres, note) in enumerate(fields, start=1):
            total_fields += 1
            values = {
                "name": field_name,
                "area_acres": Decimal(acres),
                "farmer_id": farmer_id,
                "village_id": village_id,
            }
            if note:
                values["location_note"] = note
            _, is_new = get_or_create(
                session,
                FarmerField,
                seed_id(f"field:{i:02d}-{j:02d}"),
                **values,
            )
            created_fields += int(is_new)

    return created_farmers + created_fields, len(DEMO_FARMERS) + total_fields


def seed_machines(session: Session) -> tuple[int, int]:
    """Fleet baseline from the challenge: 8 tractors, 5 seed drills,
    2 combine harvesters, 2 straw reapers (names/meters are demo assumptions).

    Note: the catalogue has no rental service for straw reapers yet, so their
    compatible_service_id stays NULL (OD-04-adjacent; not silently decided).
    """
    service_keys = {
        "tractor": "service:tractor-rotavator",
        "seed_drill": "service:seed-drill",
        "combine_harvester": "service:combine-harvester",
    }
    fleet = [
        ("tractor", "TR", 8, "Tractor"),
        ("seed_drill", "SD", 5, "Seed Drill"),
        ("combine_harvester", "CH", 2, "Combine Harvester"),
        ("straw_reaper", "SR", 2, "Straw Reaper"),
    ]

    created = 0
    total = 0
    index = 0
    for machine_type, prefix, count, label in fleet:
        for number in range(1, count + 1):
            index += 1
            total += 1
            asset_code = f"{prefix}-{number:03d}"
            meter_hours = Decimal("1200") + Decimal(index) * Decimal("47.50")
            # CH-002 is deliberately past its service threshold for demos.
            next_due = (
                meter_hours - Decimal("20")
                if asset_code == "CH-002"
                else meter_hours + Decimal("250")
            )
            _, is_new = get_or_create(
                session,
                Machine,
                seed_id(f"machine:{asset_code}"),
                asset_code=asset_code,
                name=f"{label} {number:02d}",
                machine_type=machine_type,
                compatible_service_id=(
                    seed_id(service_keys[machine_type])
                    if machine_type in service_keys
                    else None
                ),
                current_meter_hours=meter_hours,
                status="available",
                next_service_due_hours=next_due,
                village_id=seed_id(f"village:{VILLAGE_NAMES[index % len(VILLAGE_NAMES)]}"),
            )
            created += int(is_new)
    return created, total


# Ten operators per the challenge baseline; sequential phones are clearly synthetic.
OPERATOR_NAMES = [
    "Ramesh Kumar",
    "Suresh Patidar",
    "Mahesh Yadav",
    "Dinesh Jat",
    "Vikram Solanki",
    "Ajay Chouhan",
    "Sanjay Verma",
    "Nitin Rathore",
    "Pankaj Meena",
    "Harsh Dubey",
]


def seed_operators(session: Session) -> tuple[int, int]:
    created = 0
    for i, name in enumerate(OPERATOR_NAMES, start=1):
        _, is_new = get_or_create(
            session,
            Operator,
            seed_id(f"operator:{i:02d}"),
            full_name=name,
            phone=f"98000000{i:02d}",
            status="available",
            hourly_rate=None,  # OD-11 wage policy is open
            home_village_id=seed_id(f"village:{VILLAGE_NAMES[i % len(VILLAGE_NAMES)]}"),
        )
        created += int(is_new)
    return created, len(OPERATOR_NAMES)


def seed_tools(session: Session) -> tuple[int, int]:
    """Small-tools store: battery sprayers and water pumps (demo assumption)."""
    tool_types = [
        ("Battery Sprayer 16L", "TS", 6),
        ("Water Pump 2HP", "TP", 4),
    ]

    created = 0
    total = 0
    for label, prefix, count in tool_types:
        for number in range(1, count + 1):
            total += 1
            asset_code = f"{prefix}-{number:03d}"
            _, is_new = get_or_create(
                session,
                Tool,
                seed_id(f"tool:{asset_code}"),
                asset_code=asset_code,
                name=label,
                status="available",
                condition="Good",
                daily_rate=Decimal("300.00"),
                default_deposit=None,  # OD-10 deposit policy is open
            )
            created += int(is_new)
    return created, total


def seed_spare_parts(session: Session) -> tuple[int, int]:
    """Demo spare-parts inventory (demo assumption; challenge gives no specifics)."""
    parts = [
        ("SP-OIL-ENG-5W30", "Engine Oil 5W-30", "litre", "40", "10", "380"),
        ("SP-FLT-OIL", "Oil Filter", "piece", "8", "4", "250"),
        ("SP-FLT-AIR", "Air Filter", "piece", "6", "3", "320"),
        ("SP-BLT-DRV", "Drive Belt", "piece", "4", "2", "850"),
        ("SP-HYD-OIL", "Hydraulic Oil", "litre", "25", "8", "450"),
        ("SP-TYRE-TUBE", "Tyre Tube", "piece", "5", "2", "950"),
    ]

    created = 0
    for sku, name, unit, qty, reorder, cost in parts:
        _, is_new = get_or_create(
            session,
            SparePart,
            seed_id(f"part:{sku}"),
            sku=sku,
            name=name,
            quantity_on_hand=Decimal(qty),
            reorder_level=Decimal(reorder),
            unit=unit,
            unit_cost=Decimal(cost),
        )
        created += int(is_new)
    return created, len(parts)


# Demo staff accounts (demo-only passwords; never use in production).
DEMO_USERS = [
    ("Demo Admin", "9900000001", UserRole.ADMIN.value, "admin1234", None),
    ("Demo Manager", "9900000002", UserRole.MANAGER.value, "manager1234", None),
    ("Demo Operator", "9900000003", UserRole.OPERATOR.value, "operator1234", "operator:01"),
    ("Demo Mechanic", "9900000004", UserRole.MECHANIC.value, "mechanic1234", None),
]


def seed_users(session: Session) -> tuple[int, int]:
    """Seed one demo account per staff role with Argon2id password hashes."""
    created = 0
    for full_name, phone, role, password, operator_key in DEMO_USERS:
        _, is_new = get_or_create(
            session,
            User,
            seed_id(f"user:{role}"),
            full_name=full_name,
            phone=phone,
            password_hash=hash_password(password),
            role=role,
            operator_id=seed_id(operator_key) if operator_key else None,
            is_active=True,
        )
        created += int(is_new)
    return created, len(DEMO_USERS)


def run_seed(seeders: list[Callable[[Session], tuple[int, int]]]) -> None:
    if engine is None:
        raise RuntimeError(
            "DATABASE_URL is not configured. Set it in backend/.env before seeding."
        )

    with Session(engine) as session:
        try:
            for seeder in seeders:
                created, total = seeder(session)
                print(f"{seeder.__name__}: {created} new / {total} total")
            session.commit()
        except Exception:
            session.rollback()
            raise


def main() -> None:
    run_seed(
        [
            seed_rental_services,
            seed_villages,
            seed_farmers_and_fields,
            seed_machines,
            seed_operators,
            seed_users,
            seed_tools,
            seed_spare_parts,
        ]
    )


if __name__ == "__main__":
    main()
