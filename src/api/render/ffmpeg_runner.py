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
    filter_threads: int
    filter_complex_threads: int
    cpu_budget_percent: int
    process_priority: str


def _select_ffmpeg_video_codec(config: dict) -> tuple[str, str]:
    if isinstance(config, dict) and bool(config.get("_forceCpuEncoder")):
        return ("libx264", "cpu:fallback")

    preference = (
        (
            os.environ.get("EASY_VIDEO_EDITOR_FFMPEG_CODEC")
            or os.environ.get("EASY_VIDEO_EDITOR_HYBRID_CODEC", "auto")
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


def _resolve_cpu_budget_percent(config: dict) -> int:
    configured_budget = (
        config.get("cpuBudgetPercent") if isinstance(config, dict) else None
    )
    if isinstance(configured_budget, (int, float)):
        return max(25, min(int(configured_budget), 100))

    env_budget = os.environ.get("EASY_VIDEO_EDITOR_CPU_BUDGET_PERCENT")
    if env_budget:
        try:
            return max(25, min(int(float(env_budget)), 100))
        except ValueError:
            pass

    return 100


def _resolve_render_threads(config: dict, cpu_budget_percent: int) -> int:
    configured_threads = config.get("threads") if isinstance(config, dict) else None
    cpu_count = max(1, os.cpu_count() or 4)
    thread_budget = max(
        1, min(cpu_count, int(round(cpu_count * (cpu_budget_percent / 100.0))))
    )

    if isinstance(configured_threads, (int, float)):
        configured_value = int(configured_threads)
        if configured_value > 0:
            return max(1, min(configured_value, thread_budget))

    if cpu_count <= 2:
        return 1
    if cpu_count <= 4:
        return min(max(2, cpu_count - 1), thread_budget)

    # Keep headroom for filtergraph work and the rest of the system.
    encoder_threads = min(max(int(round(thread_budget * 0.75)), 4), 16)
    return max(1, min(encoder_threads, thread_budget))


def _resolve_filter_threads(threads: int, cpu_budget_percent: int) -> tuple[int, int]:
    cpu_count = max(1, os.cpu_count() or 4)
    thread_budget = max(
        1, min(cpu_count, int(round(cpu_count * (cpu_budget_percent / 100.0))))
    )
    spare_threads = max(1, thread_budget - threads)
    filter_threads = min(max(spare_threads, 1), 4)
    filter_complex_threads = min(filter_threads, 2)
    return filter_threads, filter_complex_threads


def _resolve_process_priority(config: dict, cpu_budget_percent: int) -> str:
    configured_priority = (
        config.get("processPriority") if isinstance(config, dict) else None
    )
    if isinstance(configured_priority, str) and configured_priority.strip():
        return configured_priority.strip().lower()

    env_priority = os.environ.get("EASY_VIDEO_EDITOR_FFMPEG_PRIORITY")
    if env_priority:
        return env_priority.strip().lower()

    if os.name == "nt" and cpu_budget_percent < 100:
        return "below_normal"
    return "normal"


def build_encoder_settings(config: dict) -> EncoderSettings:
    codec, encoder_mode = _select_ffmpeg_video_codec(config)
    quality = str(config.get("quality", "balanced"))
    cpu_budget_percent = _resolve_cpu_budget_percent(config)
    threads = _resolve_render_threads(config, cpu_budget_percent)
    filter_threads, filter_complex_threads = _resolve_filter_threads(
        threads, cpu_budget_percent
    )
    return EncoderSettings(
        codec=codec,
        encoder_mode=encoder_mode,
        preset=_resolve_ffmpeg_preset(codec, quality),
        threads=threads,
        filter_threads=filter_threads,
        filter_complex_threads=filter_complex_threads,
        cpu_budget_percent=cpu_budget_percent,
        process_priority=_resolve_process_priority(config, cpu_budget_percent),
    )


def run_ffmpeg(
    command: list[str],
    total_duration: float,
    work_dir: str,
    encoder_settings: EncoderSettings,
    progress_callback: Callable[[dict], None] | None = None,
) -> None:
    ffmpeg_log_path = os.path.join(work_dir, "ffmpeg-progress.log")
    print(f"FFmpeg render log: {ffmpeg_log_path}")
    creationflags = 0
    if os.name == "nt" and encoder_settings.process_priority == "below_normal":
        creationflags = getattr(subprocess, "BELOW_NORMAL_PRIORITY_CLASS", 0)

    process = subprocess.Popen(
        command,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        encoding="utf-8",
        errors="replace",
        bufsize=1,
        creationflags=creationflags,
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
