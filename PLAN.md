# PLAN.md — Product, Data and Delivery Blueprint

> **Project:** Agri Equipment Rental Management System  
> **Business:** Dharti Agri Rentals  
> **Primary references:** Hackathon problem statement and `AGENT.md`  
> **Purpose:** Shared implementation plan for independently developed frontend and backend workstreams.

## 0. How to use this document

This is the working source of truth for product behavior, database design, API contracts and integration.

Labels:
- **[PS] Problem-statement requirement:** directly stated or clearly required by the uploaded challenge.
- **[DECISION] Proposed technical decision:** recommended baseline for team agreement.
- **[OPEN] Open decision:** must be resolved by the team before the dependent implementation starts.
- **[MVP]** Minimum viable demo scope.

Do not code against an unresolved API or schema. First agree and freeze Sections 3–6.

---

# 1. Product overview

## 1.1 Problem being solved

Dharti Agri Rentals serves around 1,200 small farmers across 40 villages near Indore. It operates tractors, seed drills, combine harvesters, straw reapers and small tools with a team of operators.

Current operations rely on phone calls, WhatsApp voice notes, paper diaries and a khata. This causes lost requests, scheduling conflicts, unclear job measurements, disputes, poor diesel visibility, overdue tool returns, missed maintenance and weak financial reporting.

The platform is the digital operational backbone from first enquiry to final collection.

## 1.2 Business facts and initial catalogue

These values come from the challenge and should be seeded as demo data, not hardcoded into business logic.

| Rental offering     | Challenge rate | Billing unit | Included / notes                               |
|:--------------------|---------------:|:-------------|------------------------------------------------|
| Tractor + Rotavator |         ₹1,000 | Hour         | Tractor + rotavator, operator and diesel       |
| Seed Drill          |           ₹900 | Acre         | Pulled by tractor with operator                |
| Combine Harvester   |         ₹2,000 | Acre         | Operator included                              |
| Small Tools         |           ₹300 | Day          | Battery sprayers/water pumps; deposit required |

Fleet baseline in the challenge:
- 8 tractors
- 5 seed drills
- 2 combine harvesters
- 2 straw reapers
- Store of small tools
- 10 operators

**[OPEN]** The problem statement does not specify exact individual machine counts for every implement, machine identifiers, tool quantities, deposit amount per tool, operator wage rates or travel-time matrix. Seed realistic demo records only after the team chooses values; label them as demo assumptions.

## 1.3 Product goals

- Never lose a farmer’s booking request.
- Keep reusable farmer, village and field records.
- Schedule machines and operators without overlap.
- Make booking priority and queue order visible.
- Record the actual job evidence and calculate bills from recorded work.
- Maintain traceability for diesel, tools, maintenance and expenses.
- Give each farmer a clear invoice and outstanding balance.
- Show the owner current, weekly and seasonal performance.

## 1.4 Non-goals for the initial hackathon

Unless the team explicitly expands scope:
- Full accounting package or statutory tax filing.
- Full telephony/WhatsApp integration.
- Real-time GPS fleet routing.
- Government system integration.
- Automated crop/weather decision engine.
- Multi-company SaaS tenancy.

The challenge states that machine hire for farming carries no GST. For the MVP, do not add GST to the rental invoice. This is a product rule from the challenge, not a substitute for legal/tax advice.

---

# 2. Users, roles and key journeys

## 2.1 Roles

| Role                     | Permissions (proposed baseline)                                                  |
|:-------------------------|:---------------------------------------------------------------------------------|
| Owner/Admin              | Full access; users, catalogue, pricing, reports, finance                         |
| Manager/Dispatcher       | Farmer/field records, bookings, queue, allocation, jobs, invoices, payments      |
| Operator                 | View own assignments; update job execution; submit diesel/job evidence           |
| Mechanic/Storekeeper     | Machine status, maintenance, breakdowns, spare parts, tool inventory and returns |
| Farmer (optional portal) | View own bookings/bills; confirm job; submit booking request                     |

**[OPEN]** Decide whether farmers log in during the hackathon. If not, manager-entered farmer records and operator-screen confirmation are sufficient for the demo. A farmer confirmation can be recorded by staff on a shared device only if the UI clearly indicates who confirmed and how.

## 2.2 Main journeys

### Journey A — Farmer request to booking

1.  Staff searches for existing farmer by phone/name.
2.  If new, create farmer and capture village/contact.
3.  Select or create field; save normalized area in acres.
4.  Capture crop, rental service, requested date/window and source (call, missed call, WhatsApp, walk-in, group).
5.  Create booking request.
6.  Booking appears in queue with status and priority.
7.  Confirm booking and prepare a simple Hindi confirmation message.

### Journey B — Schedule after rainfall surge

1.  Manager views pending queue and machine/operator availability.
2.  Manager selects a booking and allocation window.
3.  System checks machine, operator, service compatibility, downtime and buffer/travel time.
4.  If conflict exists, reject allocation with reason and show alternatives.
5.  If valid, reserve machine and operator in one transaction.
6.  Queue position and allocation are visible to staff.
7.  Manager can reschedule/cancel with audit reason.

### Journey C — Job execution

1.  Operator sees assigned job on mobile.
2.  Operator starts job and records start meter reading.
3.  Operator records completed area and end meter reading.
4.  Operator adds completion photo/evidence and any notes (e.g., waiting/stuck time).
5.  Farmer confirms the recorded work.
6.  Job is completed; backend computes billable amount from agreed tariff and recorded quantity.
7.  Invoice is created or made ready for manager review.

**[OPEN]** The challenge says wet-soil stuck time should not be charged. Decide whether to store non-billable downtime separately and whether the operator or manager approves it. Never silently subtract arbitrary time.

### Journey D — Small tool rental

1.  Staff issues a tool to a farmer.
2.  Capture deposit collected, checkout condition and expected return date.
3.  On return, record actual return date, condition and damage.
4.  Calculate late charge separately from rental fee.
5.  Calculate damage deduction from deposit.
6.  Record refund due/paid and outstanding amount.
7.  Mark tool available only after inspection and any repair hold is resolved.

### Journey E — Maintenance and breakdown

1.  Machine engine hours accumulate from job meter readings.
2.  System compares current hours with next service due threshold.
3.  Mechanic/manager records service and spare parts used.
4.  Breakdown marks machine unavailable and creates a repair record.
5.  Affected bookings are surfaced for rescheduling/notification.
6.  Repair completion returns machine to available status.

### Journey F — Billing and collection

1.  Generate itemized invoice from completed job(s).
2.  Show service, field, acres/hours/days, rate, subtotal, adjustments and total.
3.  Record partial or full cash/UPI payment.
4.  Keep remaining balance outstanding.
5.  Send/copy reminder and log reminder history.
6.  Dashboard shows receivables by farmer/village and period.

---

# 3. Pre-coding agreements — mandatory gates

Do not start independent frontend/backend feature coding until these gates are completed.

## Gate 1 — Scope and role agreement

- [ ] Confirm P0/P1/P2 scope.
- [ ] Confirm role names and permissions.
- [ ] Decide whether farmer portal/login is in MVP.
- [ ] Assign one owner for each module.

## Gate 2 — Database schema agreement

- [ ] Review ER diagram and table definitions in Section 4.
- [ ] Confirm IDs, relationships, nullable fields and delete behavior.
- [ ] Confirm status enums and units.
- [ ] Confirm booking conflict prevention strategy.
- [ ] Confirm migrations approach.
- [ ] Seed demo catalogue and fleet data.

## Gate 3 — API contract agreement

- [ ] Freeze endpoint paths and HTTP methods in Section 5.
- [ ] Freeze request and response JSON keys.
- [ ] Freeze error response shape and pagination.
- [ ] Freeze auth/token flow and role permissions.
- [ ] Generate/inspect FastAPI OpenAPI docs.
- [ ] Frontend creates API service methods and mock fixtures matching contracts.

## Gate 4 — Infrastructure agreement

- [ ] Neon database created; connection string available to backend owner.
- [ ] Render backend and frontend services created.
- [ ] Environment variable names agreed.
- [ ] CORS origin agreed.
- [ ] Photo storage decision made.
- [ ] Health-check route and deployment commands tested.

## Gate 5 — Integration freeze

- [ ] No unilateral schema/API changes.
- [ ] End-to-end smoke test passes on deployed environment.
- [ ] Demo users and data seeded.
- [ ] Demo flow rehearsed using deployed URLs.

---

# 4. Proposed database design

## 4.1 Design principles

- PostgreSQL is the source of truth.
- SQLModel table models map to relational tables; Pydantic schemas define external API contracts.
- Use UUID primary keys for API-facing entities.
- Use `NUMERIC`/Python `Decimal` for money, area and quantities.
- Store all timestamps in UTC; render in Asia/Kolkata.
- Normalize field area to acres.
- Store service rates in a service catalogue; do not hardcode rates inside endpoints.
- Use explicit status fields and controlled transitions.
- Do not delete financial history; use void/cancel status and audit trail.
- Keep uploaded media outside PostgreSQL; store object key/URL and metadata.

## 4.2 ER diagram

