import logging
from uuid import UUID, uuid4

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session
from supabase_auth.errors import AuthApiError

from .auth import supabase_client, verified_user_id
from .config import get_settings
from .database import get_db
from .models import IdentityVerification, User
from .provider import MetaMapProvider
from .schemas import (
    AuthResponse,
    LoginRequest,
    RegisterRequest,
    RegistrationResponse,
    UserResponse,
    VerificationResponse,
    VerificationProviderReferenceRequest,
    VerificationSessionRequest,
    VerificationSessionResponse,
)

settings = get_settings()
logger = logging.getLogger("tagidentity.auth")
app = FastAPI(title=settings.app_name, version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[str(settings.frontend_url).rstrip("/")],
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/api/auth/register", response_model=RegistrationResponse, status_code=202)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    try:
        db.execute(select(1))
    except OperationalError as exc:
        raise HTTPException(
            status_code=503,
            detail="Registration is temporarily unavailable. Please try again shortly.",
        ) from exc

    try:
        response = supabase_client().auth.sign_up({
            "email": payload.email,
            "password": payload.password,
            "options": {
                "email_redirect_to": str(settings.frontend_url),
                "data": {"full_name": payload.full_name, "company_name": payload.company_name},
            },
        })
    except AuthApiError as exc:
        logger.warning(
            "Supabase registration failed: status=%s code=%s message=%s",
            exc.status,
            exc.code,
            exc.message,
        )
        if "already registered" in exc.message.lower():
            raise HTTPException(status_code=409, detail="An account with this email already exists") from exc
        if exc.status == 429:
            raise HTTPException(status_code=429, detail="Too many registration attempts. Please wait and try again.") from exc
        if 400 <= exc.status < 500:
            raise HTTPException(status_code=exc.status, detail=exc.message) from exc
        raise HTTPException(status_code=502, detail="Identity service is temporarily unavailable") from exc
    if not response.user:
        raise HTTPException(status_code=502, detail="Identity account could not be created")
    user_id = UUID(str(response.user.id))
    profile = db.get(User, user_id)
    if not profile:
        db.add(User(id=user_id, email=payload.email.lower(), full_name=payload.full_name, company_name=payload.company_name))
        db.commit()
    return RegistrationResponse(email=payload.email)


@app.post("/api/auth/login", response_model=AuthResponse)
def login(payload: LoginRequest):
    try:
        response = supabase_client().auth.sign_in_with_password({"email": payload.email, "password": payload.password})
    except AuthApiError as exc:
        message = str(exc).lower()
        if "invalid login credentials" in message:
            raise HTTPException(status_code=401, detail="Invalid email or password") from exc
        if "email not confirmed" in message:
            raise HTTPException(status_code=403, detail="Confirm your email before signing in") from exc
        raise HTTPException(status_code=502, detail="Identity service is temporarily unavailable") from exc
    if not response.session or not response.user or not response.user.email_confirmed_at:
        raise HTTPException(status_code=403, detail="Confirm your email before signing in")
    return AuthResponse(access_token=response.session.access_token, refresh_token=response.session.refresh_token, expires_in=response.session.expires_in)


@app.get("/api/me", response_model=UserResponse)
def me(user_id: UUID = Depends(verified_user_id), db: Session = Depends(get_db)):
    profile = db.get(User, user_id)
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    return profile


@app.post("/api/verifications/sessions", response_model=VerificationSessionResponse, status_code=201)
def create_verification_session(payload: VerificationSessionRequest, user_id: UUID = Depends(verified_user_id), db: Session = Depends(get_db)):
    if payload.country_code == "ET" and payload.identity_type == "BVN":
        raise HTTPException(status_code=422, detail="BVN is available only in Nigeria")
    job_id = str(uuid4())
    provider_user_id = f"tag-{user_id}"
    product = "biometric_kyc" if payload.identity_type == "BVN" else "doc_verification"
    session = MetaMapProvider().create_session(
        user_id=provider_user_id,
        job_id=job_id,
        country_code=payload.country_code,
        identity_type=payload.identity_type,
    )
    db.add(IdentityVerification(user_id=user_id, provider_job_id=job_id, provider_user_id=provider_user_id, country_code=payload.country_code, identity_type=payload.identity_type, product=product))
    db.commit()
    return VerificationSessionResponse(**session.__dict__, job_id=job_id)


@app.post("/api/verifications/{job_id}/provider-reference", status_code=204)
def record_provider_reference(
    job_id: str,
    payload: VerificationProviderReferenceRequest,
    user_id: UUID = Depends(verified_user_id),
    db: Session = Depends(get_db),
):
    verification = db.scalar(
        select(IdentityVerification).where(
            IdentityVerification.provider_job_id == job_id,
            IdentityVerification.user_id == user_id,
        )
    )
    if not verification:
        raise HTTPException(status_code=404, detail="Verification not found")
    verification.provider_reference = payload.verification_id
    verification.result_text = "Capture started with MetaMap"
    db.commit()


@app.post("/api/verifications/{job_id}/submitted", status_code=204)
def mark_verification_submitted(
    job_id: str,
    user_id: UUID = Depends(verified_user_id),
    db: Session = Depends(get_db),
):
    verification = db.scalar(
        select(IdentityVerification).where(
            IdentityVerification.provider_job_id == job_id,
            IdentityVerification.user_id == user_id,
        )
    )
    if not verification:
        raise HTTPException(status_code=404, detail="Verification not found")
    verification.result_code = "inputs_completed"
    verification.result_text = "Capture submitted to MetaMap"
    db.commit()


@app.get("/api/verifications", response_model=list[VerificationResponse])
def list_verifications(user_id: UUID = Depends(verified_user_id), db: Session = Depends(get_db)):
    return db.scalars(
        select(IdentityVerification)
        .where(
            IdentityVerification.user_id == user_id,
            IdentityVerification.result_code == "inputs_completed",
        )
        .order_by(IdentityVerification.created_at.desc())
    ).all()
