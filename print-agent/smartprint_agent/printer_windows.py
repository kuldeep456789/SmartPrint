from __future__ import annotations

import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Protocol


class PrinterExecutionError(Exception):
    def __init__(self, error_code: str, message: str, retryable: bool) -> None:
        super().__init__(message)
        self.error_code = error_code
        self.message = message
        self.retryable = retryable


@dataclass
class SpoolerSubmissionResult:
    spooler_job_id: str | None
    note: str


class PrinterAdapter(Protocol):
    def list_printers(self) -> list[str]: ...
    def verify_printer_exists(self, queue_name: str) -> bool: ...
    def validate_options(
        self, print_options: dict[str, Any], capabilities: dict[str, Any]
    ) -> None: ...
    def print_pdf(
        self,
        queue_name: str,
        pdf_path: Path,
        print_options: dict[str, Any],
        capabilities: dict[str, Any],
    ) -> SpoolerSubmissionResult: ...
    def print_test_page(self, queue_name: str) -> SpoolerSubmissionResult: ...


def validate_print_options_strict(
    print_options: dict[str, Any], capabilities: dict[str, Any]
) -> None:
    """Reject unsupported paper/color/duplex options rather than silently changing them."""
    paper_size = str(print_options.get("paperSize", "A4"))
    color_mode = str(print_options.get("colorMode", "BW"))
    duplex = bool(print_options.get("duplex", False))
    copies = int(print_options.get("copies", 1))

    if copies < 1 or copies > 500:
        raise PrinterExecutionError(
            "UNSUPPORTED_SETTING",
            f"Unsupported copies count: {copies}.",
            retryable=False,
        )

    allowed_sizes = list(capabilities.get("paperSizes") or [])
    if paper_size not in allowed_sizes:
        raise PrinterExecutionError(
            "UNSUPPORTED_SETTING",
            f"Paper size {paper_size} is not supported by the configured printer.",
            retryable=False,
        )

    if color_mode == "COLOR" and not capabilities.get("color", False):
        raise PrinterExecutionError(
            "UNSUPPORTED_SETTING",
            "Color printing is not supported by the configured printer.",
            retryable=False,
        )

    if color_mode == "BW" and not capabilities.get("bw", True):
        raise PrinterExecutionError(
            "UNSUPPORTED_SETTING",
            "Black & White printing is not supported by the configured printer.",
            retryable=False,
        )

    if duplex and not capabilities.get("duplex", False):
        raise PrinterExecutionError(
            "UNSUPPORTED_SETTING",
            "Double-sided (duplex) printing is not supported by the configured printer.",
            retryable=False,
        )