```mermaid
erDiagram
    USERS ||--o{ BOOKINGS : creates
    FARMERS ||--o{ FIELDS : owns
    VILLAGES ||--o{ FARMERS : contains
    VILLAGES ||--o{ FIELDS : contains
    FARMERS ||--o{ BOOKINGS : requests
    FIELDS ||--o{ BOOKINGS : requested_for
    RENTAL_SERVICES ||--o{ BOOKINGS : service
    MACHINES ||--o{ MACHINE_ASSIGNMENTS : assigned
    OPERATORS ||--o{ MACHINE_ASSIGNMENTS : assigned
    BOOKINGS ||--o| MACHINE_ASSIGNMENTS : scheduled_as
    BOOKINGS ||--o| JOBS : fulfilled_by
    MACHINES ||--o{ JOBS : used_for
    OPERATORS ||--o{ JOBS : performs
    JOBS ||--o{ DIESEL_LOGS : consumes
    JOBS ||--o| INVOICE_ITEMS : billed_as
    FARMERS ||--o{ INVOICES : receives
    INVOICES ||--o{ INVOICE_ITEMS : contains
    INVOICES ||--o{ PAYMENTS : settled_by
    FARMERS ||--o{ TOOL_RENTALS : rents
    TOOLS ||--o{ TOOL_RENTALS : issued_as
    TOOL_RENTALS ||--o{ TOOL_CHARGES : incurs
    MACHINES ||--o{ MAINTENANCE_RECORDS : serviced
    MACHINES ||--o{ BREAKDOWNS : has
    BREAKDOWNS ||--o{ SPARE_PART_USAGE : consumes
    SPARE_PARTS ||--o{ SPARE_PART_USAGE : used
    OPERATORS ||--o{ OPERATOR_PAY_RECORDS : paid
    MACHINES ||--o{ SUBSIDY_CLAIMS : claimed_for
```

The diagram is conceptual. It intentionally omits some audit and lookup tables to remain readable.

## 4.3 Table catalogue

The following is the proposed baseline schema. Backend owner should translate it into SQLModel classes and migrations. Team must confirm optional fields and exact enum values before freezing.

### A. Identity and reference data

#### `users`

| Column                 | Type                    | Notes                                      |
|:-----------------------|:------------------------|:-------------------------------------------|
| id                     | UUID PK                 |                                            |
| full_name              | VARCHAR                 | Required                                   |
| phone                  | VARCHAR UNIQUE          | Login identifier or contact                |
| email                  | VARCHAR nullable UNIQUE | Optional                                   |
| password_hash          | VARCHAR                 | Argon2id hash                              |
| role                   | ENUM/string             | `admin`, `manager`, `operator`, `mechanic` |
| operator_id            | UUID FK nullable        | Link if user is an operator                |
| is_active              | BOOLEAN                 | Default true                               |
| created_at, updated_at | TIMESTAMPTZ             |                                            |

**Decision:** Farmer accounts are not required in MVP. If farmer login is added, do not reuse staff role semantics; add a farmer identity mapping.

#### `villages`

| Column     | Type        | Notes                              |
|:-----------|:------------|:-----------------------------------|
| id         | UUID PK     |                                    |
| name       | VARCHAR     | Required                           |
| district   | VARCHAR     | Default/seed Indore if appropriate |
| state      | VARCHAR     | Madhya Pradesh                     |
| created_at | TIMESTAMPTZ |                                    |

Unique constraint: `(name, district, state)`.

#### `farmers`

| Column                 | Type             | Notes             |
|:-----------------------|:-----------------|:------------------|
| id                     | UUID PK          |                   |
| full_name              | VARCHAR          | Required          |
| phone                  | VARCHAR          | Required; indexed |
| alternate_phone        | VARCHAR nullable |                   |
| village_id             | UUID FK villages | Required          |
| address                | TEXT nullable    |                   |
| preferred_language     | VARCHAR          | Default `hi`      |
| notes                  | TEXT nullable    |                   |
| created_at, updated_at | TIMESTAMPTZ      |                   |

Phone uniqueness policy is **[OPEN]**: multiple family members may share a phone. Do not enforce uniqueness without team agreement.

#### `fields`

| Column                 | Type             | Notes               |
|:-----------------------|:-----------------|:--------------------|
| id                     | UUID PK          |                     |
| farmer_id              | UUID FK farmers  | Required            |
| village_id             | UUID FK villages | Required            |
| name                   | VARCHAR          | e.g. North field    |
| area_acres             | NUMERIC(10,3)    | Required, \> 0      |
| location_note          | TEXT nullable    | Landmark/directions |
| latitude, longitude    | NUMERIC nullable | Optional            |
| created_at, updated_at | TIMESTAMPTZ      |                     |

### B. Rental catalogue and fleet

#### `rental_services`

| Column                 | Type          | Notes                                                           |
|:-----------------------|:--------------|:----------------------------------------------------------------|
| id                     | UUID PK       |                                                                 |
| name                   | VARCHAR       | Tractor + Rotavator, Seed Drill, Combine Harvester, Small Tools |
| description            | TEXT nullable |                                                                 |
| billing_unit           | ENUM/string   | `hour`, `acre`, `day`                                           |
| base_rate              | NUMERIC(12,2) | Challenge initial rates                                         |
| is_active              | BOOLEAN       |                                                                 |
| requires_machine       | BOOLEAN       |                                                                 |
| requires_operator      | BOOLEAN       |                                                                 |
| created_at, updated_at | TIMESTAMPTZ   |                                                                 |

Seed rates: Tractor + Rotavator ₹1,000/hour; Seed Drill ₹900/acre; Combine Harvester ₹2,000/acre; Small Tools ₹300/day. Tool rental may be represented through `tools`/`tool_rentals` rather than ordinary machine assignment.

#### `machines`

| Column                 | Type                             | Notes                                                                     |
|:-----------------------|:---------------------------------|:--------------------------------------------------------------------------|
| id                     | UUID PK                          |                                                                           |
| asset_code             | VARCHAR UNIQUE                   | Internal fleet identifier                                                 |
| name                   | VARCHAR                          | e.g. Tractor 01                                                           |
| machine_type           | VARCHAR/enum                     | tractor, seed_drill, combine_harvester, straw_reaper                      |
| compatible_service_id  | UUID FK rental_services nullable | Or use many-to-many if needed                                             |
| make_model             | VARCHAR nullable                 |                                                                           |
| current_meter_hours    | NUMERIC(12,2)                    | Default 0                                                                 |
| status                 | ENUM/string                      | `available`, `reserved`, `in_use`, `maintenance`, `breakdown`, `inactive` |
| next_service_due_hours | NUMERIC nullable                 |                                                                           |
| village_id             | UUID FK nullable                 | Current/base location                                                     |
| created_at, updated_at | TIMESTAMPTZ                      |                                                                           |

**[OPEN]** One tractor may power multiple implements. If compatibility is many-to-many, introduce `machine_service_compatibility(machine_id, service_id)` rather than relying on one `compatible_service_id`.

#### `operators`

| Column                 | Type                      | Notes                                           |
|:-----------------------|:--------------------------|:------------------------------------------------|
| id                     | UUID PK                   |                                                 |
| full_name              | VARCHAR                   |                                                 |
| phone                  | VARCHAR nullable          |                                                 |
| status                 | ENUM/string               | `available`, `assigned`, `off_duty`, `inactive` |
| hourly_rate            | NUMERIC(10,2) nullable    | **[OPEN]** wage policy                        |
| home_village_id        | UUID FK villages nullable |                                                 |
| created_at, updated_at | TIMESTAMPTZ               |                                                 |

#### `machine_assignments`

| Column                 | Type                      | Notes                                                                               |
|:-----------------------|:--------------------------|:------------------------------------------------------------------------------------|
| id                     | UUID PK                   |                                                                                     |
| booking_id             | UUID FK UNIQUE bookings   | One active allocation per booking (reassignment history may require separate table) |
| machine_id             | UUID FK machines          |                                                                                     |
| operator_id            | UUID FK operators         |                                                                                     |
| start_at               | TIMESTAMPTZ               | Planned start                                                                       |
| end_at                 | TIMESTAMPTZ               | Planned end                                                                         |
| buffer_before_minutes  | INTEGER                   | Optional                                                                            |
| buffer_after_minutes   | INTEGER                   | Optional                                                                            |
| origin_village_id      | UUID FK villages nullable |                                                                                     |
| destination_village_id | UUID FK villages nullable |                                                                                     |
| status                 | ENUM/string               | `scheduled`, `started`, `completed`, `cancelled`                                    |
| created_at, updated_at | TIMESTAMPTZ               |                                                                                     |

**Critical concurrency rule:** Allocation must be atomic and must prevent overlapping active reservations for the same machine and operator, including agreed travel buffers. A preflight query alone is race-prone. Choose one: 1. PostgreSQL range/exclusion constraints for machine and operator time ranges, with carefully modelled buffers; or 2. Transaction with row-level locks on machine/operator rows plus overlap checks and consistent lock ordering.

For a hackathon, option 2 is often simpler to explain, but all allocation paths must use the same service/transaction. Document the final choice and test concurrent requests.

### C. Booking and execution

#### `bookings`

| Column                 | Type                    | Notes                                                                                                |
|:-----------------------|:------------------------|:-----------------------------------------------------------------------------------------------------|
| id                     | UUID PK                 |                                                                                                      |
| booking_code           | VARCHAR UNIQUE          | Human-readable reference                                                                             |
| farmer_id              | UUID FK farmers         |                                                                                                      |
| field_id               | UUID FK fields          |                                                                                                      |
| rental_service_id      | UUID FK rental_services |                                                                                                      |
| requested_by_user_id   | UUID FK users nullable  | Staff user who recorded request                                                                      |
| request_source         | ENUM/string             | `call`, `missed_call`, `whatsapp`, `walk_in`, `group`, `other`                                       |
| crop                   | VARCHAR                 | soybean, wheat, other                                                                                |
| requested_start_at     | TIMESTAMPTZ nullable    |                                                                                                      |
| requested_end_at       | TIMESTAMPTZ nullable    |                                                                                                      |
| requested_quantity     | NUMERIC(12,3)           | In service unit, if known                                                                            |
| area_acres_snapshot    | NUMERIC(10,3) nullable  | Snapshot at booking to preserve agreed field quantity                                                |
| priority               | INTEGER                 | Lower number = earlier or explicitly document opposite                                               |
| queue_position         | INTEGER nullable        | Derived/maintained by service; avoid treating stale position as truth                                |
| group_name             | VARCHAR nullable        | Sarpanch/farmer group                                                                                |
| agreed_rate            | NUMERIC(12,2) nullable  | Snapshot rate at confirmation                                                                        |
| status                 | ENUM/string             | `requested`, `queued`, `confirmed`, `allocated`, `in_progress`, `completed`, `cancelled`, `rejected` |
| notes                  | TEXT nullable           |                                                                                                      |
| created_at, updated_at | TIMESTAMPTZ             |                                                                                                      |

