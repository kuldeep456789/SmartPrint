from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from pypdf import PdfReader
from pypdf.errors import PdfReadError


class PdfValidationError(Exception):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


@dataclass
class ValidatedPdfInfo:
    page_count: int
    size_bytes: int


def validate_local_pdf(file_path: Path, max_size_bytes: int) -> ValidatedPdfInfo:
    if not file_path.exists() or not file_path.is_file():
        raise PdfValidationError("INVALID_PDF", "Downloaded PDF file is missing.")

    size_bytes = file_path.stat().st_size
    if size_bytes <= 0:
        raise PdfValidationError("INVALID_PDF", "Downloaded PDF file is empty.")

    if size_bytes > max_size_bytes:
        raise PdfValidationError(
            "INVALID_PDF",
            f"Downloaded PDF exceeds maximum size limit ({max_size_bytes} bytes).",
        )

    with file_path.open("rb") as fh:
        header = fh.read(1024)
    if b"%PDF-" not in header:
        raise PdfValidationError("INVALID_PDF", "Missing %PDF- header signature.")

    try:
        reader = PdfReader(str(file_path), strict=False)
        if reader.is_encrypted:
            raise PdfValidationError(
                "INVALID_PDF",
                "Encrypted or password-protected PDFs cannot be printed.",
            )
        page_count = len(reader.pages)
        if page_count < 1:
            raise PdfValidationError("INVALID_PDF", "PDF contains 0 printable pages.")
        return ValidatedPdfInfo(page_count=page_count, size_bytes=size_bytes)
    except PdfValidationError:
        raise
    except (PdfReadError, Exception) as exc:
        raise PdfValidationError(
            "INVALID_PDF",
            f"Unreadable or corrupted PDF ({type(exc).__name__}).",
        ) from exc
