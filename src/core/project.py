from __future__ import annotations

import json
import os
import re
import unicodedata
from datetime import datetime, timezone
from typing import Any, Dict, List, Literal
from uuid import uuid4

from src.core.element import Element
from src.core.env import PROJECTS_DIR, RECENT_PROJECTS_PATH

TrackKind = Literal["visual", "audio", "caption", "effect", None]
DEFAULT_TRANSITION_DURATION = 1.0
PROJECT_FILE_TYPE = "easy-video-editor"


def _slugify_name(name: str) -> str:
    normalized = (
        unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode("ascii")
    )
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", normalized).strip("-").lower()
    return slug or "du-an-moi"


def _normalize_path(path: str) -> str:
    if not path:
        return path
    return os.path.normpath(os.path.abspath(path))


def _normalize_asset_key(path: str) -> str:
    return _normalize_path(path).replace("\\", "/").lower()


def _element_track_kind(element: dict[str, Any]) -> TrackKind:
    el_type = element.get("type")
    if el_type in {"image", "video"}:
        return "visual"
    if el_type == "audio":
        return "audio"
    if el_type == "caption":
        return "caption"
    if el_type == "effect":
        return "effect"
    return None


def _normalize_transition_config(
    value: Any,
) -> dict[str, Any] | None:
    if value is None:
        return None
    if not isinstance(value, dict):
        return None
    transition_type = value.get("type")
    if (
        not isinstance(transition_type, str)
        or not transition_type
        or transition_type == "none"
    ):
        return None
    raw_duration = value.get("duration")
    duration = (
        float(raw_duration)
        if isinstance(raw_duration, (int, float)) and float(raw_duration) > 0
        else DEFAULT_TRANSITION_DURATION
    )
    return {"type": transition_type, "duration": duration}


def _normalize_element_payload(element: dict[str, Any]) -> dict[str, Any]:
    next_element = {**element}
    if "trimStart" not in next_element and "sourceStart" in next_element:
        next_element["trimStart"] = next_element.get("sourceStart")
    if "trimEnd" not in next_element and "sourceEnd" in next_element:
        next_element["trimEnd"] = next_element.get("sourceEnd")
    if "originalDuration" not in next_element and "duration" in next_element:
        next_element["originalDuration"] = next_element.get("duration")

    transition_start = _normalize_transition_config(next_element.get("transitionStart"))
    transition_end = _normalize_transition_config(next_element.get("transitionEnd"))
    legacy_transition_type = next_element.get("transitionType")
    if transition_start is None and isinstance(legacy_transition_type, str):
        if legacy_transition_type and legacy_transition_type != "none":
            raw_duration = next_element.get("transitionDuration")
            transition_start = {
                "type": legacy_transition_type,
                "duration": (
                    float(raw_duration)
                    if isinstance(raw_duration, (int, float))
                    and float(raw_duration) > 0
                    else DEFAULT_TRANSITION_DURATION
                ),
            }

    next_element["transitionStart"] = transition_start
    next_element["transitionEnd"] = transition_end
    next_element.pop("effects", None)
    next_element.pop("sourceStart", None)
    next_element.pop("sourceEnd", None)
    next_element.pop("transitionType", None)
    next_element.pop("transitionDuration", None)
    next_element.pop("track", None)
    return next_element


def _ensure_project_asset(
    assets: list[dict[str, Any]],
    assets_by_key: dict[str, dict[str, Any]],
    element: dict[str, Any],
) -> dict[str, Any]:
    path = element.get("url")
    if not isinstance(path, str) or not path.strip():
        return element
    asset_key = _normalize_asset_key(path)
    asset = assets_by_key.get(asset_key)
    if asset is None:
        duration = None
        if element.get("type") in {"audio", "video"}:
            raw_duration = element.get("originalDuration")
            if isinstance(raw_duration, (int, float)) and float(raw_duration) > 0:
                duration = float(raw_duration)
            else:
                duration = max(
                    float(element.get("end", 0)) - float(element.get("start", 0)), 0
                )
        asset = {
            "id": f"asset-{element.get('id')}",
            "kind": element.get("type"),
            "name": element.get("name") or os.path.basename(path),
            "path": path,
            "sourceKey": f"legacy:{asset_key}",
        }
        if duration and duration > 0:
            asset["duration"] = duration
        assets.append(asset)
        assets_by_key[asset_key] = asset
    element["assetId"] = asset["id"]
    element["url"] = asset["path"]
    return element