Fair queue ordering must be deterministic. Proposed default: requested timestamp ascending, then priority policy. Manual priority overrides require a reason and audit record. Do not allow invisible queue jumping.

#### `jobs`

| Column                     | Type                    | Notes                                                                          |
|:---------------------------|:------------------------|:-------------------------------------------------------------------------------|
| id                         | UUID PK                 |                                                                                |
| booking_id                 | UUID FK UNIQUE bookings |                                                                                |
| machine_id                 | UUID FK machines        |                                                                                |
| operator_id                | UUID FK operators       |                                                                                |
| started_at                 | TIMESTAMPTZ nullable    | Actual start                                                                   |
| ended_at                   | TIMESTAMPTZ nullable    | Actual end                                                                     |
| start_meter_hours          | NUMERIC(12,2) nullable  |                                                                                |
| end_meter_hours            | NUMERIC(12,2) nullable  |                                                                                |
| actual_area_acres          | NUMERIC(10,3) nullable  |                                                                                |
| billable_quantity          | NUMERIC(12,3) nullable  | Unit depends on service                                                        |
| non_billable_minutes       | INTEGER default 0       | e.g. stuck/waiting time; approval policy required                              |
| completion_photo_key       | TEXT nullable           | Object storage key/URL                                                         |
| operator_notes             | TEXT nullable           |                                                                                |
| farmer_confirmed           | BOOLEAN default false   |                                                                                |
| farmer_confirmed_at        | TIMESTAMPTZ nullable    |                                                                                |
| farmer_confirmation_method | VARCHAR nullable        | portal, staff-assisted, etc.                                                   |
| status                     | ENUM/string             | `not_started`, `in_progress`, `awaiting_confirmation`, `completed`, `disputed` |
| created_at, updated_at     | TIMESTAMPTZ             |                                                                                |

Validation:
- end meter must be \>= start meter. - area must be non-negative and within configured sanity bounds. - end time must not precede start time. - completed jobs require the required fields for that service. - farmer confirmation identity/method should be recorded if collected.

#### `diesel_logs`

| Column                  | Type                  | Notes    |
|:------------------------|:----------------------|:---------|
| id                      | UUID PK               |          |
| machine_id              | UUID FK machines      |          |
| job_id                  | UUID FK jobs nullable |          |
| filled_at               | TIMESTAMPTZ           |          |
| quantity_litres         | NUMERIC(10,2)         | \> 0     |
| cost_amount             | NUMERIC(12,2)         | \>= 0    |
| odometer_or_meter_hours | NUMERIC nullable      | Optional |
| receipt_photo_key       | TEXT nullable         |          |
| recorded_by_user_id     | UUID FK users         |          |
| notes                   | TEXT nullable         |          |

### D. Small tools and deposits

#### `tools`

| Column                 | Type                   | Notes                                      |
|:-----------------------|:-----------------------|:-------------------------------------------|
| id                     | UUID PK                |                                            |
| asset_code             | VARCHAR UNIQUE         |                                            |
| name                   | VARCHAR                | Battery sprayer, water pump, etc.          |
| status                 | ENUM/string            | `available`, `issued`, `repair`, `retired` |
| condition              | VARCHAR                | Current condition                          |
| daily_rate             | NUMERIC(10,2)          | Initial challenge rate ₹300/day            |
| default_deposit        | NUMERIC(12,2) nullable | **[OPEN]** deposit amount                |
| created_at, updated_at | TIMESTAMPTZ            |                                            |

#### `tool_rentals`

| Column             | Type                    | Notes                                                 |
|:-------------------|:------------------------|:------------------------------------------------------|
| id                 | UUID PK                 |                                                       |
| tool_id            | UUID FK tools           |                                                       |
| farmer_id          | UUID FK farmers         |                                                       |
| issued_by_user_id  | UUID FK users           |                                                       |
| issued_at          | TIMESTAMPTZ             |                                                       |
| expected_return_at | TIMESTAMPTZ             |                                                       |
| returned_at        | TIMESTAMPTZ nullable    |                                                       |
| checkout_condition | VARCHAR                 |                                                       |
| return_condition   | VARCHAR nullable        |                                                       |
| deposit_amount     | NUMERIC(12,2)           |                                                       |
| late_days          | INTEGER default 0       |                                                       |
| late_charge        | NUMERIC(12,2) default 0 |                                                       |
| damage_charge      | NUMERIC(12,2) default 0 |                                                       |
| refund_due         | NUMERIC(12,2) default 0 |                                                       |
| refund_paid        | NUMERIC(12,2) default 0 |                                                       |
| status             | ENUM/string             | `issued`, `overdue`, `returned`, `closed`, `disputed` |
| notes              | TEXT nullable           |                                                       |

#### `tool_charges` (optional if keeping a detailed charge ledger)

| Column         | Type                 | Notes                                           |
|:---------------|:---------------------|:------------------------------------------------|
| id             | UUID PK              |                                                 |
| tool_rental_id | UUID FK tool_rentals |                                                 |
| charge_type    | ENUM/string          | `rental`, `late`, `damage`, `deposit`, `refund` |
| amount         | NUMERIC(12,2)        |                                                 |
| description    | TEXT nullable        |                                                 |
| created_at     | TIMESTAMPTZ          |                                                 |

**Deposit calculation proposal:** `refund_due = max(deposit_amount - late_charge - damage_charge, 0)`. Any excess charge remains a farmer receivable and must not disappear. Agree whether rental charges are billed separately or deducted from deposit.

### E. Maintenance and inventory

#### `maintenance_records`

| Column                 | Type                   | Notes             |
|:-----------------------|:-----------------------|:------------------|
| id                     | UUID PK                |                   |
| machine_id             | UUID FK machines       |                   |
| service_type           | VARCHAR                | Preventive/repair |
| performed_at           | TIMESTAMPTZ            |                   |
| meter_hours_at_service | NUMERIC(12,2)          |                   |
| next_service_due_hours | NUMERIC nullable       |                   |
| cost_amount            | NUMERIC(12,2)          |                   |
| mechanic_notes         | TEXT nullable          |                   |
| performed_by_user_id   | UUID FK users nullable |                   |
| created_at             | TIMESTAMPTZ            |                   |

#### `breakdowns`

| Column                    | Type                   | Notes                                     |
|:--------------------------|:-----------------------|:------------------------------------------|
| id                        | UUID PK                |                                           |
| machine_id                | UUID FK machines       |                                           |
| job_id                    | UUID FK jobs nullable  |                                           |
| reported_at               | TIMESTAMPTZ            |                                           |
| description               | TEXT                   |                                           |
| severity                  | ENUM/string            | `low`, `medium`, `high`, `critical`       |
| status                    | ENUM/string            | `open`, `in_repair`, `resolved`, `closed` |
| assigned_mechanic_user_id | UUID FK users nullable |                                           |
| resolved_at               | TIMESTAMPTZ nullable   |                                           |
| resolution_notes          | TEXT nullable          |                                           |

#### `spare_parts`

| Column                 | Type           | Notes              |
|:-----------------------|:---------------|:-------------------|
| id                     | UUID PK        |                    |
| sku                    | VARCHAR UNIQUE |                    |
| name                   | VARCHAR        |                    |
| quantity_on_hand       | NUMERIC(10,2)  |                    |
| reorder_level          | NUMERIC(10,2)  |                    |
| unit                   | VARCHAR        | piece, litre, etc. |
| unit_cost              | NUMERIC(12,2)  |                    |
| created_at, updated_at | TIMESTAMPTZ    |                    |

#### `spare_part_usage`

| Column             | Type                | Notes |
|:-------------------|:--------------------|:------|
| id                 | UUID PK             |       |
| breakdown_id       | UUID FK breakdowns  |       |
| spare_part_id      | UUID FK spare_parts |       |
| quantity_used      | NUMERIC(10,2)       |       |
| unit_cost_snapshot | NUMERIC(12,2)       |       |
| created_at         | TIMESTAMPTZ         |       |

### F. Billing and payments

#### `invoices`

| Column                 | Type                      | Notes                                                          |
|:-----------------------|:--------------------------|:---------------------------------------------------------------|
| id                     | UUID PK                   |                                                                |
| invoice_number         | VARCHAR UNIQUE            |                                                                |
| farmer_id              | UUID FK farmers           |                                                                |
| booking_id             | UUID FK bookings nullable |                                                                |
| issued_at              | TIMESTAMPTZ               |                                                                |
| due_at                 | TIMESTAMPTZ nullable      |                                                                |
| subtotal               | NUMERIC(12,2)             |                                                                |
| discount_amount        | NUMERIC(12,2) default 0   |                                                                |
| adjustment_amount      | NUMERIC(12,2) default 0   |                                                                |
| total_amount           | NUMERIC(12,2)             |                                                                |
| amount_paid            | NUMERIC(12,2) default 0   | Cached/derived carefully                                       |
| balance_due            | NUMERIC(12,2)             | Cached/derived carefully                                       |
| status                 | ENUM/string               | `draft`, `issued`, `partially_paid`, `paid`, `overdue`, `void` |
| notes                  | TEXT nullable             |                                                                |
| created_at, updated_at | TIMESTAMPTZ               |                                                                |

#### `invoice_items`

| Column      | Type                  | Notes             |
|:------------|:----------------------|:------------------|
| id          | UUID PK               |                   |
| invoice_id  | UUID FK invoices      |                   |
| job_id      | UUID FK jobs nullable |                   |
| description | VARCHAR               |                   |
| quantity    | NUMERIC(12,3)         |                   |
| unit        | VARCHAR               | hour, acre, day   |
| rate        | NUMERIC(12,2)         | Snapshot rate     |
| line_total  | NUMERIC(12,2)         | Server-calculated |
| created_at  | TIMESTAMPTZ           |                   |

#### `payments`

