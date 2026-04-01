from __future__ import annotations

import json
import os
import shutil
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from typing import Callable, Literal, cast

import cv2
import numpy as np
from moviepy import AudioFileClip, CompositeAudioClip, VideoClip, VideoFileClip
from proglog import ProgressBarLogger

from .animations import (
    apply_frame_luma,
    apply_frame_opacity,
    resolve_visual_transition_factors,
)
from .caption import CaptionOverlay, build_caption_overlays
from .common import (
    download_if_url,
    get_layout_box,
    parse_resolution,
    preview_stage_metrics,
    resolve_element_path,
    resolve_export_output_path,
    select_video_codec,
)
from .effects import (
    OpenCVEffectMetrics,
    alpha_blend_bgra,
    get_active_effects,
    normalize_effects,
    render_visual_frame,
)


class MoviePyRenderUnsupported(RuntimeError):
    pass


@dataclass(frozen=True)
class EncoderSettings:
    codec: str
    encoder_mode: str
    preset: str
    threads: int


@dataclass
class SceneBuildMetrics:
    total_seconds: float = 0.0
    visual_seconds: float = 0.0
    visual_image_load_seconds: float = 0.0
    visual_video_open_seconds: float = 0.0
    caption_seconds: float = 0.0
    audio_seconds: float = 0.0


@dataclass
class ComposeMetrics:
    frame_count: int = 0
    total_seconds: float = 0.0
    visual_total_seconds: float = 0.0
    visual_decode_seconds: float = 0.0
    visual_effect_seconds: float = 0.0
    opencv_total_seconds: float = 0.0
    opencv_resize_seconds: float = 0.0
    opencv_motion_seconds: float = 0.0
    opencv_color_seconds: float = 0.0
    visual_blend_seconds: float = 0.0
    opencv_frame_count: int = 0
    opencv_motion_frame_count: int = 0
    opencv_color_frame_count: int = 0
    caption_total_seconds: float = 0.0
    caption_blend_seconds: float = 0.0
    lock: threading.Lock = field(default_factory=threading.Lock)

    def record(
        self,
        compose_seconds: float,
        visual_total_seconds: float,
        visual_decode_seconds: float,
        visual_effect_seconds: float,
        opencv_metrics: OpenCVEffectMetrics,
        visual_blend_seconds: float,
        caption_total_seconds: float,
        caption_blend_seconds: float,
    ) -> None:
        with self.lock:
            self.frame_count += 1
            self.total_seconds += compose_seconds
            self.visual_total_seconds += visual_total_seconds
            self.visual_decode_seconds += visual_decode_seconds
            self.visual_effect_seconds += visual_effect_seconds
            self.opencv_total_seconds += opencv_metrics.total_seconds
            self.opencv_resize_seconds += opencv_metrics.resize_seconds
            self.opencv_motion_seconds += opencv_metrics.motion_seconds
            self.opencv_color_seconds += opencv_metrics.color_seconds
            self.visual_blend_seconds += visual_blend_seconds
            if opencv_metrics.total_seconds > 0:
                self.opencv_frame_count += 1
            if opencv_metrics.used_motion:
                self.opencv_motion_frame_count += 1
            if opencv_metrics.used_color:
                self.opencv_color_frame_count += 1
            self.caption_total_seconds += caption_total_seconds
            self.caption_blend_seconds += caption_blend_seconds


@dataclass
class VisualSource:
    element_id: str
    track_id: str | None
    source_type: str
    path: str
    start: float
    end: float
    trim_start: float
    layout: dict[str, int]
    effects: list[dict]
    z_index: int
    preview_scale: float
    transition_start: dict[str, str | float] | None = None
    transition_end: dict[str, str | float] | None = None
    image_bgra: np.ndarray | None = None
    video_clip: VideoFileClip | None = None
    static_frame_cache: np.ndarray | None = None

    def active_at(self, timeline_time: float) -> bool:
        start_duration = 0.0
        end_duration = 0.0
        if self.transition_start is not None:
            try:
                start_duration = max(
                    float(self.transition_start.get("duration", 0.0) or 0.0), 0.0
                )
            except (TypeError, ValueError):
                start_duration = 0.0
        if self.transition_end is not None:
            try:
                end_duration = max(
                    float(self.transition_end.get("duration", 0.0) or 0.0), 0.0
                )
            except (TypeError, ValueError):
                end_duration = 0.0
        return (
            (self.start - start_duration) <= timeline_time < (self.end + end_duration)
        )


