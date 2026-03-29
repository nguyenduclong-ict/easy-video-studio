from __future__ import annotations

import os

from .caption import build_caption_bitmaps
from .common import (
    download_if_url,
    get_layout_box,
    parse_resolution,
    resolve_element_path,
    resolve_export_output_path,
    sanitize_file_name,
)
from .effect import build_effect_segments, normalize_effects
from .opencv_effects import preprocess_visual_source, requires_opencv_preprocess
from .render_specs import (
    AudioSegmentSpec,
    FlashOverlaySpec,
    RenderPlan,
    VisualSegmentSpec,
)
from .skia_caption import build_caption_overlay_specs
from .transition import (
    TransitionSpec,
    find_visual_neighbors,
    normalize_transition_config,
    transition_overlap_duration,
)


def _filter_unsupported_effects(active_effects: list[dict]) -> list[dict]:
    return [effect for effect in active_effects if effect.get("type") != "painting"]


def _transition_for_element(
    element: dict,
    previous_visual: dict | None,
    next_visual: dict | None,
) -> tuple[TransitionSpec | None, TransitionSpec | None, float]:
    start_transition = normalize_transition_config(element.get("transitionStart"))
    end_transition = normalize_transition_config(element.get("transitionEnd"))
    if start_transition is None and isinstance(previous_visual, dict):
        inherited = normalize_transition_config(previous_visual.get("transitionEnd"))
        if (
            inherited
            and abs(
                float(previous_visual.get("end", 0) or 0)
                - float(element.get("start", 0) or 0)
            )
            <= 0.05
        ):
            start_transition = inherited
    if end_transition is None and isinstance(next_visual, dict):
        inherited = normalize_transition_config(next_visual.get("transitionStart"))
        if (
            inherited
            and abs(
                float(element.get("end", 0) or 0)
                - float(next_visual.get("start", 0) or 0)
            )
            <= 0.05
        ):
            end_transition = inherited
    overlap = 0.0
    if (
        end_transition
        and end_transition["type"] == "crossfade"
        and isinstance(next_visual, dict)
    ):
        overlap = transition_overlap_duration(end_transition, element, next_visual)
    return start_transition, end_transition, overlap


def _build_visual_specs(
    elements: list[dict],
    asset_map: dict[str, dict],
    enabled_track_ids: set[str],
    timeline_tracks: list[dict],
    target_resolution: tuple[int, int],
    fps: int,
    work_dir: str,
) -> tuple[
    list[VisualSegmentSpec], list[FlashOverlaySpec], float, list[AudioSegmentSpec]
]:
    previous_visual_by_id, next_visual_by_id = find_visual_neighbors(
        elements, enabled_track_ids
    )
    track_order = {
        str(track.get("id")): index
        for index, track in enumerate(timeline_tracks)
        if isinstance(track, dict) and isinstance(track.get("id"), str)
    }

    visual_specs: list[VisualSegmentSpec] = []
    flash_specs: list[FlashOverlaySpec] = []
    audio_specs: list[AudioSegmentSpec] = []
    max_duration = 0.0

    for element in elements:
        if not isinstance(element, dict):
            continue
        track_id = element.get("trackId")
        if (
            isinstance(track_id, str)
            and timeline_tracks
            and track_id not in enabled_track_ids
        ):
            continue
        el_type = element.get("type")
        start = float(element.get("start", 0) or 0)
        end = float(element.get("end", 5) or 5)
        duration = max(end - start, 0.0)
        if duration <= 0.0:
            continue
        trim_start = float(element.get("trimStart", 0) or 0)
        trim_end_raw = element.get("trimEnd")
        trim_end = (
            float(trim_end_raw)
            if isinstance(trim_end_raw, (int, float))
            else trim_start + duration
        )
        max_duration = max(max_duration, end)

        if el_type in {"image", "video"}:
            path = resolve_element_path(element, asset_map)
            if not path:
                continue
            local_path = download_if_url(path)
            style = (
                element.get("style") if isinstance(element.get("style"), dict) else None
            )
            layout_box = get_layout_box(style, target_resolution)
            if layout_box is None:
                width = target_resolution[0]
                height = target_resolution[1]
                pos_x = 0.0
                pos_y = 0.0
            else:
                width = int(layout_box["width"])
                height = int(layout_box["height"])
                pos_x = float(layout_box["x"])
                pos_y = float(layout_box["y"])

            normalized_effects = normalize_effects(
                elements,
                str(element.get("id", "")),
                enabled_track_ids,
            )
            prev_visual = previous_visual_by_id.get(str(element.get("id", "")))
            next_visual = next_visual_by_id.get(str(element.get("id", "")))
            start_transition, end_transition, overlap_end = _transition_for_element(
                element, prev_visual, next_visual
            )
            if start_transition and start_transition["type"] == "flash":
                flash_specs.append(
                    FlashOverlaySpec(start=start, duration=start_transition["duration"])
                )
            if end_transition and end_transition["type"] == "flash":
                flash_specs.append(
                    FlashOverlaySpec(start=end, duration=end_transition["duration"])
                )

            segments = build_effect_segments(start, end, normalized_effects)
            for index, (segment_start, segment_end, active_effects) in enumerate(
                segments
            ):
                segment_duration = max(segment_end - segment_start, 0.0)
                if segment_duration <= 0.0:
                    continue
                local_trim_start = trim_start + (segment_start - start)
                local_trim_end = min(trim_start + (segment_end - start), trim_end)
                current_path = local_path
                current_trim_start = local_trim_start
                current_trim_end = local_trim_end
                visible_duration = segment_duration
                is_first = index == 0
                is_last = index == len(segments) - 1
                start_fade = 0.0
                end_fade = 0.0
                fade_out_start = max(segment_duration, 0.0)

                if is_first and start_transition is not None:
                    start_fade = min(start_transition["duration"], segment_duration)
                if is_last and end_transition is not None:
                    if end_transition["type"] == "crossfade" and overlap_end > 0:
                        end_fade = overlap_end
                        fade_out_start = segment_duration
                        visible_duration += overlap_end
                    elif end_transition["type"] != "flash":
                        end_fade = min(end_transition["duration"], segment_duration)
                        fade_out_start = max(segment_duration - end_fade, 0.0)

                if requires_opencv_preprocess(active_effects):
                    preprocessed = preprocess_visual_source(
                        current_path,
                        el_type,
                        current_trim_start,
                        current_trim_end,
                        fps,
                        work_dir,
                    )
                    current_path = preprocessed.path
                    current_trim_start = preprocessed.trim_start
                    current_trim_end = preprocessed.trim_end
                    active_effects = _filter_unsupported_effects(active_effects)

                visual_specs.append(
                    VisualSegmentSpec(
                        source_type=str(el_type),
                        path=current_path,
                        start=segment_start,
                        duration=segment_duration,
                        trim_start=current_trim_start,
                        trim_end=current_trim_end,
                        x=pos_x,
                        y=pos_y,
                        width=width,
                        height=height,
                        visible_duration=visible_duration,
                        start_fade=start_fade,
                        end_fade=end_fade,
                        fade_out_start=fade_out_start,
                        effects=active_effects,
                        z_index=track_order.get(str(track_id), 0),
                    )
                )

            if el_type == "video":
                audio_specs.append(
                    AudioSegmentSpec(
                        path=local_path,
                        start=start,
                        trim_start=trim_start,
                        trim_end=trim_end,
                        volume=float(element.get("volume", 100) or 100) / 100.0,
                    )
                )
        elif el_type == "audio":
            path = resolve_element_path(element, asset_map)
            if not path:
                continue
            local_path = download_if_url(path)
            config_data = element.get("config", {})
            is_muted = isinstance(config_data, dict) and bool(config_data.get("mute"))
            audio_specs.append(
                AudioSegmentSpec(
                    path=local_path,
                    start=start,
                    trim_start=trim_start,
                    trim_end=trim_end,
                    volume=0.0
                    if is_muted
                    else float(element.get("volume", 100) or 100) / 100.0,
                )
            )

    visual_specs.sort(key=lambda spec: (spec.z_index, spec.start, spec.path))
    return visual_specs, flash_specs, max_duration, audio_specs


