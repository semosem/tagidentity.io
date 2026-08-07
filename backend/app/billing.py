import hashlib
import hmac
import json
import time
from dataclasses import dataclass
from uuid import UUID

import httpx
from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .config import Settings
from .models import BillingAccount, CreditLedger


FREE_CREDITS = 3


@dataclass(frozen=True)
class CreditPackage:
    credits: int
    price_id: str | None


def packages(settings: Settings) -> dict[str, CreditPackage]:
    return {
        "starter_20": CreditPackage(credits=20, price_id=settings.stripe_price_starter_20),
        "business_100": CreditPackage(credits=100, price_id=settings.stripe_price_business_100),
    }


def billing_is_configured(settings: Settings) -> bool:
    return bool(
        settings.stripe_secret_key
        and settings.stripe_webhook_secret
        and settings.stripe_price_starter_20
        and settings.stripe_price_business_100
    )


def ensure_billing_account(db: Session, user_id: UUID) -> BillingAccount:
    account = db.get(BillingAccount, user_id)
    if account:
        return account
    account = BillingAccount(user_id=user_id)
    db.add(account)
    db.add(CreditLedger(
        user_id=user_id,
        amount=FREE_CREDITS,
        entry_type="free_grant",
        reference=f"free-grant:{user_id}",
    ))
    db.flush()
    return account


def credit_balance(db: Session, user_id: UUID) -> int:
    return int(db.scalar(
        select(func.coalesce(func.sum(CreditLedger.amount), 0)).where(CreditLedger.user_id == user_id)
    ) or 0)


def reserve_credit(db: Session, user_id: UUID, job_id: str) -> None:
    ensure_billing_account(db, user_id)
    db.flush()
    db.scalar(select(BillingAccount).where(BillingAccount.user_id == user_id).with_for_update())
    if credit_balance(db, user_id) < 1:
        raise HTTPException(status_code=402, detail="No verification credits remaining. Purchase credits to continue.")
    db.add(CreditLedger(
        user_id=user_id,
        amount=-1,
        entry_type="verification_reservation",
        reference=f"verification:{job_id}:reserve",
    ))


def release_credit(db: Session, user_id: UUID, job_id: str) -> None:
    reserve_reference = f"verification:{job_id}:reserve"
    release_reference = f"verification:{job_id}:release"
    reserved = db.scalar(select(CreditLedger.id).where(
        CreditLedger.user_id == user_id,
        CreditLedger.reference == reserve_reference,
    ))
    released = db.scalar(select(CreditLedger.id).where(CreditLedger.reference == release_reference))
    if reserved and not released:
        db.add(CreditLedger(
            user_id=user_id,
            amount=1,
            entry_type="verification_release",
            reference=release_reference,
        ))


def create_checkout_session(
    settings: Settings,
    user_id: UUID,
    email: str,
    package_code: str,
    stripe_customer_id: str | None,
) -> str:
    selected = packages(settings)[package_code]
    if not settings.stripe_secret_key or not selected.price_id:
        raise HTTPException(status_code=503, detail="Billing is not configured.")
    frontend_url = str(settings.frontend_url).rstrip("/")
    checkout_data = {
        "mode": "payment",
        "line_items[0][price]": selected.price_id,
        "line_items[0][quantity]": "1",
        "metadata[user_id]": str(user_id),
        "metadata[package]": package_code,
        "success_url": f"{frontend_url}/?billing=success#billing",
        "cancel_url": f"{frontend_url}/?billing=cancelled#billing",
    }
    if stripe_customer_id:
        checkout_data["customer"] = stripe_customer_id
    else:
        checkout_data["customer_email"] = email
        checkout_data["customer_creation"] = "always"
    response = httpx.post(
        "https://api.stripe.com/v1/checkout/sessions",
        auth=(settings.stripe_secret_key.get_secret_value(), ""),
        data=checkout_data,
        timeout=20,
    )
    if response.is_error:
        raise HTTPException(status_code=502, detail="Stripe could not start checkout.")
    checkout_url = response.json().get("url")
    if not checkout_url:
        raise HTTPException(status_code=502, detail="Stripe returned an invalid checkout session.")
    return str(checkout_url)


def verify_stripe_event(payload: bytes, signature: str, webhook_secret: str, tolerance: int = 300) -> dict:
    parts: dict[str, list[str]] = {}
    for item in signature.split(","):
        key, separator, value = item.partition("=")
        if separator:
            parts.setdefault(key, []).append(value)
    try:
        timestamp = int(parts["t"][0])
    except (KeyError, ValueError, IndexError) as exc:
        raise HTTPException(status_code=400, detail="Invalid Stripe signature.") from exc
    if abs(int(time.time()) - timestamp) > tolerance:
        raise HTTPException(status_code=400, detail="Expired Stripe signature.")
    signed_payload = f"{timestamp}.".encode() + payload
    expected = hmac.new(webhook_secret.encode(), signed_payload, hashlib.sha256).hexdigest()
    if not any(hmac.compare_digest(expected, candidate) for candidate in parts.get("v1", [])):
        raise HTTPException(status_code=400, detail="Invalid Stripe signature.")
    try:
        return json.loads(payload)
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=400, detail="Invalid Stripe payload.") from exc
