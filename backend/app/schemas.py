from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=12, max_length=72)
    company_name: str | None = Field(default=None, max_length=160)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class RegistrationResponse(BaseModel):
    email: EmailStr
    email_confirmation_required: bool = True


class AuthResponse(BaseModel):
    access_token: str
    refresh_token: str
    expires_in: int


class UserResponse(BaseModel):
    id: UUID
    email: EmailStr
    full_name: str
    company_name: str | None
    model_config = ConfigDict(from_attributes=True)


class VerificationSessionRequest(BaseModel):
    country_code: Literal["NG", "ET"]
    identity_type: Literal["BVN", "DRIVERS_LICENSE"]


class VerificationSessionResponse(BaseModel):
    provider: Literal["metamap"]
    client_id: str
    flow_id: str
    metadata: dict[str, str]
    job_id: str


class VerificationProviderReferenceRequest(BaseModel):
    verification_id: str = Field(min_length=1, max_length=120)


class VerificationResponse(BaseModel):
    id: int
    provider_job_id: str
    country_code: str
    identity_type: str
    status: str
    result_code: str | None
    result_text: str | None
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class BillingSummaryResponse(BaseModel):
    balance: int
    free_credits: int
    purchased_credits: int
    consumed_credits: int
    billing_configured: bool


class CheckoutRequest(BaseModel):
    package: Literal["starter_20", "business_100"]


class CheckoutResponse(BaseModel):
    checkout_url: str


class BillingPageResponse(BaseModel):
    user: UserResponse
    billing: BillingSummaryResponse


class KybCreateRequest(BaseModel):
    country_code: Literal["NG"] = "NG"
    legal_name: str = Field(min_length=2, max_length=200)
    registration_number: str = Field(min_length=2, max_length=80)
    entity_type: Literal["LIMITED_COMPANY", "BUSINESS_NAME", "INCORPORATED_TRUSTEES"]
    representative_name: str = Field(min_length=2, max_length=120)
    representative_email: EmailStr


class KybResponse(BaseModel):
    id: UUID
    country_code: str
    legal_name: str
    registration_number: str
    entity_type: str
    representative_name: str
    representative_email: EmailStr
    status: str
    registry_source: str
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)
