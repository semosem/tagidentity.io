from dataclasses import dataclass

from .config import get_settings


@dataclass(frozen=True)
class VerificationSession:
    provider: str
    client_id: str
    flow_id: str
    metadata: dict[str, str]


class MetaMapProvider:
    def __init__(self) -> None:
        settings = get_settings()
        self.client_id = settings.metamap_client_id
        self.flow_id = settings.metamap_flow_id

    def create_session(
        self,
        *,
        user_id: str,
        job_id: str,
        country_code: str,
        identity_type: str,
    ) -> VerificationSession:
        return VerificationSession(
            provider="metamap",
            client_id=self.client_id,
            flow_id=self.flow_id,
            metadata={
                "tagidentityJobId": job_id,
                "tagidentityUserId": user_id,
                "countryCode": country_code,
                "identityType": identity_type,
            },
        )
