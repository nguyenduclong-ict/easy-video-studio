import json
import numpy as np
import os
import subprocess
import textwrap
import uuid
import urllib.request
from typing import Callable, TypedDict

import imageio_ffmpeg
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
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from proglog import ProgressBarLogger

from src.core.env import OUTPUT_DIR, TEMP_DIR

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(__file__)))


def _resolve_font_dir():
    candidates = [
        os.path.join(REPO_ROOT, "ui", "dist", "fonts"),
        os.path.join(REPO_ROOT, "ui", "public", "fonts"),
    ]
    for candidate in candidates:
        if os.path.isdir(candidate):
            return candidate
    return candidates[0]


FONT_DIR = _resolve_font_dir()

FONT_REGISTRY = {
    "Noto Sans": {
        "normal-400": os.path.join(FONT_DIR, "NotoSans-Regular.ttf"),
        "italic-400": os.path.join(FONT_DIR, "NotoSans-Italic.ttf"),
        "normal-700": os.path.join(FONT_DIR, "NotoSans-Bold.ttf"),
        "italic-700": os.path.join(FONT_DIR, "NotoSans-BoldItalic.ttf"),
    },
    "Noto Serif": {
        "normal-400": os.path.join(FONT_DIR, "NotoSerif-Regular.ttf"),
        "italic-400": os.path.join(FONT_DIR, "NotoSerif-Italic.ttf"),
        "normal-700": os.path.join(FONT_DIR, "NotoSerif-Bold.ttf"),
        "italic-700": os.path.join(FONT_DIR, "NotoSerif-BoldItalic.ttf"),
    },
    "JetBrains Mono": {
        "normal-400": os.path.join(FONT_DIR, "JetBrainsMono-Regular.ttf"),
        "italic-400": os.path.join(FONT_DIR, "JetBrainsMono-Italic.ttf"),
        "normal-700": os.path.join(FONT_DIR, "JetBrainsMono-Bold.ttf"),
        "italic-700": os.path.join(FONT_DIR, "JetBrainsMono-BoldItalic.ttf"),
    },
}

LEGACY_FONT_MAP = {
    "Arial": "Noto Sans",
    "Verdana": "Noto Sans",
    "Tahoma": "Noto Sans",
    "Roboto": "Noto Sans",
    "Times New Roman": "Noto Serif",
    "Georgia": "Noto Serif",
    "Ubuntu Mono": "JetBrains Mono",
    "Courier New": "JetBrains Mono",
}

TRANSITION_EPSILON = 0.05
_MEASURE_IMAGE = Image.new("RGBA", (1, 1), (0, 0, 0, 0))
_MEASURE_DRAW = ImageDraw.Draw(_MEASURE_IMAGE)
_ENCODER_CACHE: dict[str, bool] | None = None


class TransitionSpec(TypedDict):
    type: str
    duration: float


class LineBox(TypedDict):
    line: str
    line_height: int
    line_width: int
    text_height: int
    text_width: int


def _get_available_encoders() -> dict[str, bool]:
    global _ENCODER_CACHE
    if _ENCODER_CACHE is not None:
        return _ENCODER_CACHE

    encoder_names = {
        "h264_nvenc": False,
        "hevc_nvenc": False,
        "av1_nvenc": False,
        "h264_qsv": False,
        "h264_amf": False,
    }
    try:
        ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
        result = subprocess.run(
            [ffmpeg_exe, "-hide_banner", "-encoders"],
            capture_output=True,
            text=True,
            check=False,
        )
        combined_output = f"{result.stdout}\n{result.stderr}"
        for encoder_name in list(encoder_names.keys()):
            if encoder_name in combined_output:
                encoder_names[encoder_name] = True
    except Exception:
        pass

    _ENCODER_CACHE = encoder_names
    return encoder_names


def _has_nvidia_gpu() -> bool:
    try:
        result = subprocess.run(
            ["nvidia-smi"],
            capture_output=True,
            text=True,
            check=False,
        )
        return result.returncode == 0
    except Exception:
        return False


