import uuid

from fastapi import (
    APIRouter,
    Depends,
    File,
    Query,
    UploadFile,
    status,
)
from sqlalchemy import func
from sqlmodel import Session, select

from app.api.deps import get_current_user, require_roles
from app.core.config import settings
from app.core.errors import ApiError
from app.db.session import get_session
from app.integrations.storage import StorageError, store_photo
from app.models.job import Job
from app.models.user import User
from app.schemas.common import Page, PaginationDep
from app.schemas.job import (
    ExecutionUpdate,
    FarmerConfirmation,
    JobRead,
    JobStart,
)
from app.services import allocation_service, job_service

router = APIRouter()
assignment_router = APIRouter()

ALLOWED_PHOTO_TYPES = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}


@router.get("", response_model=Page[JobRead])
def list_jobs(
    pagination: PaginationDep,
    job_status: str | None = Query(None, alias="status"),
    machine_id: uuid.UUID | None = Query(None),
    operator_id: uuid.UUID | None = Query(None),
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """List jobs (any staff user)."""
    conditions = []
    if job_status is not None:
        conditions.append(Job.status == job_status)
    if machine_id is not None:
        conditions.append(Job.machine_id == machine_id)
    if operator_id is not None:
        conditions.append(Job.operator_id == operator_id)

    total = session.exec(select(func.count()).select_from(Job).where(*conditions)).one()
    jobs = session.exec(
        select(Job)
        .where(*conditions)
        .order_by(Job.created_at.desc())
        .offset(pagination.offset)
        .limit(pagination.limit)
    ).all()
    return Page[JobRead](
        items=[JobRead.model_validate(j) for j in jobs],
        total=total,
        limit=pagination.limit,
        offset=pagination.offset,
    )


@router.get("/{job_id}", response_model=JobRead)
def get_job(
    job_id: uuid.UUID,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    return job_service.get_job_or_404(session, job_id)


@assignment_router.post(
    "/assignments/{assignment_id}/start-job", response_model=JobRead, status_code=201
)
def start_job(
    assignment_id: uuid.UUID,
    payload: JobStart,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """Start work on a scheduled assignment (assigned operator/manager).
    Records the start meter reading; creates the job exactly once."""
    assignment = allocation_service.get_assignment_or_404(session, assignment_id)
    job_service.require_assigned(current_user, assignment.operator_id)
    return job_service.start_job(session, assignment, payload, current_user)


@router.patch("/{job_id}/execution", response_model=JobRead)
def update_execution(
    job_id: uuid.UUID,
    payload: ExecutionUpdate,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """Update meter readings / area / notes (assigned operator/manager)."""
    job = job_service.get_job_or_404(session, job_id)
    job_service.require_assigned(current_user, job.operator_id)
    return job_service.update_execution(session, job, payload, current_user)


@router.post("/{job_id}/completion-photo", response_model=JobRead)
async def upload_completion_photo(
    job_id: uuid.UUID,
    photo: UploadFile = File(...),
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """Attach completion evidence (assigned operator/manager).

    Storage is adapter-driven (OD-03): Cloudinary in production (permanent
    CDN URL stored in completion_photo_key), local uploads/ path for dev
    only. Fails with 503 STORAGE_UNAVAILABLE if the configured backend is
    not usable - it never silently falls back to ephemeral storage."""
    job = job_service.get_job_or_404(session, job_id)
    job_service.require_assigned(current_user, job.operator_id)

    ext = ALLOWED_PHOTO_TYPES.get(photo.content_type or "")
    if ext is None:
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="INVALID_PHOTO_TYPE",
            message="Photo must be a JPEG, PNG or WebP image.",
        )
    data = await photo.read()
    if len(data) > settings.max_photo_bytes:
        raise ApiError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="PHOTO_TOO_LARGE",
            message=f"Photo must be at most {settings.max_photo_bytes // (1024 * 1024)} MB.",
        )

    try:
        key = store_photo(data, job_id=job.id, extension=ext)
    except StorageError as exc:
        raise ApiError(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            code="STORAGE_UNAVAILABLE",
            message=str(exc),
        ) from None

    return job_service.attach_completion_photo(session, job, key, current_user)


@router.post("/{job_id}/farmer-confirmation", response_model=JobRead)
def farmer_confirmation(
    job_id: uuid.UUID,
    payload: FarmerConfirmation,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """Record farmer confirmation of the completed work (staff-assisted in
    MVP; method + notes capture who/how per PLAN.md)."""
    job = job_service.get_job_or_404(session, job_id)
    return job_service.record_confirmation(session, job, payload, current_user)


@router.post("/{job_id}/complete", response_model=JobRead)
def complete_job(
    job_id: uuid.UUID,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    """Complete the job (assigned operator/manager). The backend computes the
    billable quantity from the service unit - amounts are never trusted from
    the client. Invoice generation remains a separate manager action."""
    job = job_service.get_job_or_404(session, job_id)
    job_service.require_assigned(current_user, job.operator_id)
    return job_service.complete_job(session, job, current_user)
