from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Dharti Agri Rentals API"
    app_env: str = "development"
    api_v1_prefix: str = "/api/v1"

    # Comma-separated origins, e.g. "http://localhost:5173,http://localhost:3000"
    cors_origins: str = "http://localhost:5173"

    database_url: str = ""
    jwt_secret_key: str = "change-me-in-development"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30

    # OD-03 resolved: cloud photo storage via Cloudinary for production;
    # "local" remains the dev-only fallback (ephemeral on Render).
    storage_provider: str = "local"
    upload_dir: str = "uploads"
    max_photo_bytes: int = 5 * 1024 * 1024
    cloudinary_cloud_name: str = ""
    cloudinary_api_key: str = ""
    cloudinary_api_secret: str = ""

    @field_validator(
        "cloudinary_cloud_name", "cloudinary_api_key", "cloudinary_api_secret",
        mode="before",
    )
    @classmethod
    def _strip_cloudinary_values(cls, value):
        """Real environment variables are NOT unquoted (only .env files are).
        Guards against values pasted with surrounding quotes/whitespace."""
        if isinstance(value, str):
            return value.strip().strip('"').strip("'").strip()
        return value

    # AI Voice Assistant (Groq via LangChain/LangGraph — backend only, never exposed to Vite)
    assistant_enabled: bool = True
    groq_api_key: str = ""
    groq_model: str = ""
    assistant_timeout_seconds: int = 20
    assistant_max_retries: int = 1
    assistant_max_input_chars: int = 1200
    assistant_proposal_ttl_seconds: int = 600

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
