# AGENT.md — Project Constitution

> **Project:** Agri Equipment Rental Management System  
> **Business:** Dharti Agri Rentals  
> **Status:** Baseline specification for hackathon development  
> **Primary rule:** This document and `PLAN.md` are the shared sources of truth. Do not independently invent schemas, endpoint names, payloads, enums, or business rules.

## 1. Purpose and product boundary

Build a unified operational platform for an agricultural machinery rental business serving approximately 1,200 farmers across 40 villages near Indore.

The system must support the lifecycle from farmer enquiry and booking through scheduling, job execution, billing, payment collection, maintenance, and owner reporting.

### 1.1 Core user roles

The following roles are a proposed access-control baseline. The team must agree on the exact role permissions before implementation.

| Role                 | Primary responsibilities                                                                               |
|:---------------------|:-------------------------------------------------------------------------------------------------------|
| Owner/Admin          | Business configuration, users, pricing, reports, financial overview                                    |
| Manager/Dispatcher   | Farmers, fields, bookings, allocation, schedule, invoices, collections                                 |
| Operator             | Assigned jobs, meter readings, area, diesel entries, evidence, job completion                          |
| Mechanic/Storekeeper | Maintenance, breakdowns, service records, spare parts                                                  |
| Farmer               | Booking acknowledgement, job confirmation, bills and payment status (optional farmer-facing interface) |

**Important:** Do not assume that every role requires a separate frontend application. Use one React application with role-aware navigation and protected actions unless the team explicitly decides otherwise.

### 1.2 Functional modules

1.  Identity and access management
2.  Farmers, villages and fields
3.  Rental catalogue and pricing
4.  Booking requests and seasonal queue
5.  Machine/operator availability and allocation
6.  Job execution and evidence
7.  Diesel and operating expenses
8.  Small-tool issue/return, deposits and damage
9.  Fleet maintenance, breakdowns and spare parts
10. Invoices, payments, dues and reminders
11. Operator work hours/pay
12. Subsidy tracking
13. Owner dashboard and reports

### 1.3 Explicitly in scope from the problem statement

- Capture enquiries, including requests originating from calls, missed calls and WhatsApp voice notes. A manual staff-created record is an acceptable hackathon MVP substitute for actual telephony/WhatsApp integrations.
- Store field area in acres, not bigha. Bigha varies by district; retain acres as the normalized area unit.
- Capture crop, village, field and requested date/window.
- Avoid double-booking machines and operators.
- Include travel/buffer time between villages in scheduling.
- Provide a visible, fair queue and support agreed group rates.
- Record job start/end hour-meter readings, area completed, completion photo and farmer confirmation.
- Record diesel fills against a machine and, where relevant, a job.
- Track small-tool deposits, condition, late days, damage deductions and refunds.
- Track preventive maintenance by engine hours, breakdowns and spare parts.
- Produce bills with job, area and hour detail; support cash and UPI payments and outstanding balances.
- Track operator hours/pay and the 40% subsidy claim for a new harvester.
- Report income, running cost, utilization and dues by machine/village/time period.

### 1.4 Do not silently claim these integrations exist

Unless implemented and tested, treat these as manual workflows or future integrations:
- Automatic missed-call capture, WhatsApp Business API and voice-note transcription
- SMS/WhatsApp delivery of Hindi confirmations and payment reminders
- UPI payment gateway reconciliation
- Live GPS/route optimization and real-time weather/rainfall ingestion
- Government subsidy portal integration
- Accounting/ERP integrations

The interface may provide a “copy Hindi message” or “mark as sent” workflow for the MVP. Never show a message as delivered merely because the backend generated it.

## 2. Technology baseline

### Frontend

- React with JSX
- Vite
- Tailwind CSS
- React Router for routing
- Fetch or Axios for HTTP; choose one and use it consistently
- A single shared API client module
- Optional: React Hook Form + Zod for client-side form ergonomics, while the backend remains authoritative

### Backend

- Python managed with `uv`
- FastAPI
- PostgreSQL hosted on Neon
- SQLModel ORM
- Pydantic request/response validation
- JWT access tokens
- Argon2id password hashing
- Docker for reproducible backend execution and deployment

### Hosting

- Database: Neon PostgreSQL
- Frontend: Render Static Site
- Backend: Render Web Service
- Configure frontend API base URL and backend database URL through environment variables.
- Never commit secrets, `.env` files, database credentials, JWT secrets or production tokens.

### Version and dependency policy

- Pin dependencies in the lockfile.
- Use `uv.lock` as the Python dependency lock source.
- Keep `package-lock.json` (or the chosen package manager’s lockfile) committed.
- Avoid adding a library for a feature that can be implemented cleanly with the existing stack.
- Any change to the agreed stack must be discussed and recorded in both documents.

## 3. Architecture

Use a modular monolith for the hackathon: one FastAPI backend, one PostgreSQL database, one React frontend. Organize backend code by domain/module, not as a large collection of unrelated route handlers.

