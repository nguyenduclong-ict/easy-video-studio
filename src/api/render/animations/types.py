from __future__ import annotations

from dataclasses import dataclass


@dataclass
class VisualTransitionFactors:
    opacity: float = 1.0
    luma: float = 1.0
    slide_offset_ratio: float = 0.0
