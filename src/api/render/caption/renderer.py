from __future__ import annotations

import math
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import skia  # type: ignore[import-not-found]

from ..common import (
    FONT_REGISTRY,
    LEGACY_FONT_MAP,
    get_layout_box,
    hex_to_rgb,
    preview_stage_metrics,
    scale_preview_value,
)


@dataclass(frozen=True)
class CaptionOverlay:
    image: np.ndarray
    position: tuple[int, int]
    start: float
    end: float


def normalize_caption_font_key(font_family: str | None) -> str:
    """Map UI font names onto the bundled font registry used during export."""
    if not isinstance(font_family, str):
        return "Noto Sans"
    trimmed = font_family.strip()
    if not trimmed:
        return "Noto Sans"
    return LEGACY_FONT_MAP.get(
        trimmed, trimmed if trimmed in FONT_REGISTRY else "Noto Sans"
    )


def normalize_font_weight(value: object) -> int:
    """Collapse arbitrary weight inputs into the normal/bold variants we ship."""
    if not isinstance(value, (int, float, str)):
        return 400
    try:
        return 700 if int(value) >= 600 else 400
    except (TypeError, ValueError):
        return 400


def normalize_font_style(value: object) -> str:
    """Normalize editor font style values into the limited styles Skia expects."""
    return (
        "italic"
        if isinstance(value, str) and value.strip().lower() == "italic"
        else "normal"
    )


def _load_typeface(style: dict) -> skia.Typeface:
    """Load the best available typeface for one caption style block."""
    font_key = normalize_caption_font_key(style.get("fontFamily"))
    font_weight = normalize_font_weight(style.get("fontWeight"))
    font_style = normalize_font_style(style.get("fontStyle"))
    font_path = FONT_REGISTRY.get(font_key, {}).get(f"{font_style}-{font_weight}")
    if not font_path or not Path(font_path).exists():
        font_path = FONT_REGISTRY.get(font_key, {}).get("normal-400")
    if (not font_path or not Path(font_path).exists()) and font_key != "Noto Sans":
        font_path = FONT_REGISTRY.get("Noto Sans", {}).get("normal-400")
    if not font_path:
        raise RuntimeError(f"Missing font for {font_key}")
    typeface = skia.Typeface.MakeFromFile(font_path)
    if typeface is None:
        raise RuntimeError(f"Failed to load typeface: {font_path}")
    return typeface


def _fit_lines(text: str, font: skia.Font, max_width: int) -> list[str]:
    """Wrap caption text into display lines that fit within the allowed width."""
    stripped = text.strip()
    if not stripped:
        return [""]
    wrapped: list[str] = []
    for raw_line in stripped.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        words = line.split()
        current = words[0]
        for word in words[1:]:
            candidate = f"{current} {word}"
            if font.measureText(candidate) <= max_width:
                current = candidate
                continue
            wrapped.append(current)
            current = word
        wrapped.append(current)
    return wrapped or [stripped]


def _caption_segments(
    text: str,
    start: float,
    end: float,
    effect_name: str | None,
) -> list[tuple[float, float, str, int | None]]:
    """Split a caption into timed segments, including word-by-word reveal mode."""
    if effect_name != "word-by-word":
        return [(start, end, text, None)]
    words = text.split()
    if len(words) <= 1:
        return [(start, end, text, None)]
    segment_duration = max((end - start) / len(words), 0.05)
    segments: list[tuple[float, float, str, int | None]] = []
    for index in range(len(words)):
        seg_start = start + index * segment_duration
        seg_end = end if index == len(words) - 1 else seg_start + segment_duration
        segments.append((seg_start, seg_end, text, index + 1))
    return segments


def _visible_line_text(
    line: str, remaining_words: int | None
) -> tuple[str, int | None]:
    if remaining_words is None:
        return line, None
    words = line.split()
    if not words:
        return "", remaining_words
    if remaining_words <= 0:
        return "", 0
    visible_words = words[:remaining_words]
    next_remaining = max(remaining_words - len(visible_words), 0)
    return " ".join(visible_words), next_remaining