| Column              | Type             | Notes                              |
|:--------------------|:-----------------|:-----------------------------------|
| id                  | UUID PK          |                                    |
| invoice_id          | UUID FK invoices |                                    |
| farmer_id           | UUID FK farmers  |                                    |
| amount              | NUMERIC(12,2)    | \> 0                               |
| method              | ENUM/string      | `cash`, `upi`, `other`             |
| reference_number    | VARCHAR nullable | UPI reference if manually captured |
| paid_at             | TIMESTAMPTZ      |                                    |
| received_by_user_id | UUID FK users    |                                    |
| notes               | TEXT nullable    |                                    |
| created_at          | TIMESTAMPTZ      |                                    |

**Financial invariants:** - Payment amount must be positive. - Total paid cannot exceed invoice total unless overpayment/credit handling is explicitly designed. - Balance is recomputed transactionally after payment. - Invoice line totals and invoice totals are computed on the backend. - Never delete a payment to correct it; add a reversal/refund workflow or mark with an auditable correction.

### G. Operator pay, subsidy and audit

#### `operator_pay_records`

| Column        | Type                  | Notes                         |
|:--------------|:----------------------|:------------------------------|
| id            | UUID PK               |                               |
| operator_id   | UUID FK operators     |                               |
| job_id        | UUID FK jobs nullable |                               |
| period_start  | DATE                  |                               |
| period_end    | DATE                  |                               |
| hours_worked  | NUMERIC(10,2)         |                               |
| rate_per_hour | NUMERIC(10,2)         | Snapshot                      |
| amount        | NUMERIC(12,2)         |                               |
| status        | ENUM/string           | `pending`, `approved`, `paid` |
| paid_at       | TIMESTAMPTZ nullable  |                               |

#### `subsidy_claims`

| Column                   | Type                   | Notes                                                                           |
|:-------------------------|:-----------------------|:--------------------------------------------------------------------------------|
| id                       | UUID PK                |                                                                                 |
| machine_id               | UUID FK machines       | New harvester                                                                   |
| scheme_name              | VARCHAR                |                                                                                 |
| purchase_amount          | NUMERIC(12,2)          |                                                                                 |
| expected_subsidy_percent | NUMERIC(5,2)           | Challenge says 40%                                                              |
| expected_amount          | NUMERIC(12,2)          | Calculated                                                                      |
| claimed_at               | DATE nullable          |                                                                                 |
| status                   | ENUM/string            | `planned`, `documents_pending`, `submitted`, `approved`, `rejected`, `received` |
| received_amount          | NUMERIC(12,2) nullable |                                                                                 |
| notes                    | TEXT nullable          |                                                                                 |

#### `audit_logs`

| Column        | Type                   | Notes                                        |
|:--------------|:-----------------------|:---------------------------------------------|
| id            | UUID PK                |                                              |
| actor_user_id | UUID FK users nullable |                                              |
| entity_type   | VARCHAR                |                                              |
| entity_id     | UUID                   |                                              |
| action        | VARCHAR                | create/update/status_change/payment/override |
| before_data   | JSONB nullable         | Avoid secrets                                |
| after_data    | JSONB nullable         | Avoid secrets                                |
| reason        | TEXT nullable          | Required for sensitive overrides             |
| created_at    | TIMESTAMPTZ            |                                              |

## 4.4 Important relationships and constraints

- Farmer has many fields and bookings.
- Field belongs to one farmer and one village.
- Booking belongs to one farmer, field and rental service.
- A booking may have one active assignment and one resulting job. Reassignment history should be preserved if implemented.
- A job references the actual machine and operator used.
- Machine/operator cannot have overlapping active allocations.
- Tool cannot have more than one active rental at a time.
- Invoice has one or more invoice items; payment records are append-only.
- Machine cannot be allocated while in maintenance/breakdown/inactive state.
- Area and financial quantities must be non-negative; required quantities must be positive.
- Foreign-key delete behavior should generally be `RESTRICT` for financial/operational history.

## 4.5 Index recommendations

At minimum:
- `farmers(phone)`, `farmers(village_id)` - `fields(farmer_id)`, `fields(village_id)` - `bookings(status, requested_start_at)`, `bookings(farmer_id)`, `bookings(booking_code)` - `machine_assignments(machine_id, start_at, end_at)`, `machine_assignments(operator_id, start_at, end_at)` - `jobs(machine_id, started_at)`, `jobs(operator_id, started_at)` - `invoices(farmer_id, status, issued_at)`, `payments(invoice_id, paid_at)` - `tool_rentals(tool_id, status, expected_return_at)` - `maintenance_records(machine_id, meter_hours_at_service)`

## 4.6 Migrations and seed data

**[DECISION]** Use Alembic migrations compatible with SQLModel/SQLAlchemy. Do not rely on `SQLModel.metadata.create_all()` as the production migration strategy.

Seed:
- Initial rental services and rates from the challenge.
- Roles/users for demo.
- A representative subset of villages, farmers, fields, machines, operators and tools.
- Example bookings across requested/queued/allocated/completed states.
- Sample invoices, payments and maintenance records.

Seed scripts must be repeatable and must not duplicate data on each deploy.

---

# 5. API contract — v1

## 5.1 Global API rules

- Base path: `/api/v1`

- JSON keys: `snake_case`

- Auth: `Authorization: Bearer <access_token>`

- IDs: UUID strings

- Dates/times: ISO 8601 strings with timezone, e.g. `2026-12-26T09:00:00+05:30`

- Money/decimal values: JSON numbers with backend Decimal handling; frontend must not use binary float for authoritative calculations.

- Lists: `?limit=20&offset=0`

- Common error:

  ``` json
  {
    "detail": {
      "code": "RESOURCE_NOT_FOUND",
      "message": "The requested resource was not found."
    }
  }
  ```

- FastAPI OpenAPI is the executable reference for the implemented schema, but changes must first be agreed and reflected here.

## 5.2 Authentication

| Method | Endpoint        | Access                            | Purpose                                     |
|:-------|:----------------|:----------------------------------|:--------------------------------------------|
| POST   | `/auth/login`   | Public                            | Login and receive access token              |
| GET    | `/auth/me`      | Authenticated                     | Current user profile                        |
| POST   | `/auth/refresh` | Depends on refresh-token decision | Refresh access token                        |
| POST   | `/auth/logout`  | Authenticated                     | Logout/revoke if token strategy supports it |

**[OPEN]** Decide whether refresh tokens are in scope and whether access tokens are stored in an HttpOnly cookie or returned to the client. Do not implement incompatible alternatives.

Login request:

```json
{
  "phone": "9876543210",
  "password": "example-password"
}
```

Login response (illustrative):

```json
{
  "access_token": "<jwt>",
  "token_type": "bearer",
  "expires_in": 1800,
  "user": {
    "id": "uuid",
    "full_name": "Demo Manager",
    "role": "manager"
  }
}
```

## 5.3 Farmers, villages and fields

| Method | Endpoint                      | Access        | Purpose             |
|:-------|:------------------------------|:--------------|:--------------------|
| GET    | `/villages`                   | Staff         | List villages       |
| POST   | `/villages`                   | Admin/Manager | Create village      |
| GET    | `/farmers`                    | Staff         | Search/list farmers |
| POST   | `/farmers`                    | Admin/Manager | Create farmer       |
| GET    | `/farmers/{farmer_id}`        | Staff         | Farmer detail       |
| PATCH  | `/farmers/{farmer_id}`        | Admin/Manager | Update farmer       |
| GET    | `/farmers/{farmer_id}/fields` | Staff         | List farmer fields  |
| POST   | `/farmers/{farmer_id}/fields` | Admin/Manager | Create field        |
| PATCH  | `/fields/{field_id}`          | Admin/Manager | Update field        |

Farmer create request:

```json
{
  "full_name": "Ramesh Patel",
  "phone": "9876543210",
  "village_id": "uuid",
  "preferred_language": "hi"
}
```

Field create request:

```json
{
  "name": "North Field",
  "village_id": "uuid",
  "area_acres": 3.5,
  "location_note": "Near the canal"
}
```

Farmer list filters: `search`, `village_id`, `limit`, `offset`.

## 5.4 Rental services and fleet

| Method | Endpoint                        | Access                 | Purpose                 |
|:-------|:--------------------------------|:-----------------------|:------------------------|
| GET    | `/rental-services`              | Authenticated          | List services and rates |
| POST   | `/rental-services`              | Admin                  | Create service          |
| PATCH  | `/rental-services/{service_id}` | Admin                  | Update rate/details     |
| GET    | `/machines`                     | Staff                  | List/filter machines    |
| POST   | `/machines`                     | Admin/Manager          | Register machine        |
| GET    | `/machines/{machine_id}`        | Staff                  | Machine detail          |
| PATCH  | `/machines/{machine_id}`        | Admin/Manager/Mechanic | Update machine/status   |
| GET    | `/operators`                    | Admin/Manager          | List operators          |
| POST   | `/operators`                    | Admin                  | Create operator         |
| PATCH  | `/operators/{operator_id}`      | Admin/Manager          | Update operator         |

Machine filters: `machine_type`, `status`, `village_id`, `service_id`.

## 5.5 Bookings and queue

| Method | Endpoint                         | Access        | Purpose                |
|:-------|:---------------------------------|:--------------|:-----------------------|
| GET    | `/bookings`                      | Staff         | List/filter bookings   |
| POST   | `/bookings`                      | Staff         | Create request         |
| GET    | `/bookings/{booking_id}`         | Staff         | Booking detail         |
| PATCH  | `/bookings/{booking_id}`         | Admin/Manager | Update request details |
| POST   | `/bookings/{booking_id}/confirm` | Admin/Manager | Confirm request        |
| POST   | `/bookings/{booking_id}/cancel`  | Admin/Manager | Cancel with reason     |
| POST   | `/bookings/{booking_id}/reject`  | Admin/Manager | Reject with reason     |
| GET    | `/booking-queue`                 | Admin/Manager | Queue view and filters |

Create booking request:

