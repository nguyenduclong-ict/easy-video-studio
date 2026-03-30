from __future__ import annotations

import math


def padding(effect: dict, preview_scale: float) -> tuple[int, int]:
    amplitude = abs(
        float(effect.get("params", {}).get("amplitude", 8.0) or 8.0) * preview_scale
    )
    return (int(math.ceil(amplitude)) + 8, int(math.ceil(amplitude * 0.45)) + 8)


def scale_factor() -> float:
    return 1.03


def _shake_noise(sample_index: int, axis_seed: float) -> float:
    """Generate deterministic pseudo-random noise so exports stay reproducible."""
    value = math.sin(sample_index * 12.9898 + axis_seed) * 43758.5453
    return (value - math.floor(value)) * 2.0 - 1.0


def offset(
    effect: dict, effect_time: float, preview_scale: float
) -> tuple[float, float]:
    """Produce a choppier, more abrupt motion than the smooth float oscillation."""
    params = effect.get("params", {})
    amplitude = float(params.get("amplitude", 8.0) or 8.0) * preview_scale
    speed = float(params.get("speed", 7.0) or 7.0)
    samples_per_second = max(speed * 6.0, 8.0)
    sample_index = int(effect_time * samples_per_second)
    envelope = 0.8 + abs(math.sin(effect_time * speed * math.pi * 1.7)) * 0.35
    x_noise = _shake_noise(sample_index, 17.0)
    y_noise = _shake_noise(sample_index, 43.0)
    return (
        x_noise * amplitude * envelope,
        y_noise * amplitude * 0.45 * envelope,
    )
