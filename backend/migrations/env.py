from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool
from sqlmodel import SQLModel

from app.core.config import settings

# Import model modules here so SQLModel.metadata is populated for autogenerate.
# Example (add as models are created):
from app.models import assignment  # noqa: F401
from app.models import booking  # noqa: F401
from app.models import farmer  # noqa: F401
from app.models import field  # noqa: F401
from app.models import invoice  # noqa: F401
from app.models import reporting  # noqa: F401
from app.models import maintenance  # noqa: F401
from app.models import job  # noqa: F401
from app.models import fleet  # noqa: F401
from app.models import service  # noqa: F401
from app.models import tool  # noqa: F401
from app.models import user  # noqa: F401
from app.models import village  # noqa: F401

config = context.config

# Use the app's DATABASE_URL (from env/.env) instead of alembic.ini's placeholder.
if settings.database_url:
    config.set_main_option("sqlalchemy.url", settings.database_url)

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = SQLModel.metadata


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode."""
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode."""
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True,
        )

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
