"""Unit tests for the AI voice assistant backend (mocked Groq, zero DB writes)."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest
from jose import jwt

from app.assistant.llm import classify_with_groq
from app.assistant.proposal_security import (
    PROPOSAL_PURPOSE,
    assert_proposal_not_consumed,
    sign_proposal_token,
    verify_proposal_token,
)
from app.assistant.schemas import ExtractedEntities, StructuredIntentOutput
from app.assistant.service import (
    confirm_assistant_proposal,
    get_assistant_health,
    handle_assistant_message,
    reject_assistant_proposal,
)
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


class _FakeStructuredLLM:
    def __init__(self, output):
        self._output = output

    def with_structured_output(self, schema):
        def _invoke(_messages):
            if isinstance(self._output, Exception):
                raise self._output
            return self._output
        return SimpleNamespace(invoke=_invoke)

    def invoke(self, _messages):
        if isinstance(self._output, Exception):
            raise self._output
        return self._output


class _FakeExecResult:
    def __init__(self, value=None):
        self._value = value

    def first(self):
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


def test_intent_extraction_hinglish_booking_proposal():
    session = _FakeSession()
    user = _make_user("manager")
    mock_out = StructuredIntentOutput(
        intent="create_booking",
        language="hinglish",
        confidence=0.95,
        entities=ExtractedEntities(
            service_name="Seed Drill",
            area_acres=3.0,
            requested_date="2026-12-28",
        ),
        confirmation_required=True,
        user_facing_response="Seed drill booking request ready.",
    )
    with patch("app.assistant.tools.find_service", return_value=None):
        res = handle_assistant_message(
            transcript="Mujhe kal teen acre ke liye seed drill book karni hai.",
            language_hint="auto",
            session=session,
            current_user=user,
            llm_model=_FakeStructuredLLM(mock_out),
        )
    assert res.intent == "create_booking"
    assert res.language == "hinglish"
    assert res.entities["area_acres"] == 3.0
    assert res.confirmation_required is True
    assert res.action_proposal is not None
    assert res.action_proposal.status == "awaiting_confirmation"
    assert res.action_proposal.confirmation_token is not None
    assert session.committed is False  # Zero DB writes during /message


def test_intent_extraction_hindi_read_dues():
    session = _FakeSession()
    user = _make_user("admin")
    mock_out = StructuredIntentOutput(
        intent="outstanding_dues",
        language="hi",
        confidence=0.94,
        entities=ExtractedEntities(),
        user_facing_response="बकाया राशि देख रहा हूँ।",
    )
    fake_data = {
        "total_outstanding_dues": 42000.0,
        "overdue_invoices_count": 3,
        "by_village": [],
    }
    with patch("app.assistant.graph.run_read_tool", return_value=fake_data):
        res = handle_assistant_message(
            transcript="किसानों का बकाया भुगतान कितना है?",
            language_hint="hi-IN",
            session=session,
            current_user=user,
            llm_model=_FakeStructuredLLM(mock_out),
        )
    assert res.intent == "outstanding_dues"
    assert res.authorized is True
    assert res.confirmation_required is False
    assert "42,000" in res.response
    assert res.data["overdue_invoices_count"] == 3


def test_invalid_structured_output_falls_back_gracefully():
    bad_llm = _FakeStructuredLLM(SimpleNamespace(content="not valid json at all!"))
    parsed = classify_with_groq(
        transcript="something weird",
        user_role="admin",
        today_ist="2026-12-27",
        model=bad_llm,
    )
    assert parsed.intent == "unknown"
    assert parsed.clarification_required is True


def test_json_fallback_parses_fenced_json():
    fenced = SimpleNamespace(
        content='```json\n{"intent":"machine_status","language":"en","confidence":0.88,"entities":{"machine_asset_code":"CH-001"}}\n```'
    )
    llm = SimpleNamespace(invoke=lambda _m: fenced)
    parsed = classify_with_groq(
        transcript="Status of CH-001?",
        user_role="admin",
        today_ist="2026-12-27",
        model=llm,
    )
    assert parsed.intent == "machine_status"
    assert parsed.entities.machine_asset_code == "CH-001"


def test_missing_fields_triggers_clarification_branch():
    session = _FakeSession()
    user = _make_user("mechanic")
    mock_out = StructuredIntentOutput(
        intent="breakdown_report",
        language="hinglish",
        confidence=0.9,
        entities=ExtractedEntities(),  # Missing machine & description
    )
    with patch("app.assistant.graph.find_machine", return_value=None):
        res = handle_assistant_message(
            transcript="Machine mein problem hai",
            language_hint="auto",
            session=session,
            current_user=user,
            llm_model=_FakeStructuredLLM(mock_out),
        )
    assert res.clarification_required is True
    assert res.confirmation_required is False
    assert "machine_asset_code" in res.missing_fields
    assert "description" in res.missing_fields
    assert res.action_proposal is None


def test_unknown_intent_returns_clarification():
    session = _FakeSession()
    user = _make_user("manager")
    mock_out = StructuredIntentOutput(
        intent="unknown",
        language="en",
        confidence=0.1,
        user_facing_response="Could you rephrase that?",
    )
    res = handle_assistant_message(
        transcript="Play some music",
        language_hint="en-IN",
        session=session,
        current_user=user,
        llm_model=_FakeStructuredLLM(mock_out),
    )
    assert res.intent == "unknown"
    assert res.clarification_required is True
    assert res.action_proposal is None


def test_role_authorization_denies_operator_revenue_report():
    session = _FakeSession()
    user = _make_user("operator")
    mock_out = StructuredIntentOutput(
        intent="revenue_report",
        language="en",
        confidence=0.96,
    )
    res = handle_assistant_message(
        transcript="Show revenue report for this month",
        language_hint="en-IN",
        session=session,
        current_user=user,
        llm_model=_FakeStructuredLLM(mock_out),
    )
    assert res.authorized is False
    assert res.data is None
    assert "permission" in res.response.lower()


def test_navigation_route_denied_for_operator_reports():
    session = _FakeSession()
    user = _make_user("operator")
    mock_out = StructuredIntentOutput(
        intent="navigation",
        language="en",
        confidence=0.95,
        entities=ExtractedEntities(target_page="reports"),
    )
    res = handle_assistant_message(
        transcript="Open reports page",
        language_hint="en-IN",
        session=session,
        current_user=user,
        llm_model=_FakeStructuredLLM(mock_out),
    )
    assert res.authorized is False
    assert res.navigate_to is None


def test_navigation_route_allowed_for_manager():
    session = _FakeSession()
    user = _make_user("manager")
    mock_out = StructuredIntentOutput(
        intent="navigation",
        language="en",
        confidence=0.95,
        entities=ExtractedEntities(target_page="bookings"),
    )
    res = handle_assistant_message(
        transcript="Open bookings",
        language_hint="en-IN",
        session=session,
        current_user=user,
        llm_model=_FakeStructuredLLM(mock_out),
    )
    assert res.authorized is True
    assert res.navigate_to == "/bookings"


def test_groq_timeout_error_mapping():
    llm = _FakeStructuredLLM(TimeoutError("Request timed out"))
    with pytest.raises(ApiError) as exc_info:
        classify_with_groq(
            transcript="hello",
            user_role="admin",
            today_ist="2026-12-27",
            model=llm,
        )
    assert exc_info.value.status_code == 504
    assert exc_info.value.code == "ASSISTANT_TIMEOUT"


def test_groq_rate_limit_error_mapping():
    class RateLimitError(Exception):
        status_code = 429

    llm = _FakeStructuredLLM(RateLimitError("Rate limit exceeded"))
    with pytest.raises(ApiError) as exc_info:
        classify_with_groq(
            transcript="hello",
            user_role="admin",
            today_ist="2026-12-27",
            model=llm,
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
    assert len(session.added) == 1  # AuditLog replay marker written

    # Simulate replay after marker exists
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


def test_operator_job_completion_creates_confirmation_proposal():
    session = _FakeSession()
    user = _make_user("operator", operator_id=uuid.uuid4())
    mock_out = StructuredIntentOutput(
        intent="job_completion",
        language="hinglish",
        confidence=0.93,
        entities=ExtractedEntities(
            action_mode="complete",
            hours_worked=4.5,
            area_acres=2.0,
        ),
        user_facing_response="Job completion details ready.",
    )
    res = handle_assistant_message(
        transcript="Yeh job complete ho gaya, tractor 4.5 ghante chala aur 2 acre ka kaam hua.",
        language_hint="hi-IN",
        session=session,
        current_user=user,
        llm_model=_FakeStructuredLLM(mock_out),
    )
    assert res.intent == "job_completion"
    assert res.authorized is True
    assert res.confirmation_required is True
    assert res.action_proposal is not None
    assert res.action_proposal.navigate_to == "/jobs"
    assert res.action_proposal.prefilled_payload["hours_worked"] == 4.5
    assert res.action_proposal.prefilled_payload["area_acres"] == 2.0
    assert session.committed is False


def test_operator_denied_create_booking():
    session = _FakeSession()
    user = _make_user("operator")
    mock_out = StructuredIntentOutput(
        intent="create_booking",
        language="hinglish",
        confidence=0.92,
        entities=ExtractedEntities(service_name="Seed Drill", area_acres=3.0),
    )
    res = handle_assistant_message(
        transcript="Mujhe kal 3 acre ke liye seed drill book karni hai",
        language_hint="hi-IN",
        session=session,
        current_user=user,
        llm_model=_FakeStructuredLLM(mock_out),
    )
    assert res.authorized is False
    assert res.action_proposal is None


def test_mechanic_breakdown_report_proposal_with_real_machine():
    session = _FakeSession()
    user = _make_user("mechanic")
    fake_machine = SimpleNamespace(
        id=uuid.uuid4(),
        asset_code="CH-003",
        name="Combine Harvester 03",
    )
    mock_out = StructuredIntentOutput(
        intent="breakdown_report",
        language="hinglish",
        confidence=0.96,
        entities=ExtractedEntities(
            machine_asset_code="CH-003",
            severity="high",
            description="Hydraulic problem",
        ),
    )
    with patch("app.assistant.graph.find_machine", return_value=fake_machine), patch(
        "app.assistant.tools.find_machine", return_value=fake_machine
    ):
        res = handle_assistant_message(
            transcript="Tractor CH-003 mein hydraulic problem aa gayi hai.",
            language_hint="hi-IN",
            session=session,
            current_user=user,
            llm_model=_FakeStructuredLLM(mock_out),
        )
    assert res.authorized is True
    assert res.confirmation_required is True
    assert res.action_proposal.prefilled_payload["machine_id"] == str(fake_machine.id)
    assert "CH-003" in res.response
    assert session.committed is False


def test_manager_revenue_reply_distinguishes_revenue_collections_and_dues():
    session = _FakeSession()
    user = _make_user("manager")
    mock_out = StructuredIntentOutput(
        intent="revenue_report",
        language="hinglish",
        confidence=0.95,
        entities=ExtractedEntities(period="month"),
    )
    fake_data = {
        "totals_revenue": 75050.0,
        "totals_collections": 49730.0,
        "outstanding_dues": 25320.0,
    }
    with patch("app.assistant.graph.run_read_tool", return_value=fake_data):
        res = handle_assistant_message(
            transcript="Is mahine kitni revenue hui?",
            language_hint="hi-IN",
            session=session,
            current_user=user,
            llm_model=_FakeStructuredLLM(mock_out),
        )
    assert "75,050" in res.response
    assert "49,730" in res.response
    assert "25,320" in res.response


def test_fleet_status_lists_maintenance_and_breakdown_machines():
    session = _FakeSession()
    user = _make_user("manager")
    mock_out = StructuredIntentOutput(
        intent="machine_status",
        language="hinglish",
        confidence=0.91,
    )
    fake_data = {
        "total_machines": 17,
        "maintenance_machines": [{"asset_code": "TR-002", "name": "Tractor 02"}],
        "breakdown_machines": [{"asset_code": "CH-003", "name": "Harvester 03"}],
    }
    with patch("app.assistant.graph.run_read_tool", return_value=fake_data):
        res = handle_assistant_message(
            transcript="Kaunse machines maintenance mein hain?",
            language_hint="hi-IN",
            session=session,
            current_user=user,
            llm_model=_FakeStructuredLLM(mock_out),
        )
    assert "TR-002" in res.response
    assert "CH-003" in res.response
