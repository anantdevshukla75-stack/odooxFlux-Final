"""Stateless, user-bound, expiring proposal tokens + DB-backed replay protection.

Uses the existing `audit_logs` table (ZERO schema migrations, ZERO extra tables)
to record executed/rejected proposal IDs atomically across workers and restarts.
No JWTs, passwords, or API keys are ever stored in proposal payloads or audit rows.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import status
from jose import JWTError, jwt
from sqlmodel import Session, select

from app.core.config import settings
from app.core.errors import ApiError
from app.models.reporting import AuditLog
from app.models.user import User

PROPOSAL_PURPOSE = "assistant_action_proposal"
AUDIT_ENTITY_TYPE = "assistant_proposal"


def sign_proposal_token(
    *,
    proposal_id: uuid.UUID,
    user_id: uuid.UUID,
    user_role: str,
    action_type: str,
    payload: dict[str, Any],
) -> tuple[str, datetime]:
    """Create an expiring HS256 token bound to the exact user and role."""
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(seconds=settings.assistant_proposal_ttl_seconds)
    claims = {
        "purpose": PROPOSAL_PURPOSE,
        "proposal_id": str(proposal_id),
        "sub": str(user_id),
        "role": user_role,
        "action_type": action_type,
        "payload": payload,
        "iat": now,
        "exp": expires_at,
    }
    token = jwt.encode(claims, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)
    return token, expires_at


def verify_proposal_token(token: str, current_user: User) -> dict[str, Any]:
    """Verify signature, expiry, purpose, and authenticated user binding."""
    try:
        claims = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
        )
    except JWTError:
        raise ApiError(
            status_code=status.HTTP_400_BAD_REQUEST,
            code="INVALID_OR_EXPIRED_PROPOSAL",
            message="This confirmation request is invalid or has expired. Please ask again.",
        ) from None

    if claims.get("purpose") != PROPOSAL_PURPOSE:
        raise ApiError(
            status_code=status.HTTP_400_BAD_REQUEST,
            code="INVALID_OR_EXPIRED_PROPOSAL",
            message="Invalid confirmation token.",
        )

    if str(claims.get("sub")) != str(current_user.id):
        raise ApiError(
            status_code=status.HTTP_403_FORBIDDEN,
            code="PROPOSAL_USER_MISMATCH",
            message="You cannot confirm an action proposed for another user.",
        )

    if claims.get("role") != current_user.role:
        raise ApiError(
            status_code=status.HTTP_403_FORBIDDEN,
            code="PROPOSAL_ROLE_CHANGED",
            message="Your role changed since this action was proposed. Please ask again.",
        )

    try:
        uuid.UUID(str(claims["proposal_id"]))
    except (KeyError, ValueError, TypeError):
        raise ApiError(
            status_code=status.HTTP_400_BAD_REQUEST,
            code="INVALID_OR_EXPIRED_PROPOSAL",
            message="Invalid proposal identifier.",
        ) from None

    return claims


def assert_proposal_not_consumed(session: Session, proposal_id: uuid.UUID) -> None:
    """Prevent duplicate execution or replay of rejected proposals via AuditLog."""
    existing = session.exec(
        select(AuditLog).where(
            AuditLog.entity_type == AUDIT_ENTITY_TYPE,
            AuditLog.entity_id == proposal_id,
        )
    ).first()
    if existing is None:
        return
    status_val = (existing.after_data or {}).get("status")
    if status_val == "rejected":
        raise ApiError(
            status_code=status.HTTP_409_CONFLICT,
            code="PROPOSAL_REJECTED",
            message="This action was already cancelled/rejected.",
        )
    raise ApiError(
        status_code=status.HTTP_409_CONFLICT,
        code="PROPOSAL_ALREADY_EXECUTED",
        message="This action has already been executed.",
    )


def mark_proposal_audit(
    session: Session,
    *,
    proposal_id: uuid.UUID,
    actor: User,
    action_type: str,
    outcome: str,
    reason: str | None = None,
) -> None:
    """Append replay-guard marker respecting ck_audit_logs_action constraint."""
    audit_action = "create" if outcome == "executed" else "status_change"
    session.add(
        AuditLog(
            actor_user_id=actor.id,
            entity_type=AUDIT_ENTITY_TYPE,
            entity_id=proposal_id,
            action=audit_action,
            after_data={"action_type": action_type, "status": outcome},
            reason=reason,
        )
    )
