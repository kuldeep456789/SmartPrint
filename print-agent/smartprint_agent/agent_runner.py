from __future__ import annotations

import logging
import platform
import random
import time
from pathlib import Path

from .api_client import AgentApiClient, AgentApiError, ClaimedPrintJob
from .config import AgentConfig
from .pdf_validator import PdfValidationError, validate_local_pdf
from .printer_windows import PrinterAdapter, PrinterExecutionError
from .security import (
    cleanup_stale_temp_files,
    cleanup_temp_file,
    ensure_restricted_temp_dir,
    generate_temp_pdf_path,
)
from .state_store import ActiveJobAttemptState, LocalAttemptStateStore


class PrintAgentRunner:
    def __init__(
        self,
        config: AgentConfig,
        api_client: AgentApiClient,
        printer: PrinterAdapter,
        state_store: LocalAttemptStateStore,
        temp_dir: Path | None = None,
        logger: logging.Logger | None = None,
    ) -> None:
        self.config = config
        self.api = api_client
        self.printer = printer
        self.state_store = state_store
        self.temp_dir = temp_dir or ensure_restricted_temp_dir()
        self.logger = logger or logging.getLogger("smartprint_agent")
        self._last_error_code: str | None = None
        self._last_heartbeat_at = 0.0

    def os_info_string(self) -> str:
        return f"{platform.system()} {platform.release()}"

    def startup_cleanup_and_reconcile(self) -> None:
        removed = cleanup_stale_temp_files(self.temp_dir)
        if removed:
            self.logger.info("Removed %d stale temporary PDF files on startup", removed)

        interrupted = self.state_store.load()
        if not interrupted:
            return

        self.logger.warning(
            "Reconciling interrupted attempt job_id=%s attempt_id=%s spooler_submitted=%s",
            interrupted.job_id,
            interrupted.attempt_id,
            interrupted.spooler_submitted,
        )

        try:
            if interrupted.spooler_submitted:
                # Never blindly reprint after a restart when spooler submission occurred
                self.api.mark_failed(
                    job_id=interrupted.job_id,
                    attempt_id=interrupted.attempt_id,
                    error_code="AGENT_RESTART_POST_SPOOLER",
                    retryable=False,
                    spooler_submitted=True,
                    error_message="Agent restarted after spooler submission; manual check required to prevent duplicate print.",
                )
            else:
                self.api.mark_failed(
                    job_id=interrupted.job_id,
                    attempt_id=interrupted.attempt_id,
                    error_code="AGENT_RESTART_PRE_SPOOLER",
                    retryable=True,
                    spooler_submitted=False,
                    error_message="Agent restarted before spooler submission; safe to retry.",
                )
        except AgentApiError as exc:
            self.logger.warning(
                "Startup reconciliation API notice status=%s code=%s",
                exc.status_code,
                exc.code,
            )
        finally:
            if interrupted.temp_pdf_path:
                cleanup_temp_file(Path(interrupted.temp_pdf_path))
            self.state_store.clear()

    def send_heartbeat_if_due(self, force: bool = False) -> None:
        now = time.monotonic()
        if (
            not force
            and (now - self._last_heartbeat_at) < self.config.heartbeat_interval_seconds
        ):
            return

        printer_ok = self.printer.verify_printer_exists(
            self.config.selected_printer_queue
        )
        printer_status = "ONLINE" if printer_ok else "OFFLINE"
        self.api.heartbeat(
            printer_status=printer_status,
            os_info=self.os_info_string(),
            selected_printer_queue=self.config.selected_printer_queue,
            last_error_code=self._last_error_code,
        )
        self._last_heartbeat_at = now

    def process_single_job(self, job: ClaimedPrintJob) -> None:
        temp_pdf = generate_temp_pdf_path(self.temp_dir)
        attempt_state = ActiveJobAttemptState(
            job_id=job.job_id,
            attempt_id=job.attempt_id,
            spooler_submitted=False,
            temp_pdf_path=str(temp_pdf),
        )
        self.state_store.save(attempt_state)

        self.logger.info(
            "Claimed job_id=%s attempt_id=%s attempt=%d",
            job.job_id,
            job.attempt_id,
            job.attempt_number,
        )

        try:
            # 1. Verify selected Windows printer queue exists before printing
            if not self.printer.verify_printer_exists(
                self.config.selected_printer_queue
            ):
                raise PrinterExecutionError(
                    "PRINTER_UNAVAILABLE",
                    "Selected Windows printer queue is offline or missing.",
                    retryable=True,
                )

            # 2. Validate print options against shop/printer capabilities strictly
            self.printer.validate_options(job.print_options, self.config.capabilities)

            # 3. Notify backend DOWNLOADING & download private PDF with size bounds
            self.api.mark_started(job.job_id, job.attempt_id)
            effective_max = min(self.config.max_download_bytes, job.max_size_bytes)
            self.api.download_job_pdf(job.download_url, temp_pdf, effective_max)

            # 4. Local PDF validation
            pdf_info = validate_local_pdf(temp_pdf, effective_max)
            if job.page_count and pdf_info.page_count != job.page_count:
                raise PdfValidationError(
                    "INVALID_PDF",
                    f"Page count mismatch (expected {job.page_count}, got {pdf_info.page_count}).",
                )

            # 5. Record spooler submission state locally & on backend BEFORE spooling
            attempt_state.spooler_submitted = True
            self.state_store.save(attempt_state)
            self.api.report_progress(
                job.job_id,
                job.attempt_id,
                "SENT_TO_PRINTER",
                "Submitting validated PDF to Windows print spooler.",
            )

            # 6. Submit to Windows spooler
            result = self.printer.print_pdf(
                self.config.selected_printer_queue,
                temp_pdf,
                job.print_options,
                self.config.capabilities,
            )

            # 7. Report spooler acceptance (explicitly honest about physical output)
            self.api.mark_succeeded(
                job.job_id,
                job.attempt_id,
                spooler_job_id=result.spooler_job_id,
                note=result.note,
            )
            self._last_error_code = None
            self.logger.info(
                "Completed spooler submission job_id=%s attempt_id=%s",
                job.job_id,
                job.attempt_id,
            )

        except PdfValidationError as exc:
            self._last_error_code = exc.code
            self.logger.error(
                "PDF rejected job_id=%s attempt_id=%s error_code=%s",
                job.job_id,
                job.attempt_id,
                exc.code,
            )
            self.api.mark_failed(
                job.job_id,
                job.attempt_id,
                error_code=exc.code,
                retryable=False,
                spooler_submitted=attempt_state.spooler_submitted,
                error_message=exc.message,
            )
        except PrinterExecutionError as exc:
            self._last_error_code = exc.error_code
            self.logger.error(
                "Printer execution error job_id=%s attempt_id=%s error_code=%s retryable=%s",
                job.job_id,
                job.attempt_id,
                exc.error_code,
                exc.retryable,
            )
            self.api.mark_failed(
                job.job_id,
                job.attempt_id,
                error_code=exc.error_code,
                retryable=exc.retryable,
                spooler_submitted=attempt_state.spooler_submitted,
                error_message=exc.message,
            )
        except AgentApiError as exc:
            self._last_error_code = exc.code
            if exc.is_auth_or_revoked:
                raise
            self.api.mark_failed(
                job.job_id,
                job.attempt_id,
                error_code="DOWNLOAD_AUTH_FAILURE"
                if exc.status_code in (401, 403, 404)
                else exc.code,
                retryable=exc.status_code >= 500,
                spooler_submitted=attempt_state.spooler_submitted,
                error_message=exc.message,
            )
        finally:
            cleanup_temp_file(temp_pdf)
            self.state_store.clear()

    def run_once(self) -> bool:
        self.send_heartbeat_if_due()
        job = self.api.claim_job()
        if not job:
            return False
        self.process_single_job(job)
        return True

    def run_forever(self) -> None:
        self.startup_cleanup_and_reconcile()
        consecutive_errors = 0

        while True:
            try:
                processed = self.run_once()
                consecutive_errors = 0
                if not processed:
                    time.sleep(self.config.poll_interval_seconds)
            except AgentApiError as exc:
                if exc.is_auth_or_revoked:
                    self.logger.error(
                        "Agent credential rejected/revoked (code=%s); stopping polling.",
                        exc.code,
                    )
                    raise
                consecutive_errors += 1
                delay = min(60.0, (2.0**consecutive_errors)) + random.uniform(0.0, 1.5)
                self.logger.warning(
                    "Transient API error code=%s; backing off %.1fs",
                    exc.code,
                    delay,
                )
                time.sleep(delay)
            except Exception as exc:
                consecutive_errors += 1
                delay = min(60.0, (2.0**consecutive_errors)) + random.uniform(0.0, 1.5)
                self.logger.warning(
                    "Network/loop interruption (%s); backing off %.1fs",
                    type(exc).__name__,
                    delay,
                )
                time.sleep(delay)
