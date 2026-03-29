import numpy as np
from moviepy import vfx
from PIL import Image

from .common import get_layout_box, preview_stage_metrics


def apply_effect(clip, effect_name: str | None):
    if not effect_name or effect_name == "none":
        return clip
    if effect_name == "blackwhite":
        return clip.with_effects([vfx.BlackAndWhite()])
    if effect_name == "invert":
        return clip.with_effects([vfx.InvertColors()])
    if effect_name == "mirror_x":
        return clip.with_effects([vfx.MirrorX()])
    if effect_name == "mirror_y":
        return clip.with_effects([vfx.MirrorY()])
    if effect_name == "gamma":
        return clip.with_effects([vfx.GammaCorrection(1.5)])
    if effect_name == "painting":
        return clip.with_effects([vfx.Painting()])
    if effect_name == "noise":
        return clip.with_effects([vfx.LumContrast(10, 0.1, 127)])
    return clip


def normalize_effects(
    elements, target_element_id: str, enabled_track_ids: set[str]
) -> list[dict]:
    if not isinstance(elements, list):
        return []
    allowed_types = {
        "blackwhite",
        "invert",
        "mirror_x",
        "mirror_y",
        "gamma",
        "painting",
        "noise",
        "shake",
        "float",
    }
    normalized = []
    for effect in elements:
        if not isinstance(effect, dict):
            continue
        if effect.get("type") != "effect" or effect.get("subType") != "visual-effect":
            continue
        if effect.get("targetElementId") != target_element_id:
            continue
        track_id = effect.get("trackId")
        if (
            isinstance(track_id, str)
            and enabled_track_ids
            and track_id not in enabled_track_ids
        ):
            continue
        effect_id = effect.get("id")
        effect_type = effect.get("effectType")
        if (
            not isinstance(effect_id, str)
            or not effect_id
            or not isinstance(effect_type, str)
            or effect_type not in allowed_types
        ):
            continue
        raw_start = effect.get("start")
        raw_end = effect.get("end")
        if not isinstance(raw_start, (int, float)) or not isinstance(
            raw_end, (int, float)
        ):
            continue
        start_time = float(raw_start)
        end_time = max(float(raw_end), start_time)
        if end_time - start_time <= 0.001:
            continue
        normalized.append(
            {
                "id": effect_id,
                "type": effect_type,
                "start": start_time,
                "end": end_time,
                "params": effect.get("params")
                if isinstance(effect.get("params"), dict)
                else {},
            }
        )
    normalized.sort(key=lambda item: (item["start"], item["end"], item["id"]))
    return normalized


def get_active_effects(effects: list[dict], timeline_time: float):
    return [
        effect
        for effect in effects
        if timeline_time >= effect["start"] - 0.0001
        and timeline_time <= effect["end"] + 0.0001
    ]


def build_effect_segments(start_time: float, end_time: float, effects: list[dict]):
    if end_time <= start_time:
        return []
    if not effects:
        return [(start_time, end_time, [])]

    boundaries = {start_time, end_time}
    for effect in effects:
        boundaries.add(max(min(effect["start"], end_time), start_time))
        boundaries.add(max(min(effect["end"], end_time), start_time))
    points = sorted(boundaries)
    segments = []
    for left, right in zip(points, points[1:]):
        if right - left <= 0.001:
            continue
        midpoint = (left + right) / 2
        segments.append((left, right, get_active_effects(effects, midpoint)))
    return segments or [(start_time, end_time, effects)]


def effect_param(effect: dict, key: str, fallback: float):
    params = effect.get("params")
    if not isinstance(params, dict):
        return fallback
    value = params.get(key)
    return float(value) if isinstance(value, (int, float)) else fallback


def compose_motion_transform(
    active_effects: list[dict],
    local_time: float,
    target_resolution: tuple[int, int],
):
    translate_x = 0.0
    translate_y = 0.0
    scale = 1.0
    preview_scale = preview_stage_metrics(target_resolution)["scale"]

    for effect in active_effects:
        effect_type = effect.get("type")
        effect_local_time = max(local_time - float(effect.get("start", 0.0)), 0.0)
        if effect_type == "shake":
            amplitude = effect_param(effect, "amplitude", 8.0) * preview_scale
            speed = effect_param(effect, "speed", 7.0)
            translate_x += np.sin(effect_local_time * speed * np.pi * 2) * amplitude
            translate_y += (
                np.cos(effect_local_time * speed * np.pi * 2) * amplitude * 0.45
            )
            scale *= 1.03
        elif effect_type == "float":
            amplitude_x = effect_param(effect, "amplitudeX", 12.0) * preview_scale
            amplitude_y = effect_param(effect, "amplitudeY", 8.0) * preview_scale
            speed = effect_param(effect, "speed", 1.4)
            translate_x += np.sin(effect_local_time * speed * np.pi * 2) * amplitude_x
            translate_y += np.cos(effect_local_time * speed * np.pi * 2) * amplitude_y
            scale *= 1.02

    return {"x": translate_x, "y": translate_y, "scale": scale}


