from __future__ import annotations

import getpass
import logging
import os
import re
import subprocess
import sys
import uuid
from pathlib import Path

from .config import default_data_dir

_REDACT_PATTERNS = [
    re.compile(r"(Bearer\s+)[A-Za-z0-9\-._~+/]+=*", re.IGNORECASE),
    re.compile(r"(token=)[^&\s]+", re.IGNORECASE),
    re.compile(r"(pairingCode=)[^\s&]+", re.IGNORECASE),
]


def sanitize_log_text(message: str) -> str:
    sanitized = message
    for pat in _REDACT_PATTERNS:
        sanitized = pat.sub(r"\1[REDACTED]", sanitized)
    return sanitized


class SanitizedFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        formatted = super().format(record)
        return sanitize_log_text(formatted)


def configure_sanitized_logging(level: int = logging.INFO) -> logging.Logger:
    logger = logging.getLogger("smartprint_agent")
    logger.setLevel(level)
    if not logger.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(
            SanitizedFormatter("%(asctime)s [%(levelname)s] %(name)s: %(message)s")
        )
        logger.addHandler(handler)
    return logger


def ensure_restricted_temp_dir(base_dir: Path | None = None) -> Path:
    temp_dir = (base_dir or default_data_dir()) / "tmp"
    temp_dir.mkdir(parents=True, exist_ok=True)
    if sys.platform == "win32":
        username = os.environ.get("USERNAME") or getpass.getuser()
        # Restrict ACLs to current user & SYSTEM without inheriting broad permissions
        subprocess.run(
            [
                "icacls",
                str(temp_dir),
                "/inheritance:r",
                "/grant:r",
                f"{username}:(OI)(CI)F",
                "SYSTEM:(OI)(CI)F",
            ],
            check=False,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    else:
        os.chmod(temp_dir, 0o700)
    return temp_dir


def generate_temp_pdf_path(temp_dir: Path) -> Path:
    # Always generate an opaque UUID filename; never trust customer filenames
    return temp_dir / f"job_{uuid.uuid4().hex}.pdf"


def cleanup_temp_file(file_path: Path | None) -> None:
    if not file_path:
        return
    try:
        if file_path.exists():
            file_path.unlink()
    except OSError:
        pass


def cleanup_stale_temp_files(temp_dir: Path) -> int:
    removed = 0
    if not temp_dir.exists():
        return 0
    for item in temp_dir.glob("*.pdf"):
        try:
            item.unlink()
            removed += 1
        except OSError:
            pass
    return removed
