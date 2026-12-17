from __future__ import annotations

import json
import os
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any


def default_data_dir() -> Path:
    local_app_data = os.environ.get("LOCALAPPDATA")
    if local_app_data:
        return Path(local_app_data) / "SmartPrintAgent"
    return Path.home() / ".smartprint-agent"


@dataclass
class AgentConfig:
    api_base_url: str
    agent_id: str
    shop_id: str
    printer_id: str
    selected_printer_queue: str = ""
    capabilities: dict[str, Any] = field(
        default_factory=lambda: {
            "bw": True,
            "color": False,
            "duplex": False,
            "paperSizes": ["A4"],
        }
    )
    poll_interval_seconds: float = 4.0
    heartbeat_interval_seconds: float = 20.0
    max_download_bytes: int = 50 * 1024 * 1024

    @classmethod
    def load(cls, config_path: Path | None = None) -> AgentConfig:
        path = config_path or (default_data_dir() / "config.json")
        raw = json.loads(path.read_text(encoding="utf-8"))
        return cls(**raw)

    def save(self, config_path: Path | None = None) -> Path:
        path = config_path or (default_data_dir() / "config.json")
        path.parent.mkdir(parents=True, exist_ok=True)
        # Never store credentials or pairing codes in config.json
        payload = asdict(self)
        tmp = path.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        os.replace(tmp, path)
        return path