@dataclass
class Scene:
    visuals: list[VisualSource]
    captions: list[CaptionOverlay]
    audio_clips: list
    output_path: str
    work_dir: str
    duration: float
    fps: int
    target_resolution: tuple[int, int]
    background_bgra: tuple[int, int, int, int]
    build_metrics: SceneBuildMetrics
    compose_metrics: ComposeMetrics = field(default_factory=ComposeMetrics)
    closed_resources: list = field(default_factory=list)
    visual_executor: ThreadPoolExecutor | None = None

    def close(self) -> None:
        if self.visual_executor is not None:
            self.visual_executor.shutdown(wait=True)
        for resource in self.closed_resources:
            try:
                resource.close()
            except Exception:
                pass


def _log_timing_step(step_name: str, started_at: float) -> float:
    """Print one named timing checkpoint and return its elapsed duration."""
    elapsed = max(time.perf_counter() - started_at, 0.0)
    print(f"[render-timing] {step_name}: {elapsed:.3f}s")
    return elapsed


def _resolve_quality_preset(codec: str, quality: str) -> str:
    """Translate app quality presets into encoder-specific preset names."""
    if codec == "libx264":
        return {"draft": "ultrafast", "balanced": "medium", "high": "slow"}.get(
            quality, "medium"
        )
    return {"draft": "p1", "balanced": "p4", "high": "p6"}.get(quality, "p4")


def _resolve_thread_count(config: dict) -> int:
    """Choose a conservative worker count for encode and render side thread pools."""
    configured_threads = config.get("threads") if isinstance(config, dict) else None
    cpu_count = max(1, os.cpu_count() or 4)
    if isinstance(configured_threads, (int, float)) and int(configured_threads) > 0:
        return max(1, min(int(configured_threads), cpu_count))
    if cpu_count <= 4:
        return max(cpu_count - 1, 1)
    return min(max(int(round(cpu_count * 0.75)), 4), 16)


def build_encoder_settings(config: dict) -> EncoderSettings:
    """Choose the final encoder configuration used by MoviePy and FFmpeg."""
    force_cpu = bool(config.get("_forceCpuEncoder"))
    codec, encoder_mode = (
        ("libx264", "cpu:fallback") if force_cpu else select_video_codec(config)
    )
    quality = str(config.get("quality", "balanced"))
    return EncoderSettings(
        codec=codec,
        encoder_mode=encoder_mode,
        preset=_resolve_quality_preset(codec, quality),
        threads=_resolve_thread_count(config),
    )


def _enabled_track_ids(project: dict) -> set[str]:
    """Read the timeline track toggles so disabled tracks do not enter the render scene."""
    timeline_tracks = project.get("config", {}).get("timelineTracks", [])
    return {
        str(track.get("id"))
        for track in timeline_tracks
        if isinstance(track, dict)
        and isinstance(track.get("id"), str)
        and track.get("enabled", True) is not False
    }


def _active_project_elements(project: dict, enabled_tracks: set[str]) -> list[dict]:
    """Filter project elements down to those that live on enabled tracks."""
    elements = project.get("elements", [])
    return [
        element
        for element in elements
        if isinstance(element, dict)
        and (
            not isinstance(element.get("trackId"), str)
            or element.get("trackId") in enabled_tracks
        )
    ]


def _load_image_bgra(path: str) -> np.ndarray:
    """Load an image file into BGRA because the compositor runs in OpenCV space."""
    encoded = np.fromfile(path, dtype=np.uint8)
    image = cv2.imdecode(encoded, cv2.IMREAD_UNCHANGED)
    if image is None:
        raise RuntimeError(f"Failed to decode image: {path}")
    if image.ndim == 2:
        return cv2.cvtColor(image, cv2.COLOR_GRAY2BGRA)
    if image.shape[2] == 3:
        return cv2.cvtColor(image, cv2.COLOR_BGR2BGRA)
    return image


def _resolve_visual_layout(
    element: dict,
    target_resolution: tuple[int, int],
) -> dict[str, int]:
    """Resolve one visual element into its absolute export-time layout box."""
    layout = get_layout_box(
        element.get("style") if isinstance(element.get("style"), dict) else None,
        target_resolution,
    )
    if layout is not None:
        return {
            "x": int(layout["x"]),
            "y": int(layout["y"]),
            "width": max(int(layout["width"]), 1),
            "height": max(int(layout["height"]), 1),
        }
    return {
        "x": 0,
        "y": 0,
        "width": int(target_resolution[0]),
        "height": int(target_resolution[1]),
    }


