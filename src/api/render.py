import json
import numpy as np
import os
import textwrap
import uuid
import urllib.request

from moviepy import (
    AudioFileClip,
    ColorClip,
    CompositeAudioClip,
    CompositeVideoClip,
    ImageClip,
    TextClip,
    VideoFileClip,
    vfx,
)
from PIL import Image, ImageDraw

from src.core.env import OUTPUT_DIR, TEMP_DIR


def download_if_url(path_or_url: str) -> str:
    if path_or_url.startswith("http://") or path_or_url.startswith("https://"):
        ext = path_or_url.split("?")[-1].split(".")[-1]
        if len(ext) > 4 or "/" in ext:
            ext = "jpg"
        local_path = os.path.join(TEMP_DIR, f"dl_{uuid.uuid4().hex[:8]}.{ext}")
        urllib.request.urlretrieve(path_or_url, local_path)
        return local_path
    return path_or_url


def _resolve_element_path(element: dict, asset_map: dict[str, dict]) -> str:
    asset_id = element.get("assetId")
    if isinstance(asset_id, str):
        asset = asset_map.get(asset_id)
        if isinstance(asset, dict):
            path = asset.get("path")
            if isinstance(path, str) and path:
                return path
    path = element.get("url")
    return path if isinstance(path, str) else ""


def _apply_effect(clip, effect_name: str | None):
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


def _apply_transition(clip, transition: dict | None, side: str):
    if not isinstance(transition, dict):
        return clip
    transition_type = transition.get("type")
    duration = transition.get("duration")
    if (
        not isinstance(transition_type, str)
        or not transition_type
        or not isinstance(duration, (int, float))
        or float(duration) <= 0
    ):
        return clip

    duration = float(duration)
    if transition_type == "fade":
        return clip.with_effects(
            [vfx.FadeIn(duration)] if side == "start" else [vfx.FadeOut(duration)]
        )
    if transition_type == "crossfade":
        return clip.with_effects(
            [vfx.CrossFadeIn(duration)]
            if side == "start"
            else [vfx.CrossFadeOut(duration)]
        )
    if transition_type == "flash":
        return clip.with_effects(
            [vfx.FadeIn(duration, [255, 255, 255])]
            if side == "start"
            else [vfx.FadeOut(duration, [255, 255, 255])]
        )
    return clip


def _prepare_visual_clip(
    clip, target_resolution: tuple[int, int], effect_name: str | None
):
    clip = clip.resized(height=target_resolution[1])
    if clip.w < target_resolution[0]:
        clip = clip.resized(width=target_resolution[0])
    clip = clip.cropped(
        x_center=clip.w / 2,
        y_center=clip.h / 2,
        width=target_resolution[0],
        height=target_resolution[1],
    )
    return _apply_effect(clip, effect_name)


def _get_layout_box(style: dict | None, target_resolution: tuple[int, int]):
    if not isinstance(style, dict):
        return None
    layout = style.get("layout")
    if not isinstance(layout, dict):
        return None

    x_pct = layout.get("xPct")
    y_pct = layout.get("yPct")
    width_pct = layout.get("widthPct")
    height_pct = layout.get("heightPct")

    if not isinstance(x_pct, (int, float)) or not isinstance(y_pct, (int, float)):
        return None
    if not isinstance(width_pct, (int, float)) or not isinstance(
        height_pct, (int, float)
    ):
        return None

    target_width, target_height = target_resolution
    width = max(int(round(float(width_pct) * target_width)), 1)
    height = max(int(round(float(height_pct) * target_height)), 1)

    return {
        "x": int(round(float(x_pct) * target_width)),
        "y": int(round(float(y_pct) * target_height)),
        "width": width,
        "height": height,
    }


def _prepare_visual_clip_for_style(
    clip,
    target_resolution: tuple[int, int],
    effect_name: str | None,
    style: dict | None,
):
    layout_box = _get_layout_box(style, target_resolution)
    if layout_box is None:
        return _prepare_visual_clip(clip, target_resolution, effect_name)

    return _apply_effect(
        clip.resized(
            new_size=(layout_box["width"], layout_box["height"])
        ).with_position((layout_box["x"], layout_box["y"])),
        effect_name,
    )


