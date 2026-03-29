import json
import os
import time
from typing import Callable

from moviepy import (
    AudioFileClip,
    ColorClip,
    CompositeAudioClip,
    CompositeVideoClip,
    ImageClip,
    VideoFileClip,
    concatenate_videoclips,
)
from proglog import ProgressBarLogger

from src.core.env import TEMP_DIR

from .caption import build_caption_clips
from .common import (
    download_if_url,
    parse_resolution,
    resolve_element_path,
    resolve_export_output_path,
    sanitize_file_name,
    select_video_codec,
)
from .effect import (
    build_effect_segments,
    normalize_effects,
    prepare_visual_clip_for_style,
)
from .transition import (
    apply_transition,
    are_adjacent_visuals,
    build_flash_overlay,
    find_visual_neighbors,
    normalize_transition_config,
    transition_overlap_duration,
)


class ExportProgressLogger(ProgressBarLogger):
    def __init__(
        self,
        progress_callback: Callable[[dict], None] | None = None,
    ):
        super().__init__()
        self._progress_callback = progress_callback

    def _emit(self, percent: float, message: str):
        if not self._progress_callback:
            return
        self._progress_callback(
            {
                "stage": "encoding",
                "message": message,
                "percent": max(0, min(int(round(percent)), 100)),
            }
        )

    def callback(self, **changes):
        super().callback(**changes)
        message = changes.get("message")
        if isinstance(message, str) and "Writing video" in message:
            self._emit(40, "Starting encoder...")

    def bars_callback(self, bar, attr, value, old_value=None):
        super().bars_callback(bar, attr, value, old_value)
        if not self._progress_callback or bar != "frame_index" or attr != "index":
            return
        total = self.bars.get(bar, {}).get("total")
        if not isinstance(total, (int, float)) or total <= 0:
            return
        percent = 40 + (float(value) / float(total)) * 55
        self._emit(percent, f"Encoding video... {int(round(percent))}%")


def _resolve_render_threads(config: dict) -> int:
    configured_threads = config.get("threads") if isinstance(config, dict) else None
    if isinstance(configured_threads, (int, float)):
        configured_value = int(configured_threads)
        if configured_value > 0:
            return configured_value

    cpu_count = max(1, os.cpu_count() or 4)
    if cpu_count <= 2:
        return 1
    if cpu_count <= 4:
        return max(2, cpu_count - 1)
    return min(max(int(round(cpu_count * 0.75)), 4), 16)


def _compose_visual_segments(
    segment_clips: list, target_resolution: tuple[int, int], start: float
):
    if not segment_clips:
        return None

    materialized_segments = [
        CompositeVideoClip(
            [segment_clip], size=target_resolution, bg_color=None
        ).with_duration(segment_clip.duration or 0)
        for segment_clip in segment_clips
    ]
    if len(materialized_segments) == 1:
        return materialized_segments[0].with_start(start)
    return concatenate_videoclips(
        materialized_segments, method="compose", bg_color=None
    ).with_start(start)


def _apply_visual_transitions(
    clip,
    element: dict,
    start: float,
    end: float,
    duration: float,
    target_resolution: tuple[int, int],
    previous_visual_by_id: dict[str, dict | None],
    next_visual_by_id: dict[str, dict | None],
    flash_overlays: list,
):
    element_id = element.get("id")
    prev_visual = (
        previous_visual_by_id.get(element_id) if isinstance(element_id, str) else None
    )
    next_visual = (
        next_visual_by_id.get(element_id) if isinstance(element_id, str) else None
    )
    start_transition = normalize_transition_config(element.get("transitionStart"))
    end_transition = normalize_transition_config(element.get("transitionEnd"))
    if start_transition is None and are_adjacent_visuals(prev_visual, element):
        start_transition = normalize_transition_config(
            prev_visual.get("transitionEnd") if isinstance(prev_visual, dict) else None
        )
    if end_transition is None and are_adjacent_visuals(element, next_visual):
        end_transition = normalize_transition_config(
            next_visual.get("transitionStart")
            if isinstance(next_visual, dict)
            else None
        )

    if (
        start_transition is not None
        and start_transition["type"] == "crossfade"
        and are_adjacent_visuals(prev_visual, element)
    ):
        clip = apply_transition(clip, start_transition, "start")
    elif start_transition is not None and start_transition["type"] != "flash":
        clip = apply_transition(
            clip,
            (
                start_transition
                if start_transition["type"] != "crossfade"
                else {"type": "fade", "duration": start_transition["duration"]}
            ),
            "start",
        )

    if (
        end_transition is not None
        and end_transition["type"] == "crossfade"
        and are_adjacent_visuals(element, next_visual)
    ):
        overlap = transition_overlap_duration(end_transition, element, next_visual)
        if overlap > 0:
            clip = clip.with_duration((clip.duration or duration) + overlap)
            clip = apply_transition(
                clip, {"type": "crossfade", "duration": overlap}, "end"
            )
        else:
            clip = apply_transition(
                clip,
                {"type": "fade", "duration": end_transition["duration"]},
                "end",
            )
    elif end_transition is not None and end_transition["type"] != "flash":
        clip = apply_transition(
            clip,
            (
                end_transition
                if end_transition["type"] != "crossfade"
                else {"type": "fade", "duration": end_transition["duration"]}
            ),
            "end",
        )

    flash_start = build_flash_overlay(start_transition, start, target_resolution)
    if flash_start is not None:
        flash_overlays.append(flash_start)
    flash_end = build_flash_overlay(end_transition, end, target_resolution)
    if flash_end is not None:
        flash_overlays.append(flash_end)
    return clip


