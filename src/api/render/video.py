from typing import Callable

from .renderer import render_video_moviepy


def render_video(
    project_json: str,
    config_json: str,
    progress_callback: Callable[[dict], None] | None = None,
) -> dict:
    """Public render entrypoint used by the bridge layer to export one project."""
    return render_video_moviepy(project_json, config_json, progress_callback)
