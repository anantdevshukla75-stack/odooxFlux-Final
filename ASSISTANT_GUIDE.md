# Dharti Agri Rentals — AI Voice Assistant Guide

This guide documents the multilingual (**Hindi**, **English**, and **Hinglish**) AI voice assistant integrated into the existing **Dharti Agri Rentals** FastAPI + React/Vite application.

---

## 1. Architecture Overview

The assistant is added as an isolated module inside the existing backend and frontend without modifying database schemas, migrations, or core business services.

- **Backend (`backend/app/assistant/`):** FastAPI endpoints call a LangGraph `StateGraph` workflow backed by Groq (`ChatGroq` via `langchain-groq`) for structured intent extraction, deterministic RBAC checks, controlled read-only tools, and signed expiring write-action proposals.
- **Frontend (`frontend/src/components/assistant/`):** A floating `<AssistantWidget />` mounted once inside `AppLayout.jsx` uses the browser Web Speech API (`hi-IN` / `en-IN`) for speech-to-text, `SpeechSynthesis` for optional spoken replies, and a typed-input fallback. All requests go through the existing authenticated Axios client (`apiClient.js`).
- **Security boundary:** `GROQ_API_KEY` and `GROQ_MODEL` exist strictly on the backend. The frontend never calls Groq directly and never stores AI credentials.
- **Resilience:** When `ASSISTANT_ENABLED=false` or Groq credentials are missing, FastAPI still boots normally and serves all core Dharti APIs; assistant requests return safe `503` responses with typed-error messaging.

---

## 2. Installed Dependencies

### Backend (`backend/pyproject.toml`, managed via `uv`)
- `langchain-core>=1.9.6`
- `langchain-groq>=1.2.1`
- `langgraph>=1.3.6`
- Dev: `pytest>=9.2.0`

### Frontend
No new npm packages were installed. Speech recognition and synthesis use native browser APIs (`SpeechRecognition`/`webkitSpeechRecognition` and `speechSynthesis`).

---

## 3. Environment Variables

Configure these **backend-only** variables (in `backend/.env` locally or Render Backend Environment Variables in production):

| Variable | Default | Required | Purpose |
| --- | --- | --- | --- |
| `ASSISTANT_ENABLED` | `true` | No | Master feature flag (`false` disables the assistant cleanly) |
| `GROQ_API_KEY` | `""` | Yes (for live AI) | Groq API secret — never commit or expose to Vite |
| `GROQ_MODEL` | `""` | Yes (for live AI) | Groq model identifier (e.g. `openai/gpt-oss-120b`) |
| `ASSISTANT_TIMEOUT_SECONDS` | `20` | No | Timeout for Groq requests |
| `ASSISTANT_MAX_RETRIES` | `1` | No | Retry count for transient Groq failures |
| `ASSISTANT_MAX_INPUT_CHARS` | `1200` | No | Maximum transcript length per request |
| `ASSISTANT_PROPOSAL_TTL_SECONDS` | `600` | No | Expiration lifetime for signed action-confirmation tokens |

> **Frontend (`frontend/.env*`):** Keep only the existing `VITE_API_BASE_URL` (and local mock flags where used). Never add `GROQ_API_KEY` or `VITE_GROQ_*`.

---

## 4. Backend API Endpoints

All routes are mounted under `/api/v1/assistant` and require standard Bearer JWT authentication (`get_current_user`).

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/assistant/health` | Returns `{ enabled, configured, model_configured, status }` without exposing secrets (`ready`, `disabled`, `not_configured`). |
| `POST` | `/api/v1/assistant/message` | Accepts `{ transcript, language_hint }` (`"hi-IN" \| "en-IN" \| "auto"`) and runs the LangGraph workflow. Returns intent, entities, response text, optional `data`, `navigate_to`, and optional `action_proposal`. |
| `POST` | `/api/v1/assistant/confirm` | Accepts `{ confirmation_token }`. Verifies HS256 signature, expiry, user/role binding, and replay guard before executing or handing off the action. |
| `POST` | `/api/v1/assistant/reject` | Accepts `{ confirmation_token, reason? }`. Records cancellation in `audit_logs` so the proposal cannot be replayed. |

---

## 5. LangGraph Tool-Calling Agent (`backend/app/assistant/graph.py`)

Each `/message` request runs a real LangGraph `StateGraph(AgentState)` ReAct loop powered by native LLM tool calling (`ChatGroq.bind_tools(...)` + `ToolNode` + `tools_condition`). No JWTs, passwords, or API keys are ever stored in graph state or `ToolMessage`s.

```mermaid
flowchart TD
    START([START]) --> agent["agent (ChatGroq + role-scoped tools)"]
    agent -->|_route_after_agent: tool_calls| tools["tools (LangGraph ToolNode)"]
    tools --> agent
    agent -->|_route_after_agent: final reply or max steps| finalize
    finalize --> END([END])
