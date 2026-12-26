"""add invoice number sequence

Revision ID: 9069510b64f1
Revises: 5e4488d69f65
Create Date: 2026-12-26 15:10:00.000000

OD-13 (numbering): global PostgreSQL sequence backing INV-YYYY-NNNN invoice
numbers - race-safe under concurrent invoice creation.
"""
from typing import Sequence, Union

from alembic import op


# revision identifiers, used by Alembic.
revision: str = '9069510b64f1'
down_revision: Union[str, Sequence[str], None] = '5e4488d69f65'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("CREATE SEQUENCE IF NOT EXISTS invoice_number_seq START 1")


def downgrade() -> None:
    op.execute("DROP SEQUENCE IF EXISTS invoice_number_seq")