def _select_video_codec(config: dict) -> tuple[str, str]:
    requested_codec = str(config.get("videoCodec", "h264")).lower()
    available_encoders = _get_available_encoders()

    if requested_codec == "h264":
        if _has_nvidia_gpu() and available_encoders.get("h264_nvenc", False):
            return ("h264_nvenc", "gpu:nvidia")
        if available_encoders.get("h264_qsv", False):
            return ("h264_qsv", "gpu:intel")
        if available_encoders.get("h264_amf", False):
            return ("h264_amf", "gpu:amd")
        return ("libx264", "cpu")

    return ("libx264", "cpu")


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


def _apply_transition(clip, transition: TransitionSpec | dict | None, side: str):
    normalized = _normalize_transition_config(transition)
    if normalized is None:
        return clip
    transition_type = normalized["type"]
    duration = normalized["duration"]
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


def _normalize_transition_config(
    transition: TransitionSpec | dict | None,
) -> TransitionSpec | None:
    if not isinstance(transition, dict):
        return None
    transition_type = transition.get("type")
    duration = transition.get("duration")
    if (
        not isinstance(transition_type, str)
        or not transition_type
        or not isinstance(duration, (int, float))
        or float(duration) <= 0
    ):
        return None
    return TransitionSpec(type=transition_type, duration=float(duration))


def _normalize_caption_font_key(font_family: str | None):
    if not isinstance(font_family, str):
        return "Noto Sans"
    trimmed = font_family.strip()
    if not trimmed:
        return "Noto Sans"
    return LEGACY_FONT_MAP.get(
        trimmed, trimmed if trimmed in FONT_REGISTRY else "Noto Sans"
    )


def _resolve_font_spec(font_family: str | None):
    font_key = _normalize_caption_font_key(font_family)
    for candidate in FONT_REGISTRY.get(font_key, {}).values():
        if os.path.exists(candidate):
            return font_key, candidate
    fallback_key = "Noto Sans"
    for candidate in FONT_REGISTRY.get(fallback_key, {}).values():
        if os.path.exists(candidate):
            return fallback_key, candidate
    return fallback_key, None


def _normalize_font_weight(value):
    try:
        return 700 if int(value) >= 600 else 400
    except (TypeError, ValueError):
        return 400


def _normalize_font_style(value):
    return (
        "italic"
        if isinstance(value, str) and value.strip().lower() == "italic"
        else "normal"
    )


def _load_caption_font(
    font_family: str | None,
    font_size: int,
    font_weight: int = 400,
    font_style: str | None = None,
):
    font_key = _normalize_caption_font_key(font_family)
    normalized_weight = _normalize_font_weight(font_weight)
    normalized_style = _normalize_font_style(font_style)
    font_path = FONT_REGISTRY.get(font_key, {}).get(
        f"{normalized_style}-{normalized_weight}"
    )
    if not font_path or not os.path.exists(font_path):
        font_path = FONT_REGISTRY.get(font_key, {}).get("normal-400")
    if (not font_path or not os.path.exists(font_path)) and font_key != "Noto Sans":
        font_path = FONT_REGISTRY.get("Noto Sans", {}).get("normal-400")
    if font_path:
        try:
            return ImageFont.truetype(font_path, max(int(font_size), 1))
        except Exception:
            pass
    return ImageFont.load_default()


def _measure_text_size(text: str, font, stroke_width: int = 0):
    bbox = _MEASURE_DRAW.textbbox(
        (0, 0),
        text or " ",
        font=font,
        stroke_width=max(stroke_width, 0),
    )
    return (
        max(int(bbox[2] - bbox[0]), 1),
        max(int(bbox[3] - bbox[1]), 1),
    )


def _split_long_token(token: str, font, max_text_width: int, stroke_width: int):
    if not token:
        return [token]
    chunks = []
    buffer = ""
    for char in token:
        candidate = f"{buffer}{char}"
        width, _ = _measure_text_size(candidate, font, stroke_width)
        if width <= max_text_width or not buffer:
            buffer = candidate
            continue
        chunks.append(buffer)
        buffer = char
    if buffer:
        chunks.append(buffer)
    return chunks


