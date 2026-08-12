import logging
from uuid import UUID, uuid4

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func, select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session
from supabase_auth.errors import AuthApiError

from .auth import supabase_client, verified_user_id
from .config import get_settings
from .database import get_db
from .billing import (
    FREE_CREDITS,
    billing_is_configured,
    create_checkout_session,
    credit_balance,
    ensure_billing_account,
    packages,
    release_credit,
    reserve_credit,
    verify_stripe_event,
)
from .models import BillingEvent, CreditLedger, IdentityVerification, KybCase, User
from .provider import MetaMapProvider
from .schemas import (
    AuthResponse,
    BillingSummaryResponse,
    BillingPageResponse,
    CheckoutRequest,
    CheckoutResponse,
    LoginRequest,
    RegisterRequest,
    RegistrationResponse,
    UserResponse,
    VerificationResponse,
    VerificationProviderReferenceRequest,
    VerificationSessionRequest,
    VerificationSessionResponse,
    KybCreateRequest,
    KybResponse,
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


@app.post("/api/kyb/cases", response_model=KybResponse, status_code=201)
def create_kyb_case(
    payload: KybCreateRequest,
    user_id: UUID = Depends(verified_user_id),
    db: Session = Depends(get_db),
):
    case = KybCase(
        id=uuid4(),
        user_id=user_id,
        country_code=payload.country_code,
        legal_name=payload.legal_name.strip(),
        registration_number=payload.registration_number.strip().upper(),
        entity_type=payload.entity_type,
        representative_name=payload.representative_name.strip(),
        representative_email=str(payload.representative_email).lower(),
        status="submitted",
        registry_source="manual_review",
    )
    db.add(case)
    db.commit()
    db.refresh(case)
    return case


@app.get("/api/kyb/cases", response_model=list[KybResponse])
def list_kyb_cases(user_id: UUID = Depends(verified_user_id), db: Session = Depends(get_db)):
    return list(db.scalars(select(KybCase).where(KybCase.user_id == user_id).order_by(KybCase.created_at.desc())))


@app.post("/api/verifications/sessions", response_model=VerificationSessionResponse, status_code=201)
def create_verification_session(payload: VerificationSessionRequest, user_id: UUID = Depends(verified_user_id), db: Session = Depends(get_db)):
    if payload.country_code == "ET" and payload.identity_type == "BVN":
        raise HTTPException(status_code=422, detail="BVN is available only in Nigeria")
    job_id = str(uuid4())
    reserve_credit(db, user_id, job_id)
    provider_user_id = f"tag-{user_id}"
    product = "biometric_kyc" if payload.identity_type == "BVN" else "doc_verification"
    try:
        session = MetaMapProvider().create_session(
            user_id=provider_user_id,
            job_id=job_id,
            country_code=payload.country_code,
            identity_type=payload.identity_type,
        )
    except Exception:
        db.rollback()
        raise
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
    if verification.result_code == "cancelled":
        raise HTTPException(status_code=409, detail="Cancelled verification cannot be submitted")
    verification.result_code = "inputs_completed"
    verification.result_text = "Capture submitted to MetaMap"
    db.commit()


@app.post("/api/verifications/{job_id}/cancelled", status_code=204)
def cancel_verification(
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
    if verification.result_code != "inputs_completed":
        verification.result_code = "cancelled"
        verification.result_text = "Capture cancelled before submission"
        release_credit(db, user_id, job_id)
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


def build_billing_summary(user_id: UUID, db: Session) -> BillingSummaryResponse:
    ensure_billing_account(db, user_id)
    db.commit()
    purchased = int(db.scalar(select(func.coalesce(func.sum(CreditLedger.amount), 0)).where(
        CreditLedger.user_id == user_id,
        CreditLedger.entry_type == "purchase",
    )) or 0)
    consumed = abs(int(db.scalar(select(func.coalesce(func.sum(CreditLedger.amount), 0)).where(
        CreditLedger.user_id == user_id,
        CreditLedger.entry_type == "verification_reservation",
    )) or 0))
    released = int(db.scalar(select(func.coalesce(func.sum(CreditLedger.amount), 0)).where(
        CreditLedger.user_id == user_id,
        CreditLedger.entry_type == "verification_release",
    )) or 0)
    return BillingSummaryResponse(
        balance=credit_balance(db, user_id),
        free_credits=FREE_CREDITS,
        purchased_credits=purchased,
        consumed_credits=max(0, consumed - released),
        billing_configured=billing_is_configured(settings),
    )


@app.get("/api/billing/summary", response_model=BillingSummaryResponse)
def billing_summary(user_id: UUID = Depends(verified_user_id), db: Session = Depends(get_db)):
    return build_billing_summary(user_id, db)


@app.get("/api/billing/page", response_model=BillingPageResponse)
def billing_page(user_id: UUID = Depends(verified_user_id), db: Session = Depends(get_db)):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="Profile not found")
    return BillingPageResponse(user=UserResponse.model_validate(user), billing=build_billing_summary(user_id, db))


@app.post("/api/billing/checkout", response_model=CheckoutResponse)
def billing_checkout(
    payload: CheckoutRequest,
    user_id: UUID = Depends(verified_user_id),
    db: Session = Depends(get_db),
):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="Profile not found")
    account = ensure_billing_account(db, user_id)
    db.commit()
    return CheckoutResponse(checkout_url=create_checkout_session(
        settings,
        user_id,
        user.email,
        payload.package,
        account.stripe_customer_id,
    ))


@app.post("/api/billing/webhook", status_code=200)
async def stripe_webhook(request: Request, db: Session = Depends(get_db)):
    if not settings.stripe_webhook_secret:
        raise HTTPException(status_code=503, detail="Billing webhook is not configured.")
    payload = await request.body()
    event = verify_stripe_event(
        payload,
        request.headers.get("Stripe-Signature", ""),
        settings.stripe_webhook_secret.get_secret_value(),
    )
    event_id = event.get("id")
    event_type = event.get("type")
    if not isinstance(event_id, str) or not isinstance(event_type, str):
        raise HTTPException(status_code=400, detail="Invalid Stripe event.")
    if db.get(BillingEvent, event_id):
        return {"received": True}

    if event_type in {"checkout.session.completed", "checkout.session.async_payment_succeeded"}:
        session = event.get("data", {}).get("object", {})
        metadata = session.get("metadata", {})
        package_code = metadata.get("package")
        try:
            user_id = UUID(metadata.get("user_id", ""))
            selected = packages(settings)[package_code]
        except (ValueError, KeyError, TypeError) as exc:
            raise HTTPException(status_code=400, detail="Invalid checkout metadata.") from exc
        if session.get("payment_status") == "paid":
            account = ensure_billing_account(db, user_id)
            customer_id = session.get("customer")
            if isinstance(customer_id, str):
                account.stripe_customer_id = customer_id
            purchase_reference = f"stripe:checkout:{session.get('id')}"
            if not db.scalar(select(CreditLedger.id).where(CreditLedger.reference == purchase_reference)):
                db.add(CreditLedger(
                    user_id=user_id,
                    amount=selected.credits,
                    entry_type="purchase",
                    reference=purchase_reference,
                ))

    db.add(BillingEvent(id=event_id, event_type=event_type))
    db.commit()
    return {"received": True}
