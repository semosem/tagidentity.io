from functools import lru_cache

from pydantic import AnyHttpUrl, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: SecretStr
    frontend_url: AnyHttpUrl
    public_api_url: AnyHttpUrl
    supabase_url: AnyHttpUrl
    supabase_anon_key: SecretStr
    metamap_client_id: str
    metamap_flow_id: str
    stripe_secret_key: SecretStr | None = None
    stripe_webhook_secret: SecretStr | None = None
    stripe_price_starter_20: str | None = None
    stripe_price_business_100: str | None = None

    app_name: str = "tagIdentity API"

    @field_validator("supabase_url")
    @classmethod
    def require_supabase_project_url(cls, value: AnyHttpUrl) -> AnyHttpUrl:
        if value.path not in ("", "/"):
            raise ValueError("SUPABASE_URL must be the project base URL without /rest/v1 or /auth/v1")
        return value

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


@lru_cache
def get_settings() -> Settings:
    return Settings()