def _resolve_visual_timing(element: dict) -> tuple[float, float, float]:
    """Normalize element timing, including trim ranges, into export-safe values."""
    start = float(element.get("start", 0.0) or 0.0)
    end = float(element.get("end", start) or start)
    trim_start = float(element.get("trimStart", 0.0) or 0.0)
    trim_end = float(element.get("trimEnd", trim_start) or trim_start)
    requested_duration = max(end - start, 0.0)
    if trim_end > trim_start:
        requested_duration = min(requested_duration, trim_end - trim_start)
    return (start, start + requested_duration, trim_start)


def _resolve_transition_config(
    value: object, *, edge: Literal["start", "end"]
) -> dict[str, str | float] | None:
    """Normalize transition configs that affect visual alpha/luma/position."""
    if not isinstance(value, dict):
        return None
    transition_type = str(value.get("type") or "").strip().lower()
    if transition_type in {"", "none"}:
        return None
    if transition_type in {"crossfade", "cross-fade"}:
        transition_type = "fadein" if edge == "start" else "fadeout"
    elif transition_type == "slide":
        transition_type = "fadein" if edge == "start" else "fadeout"
    raw_duration = value.get("duration")
    duration = float(raw_duration) if isinstance(raw_duration, (int, float)) else 0.0
    if duration <= 0:
        return None
    return {"type": transition_type, "duration": duration}


def _pair_neighbor_transitions(visuals: list[VisualSource]) -> None:
    """Mirror one-sided transitions across contiguous clips on the same track."""
    timeline_tolerance = 1e-3
    visuals_by_track: dict[str, list[VisualSource]] = {}
    for visual in visuals:
        track_key = visual.track_id or "__default__"
        visuals_by_track.setdefault(track_key, []).append(visual)

    for track_visuals in visuals_by_track.values():
        ordered = sorted(track_visuals, key=lambda item: (item.start, item.z_index))
        for index in range(len(ordered) - 1):
            current = ordered[index]
            following = ordered[index + 1]
            if abs(current.end - following.start) > timeline_tolerance:
                continue
            if (
                current.transition_end is None
                and following.transition_start is not None
            ):
                current.transition_end = dict(following.transition_start)
            elif (
                current.transition_end is not None
                and following.transition_start is None
            ):
                following.transition_start = dict(current.transition_end)


def _build_visual_sources(
    project: dict,
    elements: list[dict],
    enabled_tracks: set[str],
    target_resolution: tuple[int, int],
    progress_callback: Callable[[dict], None] | None,
) -> tuple[list[VisualSource], list, float, float, float]:
    """Build the timed visual source list consumed by the frame compositor."""
    asset_map = {
        str(asset.get("id")): asset
        for asset in project.get("assets", [])
        if isinstance(asset, dict) and isinstance(asset.get("id"), str)
    }
    preview_scale = preview_stage_metrics(target_resolution)["scale"]
    visuals: list[VisualSource] = []
    closed_resources: list = []
    total_started_at = time.perf_counter()
    image_load_seconds = 0.0
    video_open_seconds = 0.0
    visual_elements = [
        element for element in elements if element.get("type") in {"image", "video"}
    ]
    total_visuals = max(len(visual_elements), 1)

    for index, element in enumerate(visual_elements):
        if progress_callback:
            percent = 8 + int(round(((index + 1) / total_visuals) * 12))
            progress_callback(
                {
                    "stage": "preparing",
                    "message": f"Preparing visual sources... {index + 1}/{total_visuals}",
                    "percent": min(percent, 20),
                }
            )
        path = resolve_element_path(element, asset_map)
        if not path:
            continue
        resolved_path = download_if_url(path)
        start, end, trim_start = _resolve_visual_timing(element)
        if end <= start:
            continue
        layout = _resolve_visual_layout(element, target_resolution)
        effects = normalize_effects(
            elements,
            element,
            enabled_tracks,
        )
        source_type = str(element.get("type"))
        source = VisualSource(
            element_id=str(element.get("id", f"visual-{index}")),
            track_id=(
                str(element.get("trackId"))
                if isinstance(element.get("trackId"), str)
                else None
            ),
            source_type=source_type,
            path=resolved_path,
            start=start,
            end=end,
            trim_start=trim_start,
            layout=layout,
            effects=effects,
            z_index=index,
            preview_scale=preview_scale,
            transition_start=_resolve_transition_config(
                element.get("transitionStart"),
                edge="start",
            ),
            transition_end=_resolve_transition_config(
                element.get("transitionEnd"),
                edge="end",
            ),
        )
        if source_type == "image":
            image_started_at = time.perf_counter()
            source.image_bgra = _load_image_bgra(resolved_path)
            image_load_seconds += max(time.perf_counter() - image_started_at, 0.0)
            if not effects:
                source.static_frame_cache = cv2.resize(
                    source.image_bgra,
                    (layout["width"], layout["height"]),
                    interpolation=cv2.INTER_CUBIC,
                )
        else:
            video_started_at = time.perf_counter()
            video_clip = VideoFileClip(resolved_path, audio=False)
            video_open_seconds += max(time.perf_counter() - video_started_at, 0.0)
            source.video_clip = video_clip
            closed_resources.append(video_clip)
        visuals.append(source)

    visuals.sort(key=lambda item: (item.start, item.z_index))
    _pair_neighbor_transitions(visuals)
    return (
        visuals,
        closed_resources,
        max(time.perf_counter() - total_started_at, 0.0),
        image_load_seconds,
        video_open_seconds,
    )


