#!/usr/bin/env python3
"""
Development script for Easy Video Studio.
Starts Vite dev server and PyWebView in the same process with hot reload support.
"""

import os
import re
import subprocess
import sys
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


PORT_IN_USE_PATTERN = re.compile(r"Port\s+\d+\s+is already in use", re.IGNORECASE)


def _build_vite_command() -> list[str]:
    if sys.platform == "win32":
        return (
            ["npm.cmd", "run", "start"]
            if "--no-watch" in sys.argv
            else ["npm.cmd", "run", "dev"]
        )

    return (
        ["npm", "run", "start"] if "--no-watch" in sys.argv else ["npm", "run", "dev"]
    )


def _stop_process(process: subprocess.Popen[bytes]) -> None:
    try:
        if sys.platform == "win32":
            subprocess.run(
                ["taskkill", "/F", "/T", "/PID", str(process.pid)],
                capture_output=True,
            )
        else:
            process.terminate()
            process.wait(timeout=5)
    except Exception:
        pass


def _launch_vite_process(command: list[str], port: int) -> subprocess.Popen[bytes]:
    vite_env = {**os.environ, "DEV_SERVER_PORT": str(port)}
    return subprocess.Popen(
        command,
        cwd=UI_DIR,
        env=vite_env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        creationflags=(
            subprocess.CREATE_NEW_PROCESS_GROUP if sys.platform == "win32" else 0
        ),
    )


def _wait_for_vite_ready(
    vite_process: subprocess.Popen[bytes], port: int, timeout: int = 30
) -> tuple[str | None, bool]:
    url_pattern = re.compile(r"https?://localhost:\d+")
    start_time = time.time()
    saw_port_conflict = False

    while time.time() - start_time < timeout:
        if vite_process.poll() is not None:
            break

        assert vite_process.stdout is not None
        line = vite_process.stdout.readline()
        if not line:
            time.sleep(0.05)
            continue

        decoded = line.decode("utf-8", errors="ignore").strip()
        clean = strip_ansi(decoded)
        if clean:
            print(f"  [vite] {clean}")
        if PORT_IN_USE_PATTERN.search(clean):
            saw_port_conflict = True
        match = url_pattern.search(clean)
        if match:
            found_url = match.group(0).rstrip("/")
            print(f"[DEV] Found Vite URL: {found_url}")
            return found_url, False

    if vite_process.poll() is None:
        fallback_url = f"http://localhost:{port}"
        print(f"[DEV] Timeout - using default URL: {fallback_url}")
        return fallback_url, False

    return None, saw_port_conflict


def main() -> int:
    print("[DEV] Starting Easy Video Studio development environment...")
    print("[DEV] Starting Vite frontend server...")

    fe_dev_command = _build_vite_command()
    frontend_port = 5176
    max_attempts = 25
    found_url = None
    vite_process: subprocess.Popen[bytes] | None = None

    for attempt in range(max_attempts):
        candidate_port = frontend_port + attempt
        print(f"[DEV] Trying frontend port: {candidate_port}")
        vite_process = _launch_vite_process(fe_dev_command, candidate_port)

        print("[DEV] Waiting for Vite to be ready...")
        found_url, saw_port_conflict = _wait_for_vite_ready(
            vite_process, candidate_port
        )
        if found_url is not None:
            frontend_port = candidate_port
            print(f"[DEV] Selected frontend port: {frontend_port}")
            break

        _stop_process(vite_process)
        vite_process = None
        if saw_port_conflict:
            print(f"[DEV] Port {candidate_port} is busy, retrying...")
            continue

        print("[ERROR] Vite process terminated early before becoming ready.")
        return 1

    if vite_process is None or found_url is None:
        print("[ERROR] Could not find an available frontend port for Vite.")
        return 1

    # Pass the discovered URL to main.py via environment variable
    os.environ["DEV_SERVER_URL"] = found_url
    os.environ["EASY_VIDEO_STUDIO_USE_ENV_PACKAGES"] = "1"

    print(f"[DEV] Starting PyWebView (connecting to {found_url})...")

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
        if vite_process is not None:
            _stop_process(vite_process)
        print("[DEV] Done.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
