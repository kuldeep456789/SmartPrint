from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any
import httpx

from . import __version__


class AgentApiError(Exception):
    def __init__(self, status_code: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message

    @property
    def is_auth_or_revoked(self) -> bool:
        return self.status_code in (401, 403)


@dataclass
class ClaimedPrintJob:
    job_id: str
    order_id: str
    order_code: str
    attempt_id: str
    attempt_number: int
    lease_expires_at: str
    page_count: int | None
    expected_size_bytes: int
    max_size_bytes: int
    print_options: dict[str, Any]
    download_url: str


class AgentApiClient:
    """Outbound HTTPS/REST client with strict TLS verification enabled."""

    def __init__(
        self,
        api_base_url: str,
        agent_credential: str | None = None,
        timeout_seconds: float = 20.0,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self.base_url = api_base_url.rstrip("/")
        self.agent_credential = agent_credential
        self.client = httpx.Client(
            base_url=self.base_url,
            verify=True,  # Never disable TLS certificate verification
            timeout=httpx.Timeout(timeout_seconds),
            transport=transport,
        )

    def close(self) -> None:
        self.client.close()

    def _headers(self) -> dict[str, str]:
        headers = {
            "Accept": "application/json",
            "User-Agent": f"SmartPrintAgent/{__version__}",
        }
        if self.agent_credential:
            headers["Authorization"] = f"Bearer {self.agent_credential}"
        return headers

    def _unwrap(self, response: httpx.Response) -> dict[str, Any]:
        payload = response.json()
        if response.status_code >= 400 or not payload.get("success", False):
            err = payload.get("error") or {}
            raise AgentApiError(
                status_code=response.status_code,
                code=str(err.get("code", "HTTP_ERROR")),
                message=str(err.get("message", f"HTTP {response.status_code}")),
            )
        return payload.get("data") or {}

    def enroll(
        self,
        pairing_code: str,
        os_info: str,
        selected_printer_queue: str | None = None,
    ) -> dict[str, Any]:
        resp = self.client.post(
            "/print-agents/enroll",
            headers=self._headers(),
            json={
                "pairingCode": pairing_code,
                "agentVersion": __version__,
                "osInfo": os_info,
                **({"selectedPrinterQueue": selected_printer_queue} if selected_printer_queue else {}),
            },
        )
        return self._unwrap(resp)

    def heartbeat(
        self,
        printer_status: str,
        os_info: str,
        selected_printer_queue: str,
        last_error_code: str | None = None,
    ) -> dict[str, Any]:
        resp = self.client.post(
            "/print-agents/heartbeat",
            headers=self._headers(),
            json={
                "printerStatus": printer_status,
                "agentVersion": __version__,
                "osInfo": os_info,
                "selectedPrinterQueue": selected_printer_queue,
                **({"lastErrorCode": last_error_code} if last_error_code else {}),
            },
        )
        return self._unwrap(resp)

    def claim_job(self) -> ClaimedPrintJob | None:
        resp = self.client.post(
            "/print-agents/jobs/claim",
            headers=self._headers(),
        )
        data = self._unwrap(resp)
        raw_job = data.get("job")
        if not raw_job:
            return None
        return ClaimedPrintJob(
            job_id=raw_job["jobId"],
            order_id=raw_job["orderId"],
            order_code=raw_job["orderCode"],
            attempt_id=raw_job["attemptId"],
            attempt_number=int(raw_job["attemptNumber"]),
            lease_expires_at=raw_job["leaseExpiresAt"],
            page_count=raw_job.get("pageCount"),
            expected_size_bytes=int(raw_job["expectedSizeBytes"]),
            max_size_bytes=int(raw_job["maxSizeBytes"]),
            print_options=dict(raw_job["printOptions"]),
            download_url=raw_job["downloadUrl"],
        )

    def download_job_pdf(
        self,
        download_url: str,
        dest_path: Path,
        max_bytes: int,
    ) -> int:
        total = 0
        try:
            with self.client.stream(
                "GET",
                download_url,
                headers=self._headers(),
                timeout=httpx.Timeout(60.0),
            ) as resp:
                if resp.status_code >= 400:
                    raise AgentApiError(
                        resp.status_code,
                        "DOWNLOAD_AUTH_FAILURE",
                        f"Scoped PDF download rejected (HTTP {resp.status_code}).",
                    )

                with dest_path.open("wb") as fh:
                    for chunk in resp.iter_bytes(chunk_size=65536):
                        total += len(chunk)
                        if total > max_bytes:
                            raise AgentApiError(
                                413,
                                "INVALID_PDF",
                                "Downloaded stream exceeded maximum PDF byte limit.",
                            )
                        fh.write(chunk)
        except Exception:
            if dest_path.exists():
                dest_path.unlink(missing_ok=True)
            raise
        return total

    def mark_started(self, job_id: str, attempt_id: str) -> dict[str, Any]:
        resp = self.client.post(
            f"/print-agents/jobs/{job_id}/started",
            headers=self._headers(),
            json={"attemptId": attempt_id},
        )
        return self._unwrap(resp)

    def report_progress(
        self,
        job_id: str,
        attempt_id: str,
        stage: str,
        note: str | None = None,
    ) -> dict[str, Any]:
        resp = self.client.post(
            f"/print-agents/jobs/{job_id}/progress",
            headers=self._headers(),
            json={
                "attemptId": attempt_id,
                "stage": stage,
                **({"note": note} if note else {}),
            },
        )
        return self._unwrap(resp)

    def mark_succeeded(
        self,
        job_id: str,
        attempt_id: str,
        spooler_job_id: str | None = None,
        note: str | None = None,
    ) -> dict[str, Any]:
        resp = self.client.post(
            f"/print-agents/jobs/{job_id}/succeeded",
            headers=self._headers(),
            json={
                "attemptId": attempt_id,
                **({"spoolerJobId": spooler_job_id} if spooler_job_id else {}),
                **({"note": note} if note else {}),
            },
        )
        return self._unwrap(resp)

    def mark_failed(
        self,
        job_id: str,
        attempt_id: str,
        error_code: str,
        retryable: bool,
        spooler_submitted: bool = False,
        error_message: str | None = None,
    ) -> dict[str, Any]:
        resp = self.client.post(
            f"/print-agents/jobs/{job_id}/failed",
            headers=self._headers(),
            json={
                "attemptId": attempt_id,
                "errorCode": error_code,
                "retryable": retryable,
                "spoolerSubmitted": spooler_submitted,
                **({"errorMessage": error_message[:240]} if error_message else {}),
            },
        )
        return self._unwrap(resp)
