from time import time
import os
import sys
import threading
from pathlib import Path

import webview

from src.api.bridge import Api
from src.core.env import APP_DATA_DIR, ensure_directories
from src.core.media_server import MediaServer


def resolve_app_url() -> str:
    dev_server_url = os.environ.get("DEV_SERVER_URL")
    if dev_server_url:
        return dev_server_url

    root_dir = Path(__file__).resolve().parent.parent
    if getattr(sys, "frozen", False):
        root_dir = Path(sys._MEIPASS)  # type: ignore[attr-defined]

    bundled_index = root_dir / "ui" / "dist" / "index.html"
    if bundled_index.exists():
        return bundled_index.as_uri()

    return "http://localhost:5176"


def main():
    ensure_directories()

    dev_server_url = os.environ.get("DEV_SERVER_URL")
    url = resolve_app_url()
    cache_dir = Path(APP_DATA_DIR) / "webview-cache"
    cache_dir.mkdir(parents=True, exist_ok=True)
    media_server = MediaServer(initial_allowed_roots=[APP_DATA_DIR])
    media_server.start()

    api = Api(media_server=media_server)

    window = webview.create_window(
        title="Easy Video Studio",
        url=url,
        js_api=api,
        width=1440,
        height=900,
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
        timer = threading.Timer(0.5, show_window)
        timer.start()
        log_renderer()

    try:
        webview.start(
            func=on_start,
            debug=bool(dev_server_url and debug),
            storage_path=str(cache_dir),
        )
    finally:
        media_server.stop()


if __name__ == "__main__":
    main()
