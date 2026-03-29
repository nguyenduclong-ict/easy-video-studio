from __future__ import annotations

import os
from dataclasses import dataclass

import numpy as np
from PIL import Image

from .caption import CaptionBitmapSpec


@dataclass
class CaptionOverlaySpec:
    path: str
    start: float
    duration: float
    x: float
    y: float
    width: int
    height: int


def _resolve_clip_position(bitmap: CaptionBitmapSpec) -> tuple[float, float]:
    resolved = getattr(bitmap, "pos", (0.0, 0.0))
    if isinstance(resolved, tuple) and len(resolved) == 2:
        return (float(resolved[0]), float(resolved[1]))
    return (0.0, 0.0)


def _save_rgba_array(path: str, array: np.ndarray) -> None:
    rgba = np.ascontiguousarray(np.asarray(array).astype(np.uint8, copy=False))
    image = Image.fromarray(rgba, mode="RGBA")
    try:
        image.save(path, format="PNG")
        return
    except Exception:
        try:
            import skia  # type: ignore

            skia_image = skia.Image.fromarray(rgba, copy=True)
            skia_image.save(path, skia.kPNG)
            return
        except Exception:
            image.save(path, format="PNG")


def build_caption_overlay_specs(
    caption_bitmaps: list[CaptionBitmapSpec],
    work_dir: str,
    prefix: str = "caption",
) -> list[CaptionOverlaySpec]:
    os.makedirs(work_dir, exist_ok=True)
    overlays: list[CaptionOverlaySpec] = []
    for index, bitmap in enumerate(caption_bitmaps):
        frame_array = getattr(bitmap, "img", None)
        if frame_array is None:
            continue
        rgba = np.asarray(frame_array).astype(np.uint8, copy=False)
        if rgba.ndim != 3:
            continue
        if rgba.shape[2] == 3:
            alpha = np.full((rgba.shape[0], rgba.shape[1], 1), 255, dtype=np.uint8)
            rgba = np.concatenate([rgba, alpha], axis=2)
        output_path = os.path.join(work_dir, f"{prefix}_{index:04d}.png")
        _save_rgba_array(output_path, rgba)
        pos_x, pos_y = _resolve_clip_position(bitmap)
        overlays.append(
            CaptionOverlaySpec(
                path=output_path,
                start=float(getattr(bitmap, "start", 0.0) or 0.0),
                duration=max(float(getattr(bitmap, "duration", 0.0) or 0.0), 0.05),
                x=pos_x,
                y=pos_y,
                width=int(rgba.shape[1]),
                height=int(rgba.shape[0]),
            )
        )
    return overlays