def _build_caption_layers(
    elements: list[dict],
    target_resolution: tuple[int, int],
    progress_callback: Callable[[dict], None] | None,
) -> tuple[list[CaptionOverlay], float]:
    """Raster caption elements up front so the frame loop only blends bitmaps."""
    started_at = time.perf_counter()
    captions = [element for element in elements if element.get("type") == "caption"]
    overlays: list[CaptionOverlay] = []
    total = max(len(captions), 1)
    for index, caption in enumerate(captions):
        if progress_callback and captions:
            percent = 21 + int(round(((index + 1) / total) * 9))
            progress_callback(
                {
                    "stage": "preparing",
                    "message": f"Rasterizing captions with Skia... {index + 1}/{total}",
                    "percent": min(percent, 30),
                }
            )
        overlays.extend(build_caption_overlays(caption, target_resolution))
    overlays.sort(key=lambda item: (item.start, item.end))
    return overlays, max(time.perf_counter() - started_at, 0.0)


def _clip_audio_range(clip, start_time: float, end_time: float):
    """Cut one MoviePy audio clip to the exact range required on the timeline."""
    if end_time <= start_time:
        return None
    try:
        return clip.subclipped(start_time, end_time)
    except Exception:
        return None


def _build_audio_layers(
    project: dict, elements: list[dict]
) -> tuple[list, list, float]:
    """Collect audio and video-backed audio tracks into MoviePy audio clips."""
    asset_map = {
        str(asset.get("id")): asset
        for asset in project.get("assets", [])
        if isinstance(asset, dict) and isinstance(asset.get("id"), str)
    }
    audio_clips: list = []
    closed_resources: list = []
    started_at = time.perf_counter()

    for element in elements:
        element_type = element.get("type")
        if element_type not in {"audio", "video"}:
            continue
        path = resolve_element_path(element, asset_map)
        if not path:
            continue
        resolved_path = download_if_url(path)
        start = float(element.get("start", 0.0) or 0.0)
        end = float(element.get("end", start) or start)
        trim_start = float(element.get("trimStart", 0.0) or 0.0)
        trim_end = float(element.get("trimEnd", trim_start) or trim_start)
        requested_duration = max(end - start, 0.0)
        if requested_duration <= 0:
            continue
        actual_end = (
            trim_start + requested_duration
            if trim_end <= trim_start
            else min(trim_end, trim_start + requested_duration)
        )
        if actual_end <= trim_start or bool(element.get("muted")):
            continue
        volume = float(element.get("volume", 100.0) or 100.0) / 100.0
        if volume <= 0:
            continue

        if element_type == "audio":
            base_clip = AudioFileClip(resolved_path)
            closed_resources.append(base_clip)
            audio_clip = _clip_audio_range(base_clip, trim_start, actual_end)
        else:
            video_clip = VideoFileClip(resolved_path)
            closed_resources.append(video_clip)
            if video_clip.audio is None:
                continue
            audio_clip = _clip_audio_range(video_clip.audio, trim_start, actual_end)
        if audio_clip is None:
            continue
        audio_clip = audio_clip.with_start(start)
        if volume != 1.0:
            audio_clip = audio_clip.with_volume_scaled(volume)
        audio_clips.append(audio_clip)

    return audio_clips, closed_resources, max(time.perf_counter() - started_at, 0.0)


