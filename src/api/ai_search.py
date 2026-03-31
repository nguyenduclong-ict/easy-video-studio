from __future__ import annotations

import os
import re
import shutil
from pathlib import Path
from typing import Any

from src.api.providers import create_provider
from src.core import library
from src.core.env import TEMP_DIR
from src.core.settings import resolve_feature_provider


IMAGE_SUMMARY_SCHEMA = {
    "type": "object",
    "properties": {
        "items": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "description": {"type": "string"},
                    "coveredSegments": {
                        "type": "array",
                        "items": {"type": "integer"},
                    },
                    "suggestedStart": {"type": "number"},
                    "suggestedEnd": {"type": "number"},
                },
                "required": [
                    "description",
                    "suggestedStart",
                    "suggestedEnd",
                ],
            },
        },
    },
    "required": ["items"],
}

CAPTION_REWRITE_SCHEMA = {
    "type": "object",
    "properties": {
        "items": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "start": {"type": "number"},
                    "end": {"type": "number"},
                    "text": {"type": "string"},
                },
                "required": ["start", "end", "text"],
            },
        },
    },
    "required": ["items"],
}


def _schema_to_prompt_json(schema: dict[str, Any]) -> str:
    return str(schema).replace("'", '"')


def _parse_srt_timestamp(value: Any) -> float:
    if isinstance(value, (int, float)):
        return float(value)
    if not isinstance(value, str):
        raise ValueError("Timestamp must be a string or number")
    match = re.fullmatch(r"(\d{2}):(\d{2}):(\d{2})[,.](\d{3})", value.strip())
    if not match:
        raise ValueError("Invalid SRT timestamp format")
    hours, minutes, seconds, milliseconds = (int(part) for part in match.groups())
    return hours * 3600 + minutes * 60 + seconds + milliseconds / 1000


def _build_image_summary_prompt(
    prompt_text: str,
    target_duration: int,
    desired_image_count_min: int | None = None,
    desired_image_count_max: int | None = None,
    output_language: str | None = None,
    additional_description: str | None = None,
) -> tuple[str, str]:
    schema_text = _schema_to_prompt_json(IMAGE_SUMMARY_SCHEMA)
    system_prompt = (
        "You summarize a short-form video into a compact set of image generation briefs. "
        "Read the provided Vietnamese video script or caption content. "
        "Group adjacent ideas into visual beats with meaningful visual continuity. "
        "The number of image briefs must be driven by the actual narrative beats, not by a fixed quota. "
        "Prefer fewer, stronger suggestions instead of many repetitive ones. "
        "Create a new brief only when subject, action, setting, emotion, or narrative beat changes clearly. "
        "Each brief must be a vivid visual description suitable for an image generation model. "
        "Return only valid JSON. "
        "Do not include markdown or commentary."
    )
    user_prompt = (
        f"Task: summarize a short-form video into image generation briefs.\n"
        f"Video target duration: {target_duration} seconds.\n"
        "Input script or caption content:\n"
        f"{prompt_text}\n\n"
        "Required output JSON schema:\n"
        f"{schema_text}\n\n"
        "Return only as many image briefs as the content truly needs after grouping nearby segments into visual beats. "
        "Do not force a minimum or maximum number of briefs. "
        "A short simple script may need only a few briefs, while a denser script may need more. "
        "Each item must include only the fields required by the schema. "
        "coveredSegments is optional and should be included only when it can be inferred. "
        "Return JSON only, with no markdown or explanation."
    )
    if (
        isinstance(desired_image_count_min, int)
        and desired_image_count_min > 0
        and isinstance(desired_image_count_max, int)
        and desired_image_count_max > 0
    ):
        lower_bound = min(desired_image_count_min, desired_image_count_max)
        upper_bound = max(desired_image_count_min, desired_image_count_max)
        user_prompt += (
            f"\n\nUser preference: aim for around {lower_bound} to {upper_bound} images when possible. "
            "Treat this as a soft preference, not a strict quota. "
            "Prefer grouping nearby beats to stay within this range when it does not hurt narrative clarity."
        )
    if isinstance(output_language, str) and output_language.strip():
        user_prompt += f"\n\nOptional output language preference: write each image description in {output_language.strip()}."
    if isinstance(additional_description, str) and additional_description.strip():
        user_prompt += (
            "\n\nAdditional user visual direction: "
            f"{additional_description.strip()}\n"
            "Use this as a soft preference to enrich each image brief when it fits the script. "
            "Do not ignore the script, and do not force unrelated details into every scene."
        )
    return system_prompt, user_prompt


