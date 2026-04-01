from __future__ import annotations

from typing import Literal


def apply_slide_factor(
    current: float, strength: float, edge: Literal["start", "end"]
) -> float:
    if edge == "start":
        return current + (-(1.0 - strength))
    return current + (1.0 - strength)


def offset_to_pixels(width: int, slide_offset_ratio: float) -> int:
    return int(round(float(width) * slide_offset_ratio))
