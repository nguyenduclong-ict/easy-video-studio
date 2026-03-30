"""Native window helpers for the frameless Windows shell."""

from __future__ import annotations

import ctypes
import sys
import time
from pathlib import Path

WM_SETICON = 0x0080
ICON_BIG = 1
IMAGE_ICON = 1
LR_LOADFROMFILE = 0x0010
GWL_STYLE = -16
WS_MINIMIZEBOX = 0x00020000
WS_SYSMENU = 0x00080000
SWP_NOSIZE = 0x0001
SWP_NOMOVE = 0x0002
SWP_NOZORDER = 0x0004
SWP_NOACTIVATE = 0x0010
SWP_FRAMECHANGED = 0x0020


def _find_window_handle(window_title: str) -> int | None:
    """Return the native HWND for the main pywebview window title."""
    if sys.platform != "win32":
        return None

    handle = ctypes.windll.user32.FindWindowW(None, window_title)
    return int(handle) if handle else None


def apply_window_icon(icon_path: Path | None, window_title: str) -> None:
    """Apply the desktop icon on Windows via HWND lookup when pywebview ignores it."""
    if not icon_path or sys.platform != "win32":
        return

    time.sleep(0.2)

    try:
        user32 = ctypes.windll.user32
        handle = _find_window_handle(window_title)
        if not handle:
            return

        big_icon_handle = user32.LoadImageW(
            None,
            str(icon_path),
            IMAGE_ICON,
            64,
            64,
            LR_LOADFROMFILE,
        )
        if big_icon_handle:
            user32.SendMessageW(handle, WM_SETICON, ICON_BIG, big_icon_handle)
    except Exception:
        return


def apply_frameless_taskbar_styles(window_title: str) -> None:
    """Restore native minimize/taskbar behavior for the frameless Windows shell."""
    if sys.platform != "win32":
        return

    time.sleep(0.2)

    try:
        user32 = ctypes.windll.user32
        handle = _find_window_handle(window_title)
        if not handle:
            return

        current_style = user32.GetWindowLongW(handle, GWL_STYLE)
        desired_style = current_style | WS_MINIMIZEBOX | WS_SYSMENU
        if desired_style == current_style:
            return

        user32.SetWindowLongW(handle, GWL_STYLE, desired_style)
        user32.SetWindowPos(
            handle,
            None,
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED,
        )
    except Exception:
        return
