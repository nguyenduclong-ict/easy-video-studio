from __future__ import annotations

import base64
import json
import os
import shutil
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Literal
from uuid import uuid4

from src.core.env import LIBRARY_ASSETS_DIR, LIBRARY_DB_PATH, ensure_directories

LibraryKind = Literal["image", "video", "audio"]

IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"}
VIDEO_EXTS = {".mp4", ".mov", ".mkv", ".avi", ".webm", ".m4v"}
AUDIO_EXTS = {".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg"}


def _kind_dir(kind: LibraryKind) -> str:
    return os.path.join(LIBRARY_ASSETS_DIR, kind)


def _project_kind_dir(project_path: str, kind: LibraryKind) -> str:
    folder = {"image": "images", "video": "video", "audio": "audio"}[kind]
    return os.path.join(project_path, "assets", folder)


def _normalize_source_key(path: str) -> str:
    return os.path.normpath(os.path.abspath(path)).replace("\\", "/").lower()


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
            from moviepy import AudioFileClip

            clip = AudioFileClip(path)
            try:
                return float(clip.duration or 0.0)
            finally:
                clip.close()
        if kind == "video":
            from moviepy import VideoFileClip

            clip = VideoFileClip(path)
            try:
                return float(clip.duration or 0.0)
            finally:
                clip.close()
    except Exception:
        return None
    return None


def _infer_kind_from_path(path: str) -> LibraryKind | None:
    suffix = Path(path).suffix.lower()
    if suffix in IMAGE_EXTS:
        return "image"
    if suffix in VIDEO_EXTS:
        return "video"
    if suffix in AUDIO_EXTS:
        return "audio"
    return None


def _find_project_asset(
    project_data: dict[str, Any],
    *,
    asset_id: str | None = None,
    source_key: str | None = None,
) -> dict[str, Any] | None:
    assets = project_data.get("assets")
    if not isinstance(assets, list):
        return None
    for asset in assets:
        if not isinstance(asset, dict):
            continue
        if asset_id and asset.get("id") == asset_id:
            return asset
        if source_key and asset.get("sourceKey") == source_key:
            return asset
    return None


def _build_project_asset(
    kind: LibraryKind,
    path: str,
    *,
    name: str | None = None,
    source_key: str | None = None,
) -> dict[str, Any]:
    asset: dict[str, Any] = {
        "id": f"asset-{uuid4().hex[:10]}",
        "kind": kind,
        "name": name or os.path.basename(path),
        "path": path,
        "createdAt": datetime.now(timezone.utc).isoformat(),
    }
    if source_key:
        asset["sourceKey"] = source_key
    duration = _duration_for_media(kind, path)
    if duration and duration > 0:
        asset["duration"] = duration
    return asset


def _ensure_project_path(project_data: dict[str, Any]) -> str | None:
    project_path = project_data.get("path")
    if not isinstance(project_path, str) or not project_path.strip():
        return None
    return project_path


def ensure_project_asset_from_path(
    project_data: dict[str, Any],
    source_path: str,
    *,
    source_key: str | None = None,
    name: str | None = None,
    kind: LibraryKind | None = None,
) -> dict[str, Any]:
    project_path = _ensure_project_path(project_data)
    if not project_path:
        return {"success": False, "error": "Project path is empty"}
    if not isinstance(source_path, str) or not source_path.strip():
        return {"success": False, "error": "Source path is empty"}

    normalized_source = os.path.abspath(source_path)
    if not os.path.isfile(normalized_source):
        return {"success": False, "error": "Source file not found"}

    resolved_kind = kind or _infer_kind_from_path(normalized_source)
    if resolved_kind not in {"image", "video", "audio"}:
        return {"success": False, "error": "Unsupported asset kind"}

    effective_source_key = (
        source_key or f"file:{_normalize_source_key(normalized_source)}"
    )
    existing = _find_project_asset(project_data, source_key=effective_source_key)
    if existing is not None:
        return {"success": True, "data": existing, "reused": True}

    target_dir = _project_kind_dir(project_path, resolved_kind)
    copied_path = _copy_with_unique_name(normalized_source, target_dir)
    asset = _build_project_asset(
        resolved_kind,
        copied_path,
        name=name or os.path.basename(copied_path),
        source_key=effective_source_key,
    )
    return {"success": True, "data": asset, "reused": False}


def get_library_assets() -> dict[str, Any]:
    return {"success": True, "data": _read_library_items()}


