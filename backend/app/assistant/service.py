"""Application service orchestrating the AI assistant LangGraph workflow."""

from __future__ import annotations

import logging
import uuid
from typing import Any

from fastapi import status
from sqlmodel import Session

from app.assistant.graph import build_assistant_graph
from app.assistant.llm import is_assistant_configured
from app.assistant.permissions import is_intent_allowed
from app.assistant.proposal_security import (
    assert_proposal_not_consumed,
    mark_proposal_audit,
    verify_proposal_token,
)
from app.assistant.schemas import (
    ActionProposal,
    AssistantConfirmResponse,
    AssistantHealthResponse,
    AssistantResponse,
)
from app.assistant.tools import execute_confirmed_action
from app.core.config import settings
from app.core.errors import ApiError
from app.models.user import User

logger = logging.getLogger("dharti.assistant.service")


def get_assistant_health() -> AssistantHealthResponse:
    configured = is_assistant_configured()
    if not settings.assistant_enabled:
        st = "disabled"
    elif not configured:
        st = "not_configured"
    else:
        st = "ready"
    return AssistantHealthResponse(
        enabled=settings.assistant_enabled,
        configured=configured,
        model_configured=bool(settings.groq_model.strip()),
        status=st,
    )


def handle_assistant_message(
    *,
    transcript: str,
    language_hint: str,
    session: Session,
    current_user: User,
    llm_model: Any | None = None,
) -> AssistantResponse:
    cleaned = transcript.strip()
    if not cleaned:
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="EMPTY_TRANSCRIPT",
            message="Please enter or speak a message.",
        )
    if len(cleaned) > settings.assistant_max_input_chars:
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="INPUT_TOO_LONG",
            message=f"Message must be {settings.assistant_max_input_chars} characters or fewer.",
        )

    compiled = build_assistant_graph(
        session=session,
        current_user=current_user,
        llm_model=llm_model,
    )
    final_state = compiled.invoke(
        {
            "raw_transcript": cleaned,
            "language_hint": language_hint,
            "user_id": str(current_user.id),
            "user_role": current_user.role,
            "operator_id": str(current_user.operator_id) if current_user.operator_id else None,
        }
    )

    logger.info(
        "assistant_message role=%s intent=%s authorized=%s clarify=%s confirm=%s",
        current_user.role,
        final_state.get("intent"),
        final_state.get("authorized"),
        final_state.get("clarification_required"),
        final_state.get("confirmation_required"),
    )

    proposal_dict = final_state.get("action_proposal")
    return AssistantResponse(
        response=final_state.get("final_response") or "",
        intent=final_state.get("intent") or "unknown",
        language=final_state.get("language") or "en",
        confidence=float(final_state.get("confidence") or 0.0),
        entities=final_state.get("entities") or {},
        missing_fields=final_state.get("missing_fields") or [],
        clarification_required=bool(final_state.get("clarification_required")),
        confirmation_required=bool(final_state.get("confirmation_required")),
        authorized=bool(final_state.get("authorized", True)),
        navigate_to=final_state.get("navigate_to"),
        data=final_state.get("tool_result"),
        action_proposal=ActionProposal(**proposal_dict) if proposal_dict else None,
    )


def confirm_assistant_proposal(
    *,
    confirmation_token: str,
    session: Session,
    current_user: User,
) -> AssistantConfirmResponse:
    claims = verify_proposal_token(confirmation_token, current_user)
    proposal_id = uuid.UUID(str(claims["proposal_id"]))
    action_type = str(claims["action_type"])

    if not is_intent_allowed(current_user.role, action_type):  # type: ignore[arg-type]
        raise ApiError(
            status_code=status.HTTP_403_FORBIDDEN,
            code="FORBIDDEN",
            message="You do not have permission to execute this action.",
        )

    assert_proposal_not_consumed(session, proposal_id)

    result, message, nav_to = execute_confirmed_action(
        action_type=action_type,
        payload=claims.get("payload") or {},
        session=session,
        current_user=current_user,
    )
    mark_proposal_audit(
        session,
        proposal_id=proposal_id,
        actor=current_user,
        action_type=action_type,
        outcome="executed",
    )
    session.commit()

    logger.info(
        "assistant_proposal_executed role=%s action=%s proposal_id=%s",
        current_user.role,
        action_type,
        proposal_id,
    )
    return AssistantConfirmResponse(
        proposal_id=str(proposal_id),
        type=action_type,  # type: ignore[arg-type]
        status="executed",
        message=message,
        result=result,
        navigate_to=nav_to,
    )


def reject_assistant_proposal(
    *,
    confirmation_token: str,
    reason: str | None,
    session: Session,
    current_user: User,
) -> AssistantConfirmResponse:
    claims = verify_proposal_token(confirmation_token, current_user)
    proposal_id = uuid.UUID(str(claims["proposal_id"]))
    action_type = str(claims["action_type"])

    assert_proposal_not_consumed(session, proposal_id)

    mark_proposal_audit(
        session,
        proposal_id=proposal_id,
        actor=current_user,
        action_type=action_type,
        outcome="rejected",
        reason=reason,
    )
    session.commit()

    logger.info(
        "assistant_proposal_rejected role=%s action=%s proposal_id=%s",
        current_user.role,
        action_type,
        proposal_id,
    )
    return AssistantConfirmResponse(
        proposal_id=str(proposal_id),
        type=action_type,  # type: ignore[arg-type]
        status="rejected",
        message="Action cancelled. No changes were made.",
    )
