from collections.abc import Generator

from sqlmodel import Session, create_engine

from app.core.config import settings


def _build_engine():
    if not settings.database_url:
        return None
    # pool_pre_ping helps avoid stale connections (useful with hosted Postgres like Neon).
    return create_engine(settings.database_url, echo=False, pool_pre_ping=True)


engine = _build_engine()


def get_session() -> Generator[Session, None, None]:
    """Provide one DB session per request (use as a FastAPI dependency)."""
    if engine is None:
        raise RuntimeError(
            "DATABASE_URL is not configured. Set it in your environment or .env file."
        )
    with Session(engine) as session:
        yield session
