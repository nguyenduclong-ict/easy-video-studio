from __future__ import annotations
import time
from dataclasses import dataclass

import cv2
import numpy as np

from . import blackwhite, float as float_effect, gamma, invert, mirror_x, mirror_y
from . import noise, painting, shake as shake_effect

SUPPORTED_EFFECT_TYPES = {
    "blackwhite",
    "float",
    "gamma",
    "invert",
    "mirror_x",
    "mirror_y",
    "noise",
    "painting",
    "shake",
}


@dataclass(frozen=True)
class OpenCVEffectMetrics:
    total_seconds: float = 0.0
    resize_seconds: float = 0.0
    motion_seconds: float = 0.0
    color_seconds: float = 0.0
    used_motion: bool = False
    used_color: bool = False


@dataclass(frozen=True)
class MotionFrameCacheEntry:
    expanded: np.ndarray
    base_map_x: np.ndarray
    base_map_y: np.ndarray


_STATIC_MOTION_CACHE: dict[tuple, MotionFrameCacheEntry] = {}
_STATIC_MOTION_CACHE_ORDER: list[tuple] = []
_STATIC_MOTION_CACHE_LIMIT = 32


def normalize_effects(
    elements: list[dict],
    visual_element: dict,
    enabled_track_ids: set[str] | None = None,
    track_order: dict[str, int] | None = None,
) -> list[dict]:
    """Collect visual effects that overlap one visual clip on the export timeline."""
    visual_id = str(visual_element.get("id", "")).strip()
    visual_start = float(visual_element.get("start", 0.0) or 0.0)
    visual_end = float(visual_element.get("end", visual_start) or visual_start)
    normalized: list[dict] = []
    for element in elements:
        if not isinstance(element, dict) or element.get("type") != "effect":
            continue
        sub_type = element.get("subType")
        if sub_type not in (None, "visual-effect"):
            continue
        track_id = element.get("trackId")
        if (
            enabled_track_ids
            and isinstance(track_id, str)
            and track_id not in enabled_track_ids
        ):
            continue
        effect_name = str(element.get("effectType") or "").strip()
        if effect_name not in SUPPORTED_EFFECT_TYPES:
            continue
        start = float(element.get("start", 0.0) or 0.0)
        end = float(element.get("end", start) or start)
        if max(end, start) <= visual_start or start >= visual_end:
            continue
        if (
            _resolve_effect_visual_target(
                elements,
                element,
                enabled_track_ids=enabled_track_ids,
                track_order=track_order,
            )
            != visual_id
        ):
            continue
        params = {}
        if isinstance(element.get("params"), dict):
            params = element["params"]
        elif isinstance(element.get("config"), dict):
            params = element["config"]
        normalized.append(
            {
                "effectType": effect_name,
                "start": start,
                "end": max(end, start),
                "params": params,
            }
        )
    normalized.sort(key=lambda effect: (float(effect["start"]), float(effect["end"])))
    return normalized


def get_active_effects(effects: list[dict], timeline_time: float) -> list[dict]:
    """Filter a visual's normalized effects down to those active on one frame."""
    return [
        effect
        for effect in effects
        if float(effect.get("start", 0.0) or 0.0)
        <= timeline_time
        < float(effect.get("end", 0.0) or 0.0)
    ]


def _get_overlap_duration(
    start_a: float,
    end_a: float,
    start_b: float,
    end_b: float,
) -> float:
    return max(0.0, min(end_a, end_b) - max(start_a, start_b))


def _track_distance(
    effect_track_id: str | None,
    visual_track_id: str | None,
    track_order: dict[str, int] | None,
) -> int:
    if not track_order or not effect_track_id or not visual_track_id:
        return 1_000_000
    effect_index = track_order.get(effect_track_id)
    visual_index = track_order.get(visual_track_id)
    if effect_index is None or visual_index is None:
        return 1_000_000
    return abs(effect_index - visual_index)