def build_scene(
    project: dict,
    config: dict,
    progress_callback: Callable[[dict], None] | None = None,
) -> Scene:
    """Materialize the render scene: visuals, captions, audio, timing, and output."""
    started_at = time.perf_counter()
    target_resolution = parse_resolution(config)
    fps = max(int(config.get("fps", 30) or 30), 1)
    enabled_tracks = _enabled_track_ids(project)
    elements = _active_project_elements(project, enabled_tracks)

    (
        visuals,
        visual_resources,
        visual_seconds,
        visual_image_load_seconds,
        visual_video_open_seconds,
    ) = _build_visual_sources(
        project,
        elements,
        enabled_tracks,
        target_resolution,
        progress_callback,
    )
    captions, caption_seconds = _build_caption_layers(
        elements, target_resolution, progress_callback
    )
    audio_clips, audio_resources, audio_seconds = _build_audio_layers(project, elements)
    output_path = resolve_export_output_path(config)
    work_dir = str(config.get("_renderWorkDir") or os.path.dirname(output_path) or ".")
    os.makedirs(work_dir, exist_ok=True)

    duration = max(
        [0.0]
        + [visual.end for visual in visuals]
        + [caption.end for caption in captions]
        + [
            float(element.get("end", 0.0) or 0.0)
            for element in elements
            if element.get("type") in {"audio", "video"}
        ]
    )

    background_color = str(config.get("backgroundColor", "#000000")).strip().lstrip("#")
    if len(background_color) == 6:
        red = int(background_color[0:2], 16)
        green = int(background_color[2:4], 16)
        blue = int(background_color[4:6], 16)
    else:
        red = green = blue = 0

    return Scene(
        visuals=visuals,
        captions=captions,
        audio_clips=audio_clips,
        output_path=output_path,
        work_dir=work_dir,
        duration=max(duration, 0.05),
        fps=fps,
        target_resolution=target_resolution,
        background_bgra=(blue, green, red, 255),
        build_metrics=SceneBuildMetrics(
            total_seconds=max(time.perf_counter() - started_at, 0.0),
            visual_seconds=visual_seconds,
            visual_image_load_seconds=visual_image_load_seconds,
            visual_video_open_seconds=visual_video_open_seconds,
            caption_seconds=caption_seconds,
            audio_seconds=audio_seconds,
        ),
        closed_resources=[*visual_resources, *audio_resources],
    )


def _frame_for_visual(
    source: VisualSource,
    timeline_time: float,
) -> tuple[np.ndarray, float, float, OpenCVEffectMetrics]:
    """Render one visual layer for one timeline position and report timing breakdowns."""
    if source.static_frame_cache is not None and not source.effects:
        return source.static_frame_cache, 0.0, 0.0, OpenCVEffectMetrics()

    decode_started_at = time.perf_counter()
    if source.source_type == "image":
        if source.image_bgra is None:
            raise RuntimeError(f"Image source not loaded: {source.path}")
        frame_bgra = source.image_bgra
    else:
        if source.video_clip is None:
            raise RuntimeError(f"Video source not loaded: {source.path}")
        local_time = min(
            max(timeline_time - source.start, 0.0),
            max(source.end - source.start - 1.0 / 240.0, 0.0),
        )
        frame_rgb = source.video_clip.get_frame(source.trim_start + local_time)
        frame_bgra = cv2.cvtColor(frame_rgb, cv2.COLOR_RGB2BGRA)
    decode_seconds = max(time.perf_counter() - decode_started_at, 0.0)

    active_effects = get_active_effects(source.effects, timeline_time)
    if (
        source.source_type == "image"
        and not active_effects
        and source.static_frame_cache is not None
    ):
        return source.static_frame_cache, decode_seconds, 0.0, OpenCVEffectMetrics()
    effect_started_at = time.perf_counter()
    frame, opencv_metrics = render_visual_frame(
        frame_bgra,
        active_effects,
        source.layout["width"],
        source.layout["height"],
        timeline_time,
        source.preview_scale,
        cache_key=source.element_id if source.source_type == "image" else None,
    )
    effect_seconds = max(time.perf_counter() - effect_started_at, 0.0)
    return frame, decode_seconds, effect_seconds, opencv_metrics