def _build_caption_rewrite_prompt(
    script_text: str,
    caption_srt: str,
    additional_prompt: str | None = None,
) -> tuple[str, str]:
    schema_text = _schema_to_prompt_json(CAPTION_REWRITE_SCHEMA)
    system_prompt = (
        "You rewrite subtitle captions using a trusted script as the source of truth. "
        "Use only wording and meaning present in the script. "
        "You may normalize punctuation, casing, and split long captions into shorter readable subtitles. "
        "Keep subtitle timing aligned to the original timeline order. "
        "Do not invent new ideas or reorder the narrative. "
        "Return only valid JSON."
    )
    user_prompt = (
        "Task: rewrite and re-segment captions to better match the script.\n\n"
        "Trusted script:\n"
        f"{script_text}\n\n"
        "Current captions (SRT):\n"
        f"{caption_srt}\n\n"
        "Required output JSON schema:\n"
        f"{schema_text}\n\n"
        "Return short, readable subtitle items with only the fields required by the schema. "
        "Return JSON only, with no markdown or explanation."
    )
    if isinstance(additional_prompt, str) and additional_prompt.strip():
        user_prompt += (
            "\n\nAdditional user rewrite direction: "
            f"{additional_prompt.strip()}\n"
            "Use this as a soft preference when rewriting captions. "
            "Do not contradict the trusted script, and do not add new ideas that are not present in the script."
        )
    return system_prompt, user_prompt


def _normalize_summary_item(item: dict[str, Any], index: int) -> dict[str, Any]:
    description = str(item.get("description", "")).strip()
    if not description:
        raise KeyError("description")
    suggested_start = max(0.0, float(item.get("suggestedStart", 0)))
    suggested_end = max(0.0, float(item.get("suggestedEnd", 0)))
    if suggested_end <= suggested_start:
        suggested_end = suggested_start + 3.0

    covered_segments = item.get("coveredSegments")
    return {
        "id": f"image-summary-{index}",
        "description": description,
        "coveredSegments": (
            [
                int(segment)
                for segment in covered_segments
                if isinstance(segment, (int, float))
            ]
            if isinstance(covered_segments, list)
            else None
        ),
        "suggestedStart": suggested_start,
        "suggestedEnd": suggested_end,
    }


def _image_size_for_aspect_ratio(aspect_ratio: str | None) -> str:
    normalized = (aspect_ratio or "").strip()
    size_map = {
        "9:16": "1024x1792",
        "16:9": "1792x1024",
        "1:1": "1024x1024",
        "4:5": "1024x1536",
        "5:4": "1536x1024",
        "3:2": "1536x1024",
        "2:3": "1024x1536",
    }
    return size_map.get(normalized, "1024x1792")


def _normalize_summary_timeline(
    items: list[dict[str, Any]], min_duration: float = 0.1
) -> list[dict[str, Any]]:
    normalized: list[dict[str, Any]] = []
    previous_end = 0.0
    sorted_items = sorted(
        enumerate(items),
        key=lambda pair: (float(pair[1]["suggestedStart"]), pair[0]),
    )
    for _, item in sorted_items:
        next_item = dict(item)
        original_start = max(0.0, float(next_item["suggestedStart"]))
        original_end = max(0.0, float(next_item["suggestedEnd"]))
        duration = max(original_end - original_start, min_duration)
        start = previous_end if normalized else original_start
        end = max(start + duration, start + min_duration)
        next_item["suggestedStart"] = start
        next_item["suggestedEnd"] = end
        normalized.append(next_item)
        previous_end = end
    return normalized


