"""Groq ChatGroq integration via LangChain Core with safe fallbacks.

Reads GROQ_API_KEY and GROQ_MODEL strictly from backend settings.
Handles strict structured output with JSON-parser fallback, timeouts,
rate limits (HTTP 429), and transient retries cleanly.
"""

from __future__ import annotations

import json
import logging
import re
from typing import Any

from fastapi import status
from langchain_groq import ChatGroq
from pydantic import ValidationError

from app.assistant.prompts import INTENT_CLASSIFICATION_PROMPT
from app.assistant.schemas import StructuredIntentOutput
from app.core.config import settings
from app.core.errors import ApiError

logger = logging.getLogger("dharti.assistant.llm")

_JSON_BLOCK_RE = re.compile(r"\{.*\}", re.DOTALL)


def is_assistant_configured() -> bool:
    return bool(settings.groq_api_key.strip() and settings.groq_model.strip())


def build_chat_model() -> ChatGroq:
    if not settings.assistant_enabled:
        raise ApiError(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            code="ASSISTANT_DISABLED",
            message="The AI assistant is currently disabled.",
        )
    if not is_assistant_configured():
        raise ApiError(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            code="ASSISTANT_NOT_CONFIGURED",
            message="The AI assistant is not configured yet (missing GROQ_API_KEY or GROQ_MODEL).",
        )
    return ChatGroq(
        api_key=settings.groq_api_key,
        model=settings.groq_model,
        temperature=0,
        timeout=settings.assistant_timeout_seconds,
        max_retries=settings.assistant_max_retries,
    )


def _extract_json_dict(raw: Any) -> dict[str, Any] | None:
    if isinstance(raw, dict):
        return raw
    text = getattr(raw, "content", raw)
    if not isinstance(text, str):
        return None
    stripped = text.strip()
    if stripped.startswith("```"):
        stripped = re.sub(r"^```(?:json)?\s*|\s*```$", "", stripped, flags=re.IGNORECASE).strip()
    try:
        parsed = json.loads(stripped)
        return parsed if isinstance(parsed, dict) else None
    except json.JSONDecodeError:
        match = _JSON_BLOCK_RE.search(stripped)
        if not match:
            return None
        try:
            parsed = json.loads(match.group(0))
            return parsed if isinstance(parsed, dict) else None
        except json.JSONDecodeError:
            return None


def _translate_provider_error(exc: Exception) -> ApiError:
    name = exc.__class__.__name__.lower()
    msg = str(exc).lower()
    status_code = getattr(exc, "status_code", None)

    if status_code == 429 or "rate limit" in msg or "ratelimit" in name:
        return ApiError(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            code="ASSISTANT_RATE_LIMITED",
            message="The AI service is temporarily rate-limited. Please try again shortly.",
        )

    if "timeout" in name or "timed out" in msg or isinstance(exc, TimeoutError):
        return ApiError(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            code="ASSISTANT_TIMEOUT",
            message="The AI assistant timed out while processing your request. Please retry.",
        )

    if status_code in (401, 403):
        logger.error("Groq authentication rejected (status=%s)", status_code)
        return ApiError(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            code="ASSISTANT_UNAVAILABLE",
            message="The AI assistant is temporarily unavailable due to configuration.",
        )

    logger.warning("Groq provider error (%s)", exc.__class__.__name__)
    return ApiError(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        code="ASSISTANT_UNAVAILABLE",
        message="Unable to reach the AI assistant right now. Please try again.",
    )


def classify_with_groq(
    *,
    transcript: str,
    user_role: str,
    today_ist: str,
    language_hint: str = "auto",
    model: Any | None = None,
) -> StructuredIntentOutput:
    """Invoke ChatGroq via ChatPromptTemplate using structured output + JSON fallback."""
    llm = model if model is not None else build_chat_model()
    messages = INTENT_CLASSIFICATION_PROMPT.invoke(
        {
            "today_ist": today_ist,
            "user_role": user_role,
            "language_hint": language_hint,
            "transcript": transcript,
        }
    )

    # Attempt strict structured output first when supported by the model
    structured_error: Exception | None = None
    if hasattr(llm, "with_structured_output"):
        try:
            structured_runnable = llm.with_structured_output(StructuredIntentOutput)
            result = structured_runnable.invoke(messages)
            if isinstance(result, StructuredIntentOutput):
                return result
            if isinstance(result, dict):
                return StructuredIntentOutput.model_validate(result)
        except ValidationError as exc:
            structured_error = exc
        except NotImplementedError:
            structured_error = None
        except Exception as exc:
            # Propagate provider errors (429, timeout, auth) immediately
            sc = getattr(exc, "status_code", None)
            name = exc.__class__.__name__.lower()
            if sc in (401, 403, 429) or "timeout" in name or isinstance(exc, TimeoutError) or "rate limit" in str(exc).lower():
                raise _translate_provider_error(exc) from exc
            structured_error = exc

    # Fallback: raw JSON response + Pydantic validation
    try:
        raw_reply = llm.invoke(messages)
    except ApiError:
        raise
    except Exception as exc:
        raise _translate_provider_error(exc) from exc

    parsed_dict = _extract_json_dict(raw_reply)
    if parsed_dict is None:
        logger.warning(
            "Invalid assistant JSON output (structured_err=%s)",
            structured_error.__class__.__name__ if structured_error else "none",
        )
        return StructuredIntentOutput(
            intent="unknown",
            language="en",
            confidence=0.0,
            clarification_required=True,
            user_facing_response=(
                "Sorry, I could not understand that clearly. Could you rephrase your request?"
            ),
        )

    try:
        return StructuredIntentOutput.model_validate(parsed_dict)
    except ValidationError:
        logger.warning("Structured intent schema validation failed after JSON fallback")
        return StructuredIntentOutput(
            intent="unknown",
            language="en",
            confidence=0.0,
            clarification_required=True,
            user_facing_response=(
                "Sorry, I could not process that request reliably. Please try again with more detail."
            ),
        )
