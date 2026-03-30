from __future__ import annotations

import numpy as np


def apply(bgr: np.ndarray, effect: dict) -> np.ndarray:
    noise_level = max(float(effect.get("params", {}).get("amount", 10.0) or 10.0), 0.0)
    noise = np.random.normal(0, noise_level, bgr.shape).astype(np.int16)
    return np.clip(bgr.astype(np.int16) + noise, 0, 255).astype(np.uint8)