def _resolve_effect_visual_target(
    elements: list[dict],
    effect_element: dict,
    enabled_track_ids: set[str] | None = None,
    track_order: dict[str, int] | None = None,
) -> str | None:
    effect_start = float(effect_element.get("start", 0.0) or 0.0)
    effect_end = float(effect_element.get("end", effect_start) or effect_start)
    effect_track_id = (
        str(effect_element.get("trackId"))
        if isinstance(effect_element.get("trackId"), str)
        else None
    )

    candidates: list[tuple[int, float, float, str]] = []
    for element in elements:
        if not isinstance(element, dict) or element.get("type") not in {
            "image",
            "video",
        }:
            continue
        visual_id = str(element.get("id", "")).strip()
        if not visual_id:
            continue
        visual_track_id = (
            str(element.get("trackId"))
            if isinstance(element.get("trackId"), str)
            else None
        )
        if (
            enabled_track_ids
            and visual_track_id is not None
            and visual_track_id not in enabled_track_ids
        ):
            continue
        visual_start = float(element.get("start", 0.0) or 0.0)
        visual_end = float(element.get("end", visual_start) or visual_start)
        overlap = _get_overlap_duration(
            effect_start, effect_end, visual_start, visual_end
        )
        if overlap <= 0:
            continue
        candidates.append(
            (
                _track_distance(effect_track_id, visual_track_id, track_order),
                -overlap,
                abs(effect_start - visual_start),
                visual_id,
            )
        )

    if not candidates:
        return None

    candidates.sort()
    return candidates[0][3]


def _motion_padding(effects: list[dict], preview_scale: float) -> tuple[int, int]:
    """Estimate how much transparent margin motion effects need around the layer."""
    pad_x = 0
    pad_y = 0
    for effect in effects:
        effect_type = str(effect.get("effectType", "")).strip()
        if effect_type == "float":
            effect_pad_x, effect_pad_y = float_effect.padding(effect, preview_scale)
            pad_x = max(pad_x, effect_pad_x)
            pad_y = max(pad_y, effect_pad_y)
        elif effect_type == "shake":
            effect_pad_x, effect_pad_y = shake_effect.padding(effect, preview_scale)
            pad_x = max(pad_x, effect_pad_x)
            pad_y = max(pad_y, effect_pad_y)
    return (pad_x, pad_y)


def _motion_scale(effects: list[dict]) -> float:
    """Apply a small overscale so motion crops do not expose transparent borders."""
    scale = 1.0
    for effect in effects:
        effect_type = str(effect.get("effectType", "")).strip()
        if effect_type == "float":
            scale *= float_effect.scale_factor()
        elif effect_type == "shake":
            scale *= shake_effect.scale_factor()
    return max(scale, 1.0)


def _motion_offsets(
    effects: list[dict],
    timeline_time: float,
    preview_scale: float,
) -> tuple[float, float]:
    """Evaluate the combined motion offset of all active motion effects."""
    offset_x = 0.0
    offset_y = 0.0
    for effect in effects:
        effect_type = str(effect.get("effectType", "")).strip()
        raw_start = effect.get("start")
        effect_start = (
            float(raw_start)
            if isinstance(raw_start, (int, float))
            else float(timeline_time)
        )
        effect_time = max(timeline_time - effect_start, 0.0)
        if effect_type == "float":
            effect_offset_x, effect_offset_y = float_effect.offset(
                effect, effect_time, preview_scale
            )
            offset_x += effect_offset_x
            offset_y += effect_offset_y
        elif effect_type == "shake":
            effect_offset_x, effect_offset_y = shake_effect.offset(
                effect, effect_time, preview_scale
            )
            offset_x += effect_offset_x
            offset_y += effect_offset_y
    return (offset_x, offset_y)


def _motion_effect_signature(effects: list[dict]) -> tuple:
    """Build a stable cache signature for motion-heavy static image effects."""
    signature: list[tuple] = []
    for effect in effects:
        params = effect.get("params")
        if isinstance(params, dict):
            normalized_params = tuple(
                sorted(
                    (
                        str(key),
                        float(value) if isinstance(value, (int, float)) else str(value),
                    )
                    for key, value in params.items()
                )
            )
        else:
            normalized_params = tuple()
        signature.append(
            (
                str(effect.get("effectType", "")).strip(),
                float(effect.get("start", 0.0) or 0.0),
                float(effect.get("end", 0.0) or 0.0),
                normalized_params,
            )
        )
    return tuple(signature)


