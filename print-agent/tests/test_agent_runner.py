import io
import json
from pathlib import Path
import httpx
from pypdf import PdfWriter

from smartprint_agent.agent_runner import PrintAgentRunner
from smartprint_agent.api_client import AgentApiClient
from smartprint_agent.config import AgentConfig
from smartprint_agent.printer_windows import (
    SpoolerSubmissionResult,
    validate_print_options_strict,
)
from smartprint_agent.state_store import ActiveJobAttemptState, LocalAttemptStateStore


def _sample_pdf(pages: int = 2) -> bytes:
    writer = PdfWriter()
    for _ in range(pages):
        writer.add_blank_page(width=595, height=842)
    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue()


class FakePrinterAdapter:
    def __init__(self) -> None:
        self.printed_jobs: list[dict] = []

    def list_printers(self) -> list[str]:
        return ["Canon USB"]

    def verify_printer_exists(self, queue_name: str) -> bool:
        return queue_name == "Canon USB"

    def validate_options(self, print_options: dict, capabilities: dict) -> None:
        validate_print_options_strict(print_options, capabilities)

    def print_pdf(
        self,
        queue_name: str,
        pdf_path: Path,
        print_options: dict,
        capabilities: dict,
    ) -> SpoolerSubmissionResult:
        self.printed_jobs.append(
            {"queue": queue_name, "size": pdf_path.stat().st_size, "options": print_options}
        )
        return SpoolerSubmissionResult(
            spooler_job_id="101",
            note="Submitted to Windows print spooler.",
        )

    def print_test_page(self, queue_name: str) -> SpoolerSubmissionResult:
        return SpoolerSubmissionResult(spooler_job_id=None, note="Test page ok")


def test_agent_runner_executes_job_and_cleans_temp_files(tmp_path: Path) -> None:
    pdf_bytes = _sample_pdf(pages=2)
    events: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        path = request.url.path
        events.append(f"{request.method} {path}")
        if path.endswith("/heartbeat"):
            return httpx.Response(200, json={"success": True, "data": {"ok": True}})
        if path.endswith("/jobs/claim"):
            return httpx.Response(
                200,
                json={
                    "success": True,
                    "data": {
                        "job": {
                            "jobId": "job_1",
                            "orderId": "ord_1",
                            "orderCode": "SPT50001",
                            "attemptId": "att_1",
                            "attemptNumber": 1,
                            "leaseExpiresAt": "2026-12-16T12:00:00Z",
                            "pageCount": 2,
                            "expectedSizeBytes": len(pdf_bytes),
                            "maxSizeBytes": 10_000_000,
                            "printOptions": {
                                "paperSize": "A4",
                                "colorMode": "BW",
                                "copies": 1,
                                "duplex": False,
                            },
                            "downloadUrl": "https://api.example.com/api/v1/print-agents/jobs/job_1/download?token=abc",
                        }
                    },
                },
            )
        if path.endswith("/download"):
            return httpx.Response(200, content=pdf_bytes)
        if path.endswith("/started") or path.endswith("/progress") or path.endswith("/succeeded"):
            return httpx.Response(200, json={"success": True, "data": {"status": "OK"}})
        return httpx.Response(404, json={"success": False, "error": {"code": "NOT_FOUND"}})

    cfg = AgentConfig(
        api_base_url="https://api.example.com/api/v1",
        agent_id="agt_1",
        shop_id="shop_1",
        printer_id="prt_1",
        selected_printer_queue="Canon USB",
        capabilities={"bw": True, "color": False, "duplex": False, "paperSizes": ["A4"]},
    )
    client = AgentApiClient(
        cfg.api_base_url,
        "cred_secret",
        transport=httpx.MockTransport(handler),
    )
    printer = FakePrinterAdapter()
    state_store = LocalAttemptStateStore(tmp_path / "attempt.json")
    temp_dir = tmp_path / "tmp"
    temp_dir.mkdir()

    runner = PrintAgentRunner(cfg, client, printer, state_store, temp_dir=temp_dir)
    processed = runner.run_once()

    assert processed is True
    assert len(printer.printed_jobs) == 1
    assert list(temp_dir.glob("*.pdf")) == []
    assert state_store.load() is None
    assert "POST /api/v1/print-agents/jobs/job_1/succeeded" in events