def _compose_canvas(scene: Scene, timeline_time: float) -> np.ndarray:
    """Compose one final RGB output frame from active visuals and caption overlays."""
    compose_started_at = time.perf_counter()
    width, height = scene.target_resolution
    background = scene.background_bgra
    canvas = np.empty((height, width, 4), dtype=np.uint8)
    canvas[:, :, 0] = background[0]
    canvas[:, :, 1] = background[1]
    canvas[:, :, 2] = background[2]
    canvas[:, :, 3] = background[3]

    visual_total_seconds = 0.0
    visual_decode_seconds = 0.0
    visual_effect_seconds = 0.0
    visual_blend_seconds = 0.0
    frame_opencv_metrics = OpenCVEffectMetrics()
    active_visuals = [
        visual for visual in scene.visuals if visual.active_at(timeline_time)
    ]
    visual_results: list[
        tuple[np.ndarray, float, float, OpenCVEffectMetrics, float, VisualSource]
    ] = []
    if scene.visual_executor is not None and len(active_visuals) > 1:
        futures = []
        for visual in active_visuals:
            visual_started_at = time.perf_counter()
            future = scene.visual_executor.submit(
                _frame_for_visual, visual, timeline_time
            )
            futures.append((visual, visual_started_at, future))
        for visual, visual_started_at, future in futures:
            frame, decode_seconds, effect_seconds, opencv_metrics = future.result()
            visual_results.append(
                (
                    frame,
                    decode_seconds,
                    effect_seconds,
                    opencv_metrics,
                    max(time.perf_counter() - visual_started_at, 0.0),
                    visual,
                )
            )
    else:
        for visual in active_visuals:
            visual_started_at = time.perf_counter()
            frame, decode_seconds, effect_seconds, opencv_metrics = _frame_for_visual(
                visual, timeline_time
            )
            visual_results.append(
                (
                    frame,
                    decode_seconds,
                    effect_seconds,
                    opencv_metrics,
                    max(time.perf_counter() - visual_started_at, 0.0),
                    visual,
                )
            )

    for (
        frame,
        decode_seconds,
        effect_seconds,
        opencv_metrics,
        visual_elapsed_seconds,
        visual,
    ) in visual_results:
        transition_factors = resolve_visual_transition_factors(
            timeline_time=timeline_time,
            start=visual.start,
            end=visual.end,
            transition_start=visual.transition_start,
            transition_end=visual.transition_end,
        )
        frame_to_blend = apply_frame_luma(frame, transition_factors.luma)
        frame_to_blend = apply_frame_opacity(frame_to_blend, transition_factors.opacity)
        blend_started_at = time.perf_counter()
        alpha_blend_bgra(
            canvas,
            frame_to_blend,
            visual.layout["x"],
            visual.layout["y"],
        )
        blend_seconds = max(time.perf_counter() - blend_started_at, 0.0)
        visual_total_seconds += visual_elapsed_seconds
        visual_decode_seconds += decode_seconds
        visual_effect_seconds += effect_seconds
        visual_blend_seconds += blend_seconds
        frame_opencv_metrics = OpenCVEffectMetrics(
            total_seconds=frame_opencv_metrics.total_seconds
            + opencv_metrics.total_seconds,
            resize_seconds=frame_opencv_metrics.resize_seconds
            + opencv_metrics.resize_seconds,
            motion_seconds=frame_opencv_metrics.motion_seconds
            + opencv_metrics.motion_seconds,
            color_seconds=frame_opencv_metrics.color_seconds
            + opencv_metrics.color_seconds,
            used_motion=frame_opencv_metrics.used_motion or opencv_metrics.used_motion,
            used_color=frame_opencv_metrics.used_color or opencv_metrics.used_color,
        )

    caption_total_seconds = 0.0
    caption_blend_seconds = 0.0
    for caption in scene.captions:
        if caption.start <= timeline_time < caption.end:
            caption_started_at = time.perf_counter()
            blend_started_at = time.perf_counter()
            alpha_blend_bgra(
                canvas, caption.image, caption.position[0], caption.position[1]
            )
            blend_seconds = max(time.perf_counter() - blend_started_at, 0.0)
            caption_total_seconds += max(time.perf_counter() - caption_started_at, 0.0)
            caption_blend_seconds += blend_seconds

    scene.compose_metrics.record(
        compose_seconds=max(time.perf_counter() - compose_started_at, 0.0),
        visual_total_seconds=visual_total_seconds,
        visual_decode_seconds=visual_decode_seconds,
        visual_effect_seconds=visual_effect_seconds,
        opencv_metrics=frame_opencv_metrics,
        visual_blend_seconds=visual_blend_seconds,
        caption_total_seconds=caption_total_seconds,
        caption_blend_seconds=caption_blend_seconds,
    )

    return np.ascontiguousarray(canvas[:, :, :3][:, :, ::-1])


