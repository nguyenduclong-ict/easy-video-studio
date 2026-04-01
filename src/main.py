import os
import multiprocessing
import sys
import threading
from pathlib import Path

import webview

from src.core.cli import run_cli
from src.core.env import APP_DATA_DIR, ensure_directories
from src.core.runtime import get_runtime_status, prime_ffmpeg_environment
from src.core.media_server import MediaServer
from src.utils.app_paths import resolve_app_icon_path, resolve_app_url
from src.utils.window import (
    apply_frameless_taskbar_styles,
    apply_window_icon,
)

APP_WINDOW_TITLE = "Easy Video Studio"
DEFAULT_RUNTIME_MODEL = "small"


def check_runtime_ready(model_name: str = DEFAULT_RUNTIME_MODEL) -> bool:
    status = get_runtime_status(model_name)
    if not status.get("success"):
        return False

    data = status.get("data")
    if not isinstance(data, dict):
        return False

    features = data.get("features")
    if not isinstance(features, dict):
        return False

    required_features = ("render", "stt-core")
    return all(
        isinstance(features.get(feature_name), dict)
        and features[feature_name].get("ready") is True
        for feature_name in required_features
    )


def main():
    """Boot the desktop shell, bridge API, and native webview window."""
    ensure_directories()
    prime_ffmpeg_environment()
    from src.api.bridge import Api

    dev_server_url = os.environ.get("DEV_SERVER_URL")
    url = resolve_app_url()
    icon_path = resolve_app_icon_path()
    cache_dir = Path(APP_DATA_DIR) / "webview-cache"
    cache_dir.mkdir(parents=True, exist_ok=True)
    media_server = MediaServer(initial_allowed_roots=[APP_DATA_DIR])
    media_server.start()
    print(f"[MEDIA_SERVER] URL: {media_server.base_url}")

    runtime_ready = check_runtime_ready()
    print(f"[RUNTIME] Ready at startup: {runtime_ready}")
    api = Api(
        media_server=media_server,
        initial_runtime_ready=runtime_ready,
        runtime_model_name=DEFAULT_RUNTIME_MODEL,
    )
    if not runtime_ready:
        api.start_app_runtime_bootstrap()

    window = webview.create_window(
        title=APP_WINDOW_TITLE,
        url=url,
        js_api=api,
        width=1440,
        height=950,
        min_size=(1200, 700),
        resizable=True,
        frameless=True,
        easy_drag=False,
        hidden=True,
    )

    # check --debug flags in start command
    debug = "--debug" in sys.argv

    def show_window() -> None:
        if window is not None:
            window.show()

    def log_renderer() -> None:
        for _ in range(100):
            renderer = getattr(webview, "renderer", None)
            if renderer:
                print(f"[WEBVIEW] Renderer: {renderer}")
                return
            threading.Event().wait(0.05)
        print("[WEBVIEW] Renderer: unavailable")

    def on_start() -> None:
        # add a small delay to ensure the window is fully initialized before showing it
        apply_frameless_taskbar_styles(APP_WINDOW_TITLE)
        apply_window_icon(icon_path, APP_WINDOW_TITLE)
        timer = threading.Timer(0.5, show_window)
        timer.start()
        log_renderer()

    try:
        webview.start(
            func=on_start,
            debug=bool(dev_server_url and debug),
            storage_path=str(cache_dir),
            icon=str(icon_path) if icon_path else None,
        )
    finally:
        media_server.stop()


if __name__ == "__main__":
    multiprocessing.freeze_support()
    cli_exit_code = run_cli(sys.argv[1:])
    if cli_exit_code is not None:
        raise SystemExit(cli_exit_code)
    main()
