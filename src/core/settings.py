from __future__ import annotations

import json
from copy import deepcopy
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from src.core.env import SETTINGS_PATH, ensure_directories


class ProviderConfig(BaseModel):
    id: str
    name: str
    type: str
    models: list[str] = Field(default_factory=list)
    apiKeys: str = ""
    endpoint: str = ""


class FeatureTarget(BaseModel):
    providerId: str = ""
    model: str = ""


class AppSettings(BaseModel):
    providers: list[ProviderConfig] = Field(default_factory=list)
    featureConfig: dict[str, FeatureTarget] = Field(
        default_factory=lambda: {
            "imageSummary": FeatureTarget(),
            "imageGeneration": FeatureTarget(),
            "captionRewrite": FeatureTarget(),
        }
    )
    defaults: dict[str, Any] = Field(
        default_factory=lambda: {
            "tts": {
                "voice": "vi-VN-HoaiMyNeural",
                "speed": "1",
                "pitch": 0,
            },
            "caption": {"language": "vi-VN", "model": "small"},
            "whisper": {"model": "small"},
            "imageSearch": {
                "targetDuration": 30,
                "desiredImageCountEnabled": False,
                "desiredImageCountMin": 3,
                "desiredImageCountMax": 8,
                "imageParallelism": 2,
            },
            "editorLayout": {"sidebarWidth": 380, "inspectorWidth": 300},
            "ui": {"language": "en"},
        }
    )

    model_config = ConfigDict(extra="ignore")


def _merge_settings_dict(raw: dict[str, Any]) -> dict[str, Any]:
    merged = AppSettings().model_dump()
    merged["providers"] = raw.get("providers", merged["providers"])
    raw_defaults = raw.get("defaults", {})
    if isinstance(raw_defaults, dict):
        for key, value in raw_defaults.items():
            if isinstance(value, dict) and isinstance(
                merged["defaults"].get(key), dict
            ):
                merged["defaults"][key] = {**merged["defaults"][key], **value}
            else:
                merged["defaults"][key] = value
    merged_feature_config = merged["featureConfig"]
    raw_feature_config = raw.get("featureConfig", {})
    if isinstance(raw_feature_config, dict):
        legacy_image = raw_feature_config.get("imageSearch")
        if isinstance(legacy_image, dict):
            if not isinstance(raw_feature_config.get("imageSummary"), dict):
                raw_feature_config["imageSummary"] = legacy_image
            if not isinstance(raw_feature_config.get("imageGeneration"), dict):
                raw_feature_config["imageGeneration"] = legacy_image
    for key, value in raw_feature_config.items():
        if isinstance(value, dict):
            merged_feature_config[key] = {
                **merged_feature_config.get(key, {}),
                **value,
            }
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


def resolve_feature_provider(feature_name: str) -> dict[str, Any]:
    settings = get_settings()
    feature_config = settings["featureConfig"].get(feature_name, {})
    provider_id = feature_config.get("providerId", "")
    model = feature_config.get("model", "")

    provider = next(
        (item for item in settings["providers"] if item["id"] == provider_id),
        None,
    )
    if not provider:
        raise ValueError(f"No provider configured for feature '{feature_name}'")
    if not model:
        raise ValueError(f"No model configured for feature '{feature_name}'")

    resolved = deepcopy(provider)
    resolved["model"] = model
    return resolved
