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

    blocks = re.split(r"(?:\r?\n){2,}", content.strip())
    segments: list[dict[str, Any]] = []

    for block in blocks:
        lines = [line.strip("\ufeff") for line in block.splitlines() if line.strip()]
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
        start_text, end_text = [part.strip() for part in timing_line.split("-->", 1)]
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

    return {"success": True, "segments": segments}
