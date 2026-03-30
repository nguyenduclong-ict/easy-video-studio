from __future__ import annotations

import math


def padding(effect: dict, preview_scale: float) -> tuple[int, int]:
    amplitude_x = abs(
        float(effect.get("params", {}).get("amplitudeX", 12.0) or 12.0) * preview_scale
    )
    amplitude_y = abs(
        float(effect.get("params", {}).get("amplitudeY", 8.0) or 8.0) * preview_scale
    )
    return (int(math.ceil(amplitude_x)) + 8, int(math.ceil(amplitude_y)) + 8)


def scale_factor() -> float:
    return 1.02


def offset(
    effect: dict, effect_time: float, preview_scale: float
) -> tuple[float, float]:
    params = effect.get("params", {})
    amplitude_x = float(params.get("amplitudeX", 12.0) or 12.0) * preview_scale
    amplitude_y = float(params.get("amplitudeY", 8.0) or 8.0) * preview_scale
    speed = float(params.get("speed", 1.4) or 1.4)
    return (
        math.sin(effect_time * speed * 2.0 * math.pi) * amplitude_x,
        math.cos(effect_time * speed * 2.0 * math.pi) * amplitude_y,
    )
