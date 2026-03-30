"""Path and URL helpers for the desktop shell entrypoint."""

from __future__ import annotations

import os
import sys
from pathlib import Path


def resolve_app_root() -> Path:
    """Resolve the repository/bundle root for both dev and packaged desktop runs."""
    root_dir = Path(__file__).resolve().parent.parent.parent
    if getattr(sys, "frozen", False):
        root_dir = Path(sys._MEIPASS)  # type: ignore[attr-defined]
    return root_dir


def resolve_app_url() -> str:
    """Resolve the HTML entry URL that pywebview should load."""
    dev_server_url = os.environ.get("DEV_SERVER_URL")
    if dev_server_url:
        return dev_server_url

    root_dir = resolve_app_root()
    bundled_index = root_dir / "ui" / "dist" / "index.html"
    if bundled_index.exists():
        return bundled_index.as_uri()

    return "http://localhost:5176"


def resolve_app_icon_path() -> Path | None:
    """Return the icon asset used for the native window/taskbar icon."""
    root_dir = resolve_app_root()
    candidates = [
        root_dir / "src" / "resources" / "icon.ico",
        root_dir / "ui" / "public" / "icon.ico",
    ]
    return next((path for path in candidates if path.exists()), None)