def _build_reference_prompt_suffix(
    image_references: list[dict[str, Any]] | None,
) -> tuple[str, list[dict[str, Any]]]:
    empty_character_names = {"", "none", "null", "undefined", "n/a", "na"}
    normalized_references: list[dict[str, Any]] = []
    for item in image_references or []:
        if not isinstance(item, dict):
            continue
        path = item.get("path")
        role = item.get("role")
        if not isinstance(path, str) or not path.strip() or not os.path.isfile(path):
            continue
        if role not in {"scene", "character"}:
            continue
        normalized_references.append(
            {
                "path": path,
                "role": role,
                "characterName": (
                    ""
                    if role != "character"
                    else (
                        ""
                        if str(item.get("characterName", "")).strip().lower()
                        in empty_character_names
                        else str(item.get("characterName", "")).strip()
                    )
                ),
            }
        )
    if not normalized_references:
        return "", []

    ordered_references = sorted(
        enumerate(normalized_references),
        key=lambda pair: (0 if pair[1]["role"] == "scene" else 1, pair[0]),
    )
    scene_labels: list[str] = []
    unnamed_character_labels: list[str] = []
    named_character_lines: list[str] = []
    prompt_indexed_references: list[dict[str, Any]] = []

    for display_index, (_, item) in enumerate(ordered_references, start=1):
        label = f"ảnh {display_index}"
        prompt_indexed_references.append(item)
        if item["role"] == "scene":
            scene_labels.append(label)
            continue
        if item["characterName"]:
            named_character_lines.append(f"{label}: {item['characterName']}")
        else:
            unnamed_character_labels.append(label)

    prompt_lines = ["Ảnh tham chiếu đầu vào:"]
    if scene_labels:
        prompt_lines.append(f"Bối cảnh: {', '.join(scene_labels)}")
    if named_character_lines or unnamed_character_labels:
        if named_character_lines:
            prompt_lines.append("Nhân vật:")
            prompt_lines.extend(named_character_lines)
            if unnamed_character_labels:
                prompt_lines.append(", ".join(unnamed_character_labels))
        else:
            prompt_lines.append(f"Nhân vật: {', '.join(unnamed_character_labels)}")
    return "\n\n" + "\n".join(prompt_lines), prompt_indexed_references


def summarize_images(
    prompt_text: str,
    target_duration: int,
    desired_image_count_min: int | None = None,
    desired_image_count_max: int | None = None,
    output_language: str | None = None,
    additional_description: str | None = None,
) -> dict[str, Any]:
    if not prompt_text.strip():
        return {"success": False, "error": "Prompt is empty"}
    summary_provider_config = resolve_feature_provider("imageSummary")
    summary_provider = create_provider(summary_provider_config["type"])
    system_prompt, user_prompt = _build_image_summary_prompt(
        prompt_text,
        target_duration,
        desired_image_count_min,
        desired_image_count_max,
        output_language,
        additional_description,
    )
    result = summary_provider.generate_json(
        provider_config=summary_provider_config,
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        response_schema=IMAGE_SUMMARY_SCHEMA,
    )
    if isinstance(result, dict):
        items = result.get("items", [])
    elif isinstance(result, list):
        items = result
    else:
        items = []

    failures: list[dict[str, Any]] = []
    normalized_items: list[dict[str, Any]] = []
    for index, item in enumerate(items):
        if not isinstance(item, dict):
            failures.append(
                {"index": index, "error": "Image summary item is not an object"}
            )
            continue
        try:
            normalized_items.append(_normalize_summary_item(item, index))
        except KeyError as exc:
            failures.append({"index": index, "error": f"Missing field {exc.args[0]}"})
            continue
        except (TypeError, ValueError) as exc:
            failures.append({"index": index, "error": str(exc)})
            continue

    if not normalized_items:
        return {
            "success": False,
            "error": "AI did not return any valid image descriptions",
            "failedItems": failures,
        }

    normalized_items = _normalize_summary_timeline(normalized_items)

    return {
        "success": True,
        "items": normalized_items,
        "failedItems": failures,
    }


def create_image_temp_dir() -> str:
    temp_dir = Path(TEMP_DIR) / f"image-gen-{os.urandom(6).hex()}"
    temp_dir.mkdir(parents=True, exist_ok=True)
    return str(temp_dir)


