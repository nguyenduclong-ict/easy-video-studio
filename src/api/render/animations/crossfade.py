from __future__ import annotations

import numpy as np


def apply_opacity_factor(current: float, strength: float) -> float:
    return min(current, strength)


def apply_frame_opacity(frame_bgra: np.ndarray, opacity: float) -> np.ndarray:
    """Scale the frame alpha channel for crossfade-style transitions."""
    if opacity >= 0.999:
        return frame_bgra
    if opacity <= 0:
        transparent = frame_bgra.copy()
        transparent[:, :, 3] = 0
        return transparent
    frame = frame_bgra.copy()
    alpha_channel = frame[:, :, 3].astype(np.float32)
    frame[:, :, 3] = np.clip(
        np.rint(alpha_channel * np.float32(opacity)),
        0,
        255,
    ).astype(np.uint8)
    return frame
