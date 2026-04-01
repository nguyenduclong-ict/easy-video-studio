from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from src.core.env import OUTPUT_DIR, ensure_directories
from src.core.runtime import ensure_feature_ready, prime_ffmpeg_environment


def _default_export_resolution(aspect_ratio: str) -> str:
    return {
        "16:9": "1920x1080",
        "1:1": "1080x1080",
        "4:5": "1080x1350",
    }.get(aspect_ratio, "1080x1920")


def _resolve_project_file_path(config_file: str) -> Path:
    target = Path(config_file).expanduser().resolve()
    if target.is_dir():
        return target / "project.json"
    return target


def _build_cli_export_config(project_data: dict, project_file_path: Path) -> dict:
    project_name = (
        str(project_data.get("name") or project_file_path.stem).strip() or "export"
    )
    aspect_ratio = str(project_data.get("aspectRatio") or "9:16")
    project_root = project_data.get("path")
    output_directory = (
        str(project_root).strip()
        if isinstance(project_root, str) and str(project_root).strip()
        else str(project_file_path.parent)
    )
    if not output_directory:
        output_directory = OUTPUT_DIR
    export_config = {
        "audioBitrate": "192k",
        "codec": "h264",
        "fileName": project_name,
        "fps": 30,
        "format": "mp4",
        "includeAudio": True,
        "outputDirectory": output_directory,
        "quality": "balanced",
        "resolution": _default_export_resolution(aspect_ratio),
    }
    raw_overrides = project_data.get("exportConfig")
    if isinstance(raw_overrides, dict):
        allowed_audio_bitrates = {"128k", "192k", "320k"}
        allowed_codecs = {"h264"}
        allowed_formats = {"mp4", "mov"}
        allowed_fps = {24, 30, 60}
        allowed_quality = {"draft", "balanced", "high"}

        resolution = raw_overrides.get("resolution")
        if isinstance(resolution, str) and resolution.strip():
            export_config["resolution"] = resolution.strip()

        file_name = raw_overrides.get("fileName")
        if isinstance(file_name, str) and file_name.strip():
            export_config["fileName"] = file_name.strip()

        output_dir = raw_overrides.get("outputDirectory")
        if isinstance(output_dir, str) and output_dir.strip():
            export_config["outputDirectory"] = output_dir.strip()

        codec = raw_overrides.get("codec")
        if isinstance(codec, str) and codec in allowed_codecs:
            export_config["codec"] = codec

        container_format = raw_overrides.get("format")
        if isinstance(container_format, str) and container_format in allowed_formats:
            export_config["format"] = container_format

        fps = raw_overrides.get("fps")
        if isinstance(fps, (int, float)) and int(fps) in allowed_fps:
            export_config["fps"] = int(fps)

        quality = raw_overrides.get("quality")
        if isinstance(quality, str) and quality in allowed_quality:
            export_config["quality"] = quality

        audio_bitrate = raw_overrides.get("audioBitrate")
        if isinstance(audio_bitrate, str) and audio_bitrate in allowed_audio_bitrates:
            export_config["audioBitrate"] = audio_bitrate

        include_audio = raw_overrides.get("includeAudio")
        if isinstance(include_audio, bool):
            export_config["includeAudio"] = include_audio

    return export_config


def _print_cli_progress(prefix: str, payload: dict) -> None:
    percent = payload.get("percent")
    message = (
        payload.get("message") or payload.get("messageKey") or payload.get("stage")
    )
    if isinstance(percent, (int, float)):
        print(f"[{prefix}] {int(percent):3d}% {message}")
        return
    print(f"[{prefix}] {message}")


def _run_cli_render(config_file: str) -> int:
    ensure_directories()
    prime_ffmpeg_environment()
    from src.api.render import render_video
    from src.core import project as project_api

    project_file_path = _resolve_project_file_path(config_file)
    if not project_file_path.exists():
        print(f"[CLI] Project file not found: {project_file_path}", file=sys.stderr)
        return 1

    load_result = project_api.load_project(str(project_file_path))
    if not load_result.get("success"):
        print(
            f"[CLI] Could not load project: {load_result.get('error')}",
            file=sys.stderr,
        )
        return 1

    project_data = load_result.get("data")
    if not isinstance(project_data, dict):
        print("[CLI] Invalid project payload.", file=sys.stderr)
        return 1

    if not project_data.get("path"):
        project_data["path"] = str(project_file_path.parent)

    export_config = _build_cli_export_config(project_data, project_file_path)

    print(f"[CLI] Rendering project: {project_file_path}")
    print(f"[CLI] Output directory: {export_config['outputDirectory']}")
    ensure_feature_ready(
        "render",
        progress_callback=lambda payload: _print_cli_progress("RUNTIME", payload),
    )
    result = render_video(
        json.dumps(project_data, ensure_ascii=False),
        json.dumps(export_config, ensure_ascii=False),
        lambda payload: _print_cli_progress("RENDER", payload),
    )
    if result.get("success"):
        print(f"[CLI] Render complete: {result.get('path')}")
        return 0

    print(f"[CLI] Render failed: {result.get('error')}", file=sys.stderr)
    return 1


def build_cli_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="EasyVideoStudio.exe cli",
        description=(
            "Run Easy Video Studio tasks from the command line without opening the UI."
        ),
        epilog=(
            "Examples:\n"
            '  EasyVideoStudio.exe cli render --config-file="C:\\Projects\\Demo\\project.json"\n'
            '  EasyVideoStudio.exe cli render --config-file="C:\\Projects\\Demo"\n\n'
            "Parameters:\n"
            "  --config-file   Path to project.json, or the project folder that contains it."
        ),
        formatter_class=argparse.RawTextHelpFormatter,
    )
    subparsers = parser.add_subparsers(dest="command")
    render_parser = subparsers.add_parser(
        "render",
        help="Render a video from one project.json file",
        description=(
            "Render one Easy Video Studio project directly from project.json.\n"
            "The export config is derived automatically from the project data."
        ),
        formatter_class=argparse.RawTextHelpFormatter,
    )
    render_parser.add_argument(
        "--config-file",
        required=True,
        help="Path to project.json or the containing project directory",
    )
    return parser


def run_cli(argv: list[str]) -> int | None:
    if not argv or argv[0] != "cli":
        return None

    parser = build_cli_parser()
    parsed = parser.parse_args(argv[1:])
    if parsed.command == "render":
        return _run_cli_render(parsed.config_file)
    parser.print_help()
    return 1
