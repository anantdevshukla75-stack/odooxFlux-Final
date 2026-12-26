# FRONTEND BUILD GUIDE — Outstanding UI Work

> **For:** the frontend workstream
> **Status:** all endpoints below are **live on production** (`https://dharti-api.onrender.com/api/v1`) and verified with smoke tests against real data. Nothing here is hypothetical — every shape, error code and rule in this document is implemented and deployed.
> **Reference:** interactive API docs at `https://dharti-api.onrender.com/docs` (click *Authorize*, paste a token from `/auth/login`).
> **Source of truth:** `AGENT.md` + `PLAN.md` (contracts §5). This file is the task list; the PLAN wins on any conflict.

---

## 0. Conventions (already wired into `apiClient.js` — recap only)

- **Auth:** `Authorization: Bearer <token>`; roles: `admin` / `manager` / `operator` / `mechanic`. `401` = not logged in (the client clears the session); `403` = logged in but not allowed — show a "no access" state, never log the user out.
- **Lists:** the backend returns `{items, total, limit, offset}` — your response interceptor already unwraps to a plain array with `.total` attached. Keep using `?limit=&offset=`.
- **Errors:** `{"detail": {"code": "...", "message": "..."}}`; validation errors also carry `detail.errors[]` with field locations.
- **Decimals are JSON numbers** (rates, areas, money) — never strings. **Datetimes are ISO-8601 with timezone** (send `+05:30`); **dates are `YYYY-MM-DD`**.
- **Demo accounts:** `9900000001/admin1234` (admin), `9900000002/manager1234` (manager), `9900000003/operator1234` (operator), `9900000004/mechanic1234` (mechanic).

**Definition of done per screen** (per AGENT.md): loading / empty / error states, field-level validation + server error display, confirm dialogs for financially consequential actions, mobile-first for anything the operator uses.

**Suggested new service modules** (match the existing `services/` pattern):
`slotsApi` (or extend `bookingApi`), `toolApi`, `dieselApi`, `maintenanceApi`, `payrollApi`, `reportsApi` (or extend `dashboardApi`).

---

## 1. Slot Suggestions — Schedule page enhancement

**`GET /api/v1/availability/slots`** (admin/manager)

| Param | Type | Notes |
|:--|:--|:--|
| `service_id` | UUID | required |
| `from_at`, `to_at` | ISO datetime **with tz** | required — the search window (e.g. a working day 06:00–18:00) |
| `duration_minutes` | int 1–1440 | required — how long the job needs |
| `village_id` | UUID | optional |
| `buffer_before_minutes`, `buffer_after_minutes` | int 0–240 | optional (default 0) — travel buffers you intend to attach, so suggested slots fit *with* them |

**Response (always 200; empty `slots` list when nothing fits — never an error):**
```json
{
  "service_id": "…", "from_at": "…", "to_at": "…",
  "duration_minutes": 240, "buffer_before_minutes": 30, "buffer_after_minutes": 45,
  "slots": [
    {
      "start_at": "2027-01-12T10:45:00+05:30", "end_at": "2027-01-12T14:45:00+05:30",
      "machine_id": "…", "machine_asset_code": "CH-001", "machine_name": "Combine Harvester 01",
      "operator_id": "…", "operator_name": "Suresh Patidar"
    }
  ]
}
```
Slots are capped at 20, sorted by start time. Each slot = a machine **and** an operator free for the whole window.

**UI:** on the Schedule page (and/or the allocation drawer): a "Suggest slots" control — pick service + date + duration (+ buffers) → render slots → clicking one **pre-fills the allocate/reschedule form** (machine, operator, window, buffers). Slots are advisory: the allocate call can still return `409 ALLOCATION_CONFLICT` if someone grabbed it — surface that error normally. Errors: `422 VALIDATION_ERROR`, `422 INVALID_ALLOCATION_WINDOW`.

---

## 2. Small Tools & Security Deposits

| Method | Path | Access | Purpose |
|:--|:--|:--|:--|
| GET | `/tools?status=` | Staff | List/filter tools (paginated) |
| POST | `/tools` | Admin/Manager | Register tool |
| PATCH | `/tools/{id}` | Admin/Manager/Mechanic | Update (no `asset_code`) |
| POST | `/tool-rentals` | Admin/Manager | **Issue** tool |
| GET | `/tool-rentals?status=` | Staff | List (stale `issued` rows auto-flip to `overdue` on read) |
| GET | `/tool-rentals/{id}` | Staff | Detail |
| POST | `/tool-rentals/{id}/return` | Admin/Manager | **Return** |
| POST | `/tool-rentals/{id}/refund` | Admin/Manager | Pay out refund, close rental |

