from sqlalchemy import text

from app.db.session import engine


def main() -> None:
    if engine is None:
        raise RuntimeError(
            "DATABASE_URL is not configured. Set it in backend/.env before running this check."
        )

    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))

    print("Database connection OK")


if __name__ == "__main__":
    main()
