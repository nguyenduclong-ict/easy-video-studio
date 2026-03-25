import os
import sys
from pathlib import Path

import webview

from src.api.bridge import Api
from src.core.env import ensure_directories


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

    api = Api()
    dev_server_url = os.environ.get("DEV_SERVER_URL")
    url = resolve_app_url()

    webview.create_window(
        title="Easy Video Studio",
        url=url,
        js_api=api,
        width=1440,
        height=900,
        min_size=(1200, 700),
        resizable=True,
        frameless=True,
        easy_drag=False,
    )

    # check --debug flags in start command
    debug = "--debug" in sys.argv

    webview.start(debug=bool(dev_server_url and debug))


if __name__ == "__main__":
    main()
