import sys
from pathlib import Path
import pytest

from smartprint_agent.credentials import WindowsDpapiCredentialStore
from smartprint_agent.security import (
    cleanup_stale_temp_files,
    generate_temp_pdf_path,
    sanitize_log_text,
)


@pytest.mark.skipif(sys.platform != "win32", reason="DPAPI test runs on Windows")
def test_dpapi_credential_roundtrip(tmp_path: Path) -> None:
    cred_file = tmp_path / "credential.dpapi"
    store = WindowsDpapiCredentialStore(cred_file)
    secret = "opaque-device-credential-secret-12345"

    store.save_credential(secret)
    raw_bytes = cred_file.read_bytes()
    assert b"opaque-device-credential-secret" not in raw_bytes
    assert store.load_credential() == secret

    store.delete_credential()
    assert store.load_credential() is None


def test_log_sanitization_strips_tokens_and_urls() -> None:
    raw = "Authorization: Bearer superSecretToken123 GET /download?token=signedAbc999"
    clean = sanitize_log_text(raw)
    assert "superSecretToken123" not in clean
    assert "signedAbc999" not in clean
    assert "[REDACTED]" in clean


def test_temp_pdf_generation_and_stale_cleanup(tmp_path: Path) -> None:
    p1 = generate_temp_pdf_path(tmp_path)
    p2 = generate_temp_pdf_path(tmp_path)
    assert p1 != p2
    assert p1.parent == tmp_path
    assert p1.suffix == ".pdf"

    p1.write_bytes(b"%PDF-1.4\n")
    p2.write_bytes(b"%PDF-1.4\n")
    removed = cleanup_stale_temp_files(tmp_path)
    assert removed == 2
    assert not p1.exists()
    assert not p2.exists()