def _build_motion_cache_entry(
    resized: np.ndarray,
    motion_effects: list[dict],
    width: int,
    height: int,
    preview_scale: float,
) -> MotionFrameCacheEntry:
    """Precompute remap data reused across frames for static image motion."""
    pad_x, pad_y = _motion_padding(motion_effects, preview_scale)
    motion_scale = _motion_scale(motion_effects)
    scaled_width = max(int(round(width * motion_scale)), width)
    scaled_height = max(int(round(height * motion_scale)), height)
    scaled_frame = cv2.resize(
        resized,
        (scaled_width, scaled_height),
        interpolation=cv2.INTER_CUBIC,
    )
    expanded_height = max(height + pad_y * 2, scaled_height + pad_y * 2)
    expanded_width = max(width + pad_x * 2, scaled_width + pad_x * 2)
    expanded = np.zeros((expanded_height, expanded_width, 4), dtype=np.uint8)
    # Center the scaled frame inside the expanded motion canvas and clip the
    # copy window defensively so large overscales never produce negative slices.
    base_x = max((expanded_width - scaled_width) // 2, 0)
    base_y = max((expanded_height - scaled_height) // 2, 0)
    dest_left = max(base_x, 0)
    dest_top = max(base_y, 0)
    dest_right = min(base_x + scaled_width, expanded_width)
    dest_bottom = min(base_y + scaled_height, expanded_height)
    if dest_right <= dest_left or dest_bottom <= dest_top:
        raise RuntimeError(
            "Motion cache placement produced an empty destination window"
        )

    src_left = max(0, -base_x)
    src_top = max(0, -base_y)
    src_right = src_left + (dest_right - dest_left)
    src_bottom = src_top + (dest_bottom - dest_top)
    expanded[dest_top:dest_bottom, dest_left:dest_right] = scaled_frame[
        src_top:src_bottom,
        src_left:src_right,
    ]
    grid_x, grid_y = np.meshgrid(
        np.arange(width, dtype=np.float32),
        np.arange(height, dtype=np.float32),
    )
    return MotionFrameCacheEntry(
        expanded=expanded,
        base_map_x=grid_x + np.float32(pad_x),
        base_map_y=grid_y + np.float32(pad_y),
    )


def _static_motion_cache_key(
    cache_key: str,
    source_bgra: np.ndarray,
    motion_effects: list[dict],
    width: int,
    height: int,
    preview_scale: float,
) -> tuple:
    """Scope cached motion data to one source image, layout, and effect setup."""
    return (
        cache_key,
        int(source_bgra.__array_interface__["data"][0]),
        tuple(int(dimension) for dimension in source_bgra.shape),
        width,
        height,
        round(preview_scale, 4),
        _motion_effect_signature(motion_effects),
    )


def _get_motion_cache_entry(
    cache_key: str | None,
    source_bgra: np.ndarray,
    resized: np.ndarray,
    motion_effects: list[dict],
    width: int,
    height: int,
    preview_scale: float,
) -> MotionFrameCacheEntry:
    """Reuse precomputed motion data for static images when possible."""
    if not cache_key:
        return _build_motion_cache_entry(
            resized, motion_effects, width, height, preview_scale
        )
    key = _static_motion_cache_key(
        cache_key, source_bgra, motion_effects, width, height, preview_scale
    )
    cached_entry = _STATIC_MOTION_CACHE.get(key)
    if cached_entry is not None:
        return cached_entry

    cache_entry = _build_motion_cache_entry(
        resized, motion_effects, width, height, preview_scale
    )
    _STATIC_MOTION_CACHE[key] = cache_entry
    _STATIC_MOTION_CACHE_ORDER.append(key)
    while len(_STATIC_MOTION_CACHE_ORDER) > _STATIC_MOTION_CACHE_LIMIT:
        oldest_key = _STATIC_MOTION_CACHE_ORDER.pop(0)
        _STATIC_MOTION_CACHE.pop(oldest_key, None)
    return cache_entry


def _apply_color_effects(frame_bgra: np.ndarray, effects: list[dict]) -> np.ndarray:
    """Apply non-motion visual effects like invert, gamma, noise, or stylization."""
    frame = frame_bgra.copy()
    bgr = frame[:, :, :3]
    for effect in effects:
        effect_type = str(effect.get("effectType", "")).strip()
        if effect_type == "invert":
            bgr = invert.apply(bgr, effect)
        elif effect_type == "blackwhite":
            bgr = blackwhite.apply(bgr, effect)
        elif effect_type == "mirror_x":
            bgr = mirror_x.apply(bgr, effect)
        elif effect_type == "mirror_y":
            bgr = mirror_y.apply(bgr, effect)
        elif effect_type == "gamma":
            bgr = gamma.apply(bgr, effect)
        elif effect_type == "noise":
            bgr = noise.apply(bgr, effect)
        elif effect_type == "painting":
            bgr = painting.apply(bgr, effect)
    frame[:, :, :3] = bgr
    return frame


def render_visual_frame(
    source_bgra: np.ndarray,
    effects: list[dict],
    width: int,
    height: int,
    timeline_time: float,
    preview_scale: float,
    cache_key: str | None = None,
) -> tuple[np.ndarray, OpenCVEffectMetrics]:
    """Render one visual layer frame, including resize, motion, and color effects."""
    total_started_at = time.perf_counter()
    if width <= 0 or height <= 0:
        raise RuntimeError("Invalid layout size")

    resize_started_at = time.perf_counter()
    resized = cv2.resize(source_bgra, (width, height), interpolation=cv2.INTER_CUBIC)
    resize_seconds = max(time.perf_counter() - resize_started_at, 0.0)
    if not effects:
        return (
            resized,
            OpenCVEffectMetrics(
                total_seconds=max(time.perf_counter() - total_started_at, 0.0),
                resize_seconds=resize_seconds,
            ),
        )

    motion_effects = [
        effect
        for effect in effects
        if str(effect.get("effectType", "")).strip() in {"float", "shake"}
    ]
    frame = resized
    motion_seconds = 0.0
    if motion_effects:
        motion_started_at = time.perf_counter()
        motion_cache = _get_motion_cache_entry(
            cache_key,
            source_bgra,
            resized,
            motion_effects,
            width,
            height,
            preview_scale,
        )
        dx, dy = _motion_offsets(motion_effects, timeline_time, preview_scale)
        map_x = motion_cache.base_map_x - np.float32(dx)
        map_y = motion_cache.base_map_y - np.float32(dy)
        frame = cv2.remap(
            motion_cache.expanded,
            map_x,
            map_y,
            interpolation=cv2.INTER_CUBIC,
            borderMode=cv2.BORDER_CONSTANT,
            borderValue=(0, 0, 0, 0),
        )
        motion_seconds = max(time.perf_counter() - motion_started_at, 0.0)

    color_started_at = time.perf_counter()
    frame = _apply_color_effects(frame, effects)
    color_seconds = max(time.perf_counter() - color_started_at, 0.0)
    has_color_effects = any(
        str(effect.get("effectType", "")).strip()
        in {
            "invert",
            "blackwhite",
            "mirror_x",
            "mirror_y",
            "gamma",
            "noise",
            "painting",
        }
        for effect in effects
    )
    return (
        frame,
        OpenCVEffectMetrics(
            total_seconds=max(time.perf_counter() - total_started_at, 0.0),
            resize_seconds=resize_seconds,
            motion_seconds=motion_seconds,
            color_seconds=color_seconds,
            used_motion=bool(motion_effects),
            used_color=has_color_effects,
        ),
    )


def alpha_blend_bgra(
    canvas: np.ndarray,
    overlay: np.ndarray,
    x: int,
    y: int,
) -> None:
    """Composite one BGRA overlay onto the shared frame canvas."""
    if overlay.size == 0 or canvas.size == 0:
        return

    overlay_height, overlay_width = overlay.shape[:2]
    canvas_height, canvas_width = canvas.shape[:2]

    left = max(int(x), 0)
    top = max(int(y), 0)
    right = min(int(x) + overlay_width, canvas_width)
    bottom = min(int(y) + overlay_height, canvas_height)
    if right <= left or bottom <= top:
        return

    overlay_left = left - int(x)
    overlay_top = top - int(y)
    overlay_right = overlay_left + (right - left)
    overlay_bottom = overlay_top + (bottom - top)

    dest = canvas[top:bottom, left:right]
    src = overlay[overlay_top:overlay_bottom, overlay_left:overlay_right]
    alpha_channel = src[:, :, 3]
    alpha_min = int(alpha_channel.min())
    alpha_max = int(alpha_channel.max())
    # Most full-frame visuals are either fully opaque or fully transparent in a
    # cropped ROI. Handle those cases without per-pixel blending.
    if alpha_max == 0:
        return
    if alpha_min == 255:
        dest[:, :, :] = src
        return

    # For mixed-alpha overlays, OpenCV's masked ops are much faster here than
    # the previous float32 NumPy blend on every frame.
    src_rgb = src[:, :, :3]
    dest_rgb = dest[:, :, :3]
    inverse_alpha = cv2.bitwise_not(alpha_channel)
    background_rgb = cv2.bitwise_and(dest_rgb, dest_rgb, mask=inverse_alpha)
    foreground_rgb = cv2.bitwise_and(src_rgb, src_rgb, mask=alpha_channel)
    dest[:, :, :3] = cv2.add(background_rgb, foreground_rgb)
    dest[:, :, 3] = np.maximum(dest[:, :, 3], alpha_channel)