def _hex_to_rgb(color_value: str | None):
    if not isinstance(color_value, str):
        return (0, 0, 0)
    color = color_value.strip().lstrip("#")
    if len(color) == 3:
        color = "".join(char * 2 for char in color)
    if len(color) != 6:
        return (0, 0, 0)
    try:
        return (
            int(color[0:2], 16),
            int(color[2:4], 16),
            int(color[4:6], 16),
        )
    except ValueError:
        return (0, 0, 0)


def _caption_position(position_value):
    if isinstance(position_value, str) and position_value in {
        "center",
        "top",
        "bottom",
        "left",
        "right",
    }:
        if position_value == "top":
            return ("center", "top")
        if position_value == "bottom":
            return ("center", "bottom")
        if position_value == "left":
            return ("left", "center")
        if position_value == "right":
            return ("right", "center")
        return ("center", "center")
    if (
        isinstance(position_value, list)
        and len(position_value) == 2
        and all(isinstance(item, (int, float)) for item in position_value)
    ):
        return (float(position_value[0]), float(position_value[1]))
    return ("center", "bottom")


def _caption_segments(text: str, start: float, end: float, effect_name: str | None):
    if effect_name != "word-by-word":
        return [(start, end, text)]
    words = text.split()
    if len(words) <= 1:
        return [(start, end, text)]
    segment_duration = max((end - start) / len(words), 0.05)
    segments = []
    for index in range(len(words)):
        seg_start = start + index * segment_duration
        seg_end = (
            end if index == len(words) - 1 else start + (index + 1) * segment_duration
        )
        segments.append((seg_start, seg_end, " ".join(words[: index + 1])))
    return segments


def _wrap_caption_text(text: str, font_size: int, max_text_width: int) -> str:
    stripped = text.strip()
    if not stripped:
        return stripped
    approx_char_width = max(font_size * 0.6, 1)
    max_chars_per_line = max(int(max_text_width / approx_char_width), 1)
    wrapped_lines = []
    for raw_line in stripped.splitlines():
        line = raw_line.strip()
        if not line:
            wrapped_lines.append("")
            continue
        wrapped_lines.extend(
            textwrap.wrap(
                line,
                width=max_chars_per_line,
                break_long_words=True,
                break_on_hyphens=False,
            )
            or [line]
        )
    return "\n".join(wrapped_lines)


def _wrap_caption_lines(text: str, font_size: int, max_text_width: int) -> list[str]:
    wrapped_text = _wrap_caption_text(text, font_size, max_text_width)
    return [line for line in wrapped_text.splitlines() if line.strip()] or [
        text.strip()
    ]