def test_agent_rejects_unsupported_color_option(tmp_path: Path) -> None:
    reported_failures: list[dict] = []

    def handler(request: httpx.Request) -> httpx.Response:
        path = request.url.path
        if path.endswith("/heartbeat"):
            return httpx.Response(200, json={"success": True, "data": {"ok": True}})
        if path.endswith("/jobs/claim"):
            return httpx.Response(
                200,
                json={
                    "success": True,
                    "data": {
                        "job": {
                            "jobId": "job_2",
                            "orderId": "ord_2",
                            "orderCode": "SPT50002",
                            "attemptId": "att_2",
                            "attemptNumber": 1,
                            "leaseExpiresAt": "2026-12-16T12:00:00Z",
                            "pageCount": 1,
                            "expectedSizeBytes": 100,
                            "maxSizeBytes": 10_000_000,
                            "printOptions": {
                                "paperSize": "A4",
                                "colorMode": "COLOR",
                                "copies": 1,
                                "duplex": False,
                            },
                            "downloadUrl": "https://api.example.com/api/v1/print-agents/jobs/job_2/download?token=abc",
                        }
                    },
                },
            )
        if path.endswith("/failed"):
            reported_failures.append(json.loads(request.content.decode("utf-8")))
            return httpx.Response(200, json={"success": True, "data": {"status": "FAILED"}})
        return httpx.Response(200, json={"success": True, "data": {}})

    cfg = AgentConfig(
        api_base_url="https://api.example.com/api/v1",
        agent_id="agt_1",
        shop_id="shop_1",
        printer_id="prt_1",
        selected_printer_queue="Canon USB",
        capabilities={"bw": True, "color": False, "duplex": False, "paperSizes": ["A4"]},
    )
    client = AgentApiClient(
        cfg.api_base_url,
        "cred_secret",
        transport=httpx.MockTransport(handler),
    )
    printer = FakePrinterAdapter()
    state_store = LocalAttemptStateStore(tmp_path / "attempt.json")
    temp_dir = tmp_path / "tmp"
    temp_dir.mkdir()

    runner = PrintAgentRunner(cfg, client, printer, state_store, temp_dir=temp_dir)
    runner.run_once()

    assert len(printer.printed_jobs) == 0
    assert len(reported_failures) == 1
    assert reported_failures[0]["errorCode"] == "UNSUPPORTED_SETTING"
    assert reported_failures[0]["retryable"] is False


def test_startup_reconcile_never_reprints_post_spooler_attempt(tmp_path: Path) -> None:
    reported: list[dict] = []

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/failed"):
            reported.append(json.loads(request.content.decode("utf-8")))
        return httpx.Response(200, json={"success": True, "data": {}})

    cfg = AgentConfig(
        api_base_url="https://api.example.com/api/v1",
        agent_id="agt_1",
        shop_id="shop_1",
        printer_id="prt_1",
        selected_printer_queue="Canon USB",
    )
    client = AgentApiClient(
        cfg.api_base_url,
        "cred_secret",
        transport=httpx.MockTransport(handler),
    )
    state_store = LocalAttemptStateStore(tmp_path / "attempt.json")
    temp_dir = tmp_path / "tmp"
    temp_dir.mkdir()
    stale_pdf = temp_dir / "job_stale.pdf"
    stale_pdf.write_bytes(b"%PDF-1.4\n")

    state_store.save(
        ActiveJobAttemptState(
            job_id="job_crash",
            attempt_id="att_crash",
            spooler_submitted=True,
            temp_pdf_path=str(stale_pdf),
        )
    )

    runner = PrintAgentRunner(
        cfg, client, FakePrinterAdapter(), state_store, temp_dir=temp_dir
    )
    runner.startup_cleanup_and_reconcile()

    assert state_store.load() is None
    assert not stale_pdf.exists()
    assert len(reported) == 1
    assert reported[0]["errorCode"] == "AGENT_RESTART_POST_SPOOLER"
    assert reported[0]["spoolerSubmitted"] is True
    assert reported[0]["retryable"] is False
