"""allow booking reallocation after cancel

Revision ID: 5e4488d69f65
Revises: f1fe965fbbe8
Create Date: 2026-12-26 14:05:00.000000

Replaces the hard UNIQUE constraint on machine_assignments.booking_id with a
partial unique index over ACTIVE assignments only, so a cancelled allocation
no longer blocks re-allocating the same booking (PLAN.md: one *active*
allocation per booking; reassignment history is preserved as separate rows).
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


# revision identifiers, used by Alembic.
revision: str = '5e4488d69f65'
down_revision: Union[str, Sequence[str], None] = 'f1fe965fbbe8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_constraint(
        'machine_assignments_booking_id_key', 'machine_assignments', type_='unique'
    )
    op.create_index(
        'uq_machine_assignments_active_booking',
        'machine_assignments',
        ['booking_id'],
        unique=True,
        postgresql_where=sa.text("status IN ('scheduled', 'started')"),
    )


def downgrade() -> None:
    op.drop_index(
        'uq_machine_assignments_active_booking', table_name='machine_assignments'
    )
    op.create_unique_constraint(
        'machine_assignments_booking_id_key', 'machine_assignments', ['booking_id']
    )
