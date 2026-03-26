from __future__ import annotations

import mimetypes
import os
import re
import urllib.parse
from pathlib import Path
from typing import Any
from urllib import error, request

from src.api.providers import create_provider
from src.core import library
from src.core.env import PROJECTS_DIR
from src.core.settings import resolve_feature_provider


MAX_IMAGE_BYTES = 20 * 1024 * 1024
MAX_AUDIO_BYTES = 50 * 1024 * 1024

SUGGESTION_SCHEMA = {
    "type": "object",
    "properties": {
        "items": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "title": {"type": "string"},
                    "url": {"type": "string"},
                    "thumbnailUrl": {"type": "string"},
                    "sourceName": {"type": "string"},
                    "sourcePageUrl": {"type": "string"},
                    "license": {"type": "string"},
                    "reason": {"type": "string"},
                    "duration": {"type": "number"},
                    "width": {"type": "number"},
                    "height": {"type": "number"},
                    "suggestedStart": {"type": "number"},
                    "suggestedEnd": {"type": "number"},
                },
                "required": [
                    "title",
                    "url",
                    "reason",
                    "suggestedStart",
                    "suggestedEnd",
                ],
            },
        }
    },
    "required": ["items"],
}


def _build_prompt(kind: str, script: str, target_duration: int) -> tuple[str, str]:
    system_prompt = (
        "You are an assistant that curates media assets for short-form videos. "
        "Return only valid JSON that matches the provided schema. "
        "Use real, directly downloadable media URLs. Do not invent placeholders, "
        "fake domains, or landing page links. Use absolute http/https URLs only."
    )
    user_prompt = (
        f"Task: suggest {kind} assets for a short-form video.\n"
        f"Video target duration: {target_duration} seconds.\n"
        f"Script:\n{script}\n\n"
        "Return 5 suggestions. Each suggestion must include a concise title, a direct URL, "
        "a brief reason, and start/end timing aligned to the target duration. "
        "If duration/width/height/license/source metadata are unknown, omit them."
    )
    return system_prompt, user_prompt


def _normalize_suggestion(
    item: dict[str, Any], kind: str, index: int
) -> dict[str, Any]:
    return {
        "id": f"{kind}-{index}",
        "kind": kind,
        "title": item["title"].strip(),
        "url": item["url"].strip(),
        "thumbnailUrl": item.get("thumbnailUrl", "").strip() or None,
        "sourceName": item.get("sourceName", "").strip() or None,
        "sourcePageUrl": item.get("sourcePageUrl", "").strip() or None,
        "license": item.get("license", "").strip() or None,
        "reason": item["reason"].strip(),
        "duration": item.get("duration"),
        "width": item.get("width"),
        "height": item.get("height"),
        "suggestedStart": max(0.0, float(item.get("suggestedStart", 0))),
        "suggestedEnd": max(0.0, float(item.get("suggestedEnd", 0))),
        "suggestedTrack": "image" if kind == "image" else "audio",
        "status": "suggested",
    }


def _allowed_content_type(kind: str, content_type: str) -> bool:
    content_type = content_type.split(";", 1)[0].strip().lower()
    if kind == "image":
        return content_type.startswith("image/")
    return content_type.startswith("audio/") or content_type.startswith("video/")


def validate_remote_asset(url: str, kind: str) -> dict[str, Any]:
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme not in {"http", "https"}:
        return {"valid": False, "error": "URL must use http or https"}

    req = request.Request(url, method="HEAD")
    try:
        with request.urlopen(req, timeout=15) as resp:
            headers = resp.headers
            content_type = headers.get("Content-Type", "")
            content_length = headers.get("Content-Length")
    except Exception:
        try:
            with request.urlopen(url, timeout=20) as resp:
                headers = resp.headers
                content_type = headers.get("Content-Type", "")
                content_length = headers.get("Content-Length")
        except error.HTTPError as exc:
            return {"valid": False, "error": f"HTTP {exc.code}"}
        except Exception as exc:
            return {"valid": False, "error": str(exc)}

    if not _allowed_content_type(kind, content_type):
        return {"valid": False, "error": f"Unsupported content type: {content_type}"}

    if content_length:
        size_limit = MAX_IMAGE_BYTES if kind == "image" else MAX_AUDIO_BYTES
        try:
            if int(content_length) > size_limit:
                return {"valid": False, "error": "Remote file is too large"}
        except ValueError:
            pass

    return {"valid": True, "contentType": content_type}


