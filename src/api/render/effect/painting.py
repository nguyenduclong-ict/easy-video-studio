from __future__ import annotations

import cv2
import numpy as np


def apply(bgr: np.ndarray, _: dict) -> np.ndarray:
    return cv2.stylization(bgr, sigma_s=60, sigma_r=0.45)
