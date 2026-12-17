from pathlib import Path
from pypdf import PdfWriter
import pytest

from smartprint_agent.pdf_validator import PdfValidationError, validate_local_pdf


def _make_pdf_bytes(pages: int = 2, password: str | None = None) -> bytes:
    import io

    writer = PdfWriter()
    for _ in range(pages):
        writer.add_blank_page(width=595, height=842)
    if password:
        writer.encrypt(password)
    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue()


def test_valid_pdf_returns_page_count(tmp_path: Path) -> None:
    pdf_path = tmp_path / "valid.pdf"
    pdf_path.write_bytes(_make_pdf_bytes(pages=3))

    info = validate_local_pdf(pdf_path, max_size_bytes=5_000_000)
    assert info.page_count == 3
    assert info.size_bytes > 0


def test_rejects_encrypted_corrupt_and_oversized_pdfs(tmp_path: Path) -> None:
    enc_path = tmp_path / "encrypted.pdf"
    enc_path.write_bytes(_make_pdf_bytes(pages=1, password="secret"))
    with pytest.raises(PdfValidationError):
        validate_local_pdf(enc_path, max_size_bytes=5_000_000)

    bad_path = tmp_path / "bad.pdf"
    bad_path.write_bytes(b"NOT_A_PDF_CONTENT")
    with pytest.raises(PdfValidationError):
        validate_local_pdf(bad_path, max_size_bytes=5_000_000)

    small_limit_path = tmp_path / "oversized.pdf"
    small_limit_path.write_bytes(_make_pdf_bytes(pages=1))
    with pytest.raises(PdfValidationError):
        validate_local_pdf(small_limit_path, max_size_bytes=10)