def _search(
    kind: str, script: str, target_duration: int, feature_name: str
) -> dict[str, Any]:
    provider_config = resolve_feature_provider(feature_name)
    provider = create_provider(provider_config["type"])
    system_prompt, user_prompt = _build_prompt(kind, script, target_duration)
    result = provider.generate_json(
        provider_config=provider_config,
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        response_schema=SUGGESTION_SCHEMA,
    )
    items = result.get("items", result if isinstance(result, list) else [])
    suggestions: list[dict[str, Any]] = []
    failures: list[dict[str, Any]] = []
    for index, item in enumerate(items):
        if not isinstance(item, dict):
            failures.append({"index": index, "error": "Suggestion is not an object"})
            continue
        try:
            suggestion = _normalize_suggestion(item, kind, index)
        except KeyError as exc:
            failures.append({"index": index, "error": f"Missing field {exc.args[0]}"})
            continue
        validation = validate_remote_asset(suggestion["url"], kind)
        if validation["valid"]:
            suggestion["contentType"] = validation.get("contentType")
            suggestions.append(suggestion)
        else:
            suggestion["status"] = "invalid"
            suggestion["validationError"] = validation["error"]
            failures.append(
                {"index": index, "error": validation["error"], "item": suggestion}
            )
    return {
        "success": True,
        "suggestions": suggestions,
        "failedItems": failures,
    }


def search_images(script: str, target_duration: int) -> dict[str, Any]:
    if not script.strip():
        return {"success": False, "error": "Script is empty"}
    return _search("image", script, target_duration, "imageSearch")


def search_music(script: str, target_duration: int) -> dict[str, Any]:
    if not script.strip():
        return {"success": False, "error": "Script is empty"}
    return _search("audio", script, target_duration, "musicSearch")


def _slugify(value: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", value).strip("-").lower()
    return slug or "asset"


def _guess_extension(url: str, content_type: str | None) -> str:
    parsed = urllib.parse.urlparse(url)
    ext = Path(parsed.path).suffix
    if ext:
        return ext
    guessed = mimetypes.guess_extension((content_type or "").split(";", 1)[0].strip())
    return guessed or ".bin"


def _project_asset_dir(project: dict[str, Any], kind: str) -> Path:
    base_dir = project.get("path") or os.path.join(
        PROJECTS_DIR, project.get("id", "project")
    )
    asset_dir = Path(base_dir) / "assets" / ("images" if kind == "image" else "audio")
    asset_dir.mkdir(parents=True, exist_ok=True)
    return asset_dir


def _download_file(url: str, destination: Path) -> dict[str, Any]:
    req = request.Request(url, headers={"User-Agent": "EasyVideoStudio/0.1"})
    try:
        with request.urlopen(req, timeout=60) as resp, open(destination, "wb") as f:
            while True:
                chunk = resp.read(64 * 1024)
                if not chunk:
                    break
                f.write(chunk)
            content_type = resp.headers.get("Content-Type", "")
    except Exception as exc:
        return {"success": False, "error": str(exc)}
    return {"success": True, "contentType": content_type}


def download_suggested_assets(
    items: list[dict[str, Any]], project: dict[str, Any]
) -> dict[str, Any]:
    imported_assets = []
    imported_elements = []
    failed_items = []

    for index, item in enumerate(items):
        kind = item.get("kind")
        if kind not in {"image", "audio"}:
            failed_items.append(
                {"index": index, "error": "Unsupported asset kind", "item": item}
            )
            continue

        validation = validate_remote_asset(item.get("url", ""), kind)
        if not validation["valid"]:
            failed_items.append(
                {"index": index, "error": validation["error"], "item": item}
            )
            continue

        asset_dir = _project_asset_dir(project, kind)
        extension = _guess_extension(item["url"], validation.get("contentType"))
        filename = (
            f"{_slugify(item.get('title', f'{kind}-{index}'))}-{index}{extension}"
        )
        destination = asset_dir / filename
        download = _download_file(item["url"], destination)
        if not download["success"]:
            failed_items.append(
                {"index": index, "error": download["error"], "item": item}
            )
            continue

        asset = library._build_project_asset(  # type: ignore[attr-defined]
            "image" if kind == "image" else "audio",
            str(destination),
            name=item.get("title") or destination.name,
            source_key=f"ai:{kind}:{item.get('url')}",
        )
        imported_assets.append(asset)
        imported_elements.append(
            {
                "id": f"ai-{kind}-{index}",
                "type": "image" if kind == "image" else "audio",
                "subType": None if kind == "image" else "bgm",
                "name": asset["name"],
                "start": float(item.get("suggestedStart", 0)),
                "end": float(item.get("suggestedEnd", item.get("duration", 5) or 5)),
                "assetId": asset["id"],
                "url": asset["path"],
                "volume": 30 if kind == "audio" else None,
                "sourceUrl": item.get("url"),
                "config": {
                    "aiSuggestion": {
                        "reason": item.get("reason"),
                        "sourceName": item.get("sourceName"),
                        "sourcePageUrl": item.get("sourcePageUrl"),
                        "license": item.get("license"),
                    }
                },
            }
        )

    return {
        "success": True,
        "importedAssets": imported_assets,
        "importedElements": imported_elements,
        "failedItems": failed_items,
    }