def _wrap_lines_for_font(text: str, font, max_text_width: int, stroke_width: int):
    stripped = text.strip()
    if not stripped:
        return [""]
    wrapped_lines = []
    for raw_line in stripped.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        current = ""
        for word in line.split():
            candidate = word if not current else f"{current} {word}"
            candidate_width, _ = _measure_text_size(candidate, font, stroke_width)
            if candidate_width <= max_text_width:
                current = candidate
                continue
            if current:
                wrapped_lines.append(current)
                current = ""
            word_width, _ = _measure_text_size(word, font, stroke_width)
            if word_width <= max_text_width:
                current = word
                continue
            broken_word = _split_long_token(word, font, max_text_width, stroke_width)
            wrapped_lines.extend(broken_word[:-1])
            current = broken_word[-1]
        if current:
            wrapped_lines.append(current)
    return wrapped_lines or [stripped]


def _text_fill_rgba(color_value: str | None, alpha: int = 255):
    red, green, blue = _hex_to_rgb(color_value)
    return (red, green, blue, max(min(alpha, 255), 0))


def _build_flash_overlay(
    transition: TransitionSpec | dict | None,
    boundary_time: float,
    target_resolution: tuple[int, int],
):
    normalized = _normalize_transition_config(transition)
    if normalized is None or normalized["type"] != "flash":
        return None
    duration = normalized["duration"]
    return (
        ColorClip(size=target_resolution, color=(255, 255, 255))
        .with_start(boundary_time)
        .with_duration(duration)
        .with_effects([vfx.FadeOut(duration)])
        .with_opacity(0.92)
    )


def _transition_overlap_duration(
    transition: TransitionSpec | dict | None,
    current_element: dict,
    neighbor_element: dict | None,
):
    normalized = _normalize_transition_config(transition)
    if (
        normalized is None
        or normalized["type"] != "crossfade"
        or not isinstance(neighbor_element, dict)
    ):
        return 0.0
    current_duration = max(
        float(current_element.get("end", 0) or 0)
        - float(current_element.get("start", 0) or 0),
        0.0,
    )
    neighbor_duration = max(
        float(neighbor_element.get("end", 0) or 0)
        - float(neighbor_element.get("start", 0) or 0),
        0.0,
    )
    return max(min(normalized["duration"], current_duration, neighbor_duration), 0.0)


def _find_visual_neighbors(
    elements: list[dict], enabled_track_ids: set[str]
) -> tuple[dict[str, dict | None], dict[str, dict | None]]:
    track_visuals: dict[str, list[dict]] = {}
    for element in elements:
        if not isinstance(element, dict):
            continue
        if element.get("type") not in {"image", "video"}:
            continue
        track_id = element.get("trackId")
        if not isinstance(track_id, str):
            continue
        if enabled_track_ids and track_id not in enabled_track_ids:
            continue
        track_visuals.setdefault(track_id, []).append(element)

    previous_by_id: dict[str, dict | None] = {}
    next_by_id: dict[str, dict | None] = {}
    for visual_elements in track_visuals.values():
        visual_elements.sort(
            key=lambda item: (
                float(item.get("start", 0) or 0),
                float(item.get("end", 0) or 0),
            )
        )
        for index, element in enumerate(visual_elements):
            element_id = element.get("id")
            if not isinstance(element_id, str):
                continue
            previous_by_id[element_id] = (
                visual_elements[index - 1] if index > 0 else None
            )
            next_by_id[element_id] = (
                visual_elements[index + 1] if index + 1 < len(visual_elements) else None
            )
    return previous_by_id, next_by_id


def _are_adjacent_visuals(left: dict | None, right: dict | None):
    if not isinstance(left, dict) or not isinstance(right, dict):
        return False
    return (
        abs(float(left.get("end", 0) or 0) - float(right.get("start", 0) or 0))
        <= TRANSITION_EPSILON
    )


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