```json
{
  "farmer_id": "uuid",
  "field_id": "uuid",
  "rental_service_id": "uuid",
  "request_source": "whatsapp",
  "crop": "soybean",
  "requested_start_at": "2026-12-28T06:00:00+05:30",
  "requested_end_at": "2026-12-28T10:00:00+05:30",
  "requested_quantity": 3.5,
  "area_acres_snapshot": 3.5,
  "group_name": null,
  "notes": "Voice note received; transcribed by staff"
}
```

Booking response (illustrative):

```json
{
  "id": "uuid",
  "booking_code": "DHR-2026-0001",
  "status": "queued",
  "farmer_id": "uuid",
  "field_id": "uuid",
  "rental_service_id": "uuid",
  "queue_position": 4,
  "agreed_rate": null,
  "created_at": "2026-12-26T09:00:00Z"
}
```

Queue filters: `status`, `village_id`, `service_id`, `crop`, `from_date`, `to_date`.

**Queue rule [DECISION]:** Default FIFO by `created_at`/requested time. Any priority override must include `reason`, actor and timestamp. Group-rate agreement is stored as a booking rate snapshot or pricing agreement; it must not rewrite historical invoices.

## 5.6 Availability and allocation

| Method | Endpoint                                  | Access        | Purpose                                |
|:-------|:------------------------------------------|:--------------|:---------------------------------------|
| GET    | `/availability`                           | Admin/Manager | Find compatible machine/operator slots |
| GET    | `/assignments`                            | Admin/Manager | List assignments in a time window (schedule blocks; added post-freeze, 2026-12-27) |
| POST   | `/bookings/{booking_id}/allocate`         | Admin/Manager | Allocate machine and operator          |
| POST   | `/assignments/{assignment_id}/reschedule` | Admin/Manager | Change planned slot                    |
| POST   | `/assignments/{assignment_id}/cancel`     | Admin/Manager | Cancel allocation                      |

Availability query example: `GET /availability?service_id=uuid&start_at=...&end_at=...&village_id=uuid`

Allocation request:

```json
{
  "machine_id": "uuid",
  "operator_id": "uuid",
  "start_at": "2026-12-28T06:00:00+05:30",
  "end_at": "2026-12-28T10:00:00+05:30",
  "buffer_before_minutes": 30,
  "buffer_after_minutes": 45,
  "notes": "Travel buffer included"
}
```

Conflict response:

```json
{
  "detail": {
    "code": "ALLOCATION_CONFLICT",
    "message": "The selected machine or operator is unavailable for this time window."
  }
}
```

Availability must consider:
- Machine compatibility with the requested service.
- Machine current status and maintenance/breakdown holds.
- Operator availability and off-duty status.
- Existing allocations and buffer/travel time.
- Village-to-village travel estimate, if the team implements a matrix.

**[OPEN]** Travel-time source: fixed buffer, admin-entered estimate, or village travel matrix. Do not imply GPS optimization if not built.

## 5.7 Job execution

| Method | Endpoint                                 | Access                     | Purpose                 |
|:-------|:-----------------------------------------|:---------------------------|:------------------------|
| GET    | `/jobs`                                  | Staff                      | List jobs               |
| GET    | `/jobs/{job_id}`                         | Staff                      | Job detail              |
| POST   | `/assignments/{assignment_id}/start-job` | Assigned Operator/Manager  | Start work              |
| PATCH  | `/jobs/{job_id}/execution`               | Assigned Operator/Manager  | Update meter/area/notes |
| POST   | `/jobs/{job_id}/completion-photo`        | Assigned Operator/Manager  | Upload evidence         |
| POST   | `/jobs/{job_id}/farmer-confirmation`     | Operator/Manager or Farmer | Record confirmation     |
| POST   | `/jobs/{job_id}/complete`                | Assigned Operator/Manager  | Complete job            |

Execution update request:

```json
{
  "start_meter_hours": 124.5,
  "end_meter_hours": 127.0,
  "actual_area_acres": 3.25,
  "non_billable_minutes": 60,
  "operator_notes": "Machine stuck in wet soil; waiting time marked non-billable."
}
```

Farmer confirmation request:

```json
{
  "confirmed": true,
  "confirmation_method": "staff_assisted",
  "notes": "Farmer verified area and meter readings."
}
```

Backend calculates billable quantity and amount based on service billing unit and agreed rate. Do not accept `total_amount` from the frontend.

## 5.8 Diesel and expenses

| Method | Endpoint                       | Access                 | Purpose              |
|:-------|:-------------------------------|:-----------------------|:---------------------|
| GET    | `/diesel-logs`                 | Admin/Manager/Mechanic | List/filter fills    |
| POST   | `/diesel-logs`                 | Operator/Manager       | Record diesel fill   |
| GET    | `/machines/{machine_id}/costs` | Admin/Manager          | Machine cost summary |

Diesel create request:

```json
{
  "machine_id": "uuid",
  "job_id": "uuid",
  "filled_at": "2026-12-28T12:00:00+05:30",
  "quantity_litres": 25.0,
  "cost_amount": 2500.0,
  "odometer_or_meter_hours": 127.0,
  "notes": "Fuel station receipt available"
}
```

## 5.9 Small-tool rentals

| Method | Endpoint                           | Access                 | Purpose                           |
|:-------|:-----------------------------------|:-----------------------|:----------------------------------|
| GET    | `/tools`                           | Staff                  | List tools                        |
| POST   | `/tools`                           | Admin/Manager          | Register tool                     |
| PATCH  | `/tools/{tool_id}`                 | Admin/Manager/Mechanic | Update tool                       |
| POST   | `/tool-rentals`                    | Admin/Manager          | Issue tool                        |
| GET    | `/tool-rentals`                    | Staff                  | List active/overdue/returned      |
| GET    | `/tool-rentals/{rental_id}`        | Staff                  | Rental detail                     |
| POST   | `/tool-rentals/{rental_id}/return` | Admin/Manager          | Record return, condition, charges |
| POST   | `/tool-rentals/{rental_id}/refund` | Admin/Manager          | Record deposit refund             |

Issue request:

```json
{
  "tool_id": "uuid",
  "farmer_id": "uuid",
  "expected_return_at": "2026-12-29T18:00:00+05:30",
  "deposit_amount": 1000.0,
  "checkout_condition": "Good"
}
```

Return request:

```json
{
  "returned_at": "2027-01-01T10:00:00+05:30",
  "return_condition": "Cracked tank",
  "late_charge": 300.0,
  "damage_charge": 250.0,
  "notes": "Damage assessed by storekeeper"
}
```

The server must validate charges and calculate refund due. Do not trust the frontend’s refund calculation.

**[OPEN]** Late fee policy, grace period, deposit amounts and damage valuation need agreement. Challenge gives ₹1,000 as an example deposit for a damaged/late tool scenario; do not assume it is the universal deposit for every tool unless the team decides so.

## 5.10 Maintenance, breakdown and spare parts

| Method | Endpoint                                | Access                    | Purpose              |
|:-------|:----------------------------------------|:--------------------------|:---------------------|
| GET    | `/maintenance`                          | Admin/Manager/Mechanic    | List service records |
| POST   | `/machines/{machine_id}/maintenance`    | Mechanic/Manager          | Record service       |
| GET    | `/breakdowns`                           | Admin/Manager/Mechanic    | List breakdowns      |
| POST   | `/breakdowns`                           | Operator/Manager/Mechanic | Report breakdown     |
| PATCH  | `/breakdowns/{breakdown_id}`            | Mechanic/Manager          | Update repair status |
| GET    | `/spare-parts`                          | Mechanic/Manager          | Inventory list       |
| POST   | `/spare-parts`                          | Admin/Mechanic            | Create part          |
| POST   | `/breakdowns/{breakdown_id}/parts-used` | Mechanic                  | Record part usage    |

Breakdown report:

```json
{
  "machine_id": "uuid",
  "job_id": "uuid",
  "description": "Harvester belt snapped",
  "severity": "high"
}
```

Maintenance record:

```json
{
  "service_type": "preventive",
  "performed_at": "2026-12-28T15:00:00+05:30",
  "meter_hours_at_service": 820.0,
  "next_service_due_hours": 920.0,
  "cost_amount": 4500.0,
  "mechanic_notes": "Oil and belt inspection completed"
}
```

## 5.11 Invoices, payments and reminders

| Method | Endpoint                           | Access        | Purpose                                |
|:-------|:-----------------------------------|:--------------|:---------------------------------------|
| GET    | `/invoices`                        | Admin/Manager | List/filter invoices                   |
| POST   | `/invoices`                        | Admin/Manager | Generate invoice from completed job(s) |
| GET    | `/invoices/{invoice_id}`           | Staff         | Invoice detail                         |
| POST   | `/invoices/{invoice_id}/issue`     | Admin/Manager | Issue invoice                          |
| POST   | `/invoices/{invoice_id}/payments`  | Admin/Manager | Record payment                         |
| GET    | `/payments`                        | Admin/Manager | Payment history                        |
| POST   | `/invoices/{invoice_id}/reminders` | Admin/Manager | Log reminder/copy message              |

Payment request:

```json
{
  "amount": 2000.0,
  "method": "upi",
  "reference_number": "UPI-REF-123",
  "paid_at": "2026-12-30T10:00:00+05:30",
  "notes": "Payment received"
}
```

Invoice response should include:
- Invoice number and status
- Farmer and village
- Line items with service/job, quantity, unit, rate and line total
- Subtotal, discount/adjustment, total, paid and balance due
- Issue/due dates
- Payment history

**[DECISION]** Invoice generation can be a manager-triggered action after job completion for the MVP. Automatic invoice generation is optional, but must not create duplicates on retries.

## 5.12 Operator pay and subsidy

| Method | Endpoint                              | Access        | Purpose                     |
|:-------|:--------------------------------------|:--------------|:----------------------------|
| GET    | `/operator-pay`                       | Admin/Manager | List pay records            |
| POST   | `/operator-pay/calculate`             | Admin/Manager | Calculate period pay        |
| POST   | `/operator-pay/{record_id}/approve`   | Admin         | Approve pay                 |
| POST   | `/operator-pay/{record_id}/mark-paid` | Admin         | Record payout               |
| GET    | `/subsidy-claims`                     | Admin/Manager | List claims                 |
| POST   | `/subsidy-claims`                     | Admin         | Create claim                |
| PATCH  | `/subsidy-claims/{claim_id}`          | Admin         | Update claim status/details |