```

- **Bounded loop:** `MAX_TOOL_ITERATIONS = 5` — once reached, the agent is invoked with `allow_tools=False` so it delivers a grounded final answer without looping.
- **Role-scoped binding:** `build_assistant_tools(ctx)` binds only the `@tool` functions permitted for `current_user.role`, and every tool re-checks permissions / `operator_id` ownership at runtime.
- **Multi-turn context:** `POST /api/v1/assistant/message` optionally accepts sanitized `history` (last 8 user/assistant turns) for follow-up questions.
- **Registered tools (`backend/app/assistant/tools.py`):**
  - *All staff:* `navigate_to_page`, `get_machine_status`, `list_machines`, `list_rental_services`, `propose_breakdown_report`
  - *`admin`, `manager`, `mechanic`:* `get_open_breakdowns`, `get_low_stock_spare_parts`
  - *`admin`, `manager`, `operator`:* `get_jobs_summary`, `propose_diesel_entry`, `propose_job_completion`
  - *`admin`, `manager`:* `get_revenue_report`, `get_booking_report`, `get_outstanding_dues`, `get_operator_hours`, `check_availability`, `search_farmers`, `propose_booking`
- **Write safety:** Every `propose_*` tool ONLY returns a signed, expiring confirmation token (`ActionProposal`). Real database writes happen exclusively via `POST /api/v1/assistant/confirm`.
- **Error mapping (`backend/app/assistant/llm.py`):** Provider errors translate cleanly to `429 ASSISTANT_RATE_LIMITED`, `504 ASSISTANT_TIMEOUT`, or `503 ASSISTANT_DISABLED` / `ASSISTANT_NOT_CONFIGURED` / `ASSISTANT_UNAVAILABLE`.

---

## 6. Intents & Role Permissions

Actual database roles in this repository are `admin`, `manager`, `operator`, and `mechanic` (there is no `farmer` login role). Matrix mirrors `backend/app/assistant/permissions.py`:

| Intent | Type | Allowed Roles | Behavior |
| --- | --- | --- | --- |
| `navigation` | Nav | All staff | Resolves allowed frontend route (`PAGE_ROUTES`) per role |
| `create_booking` | Write proposal | `admin`, `manager` | Hands off prefilled details to `/bookings/new` (`assistantPrefill`) for farmer/field selection |
| `check_availability` | Read | `admin`, `manager` | Returns available machines/operators and advisory `allocation_service.find_slots(...)` suggestions |
| `job_completion` | Read / Write proposal | `admin`, `manager`, `operator` | Query mode shows pending/active job counts (operator-scoped); `action_mode="complete"` hands off to `/jobs` with prefilled values |
| `diesel_entry` | Write proposal | `admin`, `manager`, `operator` | Executes `DieselLog` creation on explicit confirm (or opens `/diesel/new` prefilled) |
| `breakdown_report` | Write proposal | All staff | Calls `maintenance_service.report_breakdown(...)` on explicit confirm and marks machine unavailable |
| `machine_status` | Read | All staff | Single machine or fleet status summary; diesel totals and open breakdown counts included only for `admin`/`manager`/`mechanic` |
| `revenue_report` | Read | `admin`, `manager` | Billed revenue, collections, and outstanding dues via `reporting_service` |
| `booking_report` | Read | `admin`, `manager` | Completed, created, and queued booking counts |
| `operator_hours` | Read | `admin`, `manager` | Operator hours/pay summary via `reporting_service` |
| `outstanding_dues` | Read | `admin`, `manager` | Total outstanding dues, overdue invoice count, and top villages |
| `general_question` | General | All staff | Helpful assistant response in user language |
| `unknown` | Fallback | All staff | Asks user to clarify |

---

## 7. Confirmation, Authorization & Replay Protection

Write operations never execute immediately from speech:

1. `/message` returns an `action_proposal` containing an HS256-signed `confirmation_token` bound to `proposal_id`, `user_id`, `role`, `action_type`, and `payload`, expiring after `ASSISTANT_PROPOSAL_TTL_SECONDS`.
2. The UI displays `AssistantActionCard.jsx` with the summary and explicit **Confirm** / **Cancel** buttons.
3. `/confirm` and `/reject` verify signature, expiry, `sub == current_user.id`, `role == current_user.role`, and intent permission.
4. **Zero-migration replay protection (`backend/app/assistant/proposal_security.py`):** Executed (`action="create"`) and rejected (`action="status_change"`) proposal IDs are recorded in the existing `audit_logs` table with `entity_type="assistant_proposal"`. Reusing a token returns `409 Conflict`.

---

## 8. Browser Speech Compatibility

| Capability | Chrome / Edge (Desktop & Android) | Safari (Recent) | Firefox |
| --- | --- | --- | --- |
| Speech Recognition (`hi-IN`, `en-IN`) | Supported | Supported (varies by version) | Not supported |
| Speech Synthesis (TTS) | Supported | Supported | Supported (voice availability varies) |
| Typed Input Fallback | Supported | Supported | Supported |

- Microphone access requires **HTTPS** (or `localhost`) and explicit user action.
- Hindi TTS voices depend on OS/browser voice packs; when unavailable, replies still render as text.

---

## 9. Deployment Procedure (Existing Render + Neon Setup)

### Backend (Render Web Service — Docker)
- Build context: `backend/` (`backend/Dockerfile`, `python3.12-bookworm-slim`, `uv sync --frozen --no-dev`).
- Start command: `uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}`.
- Health check path: `/health`.
- Pre-deploy command: `uv run alembic upgrade head` (no new migrations added by the assistant).
- Required Render env vars to set:
  - `ASSISTANT_ENABLED=true`
  - `GROQ_API_KEY=<your-groq-key>`
  - `GROQ_MODEL=openai/gpt-oss-120b` (or another verified Groq model)
  - Verify `CORS_ORIGINS` includes the production frontend origin (`https://dharti-app.onrender.com`).

