# Dharti Agri Rentals — Agri Equipment Rental Management System

A unified operational platform for an agricultural machinery rental business
serving ~1,200 farmers across 40 villages near Indore: from farmer enquiry and
booking, through conflict-free machine/operator scheduling and job execution
with photo evidence, to itemized invoicing, cash/UPI collections and
owner-level dashboards.

**Live:** frontend `https://dharti-app.onrender.com` · API `https://dharti-api.onrender.com/api/v1`

## The core loop

```text
Farmer → Field → Booking → Fair Queue → Atomic Allocation
   → Job Execution (meter readings, area, photo, farmer confirmation)
   → Invoice → Cash/UPI Payment → Dues → Owner Dashboard
```

## Stack

| Layer | Technology |
|:--|:--|
| Frontend | React (Vite, JSX, Tailwind), Axios, role-aware routing |
| Backend | Python 3.12 + FastAPI, SQLModel, Alembic, uv |
| Database | PostgreSQL (Neon) |
| Auth | Argon2id password hashing, JWT (`sub`/`role`/`iat`/`exp`), backend-enforced RBAC |
| Deployment | Docker image on Render (backend), Render Static Site (frontend) |

## Repository layout

```text
├── AGENT.md            # Engineering constitution (global rules)
├── PLAN.md             # Product/data/API blueprint (source of truth)
├── backend/            # FastAPI app, models, migrations, seed, Dockerfile
│   ├── app/            # api/v1 endpoints, schemas, services, models, core, db
│   ├── migrations/     # Alembic migrations (sequence-backed codes too)
│   └── tests-ready     # smoke-verified flows (see commit history)
└── frontend/           # React app, services/ API client, mock adapter
```

## Running locally

### Backend (http://localhost:8000)

```bash
cd backend
uv sync                                   # dependencies from uv.lock
cp .env.example .env                      # set DATABASE_URL (Neon) + JWT_SECRET_KEY
uv run alembic upgrade head               # migrations
uv run python -m app.db.seed              # idempotent demo data
uv run uvicorn app.main:app --reload      # http://127.0.0.1:8000/docs
```

### Frontend (http://localhost:5173)

```bash
cd frontend
npm install
cp .env.example .env                      # VITE_API_BASE_URL + VITE_USE_MOCK_API=false
npm run dev
```

## Demo accounts (seeded)

| Phone | Password | Role |
|:--|:--|:--|
| 9900000001 | admin1234 | Admin |
| 9900000002 | manager1234 | Manager |
| 9900000003 | operator1234 | Operator (linked to an operator record) |
| 9900000004 | mechanic1234 | Mechanic |

Seed data includes the challenge catalogue (₹1,000/hour tractor+rotavator,
₹900/acre seed drill, ₹2,000/acre harvester, ₹300/day tools), the baseline
fleet (8 tractors, 5 seed drills, 2 harvesters, 2 straw reapers), 10
operators, 8 villages, demo farmers/fields in acres, and demo users with
Argon2id hashes.

## API

- Interactive docs: `/docs` (Swagger) and `/redoc` on the backend.
- All business routes are prefixed `/api/v1`; `/health` is the infra check.
- Errors use a consistent shape: `{"detail": {"code": "...", "message": "..."}}`
  (validation errors additionally carry `detail.errors`).
- Lists use `?limit=20&offset=0` and return `{items, total, limit, offset}`.

Key guarantees implemented server-side:

- **No double-booking** — allocation locks machine+operator rows, checks
  overlaps including travel buffers, and is backed by DB constraints;
  concurrency-tested (two simultaneous allocations → one 201, one 409).
- **Defensible bills** — billable quantity is computed by billing unit
  (hour/acre/day) from meter readings and areas; money is `Decimal` end to
  end; clients never submit totals. Overpayment is rejected; balances are
  recomputed transactionally.
- **Fair queue** — FIFO by default; priority overrides require a reason and
  are audit-logged; positions are computed live, never stale.
- **Audit trail** — bookings, allocations, jobs, invoices, payments and
  reminders write audit rows with actor, before/after data and reasons.

## Deployment (Render + Neon)

- **Backend**: Render Web Service (Docker), Root Directory `backend`,
  health check `/health`, pre-deploy `uv run alembic upgrade head`,
  env: `DATABASE_URL`, `JWT_SECRET_KEY`, `CORS_ORIGINS`, `APP_ENV=production`.
- **Frontend**: Render Static Site, Root Directory `frontend`,
  build `npm ci && npm run build`, publish `dist`,
  env: `VITE_API_BASE_URL` → deployed API, `VITE_USE_MOCK_API=false`;
  `public/_redirects` provides the SPA rewrite.
- Secrets live only in environment variables — never committed.
- Photo storage is currently a dev-local upload path (decision pending — see
  open decisions).

## Open decisions & roadmap

Unresolved items are tracked in `PLAN.md` §15 (OD-01…OD-16) — including JWT
refresh strategy, photo storage provider, travel-time matrix and tool
deposit/late-fee policy. Remaining P1 modules (small tools, diesel logs,
maintenance/breakdowns, spare parts, operator pay, subsidy tracking) follow
the same patterns; the database schema for all of them is already migrated.

## Documentation

- `AGENT.md` — engineering rules, architecture, conventions.
- `PLAN.md` — full data model, API contracts, KPI definitions, demo script.
