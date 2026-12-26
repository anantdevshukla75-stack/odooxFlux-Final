"""FastAPI router for the authenticated AI voice assistant."""

from fastapi import APIRouter, Depends
from sqlmodel import Session

from app.api.deps import get_current_user
from app.assistant.schemas import (
    AssistantConfirmRequest,
    AssistantConfirmResponse,
    AssistantHealthResponse,
    AssistantMessageRequest,
    AssistantRejectRequest,
    AssistantResponse,
)
from app.assistant.service import (
    confirm_assistant_proposal,
    get_assistant_health,
    handle_assistant_message,
    reject_assistant_proposal,
)
from app.db.session import get_session
from app.models.user import User

router = APIRouter()


@router.get("/health", response_model=AssistantHealthResponse)
def assistant_health(current_user: User = Depends(get_current_user)):
    """Check assistant availability without exposing API keys or secrets."""
    return get_assistant_health()


@router.post("/message", response_model=AssistantResponse)
def assistant_message(
    payload: AssistantMessageRequest,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """Process a voice/text transcript through the LangGraph StateGraph workflow."""
    return handle_assistant_message(
        transcript=payload.transcript,
        language_hint=payload.language_hint,
        history=payload.history,
        session=session,
        current_user=current_user,
    )


@router.post("/confirm", response_model=AssistantConfirmResponse)
def assistant_confirm(
    payload: AssistantConfirmRequest,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """Confirm and execute a user-bound, expiring action proposal."""
    return confirm_assistant_proposal(
        confirmation_token=payload.confirmation_token,
        session=session,
        current_user=current_user,
    )


@router.post("/reject", response_model=AssistantConfirmResponse)
def assistant_reject(
    payload: AssistantRejectRequest,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """Cancel/reject a pending proposal so it cannot be replayed."""
    return reject_assistant_proposal(
        confirmation_token=payload.confirmation_token,
        reason=payload.reason,
        session=session,
        current_user=current_user,
    )