def render_video(
    project_json: str,
    config_json: str,
    progress_callback: Callable[[dict], None] | None = None,
) -> dict:
    render_started_at = time.perf_counter()
    try:
        if progress_callback:
            progress_callback(
                {
                    "stage": "preparing",
                    "message": "Preparing export...",
                    "percent": 5,
                }
            )
        project = json.loads(project_json)
        config = json.loads(config_json)
        elements = project.get("elements", []) if isinstance(project, dict) else []
        assets = project.get("assets", []) if isinstance(project, dict) else []
        timeline_tracks = (
            project.get("config", {}).get("timelineTracks", [])
            if isinstance(project, dict) and isinstance(project.get("config"), dict)
            else []
        )
        enabled_track_ids = {
            track.get("id")
            for track in timeline_tracks
            if isinstance(track, dict)
            and isinstance(track.get("id"), str)
            and track.get("enabled", True) is not False
        }
        asset_map = {
            asset["id"]: asset
            for asset in assets
            if isinstance(asset, dict) and isinstance(asset.get("id"), str)
        }

        target_resolution = parse_resolution(config)
        fps = int(config.get("fps", 30) or 30)
        include_audio = bool(config.get("includeAudio", True))
        audio_bitrate = str(config.get("audioBitrate", "192k"))
        quality = str(config.get("quality", "balanced"))
        export_format = str(config.get("format", "mp4")).lower()
        if export_format not in {"mp4", "mov"}:
            export_format = "mp4"
        preset = {
            "draft": "ultrafast",
            "balanced": "medium",
            "high": "slow",
        }.get(quality, "medium")
        out_name = f"{sanitize_file_name(config.get('fileName'))}.{export_format}"
        selected_codec, encoder_mode = select_video_codec(config)
        selected_threads = _resolve_render_threads(config)

        print("Export configuration:")
        print(f"  Target Resolution: {target_resolution}")
        print(f"  FPS: {fps}")
        print(f"  Include Audio: {include_audio}")
        print(f"  Audio Bitrate: {audio_bitrate}")
        print(f"  Quality: {quality}")
        print(f"  Format: {export_format}")
        print(f"  Preset: {preset}")
        print(f"  Output Name: {out_name}")
        print(f"  Selected Codec: {selected_codec}")
        print(f"  Encoder Mode: {encoder_mode}")
        print(
            f"  Render Threads: {selected_threads} / {os.cpu_count() or 1} CPU threads"
        )

        video_clips = []
        caption_clips = []
        audio_clips = []
        flash_overlays = []
        max_duration = 0
        previous_visual_by_id, next_visual_by_id = find_visual_neighbors(
            elements, enabled_track_ids
        )

        if progress_callback:
            progress_callback(
                {
                    "stage": "compositing",
                    "message": "Building timeline...",
                    "percent": 15,
                }
            )

        for el in elements:
            if not isinstance(el, dict):
                continue
            track_id = el.get("trackId")
            if (
                isinstance(track_id, str)
                and timeline_tracks
                and track_id not in enabled_track_ids
            ):
                continue
            el_type = el.get("type")
            start = float(el.get("start", 0) or 0)
            end = float(el.get("end", 5) or 5)
            duration = max(end - start, 0)
            trim_start = float(el.get("trimStart", 0) or 0)
            trim_end_raw = el.get("trimEnd", None)
            trim_end = (
                float(trim_end_raw)
                if isinstance(trim_end_raw, (int, float))
                else trim_start + duration
            )
            max_duration = max(float(max_duration), float(end))

            path = resolve_element_path(el, asset_map)
            if not path and el_type != "caption":
                continue

            if el_type == "image":
                local_path = download_if_url(path)
                style = el.get("style") if isinstance(el.get("style"), dict) else None
                normalized_effects = normalize_effects(
                    elements,
                    str(el.get("id", "")),
                    enabled_track_ids,
                )
                segment_clips = []
                for segment_start, segment_end, active_effects in build_effect_segments(
                    start, end, normalized_effects
                ):
                    segment_clip = ImageClip(local_path).with_duration(
                        segment_end - segment_start
                    )
                    segment_clips.append(
                        prepare_visual_clip_for_style(
                            segment_clip,
                            target_resolution,
                            style,
                            active_effects,
                            segment_start,
                        )
                    )
                clip = _compose_visual_segments(segment_clips, target_resolution, start)
                if clip is None:
                    continue
                clip = _apply_visual_transitions(
                    clip,
                    el,
                    start,
                    end,
                    duration,
                    target_resolution,
                    previous_visual_by_id,
                    next_visual_by_id,
                    flash_overlays,
                )
                video_clips.append(clip)

            elif el_type == "video":
                local_path = download_if_url(path)
                style = el.get("style") if isinstance(el.get("style"), dict) else None
                base_clip = VideoFileClip(local_path)
                base_duration = float(base_clip.duration or 0.0)
                clip_start = max(trim_start, 0.0)
                clip_end = (
                    min(trim_end, base_duration)
                    if trim_end > clip_start
                    else min(clip_start + duration, base_duration)
                )
                if clip_end <= clip_start:
                    continue
                normalized_effects = normalize_effects(
                    elements,
                    str(el.get("id", "")),
                    enabled_track_ids,
                )
                segment_clips = []
                for segment_start, segment_end, active_effects in build_effect_segments(
                    start, end, normalized_effects
                ):
                    segment_clip = base_clip.subclipped(
                        clip_start + (segment_start - start),
                        clip_start + (segment_end - start),
                    )
                    segment_clips.append(
                        prepare_visual_clip_for_style(
                            segment_clip,
                            target_resolution,
                            style,
                            active_effects,
                            segment_start,
                        )
                    )
                clip = _compose_visual_segments(segment_clips, target_resolution, start)
                if clip is None:
                    continue
                clip = _apply_visual_transitions(
                    clip,
                    el,
                    start,
                    end,
                    duration,
                    target_resolution,
                    previous_visual_by_id,
                    next_visual_by_id,
                    flash_overlays,
                )
                video_clips.append(clip)
                if include_audio and clip.audio:
                    audio_clips.append(clip.audio.with_start(start))

            elif el_type == "audio":
                local_path = download_if_url(path)
                base_clip = AudioFileClip(local_path)
                base_duration = float(base_clip.duration or 0.0)
                clip_start = max(trim_start, 0.0)
                clip_end = (
                    min(trim_end, base_duration)
                    if trim_end > clip_start
                    else min(clip_start + duration, base_duration)
                )
                if clip_end <= clip_start:
                    continue
                clip = base_clip.subclipped(clip_start, clip_end).with_start(start)
                config_data = el.get("config", {})
                is_muted = isinstance(config_data, dict) and bool(
                    config_data.get("mute")
                )
                vol = 0.0 if is_muted else float(el.get("volume", 100) or 100) / 100.0
                clip = clip.with_volume_scaled(vol)
                audio_clips.append(clip)

            elif el_type == "caption":
                caption_clips.extend(
                    build_caption_clips(el, start, end, target_resolution)
                )

        config_target_duration = float(config.get("targetDuration", 0) or 0)
        final_duration = max(max_duration, config_target_duration, 5.0)

        if not video_clips:
            blank = ColorClip(size=target_resolution, color=(0, 0, 0)).with_duration(
                final_duration
            )
            video_clips.append(blank)

        composite_layers = [*video_clips, *flash_overlays, *caption_clips]

        final_video = CompositeVideoClip(
            composite_layers, size=target_resolution
        ).with_duration(final_duration)

        if include_audio and audio_clips:
            final_audio = CompositeAudioClip(audio_clips)
            final_video = final_video.with_audio(final_audio)

        out_path = resolve_export_output_path(config)
        write_options = {
            "codec": selected_codec,
            "fps": fps,
            "preset": preset,
            "threads": selected_threads,
            "logger": ExportProgressLogger(progress_callback),
        }
        if include_audio and audio_clips:
            write_options["audio_codec"] = "aac"
            write_options["audio_bitrate"] = audio_bitrate
            write_options["temp_audiofile_path"] = TEMP_DIR
            write_options["remove_temp"] = True
        else:
            write_options["audio"] = False

        if progress_callback:
            progress_callback(
                {
                    "stage": "encoding",
                    "message": f"Starting encoder ({encoder_mode})...",
                    "percent": 40,
                }
            )
        final_video.write_videofile(out_path, **write_options)

        if progress_callback:
            render_duration_seconds = max(time.perf_counter() - render_started_at, 0.0)
            progress_callback(
                {
                    "stage": "completed",
                    "message": "Export complete",
                    "percent": 100,
                    "path": out_path,
                    "encoder": selected_codec,
                    "encoderMode": encoder_mode,
                    "renderDurationSeconds": render_duration_seconds,
                }
            )

        return {
            "success": True,
            "path": out_path,
            "encoder": selected_codec,
            "encoderMode": encoder_mode,
            "renderDurationSeconds": max(time.perf_counter() - render_started_at, 0.0),
        }
    except Exception as exc:
        import traceback

        traceback.print_exc()
        if progress_callback:
            progress_callback(
                {
                    "stage": "failed",
                    "message": str(exc),
                    "percent": 0,
                }
            )
        return {"success": False, "error": str(exc)}