**Issue payload:** `{tool_id, farmer_id, expected_return_at (ISO+tz), deposit_amount, checkout_condition, notes?}`
**Return payload:** `{returned_at (ISO+tz), return_condition, damage_charge (≥0), late_charge?, notes?}`

**⚠ The golden rule: never compute late charges or refunds client-side.** The return **response** carries the server's `late_days`, `late_charge` (policy: `daily_rate × late days`), `damage_charge` and `refund_due` (`max(deposit − late − damage, 0)`) — display them. If you submit a `late_charge` that disagrees, you get `422 LATE_CHARGE_MISMATCH` with the correct value in the message.

**Statuses:** tool `available/issued/repair/retired` · rental `issued/overdue/returned/closed/disputed`. A damaged return (damage > 0) puts the tool in `repair`, never `available`.

**UI:** Tools list with status badges; Issue form (tool, farmer, expected return, deposit, checkout condition); Active rentals list with overdue highlighting; Return form showing the computed refund **before** confirm; Refund action. Error codes: `TOOL_UNAVAILABLE`, `TOOL_ALREADY_ISSUED`, `INVALID_STATUS_TRANSITION`, `NO_REFUND_DUE`, `ALREADY_REFUNDED`, `LATE_CHARGE_MISMATCH`, `TOOL_NOT_FOUND`, `FARMER_NOT_FOUND`.

---

## 3. Diesel & Machine Running Costs

| Method | Path | Access | Purpose |
|:--|:--|:--|:--|
| GET | `/diesel-logs?machine_id=&job_id=&from_date=&to_date=` | Admin/Manager/Mechanic | List (newest first) |
| POST | `/diesel-logs` | **Operator**/Manager/Admin | Record a fill |
| GET | `/machines/{id}/costs?from_at=&to_at=` | Admin/Manager | Running-cost summary |

**Fill payload:** `{machine_id, job_id?, filled_at (ISO+tz), quantity_litres (>0), cost_amount (≥0), odometer_or_meter_hours?, notes?}` — `recorded_by_user_id` is set server-side from the token.
**Costs response:** `{machine_id, asset_code, name, from_at, to_at, diesel_litres, diesel_cost, diesel_entries, maintenance_cost, maintenance_records, spare_parts_cost, total_running_cost}`.

**UI:** a **mobile-first diesel entry form for the operator** (they can record but not view history); a diesel log table with machine/date filters for manager/mechanic; a "Running cost" card on the Machine detail page. If a job is selected, it must be one performed on the chosen machine → `422 JOB_MACHINE_MISMATCH` otherwise. Other codes: `MACHINE_NOT_FOUND` (422 on create / 404 on costs), `JOB_NOT_FOUND`.

---

## 4. Maintenance, Breakdowns & Spare Parts

| Method | Path | Access | Purpose |
|:--|:--|:--|:--|
| GET | `/maintenance?machine_id=&service_type=` | Admin/Manager/Mechanic | Service records |
| POST | `/machines/{id}/maintenance` | Admin/Manager/Mechanic | Record service |
| GET | `/breakdowns?machine_id=&status=&severity=` | Admin/Manager/Mechanic | List |
| POST | `/breakdowns` | Admin/Manager/**Operator**/Mechanic | Report breakdown |
| PATCH | `/breakdowns/{id}` | Admin/Manager/Mechanic | Update status/severity/assignment |
| GET | `/spare-parts?low_stock=true` | Admin/Manager/Mechanic | Inventory |
| POST | `/spare-parts` | Admin/Mechanic | Create part |
| POST | `/breakdowns/{id}/parts-used` | Admin/Mechanic | Record part usage |

**Maintenance payload:** `{service_type: "preventive"|"repair", performed_at (ISO+tz), meter_hours_at_service, next_service_due_hours?, cost_amount, mechanic_notes?}` — supplying `next_service_due_hours` **automatically updates the machine's due marker**.
**Breakdown payload:** `{machine_id, job_id?, description, severity: low|medium|high|critical}` — reporting **immediately flips the machine to `breakdown`** (unavailable).
**PATCH payload:** `{status?, severity?, assigned_mechanic_user_id?, resolution_notes?}`. Valid transitions: `open → in_repair → resolved → closed` (open → resolved allowed for quick fixes; rejected is terminal for claims only). **Resolving auto-returns the machine to service** when nothing else holds it.
**Parts-used payload:** `{spare_part_id, quantity_used (>0)}` — stock is checked (`409 INSUFFICIENT_STOCK`) and decremented; the unit cost is snapshotted at use time.