```mermaid
flowchart LR
    U[Owner / Manager / Operator / Mechanic] --> FE[React + Vite + Tailwind]
    FE -->|HTTPS + JSON + Bearer JWT| API[FastAPI]
    API --> AUTH[Authentication & RBAC]
    API --> DOM[Domain services]
    DOM --> ORM[SQLModel]
    ORM --> DB[(Neon PostgreSQL)]
    API --> MEDIA[Media storage adapter]
    MEDIA --> OBJ[Object storage - decision required]
    API --> MSG[Notification adapter]
    MSG --> EXT[WhatsApp / SMS - future integration]
```

### 3.1 Backend request flow

```mermaid
flowchart TD
    A[HTTP request] --> B[FastAPI router]
    B --> C[Authenticate JWT]
    C --> D[Authorize role / ownership]
    D --> E[Pydantic validation]
    E --> F[Service / business rules]
    F --> G[SQLModel session]
    G --> H[(PostgreSQL)]
    H --> I[Response schema]
    I --> J[HTTP response]
```

### 3.2 Architectural rules

- Routers handle HTTP concerns; services implement business logic; models map persistence; schemas define API contracts.
- Do not put complex business logic directly in route functions.
- Do not expose SQLModel table objects directly as API responses.
- Use explicit response schemas.
- Use database transactions for multi-record financial, booking-allocation and tool-return operations.
- Use foreign keys and database constraints for integrity; application checks alone are insufficient for critical invariants.
- Keep all timestamps timezone-aware and store them in UTC. The UI may display local time (Asia/Kolkata).
- Store money as `NUMERIC`/`Decimal`, never floating point.
- Store normalized field area in acres as a decimal.
- Keep status transitions explicit and validated.
- Use pagination for list endpoints.
- Avoid N+1 query patterns for dashboard and list pages.

## 4. Shared engineering rules

### 4.1 Naming

- Python: `snake_case`; classes: `PascalCase`.
- React components: `PascalCase.jsx`; hooks: `useSomething.js`.
- Database tables/columns: singular or plural naming may be selected once, but must be consistent. Baseline in `PLAN.md` uses plural table names and `snake_case` columns.
- JSON keys: `snake_case` to match backend schemas.
- URL paths: plural nouns, lowercase, hyphen-separated only when needed.
- Enum values: lowercase `snake_case` strings.

### 4.2 API conventions

- Prefix all API routes with `/api/v1`.

- Request/response content type: JSON except file upload.

- Authenticated endpoints use `Authorization: Bearer <access_token>`.

- Use standard HTTP status codes.

- Use consistent error shape:

  ``` json
  {
    "detail": {
      "code": "BOOKING_CONFLICT",
      "message": "The machine is not available for this time window."
    }
  }
  ```

- For FastAPI’s default validation errors, either retain the standard format or normalize them centrally; frontend must not assume every error is a string.

- List endpoints should support `limit` and `offset`; add filters only where useful.

- Return `201 Created` for resource creation, `204 No Content` for successful deletion where appropriate.

- Do not return secrets, password hashes, internal tokens or unnecessary personal data.

### 4.3 Validation

Validate at both layers:
- Frontend: user experience and early feedback.
- Backend: authoritative business validation.
- Database: uniqueness, foreign keys, not-null and check constraints where possible.

Never trust client-supplied totals, invoice balances, role claims, calculated late fees, or machine availability. Recalculate/verify on the backend.

### 4.4 Authentication and authorization

- Hash passwords with Argon2id. Never encrypt or store plaintext passwords.
- JWT claims should minimally include `sub` (user ID), `role`, `iat`, `exp`; consider `jti` if revocation/refresh is implemented.
- Keep access-token expiry short enough for the application risk profile. Refresh-token strategy must be agreed before implementation; do not invent incompatible token flows.
- Backend must enforce role permissions on every protected operation. Hiding a button in React is not authorization.
- Do not store long-lived secrets in browser local storage if a safer agreed cookie strategy is available. For this hackathon, document the chosen token storage and CSRF/XSS trade-off before coding.
- Do not allow public self-registration as an admin.

### 4.5 Database and transaction rules

- All domain records use primary keys and appropriate foreign keys.
- Add `created_at` and `updated_at` to mutable operational records where useful.
- Prefer soft status transitions over destructive deletion for bookings, jobs, invoices and payments.
- Use `Decimal` for prices, deposits, area and quantity.
- Use a transaction for:
  - allocating a booking and reserving machine/operator availability;
  - completing a job and generating its billable record;
  - returning a tool and calculating deposit deductions/refunds;
  - applying a payment to an invoice;
  - recording maintenance that changes machine availability.
- Prevent double allocation with a database-backed strategy. A simple pre-check is not sufficient under concurrent requests. Team must select and implement a transaction/locking or exclusion-constraint approach before claiming concurrency safety.

### 4.6 Frontend rules

