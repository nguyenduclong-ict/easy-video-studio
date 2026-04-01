import json
import os
import subprocess
import sys
import urllib.request
import uuid
from typing import Any

from src.core.env import OUTPUT_DIR, TEMP_DIR
from src.core.runtime import get_ffmpeg_executable

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
_ENCODER_CACHE: dict[str, bool] | None = None


def _windows_subprocess_no_window_kwargs() -> dict[str, Any]:
    if sys.platform != "win32":
        return {}

    startupinfo = subprocess.STARTUPINFO()
    startupinfo.dwFlags |= subprocess.STARTF_USESHOWWINDOW
    startupinfo.wShowWindow = getattr(subprocess, "SW_HIDE", 0)
    return {
        "startupinfo": startupinfo,
        "creationflags": getattr(subprocess, "CREATE_NO_WINDOW", 0),
    }


def _resolve_font_dir() -> str:
    """Locate the bundled font directory used by caption rasterization."""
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


def get_available_encoders() -> dict[str, bool]:
    """Probe the bundled FFmpeg binary and cache the hardware encoders it exposes."""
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
        ffmpeg_exe = get_ffmpeg_executable()
        subprocess_kwargs: dict[str, Any] = {
            "capture_output": True,
            "text": True,
            "check": False,
        }
        subprocess_kwargs.update(_windows_subprocess_no_window_kwargs())
        result = subprocess.run(
            [ffmpeg_exe, "-hide_banner", "-encoders"], **subprocess_kwargs
        )
        combined_output = f"{result.stdout}\n{result.stderr}"
        for encoder_name in list(encoder_names.keys()):
            if encoder_name in combined_output:
                encoder_names[encoder_name] = True
    except Exception:
        pass

    _ENCODER_CACHE = encoder_names
    return encoder_names


def has_nvidia_gpu() -> bool:
    """Detect whether the current machine exposes an NVIDIA GPU for NVENC exports."""
    try:
        subprocess_kwargs: dict[str, Any] = {
            "capture_output": True,
            "text": True,
            "check": False,
        }
        subprocess_kwargs.update(_windows_subprocess_no_window_kwargs())
        result = subprocess.run(["nvidia-smi"], **subprocess_kwargs)
        return result.returncode == 0
    except Exception:
        return False


def select_video_codec(config: dict) -> tuple[str, str]:
    """Choose the export codec and an explanatory encoder mode label."""
    requested_codec = str(config.get("videoCodec", "h264")).lower()
    available_encoders = get_available_encoders()

    if requested_codec == "h264":
        if has_nvidia_gpu() and available_encoders.get("h264_nvenc", False):
            return ("h264_nvenc", "gpu:nvidia")
        if available_encoders.get("h264_qsv", False):
            return ("h264_qsv", "gpu:intel")
        if available_encoders.get("h264_amf", False):
            return ("h264_amf", "gpu:amd")
        return ("libx264", "cpu")

    return ("libx264", "cpu")


def download_if_url(path_or_url: str) -> str:
    """Download remote assets into temp storage while leaving local paths untouched."""
    if path_or_url.startswith("http://") or path_or_url.startswith("https://"):
        ext = path_or_url.split("?")[-1].split(".")[-1]
        if len(ext) > 4 or "/" in ext:
            ext = "jpg"
        local_path = os.path.join(TEMP_DIR, f"dl_{uuid.uuid4().hex[:8]}.{ext}")
        urllib.request.urlretrieve(path_or_url, local_path)
        return local_path
    return path_or_url


def resolve_element_path(element: dict, asset_map: dict[str, dict]) -> str:
    """Resolve an element's concrete media path from asset references or inline URLs."""
    asset_id = element.get("assetId")
    if isinstance(asset_id, str):
        asset = asset_map.get(asset_id)
        if isinstance(asset, dict):
            path = asset.get("path")
            if isinstance(path, str) and path:
                return path
    path = element.get("url")
    return path if isinstance(path, str) else ""


def get_layout_box(style: dict | None, target_resolution: tuple[int, int]):
    """Convert percentage-based editor layout into absolute export coordinates."""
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


def parse_resolution(config: dict) -> tuple[int, int]:
    """Normalize export resolution config into a concrete width and height."""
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


def preview_stage_metrics(target_resolution: tuple[int, int]):
    """Return scaling helpers used to map preview styles to export resolution."""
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


def scale_preview_value(value, scale: float, minimum: int = 0):
    """Scale one preview-space numeric style value into export pixels."""
    try:
        scaled_value = int(round(float(value) * scale))
    except (TypeError, ValueError):
        scaled_value = minimum
    return max(scaled_value, minimum)


def sanitize_file_name(file_name: str | None) -> str:
    """Make sure generated export file names are valid on Windows filesystems."""
    if not isinstance(file_name, str):
        return "export"
    cleaned = "".join(
        char if char not in '<>:"/\\|?*' and ord(char) >= 32 else "_"
        for char in file_name.strip()
    ).strip(" .")
    return cleaned or "export"


def resolve_output_directory(config: dict) -> str:
    """Resolve the export directory, defaulting to the app output folder."""
    output_directory = config.get("outputDirectory")
    if isinstance(output_directory, str) and output_directory.strip():
        os.makedirs(output_directory, exist_ok=True)
        return output_directory
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    return OUTPUT_DIR


def ensure_unique_output_path(
    base_name: str,
    extension: str,
    output_directory: str,
) -> str:
    """Avoid overwriting previous exports by appending a numeric suffix when needed."""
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
    """Resolve the final output file path for one export request."""
    parsed_config = json.loads(config) if isinstance(config, str) else config
    if not isinstance(parsed_config, dict):
        parsed_config = {}
    output_path = parsed_config.get("outputPath")
    if isinstance(output_path, str) and output_path.strip():
        return output_path
    export_format = str(parsed_config.get("format", "mp4")).lower()
    if export_format not in {"mp4", "mov"}:
        export_format = "mp4"
    output_directory = resolve_output_directory(parsed_config)
    return ensure_unique_output_path(
        sanitize_file_name(parsed_config.get("fileName")),
        export_format,
        output_directory,
    )


def hex_to_rgb(color_value: str | None):
    """Parse a hex color string into an RGB tuple used by render styling helpers."""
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
