import os
from dataclasses import dataclass
from typing import TypedDict

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from .common import (
    FONT_REGISTRY,
    LEGACY_FONT_MAP,
    get_layout_box,
    hex_to_rgb,
    preview_stage_metrics,
    scale_preview_value,
)

_MEASURE_IMAGE = Image.new("RGBA", (1, 1), (0, 0, 0, 0))
_MEASURE_DRAW = ImageDraw.Draw(_MEASURE_IMAGE)


class LineBox(TypedDict):
    line: str
    line_height: int
    line_width: int
    text_height: int
    text_width: int


@dataclass
class CaptionBitmapSpec:
    img: np.ndarray
    pos: tuple[float, float]
    start: float
    duration: float


def normalize_caption_font_key(font_family: str | None):
    if not isinstance(font_family, str):
        return "Noto Sans"
    trimmed = font_family.strip()
    if not trimmed:
        return "Noto Sans"
    return LEGACY_FONT_MAP.get(
        trimmed, trimmed if trimmed in FONT_REGISTRY else "Noto Sans"
    )


def normalize_font_weight(value):
    try:
        return 700 if int(value) >= 600 else 400
    except (TypeError, ValueError):
        return 400


def normalize_font_style(value):
    return (
        "italic"
        if isinstance(value, str) and value.strip().lower() == "italic"
        else "normal"
    )


def load_caption_font(
    font_family: str | None,
    font_size: int,
    font_weight: int = 400,
    font_style: str | None = None,
):
    font_key = normalize_caption_font_key(font_family)
    normalized_weight = normalize_font_weight(font_weight)
    normalized_style = normalize_font_style(font_style)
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


def measure_text_size(text: str, font, stroke_width: int = 0):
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


def split_long_token(token: str, font, max_text_width: int, stroke_width: int):
    if not token:
        return [token]
    chunks = []
    buffer = ""
    for char in token:
        candidate = f"{buffer}{char}"
        width, _ = measure_text_size(candidate, font, stroke_width)
        if width <= max_text_width or not buffer:
            buffer = candidate
            continue
        chunks.append(buffer)
        buffer = char
    if buffer:
        chunks.append(buffer)
    return chunks


def wrap_lines_for_font(text: str, font, max_text_width: int, stroke_width: int):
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
            candidate_width, _ = measure_text_size(candidate, font, stroke_width)
            if candidate_width <= max_text_width:
                current = candidate
                continue
            if current:
                wrapped_lines.append(current)
                current = ""
            word_width, _ = measure_text_size(word, font, stroke_width)
            if word_width <= max_text_width:
                current = word
                continue
            broken_word = split_long_token(word, font, max_text_width, stroke_width)
            wrapped_lines.extend(broken_word[:-1])
            current = broken_word[-1]
        if current:
            wrapped_lines.append(current)
    return wrapped_lines or [stripped]


def text_fill_rgba(color_value: str | None, alpha: int = 255):
    red, green, blue = hex_to_rgb(color_value)
    return (red, green, blue, max(min(alpha, 255), 0))


