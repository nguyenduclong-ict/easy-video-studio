#!/usr/bin/env python3
"""
Build script for Easy Video Studio.
Builds the Vite frontend and packages the desktop app with PyInstaller.
"""

from __future__ import annotations

import argparse
import importlib.util
import os
import shutil
import subprocess
import sys
from pathlib import Path


ROOT_DIR = Path(__file__).resolve().parent.parent
UI_DIR = ROOT_DIR / "ui"
UI_DIST_DIR = UI_DIR / "dist"
DIST_DIR = ROOT_DIR / "dist"
BUILD_DIR = ROOT_DIR / "build"
APP_NAME = "EasyVideoStudio"


def run_command(cmd: list[str], cwd: Path | None = None, description: str = "") -> bool:
    if description:
        print(f"[BUILD] {description}...")

    try:
        result = subprocess.run(cmd, cwd=cwd, check=False)
    except FileNotFoundError:
        print(f"[ERROR] Command not found: {cmd[0]}")
        return False

    if result.returncode != 0:
        print(
            f"[ERROR] {description or 'Command'} failed with code {result.returncode}"
        )
        return False

    return True


def remove_path(path: Path) -> None:
    if not path.exists():
        return

    print(f"  Removing {path}")
    if path.is_dir():
        shutil.rmtree(path)
    else:
        path.unlink()


def clean() -> bool:
    print("[BUILD] Cleaning build artifacts...")
    for path in (DIST_DIR, BUILD_DIR, UI_DIST_DIR):
        remove_path(path)
    print("[BUILD] Clean complete.")
    return True


def ensure_npm_dependencies() -> bool:
    node_modules = UI_DIR / "node_modules"
    if node_modules.exists():
        return True

    print("[BUILD] Installing npm dependencies...")
    return run_command(["npm", "install"], cwd=UI_DIR, description="npm install")


def build_web() -> bool:
    print("[BUILD] Building frontend...")
    if not ensure_npm_dependencies():
        return False

    if not run_command(["npm", "run", "build"], cwd=UI_DIR, description="Vite build"):
        return False

    index_html = UI_DIST_DIR / "index.html"
    if not index_html.exists():
        print(f"[ERROR] Frontend build failed: {index_html} not found")
        return False

    print(f"[BUILD] Frontend built successfully: {index_html}")
    return True


def find_pyinstaller_command() -> list[str] | None:
    if importlib.util.find_spec("PyInstaller") is not None:
        return [sys.executable, "-m", "PyInstaller"]

    pyinstaller_bin = shutil.which("pyinstaller")
    if pyinstaller_bin:
        return [pyinstaller_bin]

    print("[ERROR] PyInstaller is not installed.")
    print("  Install it with: poetry add --group dev pyinstaller")
    print("  or: python -m pip install pyinstaller")
    return None


def build_exe() -> bool:
    print("[BUILD] Building desktop executable...")

    pyinstaller_cmd = find_pyinstaller_command()
    if not pyinstaller_cmd:
        return False

    if not UI_DIST_DIR.exists():
        print(f"[ERROR] Frontend assets missing: {UI_DIST_DIR}")
        print("  Run the frontend build first or use the default build flow.")
        return False

    add_data_sep = ";" if os.name == "nt" else ":"
    add_data_value = f"{UI_DIST_DIR}{add_data_sep}ui/dist"

    cmd = [
        *pyinstaller_cmd,
        "--noconfirm",
        "--clean",
        "--onefile",
        "--windowed",
        "--name",
        APP_NAME,
        "--paths",
        str(ROOT_DIR),
        "--add-data",
        add_data_value,
        "--collect-all",
        "webview",
        "--collect-all",
        "edge_tts",
        str(ROOT_DIR / "src" / "main.py"),
    ]

    if not run_command(cmd, cwd=ROOT_DIR, description="PyInstaller build"):
        return False

    exe_path = DIST_DIR / f"{APP_NAME}.exe"
    if exe_path.exists():
        size_mb = exe_path.stat().st_size / (1024 * 1024)
        print(f"[BUILD] Executable created: {exe_path} ({size_mb:.1f} MB)")
        return True

    print(f"[ERROR] Executable not found at {exe_path}")
    return False


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Build Easy Video Studio")
    parser.add_argument("--clean", action="store_true", help="Clean before building")
    parser.add_argument("--web-only", action="store_true", help="Build frontend only")
    parser.add_argument(
        "--exe-only",
        action="store_true",
        help="Build desktop executable only and reuse existing ui/dist",
    )
    parser.add_argument(
        "--all", action="store_true", help="Build frontend and executable"
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()

    print("=" * 50)
    print("Easy Video Studio Build Script")
    print("=" * 50)

    if args.clean and not clean():
        return 1

    if args.web_only:
        return 0 if build_web() else 1

    if args.exe_only:
        return 0 if build_exe() else 1

    if args.all:
        if not build_web():
            return 1
        return 0 if build_exe() else 1

    if not build_web():
        return 1
    if not build_exe():
        return 1

    print("=" * 50)
    print("[BUILD] Build completed successfully!")
    print("=" * 50)
    return 0


if __name__ == "__main__":
    sys.exit(main())
