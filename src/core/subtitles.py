from __future__ import annotations

import os
import re
from typing import Any


_TIMESTAMP_PATTERN = re.compile(r"(?P<h>\d{2}):(?P<m>\d{2}):(?P<s>\d{2}),(?P<ms>\d{3})")


def _timestamp_to_seconds(value: str) -> float:
    match = _TIMESTAMP_PATTERN.fullmatch(value.strip())
    if not match:
        raise ValueError(f"Invalid SRT timestamp: {value}")
    hours = int(match.group("h"))
    minutes = int(match.group("m"))
    seconds = int(match.group("s"))
    milliseconds = int(match.group("ms"))
    return hours * 3600 + minutes * 60 + seconds + milliseconds / 1000


def parse_srt_text(content: str) -> dict[str, Any]:
    if not isinstance(content, str) or not content.strip():
        return {"success": False, "error": "SRT content is empty"}

    blocks = re.split(r"(?:\r?\n){2,}", content.strip())
    segments: list[dict[str, Any]] = []

    try:
        for block in blocks:
            lines = [
                line.strip("\ufeff") for line in block.splitlines() if line.strip()
            ]
            if len(lines) < 2:
                continue

            cursor = 0
            if lines[0].isdigit():
                cursor = 1
            if cursor >= len(lines):
                continue

            timing_line = lines[cursor]
            if "-->" not in timing_line:
                continue
            start_text, end_text = [
                part.strip() for part in timing_line.split("-->", 1)
            ]
            text = "\n".join(lines[cursor + 1 :]).strip()
            if not text:
                continue

            segments.append(
                {
                    "start": _timestamp_to_seconds(start_text),
                    "end": _timestamp_to_seconds(end_text),
                    "text": text,
                }
            )
    except ValueError as exc:
        return {"success": False, "error": str(exc)}

    if not segments:
        return {"success": False, "error": "No valid SRT segments found"}

    return {"success": True, "segments": segments}


def parse_srt_file(path: str) -> dict[str, Any]:
    if not path:
        return {"success": False, "error": "Path is empty"}
    if not os.path.isfile(path):
        return {"success": False, "error": "SRT file not found"}

    try:
        with open(path, "r", encoding="utf-8-sig") as f:
            content = f.read()
    except Exception as exc:
        return {"success": False, "error": str(exc)}
    return parse_srt_text(content)


def _seconds_to_timestamp(value: float) -> str:
    total_milliseconds = max(0, int(round(value * 1000)))
    hours = total_milliseconds // 3_600_000
    minutes = (total_milliseconds % 3_600_000) // 60_000
    seconds = (total_milliseconds % 60_000) // 1_000
    milliseconds = total_milliseconds % 1_000
    return f"{hours:02}:{minutes:02}:{seconds:02},{milliseconds:03}"


def _normalize_export_path(path: str) -> str:
    normalized = path.strip()
    if not normalized:
        return normalized
    root, ext = os.path.splitext(normalized)
    if ext.lower() != ".srt":
        return f"{normalized}.srt" if ext == "" else f"{root}.srt"
    return normalized


def export_srt_file(path: str, segments: list[dict[str, Any]]) -> dict[str, Any]:
    if not path:
        return {"success": False, "error": "Path is empty"}
    if not isinstance(segments, list):
        return {"success": False, "error": "Invalid captions payload"}

    normalized_path = _normalize_export_path(path)
    if not normalized_path:
        return {"success": False, "error": "Path is empty"}

    normalized_segments: list[dict[str, float | str]] = []
    for segment in segments:
        if not isinstance(segment, dict):
            continue
        start = segment.get("start")
        end = segment.get("end")
        text = segment.get("text")
        if not isinstance(start, (int, float)) or not isinstance(end, (int, float)):
            continue
        if not isinstance(text, str) or not text.strip():
            continue
        start_value = max(0.0, float(start))
        end_value = max(0.0, float(end))
        if end_value < start_value:
            start_value, end_value = end_value, start_value
        if end_value == start_value:
            end_value = start_value + 0.001
        normalized_segments.append(
            {
                "start": start_value,
                "end": end_value,
                "text": text.strip(),
            }
        )

    normalized_segments.sort(key=lambda item: (item["start"], item["end"]))
    if not normalized_segments:
        return {"success": False, "error": "No valid captions to export"}

    parent_dir = os.path.dirname(normalized_path)
    if parent_dir:
        os.makedirs(parent_dir, exist_ok=True)

    try:
        with open(normalized_path, "w", encoding="utf-8") as f:
            for index, segment in enumerate(normalized_segments, start=1):
                start_value = float(segment["start"])
                end_value = float(segment["end"])
                text_value = str(segment["text"])
                f.write(f"{index}\n")
                f.write(
                    f"{_seconds_to_timestamp(start_value)} --> {_seconds_to_timestamp(end_value)}\n"
                )
                f.write(f"{text_value}\n\n")
    except Exception as exc:
        return {"success": False, "error": str(exc)}

    return {
        "success": True,
        "path": normalized_path,
        "count": len(normalized_segments),
    }
