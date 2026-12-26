"""Real LangGraph StateGraph orchestrating the Dharti Agri Rentals voice assistant.

Graph flow:
START -> normalize_input -> classify_intent -> validate_intent_and_context
      -> check_permissions -> check_missing_info -> [conditional]
           |-- deny -> prepare_final_response -> END
           |-- clarify -> ask_clarification -> prepare_final_response -> END
           |-- navigation -> execute_navigation -> validate_result -> prepare_final_response -> END
           |-- read -> execute_read_tool -> validate_result -> prepare_final_response -> END
           |-- write_proposal -> prepare_action_proposal -> validate_result -> wait_for_approval -> prepare_final_response -> END
           |-- general -> prepare_general_response -> prepare_final_response -> END
"""

from __future__ import annotations

import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from langgraph.graph import END, START, StateGraph
from sqlmodel import Session

from app.assistant.llm import classify_with_groq
from app.assistant.permissions import is_intent_allowed, resolve_navigation_route
from app.assistant.proposal_security import sign_proposal_token
from app.assistant.schemas import AssistantState
from app.assistant.tools import (
    find_machine,
    prepare_write_proposal,
    run_read_tool,
)
from app.models.user import User

IST = timezone(timedelta(hours=5, minutes=30))

READ_INTENTS = frozenset({
    "check_availability",
    "job_completion",
    "machine_status",
    "revenue_report",
    "booking_report",
    "operator_hours",
    "outstanding_dues",
})

WRITE_INTENTS = frozenset({
    "create_booking",
    "breakdown_report",
    "diesel_entry",
})

_WHITESPACE_RE = re.compile(r"\s+")


def _format_read_reply(intent: str, data: dict[str, Any], language: str) -> str:
    hi = language in ("hi", "hinglish")
    if intent == "outstanding_dues":
        amt = data.get("total_outstanding_dues", 0)
        overdue = data.get("overdue_invoices_count", 0)
        if hi:
            return f"Kul outstanding farmer payments ₹{amt:,.0f} hain ({overdue} overdue invoice)."
        return f"Total outstanding farmer dues are ₹{amt:,.0f} across {overdue} overdue invoice(s)."
    if intent == "booking_report":
        completed = data.get("bookings_completed", 0)
        created = data.get("bookings_created", 0)
        queue = data.get("active_queue_count", 0)
        if hi:
            return f"Is period mein {completed} bookings complete hui hain (total {created} created, {queue} queue mein)."
        return f"{completed} booking(s) completed ({created} created, {queue} currently in queue)."
    if intent == "revenue_report":
        rev = data.get("totals_revenue", data.get("revenue", 0))
        col = data.get("totals_collections", data.get("collections", 0))
        dues = data.get("outstanding_dues")
        dues_part = f" · Pending dues: ₹{dues:,.0f}" if dues is not None else ""
        if hi:
            return f"Billed revenue ₹{rev:,.0f} aur collections ₹{col:,.0f} hain{dues_part}."
        return f"Billed revenue is ₹{rev:,.0f} and collections are ₹{col:,.0f}{dues_part}."
    if intent == "job_completion":
        pending = data.get("pending_jobs_count", 0)
        if hi:
            return f"Abhi {pending} job(s) pending/active hain."
        return f"There are currently {pending} pending/active job(s)."
    if intent == "machine_status":
        if "asset_code" in data:
            diesel = ""
            if "diesel_cost" in data:
                diesel = (
                    f" · Diesel: {data['diesel_litres']:.1f} L (₹{data['diesel_cost']:,.0f})"
                )
            return f"{data['name']} ({data['asset_code']}): {data['status']}, {data['current_meter_hours']:.1f} hrs{diesel}."
        maint = data.get("maintenance_machines") or []
        brk = data.get("breakdown_machines") or []
        parts = [f"Fleet total: {data.get('total_machines', 0)} machines"]
        if maint:
            parts.append("Maintenance: " + ", ".join(m["asset_code"] for m in maint))
        if brk:
            parts.append("Breakdown: " + ", ".join(m["asset_code"] for m in brk))
        return " · ".join(parts) + "."
    if intent == "check_availability":
        m_count = len(data.get("available_machines") or [])
        o_count = len(data.get("available_operators") or [])
        slots = data.get("suggested_slots") or []
        slot_txt = f" ({len(slots)} advisory slot(s) found)" if slots else ""
        return f"{m_count} machine(s) and {o_count} operator(s) are currently marked available{slot_txt}. Verify exact time slots on Schedule."
    if intent == "operator_hours":
        ops = data.get("operators") or []
        return f"Loaded hours/pay summary for {len(ops)} operator(s)."
    return "Here is the requested data."


