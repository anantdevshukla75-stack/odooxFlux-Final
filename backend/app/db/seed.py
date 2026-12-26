"""Repeatable seed data for development/demo.

Idempotency: every seeded row gets a deterministic UUID (uuid5 of a stable name),
so re-running the seed never duplicates data. Demo users are seeded separately
once the auth workstream lands.

Run from backend/:
    uv run python -m app.db.seed
"""

import uuid
from collections.abc import Callable
from decimal import Decimal

from sqlmodel import Session

from app.db.session import engine
from app.models.service import RentalService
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


def seed_villages(session: Session) -> tuple[int, int]:
    """Representative subset of villages near Indore (demo assumption)."""
    village_names = [
        "Simrol",
        "Hatod",
        "Depalpur",
        "Betma",
        "Sanwer",
        "Mhow",
        "Rau",
        "Mangliya",
    ]

    created = 0
    for name in village_names:
        _, is_new = get_or_create(
            session,
            Village,
            seed_id(f"village:{name}"),
            name=name,
            district="Indore",
            state="Madhya Pradesh",
        )
        created += int(is_new)
    return created, len(village_names)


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
    run_seed([seed_rental_services, seed_villages])


if __name__ == "__main__":
    main()