- Keep API calls out of presentation components; use `services/` or feature API modules.
- Keep reusable UI components separate from feature pages.
- Keep authentication state and role-aware route guards centralized.
- Handle loading, empty, error and success states for every data-driven page.
- Never hardcode API response data in production screens. Mock data must be isolated and removed or clearly gated.
- Forms must show field-level validation and server errors.
- Confirm destructive or financially consequential actions.
- Make the core staff workflow usable on a phone/tablet: operator job execution and tool issue/return are mobile-priority.

### 4.7 Files and photos

The problem requires job completion photos. Do not store large binary files directly in PostgreSQL. - Agree on an object-storage provider before implementation. - Store only the resulting URL/key and metadata in PostgreSQL. - If no storage provider is available during the hackathon, use a clearly marked temporary local/dev upload path and do not claim it is production-persistent. Render ephemeral filesystem storage must not be treated as durable.

### 4.8 Logging and observability

- Log errors and important state transitions without logging passwords, JWTs, full payment credentials or sensitive data.
- Include request IDs where practical.
- Use structured logging for backend errors.
- Return user-safe errors; do not expose stack traces in production.

## 5. Definition of done

A feature is complete only when: 1. Its API contract is agreed and documented. 2. Backend validation and authorization exist. 3. Database constraints/transaction behavior are implemented where required. 4. Frontend uses the agreed endpoint and types/shape. 5. Loading, empty, error and success states exist. 6. At least one happy-path and relevant failure-path test exist. 7. The feature is tested against the shared integration environment. 8. Documentation is updated if behavior or contract changed.

## 6. Team coordination and change control

### Before parallel coding

The team must agree on and freeze: 1. MVP scope and role permissions. 2. Database schema, relationships, enum values and units. 3. API contracts: method, path, auth, request, response, status and error shape. 4. Booking allocation/concurrency strategy. 5. File/photo storage approach. 6. Authentication token storage and refresh strategy. 7. Environment variable names and deployment URLs.

### Contract-change protocol

- A developer must not unilaterally rename a field, endpoint, enum or status.
- Propose the change in the team channel and update `PLAN.md`.
- Backend and frontend owners both acknowledge the change.
- Update backend schemas, frontend API service and tests in the same change window.
- Avoid breaking changes after integration freeze unless essential.

### Ownership

| Workstream                   | Primary owner             | Must coordinate with           |
|:-----------------------------|:--------------------------|:-------------------------------|
| Database and migrations      | Backend lead              | All backend modules            |
| Auth and RBAC                | Backend lead              | Frontend lead                  |
| API contracts                | Backend + frontend leads  | Entire team                    |
| Frontend shell/design system | Frontend lead             | Backend lead                   |
| Feature pages                | Frontend members          | API owner for each module      |
| Domain services/endpoints    | Backend members           | Frontend owner for each module |
| Deployment/environment       | One designated integrator | Both leads                     |
| Integration testing          | Shared responsibility     | Entire team                    |

### Parallel development rule

Frontend may build against agreed API contracts and typed/mock fixtures before backend endpoints exist. Mock fixtures must match the contract exactly. Backend may implement independently against the same contract. Integrate feature-by-feature, not only at the end.

## 7. MVP prioritization

**P0 — Must work in demo** - Login and role-aware access - Farmer and field records - Rental catalogue - Booking creation and visible booking queue - Machine/operator allocation with conflict prevention - Job execution records (meter readings/area/evidence/confirmation) - Invoice generation and cash/UPI/manual payment recording - Owner dashboard with basic revenue, dues and machine utilization

**P1 — Include if time permits** - Small-tool issue/return, deposit and late/damage calculation - Diesel logs and operating cost - Maintenance schedule and breakdown tracking - Operator hours/pay - Group pricing - Hindi message generation/copy workflow - Village-wise dues and season reports

**P2 — Stretch / integration-dependent** - WhatsApp/telephony automation - Actual SMS delivery - GPS route/travel optimization - UPI gateway reconciliation - Subsidy claim workflow beyond basic tracking - Advanced forecasting and profitability analytics

The team may change priority only after recording the reason and demo impact in `PLAN.md`.

## 8. Security and data handling checklist

- [ ] Secrets stored in environment variables.
- [ ] Argon2id password hashing.
- [ ] JWT signature and expiry validated server-side.
- [ ] RBAC enforced in backend.
- [ ] CORS restricted to known frontend origins in production.
- [ ] SQL injection prevented through ORM/parameterized queries.
- [ ] Upload size/type validation and safe storage.
- [ ] Financial calculations performed server-side using Decimal.
- [ ] No sensitive data in logs.
- [ ] Production debug mode disabled.
- [ ] Database credentials and JWT secret rotated if exposed.

## 9. Source-of-truth precedence

If documents or implementation conflict: 1. A formally agreed, latest change recorded in `PLAN.md` wins. 2. `AGENT.md` defines global engineering rules. 3. The original problem statement defines the required business outcomes. 4. Code is not automatically correct merely because it already exists.

Any unresolved item must be labelled **OPEN DECISION**. Do not quietly turn an assumption into a requirement.
