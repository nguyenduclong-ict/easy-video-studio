from typing import Callable

from .ffmpeg_renderer import render_video_ffmpeg


def render_video(
    project_json: str,
    config_json: str,
    progress_callback: Callable[[dict], None] | None = None,
) -> dict:
    return render_video_ffmpeg(project_json, config_json, progress_callback)