def build_assistant_graph(
    *,
    session: Session,
    current_user: User,
    llm_model: Any | None = None,
):
    """Build and compile the request-scoped LangGraph StateGraph."""

    def normalize_input(state: AssistantState) -> AssistantState:
        raw = state.get("raw_transcript") or ""
        cleaned = _WHITESPACE_RE.sub(" ", raw).strip()
        today = datetime.now(IST).date().isoformat()
        return {
            "normalized_transcript": cleaned,
            "today_ist": today,
            "authorized": True,
            "confirmation_status": "not_required",
        }

    def classify_intent(state: AssistantState) -> AssistantState:
        parsed = classify_with_groq(
            transcript=state["normalized_transcript"],
            user_role=state["user_role"],
            today_ist=state["today_ist"],
            language_hint=state.get("language_hint") or "auto",
            model=llm_model,
        )
        return {
            "intent": parsed.intent,
            "language": parsed.language,
            "confidence": parsed.confidence,
            "entities": parsed.entities.model_dump(exclude_none=True),
            "missing_fields": list(parsed.missing_fields),
            "clarification_required": parsed.clarification_required,
            "confirmation_required": parsed.confirmation_required,
            "llm_response": parsed.user_facing_response,
        }

    def validate_intent_and_context(state: AssistantState) -> AssistantState:
        intent = state.get("intent") or "unknown"
        entities = dict(state.get("entities") or {})
        missing = list(state.get("missing_fields") or [])

        # Deterministic missing-field checks for sensitive write operations
        if intent == "breakdown_report":
            machine = find_machine(session, entities)
            if machine is None and "machine_asset_code" not in missing:
                missing.append("machine_asset_code")
            if not entities.get("description") and "description" not in missing:
                missing.append("description")

        if intent == "diesel_entry":
            machine = find_machine(session, entities)
            if machine is None and "machine_asset_code" not in missing:
                missing.append("machine_asset_code")
            if entities.get("quantity_litres") is None and "quantity_litres" not in missing:
                missing.append("quantity_litres")
            if entities.get("cost_amount") is None and "cost_amount" not in missing:
                missing.append("cost_amount")

        return {
            "intent": intent,
            "entities": entities,
            "missing_fields": missing,
        }

    def check_permissions(state: AssistantState) -> AssistantState:
        role = state["user_role"]
        intent = state["intent"]
        if not is_intent_allowed(role, intent):
            return {
                "authorized": False,
                "route": "deny",
                "denied_message": f"Your role ({role}) does not have permission for this action.",
            }
        if intent == "navigation":
            route_path, permitted = resolve_navigation_route(
                role, (state.get("entities") or {}).get("target_page")
            )
            if not permitted:
                return {
                    "authorized": False,
                    "route": "deny",
                    "denied_message": f"Your role ({role}) cannot open that page.",
                }
            return {"authorized": True, "navigate_to": route_path}
        return {"authorized": True}

    def check_missing_info(state: AssistantState) -> AssistantState:
        if not state.get("authorized", True):
            return {"route": "deny"}
        intent = state.get("intent") or "unknown"
        entities = state.get("entities") or {}
        missing = state.get("missing_fields") or []
        if intent == "unknown":
            return {"route": "general", "clarification_required": True}
        is_job_complete_action = intent == "job_completion" and entities.get("action_mode") == "complete"
        if (state.get("clarification_required") or len(missing) > 0) and (
            intent in WRITE_INTENTS or is_job_complete_action
        ):
            return {"route": "clarify", "clarification_required": True}
        if intent == "navigation":
            return {"route": "navigation"}
        if is_job_complete_action:
            return {"route": "write_proposal"}
        if intent in READ_INTENTS:
            return {"route": "read"}
        if intent in WRITE_INTENTS:
            return {"route": "write_proposal"}
        return {"route": "general"}

    def ask_clarification(state: AssistantState) -> AssistantState:
        missing = state.get("missing_fields") or []
        labels = ", ".join(m.replace("_", " ") for m in missing)
        msg = (
            state.get("llm_response")
            or f"Please share these missing details so I can prepare the action: {labels}."
        )
        return {
            "clarification_required": True,
            "confirmation_required": False,
            "final_response": msg,
        }

    def execute_navigation(state: AssistantState) -> AssistantState:
        nav_to = state.get("navigate_to")
        if nav_to:
            return {
                "final_response": state.get("llm_response") or f"Opening {nav_to}.",
                "tool_result": {"navigate_to": nav_to},
            }
        return {
            "final_response": state.get("llm_response") or "Which page would you like to open?",
            "clarification_required": True,
        }

    def execute_read_tool(state: AssistantState) -> AssistantState:
        result = run_read_tool(
            state["intent"],
            state.get("entities") or {},
            session,
            current_user,
        )
        reply = _format_read_reply(state["intent"], result, state.get("language") or "en")
        return {
            "tool_result": result,
            "confirmation_required": False,
            "final_response": reply,
        }

    def prepare_action_proposal(state: AssistantState) -> AssistantState:
        payload, summary, nav_to = prepare_write_proposal(
            state["intent"],
            state.get("entities") or {},
            session,
        )
        proposal_id = uuid.uuid4()
        token, expires_at = sign_proposal_token(
            proposal_id=proposal_id,
            user_id=current_user.id,
            user_role=current_user.role,
            action_type=state["intent"],
            payload=payload,
        )
        return {
            "navigate_to": nav_to,
            "confirmation_required": True,
            "action_proposal": {
                "proposal_id": str(proposal_id),
                "type": state["intent"],
                "status": "awaiting_confirmation",
                "summary": summary,
                "prefilled_payload": payload,
                "navigate_to": nav_to,
                "confirmation_token": token,
                "expires_at": expires_at.isoformat(),
            },
            "final_response": summary,
        }

    def wait_for_approval(state: AssistantState) -> AssistantState:
        return {"confirmation_status": "awaiting_confirmation"}

    def prepare_general_response(state: AssistantState) -> AssistantState:
        return {
            "final_response": state.get("llm_response")
            or "I can help with bookings, availability, jobs, machines, diesel, breakdowns, dues, and reports in Hindi, English, or Hinglish.",
        }

    def validate_result(state: AssistantState) -> AssistantState:
        # Hook ensuring response text is always populated
        if not state.get("final_response"):
            return {"final_response": "Request processed."}
        return {}

    def prepare_final_response(state: AssistantState) -> AssistantState:
        if not state.get("authorized", True):
            return {
                "final_response": state.get("denied_message")
                or "You do not have permission for this action.",
                "confirmation_required": False,
            }
        return {"final_response": state.get("final_response") or "Done."}

    graph = StateGraph(AssistantState)
    graph.add_node("normalize_input", normalize_input)
    graph.add_node("classify_intent", classify_intent)
    graph.add_node("validate_intent_and_context", validate_intent_and_context)
    graph.add_node("check_permissions", check_permissions)
    graph.add_node("check_missing_info", check_missing_info)
    graph.add_node("ask_clarification", ask_clarification)
    graph.add_node("execute_navigation", execute_navigation)
    graph.add_node("execute_read_tool", execute_read_tool)
    graph.add_node("prepare_action_proposal", prepare_action_proposal)
    graph.add_node("wait_for_approval", wait_for_approval)
    graph.add_node("prepare_general_response", prepare_general_response)
    graph.add_node("validate_result", validate_result)
    graph.add_node("prepare_final_response", prepare_final_response)

    graph.add_edge(START, "normalize_input")
    graph.add_edge("normalize_input", "classify_intent")
    graph.add_edge("classify_intent", "validate_intent_and_context")
    graph.add_edge("validate_intent_and_context", "check_permissions")
    graph.add_edge("check_permissions", "check_missing_info")

    graph.add_conditional_edges(
        "check_missing_info",
        lambda s: s.get("route", "general"),
        {
            "deny": "prepare_final_response",
            "clarify": "ask_clarification",
            "navigation": "execute_navigation",
            "read": "execute_read_tool",
            "write_proposal": "prepare_action_proposal",
            "general": "prepare_general_response",
        },
    )

    graph.add_edge("ask_clarification", "prepare_final_response")
    graph.add_edge("execute_navigation", "validate_result")
    graph.add_edge("execute_read_tool", "validate_result")
    graph.add_edge("prepare_action_proposal", "wait_for_approval")
    graph.add_edge("wait_for_approval", "validate_result")
    graph.add_edge("prepare_general_response", "prepare_final_response")
    graph.add_edge("validate_result", "prepare_final_response")
    graph.add_edge("prepare_final_response", END)

    return graph.compile()
