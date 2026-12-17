from __future__ import annotations

import ctypes
import ctypes.wintypes
import os
import sys
from pathlib import Path
from typing import Protocol

from .config import default_data_dir


class CredentialStore(Protocol):
    def save_credential(self, secret: str) -> None: ...
    def load_credential(self) -> str | None: ...
    def delete_credential(self) -> None: ...


class _DataBlob(ctypes.Structure):
    _fields_ = [
        ("cbData", ctypes.wintypes.DWORD),
        ("pbData", ctypes.POINTER(ctypes.c_ubyte)),
    ]


def _dpapi_protect(plaintext: bytes) -> bytes:
    if sys.platform != "win32":
        raise RuntimeError("Windows DPAPI is only available on Windows.")

    crypt32 = ctypes.windll.crypt32
    kernel32 = ctypes.windll.kernel32

    in_buf = (ctypes.c_ubyte * len(plaintext)).from_buffer_copy(plaintext)
    in_blob = _DataBlob(len(plaintext), in_buf)
    out_blob = _DataBlob()

    CRYPTPROTECT_UI_FORBIDDEN = 0x1
    ok = crypt32.CryptProtectData(
        ctypes.byref(in_blob),
        "SmartPrintAgentCredential",
        None,
        None,
        None,
        CRYPTPROTECT_UI_FORBIDDEN,
        ctypes.byref(out_blob),
    )
    if not ok:
        raise ctypes.WinError()

    try:
        return ctypes.string_at(out_blob.pbData, out_blob.cbData)
    finally:
        kernel32.LocalFree(out_blob.pbData)


def _dpapi_unprotect(ciphertext: bytes) -> bytes:
    if sys.platform != "win32":
        raise RuntimeError("Windows DPAPI is only available on Windows.")

    crypt32 = ctypes.windll.crypt32
    kernel32 = ctypes.windll.kernel32

    in_buf = (ctypes.c_ubyte * len(ciphertext)).from_buffer_copy(ciphertext)
    in_blob = _DataBlob(len(ciphertext), in_buf)
    out_blob = _DataBlob()

    CRYPTPROTECT_UI_FORBIDDEN = 0x1
    ok = crypt32.CryptUnprotectData(
        ctypes.byref(in_blob),
        None,
        None,
        None,
        None,
        CRYPTPROTECT_UI_FORBIDDEN,
        ctypes.byref(out_blob),
    )
    if not ok:
        raise ctypes.WinError()

    try:
        return ctypes.string_at(out_blob.pbData, out_blob.cbData)
    finally:
        kernel32.LocalFree(out_blob.pbData)


class WindowsDpapiCredentialStore:
    """Stores the agent credential encrypted via Windows DPAPI (never plaintext)."""

    def __init__(self, path: Path | None = None) -> None:
        self.path = path or (default_data_dir() / "credential.dpapi")

    def save_credential(self, secret: str) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        encrypted = _dpapi_protect(secret.encode("utf-8"))
        tmp = self.path.with_suffix(".dpapi.tmp")
        tmp.write_bytes(encrypted)
        os.replace(tmp, self.path)

    def load_credential(self) -> str | None:
        if not self.path.exists():
            return None
        encrypted = self.path.read_bytes()
        plaintext = _dpapi_unprotect(encrypted)
        return plaintext.decode("utf-8")

    def delete_credential(self) -> None:
        if self.path.exists():
            self.path.unlink()
