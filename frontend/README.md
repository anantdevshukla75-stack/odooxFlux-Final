# Dharti Agri Rentals — Frontend

React (Vite + Tailwind) frontend for the Agri Equipment Rental Management
System. See `../AGENT.md` and `../PLAN.md` for the project rules and API
contracts.

## Quickstart (local)

```bash
cd frontend
npm install
cp .env.example .env      # VITE_API_BASE_URL + VITE_USE_MOCK_API=false
npm run dev               # http://localhost:5173
```

## Structure

| Directory | What lives there |
|:--|:--|
| `services/` | One API module per domain (`authApi`, `bookingApi`, `farmerApi`, `fleetApi`, `jobApi`, `invoiceApi`, `toolApi`, `dieselApi`, `maintenanceApi`, `payrollApi`, `assistantApi`) — all through the shared `apiClient` |
| `pages/` | Feature screens: dashboard, bookings, schedule (timeline + slot suggestions + reschedule drawer), farmers, fleet, jobs, finance (invoices/payments), tools, diesel, maintenance, payroll, reports |
| `components/` | Reusable UI primitives (`ui/`), layout (`layout/`), common states (`common/`) |
| `context/` | Auth (token + role), Toast, Theme |
| `hooks/` | `useAsync` (loading/empty/error per fetch), `useDebounce`, `useVoiceAssistant` (browser Speech API) |
| `components/assistant/` | Floating AI voice assistant widget (STT/TTS via browser APIs; LLM via backend) |

## Conventions

- All requests go through `apiClient.js`: Bearer token attached, errors
  normalized to `{status, code, message, fieldErrors}`, list responses
  (`{items, total, limit, offset}`) unwrapped to arrays with `.total`.
- Money/decimals arrive as JSON **numbers**; datetimes are ISO-8601 with
  timezone — use `utils/format.js` helpers (IST display) everywhere.
- Role-aware routing in `utils/roleRoutes.js`; operators see jobs/diesel,
  mechanics see machines/maintenance — but the **backend enforces** access,
  the UI only hides what's irrelevant.
- `mockAdapter.js` exists for offline development (`VITE_USE_MOCK_API=true`);
  production always uses the real API. Mock fixtures should mirror real
  shapes (the client also normalizes Page envelopes either way).