def _rounded_background_clip(
    width: int,
    height: int,
    color: tuple[int, int, int],
    radius: int,
):
    image = Image.new("RGBA", (max(width, 1), max(height, 1)), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle(
        [(0, 0), (max(width - 1, 0), max(height - 1, 0))],
        radius=max(radius, 0),
        fill=(*color, 255),
    )
    return ImageClip(np.array(image), transparent=True)


def _caption_text_layers(
    line: str,
    *,
    font_size: int,
    text_color: str,
    font_family: str,
    text_align: str,
    stroke_enabled: bool,
    stroke_color: str,
    stroke_width: int,
    shadow_enabled: bool,
    shadow_color: str,
    shadow_blur: int,
    shadow_offset_x: int,
    shadow_offset_y: int,
):
    layers = []
    if shadow_enabled:
        shadow_radius = max(int(shadow_blur), 0)
        shadow_offsets = {
            (shadow_offset_x, shadow_offset_y),
            (shadow_offset_x + shadow_radius, shadow_offset_y),
            (shadow_offset_x - shadow_radius, shadow_offset_y),
            (shadow_offset_x, shadow_offset_y + shadow_radius),
            (shadow_offset_x, shadow_offset_y - shadow_radius),
        }
        for offset_x, offset_y in shadow_offsets:
            shadow_clip = TextClip(
                line,
                font_size=font_size,
                color=shadow_color,
                font=font_family,
                stroke_color=shadow_color if stroke_enabled else None,
                stroke_width=max(stroke_width - 1, 0) if stroke_enabled else 0,
                method="label",
                text_align=text_align,
            ).with_position((offset_x, offset_y))
            layers.append(shadow_clip)

    main_clip = TextClip(
        line,
        font_size=font_size,
        color=text_color,
        font=font_family,
        stroke_color=stroke_color if stroke_enabled else None,
        stroke_width=stroke_width if stroke_enabled else 0,
        method="label",
        text_align=text_align,
    )
    layers.append(main_clip)
    return layers, main_clip


def _build_caption_clips(element: dict, start: float, end: float, target_resolution):
    text = element.get("text", "")
    if not isinstance(text, str) or not text.strip():
        return []

    style = element.get("style") if isinstance(element.get("style"), dict) else {}
    font_size = int(style.get("fontSize", 70) or 70)
    font_family = str(style.get("fontFamily", "Arial"))
    text_color = str(style.get("color", "#FFFFFF"))
    text_align = str(style.get("textAlign", "center"))
    background_enabled = bool(style.get("backgroundEnabled", True))
    background_color = _hex_to_rgb(style.get("backgroundColor"))
    background_mode = str(style.get("backgroundMode", "box"))
    background_padding_x = max(int(style.get("backgroundPaddingX", 12) or 12), 0)
    background_padding_y = max(int(style.get("backgroundPaddingY", 6) or 6), 0)
    background_radius = max(int(style.get("backgroundRadius", 10) or 10), 0)
    background_wrap = bool(style.get("backgroundWrap", True))
    stroke_enabled = bool(style.get("strokeEnabled", False))
    stroke_color = str(style.get("strokeColor", "#000000"))
    stroke_width = max(int(style.get("strokeWidth", 2) or 2), 0)
    shadow_enabled = bool(style.get("shadowEnabled", False))
    shadow_color = str(style.get("shadowColor", stroke_color))
    shadow_blur = max(int(style.get("shadowBlur", 8) or 8), 0)
    shadow_offset_x = int(style.get("shadowOffsetX", 0) or 0)
    shadow_offset_y = int(style.get("shadowOffsetY", 0) or 0)
    text_effect = style.get("textEffect")
    layout_box = _get_layout_box(style, target_resolution)
    padding_adjustment = max(background_padding_x * 2, 0)
    max_text_width = max(
        (
            layout_box["width"] - padding_adjustment
            if layout_box is not None
            else int(target_resolution[0] * 0.82) - padding_adjustment
        ),
        1,
    )
    position = (
        (layout_box["x"], layout_box["y"])
        if layout_box is not None
        else _caption_position(style.get("position"))
    )

    clips = []
    for seg_start, seg_end, seg_text in _caption_segments(
        text.strip(), start, end, text_effect if isinstance(text_effect, str) else None
    ):
        try:
            clip_lines = (
                _wrap_caption_lines(seg_text, font_size, max_text_width)
                if background_wrap
                else [seg_text]
            )
            line_clips = []
            max_width = 0
            total_height = 0
            line_gap = max(int(font_size * 0.2), 2)

            for line in clip_lines:
                text_layers, main_clip = _caption_text_layers(
                    line,
                    font_size=font_size,
                    text_color=text_color,
                    font_family=font_family,
                    text_align=text_align,
                    stroke_enabled=stroke_enabled,
                    stroke_color=stroke_color,
                    stroke_width=stroke_width,
                    shadow_enabled=shadow_enabled,
                    shadow_color=shadow_color,
                    shadow_blur=shadow_blur,
                    shadow_offset_x=shadow_offset_x,
                    shadow_offset_y=shadow_offset_y,
                )
                text_width = main_clip.w
                text_height = main_clip.h
                line_width = text_width + background_padding_x * 2
                line_height = text_height + background_padding_y * 2
                text_x = background_padding_x
                text_y = background_padding_y

                layers = []
                if background_enabled and background_mode == "per-line":
                    layers.append(
                        _rounded_background_clip(
                            line_width,
                            line_height,
                            background_color,
                            background_radius,
                        )
                    )
                layers.extend(
                    layer.with_position((text_x, text_y)) for layer in text_layers
                )
                line_clip = CompositeVideoClip(
                    layers,
                    size=(
                        line_width,
                        line_height,
                    ),
                    bg_color=None,
                )
                line_clips.append(line_clip)
                max_width = max(max_width, line_width)
                total_height += line_height

            total_height += max(line_gap * (len(line_clips) - 1), 0)

            composite_size = (
                (layout_box["width"], layout_box["height"])
                if layout_box is not None
                else (max_width, total_height)
            )

            positioned_lines = []
            cursor_y = 0
            available_width = composite_size[0]
            for line_clip in line_clips:
                if text_align == "left":
                    line_x = 0
                elif text_align == "right":
                    line_x = available_width - line_clip.w
                else:
                    line_x = (available_width - line_clip.w) / 2
                positioned_lines.append(line_clip.with_position((line_x, cursor_y)))
                cursor_y += line_clip.h + line_gap

            background_layers = []
            if background_enabled and background_mode == "box":
                background_layers.append(
                    _rounded_background_clip(
                        composite_size[0],
                        composite_size[1],
                        background_color,
                        background_radius,
                    )
                )
            clip = CompositeVideoClip(
                background_layers + positioned_lines,
                size=composite_size,
                bg_color=None,
            )
            clip = (
                clip.with_position(position)
                .with_start(seg_start)
                .with_duration(max(seg_end - seg_start, 0.05))
            )
            clips.append(clip)
        except Exception as exc:
            print("TextClip generation failed:", str(exc))
    return clips


def render_video(project_json: str, config_json: str) -> dict:
    try:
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

        aspect_ratio = str(config.get("aspectRatio", "9:16"))
        aspect_to_resolution = {
            "9:16": (1080, 1920),
            "16:9": (1920, 1080),
            "1:1": (1080, 1080),
            "4:5": (1080, 1350),
        }
        target_resolution = aspect_to_resolution.get(aspect_ratio, (1080, 1920))

        video_clips = []
        audio_clips = []
        max_duration = 0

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
            max_duration = max(max_duration, end)

            path = _resolve_element_path(el, asset_map)
            if not path and el_type != "caption":
                continue

            if el_type == "image":
                local_path = download_if_url(path)
                style = el.get("style") if isinstance(el.get("style"), dict) else None
                clip = ImageClip(local_path).with_start(start).with_duration(duration)
                clip = _prepare_visual_clip_for_style(
                    clip, target_resolution, el.get("fx"), style
                )
                clip = _apply_transition(clip, el.get("transitionStart"), "start")
                clip = _apply_transition(clip, el.get("transitionEnd"), "end")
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
                clip = base_clip.subclipped(clip_start, clip_end).with_start(start)
                clip = _prepare_visual_clip_for_style(
                    clip, target_resolution, el.get("fx"), style
                )
                clip = _apply_transition(clip, el.get("transitionStart"), "start")
                clip = _apply_transition(clip, el.get("transitionEnd"), "end")
                video_clips.append(clip)
                if clip.audio:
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
                clip = clip.volumex(vol)
                audio_clips.append(clip)

            elif el_type == "caption":
                video_clips.extend(
                    _build_caption_clips(el, start, end, target_resolution)
                )

        if not video_clips:
            blank = ColorClip(size=target_resolution, color=(0, 0, 0)).with_duration(
                max_duration or 5
            )
            video_clips.append(blank)

        final_video = CompositeVideoClip(
            video_clips, size=target_resolution
        ).with_duration(max_duration)

        if audio_clips:
            final_audio = CompositeAudioClip(audio_clips)
            final_video = final_video.with_audio(final_audio)

        out_name = f"export_{uuid.uuid4().hex[:8]}.mp4"
        out_path = os.path.join(OUTPUT_DIR, out_name)

        final_video.write_videofile(
            out_path,
            codec="libx264",
            audio_codec="aac",
            fps=30,
            preset="ultrafast",
            threads=4,
        )

        return {"success": True, "path": out_path}
    except Exception as exc:
        import traceback

        traceback.print_exc()
        return {"success": False, "error": str(exc)}
