"""add booking code sequence

Revision ID: f1fe965fbbe8
Revises: eede7043c1cd
Create Date: 2026-12-26 13:20:00.000000

"""
from typing import Sequence, Union

from alembic import op


# revision identifiers, used by Alembic.
revision: str = 'f1fe965fbbe8'
down_revision: Union[str, Sequence[str], None] = 'eede7043c1cd'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Global sequence backing DHR-YYYY-NNNN booking codes (race-safe)."""
    op.execute("CREATE SEQUENCE IF NOT EXISTS booking_code_seq START 1")


def downgrade() -> None:
    op.execute("DROP SEQUENCE IF EXISTS booking_code_seq")
