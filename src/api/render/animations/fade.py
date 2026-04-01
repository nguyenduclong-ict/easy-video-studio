from __future__ import annotations

import numpy as np


def apply_luma_factor(current: float, strength: float) -> float:
    return min(current, strength)


def apply_frame_luma(frame_bgra: np.ndarray, luma: float) -> np.ndarray:
    """Fade visual RGB channels toward black while keeping alpha intact."""
    if luma >= 0.999:
        return frame_bgra
    if luma <= 0:
        black = frame_bgra.copy()
        black[:, :, :3] = 0
        return black
    frame = frame_bgra.copy()
    rgb = frame[:, :, :3].astype(np.float32)
    frame[:, :, :3] = np.clip(np.rint(rgb * np.float32(luma)), 0, 255).astype(np.uint8)
    return frame
