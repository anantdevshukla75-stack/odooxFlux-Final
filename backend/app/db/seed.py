"""Repeatable seed data for development/demo.

Idempotency:
- Every seeded row gets a deterministic UUID (uuid5 of a stable name).
- Before inserting, each seeder checks the existing PK and natural/unique key
  (e.g. ``(name, district, state)``, ``phone``, ``asset_code``, ``sku``,
  ``booking_code``, ``invoice_number``), so re-running never duplicates rows.
- A fixed ``random.Random(42)`` seed and fixed UTC anchor timestamp ensure
  reproducible values across runs and machines.

Run from backend/:
    uv run python -m app.db.seed
"""

from __future__ import annotations

import random
import uuid
from collections.abc import Callable
from datetime import datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from functools import lru_cache
from typing import Any

from sqlmodel import Session, select
from sqlalchemy import text

from app.core.security import hash_password
from app.db.session import engine
from app.models.assignment import MachineAssignment
from app.models.booking import Booking
from app.models.farmer import Farmer
from app.models.field import FarmerField
from app.models.fleet import Machine, Operator
from app.models.invoice import Invoice, InvoiceItem, Payment
from app.models.job import DieselLog, Job
from app.models.maintenance import MaintenanceRecord, SparePart
from app.models.service import RentalService
from app.models.tool import Tool
from app.models.user import User, UserRole
from app.models.village import Village

# Fixed namespace so uuid5 IDs are stable across machines and re-runs.
SEED_NAMESPACE = uuid.UUID("6f1a2d3e-4b5c-4d6e-8f90-000000000001")
# Fixed UTC reference timestamp so generated dates are deterministic.
BASE_UTC = datetime(2026, 12, 26, 6, 0, 0, tzinfo=timezone.utc)
TWO_DP = Decimal("0.01")
THREE_DP = Decimal("0.001")
DIESEL_RATE_PER_LITRE = Decimal("94.50")


def seed_id(name: str) -> uuid.UUID:
    return uuid.uuid5(SEED_NAMESPACE, name)


def _money(value: Decimal) -> Decimal:
    return value.quantize(TWO_DP, rounding=ROUND_HALF_UP)


def _qty(value: Decimal) -> Decimal:
    return value.quantize(THREE_DP, rounding=ROUND_HALF_UP)


def get_or_create(session: Session, model, obj_id: uuid.UUID, **values):
    """Insert a row with a fixed PK if absent; skip it if the seed already ran."""
    obj = session.get(model, obj_id)
    if obj is None:
        obj = model(id=obj_id, **values)
        session.add(obj)
        return obj, True
    return obj, False


def get_or_create_by(
    session: Session,
    model,
    obj_id: uuid.UUID,
    unique_filters: dict[str, Any],
    values: dict[str, Any] | Callable[[], dict[str, Any]],
):
    """Insert a row only if neither the deterministic PK nor its natural key exists."""
    obj = session.get(model, obj_id)
    if obj is not None:
        return obj, False

    stmt = select(model)
    for col_name, col_val in unique_filters.items():
        stmt = stmt.where(getattr(model, col_name) == col_val)
    existing = session.exec(stmt).first()
    if existing is not None:
        return existing, False

    resolved = values() if callable(values) else values
    obj = model(id=obj_id, **resolved)
    session.add(obj)
    return obj, True


def _resolve_id(
    session: Session,
    model,
    fallback_id: uuid.UUID,
    unique_filters: dict[str, Any],
) -> uuid.UUID:
    """Return the persisted row ID (handles pre-existing rows created with other UUIDs)."""
    obj = session.get(model, fallback_id)
    if obj is not None:
        return obj.id
    stmt = select(model)
    for col_name, col_val in unique_filters.items():
        stmt = stmt.where(getattr(model, col_name) == col_val)
    existing = session.exec(stmt).first()
    return existing.id if existing is not None else fallback_id


# ---------------------------------------------------------------------------
# Reference data: rental services, villages, farmers, fields
# ---------------------------------------------------------------------------