def _parse_resolution(config: dict) -> tuple[int, int]:
    resolution_value = config.get("resolution")
    if isinstance(resolution_value, str) and "x" in resolution_value:
        width_str, height_str = resolution_value.lower().split("x", 1)
        try:
            width = max(int(width_str), 1)
            height = max(int(height_str), 1)
            return (width, height)
        except ValueError:
            pass

    aspect_ratio = str(config.get("aspectRatio", "9:16"))
    aspect_to_resolution = {
        "9:16": (1080, 1920),
        "16:9": (1920, 1080),
        "1:1": (1080, 1080),
        "4:5": (1080, 1350),
    }
    return aspect_to_resolution.get(aspect_ratio, (1080, 1920))


def _preview_stage_metrics(target_resolution: tuple[int, int]):
    preview_reference_sizes = {
        "9:16": (260, 462),
        "16:9": (462, 260),
        "1:1": (350, 350),
        "4:5": (320, 400),
    }
    target_ratio = target_resolution[0] / max(target_resolution[1], 1)
    _, (reference_width, reference_height) = min(
        preview_reference_sizes.items(),
        key=lambda item: abs((item[1][0] / max(item[1][1], 1)) - target_ratio),
    )
    scale_x = target_resolution[0] / max(reference_width, 1)
    scale_y = target_resolution[1] / max(reference_height, 1)
    return {
        "scale": min(scale_x, scale_y),
        "outer_padding_x": max(int(round(16 * scale_x)), 0),
        "outer_padding_y": max(int(round(24 * scale_y)), 0),
    }


def _scale_preview_value(value, scale: float, minimum: int = 0):
    try:
        scaled_value = int(round(float(value) * scale))
    except (TypeError, ValueError):
        scaled_value = minimum
    return max(scaled_value, minimum)


def _sanitize_file_name(file_name: str | None) -> str:
    if not isinstance(file_name, str):
        return "export"
    cleaned = "".join(
        char if char not in '<>:"/\\|?*' and ord(char) >= 32 else "_"
        for char in file_name.strip()
    ).strip(" .")
    return cleaned or "export"


def _resolve_output_directory(config: dict) -> str:
    output_directory = config.get("outputDirectory")
    if isinstance(output_directory, str) and output_directory.strip():
        os.makedirs(output_directory, exist_ok=True)
        return output_directory
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    return OUTPUT_DIR


def _ensure_unique_output_path(
    base_name: str,
    extension: str,
    output_directory: str,
) -> str:
    candidate = os.path.join(output_directory, f"{base_name}.{extension}")
    if not os.path.exists(candidate):
        return candidate

    suffix = 1
    while True:
        candidate = os.path.join(output_directory, f"{base_name}_{suffix}.{extension}")
        if not os.path.exists(candidate):
            return candidate
        suffix += 1