class MoviePyProgressLogger(ProgressBarLogger):
    def __init__(
        self,
        total_duration: float,
        fps: int,
        progress_callback: Callable[[dict], None] | None,
    ) -> None:
        super().__init__()
        self.total_duration = max(total_duration, 0.001)
        self.fps = max(fps, 1)
        self.progress_callback = progress_callback
        self.started_at = time.perf_counter()
        self.first_frame_logged = False
        self.logged_thresholds: set[float] = set()
        self.stage_thresholds = [0.0, 0.25, 0.5, 0.75, 0.95]
        self.last_percent = 35
        self.last_index = 0

    def bars_callback(
        self,
        bar: str,
        attr: str,
        value,
        old_value=None,
    ) -> None:
        super().bars_callback(bar, attr, value, old_value)
        if bar != "frame_index" or attr != "index":
            return
        total = int(self.bars.get("frame_index", {}).get("total") or 0)
        if total <= 0:
            return
        index = max(int(value), 0)
        self.last_index = index
        progress = min(max(index / max(total, 1), 0.0), 1.0)
        elapsed = max(time.perf_counter() - self.started_at, 0.0)
        fps_measured = index / elapsed if elapsed > 0 else 0.0
        speed = fps_measured / self.fps if self.fps > 0 else 0.0

        if index > 0 and not self.first_frame_logged:
            self.first_frame_logged = True
            print(
                "[moviepy-timing] "
                f"first_frame elapsed={elapsed:.3f}s frame={index} "
                f"fps={fps_measured:.2f} speed={speed:.3f}x"
            )

        for threshold in self.stage_thresholds:
            if progress + 1e-9 < threshold or threshold in self.logged_thresholds:
                continue
            encoded_seconds = progress * self.total_duration
            label = f"{int(threshold * 100)}%" if threshold > 0 else "0%"
            print(
                "[moviepy-timing] "
                f"checkpoint={label} elapsed={elapsed:.3f}s "
                f"encoded={encoded_seconds:.3f}s frame={index} "
                f"fps={fps_measured:.2f} speed={speed:.3f}x"
            )
            self.logged_thresholds.add(threshold)

        percent = 35 + int(round(progress * 60))
        if self.progress_callback and percent > self.last_percent:
            self.last_percent = percent
            self.progress_callback(
                {
                    "stage": "encoding",
                    "message": f"Rendering with MoviePy... {percent}%",
                    "percent": percent,
                }
            )

    def print_summary(self) -> None:
        elapsed = max(time.perf_counter() - self.started_at, 0.0)
        fps_measured = self.last_index / elapsed if elapsed > 0 else 0.0
        speed = fps_measured / self.fps if self.fps > 0 else 0.0
        print(
            "[moviepy-timing] summary "
            f"elapsed={elapsed:.3f}s frame={self.last_index} "
            f"fps={fps_measured:.2f} speed={speed:.3f}x"
        )


def _render_moviepy(
    scene: Scene,
    encoder_settings: EncoderSettings,
    progress_callback: Callable[[dict], None] | None,
) -> None:
    """Drive MoviePy and FFmpeg to encode the fully composed scene into the output file."""
    logger = MoviePyProgressLogger(scene.duration, scene.fps, progress_callback)
    render_clip = cast(
        VideoClip,
        VideoClip(
            lambda t: _compose_canvas(scene, float(t)),
            duration=scene.duration,
        ).with_fps(scene.fps),
    )
    audio_mix = CompositeAudioClip(scene.audio_clips) if scene.audio_clips else None
    if audio_mix is not None:
        render_clip = cast(VideoClip, render_clip.with_audio(audio_mix))
    try:
        render_clip.write_videofile(
            scene.output_path,
            fps=scene.fps,
            codec=encoder_settings.codec,
            preset=encoder_settings.preset,
            audio_codec="aac",
            threads=encoder_settings.threads,
            temp_audiofile_path=scene.work_dir,
            ffmpeg_params=["-pix_fmt", "yuv420p", "-movflags", "+faststart"],
            logger=logger,
        )
    finally:
        logger.print_summary()
        if audio_mix is not None:
            audio_mix.close()
        render_clip.close()


