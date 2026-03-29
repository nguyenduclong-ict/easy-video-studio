from __future__ import annotations

from dataclasses import dataclass

from .skia_caption import CaptionOverlaySpec


@dataclass
class VisualSegmentSpec:
    source_type: str
    path: str
    start: float
    duration: float
    trim_start: float
    trim_end: float
    x: float
    y: float
    width: int
    height: int
    visible_duration: float
    start_fade: float
    end_fade: float
    fade_out_start: float
    effects: list[dict]
    z_index: int


@dataclass
class AudioSegmentSpec:
    path: str
    start: float
    trim_start: float
    trim_end: float
    volume: float


@dataclass
class FlashOverlaySpec:
    start: float
    duration: float


@dataclass
class RenderPlan:
    visual_specs: list[VisualSegmentSpec]
    caption_specs: list[CaptionOverlaySpec]
    flash_specs: list[FlashOverlaySpec]
    audio_specs: list[AudioSegmentSpec]
    target_resolution: tuple[int, int]
    fps: int
    final_duration: float
    output_path: str
    work_dir: str
    audio_bitrate: str
