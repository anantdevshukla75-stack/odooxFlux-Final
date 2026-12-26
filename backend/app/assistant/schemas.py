"""Pydantic schemas and LangGraph state definitions for the AI assistant.

No JWT tokens, API keys, or passwords are ever stored in graph state or proposals.
"""

from __future__ import annotations

from typing import Any, Literal, TypedDict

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


class ExtractedEntities(BaseModel):
    """Typed entity container returned by structured LLM extraction."""

    service_name: str | None = Field(default=None, max_length=120)
    machine_asset_code: str | None = Field(default=None, max_length=50)
    machine_name: str | None = Field(default=None, max_length=120)
    farmer_name: str | None = Field(default=None, max_length=200)
    field_name: str | None = Field(default=None, max_length=120)
    village_name: str | None = Field(default=None, max_length=120)
    crop: str | None = Field(default=None, max_length=80)
    area_acres: float | None = Field(default=None, gt=0)
    hours_worked: float | None = Field(default=None, gt=0)
    action_mode: Literal["query", "complete"] | None = None
    requested_date: str | None = Field(
        default=None, description="ISO date YYYY-MM-DD in Asia/Kolkata if specified."
    )
    requested_time: str | None = Field(default=None, description="HH:MM 24h IST if specified.")
    quantity_litres: float | None = Field(default=None, gt=0)
    cost_amount: float | None = Field(default=None, ge=0)
    odometer_or_meter_hours: float | None = Field(default=None, ge=0)
    severity: Literal["low", "medium", "high", "critical"] | None = None
    description: str | None = Field(default=None, max_length=500)
    period: Literal["today", "week", "season", "month"] | None = None
    from_date: str | None = Field(default=None, description="YYYY-MM-DD if specified.")
    to_date: str | None = Field(default=None, description="YYYY-MM-DD if specified.")
    target_page: str | None = Field(default=None, max_length=60)
    notes: str | None = Field(default=None, max_length=400)


class StructuredIntentOutput(BaseModel):
    """Validated structured output produced by the intent classifier LLM call."""

    intent: AssistantIntent = "unknown"
    language: AssistantLanguage = "en"
    confidence: float = Field(default=0.0, ge=0.0, le=1.0)
    entities: ExtractedEntities = Field(default_factory=ExtractedEntities)
    missing_fields: list[str] = Field(default_factory=list)
    clarification_required: bool = False
    confirmation_required: bool = False
    user_facing_response: str = Field(
        default="",
        max_length=800,
        description="Concise reply in the user's language (Hindi, English, or Hinglish).",
    )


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


class AssistantMessageRequest(BaseModel):
    transcript: str = Field(min_length=1, max_length=1200)
    language_hint: Literal["hi-IN", "en-IN", "auto"] = "auto"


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


class AssistantState(TypedDict, total=False):
    """Typed LangGraph StateGraph state — zero credentials or JWTs stored."""

    raw_transcript: str
    normalized_transcript: str
    language_hint: str
    user_id: str
    user_role: str
    operator_id: str | None
    today_ist: str
    language: AssistantLanguage
    intent: AssistantIntent
    confidence: float
    entities: dict[str, Any]
    missing_fields: list[str]
    clarification_required: bool
    confirmation_required: bool
    llm_response: str
    authorized: bool
    denied_message: str | None
    route: Literal["clarify", "deny", "navigation", "read", "write_proposal", "general"]
    navigate_to: str | None
    tool_result: dict[str, Any] | None
    action_proposal: dict[str, Any] | None
    confirmation_status: str
    final_response: str
