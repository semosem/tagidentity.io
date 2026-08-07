import hashlib
import hmac
import json
import time

import pytest
from fastapi import HTTPException

from app.billing import verify_stripe_event


def stripe_signature(payload: bytes, secret: str, timestamp: int) -> str:
    signed = f"{timestamp}.".encode() + payload
    digest = hmac.new(secret.encode(), signed, hashlib.sha256).hexdigest()
    return f"t={timestamp},v1={digest}"


def test_accepts_valid_stripe_signature():
    payload = json.dumps({"id": "evt_test", "type": "checkout.session.completed"}).encode()
    timestamp = int(time.time())

    event = verify_stripe_event(payload, stripe_signature(payload, "whsec_test", timestamp), "whsec_test")

    assert event["id"] == "evt_test"


def test_rejects_tampered_stripe_payload():
    payload = b'{"id":"evt_test"}'
    timestamp = int(time.time())
    signature = stripe_signature(payload, "whsec_test", timestamp)

    with pytest.raises(HTTPException) as caught:
        verify_stripe_event(b'{"id":"evt_changed"}', signature, "whsec_test")

    assert caught.value.status_code == 400


def test_rejects_expired_stripe_signature():
    payload = b'{"id":"evt_test"}'
    timestamp = int(time.time()) - 301

    with pytest.raises(HTTPException) as caught:
        verify_stripe_event(payload, stripe_signature(payload, "whsec_test", timestamp), "whsec_test")

    assert caught.value.status_code == 400
