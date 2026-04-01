from __future__ import annotations

import json
import re
from pathlib import Path


ROOT_DIR = Path(__file__).resolve().parent.parent.parent
PYPROJECT_PATH = ROOT_DIR / "pyproject.toml"
BUILD_METADATA_PATH = ROOT_DIR / "dist" / "build-metadata.json"
APP_NAME = "Easy Video Studio"
APP_SLUG = "EasyVideoStudio"


def get_app_version(default: str = "0.1.0") -> str:
    if BUILD_METADATA_PATH.exists():
        try:
            payload = json.loads(BUILD_METADATA_PATH.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            payload = None
        if isinstance(payload, dict):
            version = payload.get("version")
            if isinstance(version, str) and version.strip():
                return version.strip()

    try:
        content = PYPROJECT_PATH.read_text(encoding="utf-8")
    except OSError:
        return default

    match = re.search(r'(?m)^\s*version\s*=\s*"([^"]+)"\s*$', content)
    if not match:
        return default
    return match.group(1).strip() or default