def _apply_motion_affine(
    frame: np.ndarray, offset_x: float, offset_y: float, scale: float
):
    if abs(offset_x) <= 0.001 and abs(offset_y) <= 0.001 and abs(scale - 1.0) <= 0.001:
        return frame

    frame_array = np.asarray(frame)
    frame_height, frame_width = frame_array.shape[:2]
    center_x = frame_width / 2
    center_y = frame_height / 2
    inverse_scale = 1.0 / max(scale, 0.01)
    affine = (
        inverse_scale,
        0,
        center_x - (center_x * inverse_scale) - offset_x,
        0,
        inverse_scale,
        center_y - (center_y * inverse_scale) - offset_y,
    )

    if frame_array.ndim == 2:
        mask_frame = np.clip(frame_array * 255.0, 0, 255).astype(np.uint8)
        transformed = Image.fromarray(mask_frame, mode="L").transform(
            (frame_width, frame_height),
            Image.Transform.AFFINE,
            affine,
            resample=Image.Resampling.BILINEAR,
            fillcolor=0,
        )
        return np.asarray(transformed).astype(np.float32) / 255.0

    image_frame = np.clip(frame_array, 0, 255).astype(np.uint8, copy=False)
    frame_image = Image.fromarray(image_frame)
    transformed = frame_image.transform(
        (frame_width, frame_height),
        Image.Transform.AFFINE,
        affine,
        resample=Image.Resampling.BICUBIC,
        fillcolor=tuple(0 for _ in frame_image.getbands()),
    )
    return np.asarray(transformed)


def apply_effect_stack(
    clip,
    active_effects: list[dict],
    segment_offset: float,
    layout_box: dict | None,
    target_resolution: tuple[int, int],
):
    processed_clip = clip
    for effect in active_effects:
        effect_type = effect.get("type")
        if effect_type in {
            "blackwhite",
            "invert",
            "mirror_x",
            "mirror_y",
            "gamma",
            "painting",
            "noise",
        }:
            processed_clip = apply_effect(processed_clip, effect_type)

    motion_effects = [
        effect for effect in active_effects if effect.get("type") in {"shake", "float"}
    ]
    if not motion_effects:
        return processed_clip

    if layout_box is None:
        base_width, base_height = target_resolution
        base_x = 0.0
        base_y = 0.0
    else:
        base_width = layout_box["width"]
        base_height = layout_box["height"]
        base_x = float(layout_box["x"])
        base_y = float(layout_box["y"])

    overscan_scale = 1.06
    processed_clip = processed_clip.resized(overscan_scale)
    extra_x = max((processed_clip.w - base_width) / 2, 0)
    extra_y = max((processed_clip.h - base_height) / 2, 0)
    base_position = (base_x - extra_x, base_y - extra_y)

    def motion_frame_at_time(get_frame, t):
        transform = compose_motion_transform(
            motion_effects, segment_offset + t, target_resolution
        )
        return _apply_motion_affine(
            get_frame(t),
            transform["x"],
            transform["y"],
            transform["scale"],
        )

    processed_clip = processed_clip.transform(
        motion_frame_at_time,
        apply_to=["mask"],
    )

    return processed_clip.with_position(base_position)


def prepare_visual_clip(clip, target_resolution: tuple[int, int]):
    clip = clip.resized(height=target_resolution[1])
    if clip.w < target_resolution[0]:
        clip = clip.resized(width=target_resolution[0])
    clip = clip.cropped(
        x_center=clip.w / 2,
        y_center=clip.h / 2,
        width=target_resolution[0],
        height=target_resolution[1],
    )
    return clip


def prepare_visual_clip_for_style(
    clip,
    target_resolution: tuple[int, int],
    style: dict | None,
    active_effects: list[dict],
    segment_offset: float,
):
    layout_box = get_layout_box(style, target_resolution)
    if layout_box is None:
        return apply_effect_stack(
            prepare_visual_clip(clip, target_resolution),
            active_effects,
            segment_offset,
            None,
            target_resolution,
        )

    return apply_effect_stack(
        clip.resized(
            new_size=(layout_box["width"], layout_box["height"])
        ).with_position((layout_box["x"], layout_box["y"])),
        active_effects,
        segment_offset,
        layout_box,
        target_resolution,
    )
