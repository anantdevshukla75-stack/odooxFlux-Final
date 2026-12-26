"""Groq ChatGroq integration via LangChain Core for native tool calling.

Reads GROQ_API_KEY and GROQ_MODEL strictly from backend settings.
Handles timeouts, rate limits (HTTP 429), auth errors, and transient retries cleanly.
"""

from __future__ import annotations

import logging
from typing import Any

from fastapi import status
from langchain_core.messages import BaseMessage
from langchain_core.tools import BaseTool
from langchain_groq import ChatGroq

from app.assistant.prompts import AGENT_PROMPT
from app.core.config import settings
from app.core.errors import ApiError

logger = logging.getLogger("dharti.assistant.llm")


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


def translate_provider_error(exc: Exception) -> ApiError:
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


def invoke_agent_llm(
    *,
    model: Any,
    tools: list[BaseTool],
    messages: list[BaseMessage],
    user_role: str,
    today_ist: str,
    language_hint: str,
    allow_tools: bool = True,
) -> BaseMessage:
    """Invoke the chat model with role-scoped tools bound (unless max steps reached)."""
    tool_names = ", ".join(t.name for t in tools) if tools else "none"
    prompt_messages = AGENT_PROMPT.invoke(
        {
            "today_ist": today_ist,
            "user_role": user_role,
            "language_hint": language_hint,
            "available_tools": tool_names,
            "messages": messages,
        }
    )

    runnable = model
    if allow_tools and tools and hasattr(model, "bind_tools"):
        runnable = model.bind_tools(tools)

    try:
        return runnable.invoke(prompt_messages)
    except ApiError:
        raise
    except Exception as exc:
        raise translate_provider_error(exc) from exc