def generate_image_suggestion(
    summary_item: dict[str, Any],
    index: int,
    aspect_ratio: str | None,
    temp_dir: str,
    image_references: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    provider_config = resolve_feature_provider("imageGeneration")
    provider = create_provider(provider_config["type"])
    size = _image_size_for_aspect_ratio(aspect_ratio)
    target_path = Path(temp_dir) / f"generated-{index + 1}.png"
    reference_prompt_suffix, normalized_references = _build_reference_prompt_suffix(
        image_references
    )
    prompt = f"{summary_item['description']}{reference_prompt_suffix}"
    image_bytes = provider.generate_image(
        provider_config=provider_config,
        prompt=prompt,
        size=size,
        quality="standard",
        reference_images=normalized_references,
    )
    target_path.write_bytes(image_bytes)
    return {
        "id": summary_item["id"],
        "kind": "image",
        "title": f"Generated Image {index + 1}",
        "url": str(target_path),
        "thumbnailUrl": str(target_path),
        "description": summary_item["description"],
        "coveredSegments": summary_item.get("coveredSegments"),
        "suggestedStart": summary_item["suggestedStart"],
        "suggestedEnd": summary_item["suggestedEnd"],
        "suggestedTrack": "image",
        "status": "suggested",
        "tempDir": temp_dir,
    }


def cleanup_temp_dirs(temp_dirs: list[str] | set[str]) -> None:
    for temp_dir in temp_dirs:
        if os.path.isdir(temp_dir):
            shutil.rmtree(temp_dir, ignore_errors=True)


def rewrite_captions(
    script_text: str,
    caption_srt: str,
    additional_prompt: str | None = None,
) -> dict[str, Any]:
    if not script_text.strip():
        return {"success": False, "error": "Script is empty"}
    if not caption_srt.strip():
        return {"success": False, "error": "Caption SRT is empty"}
    provider_config = resolve_feature_provider("captionRewrite")
    provider = create_provider(provider_config["type"])
    system_prompt, user_prompt = _build_caption_rewrite_prompt(
        script_text, caption_srt, additional_prompt
    )
    result = provider.generate_json(
        provider_config=provider_config,
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        response_schema=CAPTION_REWRITE_SCHEMA,
    )
    if isinstance(result, dict):
        items = result.get("items", [])
    elif isinstance(result, list):
        items = result
    else:
        items = []
    normalized_items: list[dict[str, Any]] = []
    failed_items: list[dict[str, Any]] = []
    for index, item in enumerate(items):
        if not isinstance(item, dict):
            failed_items.append({"index": index, "error": "Item is not an object"})
            continue
        text = str(item.get("text", "")).strip()
        if not text:
            failed_items.append({"index": index, "error": "Text is empty"})
            continue
        try:
            start = _parse_srt_timestamp(item.get("start", 0))
            end = _parse_srt_timestamp(item.get("end", 0))
        except (TypeError, ValueError):
            failed_items.append({"index": index, "error": "Invalid time values"})
            continue
        if end <= start:
            failed_items.append(
                {"index": index, "error": "End must be greater than start"}
            )
            continue
        normalized_items.append(
            {
                "id": f"caption-rewrite-{index}",
                "start": start,
                "end": end,
                "text": text,
                "status": "suggested",
            }
        )

    normalized_items.sort(key=lambda item: item["start"])
    if not normalized_items:
        return {
            "success": False,
            "error": "AI did not return any valid caption items",
            "failedItems": failed_items,
        }
    return {
        "success": True,
        "items": normalized_items,
        "failedItems": failed_items,
    }


def download_suggested_assets(
    items: list[dict[str, Any]], project: dict[str, Any]
) -> dict[str, Any]:
    imported_assets = []
    imported_elements = []
    failed_items = []
    temp_dirs: set[str] = set()

    for index, item in enumerate(items):
        kind = item.get("kind")
        if kind != "image":
            failed_items.append(
                {"index": index, "error": "Unsupported asset kind", "item": item}
            )
            continue

        raw_url = str(item.get("url", "")).strip()
        temp_dir = item.get("tempDir")
        if isinstance(temp_dir, str) and temp_dir.strip():
            temp_dirs.add(temp_dir)

        if not raw_url or not os.path.isfile(raw_url):
            failed_items.append(
                {
                    "index": index,
                    "error": "Generated image file not found",
                    "item": item,
                }
            )
            continue

        result = library.ensure_project_asset_from_path(
            project,
            raw_url,
            source_key=f"ai:image:{raw_url}",
            name=item.get("title") or Path(raw_url).name,
            kind="image",
        )
        if not result.get("success"):
            failed_items.append(
                {
                    "index": index,
                    "error": result.get("error", "Could not import image"),
                    "item": item,
                }
            )
            continue

        asset = result["data"]
        imported_assets.append(asset)
        imported_elements.append(
            {
                "id": f"ai-image-{index}",
                "type": "image",
                "name": asset["name"],
                "start": float(item.get("suggestedStart", 0)),
                "end": float(item.get("suggestedEnd", 5) or 5),
                "assetId": asset["id"],
                "url": asset["path"],
                "sourceUrl": raw_url,
                "config": {
                    "aiSuggestion": {
                        "description": item.get("description"),
                        "coveredSegments": item.get("coveredSegments"),
                    }
                },
            }
        )

    return {
        "success": True,
        "importedAssets": imported_assets,
        "importedElements": imported_elements,
        "failedItems": failed_items,
        "tempDirs": sorted(temp_dirs),
    }