Subsidy baseline: expected percentage 40% for the new harvester as described by the challenge. The app tracks the claim; it does not submit to a government portal.

## 5.13 Dashboard and reports

| Method | Endpoint                       | Access        | Purpose                                      |
|:-------|:-------------------------------|:--------------|:---------------------------------------------|
| GET    | `/dashboard/summary`           | Admin/Manager | Today/week/season KPIs                       |
| GET    | `/reports/machine-performance` | Admin/Manager | Income, running cost, utilization by machine |
| GET    | `/reports/village-dues`        | Admin/Manager | Outstanding dues by village                  |
| GET    | `/reports/revenue`             | Admin/Manager | Revenue over time                            |
| GET    | `/reports/booking-operations`  | Admin/Manager | Booking volume, completion and queue         |
| GET    | `/reports/operator-hours`      | Admin/Manager | Operator hours/pay summary                   |

Dashboard filters: `period` (`today`, `week`, `season`) or explicit `from_date` and `to_date`.

Proposed KPI definitions:
- **Revenue:** sum of issued invoice totals in selected period; separately show cash collected.
- **Collections:** sum of payment records received in selected period.
- **Outstanding dues:** issued invoice balances not yet paid.
- **Machine utilization:** scheduled/working hours divided by available operating hours for the selected period. Define denominator consistently and display it.
- **Machine income:** invoice line totals attributed to jobs performed by the machine.
- **Machine running cost:** diesel + maintenance + attributable repair/parts + other explicitly recorded operating costs. Do not imply a complete cost picture if some costs are not captured.
- **Village dues:** sum outstanding invoice balances for farmers in each village.

---

# 6. Shared data contracts and enums

These are proposed values. Freeze them before frontend/backend implementation.

## 6.1 Status values

| Entity         | Status values                                                                        |
|:---------------|:-------------------------------------------------------------------------------------|
| User           | active, inactive                                                                     |
| Machine        | available, reserved, in_use, maintenance, breakdown, inactive                        |
| Operator       | available, assigned, off_duty, inactive                                              |
| Booking        | requested, queued, confirmed, allocated, in_progress, completed, cancelled, rejected |
| Assignment     | scheduled, started, completed, cancelled                                             |
| Job            | not_started, in_progress, awaiting_confirmation, completed, disputed                 |
| Tool           | available, issued, repair, retired                                                   |
| Tool rental    | issued, overdue, returned, closed, disputed                                          |
| Invoice        | draft, issued, partially_paid, paid, overdue, void                                   |
| Payment method | cash, upi, other                                                                     |
| Breakdown      | open, in_repair, resolved, closed                                                    |
| Subsidy claim  | planned, documents_pending, submitted, approved, rejected, received                  |
| Operator pay   | pending, approved, paid                                                              |

## 6.2 Units

| Data                        | Canonical unit |
|:----------------------------|:---------------|
| Field area                  | acres          |
| Meter reading               | engine hours   |
| Tractor + Rotavator billing | hour           |
| Seed Drill billing          | acre           |
| Combine Harvester billing   | acre           |
| Small tool rental           | day            |
| Diesel                      | litres         |
| Money                       | INR            |
| Date/time storage           | UTC timestamp  |

## 6.3 Frontend API type discipline

Create a single API contract/types location. If using plain JSX rather than TypeScript, still document object shapes in JSDoc or a shared schema file. Do not let each page invent its own shape.

Example booking shape:

```js
/**
 * @typedef {Object} Booking
 * @property {string} id
 * @property {string} booking_code
 * @property {string} status
 * @property {string} farmer_id
 * @property {string} field_id
 * @property {string} rental_service_id
 * @property {number|null} queue_position
 * @property {string} created_at
 */
```

---

# 7. File and repository structure

**[DECISION]** Use a monorepo so frontend and backend can be developed independently while sharing one source of truth.

```text
agri-equipment-rental/
├── AGENT.md
├── PLAN.md
├── README.md
├── .gitignore
├── .env.example
├── docker-compose.yml                 # Local PostgreSQL optional; Neon used in hosted env
│
├── backend/
│   ├── Dockerfile
│   ├── pyproject.toml
│   ├── uv.lock
│   ├── alembic.ini
│   ├── migrations/
│   │   ├── env.py
│   │   └── versions/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py                    # FastAPI app, routers, lifespan
│   │   ├── core/
│   │   │   ├── config.py              # Settings / env vars
│   │   │   ├── security.py            # Argon2id, JWT
│   │   │   ├── dependencies.py        # DB session, current user, RBAC
│   │   │   └── errors.py              # Consistent API errors
│   │   ├── db/
│   │   │   ├── session.py
│   │   │   ├── base.py
│   │   │   └── seed.py
│   │   ├── models/                    # SQLModel table models
│   │   │   ├── user.py
│   │   │   ├── farmer.py
│   │   │   ├── field.py
│   │   │   ├── village.py
│   │   │   ├── service.py
│   │   │   ├── fleet.py
│   │   │   ├── booking.py
│   │   │   ├── job.py
│   │   │   ├── tool.py
│   │   │   ├── maintenance.py
│   │   │   ├── invoice.py
│   │   │   └── reporting.py
│   │   ├── schemas/                   # Pydantic request/response models
│   │   │   ├── auth.py
│   │   │   ├── farmer.py
│   │   │   ├── booking.py
│   │   │   ├── allocation.py
│   │   │   ├── job.py
│   │   │   ├── tool.py
│   │   │   ├── invoice.py
│   │   │   └── dashboard.py
│   │   ├── api/
│   │   │   └── v1/
│   │   │       ├── router.py
│   │   │       └── endpoints/
│   │   │           ├── auth.py
│   │   │           ├── farmers.py
│   │   │           ├── fields.py
│   │   │           ├── villages.py
│   │   │           ├── services.py
│   │   │           ├── machines.py
│   │   │           ├── operators.py
│   │   │           ├── bookings.py
│   │   │           ├── availability.py
│   │   │           ├── jobs.py
│   │   │           ├── diesel.py
│   │   │           ├── tools.py
│   │   │           ├── maintenance.py
│   │   │           ├── invoices.py
│   │   │           ├── payments.py
│   │   │           ├── dashboard.py
│   │   │           └── reports.py
│   │   ├── services/                  # Business logic / transactions
│   │   │   ├── booking_service.py
│   │   │   ├── allocation_service.py
│   │   │   ├── job_service.py
│   │   │   ├── billing_service.py
│   │   │   ├── tool_rental_service.py
│   │   │   ├── maintenance_service.py
│   │   │   └── reporting_service.py
│   │   └── integrations/
│   │       ├── storage.py             # Upload abstraction
│   │       └── notifications.py       # Hindi message generation / future provider
│   └── tests/
│       ├── conftest.py
│       ├── test_auth.py
│       ├── test_bookings.py
│       ├── test_allocation_conflicts.py
│       ├── test_jobs.py
│       ├── test_billing.py
│       └── test_tool_rentals.py
│
└── frontend/
    ├── Dockerfile                     # Optional if deploying as container; Render Static Site can build directly
    ├── package.json
    ├── package-lock.json
    ├── vite.config.js
    ├── index.html
    ├── public/
    └── src/
        ├── main.jsx
        ├── App.jsx
        ├── app/
        │   ├── router.jsx
        │   └── providers.jsx
        ├── assets/
        ├── components/
        │   ├── ui/                    # Buttons, inputs, dialogs, tables, badges
        │   ├── layout/                # Sidebar, header, page shell
        │   └── common/                # Loading, empty, error, confirm dialog
        ├── features/
        │   ├── auth/
        │   ├── dashboard/
        │   ├── farmers/
        │   ├── fields/
        │   ├── bookings/
        │   ├── schedule/
        │   ├── fleet/
        │   ├── operators/
        │   ├── jobs/
        │   ├── tools/
        │   ├── maintenance/
        │   ├── invoices/
        │   └── reports/
        ├── services/
        │   ├── apiClient.js
        │   ├── authApi.js
        │   ├── farmerApi.js
        │   ├── bookingApi.js
        │   ├── fleetApi.js
        │   ├── jobApi.js
        │   ├── invoiceApi.js
        │   └── dashboardApi.js
        ├── hooks/
        ├── context/
        ├── utils/
        └── styles/
            └── index.css
```

Keep files small and focused. The tree is a target structure, not a requirement to create empty files for every listed module on day one.

---

# 8. Frontend application map

## 8.1 Navigation proposal

- Dashboard
- Bookings
  - Booking queue
  - New booking
  - Booking details
- Schedule
  - Calendar/timeline
  - Availability
- Farmers
  - Farmer list
  - Farmer profile and fields
- Fleet
  - Machines
  - Operators
  - Tools
- Jobs
  - Assigned jobs
  - Job execution
- Maintenance
  - Service due
  - Breakdowns
  - Spare parts
- Finance
  - Invoices
  - Payments
  - Outstanding dues
  - Operator pay
  - Subsidy claims
- Reports
- Settings (admin)

## 8.2 Page priorities

| Page                   | Priority | Main UI data/actions                                  |
|:-----------------------|:---------|:------------------------------------------------------|
| Login                  | P0       | Authenticate, route by role                           |
| Dashboard              | P0       | Revenue, collections, dues, active jobs, utilization  |
| Booking queue          | P0       | Search/filter, status, queue position, create/confirm |
| New booking            | P0       | Farmer, field, service, crop, requested window        |
| Booking detail         | P0       | Booking history, allocation, status                   |
| Schedule               | P0       | Machine/operator slot view; conflict feedback         |
| Farmer list/profile    | P0       | Search farmer, view fields/bookings/invoices          |
| Job execution          | P0       | Start/end meter, area, notes, photo, confirmation     |
| Invoice detail         | P0       | Itemized bill, payment recording                      |
| Machine list/detail    | P0       | Status, meter, service due                            |
| Tools and returns      | P1       | Checkout, overdue, condition, deposit/refund          |
| Diesel logs            | P1       | Fuel entries and machine cost                         |
| Maintenance/breakdowns | P1       | Due list, report, repair status                       |
| Reports                | P1       | Machine performance, village dues, season             |
| Operator pay/subsidy   | P1/P2    | Hours, pay status, claim tracking                     |