def _build_caption_bitmaps(
    elements: list[dict],
    enabled_track_ids: set[str],
    timeline_tracks: list[dict],
    target_resolution: tuple[int, int],
):
    caption_bitmaps = []
    max_caption_end = 0.0
    for element in elements:
        if not isinstance(element, dict) or element.get("type") != "caption":
            continue
        track_id = element.get("trackId")
        if (
            isinstance(track_id, str)
            and timeline_tracks
            and track_id not in enabled_track_ids
        ):
            continue
        start = float(element.get("start", 0) or 0)
        end = float(element.get("end", 0) or 0)
        max_caption_end = max(max_caption_end, end)
        caption_bitmaps.extend(
            build_caption_bitmaps(element, start, end, target_resolution)
        )
    return caption_bitmaps, max_caption_end


def build_render_plan(project: dict, config: dict) -> RenderPlan:
    elements = (
        project.get("elements", []) if isinstance(project.get("elements"), list) else []
    )
    assets = (
        project.get("assets", []) if isinstance(project.get("assets"), list) else []
    )
    timeline_tracks = (
        project.get("config", {}).get("timelineTracks", [])
        if isinstance(project.get("config"), dict)
        and isinstance(project.get("config", {}).get("timelineTracks"), list)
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
    output_path = resolve_export_output_path(config)
    work_dir = config.get("_renderWorkDir")
    if not isinstance(work_dir, str) or not work_dir.strip():
        base_name = os.path.splitext(os.path.basename(output_path))[0]
        work_dir = os.path.join(
            os.path.dirname(output_path),
            f"render-{sanitize_file_name(base_name)}-{os.urandom(4).hex()}",
        )
    os.makedirs(work_dir, exist_ok=True)

    visual_specs, flash_specs, max_duration, audio_specs = _build_visual_specs(
        elements,
        asset_map,
        enabled_track_ids,
        timeline_tracks,
        target_resolution,
        fps,
        work_dir,
    )
    if not include_audio:
        audio_specs = []
    caption_bitmaps, max_caption_end = _build_caption_bitmaps(
        elements,
        enabled_track_ids,
        timeline_tracks,
        target_resolution,
    )
    config_target_duration = float(config.get("targetDuration", 0) or 0)
    final_duration = max(max_duration, max_caption_end, config_target_duration, 5.0)
    caption_specs = build_caption_overlay_specs(
        caption_bitmaps,
        work_dir,
        target_resolution,
        final_duration,
    )

    return RenderPlan(
        visual_specs=visual_specs,
        caption_specs=caption_specs,
        flash_specs=flash_specs,
        audio_specs=audio_specs,
        target_resolution=target_resolution,
        fps=fps,
        final_duration=final_duration,
        output_path=output_path,
        work_dir=work_dir,
        audio_bitrate=str(config.get("audioBitrate", "192k")),
    )
