from __future__ import annotations

import json
import os
from dataclasses import asdict, dataclass
from pathlib import Path

from .config import default_data_dir


@dataclass
class ActiveJobAttemptState:
    job_id: str
    attempt_id: str
    spooler_submitted: bool = False
    temp_pdf_path: str | None = None


class LocalAttemptStateStore:
    """Persists minimal state for crash recovery without reprinting spooler-submitted jobs."""

    def __init__(self, path: Path | None = None) -> None:
        self.path = path or (default_data_dir() / "active_attempt.json")

    def save(self, state: ActiveJobAttemptState) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.path.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(asdict(state), indent=2), encoding="utf-8")
        os.replace(tmp, self.path)

    def load(self) -> ActiveJobAttemptState | None:
        if not self.path.exists():
            return None
        try:
            raw = json.loads(self.path.read_text(encoding="utf-8"))
            return ActiveJobAttemptState(**raw)
        except Exception:
            return None

    def clear(self) -> None:
        if self.path.exists():
            self.path.unlink()