def _resolve_ai_reference_asset(
    item: dict[str, Any],
    assets_by_id: dict[str, dict[str, Any]],
    assets_by_key: dict[str, dict[str, Any]],
) -> dict[str, Any] | None:
    asset_id = item.get("assetId")
    if isinstance(asset_id, str) and asset_id:
        asset = assets_by_id.get(asset_id)
        if isinstance(asset, dict) and asset.get("kind") == "image":
            return asset
    path = item.get("path")
    if isinstance(path, str) and path.strip():
        asset = assets_by_key.get(_normalize_asset_key(path))
        if isinstance(asset, dict) and asset.get("kind") == "image":
            return asset
    return None


def _normalize_ai_reference_list(
    items: Any,
    role: str,
    assets_by_id: dict[str, dict[str, Any]],
    assets_by_key: dict[str, dict[str, Any]],
) -> list[dict[str, Any]]:
    if not isinstance(items, list):
        return []
    normalized: list[dict[str, Any]] = []
    seen_asset_ids: set[str] = set()
    for raw_item in items:
        if not isinstance(raw_item, dict):
            continue
        asset = _resolve_ai_reference_asset(raw_item, assets_by_id, assets_by_key)
        if not asset:
            continue
        asset_id = asset.get("id")
        if not isinstance(asset_id, str) or not asset_id or asset_id in seen_asset_ids:
            continue
        next_item: dict[str, Any] = {
            "assetId": asset_id,
            "path": asset.get("path"),
            "name": asset.get("name") or os.path.basename(str(asset.get("path", ""))),
            "role": role,
        }
        if role == "character":
            character_name = str(raw_item.get("characterName", "")).strip()
            if character_name:
                next_item["characterName"] = character_name
        normalized.append(next_item)
        seen_asset_ids.add(asset_id)
    return normalized


