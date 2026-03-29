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


def _quote_ffconcat_path(path: str) -> str:
    normalized = path.replace("\\", "/").replace("'", r"'\''")
    return f"'{normalized}'"


def _build_caption_timeline_stream(
    caption_bitmaps: list[CaptionBitmapSpec],
    work_dir: str,
    target_resolution: tuple[int, int],
    timeline_duration: float,
    prefix: str,
) -> list[CaptionOverlaySpec]:
    target_width, target_height = target_resolution
    prepared: list[tuple[float, float, tuple[int, int], Image.Image]] = []
    for bitmap in caption_bitmaps:
        frame_array = getattr(bitmap, "img", None)
        if frame_array is None:
            continue
        rgba = np.asarray(frame_array).astype(np.uint8, copy=False)
        if rgba.ndim != 3:
            continue
        if rgba.shape[2] == 3:
            alpha = np.full((rgba.shape[0], rgba.shape[1], 1), 255, dtype=np.uint8)
            rgba = np.concatenate([rgba, alpha], axis=2)
        pos_x, pos_y = _resolve_clip_position(bitmap)
        prepared.append(
            (
                float(getattr(bitmap, "start", 0.0) or 0.0),
                max(
                    float(getattr(bitmap, "start", 0.0) or 0.0)
                    + max(float(getattr(bitmap, "duration", 0.0) or 0.0), 0.05),
                    0.0,
                ),
                (int(round(pos_x)), int(round(pos_y))),
                Image.fromarray(np.ascontiguousarray(rgba), mode="RGBA"),
            )
        )

    if not prepared:
        return []

    blank_path = os.path.join(work_dir, f"{prefix}_blank.png")
    _save_rgba_array(
        blank_path,
        np.zeros((target_height, target_width, 4), dtype=np.uint8),
    )

    breakpoints = {0.0, max(float(timeline_duration), 0.05)}
    for start, end, _, _ in prepared:
        breakpoints.add(max(start, 0.0))
        breakpoints.add(max(end, 0.0))
    ordered_points = sorted(point for point in breakpoints if point >= 0.0)

    segments: list[tuple[str, float]] = []
    for index in range(len(ordered_points) - 1):
        segment_start = ordered_points[index]
        segment_end = ordered_points[index + 1]
        duration = segment_end - segment_start
        if duration <= 1e-6:
            continue

        active = [
            item
            for item in prepared
            if item[0] < segment_end - 1e-6 and item[1] > segment_start + 1e-6
        ]
        if not active:
            segment_path = blank_path
        else:
            canvas = Image.new("RGBA", (target_width, target_height), (0, 0, 0, 0))
            for _, _, (pos_x, pos_y), overlay_image in active:
                canvas.alpha_composite(overlay_image, dest=(pos_x, pos_y))
            segment_path = os.path.join(work_dir, f"{prefix}_timeline_{index:04d}.png")
            canvas.save(segment_path, format="PNG")

        if segments and segments[-1][0] == segment_path:
            previous_path, previous_duration = segments[-1]
            segments[-1] = (previous_path, previous_duration + duration)
        else:
            segments.append((segment_path, duration))

    if not segments:
        return []

    manifest_path = os.path.join(work_dir, f"{prefix}.ffconcat")
    with open(manifest_path, "w", encoding="utf-8") as manifest_file:
        manifest_file.write("ffconcat version 1.0\n")
        for segment_path, duration in segments:
            manifest_file.write(f"file {_quote_ffconcat_path(segment_path)}\n")
            manifest_file.write(f"duration {duration:.6f}\n")
        manifest_file.write(f"file {_quote_ffconcat_path(segments[-1][0])}\n")

    return [
        CaptionOverlaySpec(
            path=manifest_path,
            start=0.0,
            duration=max(float(timeline_duration), 0.05),
            x=0.0,
            y=0.0,
            width=target_width,
            height=target_height,
        )
    ]


def build_caption_overlay_specs(
    caption_bitmaps: list[CaptionBitmapSpec],
    work_dir: str,
    target_resolution: tuple[int, int] | None = None,
    timeline_duration: float | None = None,
    prefix: str = "caption",
) -> list[CaptionOverlaySpec]:
    os.makedirs(work_dir, exist_ok=True)
    if (
        target_resolution is not None
        and timeline_duration is not None
        and caption_bitmaps
    ):
        return _build_caption_timeline_stream(
            caption_bitmaps,
            work_dir,
            target_resolution,
            timeline_duration,
            prefix,
        )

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
