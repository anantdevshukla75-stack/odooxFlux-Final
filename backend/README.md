# Dharti Agri Rentals — Backend

FastAPI + SQLModel + PostgreSQL (Neon) backend for the Agri Equipment Rental
Management System. See `../AGENT.md` and `../PLAN.md` for the project rules,
schema and API contracts; `ASSISTANT_GUIDE.md` for the AI voice assistant.

## Quickstart (local)

```bash
cd backend
uv sync                                  # install dependencies (uses uv.lock)
cp .env.example .env                     # then set DATABASE_URL (Neon) etc.
uv run alembic upgrade head              # apply migrations
uv run python -m app.db.seed             # idempotent demo seed
uv run uvicorn app.main:app --reload     # start the API
```

- Health check: `http://127.0.0.1:8000/health` (also reports the storage provider)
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

## Module map (app/)

| Directory | What lives there |
|:--|:--|
| `api/v1/endpoints/` | One router per domain (auth, bookings, allocations, jobs, tools, diesel, maintenance, payroll, invoices, dashboard) |
| `schemas/` | Pydantic request/response contracts (decimals emit as JSON numbers) |
| `services/` | Business logic & transactions: booking, allocation (row-locks), job, billing, tool rental, maintenance, payroll, reporting |
| `models/` | 22 SQLModel tables, all constraints in the DB itself |
| `core/` | config (env-driven), security (Argon2id + JWT), errors, deps (RBAC) |
| `db/` | session, connectivity check, idempotent seed |
| `assistant/` | AI voice agent: LangGraph workflow, Groq LLM, deterministic RBAC, signed proposal tokens |
| `integrations/` | Storage adapter: `local` (dev) / `cloudinary` (production photos) |

## Notes

- Never commit `.env` or secrets; `uv.lock` **is** committed.
- Seed rows use deterministic UUIDs (`uuid5`) so re-running never duplicates.
- Photo uploads go through the storage adapter — `STORAGE_PROVIDER=cloudinary`
  in production (permanent CDN URL stored in `completion_photo_key`);
  `local` writes to `uploads/` (dev-only, ephemeral).
- The AI assistant needs `GROQ_API_KEY`/`GROQ_MODEL`; without them it returns
  safe 503s and every other API works normally.
