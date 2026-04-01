# -*- mode: python ; coding: utf-8 -*-
from __future__ import annotations

import logging as stdlib_logging
import sysconfig
from pathlib import Path

from PyInstaller.utils.hooks import collect_data_files, collect_submodules, copy_metadata


ROOT_DIR = Path(globals().get("SPECPATH", ".")).resolve()
UI_DIST_DIR = ROOT_DIR / "ui" / "dist"
DIST_RUNTIME_MANIFEST = ROOT_DIR / "dist" / "runtime-manifest.json"
ICON_PATH = ROOT_DIR / "src" / "resources" / "icon.ico"
LOGGING_DIR = Path(stdlib_logging.__file__).resolve().parent
STDLIB_DIR = Path(sysconfig.get_paths()["stdlib"]).resolve()
APP_NAME = "EasyVideoStudio"


def _valid_hiddenimports(module_name: str):
    return [
        item
        for item in collect_submodules(module_name)
        if isinstance(item, str)
        and "-" not in item
        and ".__pyinstaller." not in item
    ]


def _stdlib_data_entries() -> list[tuple[str, str]]:
    excluded_names = {
        "__pycache__",
        "ensurepip",
        "idlelib",
        "lib-dynload",
        "site-packages",
        "test",
        "tests",
        "tkinter",
        "turtledemo",
        "venv",
    }
    entries: list[tuple[str, str]] = []
    for child in STDLIB_DIR.iterdir():
        if child.name in excluded_names or child.name.startswith("."):
            continue
        if child.is_dir():
            entries.append((str(child), child.name))
            continue
        if child.suffix == ".py":
            entries.append((str(child), "."))
    return entries

datas = [
    (str(UI_DIST_DIR), "ui/dist"),
    *_stdlib_data_entries(),
]
datas += collect_data_files("pip", include_py_files=True)
datas += copy_metadata("imageio")
datas += copy_metadata("pip")
if DIST_RUNTIME_MANIFEST.exists():
    datas.append((str(DIST_RUNTIME_MANIFEST), "."))
if ICON_PATH.exists():
    datas.append((str(ICON_PATH), "src/resources"))

binaries = []
hiddenimports = [
    *_valid_hiddenimports("webview"),
    *_valid_hiddenimports("edge_tts"),
    "logging",
    "logging.handlers",
    "moviepy.audio.io.ffmpeg_audiowriter",
    "moviepy.video.io.ffmpeg_writer",
    "imageio_ffmpeg",
]

a = Analysis(
    ["src/main.py"],
    pathex=[str(ROOT_DIR)],
    binaries=binaries,
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[str(ROOT_DIR / "build_hooks")],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[
        "torch",
        "whisper",
        "torchaudio",
        "triton",
        "pip",
        "pip._internal",
        "pip._vendor",
    ],
    noarchive=False,
    optimize=0,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name=APP_NAME,
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    icon=str(ICON_PATH) if ICON_PATH.exists() else None,
)
coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=True,
    upx_exclude=[],
    name=APP_NAME,
)