def get_media_duration(path: str) -> dict[str, Any]:
    normalized_path = os.path.abspath(path)
    if not os.path.isfile(normalized_path):
        return {"success": False, "error": "Media file not found"}

    kind = _infer_kind_from_path(normalized_path)
    if kind not in {"audio", "video"}:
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

    for raw_path in paths:
        if not isinstance(raw_path, str) or not raw_path.strip():
            continue
        source_path = os.path.abspath(raw_path)
        if not os.path.isfile(source_path):
            continue
        inferred_kind = _infer_kind_from_path(source_path)
        if inferred_kind not in {"image", "video", "audio"}:
            continue
        target_dir = _kind_dir(inferred_kind)
        copied_path = _copy_with_unique_name(source_path, target_dir)
        item: dict[str, Any] = {
            "id": f"lib-{uuid4().hex[:10]}",
            "kind": inferred_kind,
            "name": os.path.basename(copied_path),
            "path": copied_path,
            "createdAt": datetime.now(timezone.utc).isoformat(),
        }
        duration = _duration_for_media(inferred_kind, copied_path)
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
        inferred_kind = _infer_kind_from_path(filename)
        if inferred_kind not in {"image", "video", "audio"}:
            continue

        target_dir = _kind_dir(inferred_kind)
        written_path = _write_bytes_with_unique_name(filename, content, target_dir)
        item: dict[str, Any] = {
            "id": f"lib-{uuid4().hex[:10]}",
            "kind": inferred_kind,
            "name": os.path.basename(written_path),
            "path": written_path,
            "createdAt": datetime.now(timezone.utc).isoformat(),
        }
        duration = _duration_for_media(inferred_kind, written_path)
        if duration and duration > 0:
            item["duration"] = duration
        items.append(item)
        imported.append(item)

    _write_library_items(items)
    return {"success": True, "data": imported}


def add_project_assets(
    paths: list[str], project_data: dict[str, Any]
) -> dict[str, Any]:
    imported: list[dict[str, Any]] = []
    for raw_path in paths:
        result = ensure_project_asset_from_path(project_data, raw_path)
        if not result.get("success"):
            return result
        asset = result.get("data")
        if isinstance(asset, dict):
            imported.append(asset)
    return {"success": True, "data": imported}


def add_project_uploads(
    uploads: list[dict[str, Any]], project_data: dict[str, Any]
) -> dict[str, Any]:
    project_path = _ensure_project_path(project_data)
    if not project_path:
        return {"success": False, "error": "Project path is empty"}

    imported: list[dict[str, Any]] = []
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

        inferred_kind = _infer_kind_from_path(filename)
        if inferred_kind not in {"image", "video", "audio"}:
            continue

        source_key = f"upload:{filename}:{len(content)}"
        existing = _find_project_asset(project_data, source_key=source_key)
        if existing is not None:
            imported.append(existing)
            continue

        target_dir = _project_kind_dir(project_path, inferred_kind)
        written_path = _write_bytes_with_unique_name(filename, content, target_dir)
        asset = _build_project_asset(
            inferred_kind,
            written_path,
            name=os.path.basename(written_path),
            source_key=source_key,
        )
        imported.append(asset)

    return {"success": True, "data": imported}


def import_library_asset_to_project(
    asset_id: str, project_data: dict[str, Any]
) -> dict[str, Any]:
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

    return ensure_project_asset_from_path(
        project_data,
        source_path,
        source_key=f"library:{asset_id}",
        name=asset.get("name") if isinstance(asset.get("name"), str) else None,
        kind=kind,
    )


def remove_project_asset(asset_id: str, project_data: dict[str, Any]) -> dict[str, Any]:
    assets = project_data.get("assets")
    if not isinstance(assets, list):
        return {"success": False, "error": "Project assets missing"}
    asset = next(
        (
            item
            for item in assets
            if isinstance(item, dict) and item.get("id") == asset_id
        ),
        None,
    )
    if asset is None:
        return {"success": False, "error": "Project asset not found"}

    usage_count = 0
    for element in project_data.get("elements", []):
        if not isinstance(element, dict):
            continue
        if element.get("assetId") == asset_id:
            usage_count += 1
            continue
        if element.get("url") == asset.get("path"):
            usage_count += 1
    config = project_data.get("config")
    if isinstance(config, dict):
        ai_series_references = config.get("aiSeriesReferences")
        if isinstance(ai_series_references, dict):
            for key in ("sceneReferences", "characterReferences"):
                reference_items = ai_series_references.get(key)
                if not isinstance(reference_items, list):
                    continue
                for item in reference_items:
                    if not isinstance(item, dict):
                        continue
                    if item.get("assetId") == asset_id or item.get("path") == asset.get(
                        "path"
                    ):
                        usage_count += 1
    if usage_count > 0:
        return {
            "success": False,
            "error": f"Asset is still used by {usage_count} element(s)",
            "usageCount": usage_count,
        }

    deleted_file = False
    asset_path = asset.get("path")
    if isinstance(asset_path, str) and os.path.isfile(asset_path):
        try:
            os.remove(asset_path)
            deleted_file = True
        except Exception:
            deleted_file = False

    return {"success": True, "deletedFile": deleted_file}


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


def rename_library_asset(asset_id: str, new_name: str) -> dict[str, Any]:
    normalized_name = new_name.strip()
    if not normalized_name:
        return {"success": False, "error": "Asset name is empty"}

    items = _read_library_items()
    target = next((item for item in items if item.get("id") == asset_id), None)
    if not isinstance(target, dict):
        return {"success": False, "error": "Library asset not found"}

    target["name"] = normalized_name
    _write_library_items(items)
    return {"success": True, "data": target}
