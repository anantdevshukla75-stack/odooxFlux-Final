"""Application service orchestrating the AI tool-calling LangGraph agent."""

from __future__ import annotations

import logging
import re
import uuid
from typing import Any

from fastapi import status
from langchain_core.messages import AIMessage, BaseMessage, HumanMessage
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
    AssistantLanguage,
    AssistantResponse,
    ConversationTurn,
)
from app.assistant.tools import execute_confirmed_action
from app.core.config import settings
from app.core.errors import ApiError
from app.models.user import User

logger = logging.getLogger("dharti.assistant.service")

_DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")
_WHITESPACE_RE = re.compile(r"\s+")
_MAX_HISTORY_TURNS = 8


def _detect_language(text: str, language_hint: str) -> AssistantLanguage:
    if _DEVANAGARI_RE.search(text):
        return "hi"
    if language_hint == "hi-IN":
        return "hinglish"
    return "en"


def _build_message_history(
    history: list[ConversationTurn] | None,
    current_transcript: str,
) -> list[BaseMessage]:
    messages: list[BaseMessage] = []
    for turn in (history or [])[-_MAX_HISTORY_TURNS:]:
        content = _WHITESPACE_RE.sub(" ", turn.content).strip()
        if not content:
            continue
        if turn.role == "user":
            messages.append(HumanMessage(content=content))
        else:
            messages.append(AIMessage(content=content))
    messages.append(HumanMessage(content=current_transcript))
    return messages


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
    history: list[ConversationTurn] | None = None,
    llm_model: Any | None = None,
) -> AssistantResponse:
    cleaned = _WHITESPACE_RE.sub(" ", transcript).strip()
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

    compiled, ctx = build_assistant_graph(
        session=session,
        current_user=current_user,
        language_hint=language_hint,
        llm_model=llm_model,
    )
    final_state = compiled.invoke(
        {
            "messages": _build_message_history(history, cleaned),
            "iteration": 0,
        }
    )

    final_text = str(final_state.get("final_response") or "").strip()
    language = _detect_language(final_text or cleaned, language_hint)

    logger.info(
        "assistant_message role=%s intent=%s tools=%s authorized=%s confirm=%s",
        current_user.role,
        ctx.primary_intent,
        ",".join(ctx.tools_used) or "none",
        ctx.authorized,
        bool(ctx.action_proposal),
    )

    return AssistantResponse(
        response=final_text,
        intent=ctx.primary_intent,
        language=language,
        confidence=1.0 if ctx.tools_used else 0.7,
        entities=ctx.entities,
        missing_fields=ctx.missing_fields,
        clarification_required=ctx.clarification_required,
        confirmation_required=bool(ctx.action_proposal),
        authorized=ctx.authorized,
        navigate_to=ctx.navigate_to,
        data=ctx.tool_outputs or None,
        action_proposal=ActionProposal(**ctx.action_proposal) if ctx.action_proposal else None,
        tools_used=ctx.tools_used,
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