### Frontend (Render Static Site)
- Root directory: `frontend/`.
- Build command: `npm ci && npm run build`.
- Publish directory: `dist` (keep `_redirects` for SPA routing).
- Keep the existing production `VITE_API_BASE_URL` pointing to `https://dharti-api.onrender.com/api/v1`.

### Safe Post-Deploy Verification (Read-Only)
1. `GET https://dharti-api.onrender.com/health` returns `200`.
2. Authenticated `GET https://dharti-api.onrender.com/api/v1/assistant/health` returns `status: "ready"`.
3. Open the floating assistant button on `https://dharti-app.onrender.com`, test a typed read query (e.g., `"Show machine status"`), and verify unauthorized intents are denied cleanly without logging out.

---

## 10. Troubleshooting

- **`404` on `/api/v1/assistant/health`:** The deployed Render backend is running an older commit. Commit, push, and redeploy the backend service.
- **`503 ASSISTANT_NOT_CONFIGURED`:** `GROQ_API_KEY` or `GROQ_MODEL` is missing/empty on the server. Set them in Render env vars and redeploy.
- **`503 ASSISTANT_DISABLED`:** `ASSISTANT_ENABLED` is `false`. Set to `true` when ready.
- **`429 ASSISTANT_RATE_LIMITED`:** Groq rate limit reached; wait briefly and retry.
- **`504 ASSISTANT_TIMEOUT`:** Groq exceeded `ASSISTANT_TIMEOUT_SECONDS`; retry or increase timeout slightly.
- **`400 INVALID_OR_EXPIRED_PROPOSAL` / `409 PROPOSAL_ALREADY_EXECUTED`:** Proposal expired or was already confirmed/cancelled; re-issue the request.
- **Microphone blocked / unsupported:** Allow browser mic permission on HTTPS, or use the typed input bar.

---

## 11. Known Limitations

- **No raw audio upload:** Speech-to-text relies on the browser Web Speech API; unsupported browsers use typed input.
- **Advisory booking & job handoffs:** `create_booking` and `job_completion` prefill forms (`location.state.assistantPrefill`) instead of silently creating records, so exact farmer/field/job IDs remain human-verified.
- **Live Render drift:** As verified during final checks, `https://dharti-api.onrender.com` must be redeployed with the latest backend commits (Parts 1–3 and `/assistant/*`) and configured with `GROQ_API_KEY`/`GROQ_MODEL` before production voice queries work.
- **Pre-existing backend endpoint gaps:** `GET /users` and `GET /breakdowns/{id}/parts-used` remain unimplemented outside the assistant scope.