def resolve_export_output_path(config: dict | str) -> str:
    parsed_config = json.loads(config) if isinstance(config, str) else config
    if not isinstance(parsed_config, dict):
        parsed_config = {}
    output_path = parsed_config.get("outputPath")
    if isinstance(output_path, str) and output_path.strip():
        return output_path
    export_format = str(parsed_config.get("format", "mp4")).lower()
    if export_format not in {"mp4", "mov"}:
        export_format = "mp4"
    output_directory = _resolve_output_directory(parsed_config)
    return _ensure_unique_output_path(
        _sanitize_file_name(parsed_config.get("fileName")),
        export_format,
        output_directory,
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


def _resolve_caption_position(
    position_value,
    clip_size: tuple[int, int],
    target_resolution: tuple[int, int],
    outer_padding_x: int,
    outer_padding_y: int,
):
    clip_width, clip_height = clip_size
    target_width, target_height = target_resolution
    if (
        isinstance(position_value, list)
        and len(position_value) == 2
        and all(isinstance(item, (int, float)) for item in position_value)
    ):
        return (
            float(position_value[0]) + outer_padding_x,
            float(position_value[1]) + outer_padding_y,
        )

    if not isinstance(position_value, str):
        position_value = "bottom"

    if position_value == "top":
        return ((target_width - clip_width) / 2, outer_padding_y)
    if position_value == "left":
        return (outer_padding_x, (target_height - clip_height) / 2)
    if position_value == "right":
        return (
            target_width - clip_width - outer_padding_x,
            (target_height - clip_height) / 2,
        )
    if position_value == "center":
        return ((target_width - clip_width) / 2, (target_height - clip_height) / 2)
    return (
        (target_width - clip_width) / 2,
        target_height - clip_height - outer_padding_y,
    )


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

    def _make_text_clip(
        *,
        color_value: str,
        stroke_color_value: str | None,
        stroke_width_value: int,
    ):
        clip_kwargs = {
            "text": line,
            "font_size": font_size,
            "color": color_value,
            "method": "label",
            "text_align": text_align,
            "stroke_color": stroke_color_value,
            "stroke_width": stroke_width_value,
        }
        if isinstance(font_family, str) and font_family.strip():
            try:
                return TextClip(font=font_family, **clip_kwargs)
            except Exception:
                pass
        return TextClip(**clip_kwargs)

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
            shadow_clip = _make_text_clip(
                color_value=shadow_color,
                stroke_color_value=shadow_color if stroke_enabled else None,
                stroke_width_value=max(stroke_width - 1, 0) if stroke_enabled else 0,
            ).with_position((offset_x, offset_y))
            layers.append(shadow_clip)

    main_clip = _make_text_clip(
        color_value=text_color,
        stroke_color_value=stroke_color if stroke_enabled else None,
        stroke_width_value=stroke_width if stroke_enabled else 0,
    )
    layers.append(main_clip)
    return layers, main_clip


def _build_caption_clips(element: dict, start: float, end: float, target_resolution):
    text = element.get("text", "")
    if not isinstance(text, str) or not text.strip():
        return []

    style = element.get("style") if isinstance(element.get("style"), dict) else {}
    preview_metrics = _preview_stage_metrics(target_resolution)
    preview_scale = preview_metrics["scale"]
    outer_padding_x = preview_metrics["outer_padding_x"]
    outer_padding_y = preview_metrics["outer_padding_y"]
    font_size = _scale_preview_value(style.get("fontSize", 16) or 16, preview_scale, 1)
    text_color = str(style.get("color", "#FFFFFF"))
    text_align = str(style.get("textAlign", "center"))
    background_enabled = bool(style.get("backgroundEnabled", True))
    background_color = _hex_to_rgb(style.get("backgroundColor"))
    background_mode = str(style.get("backgroundMode", "box"))
    background_padding_x = _scale_preview_value(
        style.get("backgroundPaddingX", 12) or 12, preview_scale, 0
    )
    background_padding_y = _scale_preview_value(
        style.get("backgroundPaddingY", 6) or 6, preview_scale, 0
    )
    background_radius = _scale_preview_value(
        style.get("backgroundRadius", 10) or 10, preview_scale, 0
    )
    background_wrap = bool(style.get("backgroundWrap", True))
    stroke_enabled = bool(style.get("strokeEnabled", False))
    stroke_color = str(style.get("strokeColor", "#000000"))
    stroke_width = _scale_preview_value(
        style.get("strokeWidth", 2) or 2, preview_scale, 0
    )
    shadow_enabled = bool(style.get("shadowEnabled", False))
    shadow_color = str(style.get("shadowColor", stroke_color))
    shadow_blur = _scale_preview_value(
        style.get("shadowBlur", 8) or 8, preview_scale, 0
    )
    shadow_offset_x = _scale_preview_value(
        style.get("shadowOffsetX", 0) or 0, preview_scale, 0
    )
    shadow_offset_y = _scale_preview_value(
        style.get("shadowOffsetY", 0) or 0, preview_scale, 0
    )
    text_effect = style.get("textEffect")
    layout_box = _get_layout_box(style, target_resolution)
    font_key = _normalize_caption_font_key(style.get("fontFamily"))
    font_weight = _normalize_font_weight(style.get("fontWeight", 400))
    font_style = _normalize_font_style(style.get("fontStyle"))
    font = _load_caption_font(font_key, font_size, font_weight, font_style)
    padding_adjustment = max(background_padding_x * 2, 0)
    text_container_width = (
        layout_box["width"]
        if layout_box is not None
        else (
            int(max(target_resolution[0] - outer_padding_x * 2, 1) * 0.9)
            if background_wrap
            else max(target_resolution[0] - outer_padding_x * 2, 1)
        )
    )
    max_text_width = max(
        text_container_width - padding_adjustment,
        1,
    )
    effective_stroke_width = stroke_width if stroke_enabled else 0
    line_gap = max(int(font_size * 0.2), _scale_preview_value(2, preview_scale, 1))

    clips = []
    for seg_start, seg_end, seg_text in _caption_segments(
        text.strip(), start, end, text_effect if isinstance(text_effect, str) else None
    ):
        try:
            clip_lines = (
                _wrap_lines_for_font(
                    seg_text, font, max_text_width, effective_stroke_width
                )
                if background_wrap
                else [line for line in seg_text.splitlines() if line.strip()]
                or [seg_text]
            )
            line_boxes: list[LineBox] = []
            max_width = 0
            total_height = 0

            for line in clip_lines:
                text_width, text_height = _measure_text_size(
                    line, font, effective_stroke_width
                )
                line_width = text_width + background_padding_x * 2
                line_height = text_height + background_padding_y * 2
                line_boxes.append(
                    LineBox(
                        line=line,
                        text_width=text_width,
                        text_height=text_height,
                        line_width=line_width,
                        line_height=line_height,
                    )
                )
                max_width = max(max_width, line_width)
                total_height += line_height

            total_height += max(line_gap * (len(line_boxes) - 1), 0)
            composite_size = (
                (
                    max(int(layout_box["width"]), 1),
                    max(int(layout_box["height"]), 1),
                )
                if layout_box is not None
                else (max(max_width, 1), max(total_height, 1))
            )

            image = Image.new(
                "RGBA",
                (int(composite_size[0]), int(composite_size[1])),
                (0, 0, 0, 0),
            )
            draw = ImageDraw.Draw(image)
            text_fill = _text_fill_rgba(text_color)
            stroke_fill = _text_fill_rgba(stroke_color) if stroke_enabled else None
            shadow_fill = _text_fill_rgba(shadow_color, 220)

            if background_enabled and background_mode == "box":
                draw.rounded_rectangle(
                    [(0, 0), (composite_size[0] - 1, composite_size[1] - 1)],
                    radius=max(background_radius, 0),
                    fill=(*background_color, 255),
                )

            shadow_layer = None
            shadow_draw = None
            if shadow_enabled:
                shadow_layer = Image.new(
                    "RGBA",
                    (int(composite_size[0]), int(composite_size[1])),
                    (0, 0, 0, 0),
                )
                shadow_draw = ImageDraw.Draw(shadow_layer)

            cursor_y = 0
            for line_box in line_boxes:
                if text_align == "left":
                    line_x = 0
                elif text_align == "right":
                    line_x = composite_size[0] - line_box["line_width"]
                else:
                    line_x = (composite_size[0] - line_box["line_width"]) / 2
                line_x = int(round(line_x))
                line_y = int(round(cursor_y))
                text_x = line_x + background_padding_x
                text_y = line_y + background_padding_y

                if background_enabled and background_mode == "per-line":
                    draw.rounded_rectangle(
                        [
                            (line_x, line_y),
                            (
                                line_x + line_box["line_width"] - 1,
                                line_y + line_box["line_height"] - 1,
                            ),
                        ],
                        radius=max(background_radius, 0),
                        fill=(*background_color, 255),
                    )

                if shadow_draw is not None:
                    shadow_draw.text(
                        (
                            text_x + shadow_offset_x,
                            text_y + shadow_offset_y,
                        ),
                        line_box["line"],
                        font=font,
                        fill=shadow_fill,
                        stroke_width=effective_stroke_width,
                        stroke_fill=shadow_fill if stroke_enabled else None,
                    )

                draw.text(
                    (text_x, text_y),
                    line_box["line"],
                    font=font,
                    fill=text_fill,
                    stroke_width=effective_stroke_width,
                    stroke_fill=stroke_fill,
                )
                cursor_y += line_box["line_height"] + line_gap

            if shadow_layer is not None:
                blur_radius = max(shadow_blur / 2.0, 0.5)
                image = Image.alpha_composite(
                    shadow_layer.filter(ImageFilter.GaussianBlur(radius=blur_radius)),
                    image,
                )

            resolved_position = (
                (layout_box["x"], layout_box["y"])
                if layout_box is not None
                else _resolve_caption_position(
                    style.get("position"),
                    composite_size,
                    target_resolution,
                    outer_padding_x,
                    outer_padding_y,
                )
            )
            clip = (
                ImageClip(np.array(image), transparent=True)
                .with_position(resolved_position)
                .with_start(seg_start)
                .with_duration(max(seg_end - seg_start, 0.05))
            )
            clips.append(clip)
        except Exception as exc:
            fallback_font = ImageFont.load_default()
            fallback_image = Image.new(
                "RGBA", (max(max_text_width, 1), max(font_size * 2, 1)), (0, 0, 0, 0)
            )
            fallback_draw = ImageDraw.Draw(fallback_image)
            fallback_draw.text(
                (0, 0), seg_text, font=fallback_font, fill=_text_fill_rgba(text_color)
            )
            clip = (
                ImageClip(np.array(fallback_image), transparent=True)
                .with_position(
                    _resolve_caption_position(
                        style.get("position"),
                        fallback_image.size,
                        target_resolution,
                        outer_padding_x,
                        outer_padding_y,
                    )
                )
                .with_start(seg_start)
                .with_duration(max(seg_end - seg_start, 0.05))
            )
            clips.append(clip)
            print("Caption render fallback used:", str(exc))
    return clips


def render_video(
    project_json: str,
    config_json: str,
    progress_callback: Callable[[dict], None] | None = None,
) -> dict:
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

        target_resolution = _parse_resolution(config)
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
        out_name = f"{_sanitize_file_name(config.get('fileName'))}.{export_format}"
        selected_codec, encoder_mode = _select_video_codec(config)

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

        video_clips = []
        caption_clips = []
        audio_clips = []
        flash_overlays = []
        max_duration = 0
        previous_visual_by_id, next_visual_by_id = _find_visual_neighbors(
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
                element_id = el.get("id")
                prev_visual = (
                    previous_visual_by_id.get(element_id)
                    if isinstance(element_id, str)
                    else None
                )
                next_visual = (
                    next_visual_by_id.get(element_id)
                    if isinstance(element_id, str)
                    else None
                )
                start_transition = _normalize_transition_config(
                    el.get("transitionStart")
                )
                end_transition = _normalize_transition_config(el.get("transitionEnd"))
                if start_transition is None and _are_adjacent_visuals(prev_visual, el):
                    start_transition = _normalize_transition_config(
                        prev_visual.get("transitionEnd")
                        if isinstance(prev_visual, dict)
                        else None
                    )
                if end_transition is None and _are_adjacent_visuals(el, next_visual):
                    end_transition = _normalize_transition_config(
                        next_visual.get("transitionStart")
                        if isinstance(next_visual, dict)
                        else None
                    )

                if (
                    start_transition is not None
                    and start_transition["type"] == "crossfade"
                    and _are_adjacent_visuals(prev_visual, el)
                ):
                    clip = _apply_transition(clip, start_transition, "start")
                elif (
                    start_transition is not None and start_transition["type"] != "flash"
                ):
                    clip = _apply_transition(
                        clip,
                        (
                            start_transition
                            if start_transition["type"] != "crossfade"
                            else {
                                "type": "fade",
                                "duration": start_transition["duration"],
                            }
                        ),
                        "start",
                    )

                if (
                    end_transition is not None
                    and end_transition["type"] == "crossfade"
                    and _are_adjacent_visuals(el, next_visual)
                ):
                    overlap = _transition_overlap_duration(
                        end_transition, el, next_visual
                    )
                    if overlap > 0:
                        clip = clip.with_duration((clip.duration or duration) + overlap)
                        clip = _apply_transition(
                            clip, {"type": "crossfade", "duration": overlap}, "end"
                        )
                    else:
                        clip = _apply_transition(
                            clip,
                            {"type": "fade", "duration": end_transition["duration"]},
                            "end",
                        )
                elif end_transition is not None and end_transition["type"] != "flash":
                    clip = _apply_transition(
                        clip,
                        (
                            end_transition
                            if end_transition["type"] != "crossfade"
                            else {
                                "type": "fade",
                                "duration": end_transition["duration"],
                            }
                        ),
                        "end",
                    )

                flash_start = _build_flash_overlay(
                    start_transition, start, target_resolution
                )
                if flash_start is not None:
                    flash_overlays.append(flash_start)
                flash_end = _build_flash_overlay(end_transition, end, target_resolution)
                if flash_end is not None:
                    flash_overlays.append(flash_end)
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
                element_id = el.get("id")
                prev_visual = (
                    previous_visual_by_id.get(element_id)
                    if isinstance(element_id, str)
                    else None
                )
                next_visual = (
                    next_visual_by_id.get(element_id)
                    if isinstance(element_id, str)
                    else None
                )
                start_transition = _normalize_transition_config(
                    el.get("transitionStart")
                )
                end_transition = _normalize_transition_config(el.get("transitionEnd"))
                if start_transition is None and _are_adjacent_visuals(prev_visual, el):
                    start_transition = _normalize_transition_config(
                        prev_visual.get("transitionEnd")
                        if isinstance(prev_visual, dict)
                        else None
                    )
                if end_transition is None and _are_adjacent_visuals(el, next_visual):
                    end_transition = _normalize_transition_config(
                        next_visual.get("transitionStart")
                        if isinstance(next_visual, dict)
                        else None
                    )

                if (
                    start_transition is not None
                    and start_transition["type"] == "crossfade"
                    and _are_adjacent_visuals(prev_visual, el)
                ):
                    clip = _apply_transition(clip, start_transition, "start")
                elif (
                    start_transition is not None and start_transition["type"] != "flash"
                ):
                    clip = _apply_transition(
                        clip,
                        (
                            start_transition
                            if start_transition["type"] != "crossfade"
                            else {
                                "type": "fade",
                                "duration": start_transition["duration"],
                            }
                        ),
                        "start",
                    )

                if (
                    end_transition is not None
                    and end_transition["type"] == "crossfade"
                    and _are_adjacent_visuals(el, next_visual)
                ):
                    overlap = _transition_overlap_duration(
                        end_transition, el, next_visual
                    )
                    if overlap > 0:
                        clip = clip.with_duration((clip.duration or duration) + overlap)
                        clip = _apply_transition(
                            clip, {"type": "crossfade", "duration": overlap}, "end"
                        )
                    else:
                        clip = _apply_transition(
                            clip,
                            {"type": "fade", "duration": end_transition["duration"]},
                            "end",
                        )
                elif end_transition is not None and end_transition["type"] != "flash":
                    clip = _apply_transition(
                        clip,
                        (
                            end_transition
                            if end_transition["type"] != "crossfade"
                            else {
                                "type": "fade",
                                "duration": end_transition["duration"],
                            }
                        ),
                        "end",
                    )

                flash_start = _build_flash_overlay(
                    start_transition, start, target_resolution
                )
                if flash_start is not None:
                    flash_overlays.append(flash_start)
                flash_end = _build_flash_overlay(end_transition, end, target_resolution)
                if flash_end is not None:
                    flash_overlays.append(flash_end)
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
                    _build_caption_clips(el, start, end, target_resolution)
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
            "threads": 4,
            "logger": ExportProgressLogger(progress_callback),
        }
        if include_audio and audio_clips:
            write_options["audio_codec"] = "aac"
            write_options["audio_bitrate"] = audio_bitrate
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
            progress_callback(
                {
                    "stage": "completed",
                    "message": "Export complete",
                    "percent": 100,
                    "path": out_path,
                    "encoder": selected_codec,
                    "encoderMode": encoder_mode,
                }
            )

        return {
            "success": True,
            "path": out_path,
            "encoder": selected_codec,
            "encoderMode": encoder_mode,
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
