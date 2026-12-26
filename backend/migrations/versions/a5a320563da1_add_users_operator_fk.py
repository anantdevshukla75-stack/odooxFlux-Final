"""add users operator fk

Revision ID: a5a320563da1
Revises: 3adc809efe70
Create Date: 2026-12-26 11:15:51.749488

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a5a320563da1'
down_revision: Union[str, Sequence[str], None] = '3adc809efe70'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_foreign_key(
        'fk_users_operator_id',
        'users',
        'operators',
        ['operator_id'],
        ['id'],
        ondelete='RESTRICT',
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_constraint('fk_users_operator_id', 'users', type_='foreignkey')
