from __future__ import annotations

import base64
import json
import os
import shutil
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Literal
from uuid import uuid4

from moviepy import AudioFileClip, VideoFileClip

from src.core.env import LIBRARY_ASSETS_DIR, LIBRARY_DB_PATH, ensure_directories

LibraryKind = Literal["image", "video", "audio"]


def _kind_dir(kind: LibraryKind) -> str:
    return os.path.join(LIBRARY_ASSETS_DIR, kind)


def _read_library_items() -> list[dict[str, Any]]:
    ensure_directories()
    try:
        with open(LIBRARY_DB_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, list) else []
    except FileNotFoundError:
        return []
    except Exception:
        return []


def _write_library_items(items: list[dict[str, Any]]) -> None:
    ensure_directories()
    with open(LIBRARY_DB_PATH, "w", encoding="utf-8") as f:
        json.dump(items, f, ensure_ascii=False, indent=2)


def _copy_with_unique_name(source_path: str, target_dir: str) -> str:
    os.makedirs(target_dir, exist_ok=True)
    source = Path(source_path)
    stem = source.stem
    suffix = source.suffix
    candidate = Path(target_dir) / f"{stem}{suffix}"
    counter = 2
    while candidate.exists():
        candidate = Path(target_dir) / f"{stem}-{counter}{suffix}"
        counter += 1
    shutil.copy2(source_path, candidate)
    return str(candidate)


def _write_bytes_with_unique_name(
    filename: str, content: bytes, target_dir: str
) -> str:
    os.makedirs(target_dir, exist_ok=True)
    source = Path(filename)
    stem = source.stem or "asset"
    suffix = source.suffix
    candidate = Path(target_dir) / f"{stem}{suffix}"
    counter = 2
    while candidate.exists():
        candidate = Path(target_dir) / f"{stem}-{counter}{suffix}"
        counter += 1
    candidate.write_bytes(content)
    return str(candidate)


def _duration_for_media(kind: LibraryKind, path: str) -> float | None:
    try:
        if kind == "audio":
            clip = AudioFileClip(path)
            try:
                return float(clip.duration or 0.0)
            finally:
                clip.close()
        if kind == "video":
            clip = VideoFileClip(path)
            try:
                return float(clip.duration or 0.0)
            finally:
                clip.close()
    except Exception:
        return None
    return None


def get_library_assets() -> dict[str, Any]:
    return {"success": True, "data": _read_library_items()}


def get_media_duration(path: str) -> dict[str, Any]:
    normalized_path = os.path.abspath(path)
    if not os.path.isfile(normalized_path):
        return {"success": False, "error": "Media file not found"}

    suffix = Path(normalized_path).suffix.lower()
    kind: LibraryKind | None = None
    if suffix in {".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg"}:
        kind = "audio"
    elif suffix in {".mp4", ".mov", ".mkv", ".avi", ".webm", ".m4v"}:
        kind = "video"

    if kind is None:
        return {"success": False, "error": "Unsupported media type for duration"}

    duration = _duration_for_media(kind, normalized_path)
    if duration is None or duration <= 0:
        return {"success": False, "error": "Could not determine media duration"}
    return {"success": True, "duration": duration}


def add_library_assets(kind: LibraryKind, paths: list[str]) -> dict[str, Any]:
    if kind not in {"image", "video", "audio"}:
        return {"success": False, "error": f"Unsupported library kind: {kind}"}

    items = _read_library_items()
    imported: list[dict[str, Any]] = []
    target_dir = _kind_dir(kind)

    for raw_path in paths:
        if not isinstance(raw_path, str) or not raw_path.strip():
            continue
        source_path = os.path.abspath(raw_path)
        if not os.path.isfile(source_path):
            continue
        copied_path = _copy_with_unique_name(source_path, target_dir)
        item: dict[str, Any] = {
            "id": f"lib-{uuid4().hex[:10]}",
            "kind": kind,
            "name": os.path.basename(copied_path),
            "path": copied_path,
            "createdAt": datetime.now(timezone.utc).isoformat(),
        }
        duration = _duration_for_media(kind, copied_path)
        if duration and duration > 0:
            item["duration"] = duration
        items.append(item)
        imported.append(item)

    _write_library_items(items)
    return {"success": True, "data": imported}


def add_library_uploads(
    kind: LibraryKind, uploads: list[dict[str, Any]]
) -> dict[str, Any]:
    if kind not in {"image", "video", "audio"}:
        return {"success": False, "error": f"Unsupported library kind: {kind}"}

    items = _read_library_items()
    imported: list[dict[str, Any]] = []
    target_dir = _kind_dir(kind)

    for upload in uploads:
        if not isinstance(upload, dict):
            continue
        filename = upload.get("name")
        content_base64 = upload.get("contentBase64")
        if not isinstance(filename, str) or not filename.strip():
            continue
        if not isinstance(content_base64, str) or not content_base64.strip():
            continue
        try:
            content = base64.b64decode(content_base64)
        except Exception:
            continue
        if not content:
            continue

        written_path = _write_bytes_with_unique_name(filename, content, target_dir)
        item: dict[str, Any] = {
            "id": f"lib-{uuid4().hex[:10]}",
            "kind": kind,
            "name": os.path.basename(written_path),
            "path": written_path,
            "createdAt": datetime.now(timezone.utc).isoformat(),
        }
        duration = _duration_for_media(kind, written_path)
        if duration and duration > 0:
            item["duration"] = duration
        items.append(item)
        imported.append(item)

    _write_library_items(items)
    return {"success": True, "data": imported}


def import_library_asset_to_project(
    asset_id: str, project_data: dict[str, Any]
) -> dict[str, Any]:
    project_path = project_data.get("path")
    if not isinstance(project_path, str) or not project_path.strip():
        return {"success": False, "error": "Project path is empty"}

    items = _read_library_items()
    asset = next((item for item in items if item.get("id") == asset_id), None)
    if not isinstance(asset, dict):
        return {"success": False, "error": "Library asset not found"}

    kind = asset.get("kind")
    source_path = asset.get("path")
    if kind not in {"image", "video", "audio"}:
        return {"success": False, "error": "Unsupported library asset"}
    if not isinstance(source_path, str) or not os.path.isfile(source_path):
        return {"success": False, "error": "Library asset file not found"}

    asset_dir_map = {
        "image": "images",
        "video": "video",
        "audio": "audio",
    }
    target_dir = os.path.join(project_path, "assets", asset_dir_map[kind])
    copied_path = _copy_with_unique_name(source_path, target_dir)

    element: dict[str, Any] = {
        "type": kind,
        "name": os.path.basename(copied_path),
        "url": copied_path,
    }

    duration = _duration_for_media(kind, copied_path)
    if duration and duration > 0:
        element["duration"] = duration
        if kind in {"audio", "video"}:
            element["originalDuration"] = duration
            element["trimStart"] = 0.0
            element["trimEnd"] = duration

    if kind == "audio":
        element["volume"] = 100.0

    return {"success": True, "data": element}


def remove_library_asset(asset_id: str) -> dict[str, Any]:
    items = _read_library_items()
    target = next((item for item in items if item.get("id") == asset_id), None)
    if not isinstance(target, dict):
        return {"success": False, "error": "Library asset not found"}

    asset_path = target.get("path")
    remaining = [item for item in items if item.get("id") != asset_id]
    _write_library_items(remaining)

    deleted_file = False
    if isinstance(asset_path, str) and os.path.isfile(asset_path):
        try:
            os.remove(asset_path)
            deleted_file = True
        except Exception:
            deleted_file = False

    return {"success": True, "deletedFile": deleted_file}
