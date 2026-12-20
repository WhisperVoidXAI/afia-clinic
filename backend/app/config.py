from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration from environment variables (prefix ``AFIA_``) or ``.env``."""

    model_config = SettingsConfigDict(env_file=".env", env_prefix="AFIA_", extra="ignore")

    database_url: str = "sqlite:///./afia.db"
    secret_key: str = "dev-only-secret-change-me-in-production-0123456789"
    token_minutes: int = 60 * 12
    cors_origins: list[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]
    seed_demo_data: bool = True
    clinic_name: str = "Afia Clinic"
    currency: str = "JOD"
    tax_rate: float = 0.0
    opening_hour: int = 8
    closing_hour: int = 18
    slot_minutes: int = 15

    ai_provider: str = "auto"  # auto | openai | mock
    openai_api_key: str | None = Field(default=None, validation_alias="OPENAI_API_KEY")
    openai_base_url: str = Field(default="https://api.openai.com/v1", validation_alias="OPENAI_BASE_URL")
    openai_model: str = "gpt-4o-mini"


@lru_cache
def get_settings() -> Settings:
    return Settings()