RENTAL_SERVICES_SPEC: list[tuple[str, dict[str, Any]]] = [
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


def seed_rental_services(session: Session) -> tuple[int, int]:
    """Baseline catalogue and rates from the challenge (PLAN.md 1.2)."""
    created = 0
    for key, values in RENTAL_SERVICES_SPEC:
        _, is_new = get_or_create_by(
            session,
            RentalService,
            seed_id(key),
            unique_filters={"name": values["name"]},
            values=values,
        )
        created += int(is_new)
    return created, len(RENTAL_SERVICES_SPEC)


# 15 villages in Indore district, Madhya Pradesh (first 8 match prior seed keys).
VILLAGE_NAMES = [
    "Simrol",
    "Hatod",
    "Depalpur",
    "Betma",
    "Sanwer",
    "Mhow",
    "Rau",
    "Mangliya",
    "Kshipra",
    "Gautampura",
    "Kanadia",
    "Kampel",
    "Khudel",
    "Palda",
    "Pithampur",
]


def seed_villages(session: Session) -> tuple[int, int]:
    created = 0
    for name in VILLAGE_NAMES:
        _, is_new = get_or_create_by(
            session,
            Village,
            seed_id(f"village:{name}"),
            unique_filters={
                "name": name,
                "district": "Indore",
                "state": "Madhya Pradesh",
            },
            values={
                "name": name,
                "district": "Indore",
                "state": "Madhya Pradesh",
            },
        )
        created += int(is_new)
    return created, len(VILLAGE_NAMES)


# First 6 farmers match prior seed keys. Farmer 01 + "North Field" (3.5 acres)
# matches PLAN.md acceptance Scenario 1. Phones are clearly synthetic.
BASE_FARMERS: list[tuple[str, str, str, list[tuple[str, str, str | None]]]] = [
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

EXTRA_FARMER_NAMES = [
    "Harish Patidar",
    "Rajesh Verma",
    "Kamla Bai",
    "Devendra Yadav",
    "Shankar Lal",
    "Rekha Patel",
    "Babulal Chouhan",
    "Prakash Solanki",
    "Geeta Devi",
    "Mahendra Singh",
    "Bhagwan Das",
    "Kavita Patidar",
    "Sohan Lal",
    "Nirmala Bai",
    "Jagdish Thakur",
    "Omprakash Sharma",
    "Savita Verma",
    "Laxman Prajapati",
    "Radheshyam Joshi",
    "Meena Devi",
    "Ashok Meena",
    "Kishore Rathore",
    "Pushpa Bai",
    "Govind Patel",
    "Rameshwar Patidar",
    "Usha Devi",
    "Mukesh Yadav",
    "Satish Solanki",
    "Mamta Bai",
    "Brijesh Dubey",
    "Prem Narayan",
    "Suresh Malviya",
    "Kiran Patel",
    "Vinod Chouhan",
    "Arjun Parmar",
    "Seema Thakur",
    "Bharat Patidar",
    "Shanti Devi",
    "Raghavendra Singh",
]

FIELD_LABELS = [
    "North Plot",
    "South Plot",
    "East Plot",
    "West Plot",
    "Canal Side Field",
    "Tube-well Field",
    "Roadside Field",
    "Bada Khet",
    "Nadi Kinara",
    "Temple Side Plot",
    "Lower Field",
    "Upper Field",
]

FIELD_NOTES = [
    None,
    None,
    "Near the village road",
    "Access via kachha track",
    "Black cotton soil",
    "Borewell on eastern corner",
    "Next to boundary bund",
    "Check gate lock before entry",
]


@lru_cache(maxsize=1)
def _build_farmers_and_fields_spec() -> list[dict[str, Any]]:
    """Build 45 deterministic farmers and exactly 70 fields (acres 0.75-8.50)."""
    rng = random.Random(42)
    records: list[dict[str, Any]] = []

    for i, (name, phone, village, fields) in enumerate(BASE_FARMERS, start=1):
        records.append(
            {
                "index": i,
                "farmer_key": f"farmer:{i:02d}",
                "full_name": name,
                "phone": phone,
                "village": village,
                "fields": [
                    {
                        "field_key": f"field:{i:02d}-{j:02d}",
                        "name": field_name,
                        "area_acres": Decimal(acres),
                        "location_note": note,
                    }
                    for j, (field_name, acres, note) in enumerate(fields, start=1)
                ],
            }
        )

    # Base farmers have 8 fields; 23 extra farmers with 2 fields + 16 with 1 field = 62 -> 70 total.
    field_counts = [2] * 23 + [1] * 16
    rng.shuffle(field_counts)

    for offset, (name, count) in enumerate(
        zip(EXTRA_FARMER_NAMES, field_counts, strict=True), start=7
    ):
        village = VILLAGE_NAMES[(offset - 1) % len(VILLAGE_NAMES)]
        chosen_labels = rng.sample(FIELD_LABELS, k=count)
        fields: list[dict[str, Any]] = []
        for j, label in enumerate(chosen_labels, start=1):
            # Quarter-acre increments between 0.750 and 8.500 acres.
            quarters = rng.randint(3, 34)
            area = _qty(Decimal(quarters) * Decimal("0.25"))
            fields.append(
                {
                    "field_key": f"field:{offset:02d}-{j:02d}",
                    "name": label,
                    "area_acres": area,
                    "location_note": rng.choice(FIELD_NOTES),
                }
            )
        records.append(
            {
                "index": offset,
                "farmer_key": f"farmer:{offset:02d}",
                "full_name": name,
                "phone": f"97000000{offset:02d}",
                "village": village,
                "fields": fields,
            }
        )

    return records


def seed_farmers_and_fields(session: Session) -> tuple[int, int]:
    """Seed 45 MP farmers (preferred_language='hi') and 70 normalized fields in acres."""
    spec = _build_farmers_and_fields_spec()
    created_farmers = 0
    created_fields = 0
    total_fields = 0

    for entry in spec:
        village_id = _resolve_id(
            session,
            Village,
            seed_id(f"village:{entry['village']}"),
            {"name": entry["village"], "district": "Indore", "state": "Madhya Pradesh"},
        )
        farmer, is_new = get_or_create_by(
            session,
            Farmer,
            seed_id(entry["farmer_key"]),
            unique_filters={
                "phone": entry["phone"],
                "full_name": entry["full_name"],
            },
            values={
                "full_name": entry["full_name"],
                "phone": entry["phone"],
                "village_id": village_id,
                "preferred_language": "hi",
            },
        )
        created_farmers += int(is_new)

        for field_entry in entry["fields"]:
            total_fields += 1
            values: dict[str, Any] = {
                "name": field_entry["name"],
                "area_acres": field_entry["area_acres"],
                "farmer_id": farmer.id,
                "village_id": village_id,
            }
            if field_entry["location_note"]:
                values["location_note"] = field_entry["location_note"]
            _, is_field_new = get_or_create_by(
                session,
                FarmerField,
                seed_id(field_entry["field_key"]),
                unique_filters={
                    "farmer_id": farmer.id,
                    "name": field_entry["name"],
                },
                values=values,
            )
            created_fields += int(is_field_new)

    return created_farmers + created_fields, len(spec) + total_fields


# ---------------------------------------------------------------------------
# Fleet, operators, users, tools, spare parts
# ---------------------------------------------------------------------------

MACHINE_FLEET_SPEC = [
    ("tractor", "TR", 8, "Tractor"),
    ("seed_drill", "SD", 5, "Seed Drill"),
    ("combine_harvester", "CH", 2, "Combine Harvester"),
    ("straw_reaper", "SR", 2, "Straw Reaper"),
]

MACHINE_SERVICE_KEY = {
    "tractor": "service:tractor-rotavator",
    "seed_drill": "service:seed-drill",
    "combine_harvester": "service:combine-harvester",
}

MACHINE_MAKE_MODELS = {
    "tractor": "Mahindra 575 DI XP Plus",
    "seed_drill": "Fieldking Multi-Crop Seed Drill",
    "combine_harvester": "Kartar 4000 Combine Harvester",
    "straw_reaper": "Dasmesh 710 Straw Reaper",
}


def seed_machines(session: Session) -> tuple[int, int]:
    """Fleet baseline: 8 tractors, 5 seed drills, 2 combine harvesters, 2 straw reapers.

    Straw reapers have no catalogue service yet, so compatible_service_id stays NULL.
    """
    created = 0
    total = 0
    index = 0
    for machine_type, prefix, count, label in MACHINE_FLEET_SPEC:
        for number in range(1, count + 1):
            index += 1
            total += 1
            asset_code = f"{prefix}-{number:03d}"
            meter_hours = _money(Decimal("1200") + Decimal(index) * Decimal("47.50"))
            # CH-002 is deliberately past its service threshold for demos.
            next_due = (
                meter_hours - Decimal("20.00")
                if asset_code == "CH-002"
                else meter_hours + Decimal("250.00")
            )
            service_id = None
            if machine_type in MACHINE_SERVICE_KEY:
                svc_key = MACHINE_SERVICE_KEY[machine_type]
                svc_name = next(
                    vals["name"] for key, vals in RENTAL_SERVICES_SPEC if key == svc_key
                )
                service_id = _resolve_id(
                    session, RentalService, seed_id(svc_key), {"name": svc_name}
                )
            village_name = VILLAGE_NAMES[index % len(VILLAGE_NAMES)]
            village_id = _resolve_id(
                session,
                Village,
                seed_id(f"village:{village_name}"),
                {"name": village_name, "district": "Indore", "state": "Madhya Pradesh"},
            )
            _, is_new = get_or_create_by(
                session,
                Machine,
                seed_id(f"machine:{asset_code}"),
                unique_filters={"asset_code": asset_code},
                values={
                    "asset_code": asset_code,
                    "name": f"{label} {number:02d}",
                    "machine_type": machine_type,
                    "compatible_service_id": service_id,
                    "make_model": MACHINE_MAKE_MODELS[machine_type],
                    "current_meter_hours": meter_hours,
                    "status": "available",
                    "next_service_due_hours": next_due,
                    "village_id": village_id,
                },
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
        phone = f"98000000{i:02d}"
        village_name = VILLAGE_NAMES[i % len(VILLAGE_NAMES)]
        village_id = _resolve_id(
            session,
            Village,
            seed_id(f"village:{village_name}"),
            {"name": village_name, "district": "Indore", "state": "Madhya Pradesh"},
        )
        _, is_new = get_or_create_by(
            session,
            Operator,
            seed_id(f"operator:{i:02d}"),
            unique_filters={"phone": phone},
            values={
                "full_name": name,
                "phone": phone,
                "status": "available",
                "hourly_rate": None,  # OD-11 wage policy is open
                "home_village_id": village_id,
            },
        )
        created += int(is_new)
    return created, len(OPERATOR_NAMES)


# 5 demo staff accounts: 1 admin, 1 manager, 2 operators, 1 mechanic.
# Demo-only passwords; never use in production.
DEMO_USERS = [
    ("user:admin", "Demo Admin", "9900000001", UserRole.ADMIN.value, "admin1234", None),
    ("user:manager", "Demo Manager", "9900000002", UserRole.MANAGER.value, "manager1234", None),
    ("user:operator", "Demo Operator 01", "9900000003", UserRole.OPERATOR.value, "operator1234", "operator:01"),
    ("user:mechanic", "Demo Mechanic", "9900000004", UserRole.MECHANIC.value, "mechanic1234", None),
    ("user:operator:02", "Demo Operator 02", "9900000005", UserRole.OPERATOR.value, "operator1234", "operator:02"),
]


def seed_users(session: Session) -> tuple[int, int]:
    """Seed 5 demo staff accounts (1 admin, 1 manager, 2 operators, 1 mechanic)."""
    created = 0
    for key, full_name, phone, role, password, operator_key in DEMO_USERS:
        op_id = None
        if operator_key is not None:
            op_index = int(operator_key.split(":")[1])
            op_id = _resolve_id(
                session,
                Operator,
                seed_id(operator_key),
                {"phone": f"98000000{op_index:02d}"},
            )
        _, is_new = get_or_create_by(
            session,
            User,
            seed_id(key),
            unique_filters={"phone": phone},
            values=lambda fn=full_name, ph=phone, rl=role, pw=password, oid=op_id: {
                "full_name": fn,
                "phone": ph,
                "password_hash": hash_password(pw),
                "role": rl,
                "operator_id": oid,
                "is_active": True,
            },
        )
        created += int(is_new)
    return created, len(DEMO_USERS)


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
            _, is_new = get_or_create_by(
                session,
                Tool,
                seed_id(f"tool:{asset_code}"),
                unique_filters={"asset_code": asset_code},
                values={
                    "asset_code": asset_code,
                    "name": label,
                    "status": "available",
                    "condition": "Good",
                    "daily_rate": Decimal("300.00"),
                    "default_deposit": None,  # OD-10 deposit policy is open
                },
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
        _, is_new = get_or_create_by(
            session,
            SparePart,
            seed_id(f"part:{sku}"),
            unique_filters={"sku": sku},
            values={
                "sku": sku,
                "name": name,
                "quantity_on_hand": Decimal(qty),
                "reorder_level": Decimal(reorder),
                "unit": unit,
                "unit_cost": Decimal(cost),
            },
        )
        created += int(is_new)
    return created, len(parts)


# ---------------------------------------------------------------------------
# Operations plan: bookings, assignments, jobs, diesel, maintenance, billing
# ---------------------------------------------------------------------------

CROPS = ["soybean", "wheat", "gram", "onion", "potato", "garlic"]
REQUEST_SOURCES = ["call", "missed_call", "whatsapp", "walk_in", "group", "other"]
GROUP_NAMES = ["Simrol Kisan Samuh", "Hatod Sarpanch Group", "Depalpur Cooperative"]

SERVICE_TO_MACHINES = {
    "service:tractor-rotavator": [f"TR-{i:03d}" for i in range(1, 9)],
    "service:seed-drill": [f"SD-{i:03d}" for i in range(1, 6)],
    "service:combine-harvester": ["CH-001", "CH-002"],
}

SERVICE_META = {
    key: (vals["name"], vals["billing_unit"], vals["base_rate"])
    for key, vals in RENTAL_SERVICES_SPEC
}


@lru_cache(maxsize=1)
def _build_operations_plan() -> dict[str, Any]:
    """Build deterministic, conflict-free operational and billing records."""
    rng = random.Random(42)
    farmers = _build_farmers_and_fields_spec()
    machine_service_keys = list(SERVICE_TO_MACHINES.keys())

    # 36 bookings covering all lifecycle statuses.
    statuses = (
        ["completed"] * 20
        + ["in_progress"] * 2
        + ["allocated"] * 4
        + ["confirmed"] * 3
        + ["queued"] * 3
        + ["requested"] * 2
        + ["cancelled"] * 1
        + ["rejected"] * 1
    )

    bookings: list[dict[str, Any]] = []
    assignments: list[dict[str, Any]] = []
    jobs: list[dict[str, Any]] = []
    diesel_logs: list[dict[str, Any]] = []

    # Track per-machine meter hours monotonically so end >= start.
    machine_meter: dict[str, Decimal] = {}
    idx = 0
    for m_type, prefix, count, _ in MACHINE_FLEET_SPEC:
        for num in range(1, count + 1):
            idx += 1
            machine_meter[f"{prefix}-{num:03d}"] = _money(
                Decimal("1200") + Decimal(idx) * Decimal("47.50")
            )

    for b_idx, status in enumerate(statuses, start=1):
        farmer = farmers[(b_idx - 1) % len(farmers)]
        field = farmer["fields"][0] if b_idx % 2 == 1 or len(farmer["fields"]) == 1 else farmer["fields"][1]
        svc_key = machine_service_keys[(b_idx - 1) % len(machine_service_keys)]
        svc_name, billing_unit, base_rate = SERVICE_META[svc_key]
        source = rng.choice(REQUEST_SOURCES)
        crop = rng.choice(CROPS)
        group_name = rng.choice(GROUP_NAMES) if source == "group" else None
        area_acres = field["area_acres"]
        requested_qty = (
            _qty(Decimal(rng.randint(2, 6)))
            if billing_unit == "hour"
            else area_acres
        )

        # Schedule completed jobs strictly in the past (distinct day slot avoids overlaps).
        if status == "completed":
            start_at = BASE_UTC - timedelta(days=26 - b_idx, hours=0)
            end_at = start_at + timedelta(hours=4)
        elif status == "in_progress":
            # Offset by hour so the 2 in-progress rows do not collide on machine/operator.
            start_at = BASE_UTC - timedelta(hours=2)
            end_at = start_at + timedelta(hours=4)
        elif status == "allocated":
            day_offset = b_idx - 22
            start_at = BASE_UTC + timedelta(days=day_offset, hours=1)
            end_at = start_at + timedelta(hours=4)
        else:
            start_at = BASE_UTC + timedelta(days=rng.randint(2, 10), hours=rng.randint(0, 6))
            end_at = start_at + timedelta(hours=4)

        agreed_rate = base_rate if status in {"confirmed", "allocated", "in_progress", "completed"} else None
        queue_pos = (b_idx - 26) if status in {"confirmed", "queued", "requested"} else None
        booking_code = f"DHR-2026-{b_idx:04d}"

        notes_map = {
            "cancelled": "Farmer cancelled due to rain forecast.",
            "rejected": "Outside service window during peak harvest.",
            "queued": "Waiting in seasonal FIFO queue.",
            "requested": "Captured from phone enquiry.",
        }

        booking = {
            "booking_key": f"booking:{booking_code}",
            "booking_code": booking_code,
            "farmer": farmer,
            "field": field,
            "svc_key": svc_key,
            "svc_name": svc_name,
            "billing_unit": billing_unit,
            "base_rate": base_rate,
            "requested_by_key": "user:manager" if b_idx % 3 != 0 else "user:admin",
            "request_source": source,
            "crop": crop,
            "requested_start_at": start_at,
            "requested_end_at": end_at,
            "requested_quantity": requested_qty,
            "area_acres_snapshot": area_acres,
            "priority": 0 if group_name is None else 1,
            "queue_position": queue_pos,
            "group_name": group_name,
            "agreed_rate": agreed_rate,
            "status": status,
            "notes": notes_map.get(status, f"{crop.title()} work at {farmer['village']}"),
            "created_at": start_at - timedelta(days=2),
            "updated_at": start_at - timedelta(days=1),
        }
        bookings.append(booking)

        if status in {"allocated", "in_progress", "completed"}:
            pool = SERVICE_TO_MACHINES[svc_key]
            asset_code = pool[(b_idx - 1) % len(pool)]
            op_num = ((b_idx - 1) % len(OPERATOR_NAMES)) + 1
            origin_village = VILLAGE_NAMES[(b_idx + 2) % len(VILLAGE_NAMES)]
            dest_village = farmer["village"]
            a_status = {
                "allocated": "scheduled",
                "in_progress": "started",
                "completed": "completed",
            }[status]

            assignments.append(
                {
                    "assignment_key": f"assignment:{booking_code}",
                    "booking_key": booking["booking_key"],
                    "booking_code": booking_code,
                    "asset_code": asset_code,
                    "op_num": op_num,
                    "start_at": start_at,
                    "end_at": end_at,
                    "buffer_before_minutes": 30 if origin_village != dest_village else 15,
                    "buffer_after_minutes": 30,
                    "origin_village": origin_village,
                    "destination_village": dest_village,
                    "status": a_status,
                }
            )

            if status in {"in_progress", "completed"}:
                start_meter = machine_meter[asset_code]
                if status == "completed":
                    worked_hours = _money(Decimal(rng.randint(15, 45)) / Decimal("10"))
                    end_meter = _money(start_meter + worked_hours)
                    machine_meter[asset_code] = end_meter
                    actual_area = _qty(area_acres)
                    billable_qty = _qty(worked_hours) if billing_unit == "hour" else actual_area
                    non_billable = 30 if b_idx in {4, 11} else 0
                    op_note = (
                        "Wet-soil stuck time marked non-billable."
                        if non_billable > 0
                        else "Work completed smoothly."
                    )
                    jobs.append(
                        {
                            "job_key": f"job:{booking_code}",
                            "booking_key": booking["booking_key"],
                            "booking_code": booking_code,
                            "farmer": farmer,
                            "asset_code": asset_code,
                            "op_num": op_num,
                            "svc_name": svc_name,
                            "billing_unit": billing_unit,
                            "agreed_rate": agreed_rate,
                            "group_name": group_name,
                            "started_at": start_at,
                            "ended_at": start_at + timedelta(minutes=int(worked_hours * 60) + non_billable),
                            "start_meter_hours": start_meter,
                            "end_meter_hours": end_meter,
                            "actual_area_acres": actual_area,
                            "billable_quantity": billable_qty,
                            "non_billable_minutes": non_billable,
                            "completion_photo_key": f"demo/jobs/{booking_code.lower()}-complete.jpg",
                            "operator_notes": op_note,
                            "farmer_confirmed": True,
                            "farmer_confirmed_at": start_at + timedelta(hours=4),
                            "farmer_confirmation_method": "staff_assisted",
                            "status": "completed",
                        }
                    )
                else:
                    jobs.append(
                        {
                            "job_key": f"job:{booking_code}",
                            "booking_key": booking["booking_key"],
                            "booking_code": booking_code,
                            "farmer": farmer,
                            "asset_code": asset_code,
                            "op_num": op_num,
                            "svc_name": svc_name,
                            "billing_unit": billing_unit,
                            "agreed_rate": agreed_rate,
                            "group_name": group_name,
                            "started_at": start_at,
                            "ended_at": None,
                            "start_meter_hours": start_meter,
                            "end_meter_hours": None,
                            "actual_area_acres": None,
                            "billable_quantity": None,
                            "non_billable_minutes": 0,
                            "completion_photo_key": None,
                            "operator_notes": "Job in progress.",
                            "farmer_confirmed": False,
                            "farmer_confirmed_at": None,
                            "farmer_confirmation_method": None,
                            "status": "in_progress",
                        }
                    )

    # 24 diesel logs: 20 linked to completed jobs + 4 general fleet top-ups.
    completed_jobs = [j for j in jobs if j["status"] == "completed"]
    for d_idx, job in enumerate(completed_jobs, start=1):
        litres = _money(Decimal(rng.randint(140, 380)) / Decimal("10"))
        cost = _money(litres * DIESEL_RATE_PER_LITRE)
        diesel_logs.append(
            {
                "diesel_key": f"diesel:{d_idx:03d}",
                "asset_code": job["asset_code"],
                "job_booking_code": job["booking_code"],
                "filled_at": job["ended_at"] + timedelta(minutes=30),
                "quantity_litres": litres,
                "cost_amount": cost,
                "meter_hours": job["end_meter_hours"],
                "recorded_by_key": "user:operator" if d_idx % 2 == 1 else "user:operator:02",
                "notes": f"Refill after {job['booking_code']}",
            }
        )

    for extra_idx in range(1, 5):
        d_idx = len(completed_jobs) + extra_idx
        asset_code = f"TR-{extra_idx:03d}"
        litres = _money(Decimal(rng.randint(250, 450)) / Decimal("10"))
        cost = _money(litres * DIESEL_RATE_PER_LITRE)
        diesel_logs.append(
            {
                "diesel_key": f"diesel:{d_idx:03d}",
                "asset_code": asset_code,
                "job_booking_code": None,
                "filled_at": BASE_UTC - timedelta(days=extra_idx * 3),
                "quantity_litres": litres,
                "cost_amount": cost,
                "meter_hours": machine_meter[asset_code],
                "recorded_by_key": "user:manager",
                "notes": "Bulk depot top-up.",
            }
        )

    # 12 maintenance records across tractors, seed drills, harvesters, and straw reapers.
    maint_targets = [
        ("TR-001", "preventive", Decimal("1200.00"), Decimal("4200.00"), "Engine oil and filter change."),
        ("TR-002", "preventive", Decimal("1250.00"), Decimal("3900.00"), "Air filter and coolant flush."),
        ("TR-003", "repair", Decimal("1290.00"), Decimal("2650.00"), "Clutch cable replacement."),
        ("TR-004", "preventive", Decimal("1330.00"), Decimal("4100.00"), "Hydraulic oil service."),
        ("TR-005", "repair", Decimal("1380.00"), Decimal("1850.00"), "Rear tyre tube puncture repair."),
        ("SD-001", "preventive", Decimal("1500.00"), Decimal("1400.00"), "Seed metering calibration."),
        ("SD-002", "repair", Decimal("1540.00"), Decimal("2200.00"), "Furrow opener weld fix."),
        ("SD-003", "preventive", Decimal("1590.00"), Decimal("1250.00"), "Chain tensioning and greasing."),
        ("CH-001", "preventive", Decimal("1780.00"), Decimal("6500.00"), "Pre-harvest blade & belt check."),
        ("CH-002", "repair", Decimal("1820.00"), Decimal("5400.00"), "Drive belt replacement; full service due."),
        ("SR-001", "preventive", Decimal("1890.00"), Decimal("1600.00"), "Bearing lubrication."),
        ("SR-002", "repair", Decimal("1930.00"), Decimal("3100.00"), "Gearbox seal replacement."),
    ]
    maintenance_records = [
        {
            "maint_key": f"maintenance:{i:03d}",
            "asset_code": asset_code,
            "service_type": svc_type,
            "performed_at": BASE_UTC - timedelta(days=30 - i * 2),
            "meter_hours_at_service": meter,
            "next_service_due_hours": meter + Decimal("250.00"),
            "cost_amount": cost,
            "mechanic_notes": notes,
        }
        for i, (asset_code, svc_type, meter, cost, notes) in enumerate(maint_targets, start=1)
    ]

    # 18 invoices (no GST) + 18 line items + 16 payments from first 18 completed jobs.
    # Place "overdue" on the oldest completed job so issued_at follows job end naturally.
    invoice_statuses = (
        ["overdue"] * 1
        + ["paid"] * 10
        + ["partially_paid"] * 4
        + ["issued"] * 2
        + ["draft"] * 1
    )
    invoices: list[dict[str, Any]] = []
    invoice_items: list[dict[str, Any]] = []
    payments: list[dict[str, Any]] = []
    pay_seq = 0

    for i_idx, (job, inv_status) in enumerate(
        zip(completed_jobs[:18], invoice_statuses, strict=True), start=1
    ):
        inv_number = f"INV-2026-{i_idx:04d}"
        qty = job["billable_quantity"]
        rate = job["agreed_rate"]
        line_total = _money(qty * rate)
        subtotal = line_total
        discount = (
            Decimal("200.00")
            if job["group_name"] is not None and subtotal > Decimal("2000.00")
            else Decimal("0.00")
        )
        adjustment = Decimal("0.00")
        total = _money(subtotal - discount + adjustment)
        issued_at = job["ended_at"] + timedelta(hours=2)
        if inv_status == "issued":
            due_at = BASE_UTC + timedelta(days=7)
        else:
            due_at = issued_at + timedelta(days=7)

        inv_payments: list[dict[str, Any]] = []
        if inv_status == "paid":
            pay_seq += 1
            method = "upi" if i_idx % 2 == 0 else "cash"
            inv_payments.append(
                {
                    "payment_key": f"payment:{inv_number}-1",
                    "inv_number": inv_number,
                    "farmer": job["farmer"],
                    "amount": total,
                    "method": method,
                    "reference_number": f"UPI-DHR-2026-{pay_seq:04d}" if method == "upi" else None,
                    "paid_at": issued_at + timedelta(days=1),
                    "received_by_key": "user:manager" if i_idx % 3 != 0 else "user:admin",
                    "notes": "Full settlement received.",
                }
            )
        elif inv_status == "partially_paid":
            first_amt = _money(total * Decimal("0.40"))
            pay_seq += 1
            inv_payments.append(
                {
                    "payment_key": f"payment:{inv_number}-1",
                    "inv_number": inv_number,
                    "farmer": job["farmer"],
                    "amount": first_amt,
                    "method": "cash",
                    "reference_number": None,
                    "paid_at": issued_at + timedelta(days=1),
                    "received_by_key": "user:manager",
                    "notes": "First partial payment.",
                }
            )
            # First 2 partially paid invoices get a second partial payment (6 total).
            if i_idx in {12, 13}:
                second_amt = _money(total * Decimal("0.25"))
                pay_seq += 1
                inv_payments.append(
                    {
                        "payment_key": f"payment:{inv_number}-2",
                        "inv_number": inv_number,
                        "farmer": job["farmer"],
                        "amount": second_amt,
                        "method": "upi",
                        "reference_number": f"UPI-DHR-2026-{pay_seq:04d}",
                        "paid_at": issued_at + timedelta(days=3),
                        "received_by_key": "user:admin",
                        "notes": "Second partial payment via UPI.",
                    }
                )

        amount_paid = _money(sum((p["amount"] for p in inv_payments), Decimal("0.00")))
        balance_due = _money(total - amount_paid)
        payments.extend(inv_payments)

        invoices.append(
            {
                "invoice_key": f"invoice:{inv_number}",
                "invoice_number": inv_number,
                "farmer": job["farmer"],
                "booking_code": job["booking_code"],
                "issued_at": issued_at,
                "due_at": due_at,
                "subtotal": subtotal,
                "discount_amount": discount,
                "adjustment_amount": adjustment,
                "total_amount": total,
                "amount_paid": amount_paid,
                "balance_due": balance_due,
                "status": inv_status,
                "notes": "No GST applied (agricultural machinery hire).",
            }
        )
        invoice_items.append(
            {
                "item_key": f"invoice-item:{inv_number}-1",
                "inv_number": inv_number,
                "booking_code": job["booking_code"],
                "description": f"{job['svc_name']} ({job['booking_code']})",
                "quantity": qty,
                "unit": job["billing_unit"],
                "rate": rate,
                "line_total": line_total,
            }
        )

    return {
        "bookings": bookings,
        "assignments": assignments,
        "jobs": jobs,
        "diesel_logs": diesel_logs,
        "maintenance_records": maintenance_records,
        "invoices": invoices,
        "invoice_items": invoice_items,
        "payments": payments,
    }


def _user_id_by_key(session: Session, user_key: str) -> uuid.UUID:
    phone = next(u[2] for u in DEMO_USERS if u[0] == user_key)
    return _resolve_id(session, User, seed_id(user_key), {"phone": phone})


def _farmer_id(session: Session, farmer: dict[str, Any]) -> uuid.UUID:
    return _resolve_id(
        session,
        Farmer,
        seed_id(farmer["farmer_key"]),
        {"phone": farmer["phone"], "full_name": farmer["full_name"]},
    )


def seed_bookings(session: Session) -> tuple[int, int]:
    plan = _build_operations_plan()["bookings"]
    created = 0
    for b in plan:
        farmer_id = _farmer_id(session, b["farmer"])
        field_id = _resolve_id(
            session,
            FarmerField,
            seed_id(b["field"]["field_key"]),
            {"farmer_id": farmer_id, "name": b["field"]["name"]},
        )
        svc_id = _resolve_id(
            session, RentalService, seed_id(b["svc_key"]), {"name": b["svc_name"]}
        )
        req_user_id = _user_id_by_key(session, b["requested_by_key"])
        _, is_new = get_or_create_by(
            session,
            Booking,
            seed_id(b["booking_key"]),
            unique_filters={"booking_code": b["booking_code"]},
            values={
                "booking_code": b["booking_code"],
                "farmer_id": farmer_id,
                "field_id": field_id,
                "rental_service_id": svc_id,
                "requested_by_user_id": req_user_id,
                "request_source": b["request_source"],
                "crop": b["crop"],
                "requested_start_at": b["requested_start_at"],
                "requested_end_at": b["requested_end_at"],
                "requested_quantity": b["requested_quantity"],
                "area_acres_snapshot": b["area_acres_snapshot"],
                "priority": b["priority"],
                "queue_position": b["queue_position"],
                "group_name": b["group_name"],
                "agreed_rate": b["agreed_rate"],
                "status": b["status"],
                "notes": b["notes"],
                "created_at": b["created_at"],
                "updated_at": b["updated_at"],
            },
        )
        created += int(is_new)
    return created, len(plan)


def seed_machine_assignments(session: Session) -> tuple[int, int]:
    plan = _build_operations_plan()["assignments"]
    created = 0
    for a in plan:
        booking_id = _resolve_id(
            session, Booking, seed_id(a["booking_key"]), {"booking_code": a["booking_code"]}
        )
        machine_id = _resolve_id(
            session, Machine, seed_id(f"machine:{a['asset_code']}"), {"asset_code": a["asset_code"]}
        )
        operator_id = _resolve_id(
            session,
            Operator,
            seed_id(f"operator:{a['op_num']:02d}"),
            {"phone": f"98000000{a['op_num']:02d}"},
        )
        origin_id = _resolve_id(
            session,
            Village,
            seed_id(f"village:{a['origin_village']}"),
            {"name": a["origin_village"], "district": "Indore", "state": "Madhya Pradesh"},
        )
        dest_id = _resolve_id(
            session,
            Village,
            seed_id(f"village:{a['destination_village']}"),
            {"name": a["destination_village"], "district": "Indore", "state": "Madhya Pradesh"},
        )
        _, is_new = get_or_create(
            session,
            MachineAssignment,
            seed_id(a["assignment_key"]),
            booking_id=booking_id,
            machine_id=machine_id,
            operator_id=operator_id,
            start_at=a["start_at"],
            end_at=a["end_at"],
            buffer_before_minutes=a["buffer_before_minutes"],
            buffer_after_minutes=a["buffer_after_minutes"],
            origin_village_id=origin_id,
            destination_village_id=dest_id,
            status=a["status"],
        )
        created += int(is_new)
    return created, len(plan)


def seed_jobs(session: Session) -> tuple[int, int]:
    plan = _build_operations_plan()["jobs"]
    created = 0
    for j in plan:
        booking_id = _resolve_id(
            session, Booking, seed_id(j["booking_key"]), {"booking_code": j["booking_code"]}
        )
        machine_id = _resolve_id(
            session, Machine, seed_id(f"machine:{j['asset_code']}"), {"asset_code": j["asset_code"]}
        )
        operator_id = _resolve_id(
            session,
            Operator,
            seed_id(f"operator:{j['op_num']:02d}"),
            {"phone": f"98000000{j['op_num']:02d}"},
        )
        _, is_new = get_or_create_by(
            session,
            Job,
            seed_id(j["job_key"]),
            unique_filters={"booking_id": booking_id},
            values={
                "booking_id": booking_id,
                "machine_id": machine_id,
                "operator_id": operator_id,
                "started_at": j["started_at"],
                "ended_at": j["ended_at"],
                "start_meter_hours": j["start_meter_hours"],
                "end_meter_hours": j["end_meter_hours"],
                "actual_area_acres": j["actual_area_acres"],
                "billable_quantity": j["billable_quantity"],
                "non_billable_minutes": j["non_billable_minutes"],
                "completion_photo_key": j["completion_photo_key"],
                "operator_notes": j["operator_notes"],
                "farmer_confirmed": j["farmer_confirmed"],
                "farmer_confirmed_at": j["farmer_confirmed_at"],
                "farmer_confirmation_method": j["farmer_confirmation_method"],
                "status": j["status"],
            },
        )
        created += int(is_new)
    return created, len(plan)


def seed_diesel_logs(session: Session) -> tuple[int, int]:
    plan = _build_operations_plan()["diesel_logs"]
    created = 0
    for d in plan:
        machine_id = _resolve_id(
            session, Machine, seed_id(f"machine:{d['asset_code']}"), {"asset_code": d["asset_code"]}
        )
        job_id = None
        if d["job_booking_code"] is not None:
            booking_id = _resolve_id(
                session,
                Booking,
                seed_id(f"booking:{d['job_booking_code']}"),
                {"booking_code": d["job_booking_code"]},
            )
            job_id = _resolve_id(
                session,
                Job,
                seed_id(f"job:{d['job_booking_code']}"),
                {"booking_id": booking_id},
            )
        recorder_id = _user_id_by_key(session, d["recorded_by_key"])
        _, is_new = get_or_create(
            session,
            DieselLog,
            seed_id(d["diesel_key"]),
            machine_id=machine_id,
            job_id=job_id,
            filled_at=d["filled_at"],
            quantity_litres=d["quantity_litres"],
            cost_amount=d["cost_amount"],
            odometer_or_meter_hours=d["meter_hours"],
            recorded_by_user_id=recorder_id,
            notes=d["notes"],
        )
        created += int(is_new)
    return created, len(plan)


def seed_maintenance_records(session: Session) -> tuple[int, int]:
    plan = _build_operations_plan()["maintenance_records"]
    mechanic_id = _user_id_by_key(session, "user:mechanic")
    created = 0
    for m in plan:
        machine_id = _resolve_id(
            session, Machine, seed_id(f"machine:{m['asset_code']}"), {"asset_code": m["asset_code"]}
        )
        _, is_new = get_or_create(
            session,
            MaintenanceRecord,
            seed_id(m["maint_key"]),
            machine_id=machine_id,
            service_type=m["service_type"],
            performed_at=m["performed_at"],
            meter_hours_at_service=m["meter_hours_at_service"],
            next_service_due_hours=m["next_service_due_hours"],
            cost_amount=m["cost_amount"],
            mechanic_notes=m["mechanic_notes"],
            performed_by_user_id=mechanic_id,
        )
        created += int(is_new)
    return created, len(plan)


def seed_invoices_and_payments(session: Session) -> tuple[int, int]:
    plan = _build_operations_plan()
    created = 0
    total = len(plan["invoices"]) + len(plan["invoice_items"]) + len(plan["payments"])

    for inv in plan["invoices"]:
        farmer_id = _farmer_id(session, inv["farmer"])
        booking_id = _resolve_id(
            session,
            Booking,
            seed_id(f"booking:{inv['booking_code']}"),
            {"booking_code": inv["booking_code"]},
        )
        _, is_new = get_or_create_by(
            session,
            Invoice,
            seed_id(inv["invoice_key"]),
            unique_filters={"invoice_number": inv["invoice_number"]},
            values={
                "invoice_number": inv["invoice_number"],
                "farmer_id": farmer_id,
                "booking_id": booking_id,
                "issued_at": inv["issued_at"],
                "due_at": inv["due_at"],
                "subtotal": inv["subtotal"],
                "discount_amount": inv["discount_amount"],
                "adjustment_amount": inv["adjustment_amount"],
                "total_amount": inv["total_amount"],
                "amount_paid": inv["amount_paid"],
                "balance_due": inv["balance_due"],
                "status": inv["status"],
                "notes": inv["notes"],
            },
        )
        created += int(is_new)

    for item in plan["invoice_items"]:
        invoice_id = _resolve_id(
            session,
            Invoice,
            seed_id(f"invoice:{item['inv_number']}"),
            {"invoice_number": item["inv_number"]},
        )
        booking_id = _resolve_id(
            session,
            Booking,
            seed_id(f"booking:{item['booking_code']}"),
            {"booking_code": item["booking_code"]},
        )
        job_id = _resolve_id(
            session,
            Job,
            seed_id(f"job:{item['booking_code']}"),
            {"booking_id": booking_id},
        )
        _, is_new = get_or_create(
            session,
            InvoiceItem,
            seed_id(item["item_key"]),
            invoice_id=invoice_id,
            job_id=job_id,
            description=item["description"],
            quantity=item["quantity"],
            unit=item["unit"],
            rate=item["rate"],
            line_total=item["line_total"],
        )
        created += int(is_new)

    for pay in plan["payments"]:
        invoice_id = _resolve_id(
            session,
            Invoice,
            seed_id(f"invoice:{pay['inv_number']}"),
            {"invoice_number": pay["inv_number"]},
        )
        farmer_id = _farmer_id(session, pay["farmer"])
        receiver_id = _user_id_by_key(session, pay["received_by_key"])
        _, is_new = get_or_create(
            session,
            Payment,
            seed_id(pay["payment_key"]),
            invoice_id=invoice_id,
            farmer_id=farmer_id,
            amount=pay["amount"],
            method=pay["method"],
            reference_number=pay["reference_number"],
            paid_at=pay["paid_at"],
            received_by_user_id=receiver_id,
            notes=pay["notes"],
        )
        created += int(is_new)

    return created, total


def sync_fleet_statuses(session: Session) -> tuple[int, int]:
    """Align machine/operator statuses with ACTIVE assignments so the
    dashboard utilization snapshot matches the schedule (machines with a
    scheduled assignment -> reserved, started -> in_use; ditto operators).
    Never touches maintenance/breakdown/off_duty/inactive rows."""
    changed = 0
    checked = 0

    for m in session.exec(select(Machine)).all():
        checked += 1
        if m.status not in ("available", "reserved", "in_use"):
            continue
        active = session.exec(
            select(MachineAssignment.status).where(
                MachineAssignment.machine_id == m.id,
                MachineAssignment.status.in_(("scheduled", "started")),
            )
        ).first()
        desired = (
            ("in_use" if active == "started" else "reserved") if active else "available"
        )
        if m.status != desired:
            m.status = desired
            changed += 1

    for o in session.exec(select(Operator)).all():
        checked += 1
        if o.status not in ("available", "assigned"):
            continue
        has_active = session.exec(
            select(MachineAssignment.id).where(
                MachineAssignment.operator_id == o.id,
                MachineAssignment.status.in_(("scheduled", "started")),
            )
        ).first()
        desired = "assigned" if has_active else "available"
        if o.status != desired:
            o.status = desired
            changed += 1

    return changed, checked


def advance_code_sequences(session: Session) -> tuple[int, int]:
    """Move the DHR/INV sequences past every manually-seeded code (and past
    their current position) so live inserts - which call nextval() - can
    never collide with a seeded booking/invoice number (unique columns)."""
    if session.bind is None or session.bind.dialect.name != "postgresql":
        return 0, 0
    session.execute(
        text(
            "SELECT setval('booking_code_seq', "
            "GREATEST((SELECT last_value FROM booking_code_seq), 100))"
        )
    )
    session.execute(
        text(
            "SELECT setval('invoice_number_seq', "
            "GREATEST((SELECT last_value FROM invoice_number_seq), 100))"
        )
    )
    return 2, 2


def run_seed(seeders: list[Callable[[Session], tuple[int, int]]]) -> None:
    if engine is None:
        raise RuntimeError(
            "DATABASE_URL is not configured. Set it in backend/.env before seeding."
        )

    with Session(engine) as session:
        try:
            grand_created = 0
            grand_total = 0
            for seeder in seeders:
                created, total = seeder(session)
                grand_created += created
                grand_total += total
                print(f"{seeder.__name__}: {created} new / {total} total")
            print(f"TOTAL: {grand_created} new / {grand_total} total")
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
            seed_bookings,
            seed_machine_assignments,
            seed_jobs,
            seed_diesel_logs,
            seed_maintenance_records,
            seed_invoices_and_payments,
            sync_fleet_statuses,
            advance_code_sequences,
        ]
    )


if __name__ == "__main__":
    main()