def _resolve_caption_position(
    style: dict,
    overlay_size: tuple[int, int],
    target_resolution: tuple[int, int],
    outer_padding_x: int,
    outer_padding_y: int,
) -> tuple[int, int]:
    """Place a caption bitmap onto the final video canvas."""
    layout_box = get_layout_box(style, target_resolution)
    if layout_box is not None:
        return (int(layout_box["x"]), int(layout_box["y"]))

    position_value = style.get("position", "bottom")
    overlay_width, overlay_height = overlay_size
    target_width, target_height = target_resolution

    if (
        isinstance(position_value, list)
        and len(position_value) == 2
        and all(isinstance(item, (int, float)) for item in position_value)
    ):
        return (
            int(round(float(position_value[0]) + outer_padding_x)),
            int(round(float(position_value[1]) + outer_padding_y)),
        )

    if position_value == "top":
        return (max((target_width - overlay_width) // 2, 0), outer_padding_y)
    if position_value == "center":
        return (
            max((target_width - overlay_width) // 2, 0),
            max((target_height - overlay_height) // 2, 0),
        )
    if position_value == "left":
        return (outer_padding_x, max((target_height - overlay_height) // 2, 0))
    if position_value == "right":
        return (
            max(target_width - overlay_width - outer_padding_x, 0),
            max((target_height - overlay_height) // 2, 0),
        )
    preview_bottom_top = int(round(target_height * (2.0 / 3.0)))
    return (
        max((target_width - overlay_width) // 2, 0),
        max(min(preview_bottom_top, target_height - 1), 0),
    )


def _draw_round_rect(
    canvas: skia.Canvas,
    x: float,
    y: float,
    width: float,
    height: float,
    radius: float,
    paint: skia.Paint,
) -> None:
    """Draw a rounded rectangle helper for caption backgrounds and pills."""
    rect = skia.Rect.MakeXYWH(float(x), float(y), float(width), float(height))
    canvas.drawRoundRect(rect, float(radius), float(radius), paint)


def _render_caption_image(
    text: str,
    style: dict,
    target_resolution: tuple[int, int],
    visible_word_count: int | None = None,
) -> tuple[np.ndarray, tuple[int, int]]:
    """Raster one caption segment into a BGRA bitmap and its target position."""
    metrics = preview_stage_metrics(target_resolution)
    preview_scale = metrics["scale"]
    outer_padding_x = metrics["outer_padding_x"]
    outer_padding_y = metrics["outer_padding_y"]
    layout_box = get_layout_box(style, target_resolution)

    font_size = scale_preview_value(style.get("fontSize", 16) or 16, preview_scale, 1)
    background_padding_x = scale_preview_value(
        style.get("backgroundPaddingX", 12) or 12, preview_scale, 0
    )
    background_padding_y = scale_preview_value(
        style.get("backgroundPaddingY", 6) or 6, preview_scale, 0
    )
    background_radius = scale_preview_value(
        style.get("backgroundRadius", 10) or 10, preview_scale, 0
    )
    stroke_width = scale_preview_value(
        style.get("strokeWidth", 2) or 2, preview_scale, 0
    )
    shadow_offset_x = scale_preview_value(
        style.get("shadowOffsetX", 0) or 0, preview_scale, 0
    )
    shadow_offset_y = scale_preview_value(
        style.get("shadowOffsetY", 0) or 0, preview_scale, 0
    )
    line_gap = max(int(round(font_size * 0.28)), 8)
    max_text_width = (
        max(int(layout_box["width"]) - background_padding_x * 2, 1)
        if layout_box is not None
        else max(target_resolution[0] - max(outer_padding_x * 2, 44) * 2, 1)
    )

    typeface = _load_typeface(style)
    font = skia.Font(typeface, float(font_size))
    lines = _fit_lines(text, font, max_text_width)
    font_metrics = font.getMetrics()
    line_height = max(
        int(
            math.ceil(
                font_metrics.fDescent - font_metrics.fAscent + font_metrics.fLeading
            )
        ),
        font_size,
    )
    baseline = int(math.ceil(-font_metrics.fAscent))
    line_widths = [int(math.ceil(font.measureText(line or " "))) for line in lines]
    text_width = max(line_widths, default=0)
    text_height = (len(lines) * line_height) + max(len(lines) - 1, 0) * line_gap

    overlay_width = (
        max(int(layout_box["width"]), 1)
        if layout_box is not None
        else max(text_width + background_padding_x * 2 + 12, 1)
    )
    overlay_height = (
        max(int(layout_box["height"]), 1)
        if layout_box is not None
        else max(text_height + background_padding_y * 2 + 12, 1)
    )

    fill_color = hex_to_rgb(str(style.get("color", "#FFFFFF")))
    stroke_color = hex_to_rgb(str(style.get("strokeColor", "#000000")))
    shadow_color = hex_to_rgb(str(style.get("shadowColor", "#000000")))
    background_color = hex_to_rgb(str(style.get("backgroundColor", "#000000")))
    text_align = str(style.get("textAlign", "center"))
    background_enabled = bool(style.get("backgroundEnabled", True))
    background_mode = str(style.get("backgroundMode", "box"))
    stroke_enabled = bool(style.get("strokeEnabled", False))
    shadow_enabled = bool(style.get("shadowEnabled", False))

    fill_paint = skia.Paint(
        AntiAlias=True,
        Color=skia.ColorSetARGB(255, *fill_color),
        Style=skia.Paint.kFill_Style,
    )
    stroke_paint = skia.Paint(
        AntiAlias=True,
        Color=skia.ColorSetARGB(255, *stroke_color),
        Style=skia.Paint.kStroke_Style,
        StrokeWidth=float(max(stroke_width * 2, 1)),
        StrokeJoin=skia.Paint.kRound_Join,
    )
    shadow_paint = skia.Paint(
        AntiAlias=True,
        Color=skia.ColorSetARGB(220, *shadow_color),
        Style=skia.Paint.kFill_Style,
    )
    background_paint = skia.Paint(
        AntiAlias=True,
        Color=skia.ColorSetARGB(255, *background_color),
        Style=skia.Paint.kFill_Style,
    )

    surface = skia.Surface(overlay_width, overlay_height)
    canvas = surface.getCanvas()
    canvas.clear(skia.ColorTRANSPARENT)

    if background_enabled and background_mode == "box":
        _draw_round_rect(
            canvas,
            0,
            0,
            overlay_width,
            overlay_height,
            background_radius,
            background_paint,
        )

    cursor_y = 6 + baseline
    remaining_words = visible_word_count
    for line, line_width in zip(lines, line_widths, strict=False):
        line_box_width = line_width + background_padding_x * 2
        line_box_height = line_height + background_padding_y * 2
        if text_align == "left":
            text_x = 6.0 + background_padding_x
        elif text_align == "right":
            text_x = max(
                float(overlay_width - line_box_width + background_padding_x - 6), 0.0
            )
        else:
            text_x = max((overlay_width - line_width) / 2.0, 0.0)
        box_x = max(text_x - background_padding_x, 0.0)
        box_y = max(float(cursor_y - baseline - background_padding_y), 0.0)
        if background_enabled and background_mode == "per-line":
            _draw_round_rect(
                canvas,
                box_x,
                box_y,
                min(float(line_box_width), float(overlay_width)),
                min(float(line_box_height), float(overlay_height)),
                background_radius,
                background_paint,
            )
        visible_line, remaining_words = _visible_line_text(line, remaining_words)
        if not visible_line:
            cursor_y += line_height + line_gap
            continue
        if shadow_enabled:
            canvas.drawString(
                visible_line,
                text_x + shadow_offset_x,
                float(cursor_y + shadow_offset_y),
                font,
                shadow_paint,
            )
        if stroke_enabled and stroke_width > 0:
            canvas.drawString(visible_line, text_x, float(cursor_y), font, stroke_paint)
        canvas.drawString(visible_line, text_x, float(cursor_y), font, fill_paint)
        cursor_y += line_height + line_gap

    # skia-python snapshot pixels already arrive in BGRA order, which matches
    # the OpenCV compositor. Converting again swaps red/blue channels.
    overlay_bgra = np.array(surface.makeImageSnapshot().toarray(), dtype=np.uint8)
    position = _resolve_caption_position(
        style,
        (overlay_width, overlay_height),
        target_resolution,
        outer_padding_x,
        outer_padding_y,
    )
    return overlay_bgra, position


def build_caption_overlays(
    element: dict,
    target_resolution: tuple[int, int],
) -> list[CaptionOverlay]:
    """Convert one caption element into the timed bitmap overlays used during export."""
    text = element.get("text", "")
    if not isinstance(text, str) or not text.strip():
        return []

    style = element.get("style") if isinstance(element.get("style"), dict) else {}
    start = float(element.get("start", 0.0) or 0.0)
    end = float(element.get("end", start) or start)
    text_effect = style.get("textEffect")

    overlays: list[CaptionOverlay] = []
    for seg_start, seg_end, seg_text, seg_visible_word_count in _caption_segments(
        text.strip(),
        start,
        end,
        text_effect if isinstance(text_effect, str) else None,
    ):
        image, position = _render_caption_image(
            seg_text,
            style,
            target_resolution,
            visible_word_count=seg_visible_word_count,
        )
        overlays.append(
            CaptionOverlay(
                image=image,
                position=position,
                start=float(seg_start),
                end=float(seg_end),
            )
        )
    return overlays
