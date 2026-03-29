from __future__ import annotations

import os
import subprocess
from dataclasses import dataclass
from typing import Callable

from .common import select_video_codec


class FFmpegRenderUnsupported(RuntimeError):
    pass


@dataclass(frozen=True)
class EncoderSettings:
    codec: str
    encoder_mode: str
    preset: str
    threads: int


def _select_ffmpeg_video_codec(config: dict) -> tuple[str, str]:
    preference = (
        (
            os.environ.get("EASY_VIDEO_EDITOR_FFMPEG_CODEC")
            or os.environ.get("EASY_VIDEO_EDITOR_HYBRID_CODEC", "cpu")
        )
        .strip()
        .lower()
    )
    if preference in {"gpu", "auto"}:
        return select_video_codec(config)
    return ("libx264", "cpu:ffmpeg-default")


def _resolve_ffmpeg_preset(codec: str, quality: str) -> str:
    if codec == "libx264":
        return {
            "draft": "ultrafast",
            "balanced": "medium",
            "high": "slow",
        }.get(quality, "medium")
    return {"draft": "p1", "balanced": "p4", "high": "p6"}.get(quality, "p4")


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


def build_encoder_settings(config: dict) -> EncoderSettings:
    codec, encoder_mode = _select_ffmpeg_video_codec(config)
    quality = str(config.get("quality", "balanced"))
    return EncoderSettings(
        codec=codec,
        encoder_mode=encoder_mode,
        preset=_resolve_ffmpeg_preset(codec, quality),
        threads=_resolve_render_threads(config),
    )


def run_ffmpeg(
    command: list[str],
    total_duration: float,
    work_dir: str,
    progress_callback: Callable[[dict], None] | None = None,
) -> None:
    ffmpeg_log_path = os.path.join(work_dir, "ffmpeg-progress.log")
    print(f"FFmpeg render log: {ffmpeg_log_path}")
    process = subprocess.Popen(
        command,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        encoding="utf-8",
        errors="replace",
        bufsize=1,
    )
    output_lines: list[str] = []
    last_reported_percent = 35
    lines_seen = 0
    try:
        with open(ffmpeg_log_path, "w", encoding="utf-8", errors="replace") as log_file:
            if process.stdout is not None:
                for line in process.stdout:
                    stripped = line.strip()
                    log_file.write(line)
                    log_file.flush()
                    lines_seen += 1
                    if stripped:
                        output_lines.append(stripped)
                        if lines_seen <= 20 or stripped.startswith(
                            ("out_time_ms=", "progress=", "frame=", "Error", "[")
                        ):
                            print(f"[ffmpeg] {stripped}")
                    if not progress_callback or not stripped:
                        continue
                    if stripped.startswith("out_time_ms=") and total_duration > 0:
                        raw_out_time_ms = stripped.split("=", 1)[1]
                        try:
                            out_time_ms = float(raw_out_time_ms or 0.0)
                        except ValueError:
                            continue
                        progress = min(
                            max((out_time_ms / 1_000_000.0) / total_duration, 0.0), 1.0
                        )
                        percent = 35 + int(round(progress * 60))
                        if percent > last_reported_percent:
                            last_reported_percent = percent
                            progress_callback(
                                {
                                    "stage": "encoding",
                                    "message": f"Rendering with FFmpeg... {percent}%",
                                    "percent": percent,
                                }
                            )
                    elif stripped.startswith("frame=") and last_reported_percent < 36:
                        last_reported_percent = 36
                        progress_callback(
                            {
                                "stage": "encoding",
                                "message": "FFmpeg started processing frames...",
                                "percent": 36,
                            }
                        )
    finally:
        return_code = process.wait()
        print(f"FFmpeg render exit code: {return_code}")
        print(f"FFmpeg render lines seen: {lines_seen}")
    if return_code != 0:
        raise RuntimeError("\n".join(output_lines[-40:]) or "FFmpeg render failed")
