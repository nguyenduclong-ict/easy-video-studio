#!/usr/bin/env python3
"""
Development script for Easy Video Studio.
Starts Vite dev server and PyWebView in the same process with hot reload support.
"""

import os
import sys
import subprocess
import re
import time

# Add project root to Python path so `src.*` imports work
# __file__ is scripts/dev.py → go up one level to get project root
ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT_DIR)

UI_DIR = os.path.join(ROOT_DIR, "ui")

# Regex to strip ANSI escape codes (color codes from Vite)
ANSI_ESCAPE = re.compile(r"\x1b\[[0-9;]*m")


def strip_ansi(text: str) -> str:
    return ANSI_ESCAPE.sub("", text)


def main() -> int:
    print("[DEV] Starting Easy Video Studio development environment...")
    print("[DEV] Starting Vite frontend server...")

    fe_dev_command = "npm run start" if "--no-watch" in sys.argv else "npm run dev"

    vite_process = subprocess.Popen(
        fe_dev_command,
        cwd=UI_DIR,
        shell=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        creationflags=(
            subprocess.CREATE_NEW_PROCESS_GROUP if sys.platform == "win32" else 0
        ),
    )

    print("[DEV] Waiting for Vite to be ready...")
    url_pattern = re.compile(r"https?://localhost:\d+")
    found_url = None
    start_time = time.time()
    timeout = 30

    while time.time() - start_time < timeout:
        assert vite_process.stdout is not None
        line = vite_process.stdout.readline()
        if not line:
            break
        try:
            decoded = line.decode("utf-8", errors="ignore").strip()
            clean = strip_ansi(decoded)
            if clean:
                print(f"  [vite] {clean}")
            match = url_pattern.search(clean)
            if match:
                found_url = match.group(0).rstrip("/")
                print(f"[DEV] Found Vite URL: {found_url}")
                break
        except Exception:
            continue

    if not found_url:
        found_url = "http://localhost:5173"
        print(f"[DEV] Timeout - using default URL: {found_url}")

    if vite_process.poll() is not None:
        print("[ERROR] Vite process terminated early! Check your UI setup.")
        return 1

    # Pass the discovered URL to main.py via environment variable
    os.environ["DEV_SERVER_URL"] = found_url

    print(f"[DEV] Starting PyWebView (connecting to {found_url})...")

    is_windows = sys.platform == "win32"
    try:
        from src.main import main as run_app

        run_app()
    except KeyboardInterrupt:
        print("\n[DEV] Shutting down via Ctrl+C...")
    except Exception as e:
        print(f"[ERROR] PyWebView crashed: {e}")
        raise
    finally:
        print("[DEV] Stopping Vite dev server...")
        try:
            if is_windows:
                subprocess.run(
                    ["taskkill", "/F", "/T", "/PID", str(vite_process.pid)],
                    capture_output=True,
                )
            else:
                vite_process.terminate()
                vite_process.wait(timeout=5)
        except Exception:
            pass
        print("[DEV] Done.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
