from __future__ import annotations

import numpy as np
import cv2


def apply(bgr: np.ndarray, effect: dict) -> np.ndarray:
    gamma = max(float(effect.get("params", {}).get("value", 1.2) or 1.2), 0.01)
    lookup = np.array(
        [((index / 255.0) ** (1.0 / gamma)) * 255 for index in range(256)],
        dtype=np.uint8,
    )
    return cv2.LUT(bgr, lookup)