## 8.3 UI design principles

- Optimize for quick staff workflows, not decorative dashboards.
- Use clear status labels and consistent status colors.
- Booking queue should make priority and order explainable.
- Schedule should clearly distinguish machine conflicts, operator conflicts and travel buffers.
- Operator job screen should be mobile-first with large controls.
- Use Hindi-ready text and fonts for farmer-facing message previews.
- Display area in acres; if staff enters bigha as an aid, require a district-specific conversion before storing. Never assume one universal bigha conversion.

---

# 9. Backend implementation framework

## 9.1 Layer responsibilities

| Layer               | Responsibility                                        | Must not do                    |
|:--------------------|:------------------------------------------------------|:-------------------------------|
| API router          | HTTP, auth dependencies, status codes, schema binding | Complex business calculations  |
| Schema              | Input/output validation                               | Database queries               |
| Model               | Table mapping and relationships                       | API response shaping           |
| Service             | Business rules, transactions, calculations            | Direct UI concerns             |
| DB session          | Session lifecycle and connection config               | Domain decisions               |
| Integration adapter | Storage/notification provider interface               | Hardcoded provider credentials |

## 9.2 Critical service logic

### Booking allocation service

1.  Begin transaction.
2.  Lock relevant machine and operator rows (or use agreed exclusion constraints).
3.  Validate booking state.
4.  Validate machine/service compatibility and operational status.
5.  Check overlapping allocations including buffers.
6.  Check operator status and schedule.
7.  Insert assignment.
8.  Update booking status to `allocated`.
9.  Write audit event.
10. Commit; on conflict return `409 ALLOCATION_CONFLICT`.

### Job completion and billing

1.  Validate assigned operator/manager permission.
2.  Validate meter readings, area and completion requirements.
3.  Validate farmer confirmation or route to `awaiting_confirmation`.
4.  Compute billable quantity under service-specific rules.
5.  Update job and booking state.
6.  Update machine meter hours and availability state.
7.  Create invoice draft or billable line exactly once.
8.  Commit transaction.

### Tool return

1.  Lock tool and rental record.
2.  Validate rental is active.
3.  Compute late days from agreed policy.
4.  Validate damage/late charges.
5.  Compute refund due and remaining farmer receivable.
6.  Record return condition and charges.
7.  Set tool available or repair status.
8.  Commit.

### Payment recording

1.  Lock invoice.
2.  Validate invoice is issued and payment amount is valid.
3.  Insert payment.
4.  Recalculate amount paid and balance.
5.  Update invoice status.
6.  Commit.

## 9.3 Database session and migrations

- Use one session dependency per request.
- Use explicit transaction boundaries for critical operations.
- Use Alembic migration scripts; review generated migrations before applying.
- Run migrations as a controlled deploy/release step, not on every application request.
- Neon connection configuration must use the correct connection string/SSL settings.
- Avoid opening excessive DB connections; configure pool settings suitable for Render and Neon.

---

# 10. Development plan and parallel workstreams

## Phase 0 — Contract and design freeze

**Deliverables** - Confirmed MVP scope and roles. - ERD and schema review completed. - Enums/status transitions approved. - API endpoint/request/response contract approved. - Token strategy, upload storage and allocation concurrency decisions recorded. - Repository skeleton and `.env.example`.

**Exit criteria:** Frontend can build pages using stable API fixtures; backend can implement models/routes without guessing.

## Phase 1 — Project skeleton and infrastructure

### Backend

- Initialize Python project with `uv`.
- Install FastAPI, SQLModel, Pydantic settings, JWT/password hashing dependencies, Alembic and test tools.
- Create app entry point, config, DB session, health endpoint.
- Connect Neon and run first migration.
- Configure CORS and Render start command.

### Frontend

- Initialize React/Vite.
- Configure Tailwind.
- Set up router, layout, API client, auth context and protected routes.
- Create shared UI primitives and error/loading states.
- Configure Render build and environment variables.

**Integration checkpoint:** Frontend loads deployed; backend `/health` responds; frontend can call health endpoint.

## Phase 2 — Identity, farmers and catalogue

### Backend

- Auth login/me, Argon2id, JWT, RBAC.
- Villages, farmers, fields, services, machines and operators.
- Seed demo users and baseline catalogue.

### Frontend

- Login and role-aware navigation.
- Farmer search/list/profile/create.
- Field create/edit.
- Rental service and fleet screens (read-first).

**Integration checkpoint:** Login, farmer creation and field creation work end-to-end.

## Phase 3 — Booking queue and scheduling

### Backend

- Booking CRUD/status transitions.
- Queue ordering and audit trail.
- Availability query.
- Atomic allocation and conflict prevention.
- Reschedule/cancel flows.

### Frontend

- New booking form.
- Booking queue and filters.
- Booking detail/status timeline.
- Schedule/availability UI.
- Conflict messages and reschedule interaction.

**Integration checkpoint:** Create two overlapping bookings and prove the same machine/operator cannot be allocated to both.

## Phase 4 — Job execution and operational cost

### Backend

- Start job and execution update.
- Meter/area validation.
- Completion photo storage adapter.
- Farmer confirmation.
- Diesel logs.
- Job completion and billable quantity calculation.

### Frontend

- Operator assigned-job list.
- Mobile-first job detail/execution form.
- Photo upload.
- Farmer confirmation interaction.
- Diesel entry form.

**Integration checkpoint:** Complete a job and verify the stored measurements and billable quantity.

## Phase 5 — Billing and collection

### Backend

- Invoice creation from job.
- Invoice item calculation.
- Cash/UPI payment recording.
- Balance recalculation and reminder log.

### Frontend

- Invoice list/detail.
- Itemized invoice view.
- Payment form and history.
- Outstanding dues view.
- Hindi reminder/message preview.

**Integration checkpoint:** Complete a job, issue invoice, record partial payment, verify remaining balance.

## Phase 6 — Tools, maintenance and reporting

### Backend

- Tool inventory and rentals.
- Overdue/late/damage/deposit/refund calculations.
- Maintenance records and due checks.
- Breakdown and spare part usage.
- Operator pay/subsidy tracking.
- Dashboard/report aggregations.

### Frontend

- Tool issue/return and overdue list.
- Machine maintenance and breakdown screens.
- Spare parts list.
- Operator pay and subsidy views.
- Dashboard and reports.

**Integration checkpoint:** Demonstrate a late tool return and one machine breakdown/service workflow; validate dashboard totals against records.

## Phase 7 — Hardening, deployment and demo rehearsal

- Validate all role permissions.
- Test allocation race/conflict cases.
- Test financial calculations and partial payments.
- Verify upload persistence.
- Check mobile layouts and Hindi text rendering.
- Add seed/demo reset script.
- Configure production CORS and environment variables.
- Run migrations against hosted Neon.
- Deploy backend and frontend on Render.
- Rehearse demo from a clean browser session.
- Prepare fallback screenshots/demo records only if a third-party integration is unavailable.

---

# 11. Parallel team execution model

## 11.1 Suggested ownership split

| Track                    | Backend owner                | Frontend owner                | Integration artifact     |
|:-------------------------|:-----------------------------|:------------------------------|:-------------------------|
| Foundation/auth          | Auth + DB lead               | App shell/auth lead           | Login contract           |
| Farmers/fields/catalogue | Data/API developer           | Farmer/catalogue developer    | Farmer and field screens |
| Bookings/scheduling      | Booking/allocation developer | Booking/schedule developer    | Queue and allocation     |
| Jobs/diesel              | Job service developer        | Operator workflow developer   | Job completion           |
| Tools/maintenance        | Fleet operations developer   | Fleet operations UI developer | Tool and maintenance     |
| Finance/reports          | Billing/reporting developer  | Finance/dashboard developer   | Invoice and KPI views    |

A person may own more than one track. The important thing is that every feature has one backend owner and one frontend counterpart.

## 11.2 How frontend and backend work simultaneously

1.  Agree contract first.
2.  Backend publishes OpenAPI schema or contract examples.
3.  Frontend builds API methods and mock fixtures using exact request/response shapes.
4.  Backend implements the same contract.
5.  Each pair integrates as soon as its endpoint is available.
6.  Add a smoke test before moving to the next module.
7.  Do not wait until all modules are complete to connect frontend and backend.

## 11.3 Git workflow

**[DECISION]** - `main`: stable, deployable branch. - `develop`: integration branch if team size/workflow benefits from it. - Feature branches: `feat/backend-bookings`, `feat/frontend-bookings`, etc. - Pull requests require at least one review for schema/API changes. - Keep commits focused. - Do not commit `.env`, credentials, generated build output or local databases. - Avoid parallel edits to the same contract/model file without coordination.

---

# 12. Environment and deployment

## 12.1 Environment variables

Backend `.env.example`:

```env
APP_ENV=development
APP_NAME=Dharti Agri Rentals API
API_V1_PREFIX=/api/v1
DATABASE_URL=postgresql+psycopg://USER:PASSWORD@HOST/DB?sslmode=require
JWT_SECRET_KEY=replace-me
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30
CORS_ORIGINS=http://localhost:5173
STORAGE_PROVIDER=local
STORAGE_BUCKET=
STORAGE_ACCESS_KEY=
STORAGE_SECRET_KEY=
```

Frontend `.env.example`:

```env
VITE_API_BASE_URL=http://localhost:8000/api/v1
```

Never commit actual values. Confirm the exact database driver/URL format used by SQLModel and Neon in the backend implementation.

## 12.2 Local development

