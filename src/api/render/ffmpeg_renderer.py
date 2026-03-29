from __future__ import annotations

import json
import os
import shutil
import time
from typing import Callable

from .ffmpeg_graph import build_ffmpeg_command
from .ffmpeg_runner import (
    FFmpegRenderUnsupported,
    build_encoder_settings,
    run_ffmpeg,
)
from .render_plan import build_render_plan


def render_video_ffmpeg(
    project_json: str,
    config_json: str,
    progress_callback: Callable[[dict], None] | None = None,
) -> dict:
    started_at = time.perf_counter()
    if progress_callback:
        progress_callback(
            {
                "stage": "preparing",
                "message": "Preparing FFmpeg renderer...",
                "percent": 5,
            }
        )

    project = json.loads(project_json)
    config = json.loads(config_json)
    if not isinstance(project, dict) or not isinstance(config, dict):
        raise FFmpegRenderUnsupported("Invalid export payload")

    plan = build_render_plan(project, config)
    encoder_settings = build_encoder_settings(config)

    if progress_callback:
        progress_callback(
            {
                "stage": "compositing",
                "message": "Preparing captions and filtergraph...",
                "percent": 20,
            }
        )

    command, progress_duration = build_ffmpeg_command(plan, encoder_settings)

    print("FFmpeg render profiling:")
    print(f"  Visual Layers: {len(plan.visual_specs)}")
    print(f"  Caption Layers: {len(plan.caption_specs)}")
    print(f"  Flash Layers: {len(plan.flash_specs)}")
    print(f"  Audio Layers: {len(plan.audio_specs)}")
    print(
        f"  FFmpeg Inputs: {len(plan.visual_specs) + len(plan.audio_specs) + len(plan.caption_specs)}"
    )
    print(f"  CPU Budget: {encoder_settings.cpu_budget_percent}%")
    print(
        "  Thread Caps:"
        f" encode={encoder_settings.threads},"
        f" filter={encoder_settings.filter_threads},"
        f" filter_complex={encoder_settings.filter_complex_threads}"
    )

    if progress_callback:
        progress_callback(
            {
                "stage": "encoding",
                "message": "Starting FFmpeg render...",
                "percent": 35,
            }
        )
    try:
        try:
            run_ffmpeg(
                command,
                progress_duration,
                plan.work_dir,
                encoder_settings,
                progress_callback,
            )
        except RuntimeError:
            if not encoder_settings.encoder_mode.startswith("gpu:"):
                raise

            print("FFmpeg GPU encode failed; retrying export with libx264 fallback.")
            cpu_config = {**config, "_forceCpuEncoder": True}
            encoder_settings = build_encoder_settings(cpu_config)
            command, progress_duration = build_ffmpeg_command(plan, encoder_settings)
            if progress_callback:
                progress_callback(
                    {
                        "stage": "encoding",
                        "message": "Retrying export with CPU encoder...",
                        "percent": 35,
                    }
                )
            run_ffmpeg(
                command,
                progress_duration,
                plan.work_dir,
                encoder_settings,
                progress_callback,
            )
    finally:
        if os.path.isdir(plan.work_dir):
            shutil.rmtree(plan.work_dir, ignore_errors=True)

    render_duration_seconds = max(time.perf_counter() - started_at, 0.0)
    return {
        "success": True,
        "path": plan.output_path,
        "encoder": encoder_settings.codec,
        "encoderMode": encoder_settings.encoder_mode,
        "renderDurationSeconds": render_duration_seconds,
    }
