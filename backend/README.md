# Dharti Agri Rentals — Backend

FastAPI + SQLModel + PostgreSQL (Neon) backend for the Agri Equipment Rental
Management System. See `../AGENT.md` and `../PLAN.md` for the project rules,
schema and API contracts.

## Quickstart (local)

```bash
cd backend
uv sync                                  # install dependencies (uses uv.lock)
cp .env.example .env                     # then set DATABASE_URL (Neon) etc.
uv run alembic upgrade head              # apply migrations
uv run python -m app.db.seed             # idempotent demo seed
uv run uvicorn app.main:app --reload     # start the API
```

- Health check: `http://127.0.0.1:8000/health`
- Interactive docs: `http://127.0.0.1:8000/docs`
- API prefix: `/api/v1` (business routes; `/health` is infra-only)

## Common commands

| Task | Command |
|:--|:--|
| Add a dependency | `uv add <package>` |
| Apply migrations | `uv run alembic upgrade head` |
| Create a migration | `uv run alembic revision --autogenerate -m "..."` |
| Check for schema drift | `uv run alembic check` |
| Seed demo data | `uv run python -m app.db.seed` (safe to re-run) |
| Test DB connectivity | `uv run python -m app.db.check_connection` |

## Notes

- Never commit `.env` or secrets; `uv.lock` **is** committed.
- Seed rows use deterministic UUIDs (`uuid5`) so re-running never duplicates.
- Demo users/passwords are seeded by the auth workstream (not this repo path).
