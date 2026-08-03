from uuid import UUID

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from supabase import Client, create_client

from .config import get_settings

bearer = HTTPBearer(auto_error=False)


def supabase_client() -> Client:
    settings = get_settings()
    return create_client(str(settings.supabase_url), settings.supabase_anon_key.get_secret_value())


def verified_user_id(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)) -> UUID:
    if not credentials:
        raise HTTPException(status_code=401, detail="Authentication required")
    try:
        response = supabase_client().auth.get_user(credentials.credentials)
        subject = response.user.id if response.user else None
        email_verified = response.user.email_confirmed_at if response.user else None
    except Exception as exc:
        raise HTTPException(status_code=401, detail="Invalid or expired session") from exc
    if not subject or not email_verified:
        raise HTTPException(status_code=403, detail="Email verification required")
    return UUID(str(subject))
