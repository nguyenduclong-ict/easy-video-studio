#!/usr/bin/env python3
"""Build pipeline for Easy Video Studio desktop releases."""

from __future__ import annotations

import argparse
import importlib.util
import json
import os
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from src.core.runtime import build_release_manifest  # noqa: E402
from src.utils.app_metadata import APP_SLUG, get_app_version  # noqa: E402

UI_DIR = ROOT_DIR / "ui"
UI_DIST_DIR = UI_DIR / "dist"
DIST_DIR = ROOT_DIR / "dist"
BUILD_DIR = ROOT_DIR / "build"
APP_NAME = APP_SLUG
APP_DIST_DIR = DIST_DIR / "app"
APP_BUNDLE_DIR = APP_DIST_DIR / APP_NAME
INSTALLER_DIR = ROOT_DIR / "installer"
INNO_SCRIPT_PATH = INSTALLER_DIR / "EasyVideoStudio.iss"
BUILD_METADATA_PATH = DIST_DIR / "build-metadata.json"
RUNTIME_MANIFEST_PATH = DIST_DIR / "runtime-manifest.json"


def to_windows_version(version: str) -> str:
    numeric_parts = []
    for part in version.split("."):
        digits = "".join(char for char in part if char.isdigit())
        numeric_parts.append(digits or "0")
    numeric_parts.extend(["0"] * max(0, 4 - len(numeric_parts)))
    return ".".join(numeric_parts[:4])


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


def resolve_npm_command() -> list[str]:
    for candidate in ("npm.cmd", "npm", "npm.ps1"):
        resolved = shutil.which(candidate)
        if resolved:
            return [resolved]
    return ["npm"]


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
    npm_cmd = resolve_npm_command()
    return run_command([*npm_cmd, "install"], cwd=UI_DIR, description="npm install")


def build_web() -> bool:
    print("[BUILD] Building frontend...")
    if not ensure_npm_dependencies():
        return False

    npm_cmd = resolve_npm_command()
    if not run_command(
        [*npm_cmd, "run", "build"], cwd=UI_DIR, description="Vite build"
    ):
        return False

    index_html = UI_DIST_DIR / "index.html"
    if not index_html.exists():
        print(f"[ERROR] Frontend build failed: {index_html} not found")
        return False

    print(f"[BUILD] Frontend built successfully: {index_html}")
    return True


def write_runtime_manifest() -> bool:
    print("[BUILD] Writing runtime manifest...")
    DIST_DIR.mkdir(parents=True, exist_ok=True)
    payload = build_release_manifest()
    RUNTIME_MANIFEST_PATH.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2, sort_keys=True),
        encoding="utf-8",
    )
    print(f"[BUILD] Runtime manifest created: {RUNTIME_MANIFEST_PATH}")
    return True


def write_build_metadata() -> bool:
    print("[BUILD] Writing build metadata...")
    DIST_DIR.mkdir(parents=True, exist_ok=True)
    payload = {
        "appName": APP_NAME,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "runtimeManifest": str(RUNTIME_MANIFEST_PATH),
        "version": get_app_version(),
    }
    BUILD_METADATA_PATH.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2, sort_keys=True),
        encoding="utf-8",
    )
    print(f"[BUILD] Build metadata created: {BUILD_METADATA_PATH}")
    return True


def find_pyinstaller_command() -> list[str] | None:
    if importlib.util.find_spec("PyInstaller") is not None:
        return [sys.executable, "-m", "PyInstaller"]

    executable_name = "pyinstaller.exe" if os.name == "nt" else "pyinstaller"
    pyinstaller_bin = Path(sys.executable).with_name(executable_name)
    if pyinstaller_bin.exists():
        return [str(pyinstaller_bin)]

    print("[ERROR] PyInstaller is not installed in the active Poetry environment.")
    print("  Install it with: poetry add --group dev pyinstaller")
    return None