**UI:** highlight `open`/`in_repair` breakdowns and `low_stock` parts with badges; the Machine detail page should show its breakdowns and the `next_service_due_hours` marker; a mechanic's "record parts used" flow on an in-repair breakdown. Codes: `INVALID_STATUS_TRANSITION`, `INSUFFICIENT_STOCK`, `SPARE_PART_ALREADY_EXISTS`, `SPARE_PART_NOT_FOUND`, `MACHINE_NOT_FOUND`, `JOB_MACHINE_MISMATCH`, `USER_NOT_FOUND`.

---

## 5. Operator Pay & Subsidy Claims

| Method | Path | Access | Purpose |
|:--|:--|:--|:--|
| GET | `/operator-pay?operator_id=&status=` | Admin/Manager | Pay records |
| POST | `/operator-pay/calculate` | Admin/Manager | Calculate period pay |
| POST | `/operator-pay/{id}/approve` | **Admin only** | pending → approved |
| POST | `/operator-pay/{id}/mark-paid` | **Admin only** | approved → paid (`paid_at` server-stamped) |
| GET | `/subsidy-claims?status=` | Admin/Manager | Claims list |
| POST | `/subsidy-claims` | **Admin only** | Create claim |
| PATCH | `/subsidy-claims/{id}` | **Admin only** | Update status/details |

**Calculate payload:** `{operator_id, period_start, period_end}` (dates). Response: `{hours_worked, rate_per_hour, amount, status: "pending", …}` — hours aggregated from the operator's completed jobs, rate snapshotted, amount server-computed.
**⚠ Before calculating, the UI should prompt to set the operator's `hourly_rate`** (PATCH `/operators/{id}`) — otherwise `422 OPERATOR_RATE_NOT_SET`.
**Claim payload:** `{machine_id, scheme_name, purchase_amount, expected_subsidy_percent, claimed_at?, notes?}` — `expected_amount` is computed server-side and **recomputed on every PATCH** (never send it).
**Claim status flow:** `planned → documents_pending → submitted → approved → received` (or `rejected` → resubmittable). `status: "received"` requires `received_amount` → `422 RECEIVED_AMOUNT_REQUIRED`.

**UI:** pay list with status badges + approve/mark-paid actions (admin only); a calculate form (operator + period) with a rate prompt; subsidy tracker with the flow above. Nice demo story: the ₹35 lakh harvester at 40% → ₹14 lakh expected. Codes: `OPERATOR_RATE_NOT_SET`, `PAY_RECORD_ALREADY_EXISTS` (an active record for that operator+period exists), `INVALID_PERIOD`, `INVALID_STATUS_TRANSITION`, `RECEIVED_AMOUNT_REQUIRED`, `MACHINE_NOT_FOUND`.

---

## 6. Reports Page (+ a fix that needs NO frontend work)

**`GET /reports/revenue?from_date=&to_date=`** (admin/manager; defaults to last 30 days)
```json
{ "from_date": "2026-11-28", "to_date": "2026-12-27",
  "totals_revenue": 75050.0, "totals_collections": 49730.0,
  "points": [{ "date": "2026-11-28", "revenue": 0.0, "collections": 0.0 }, …] }
```
**`GET /reports/booking-operations?from_date=&to_date=`** → `{bookings_created, bookings_completed, bookings_cancelled, bookings_rejected, active_queue_count, completion_rate_pct}`
**`GET /reports/operator-hours?from_date=&to_date=`** → `{operators: [{operator_id, full_name, hours_worked, jobs_completed, pay_records, pay_amount_total, pay_amount_paid}]}`

**UI:** a Reports page — revenue line chart (revenue vs collections), a bookings funnel card, an operator hours table. `422 INVALID_DATE_RANGE` if `from_date > to_date`.

**✅ Already fixed for you (zero work — just verify):** `POST /invoices/{id}/reminders` now accepts your `{channel, message_preview}` payload as-is, and `GET /invoices/{id}` now includes `farmer_name` and `reminders: [{message, method, created_at, actor_user_id}]` (latest first) — so the Hindi payment reminder shows the real farmer name and the "Copy log" section renders.

---

## Suggested build order (demo impact)

1. **Tools & deposits** — PLAN acceptance Scenario 3 (issue → late+damaged return → ₹150 refund on ₹1,000 deposit) is a strong demo beat
2. **Diesel entry (operator, mobile-first)** — completes the operator story
3. **Breakdowns & maintenance** — machine availability flips are visible drama
4. **Pay + subsidy** — owner/finance story
5. **Reports page** — visual payoff
6. **Slot suggestions** — scheduling polish

Everything is already seeded on production (diesel logs, maintenance records, spare parts, completed jobs, a partially-paid invoice) — build against the live API, not mocks. When a screen is done, walk its happy path **plus one failure path** (e.g. try issuing an already-issued tool) and check the error renders correctly.
