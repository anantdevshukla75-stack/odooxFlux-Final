"""Upload storage adapter (PLAN.md 4.7; OD-03 resolved -> Cloudinary).

One interface, two implementations, selected by settings.storage_provider:

- "local"      -> dev-only path under settings.upload_dir. EPHEMERAL on
                  Render (wiped on every deploy) - never production-persistent
                  (AGENT.md 4.7); used for local development only.
- "cloudinary" -> server-side upload via the Cloudinary API; returns a
                  permanent CDN URL which is stored in completion_photo_key.

The provider fails LOUDLY: cloudinary selected without credentials raises
StorageError (surfaced as 503 STORAGE_UNAVAILABLE) instead of silently
falling back to ephemeral local storage in production.
"""

import uuid
from pathlib import Path

from app.core.config import settings


class StorageError(Exception):
    """The configured storage backend cannot store the file."""


def storage_status() -> dict[str, object]:
    """Health surface: which provider is active and whether it's configured."""
    if settings.storage_provider == "local":
        return {"provider": "local", "configured": True, "persistent": False}
    if settings.storage_provider == "cloudinary":
        return {
            "provider": "cloudinary",
            "configured": bool(
                settings.cloudinary_cloud_name
                and settings.cloudinary_api_key
                and settings.cloudinary_api_secret
            ),
            "persistent": True,
        }
    return {"provider": settings.storage_provider, "configured": False, "persistent": False}


def store_photo(data: bytes, *, job_id: uuid.UUID, extension: str) -> str:
    """Persist validated image bytes; returns the stored key (local) or the
    permanent CDN URL (cloudinary)."""
    if settings.storage_provider == "cloudinary":
        return _store_cloudinary(data, job_id=job_id, extension=extension)
    if settings.storage_provider == "local":
        return _store_local(data, job_id=job_id, extension=extension)
    raise StorageError(
        f"Unknown storage provider: '{settings.storage_provider}'. "
        "Set STORAGE_PROVIDER to 'local' or 'cloudinary'."
    )


def _store_local(data: bytes, *, job_id: uuid.UUID, extension: str) -> str:
    key = f"jobs/{job_id}/{uuid.uuid4()}{extension}"
    target = Path(settings.upload_dir) / key
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
    return key


def _store_cloudinary(data: bytes, *, job_id: uuid.UUID, extension: str) -> str:
    if not (
        settings.cloudinary_cloud_name
        and settings.cloudinary_api_key
        and settings.cloudinary_api_secret
    ):
        raise StorageError(
            "STORAGE_PROVIDER is 'cloudinary' but CLOUDINARY_CLOUD_NAME / "
            "CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET are not configured."
        )
    try:
        import cloudinary
        import cloudinary.uploader
    except ImportError as exc:
        raise StorageError(
            "The 'cloudinary' package is not installed in this environment; "
            "rebuild the image with the updated uv.lock."
        ) from exc

    cloudinary.config(
        cloud_name=settings.cloudinary_cloud_name,
        api_key=settings.cloudinary_api_key,
        api_secret=settings.cloudinary_api_secret,
        secure=True,
    )
    try:
        result = cloudinary.uploader.upload(
            data,
            resource_type="image",
            public_id=f"jobs/{job_id}/{uuid.uuid4()}",
            unique_filename=False,
            overwrite=False,
        )
    except Exception as exc:
        # Cloudinary SDK errors (auth, quota, network, bad cloud name) must
        # surface as a clean 503 with a diagnostic - never a raw 500.
        raise StorageError(f"Cloudinary upload failed: {exc}") from exc
    return result["secure_url"]