def _normalize_ai_series_references(
    config: dict[str, Any],
    assets_by_id: dict[str, dict[str, Any]],
    assets_by_key: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    raw_value = config.get("aiSeriesReferences")
    if not isinstance(raw_value, dict):
        raw_value = {}
    scene_references = _normalize_ai_reference_list(
        raw_value.get("sceneReferences"),
        "scene",
        assets_by_id,
        assets_by_key,
    )
    character_references = _normalize_ai_reference_list(
        raw_value.get("characterReferences"),
        "character",
        assets_by_id,
        assets_by_key,
    )
    return {
        "sceneReferencesEnabled": raw_value.get("sceneReferencesEnabled", False)
        is True,
        "characterReferencesEnabled": raw_value.get("characterReferencesEnabled", False)
        is True,
        "sceneReferences": scene_references,
        "characterReferences": character_references,
    }


def _normalize_timeline_state(data: Dict[str, Any]) -> Dict[str, Any]:
    config = data.get("config")
    if not isinstance(config, dict):
        config = {}

    raw_tracks = config.get("timelineTracks")
    tracks: list[dict[str, Any]] = []
    if isinstance(raw_tracks, list):
        for index, raw_track in enumerate(raw_tracks):
            if not isinstance(raw_track, dict):
                continue
            track_id = raw_track.get("id")
            kind = raw_track.get("kind")
            if not isinstance(track_id, str) or not track_id:
                track_id = f"track-{index + 1}"
            if kind not in {"visual", "audio", "caption", "effect", None}:
                kind = None
            tracks.append(
                {
                    "id": track_id,
                    "kind": kind,
                    "enabled": raw_track.get("enabled", True) is not False,
                }
            )

    raw_assets = data.get("assets")
    assets: list[dict[str, Any]] = []
    assets_by_key: dict[str, dict[str, Any]] = {}
    assets_by_id: dict[str, dict[str, Any]] = {}
    if isinstance(raw_assets, list):
        for raw_asset in raw_assets:
            if not isinstance(raw_asset, dict):
                continue
            asset_id = raw_asset.get("id")
            kind = raw_asset.get("kind")
            path = raw_asset.get("path")
            if (
                not isinstance(asset_id, str)
                or not asset_id
                or kind not in {"image", "video", "audio"}
                or not isinstance(path, str)
                or not path.strip()
            ):
                continue
            asset = {**raw_asset, "path": path.strip()}
            assets.append(asset)
            assets_by_key[_normalize_asset_key(asset["path"])] = asset
            assets_by_id[asset_id] = asset

    elements_data = data.get("elements", [])
    validated_elements: list[dict[str, Any]] = []
    kind_to_track_id: dict[str, str] = {}

    for el in elements_data:
        normalized_candidate = _normalize_element_payload(el)
        el_obj = Element(**normalized_candidate)
        element = el_obj.model_dump(exclude_none=True)
        if element.get("type") in {"image", "video", "audio"}:
            element = _ensure_project_asset(assets, assets_by_key, element)
            asset_id = element.get("assetId")
            asset_path = element.get("url")
            if isinstance(asset_id, str) and asset_id:
                asset = next(
                    (
                        item
                        for item in assets
                        if isinstance(item, dict) and item.get("id") == asset_id
                    ),
                    None,
                )
                if isinstance(asset, dict):
                    assets_by_id[asset_id] = asset
            if isinstance(asset_path, str) and asset_path.strip():
                asset = assets_by_key.get(_normalize_asset_key(asset_path))
                if isinstance(asset, dict) and isinstance(asset.get("id"), str):
                    assets_by_id[str(asset["id"])] = asset
        validated_elements.append(element)

    for element in validated_elements:
        kind = _element_track_kind(element)
        existing_track_id = element.get("trackId")

        if kind is not None:
            if isinstance(existing_track_id, str) and existing_track_id:
                matching_track = next(
                    (track for track in tracks if track["id"] == existing_track_id),
                    None,
                )
                if matching_track is None:
                    tracks.append(
                        {"id": existing_track_id, "kind": kind, "enabled": True}
                    )
                    matching_track = tracks[-1]
                elif matching_track.get("kind") in {None, kind}:
                    matching_track["kind"] = kind
                else:
                    existing_track_id = None

            if not isinstance(existing_track_id, str) or not existing_track_id:
                existing_track_id = kind_to_track_id.get(kind)
                if not existing_track_id:
                    matching_track = next(
                        (track for track in tracks if track.get("kind") == kind),
                        None,
                    )
                    if matching_track is not None:
                        existing_track_id = matching_track["id"]
                        kind_to_track_id[kind] = existing_track_id
                    else:
                        matching_track = next(
                            (
                                track
                                for track in tracks
                                if track.get("kind") is None
                                and track["id"] not in kind_to_track_id.values()
                            ),
                            None,
                        )
                        if matching_track is None:
                            existing_track_id = f"track-{len(tracks) + 1}"
                            tracks.append(
                                {"id": existing_track_id, "kind": kind, "enabled": True}
                            )
                        else:
                            matching_track["kind"] = kind
                            existing_track_id = matching_track["id"]
                        kind_to_track_id[kind] = existing_track_id

            element["trackId"] = existing_track_id
        else:
            element.pop("trackId", None)

    used_track_ids = {
        el.get("trackId") for el in validated_elements if el.get("trackId")
    }
    normalized_tracks: list[dict[str, Any]] = []
    for track in tracks:
        track_id = track["id"]
        kind = next(
            (
                _element_track_kind(el)
                for el in validated_elements
                if el.get("trackId") == track_id
            ),
            None,
        )
        normalized_tracks.append({"id": track_id, "kind": kind})
        normalized_tracks[-1]["enabled"] = track.get("enabled", True) is not False

    for track_id in used_track_ids:
        if not any(track["id"] == track_id for track in normalized_tracks):
            kind = next(
                (
                    _element_track_kind(el)
                    for el in validated_elements
                    if el.get("trackId") == track_id
                ),
                None,
            )
            normalized_tracks.append(
                {"id": str(track_id), "kind": kind, "enabled": True}
            )

    if not normalized_tracks:
        normalized_tracks.append({"id": "track-1", "kind": None, "enabled": True})
    elif normalized_tracks[-1]["kind"] is not None:
        normalized_tracks.append(
            {
                "id": f"track-{len(normalized_tracks) + 1}",
                "kind": None,
                "enabled": True,
            }
        )

    next_config = {**config, "timelineTracks": normalized_tracks}
    next_config["aiSeriesReferences"] = _normalize_ai_series_references(
        next_config,
        assets_by_id,
        assets_by_key,
    )
    return {
        **data,
        "assets": assets,
        "elements": validated_elements,
        "config": next_config,
    }


def _ensure_project_payload(data: Dict[str, Any]) -> Dict[str, Any]:
    payload = _normalize_timeline_state(data)
    payload["type"] = PROJECT_FILE_TYPE
    payload.pop("sourceVideo", None)
    payload.pop("sourceVideoPath", None)
    return payload


def _read_recent_projects() -> List[Dict[str, Any]]:
    if not os.path.exists(RECENT_PROJECTS_PATH):
        return []
    try:
        with open(RECENT_PROJECTS_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, list) else []
    except Exception:
        return []


def _write_recent_projects(items: List[Dict[str, Any]]) -> None:
    os.makedirs(os.path.dirname(RECENT_PROJECTS_PATH), exist_ok=True)
    with open(RECENT_PROJECTS_PATH, "w", encoding="utf-8") as f:
        json.dump(items, f, ensure_ascii=False, indent=2)


def save_project(path: str, data: Dict[str, Any]):
    try:
        final_data = _ensure_project_payload(data)
        parent_dir = os.path.dirname(path)
        if parent_dir:
            os.makedirs(parent_dir, exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(final_data, f, ensure_ascii=False, indent=2)
        return {"success": True, "path": path}
    except Exception as exc:
        return {"success": False, "error": str(exc)}


def load_project(path: str):
    try:
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)

        if not isinstance(data, dict):
            raise ValueError("Invalid project payload")
        if data.get("type") != PROJECT_FILE_TYPE:
            raise ValueError(
                f"Invalid project file: expected type '{PROJECT_FILE_TYPE}'"
            )

        final_data = _ensure_project_payload(data)
        return {"success": True, "data": final_data}
    except Exception as exc:
        return {"success": False, "error": str(exc)}


def _build_recent_entry(
    project_data: Dict[str, Any], project_file_path: str
) -> Dict[str, Any]:
    normalized_project_file_path = _normalize_path(project_file_path)
    normalized_project_path = _normalize_path(
        project_data.get("path") or os.path.dirname(normalized_project_file_path)
    )
    return {
        "id": project_data.get("id") or f"proj-{uuid4().hex[:10]}",
        "name": project_data.get("name") or "Dự án mới",
        "path": normalized_project_path,
        "projectFilePath": normalized_project_file_path,
        "lastOpenedAt": datetime.now(timezone.utc).isoformat(),
    }


def register_recent_project(project_data: Dict[str, Any], project_file_path: str):
    try:
        entry = _build_recent_entry(project_data, project_file_path)
        recent = _read_recent_projects()
        normalized_entry_file = _normalize_path(entry["projectFilePath"])
        normalized_entry_dir = _normalize_path(entry["path"])
        deduped = [
            item
            for item in recent
            if _normalize_path(item.get("projectFilePath", "")) != normalized_entry_file
            and _normalize_path(item.get("path", "")) != normalized_entry_dir
        ]
        deduped.insert(0, entry)
        _write_recent_projects(deduped[:20])
        return {"success": True, "data": entry}
    except Exception as exc:
        return {"success": False, "error": str(exc)}


def list_recent_projects():
    try:
        return {"success": True, "data": _read_recent_projects()}
    except Exception as exc:
        return {"success": False, "error": str(exc)}


def create_project(name: str, base_path: str, aspect_ratio: str = "9:16"):
    try:
        project_name = (name or "").strip() or "Dự án mới"
        root_path = (base_path or "").strip() or PROJECTS_DIR
        os.makedirs(root_path, exist_ok=True)

        slug = _slugify_name(project_name)
        project_dir = os.path.join(root_path, slug)
        suffix = 2
        while os.path.exists(project_dir):
            project_dir = os.path.join(root_path, f"{slug}-{suffix}")
            suffix += 1
        os.makedirs(project_dir, exist_ok=False)

        payload = {
            "id": f"proj-{uuid4().hex[:10]}",
            "name": project_name,
            "path": project_dir,
            "script": "",
            "aspectRatio": aspect_ratio or "9:16",
            "assets": [],
            "elements": [],
        }

        project_file_path = os.path.join(project_dir, "project.json")
        save_result = save_project(project_file_path, payload)
        if not save_result.get("success"):
            return save_result

        recent_result = register_recent_project(payload, project_file_path)
        recent_entry = (
            recent_result.get("data")
            if recent_result.get("success")
            else _build_recent_entry(payload, project_file_path)
        )
        return {
            "success": True,
            "data": payload,
            "projectFilePath": project_file_path,
            "recentEntry": recent_entry,
            "warning": (
                recent_result.get("error") if not recent_result.get("success") else None
            ),
        }
    except Exception as exc:
        return {"success": False, "error": str(exc)}


def load_project_from_path(path: str):
    try:
        target = path
        if os.path.isdir(target):
            target = os.path.join(target, "project.json")

        result = load_project(target)
        if not result.get("success"):
            return result

        data = result.get("data", {})
        if not isinstance(data, dict):
            return {"success": False, "error": "Invalid project payload"}
        if not data.get("path"):
            data["path"] = os.path.dirname(target)
        register_recent_project(data, target)
        return {"success": True, "data": data, "projectFilePath": target}
    except Exception as exc:
        return {"success": False, "error": str(exc)}
