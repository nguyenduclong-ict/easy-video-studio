from __future__ import annotations

import math


def _number_param(params: dict, key: str, default: float) -> float:
    value = params.get(key)
    if isinstance(value, (int, float)):
        return float(value)
    return default


def padding(effect: dict, preview_scale: float) -> tuple[int, int]:
    params = effect.get("params", {})
    amplitude_x = abs(_number_param(params, "amplitudeX", 12.0) * preview_scale)
    amplitude_y = abs(_number_param(params, "amplitudeY", 8.0) * preview_scale)
    return (int(math.ceil(amplitude_x)) + 8, int(math.ceil(amplitude_y)) + 8)


def scale_factor() -> float:
    return 1.02


def offset(
    effect: dict, effect_time: float, preview_scale: float
) -> tuple[float, float]:
    params = effect.get("params", {})
    amplitude_x = _number_param(params, "amplitudeX", 12.0) * preview_scale
    amplitude_y = _number_param(params, "amplitudeY", 8.0) * preview_scale
    speed = _number_param(params, "speed", 1.4)
    return (
        math.sin(effect_time * speed * 2.0 * math.pi) * amplitude_x,
        math.cos(effect_time * speed * 2.0 * math.pi) * amplitude_y,
    )