def render_video_moviepy(
    project_json: str,
    config_json: str,
    progress_callback: Callable[[dict], None] | None = None,
) -> dict:
    """Top-level MoviePy renderer used by the public render API."""
    started_at = time.perf_counter()
    print("[render-timing] export started")

    parse_started_at = time.perf_counter()
    project = json.loads(project_json)
    config = json.loads(config_json)
    if not isinstance(project, dict) or not isinstance(config, dict):
        raise MoviePyRenderUnsupported("Invalid export payload")
    parse_payload_seconds = _log_timing_step("parse_payload", parse_started_at)

    if progress_callback:
        progress_callback(
            {
                "stage": "preparing",
                "message": "Building MoviePy render scene...",
                "percent": 5,
            }
        )

    scene_started_at = time.perf_counter()
    scene = build_scene(project, config, progress_callback)
    build_scene_seconds = _log_timing_step("build_scene", scene_started_at)

    encoder_started_at = time.perf_counter()
    encoder_settings = build_encoder_settings(config)
    build_encoder_seconds = _log_timing_step(
        "build_encoder_settings",
        encoder_started_at,
    )
    visual_worker_count = min(
        len(scene.visuals), max(1, min(encoder_settings.threads, 4))
    )
    if visual_worker_count > 1:
        scene.visual_executor = ThreadPoolExecutor(
            max_workers=visual_worker_count,
            thread_name_prefix="render-visual",
        )

    print("MoviePy render profiling:")
    print(f"  Visual Layers: {len(scene.visuals)}")
    print(f"  Caption Layers: {len(scene.captions)}")
    print(f"  Audio Layers: {len(scene.audio_clips)}")
    print(f"  Resolution: {scene.target_resolution[0]}x{scene.target_resolution[1]}")
    print(f"  FPS: {scene.fps}")
    print(f"  Selected codec: {encoder_settings.codec}")
    print(f"  Encoder mode: {encoder_settings.encoder_mode}")
    print("MoviePy render step timings:")
    print(f"  parse_payload={parse_payload_seconds:.3f}s")
    print(f"  build_scene={build_scene_seconds:.3f}s")
    print(f"  build_encoder_settings={build_encoder_seconds:.3f}s")
    print("MoviePy scene build breakdown:")
    print(f"  visuals={scene.build_metrics.visual_seconds:.3f}s")
    print(f"  visuals_image_load={scene.build_metrics.visual_image_load_seconds:.3f}s")
    print(f"  visuals_video_open={scene.build_metrics.visual_video_open_seconds:.3f}s")
    print(f"  captions={scene.build_metrics.caption_seconds:.3f}s")
    print(f"  audio={scene.build_metrics.audio_seconds:.3f}s")

    if progress_callback:
        progress_callback(
            {
                "stage": "encoding",
                "message": "Starting MoviePy + FFmpeg render...",
                "percent": 35,
            }
        )

    cleanup_seconds = 0.0
    try:
        run_started_at = time.perf_counter()
        try:
            _render_moviepy(scene, encoder_settings, progress_callback)
        except Exception:
            if not encoder_settings.encoder_mode.startswith("gpu:"):
                raise
            print("MoviePy GPU encode failed; retrying export with libx264 fallback.")
            encoder_settings = build_encoder_settings(
                {**config, "_forceCpuEncoder": True}
            )
            _render_moviepy(scene, encoder_settings, progress_callback)
        run_seconds = _log_timing_step("run_moviepy_encode", run_started_at)
    finally:
        cleanup_started_at = time.perf_counter()
        scene.close()
        if os.path.isdir(scene.work_dir):
            shutil.rmtree(scene.work_dir, ignore_errors=True)
        cleanup_seconds = _log_timing_step("cleanup_work_dir", cleanup_started_at)

    total_seconds = max(time.perf_counter() - started_at, 0.0)
    compose_metrics = scene.compose_metrics
    average_frame_ms = (
        (compose_metrics.total_seconds / compose_metrics.frame_count) * 1000.0
        if compose_metrics.frame_count > 0
        else 0.0
    )
    print("MoviePy render summary timings:")
    print(f"  run_moviepy_encode={run_seconds:.3f}s")
    print(f"  cleanup_work_dir={cleanup_seconds:.3f}s")
    print(f"  total_render={total_seconds:.3f}s")
    print("MoviePy compose breakdown:")
    print(f"  frames={compose_metrics.frame_count}")
    print(f"  compose_total={compose_metrics.total_seconds:.3f}s")
    print(f"  compose_avg_frame={average_frame_ms:.3f}ms")
    print(f"  visual_total={compose_metrics.visual_total_seconds:.3f}s")
    print(f"  visual_decode={compose_metrics.visual_decode_seconds:.3f}s")
    print(f"  visual_effect={compose_metrics.visual_effect_seconds:.3f}s")
    print(f"  opencv_frames={compose_metrics.opencv_frame_count}")
    print(f"  opencv_total={compose_metrics.opencv_total_seconds:.3f}s")
    print(f"  opencv_resize={compose_metrics.opencv_resize_seconds:.3f}s")
    print(f"  opencv_motion={compose_metrics.opencv_motion_seconds:.3f}s")
    print(f"  opencv_color={compose_metrics.opencv_color_seconds:.3f}s")
    print(f"  opencv_motion_frames={compose_metrics.opencv_motion_frame_count}")
    print(f"  opencv_color_frames={compose_metrics.opencv_color_frame_count}")
    print(f"  visual_blend={compose_metrics.visual_blend_seconds:.3f}s")
    print(f"  caption_total={compose_metrics.caption_total_seconds:.3f}s")
    print(f"  caption_blend={compose_metrics.caption_blend_seconds:.3f}s")

    return {
        "success": True,
        "path": scene.output_path,
        "encoder": encoder_settings.codec,
        "encoderMode": encoder_settings.encoder_mode,
        "renderDurationSeconds": total_seconds,
    }