def resolve_caption_position(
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


def caption_segments(text: str, start: float, end: float, effect_name: str | None):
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


def reveal_lines_by_word(lines: list[str], visible_words: int) -> list[str]:
    remaining = max(int(visible_words), 0)
    revealed_lines: list[str] = []
    for line in lines:
        line_words = line.split()
        if not line_words or remaining <= 0:
            revealed_lines.append("")
            continue
        visible_in_line = min(len(line_words), remaining)
        revealed_lines.append(" ".join(line_words[:visible_in_line]))
        remaining -= visible_in_line
    return revealed_lines


def build_caption_bitmaps(
    element: dict, start: float, end: float, target_resolution: tuple[int, int]
) -> list[CaptionBitmapSpec]:
    text = element.get("text", "")
    if not isinstance(text, str) or not text.strip():
        return []

    style = element.get("style") if isinstance(element.get("style"), dict) else {}
    preview_metrics = preview_stage_metrics(target_resolution)
    preview_scale = preview_metrics["scale"]
    outer_padding_x = preview_metrics["outer_padding_x"]
    outer_padding_y = preview_metrics["outer_padding_y"]
    font_size = scale_preview_value(style.get("fontSize", 16) or 16, preview_scale, 1)
    text_color = str(style.get("color", "#FFFFFF"))
    text_align = str(style.get("textAlign", "center"))
    background_enabled = bool(style.get("backgroundEnabled", True))
    background_color = hex_to_rgb(style.get("backgroundColor"))
    background_mode = str(style.get("backgroundMode", "box"))
    background_padding_x = scale_preview_value(
        style.get("backgroundPaddingX", 12) or 12, preview_scale, 0
    )
    background_padding_y = scale_preview_value(
        style.get("backgroundPaddingY", 6) or 6, preview_scale, 0
    )
    background_radius = scale_preview_value(
        style.get("backgroundRadius", 10) or 10, preview_scale, 0
    )
    background_wrap = bool(style.get("backgroundWrap", True))
    stroke_enabled = bool(style.get("strokeEnabled", False))
    stroke_color = str(style.get("strokeColor", "#000000"))
    stroke_width = scale_preview_value(
        style.get("strokeWidth", 2) or 2, preview_scale, 0
    )
    shadow_enabled = bool(style.get("shadowEnabled", False))
    shadow_color = str(style.get("shadowColor", stroke_color))
    shadow_blur = scale_preview_value(style.get("shadowBlur", 8) or 8, preview_scale, 0)
    shadow_offset_x = scale_preview_value(
        style.get("shadowOffsetX", 0) or 0, preview_scale, 0
    )
    shadow_offset_y = scale_preview_value(
        style.get("shadowOffsetY", 0) or 0, preview_scale, 0
    )
    text_effect = style.get("textEffect")
    layout_box = get_layout_box(style, target_resolution)
    font_key = normalize_caption_font_key(style.get("fontFamily"))
    font_weight = normalize_font_weight(style.get("fontWeight", 400))
    font_style = normalize_font_style(style.get("fontStyle"))
    font = load_caption_font(font_key, font_size, font_weight, font_style)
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
    line_gap = max(int(font_size * 0.2), scale_preview_value(2, preview_scale, 1))
    is_word_by_word = isinstance(text_effect, str) and text_effect == "word-by-word"
    full_clip_lines = (
        (
            wrap_lines_for_font(
                text.strip(), font, max_text_width, effective_stroke_width
            )
            if background_wrap
            else [line for line in text.splitlines() if line.strip()] or [text.strip()]
        )
        if is_word_by_word
        else []
    )

    bitmaps: list[CaptionBitmapSpec] = []
    for seg_index, (seg_start, seg_end, seg_text) in enumerate(
        caption_segments(
            text.strip(),
            start,
            end,
            text_effect if isinstance(text_effect, str) else None,
        )
    ):
        try:
            if is_word_by_word:
                source_lines = full_clip_lines
                clip_lines = reveal_lines_by_word(full_clip_lines, seg_index + 1)
            else:
                clip_lines = (
                    wrap_lines_for_font(
                        seg_text, font, max_text_width, effective_stroke_width
                    )
                    if background_wrap
                    else [line for line in seg_text.splitlines() if line.strip()]
                    or [seg_text]
                )
                source_lines = clip_lines
            line_boxes: list[LineBox] = []
            max_width = 0
            total_height = 0

            for source_line, display_line in zip(
                source_lines, clip_lines, strict=False
            ):
                text_width, text_height = measure_text_size(
                    source_line or " ", font, effective_stroke_width
                )
                line_width = text_width + background_padding_x * 2
                line_height = text_height + background_padding_y * 2
                line_boxes.append(
                    LineBox(
                        line=display_line,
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
            text_fill = text_fill_rgba(text_color)
            stroke_fill = text_fill_rgba(stroke_color) if stroke_enabled else None
            shadow_fill = text_fill_rgba(shadow_color, 220)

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
                else resolve_caption_position(
                    style.get("position"),
                    composite_size,
                    target_resolution,
                    outer_padding_x,
                    outer_padding_y,
                )
            )
            clip = CaptionBitmapSpec(
                img=np.array(image),
                pos=(float(resolved_position[0]), float(resolved_position[1])),
                start=float(seg_start),
                duration=max(seg_end - seg_start, 0.05),
            )
            bitmaps.append(clip)
        except Exception as exc:
            fallback_font = ImageFont.load_default()
            fallback_image = Image.new(
                "RGBA", (max(max_text_width, 1), max(font_size * 2, 1)), (0, 0, 0, 0)
            )
            fallback_draw = ImageDraw.Draw(fallback_image)
            fallback_draw.text(
                (0, 0), seg_text, font=fallback_font, fill=text_fill_rgba(text_color)
            )
            fallback_position = resolve_caption_position(
                style.get("position"),
                fallback_image.size,
                target_resolution,
                outer_padding_x,
                outer_padding_y,
            )
            clip = CaptionBitmapSpec(
                img=np.array(fallback_image),
                pos=(float(fallback_position[0]), float(fallback_position[1])),
                start=float(seg_start),
                duration=max(seg_end - seg_start, 0.05),
            )
            bitmaps.append(clip)
            print("Caption render fallback used:", str(exc))
    return bitmaps


CaptionBitmapClip = CaptionBitmapSpec
build_caption_clips = build_caption_bitmaps
