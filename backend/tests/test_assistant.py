"""Unit tests for the LangGraph tool-calling AI voice assistant (mocked LLM, zero DB writes)."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import patch

import pytest
from jose import jwt
from langchain_core.messages import AIMessage, ToolMessage

from app.assistant.graph import MAX_TOOL_ITERATIONS
from app.assistant.llm import invoke_agent_llm
from app.assistant.proposal_security import (
    PROPOSAL_PURPOSE,
    assert_proposal_not_consumed,
    sign_proposal_token,
    verify_proposal_token,
)
from app.assistant.schemas import ConversationTurn
from app.assistant.service import (
    confirm_assistant_proposal,
    get_assistant_health,
    handle_assistant_message,
    reject_assistant_proposal,
)
from app.assistant.tools import ToolExecutionContext, build_assistant_tools
from app.core.config import settings
from app.core.errors import ApiError
from app.models.user import User


def _make_user(role: str = "admin", operator_id: uuid.UUID | None = None) -> User:
    return User(
        id=uuid.uuid4(),
        full_name=f"Test {role.title()}",
        phone="9900000001",
        password_hash="not-used",
        role=role,
        operator_id=operator_id,
        is_active=True,
    )


class _ScriptedToolLLM:
    """Fake chat model supporting bind_tools() and returning scripted AIMessages."""

    def __init__(self, responses):
        self._responses = list(responses)
        self.bound_tools = []
        self.calls = []

    def bind_tools(self, tools):
        self.bound_tools = list(tools)
        return self

    def invoke(self, messages):
        self.calls.append(messages)
        if not self._responses:
            raise AssertionError("No more scripted LLM responses left")
        next_item = self._responses.pop(0)
        if isinstance(next_item, Exception):
            raise next_item
        return next_item


class _FakeExecResult:
    def __init__(self, value=None):
        self._value = value

    def first(self):
        return self._value

    def all(self):
        if self._value is None:
            return []
        return self._value if isinstance(self._value, list) else [self._value]

    def one(self):
        return self._value


class _FakeSession:
    def __init__(self, existing_audit=None):
        self.added = []
        self.committed = False
        self.existing_audit = existing_audit

    def exec(self, _query):
        return _FakeExecResult(self.existing_audit)

    def add(self, obj):
        self.added.append(obj)

    def commit(self):
        self.committed = True

    def refresh(self, _obj):
        pass


def test_role_scoped_tool_binding():
    session = _FakeSession()

    admin_tools = {t.name for t in build_assistant_tools(ToolExecutionContext(session, _make_user("admin")))}
    manager_tools = {t.name for t in build_assistant_tools(ToolExecutionContext(session, _make_user("manager")))}
    operator_tools = {t.name for t in build_assistant_tools(ToolExecutionContext(session, _make_user("operator")))}
    mechanic_tools = {t.name for t in build_assistant_tools(ToolExecutionContext(session, _make_user("mechanic")))}

    # Admin & Manager get full finance, booking, and ops tools
    assert {"get_revenue_report", "get_outstanding_dues", "propose_booking", "search_farmers", "check_availability"} <= admin_tools
    assert admin_tools == manager_tools

    # Operator gets job/diesel/breakdown tools, NOT finance or booking creation
    assert {"get_jobs_summary", "propose_diesel_entry", "propose_job_completion", "propose_breakdown_report"} <= operator_tools
    assert "get_revenue_report" not in operator_tools
    assert "get_outstanding_dues" not in operator_tools
    assert "propose_booking" not in operator_tools
    assert "get_low_stock_spare_parts" not in operator_tools

    # Mechanic gets breakdown/maintenance/spare-part tools, NOT finance or diesel entry
    assert {"get_open_breakdowns", "get_low_stock_spare_parts", "get_machine_status", "propose_breakdown_report"} <= mechanic_tools
    assert "get_revenue_report" not in mechanic_tools
    assert "propose_diesel_entry" not in mechanic_tools
    assert "propose_booking" not in mechanic_tools


def test_tool_call_outstanding_dues_round_trip():
    session = _FakeSession()
    user = _make_user("admin")
    llm = _ScriptedToolLLM(
        [
            AIMessage(
                content="",
                tool_calls=[{"id": "call_1", "name": "get_outstanding_dues", "args": {}}],
            ),
            AIMessage(content="कुल बकाया भुगतान ₹42,000 है (3 overdue invoices)."),
        ]
    )
    fake_summary = SimpleNamespace(outstanding_dues=Decimal("42000"), overdue_invoices_count=3)
    with patch("app.assistant.tools.reporting_service.dashboard_summary", return_value=fake_summary), patch(
        "app.assistant.tools.reporting_service.village_dues", return_value=[]
    ):
        res = handle_assistant_message(
            transcript="किसानों का बकाया भुगतान कितना है?",
            language_hint="hi-IN",
            session=session,
            current_user=user,
            llm_model=llm,
        )
    assert res.intent == "outstanding_dues"
    assert res.language == "hi"
    assert res.tools_used == ["get_outstanding_dues"]
    assert res.authorized is True
    assert "42,000" in res.response
    assert res.data["get_outstanding_dues"]["total_outstanding_dues"] == 42000.0
    # Second LLM call received the ToolMessage from ToolNode
    second_call_msgs = (
        llm.calls[1].to_messages() if hasattr(llm.calls[1], "to_messages") else llm.calls[1]
    )
    assert any(isinstance(m, ToolMessage) for m in second_call_msgs)


def test_multi_tool_call_revenue_and_machines():
    session = _FakeSession()
    user = _make_user("manager")
    llm = _ScriptedToolLLM(
        [
            AIMessage(
                content="",
                tool_calls=[
                    {"id": "call_rev", "name": "get_revenue_report", "args": {"period": "today"}},
                    {"id": "call_nav", "name": "navigate_to_page", "args": {"target_page": "reports"}},
                ],
            ),
            AIMessage(content="Aaj billed revenue ₹12,000 aur collections ₹8,000 hain. Reports page open kar sakte hain."),
        ]
    )
    fake_summary = SimpleNamespace(
        period="today",
        revenue=Decimal("12000"),
        collections=Decimal("8000"),
        outstanding_dues=Decimal("25000"),
        overdue_invoices_count=2,
    )
    with patch("app.assistant.tools.reporting_service.dashboard_summary", return_value=fake_summary):
        res = handle_assistant_message(
            transcript="Aaj ki revenue batao aur reports page kholo",
            language_hint="hi-IN",
            session=session,
            current_user=user,
            llm_model=llm,
        )
    assert "get_revenue_report" in res.tools_used
    assert "navigate_to_page" in res.tools_used
    assert res.navigate_to == "/reports"
    assert res.authorized is True
    assert res.data["get_revenue_report"]["billed_revenue"] == 12000.0


def test_propose_booking_tool_creates_signed_proposal_without_db_write():
    session = _FakeSession()
    user = _make_user("manager")
    llm = _ScriptedToolLLM(
        [
            AIMessage(
                content="",
                tool_calls=[
                    {
                        "id": "call_book",
                        "name": "propose_booking",
                        "args": {
                            "service_name": "Seed Drill",
                            "area_acres": 3.0,
                            "requested_date": "2026-12-28",
                        },
                    }
                ],
            ),
            AIMessage(content="Seed drill booking form ready hai. Confirm & Execute dabayein."),
        ]
    )
    with patch("app.assistant.tools.find_service", return_value=None):
        res = handle_assistant_message(
            transcript="Mujhe kal teen acre ke liye seed drill book karni hai.",
            language_hint="hi-IN",
            session=session,
            current_user=user,
            llm_model=llm,
        )
    assert res.intent == "create_booking"
    assert res.tools_used == ["propose_booking"]
    assert res.confirmation_required is True
    assert res.action_proposal is not None
    assert res.action_proposal.status == "awaiting_confirmation"
    assert res.action_proposal.navigate_to == "/bookings/new"
    assert res.action_proposal.prefilled_payload["area_acres"] == 3.0
    assert res.action_proposal.confirmation_token is not None
    assert session.committed is False  # Zero DB writes during /message


def test_propose_breakdown_tool_verifies_machine_and_signs_token():
    session = _FakeSession()
    user = _make_user("mechanic")
    fake_machine = SimpleNamespace(id=uuid.uuid4(), asset_code="CH-003", name="Combine Harvester 03")
    llm = _ScriptedToolLLM(
        [
            AIMessage(
                content="",
                tool_calls=[
                    {
                        "id": "call_brk",
                        "name": "propose_breakdown_report",
                        "args": {
                            "machine_asset_code": "CH-003",
                            "description": "Hydraulic problem",
                            "severity": "high",
                        },
                    }
                ],
            ),
            AIMessage(content="CH-003 breakdown report ready hai. Confirm karke submit karein."),
        ]
    )
    with patch("app.assistant.tools.find_machine", return_value=fake_machine):
        res = handle_assistant_message(
            transcript="Tractor CH-003 mein hydraulic problem aa gayi hai.",
            language_hint="hi-IN",
            session=session,
            current_user=user,
            llm_model=llm,
        )
    assert res.intent == "breakdown_report"
    assert res.authorized is True
    assert res.confirmation_required is True
    assert res.action_proposal.prefilled_payload["machine_id"] == str(fake_machine.id)
    assert res.navigate_to == f"/machines/{fake_machine.id}"
    assert session.committed is False


def test_propose_breakdown_missing_machine_requests_clarification():
    session = _FakeSession()
    user = _make_user("mechanic")
    llm = _ScriptedToolLLM(
        [
            AIMessage(
                content="",
                tool_calls=[
                    {
                        "id": "call_brk_miss",
                        "name": "propose_breakdown_report",
                        "args": {
                            "machine_asset_code": "ZZ-999",
                            "description": "Engine noise",
                        },
                    }
                ],
            ),
            AIMessage(content="ZZ-999 machine nahi mili. Kripya sahi asset code batayein."),
        ]
    )
    with patch("app.assistant.tools.find_machine", return_value=None):
        res = handle_assistant_message(
            transcript="ZZ-999 mein engine noise aa rahi hai",
            language_hint="hi-IN",
            session=session,
            current_user=user,
            llm_model=llm,
        )
    assert res.clarification_required is True
    assert "machine_asset_code" in res.missing_fields
    assert res.action_proposal is None


def test_navigation_denied_for_operator_reports():
    session = _FakeSession()
    user = _make_user("operator")
    llm = _ScriptedToolLLM(
        [
            AIMessage(
                content="",
                tool_calls=[{"id": "call_nav", "name": "navigate_to_page", "args": {"target_page": "reports"}}],
            ),
            AIMessage(content="Sorry, operators do not have permission to open Reports."),
        ]
    )
    res = handle_assistant_message(
        transcript="Open reports page",
        language_hint="en-IN",
        session=session,
        current_user=user,
        llm_model=llm,
    )
    assert res.authorized is False
    assert res.navigate_to is None


def test_operator_job_completion_proposal_via_tool_call():
    session = _FakeSession()
    user = _make_user("operator", operator_id=uuid.uuid4())
    llm = _ScriptedToolLLM(
        [
            AIMessage(
                content="",
                tool_calls=[
                    {
                        "id": "call_job",
                        "name": "propose_job_completion",
                        "args": {"hours_worked": 4.5, "area_acres": 2.0},
                    }
                ],
            ),
            AIMessage(content="Jobs page prefill karne ke liye Confirm dabayein."),
        ]
    )
    res = handle_assistant_message(
        transcript="Yeh job complete ho gaya, 4.5 ghante chala aur 2 acre hua.",
        language_hint="hi-IN",
        session=session,
        current_user=user,
        llm_model=llm,
    )
    assert res.intent == "job_completion"
    assert res.confirmation_required is True
    assert res.action_proposal.navigate_to == "/jobs"
    assert res.action_proposal.prefilled_payload["hours_worked"] == 4.5
    assert res.action_proposal.prefilled_payload["area_acres"] == 2.0
    assert session.committed is False


def test_conversation_history_is_forwarded_to_agent():
    session = _FakeSession()
    user = _make_user("manager")
    llm = _ScriptedToolLLM([AIMessage(content="Yes, let me know the exact asset code.")])
    handle_assistant_message(
        transcript="What about its meter hours?",
        language_hint="en-IN",
        history=[
            ConversationTurn(role="user", content="Check tractor CH-001"),
            ConversationTurn(role="assistant", content="CH-001 is available."),
        ],
        session=session,
        current_user=user,
        llm_model=llm,
    )
    first_call_msgs = (
        llm.calls[0].to_messages() if hasattr(llm.calls[0], "to_messages") else llm.calls[0]
    )
    sent_contents = [getattr(m, "content", "") for m in first_call_msgs]
    assert any("Check tractor CH-001" in c for c in sent_contents)
    assert any("What about its meter hours?" in c for c in sent_contents)


def test_agent_loop_terminates_after_max_iterations():
    session = _FakeSession()
    user = _make_user("admin")
    loop_calls = [
        AIMessage(
            content="",
            tool_calls=[{"id": f"c_{i}", "name": "list_rental_services", "args": {}}],
        )
        for i in range(MAX_TOOL_ITERATIONS + 2)
    ]
    loop_calls.append(AIMessage(content="Stopped cleanly."))
    llm = _ScriptedToolLLM(loop_calls)
    res = handle_assistant_message(
        transcript="Keep checking services",
        language_hint="en-IN",
        session=session,
        current_user=user,
        llm_model=llm,
    )
    assert len(res.tools_used) <= MAX_TOOL_ITERATIONS + 1
    assert isinstance(res.response, str) and res.response


def test_groq_timeout_error_mapping():
    llm = _ScriptedToolLLM([TimeoutError("Request timed out")])
    with pytest.raises(ApiError) as exc_info:
        invoke_agent_llm(
            model=llm,
            tools=[],
            messages=[],
            user_role="admin",
            today_ist="2026-12-27",
            language_hint="en-IN",
        )
    assert exc_info.value.status_code == 504
    assert exc_info.value.code == "ASSISTANT_TIMEOUT"


def test_groq_rate_limit_error_mapping():
    class RateLimitError(Exception):
        status_code = 429

    llm = _ScriptedToolLLM([RateLimitError("Rate limit exceeded")])
    with pytest.raises(ApiError) as exc_info:
        invoke_agent_llm(
            model=llm,
            tools=[],
            messages=[],
            user_role="admin",
            today_ist="2026-12-27",
            language_hint="en-IN",
        )
    assert exc_info.value.status_code == 429
    assert exc_info.value.code == "ASSISTANT_RATE_LIMITED"


def test_health_reports_not_configured_without_key():
    with patch.object(settings, "groq_api_key", ""), patch.object(settings, "groq_model", ""):
        health = get_assistant_health()
    assert health.configured is False
    assert health.status == "not_configured"


def test_confirmation_workflow_executes_once_and_prevents_replay():
    user = _make_user("manager")
    proposal_id = uuid.uuid4()
    token, _ = sign_proposal_token(
        proposal_id=proposal_id,
        user_id=user.id,
        user_role=user.role,
        action_type="create_booking",
        payload={"service_name": "Seed Drill", "area_acres": 3},
    )

    session = _FakeSession(existing_audit=None)
    res = confirm_assistant_proposal(
        confirmation_token=token,
        session=session,
        current_user=user,
    )
    assert res.status == "executed"
    assert res.navigate_to == "/bookings/new"
    assert session.committed is True
    assert len(session.added) == 1

    replay_session = _FakeSession(existing_audit=session.added[0])
    with pytest.raises(ApiError) as exc_info:
        confirm_assistant_proposal(
            confirmation_token=token,
            session=replay_session,
            current_user=user,
        )
    assert exc_info.value.status_code == 409
    assert exc_info.value.code == "PROPOSAL_ALREADY_EXECUTED"


def test_confirmation_rejects_other_user_and_expired_token():
    owner = _make_user("manager")
    other = _make_user("manager")
    token, _ = sign_proposal_token(
        proposal_id=uuid.uuid4(),
        user_id=owner.id,
        user_role=owner.role,
        action_type="create_booking",
        payload={},
    )

    with pytest.raises(ApiError) as mismatch:
        verify_proposal_token(token, other)
    assert mismatch.value.status_code == 403
    assert mismatch.value.code == "PROPOSAL_USER_MISMATCH"

    expired_claims = {
        "purpose": PROPOSAL_PURPOSE,
        "proposal_id": str(uuid.uuid4()),
        "sub": str(owner.id),
        "role": owner.role,
        "action_type": "create_booking",
        "payload": {},
        "exp": datetime.now(timezone.utc) - timedelta(seconds=10),
    }
    expired_token = jwt.encode(
        expired_claims, settings.jwt_secret_key, algorithm=settings.jwt_algorithm
    )
    with pytest.raises(ApiError) as exp_err:
        verify_proposal_token(expired_token, owner)
    assert exp_err.value.status_code == 400
    assert exp_err.value.code == "INVALID_OR_EXPIRED_PROPOSAL"


def test_reject_proposal_blocks_future_confirm():
    user = _make_user("mechanic")
    proposal_id = uuid.uuid4()
    token, _ = sign_proposal_token(
        proposal_id=proposal_id,
        user_id=user.id,
        user_role=user.role,
        action_type="breakdown_report",
        payload={"machine_id": str(uuid.uuid4()), "description": "Hydraulic leak"},
    )
    session = _FakeSession()
    rej = reject_assistant_proposal(
        confirmation_token=token,
        reason="Wrong machine",
        session=session,
        current_user=user,
    )
    assert rej.status == "rejected"
    assert session.committed is True

    replay_session = _FakeSession(existing_audit=session.added[0])
    with pytest.raises(ApiError) as exc_info:
        assert_proposal_not_consumed(replay_session, proposal_id)
    assert exc_info.value.status_code == 409
    assert exc_info.value.code == "PROPOSAL_REJECTED"