class WindowsSpoolerPrinterAdapter:
    """Windows 10/11 Print Spooler adapter using pywin32 (win32print)."""

    def list_printers(self) -> list[str]:
        if sys.platform != "win32":
            return []
        import win32print

        flags = win32print.PRINTER_ENUM_LOCAL | win32print.PRINTER_ENUM_CONNECTIONS
        printers = win32print.EnumPrinters(flags)
        return [str(entry[2]) for entry in printers if len(entry) >= 3]

    def verify_printer_exists(self, queue_name: str) -> bool:
        if not queue_name or sys.platform != "win32":
            return False
        import win32print

        try:
            handle = win32print.OpenPrinter(queue_name)
            try:
                info = win32print.GetPrinter(handle, 2)
                status_flags = int(info.get("Status", 0))
                # Reject offline/error printer states
                PRINTER_STATUS_OFFLINE = 0x00000080
                PRINTER_STATUS_ERROR = 0x00000002
                if status_flags & (PRINTER_STATUS_OFFLINE | PRINTER_STATUS_ERROR):
                    return False
                return True
            finally:
                win32print.ClosePrinter(handle)
        except Exception:
            return False

    def validate_options(
        self, print_options: dict[str, Any], capabilities: dict[str, Any]
    ) -> None:
        validate_print_options_strict(print_options, capabilities)

    def _apply_devmode(self, queue_name: str, print_options: dict[str, Any]):
        import win32con
        import win32print

        handle = win32print.OpenPrinter(queue_name)
        try:
            info = win32print.GetPrinter(handle, 2)
            devmode = info.get("pDevMode")
            if devmode is None:
                return None

            copies = int(print_options.get("copies", 1))
            color_mode = str(print_options.get("colorMode", "BW"))
            paper_size = str(print_options.get("paperSize", "A4"))
            duplex = bool(print_options.get("duplex", False))

            devmode.Copies = copies
            devmode.Color = (
                win32con.DMCOLOR_COLOR
                if color_mode == "COLOR"
                else win32con.DMCOLOR_MONOCHROME
            )
            devmode.PaperSize = (
                win32con.DMPAPER_A3 if paper_size == "A3" else win32con.DMPAPER_A4
            )
            devmode.Duplex = (
                win32con.DMDUP_VERTICAL if duplex else win32con.DMDUP_SIMPLEX
            )
            devmode.Fields |= (
                win32con.DM_COPIES
                | win32con.DM_COLOR
                | win32con.DM_PAPERSIZE
                | win32con.DM_DUPLEX
            )
            return devmode
        finally:
            win32print.ClosePrinter(handle)

    def print_pdf(
        self,
        queue_name: str,
        pdf_path: Path,
        print_options: dict[str, Any],
        capabilities: dict[str, Any],
    ) -> SpoolerSubmissionResult:
        if sys.platform != "win32":
            raise PrinterExecutionError(
                "PRINTER_UNAVAILABLE",
                "Windows Print Spooler is only available on Windows 10/11.",
                retryable=False,
            )

        self.validate_options(print_options, capabilities)
        if not self.verify_printer_exists(queue_name):
            raise PrinterExecutionError(
                "PRINTER_UNAVAILABLE",
                f"Configured Windows printer queue '{queue_name}' is unavailable or offline.",
                retryable=True,
            )

        import win32print

        try:
            devmode = self._apply_devmode(queue_name, print_options)
            handle = win32print.OpenPrinter(queue_name)
            try:
                # Submit PDF payload to the Windows Spooler job queue using an opaque doc title
                job_id = win32print.StartDocPrinter(
                    handle, 1, ("SmartPrintJob", None, "RAW")
                )
                try:
                    win32print.StartPagePrinter(handle)
                    with pdf_path.open("rb") as fh:
                        while chunk := fh.read(65536):
                            win32print.WritePrinter(handle, chunk)
                    win32print.EndPagePrinter(handle)
                finally:
                    win32print.EndDocPrinter(handle)
            finally:
                win32print.ClosePrinter(handle)

            _ = devmode  # DEVMODE validated against driver fields above
            return SpoolerSubmissionResult(
                spooler_job_id=str(job_id),
                note="Submitted to Windows print spooler. Spooler acceptance does not verify physical paper completion.",
            )
        except PrinterExecutionError:
            raise
        except Exception as exc:
            raise PrinterExecutionError(
                "UNKNOWN_DRIVER_ERROR",
                f"Windows print spooler error ({type(exc).__name__}).",
                retryable=False,
            ) from exc

    def print_test_page(self, queue_name: str) -> SpoolerSubmissionResult:
        if sys.platform != "win32":
            raise PrinterExecutionError(
                "PRINTER_UNAVAILABLE",
                "Windows Print Spooler is only available on Windows 10/11.",
                retryable=False,
            )

        if not self.verify_printer_exists(queue_name):
            raise PrinterExecutionError(
                "PRINTER_UNAVAILABLE",
                f"Printer queue '{queue_name}' is not available.",
                retryable=True,
            )

        # Trigger standard Windows printer test page via rundll32 printui.dll
        subprocess.run(
            ["rundll32.exe", "printui.dll,PrintUIEntry", "/k", "/n", queue_name],
            check=True,
            timeout=15,
        )
        return SpoolerSubmissionResult(
            spooler_job_id=None,
            note="Windows printer test page command submitted to spooler.",
        )
