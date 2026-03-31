from __future__ import annotations

import json
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from src.core.env import SETTINGS_PATH, ensure_directories


class AppSettings(BaseModel):
    defaults: dict[str, Any] = Field(
        default_factory=lambda: {
            "tts": {
                "voice": "vi-VN-HoaiMyNeural",
                "speed": "1",
                "pitch": 0,
            },
            "caption": {"language": "vi-VN", "model": "small"},
            "whisper": {"model": "small"},
            "editorLayout": {"sidebarWidth": 380, "inspectorWidth": 300},
            "ui": {"language": "en"},
        }
    )

    model_config = ConfigDict(extra="ignore")


def _merge_settings_dict(raw: dict[str, Any]) -> dict[str, Any]:
    merged = AppSettings().model_dump()
    raw_defaults = raw.get("defaults", {})
    if isinstance(raw_defaults, dict):
        for key, value in raw_defaults.items():
            if isinstance(value, dict) and isinstance(
                merged["defaults"].get(key), dict
            ):
                merged["defaults"][key] = {**merged["defaults"][key], **value}
            else:
                merged["defaults"][key] = value
    return merged


def get_settings() -> dict[str, Any]:
    ensure_directories()
    try:
        with open(SETTINGS_PATH, "r", encoding="utf-8") as f:
            raw = json.load(f)
        settings = AppSettings(**_merge_settings_dict(raw))
    except FileNotFoundError:
        settings = AppSettings()
    except Exception:
        settings = AppSettings()
    return settings.model_dump()


def save_settings(payload: dict[str, Any]) -> dict[str, Any]:
    ensure_directories()
    settings = AppSettings(**_merge_settings_dict(payload))
    with open(SETTINGS_PATH, "w", encoding="utf-8") as f:
        json.dump(settings.model_dump(), f, ensure_ascii=False, indent=2)
    return {"success": True, "data": settings.model_dump()}