def build_app() -> bool:
    print("[BUILD] Building desktop app bundle...")

    pyinstaller_cmd = find_pyinstaller_command()
    if not pyinstaller_cmd:
        return False

    if not UI_DIST_DIR.exists():
        print(f"[ERROR] Frontend assets missing: {UI_DIST_DIR}")
        print("  Run the frontend build first or use the default build flow.")
        return False

    cmd = [
        *pyinstaller_cmd,
        "--noconfirm",
        "--clean",
        "--distpath",
        str(APP_DIST_DIR),
        "--workpath",
        str(BUILD_DIR / "pyinstaller"),
        str(ROOT_DIR / "PyInstaller.spec"),
    ]

    if not run_command(cmd, cwd=ROOT_DIR, description="PyInstaller build"):
        return False

    exe_path = APP_BUNDLE_DIR / f"{APP_NAME}.exe"
    if exe_path.exists():
        size_mb = sum(
            path.stat().st_size for path in APP_BUNDLE_DIR.rglob("*") if path.is_file()
        ) / (1024 * 1024)
        print(f"[BUILD] App bundle created: {APP_BUNDLE_DIR} ({size_mb:.1f} MB)")
        return True

    print(f"[ERROR] App executable not found at {exe_path}")
    return False


def find_inno_setup_command() -> list[str] | None:
    custom_compiler = os.environ.get("INNO_SETUP_COMPILER")
    if custom_compiler:
        return [custom_compiler]

    for candidate in (
        shutil.which("iscc"),
        r"C:\Program Files (x86)\Inno Setup 6\ISCC.exe",
        r"C:\Program Files\Inno Setup 6\ISCC.exe",
    ):
        if candidate and Path(candidate).exists():
            return [candidate]

    print("[ERROR] Inno Setup compiler not found.")
    print("  Set INNO_SETUP_COMPILER or install Inno Setup 6 to build the installer.")
    return None


def build_installer() -> bool:
    print("[BUILD] Building Inno Setup installer...")
    inno_cmd = find_inno_setup_command()
    if not inno_cmd:
        return False
    if not APP_BUNDLE_DIR.exists():
        print(f"[ERROR] App bundle missing: {APP_BUNDLE_DIR}")
        return False
    if not INNO_SCRIPT_PATH.exists():
        print(f"[ERROR] Inno Setup script missing: {INNO_SCRIPT_PATH}")
        return False

    env = os.environ.copy()
    env["APP_VERSION"] = get_app_version()
    env["APP_VERSION_NUMERIC"] = to_windows_version(env["APP_VERSION"])
    try:
        result = subprocess.run(
            [*inno_cmd, str(INNO_SCRIPT_PATH)],
            cwd=ROOT_DIR,
            env=env,
            check=False,
        )
    except FileNotFoundError:
        print(f"[ERROR] Command not found: {inno_cmd[0]}")
        return False

    if result.returncode != 0:
        print(f"[ERROR] Inno Setup build failed with code {result.returncode}")
        return False

    print("[BUILD] Installer created successfully.")
    return True


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Build Easy Video Studio")
    parser.add_argument("--clean", action="store_true", help="Clean before building")
    parser.add_argument("--web-only", action="store_true", help="Build frontend only")
    parser.add_argument(
        "--app-only",
        "--exe-only",
        dest="app_only",
        action="store_true",
        help="Build the PyInstaller desktop bundle only and reuse existing ui/dist",
    )
    parser.add_argument(
        "--installer-only",
        action="store_true",
        help="Build the Inno Setup installer only and reuse dist/app",
    )
    parser.add_argument(
        "--skip-installer",
        action="store_true",
        help="Skip the Inno Setup step during the default build flow",
    )
    parser.add_argument(
        "--all",
        action="store_true",
        help="Build frontend, desktop bundle, and installer",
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

    if args.app_only:
        if not write_runtime_manifest():
            return 1
        if not write_build_metadata():
            return 1
        return 0 if build_app() else 1

    if args.installer_only:
        if not write_build_metadata():
            return 1
        return 0 if build_installer() else 1

    if args.all:
        if not build_web():
            return 1
        if not write_runtime_manifest():
            return 1
        if not write_build_metadata():
            return 1
        if not build_app():
            return 1
        if not args.skip_installer and not build_installer():
            return 1
        return 0

    if not build_web():
        return 1
    if not write_runtime_manifest():
        return 1
    if not write_build_metadata():
        return 1
    if not build_app():
        return 1
    if not args.skip_installer and not build_installer():
        return 1

    print("=" * 50)
    print("[BUILD] Build completed successfully!")
    print("=" * 50)
    return 0


if __name__ == "__main__":
    sys.exit(main())
