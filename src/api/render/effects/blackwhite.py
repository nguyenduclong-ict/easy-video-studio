from __future__ import annotations

import cv2
import numpy as np


def apply(bgr: np.ndarray, _: dict) -> np.ndarray:
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    return cv2.cvtColor(gray, cv2.COLOR_GRAY2BGR)
