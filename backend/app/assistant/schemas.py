"""Pydantic schemas and LangGraph state definitions for the AI tool-calling agent.

No JWT tokens, API keys, or passwords are ever stored in graph state or proposals.
"""

from __future__ import annotations

from typing import Annotated, Any, Literal, TypedDict

from langchain_core.messages import BaseMessage
from langgraph.graph.message import add_messages
from pydantic import BaseModel, Field

AssistantIntent = Literal[
    "navigation",
    "create_booking",
    "check_availability",
    "job_completion",
    "diesel_entry",
    "breakdown_report",
    "machine_status",
    "revenue_report",
    "booking_report",
    "operator_hours",
    "outstanding_dues",
    "general_question",
    "unknown",
]

AssistantLanguage = Literal["en", "hi", "hinglish", "unknown"]

ProposalStatus = Literal[
    "awaiting_confirmation",
    "executed",
    "rejected",
]


class ActionProposal(BaseModel):
    """User-bound expiring proposal awaiting explicit confirmation."""

    proposal_id: str
    type: AssistantIntent
    status: ProposalStatus = "awaiting_confirmation"
    summary: str
    prefilled_payload: dict[str, Any] = Field(default_factory=dict)
    navigate_to: str | None = None
    confirmation_token: str | None = None
    expires_at: str | None = None


class ConversationTurn(BaseModel):
    """Sanitized prior chat turn for multi-turn tool-calling context."""

    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=1200)


class AssistantMessageRequest(BaseModel):
    transcript: str = Field(min_length=1, max_length=1200)
    language_hint: Literal["hi-IN", "en-IN", "auto"] = "auto"
    history: list[ConversationTurn] = Field(default_factory=list, max_length=12)


class AssistantConfirmRequest(BaseModel):
    confirmation_token: str = Field(min_length=10, max_length=4096)


class AssistantRejectRequest(BaseModel):
    confirmation_token: str = Field(min_length=10, max_length=4096)
    reason: str | None = Field(default=None, max_length=300)


class AssistantResponse(BaseModel):
    response: str
    intent: AssistantIntent
    language: AssistantLanguage = "en"
    confidence: float = 0.0
    entities: dict[str, Any] = Field(default_factory=dict)
    missing_fields: list[str] = Field(default_factory=list)
    clarification_required: bool = False
    confirmation_required: bool = False
    authorized: bool = True
    navigate_to: str | None = None
    data: dict[str, Any] | None = None
    action_proposal: ActionProposal | None = None
    tools_used: list[str] = Field(default_factory=list)


class AssistantConfirmResponse(BaseModel):
    proposal_id: str
    type: AssistantIntent
    status: ProposalStatus
    message: str
    result: dict[str, Any] | None = None
    navigate_to: str | None = None


class AssistantHealthResponse(BaseModel):
    enabled: bool
    configured: bool
    model_configured: bool
    status: Literal["ready", "disabled", "not_configured"]


class AgentState(TypedDict, total=False):
    """Typed LangGraph StateGraph state for the tool-calling ReAct agent.

    Never stores JWT tokens, API keys, or passwords.
    """

    messages: Annotated[list[BaseMessage], add_messages]
    iteration: int
    final_response: str