Typical commands (adjust to actual scripts):

```bash
# Backend
cd backend
uv sync
uv run uvicorn app.main:app --reload

# Frontend
cd frontend
npm install
npm run dev
```

Optional local PostgreSQL:

```bash
docker compose up -d
```

Neon remains the hosted database. Local Docker DB is for local development/testing only.

## 12.3 Render deployment

### Backend Web Service

- Root directory: `backend`
- Build: install dependencies with `uv sync --frozen` (or the agreed production install command)
- Start: `uv run uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Set `DATABASE_URL`, `JWT_SECRET_KEY`, `CORS_ORIGINS`, and other required secrets in Render environment.
- Run migrations as a controlled pre-deploy/release step or documented deploy command.
- Add `/health` health check.

### Frontend Static Site

- Root directory: `frontend`
- Build: `npm ci && npm run build`
- Publish directory: `dist`
- Set `VITE_API_BASE_URL` to the deployed backend `/api/v1` URL.
- Configure SPA rewrite to serve `index.html` for client-side routes.

**[OPEN]** Confirm Render plan/runtime constraints and exact migration execution mechanism during deployment setup.

## 12.4 Deployment flow

```mermaid
flowchart TD
    A[Git push / merge] --> B[Render build]
    B --> C[Backend dependencies + frontend build]
    C --> D[Run approved DB migrations]
    D --> E[Deploy FastAPI service]
    C --> F[Publish React dist]
    E --> G[Health check]
    F --> H[Frontend smoke test]
    G --> I[End-to-end test]
    H --> I
    I --> J[Demo ready]
```

---

# 13. Testing strategy and acceptance criteria

## 13.1 Backend tests

- Login success/failure and inactive user rejection.
- Password hashes are not returned.
- Role restrictions on protected endpoints.
- Farmer/field foreign-key validation.
- Booking creation and queue order.
- Allocation rejects machine overlap.
- Allocation rejects operator overlap.
- Allocation rejects machine in maintenance/breakdown.
- Concurrent allocation cannot double-book.
- Meter end cannot be below meter start.
- Billable amount is calculated from agreed rate and quantity.
- Payment updates invoice balance correctly.
- Tool late/damage charges cannot produce invalid negative refund.
- Tool cannot be issued twice while already issued.
- Maintenance/breakdown changes machine availability.
- Dashboard aggregations reconcile with underlying records.

## 13.2 Frontend tests / manual QA

- Role sees only permitted navigation/actions.
- Forms show validation and API errors.
- Booking queue filters and refreshes correctly.
- Allocation conflict is understandable.
- Operator can submit a job on a narrow mobile viewport.
- Photo upload shows progress/error.
- Invoice shows correct line items and balance.
- Empty/loading/error states are present.
- No critical page depends on hardcoded mock data.

## 13.3 End-to-end acceptance scenarios

### Scenario 1 — Booking and fair queue

- Create a farmer with a field of 3.5 acres.
- Create a seed drill booking.
- Create a second booking requesting the same slot.
- Show queue order.
- Attempt conflicting allocation and verify rejection.
- Allocate the first booking and verify schedule.

### Scenario 2 — Job and invoice

- Operator starts assigned job.
- Record start/end meter readings and area.
- Attach completion evidence.
- Record farmer confirmation.
- Complete job and generate invoice.
- Verify the amount uses the service’s agreed unit/rate.

### Scenario 3 — Tool deposit

- Issue sprayer with deposit.
- Return it late and damaged.
- Record late and damage charges.
- Verify refund due and any remaining receivable.
- Verify tool status is repair, not available, if condition requires repair.

### Scenario 4 — Breakdown and maintenance

- Report a machine breakdown.
- Verify machine becomes unavailable.
- Record spare part usage and repair.
- Record service meter hours and next due hours.
- Verify machine can be allocated only after resolution.

### Scenario 5 — Owner overview

- Record invoice and partial payment.
- Add diesel and maintenance costs.
- View outstanding dues by village.
- View machine income, running costs and utilization.
- Explain any metrics whose data coverage is incomplete.

## 13.4 Demo success criteria

A reviewer should be able to understand:
- What the system replaces (calls, diary, paper area notes and khata).
- How a request becomes a scheduled job.
- How the system avoids double-booking.
- How actual work becomes a defensible bill.
- How tool deposits and late/damage charges are tracked.
- How breakdowns affect fleet availability.
- How the owner sees income, costs, utilization and outstanding dues.

---

# 14. Hackathon demo narrative

Suggested demo order: 1. Login as manager. 2. Show dashboard and fleet snapshot. 3. Search/create a farmer and save a field in acres. 4. Create two bookings competing for a machine. 5. Show fair queue and attempt a conflicting allocation. 6. Allocate one booking to a machine/operator. 7. Switch to operator view and complete the job with readings and area. 8. Show farmer confirmation and generated invoice. 9. Record a UPI/cash partial payment and show balance due. 10. Show tool rental or maintenance/breakdown workflow if time permits. 11. Return to owner dashboard and explain machine-level performance and village dues.

Do not attempt to demo every P2 integration. A smaller number of complete, defensible workflows is stronger than a large set of superficial screens.

---

# 15. Open decisions register

Resolve these explicitly and record owner/date/decision.

| ID    | Open decision                                        | Why it matters                           | Suggested owner          |
|:------|:-----------------------------------------------------|:-----------------------------------------|:-------------------------|
| OD-01 | Farmer portal/login in MVP?                          | Auth scope and UI complexity             | Product/team lead        |
| OD-02 | JWT storage and refresh-token strategy               | Security and frontend integration        | Backend + frontend leads |
| OD-03 | Photo/object storage provider                        | Completion evidence persistence          | Integrator               |
| OD-04 | Machine-service compatibility model                  | Tractor/implement relationships          | Backend lead             |
| OD-05 | Allocation locking/exclusion strategy                | Prevent double-booking under concurrency | Backend lead             |
| OD-06 | Travel-time calculation method                       | Accurate availability                    | Product/backend          |
| OD-07 | Queue priority and override policy                   | Fairness and auditability                | Product/team             |
| OD-08 | Bigha conversion input policy                        | District variation                       | Product/team             |
| OD-09 | Non-billable stuck/waiting-time approval             | Correct job billing                      | Product/team             |
| OD-10 | Tool deposit and late fee policy                     | Refund calculations                      | Product/team             |
| OD-11 | Operator wage calculation                            | Payroll correctness                      | Product/team             |
| OD-12 | Group pricing representation                         | Agreed farmer-group rate                 | Product/backend          |
| OD-13 | Invoice numbering and correction/refund flow         | Financial auditability                   | Backend lead             |
| OD-14 | Reminder delivery: copy-only or provider integration | Demo scope                               | Frontend/backend         |
| OD-15 | Dashboard utilization denominator                    | KPI interpretation                       | Product/backend          |
| OD-16 | Exact deployment migration process                   | Safe deploy                              | Integrator               |

---

# 16. Final implementation checklist

## Before coding

- [ ] `AGENT.md` and this `PLAN.md` committed.
- [ ] Scope and roles agreed.
- [ ] Schema and ERD reviewed.
- [ ] API contracts reviewed and frozen.
- [ ] Open decisions required for P0 resolved.
- [ ] Repository skeleton created.
- [ ] Environment variables documented.

## During development

- [ ] Backend modules follow router/schema/service/model separation.
- [ ] Frontend API calls use shared service modules.
- [ ] Mock data matches API contract.
- [ ] Migrations are committed.
- [ ] Critical transactions and constraints are tested.
- [ ] Contract changes are coordinated.

## Before demo

- [ ] Neon database migrated and seeded.
- [ ] Backend deployed on Render and health check passes.
- [ ] Frontend deployed on Render and points to correct API.
- [ ] CORS and environment variables verified.
- [ ] Core end-to-end scenarios pass.
- [ ] Demo accounts and data are ready.
- [ ] No secrets are present in repository.
- [ ] Team can explain the architecture, schema, API contract and key business rules.

---

## Appendix A — What is directly from the challenge vs. proposed design

| Topic          | Challenge states                                                                  | This plan proposes                             |
|:---------------|:----------------------------------------------------------------------------------|:-----------------------------------------------|
| Business scale | 1,200 farmers, 40 villages near Indore                                            | Seedable demo dataset                          |
| Fleet          | 8 tractors, 5 seed drills, 2 combines, 2 straw reapers, small tools, 10 operators | Machine/operator tables and statuses           |
| Rates          | ₹1,000/hour, ₹900/acre, ₹2,000/acre, ₹300/day                                     | Rental service catalogue                       |
| Field units    | Save field once in acres; bigha varies                                            | `fields.area_acres` decimal                    |
| Scheduling     | Machine/operator availability, travel time, fair queue, no double promise         | Assignment table, transaction/locking strategy |
| Job proof      | Meter readings, area, photo, farmer confirmation                                  | `jobs` table and upload adapter                |
| Diesel         | Track each fill against machine and job                                           | `diesel_logs`                                  |
| Tools          | Checkout/return, condition, late days, deposit and damage                         | `tools`, `tool_rentals`, charge ledger         |
| Maintenance    | Engine-hour service, breakdown, mechanic, spares                                  | Maintenance, breakdown and parts tables        |
| Finance        | Bills, cash/UPI, dues, reminders, no GST                                          | Invoice/payment ledger and reminder log        |
| People         | Operator hours/pay                                                                | Operator pay records                           |
| Subsidy        | Track 40% new harvester subsidy claim                                             | Subsidy claim record                           |
| Analytics      | Income/running cost/utilization by machine, dues by village                       | Dashboard/report endpoints and KPI definitions |

## Appendix B — MVP principle

The MVP should prove one coherent business loop:

**Farmer → Field → Booking → Queue → Allocation → Job execution → Farmer confirmation → Invoice → Payment/dues → Owner visibility.**

If this loop is reliable, the platform demonstrates the core value of the challenge. Add tools, maintenance, diesel, payroll and subsidy as additional operational modules without compromising the core loop.
