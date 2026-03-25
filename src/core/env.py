import os
import sys

# Tự động detect mode (Dev hoặc Production)
IS_FROZEN = getattr(sys, "frozen", False)
MODE = "production" if IS_FROZEN else "dev"


def get_app_data_dir() -> str:
    """Trả về thư mục AppData gốc chứa tất cả dữ liệu của app"""
    # Windows: %APPDATA%, Mac: ~/Library/Application Support, Linux: ~/.config
    if sys.platform == "win32":
        base_dir = os.environ.get("APPDATA", os.path.expanduser("~"))
    elif sys.platform == "darwin":
        base_dir = os.path.expanduser("~/Library/Application Support")
    else:
        base_dir = os.environ.get("XDG_CONFIG_HOME", os.path.expanduser("~/.config"))

    app_folder = (
        "easy-video-editor" if MODE == "production" else "easy-video-editor.dev"
    )
    return os.path.join(base_dir, app_folder)


# Các thư mục con cố định
APP_DATA_DIR = get_app_data_dir()
TEMP_DIR = os.path.join(APP_DATA_DIR, "temp")
OUTPUT_DIR = os.path.join(APP_DATA_DIR, "output")
PROJECTS_DIR = os.path.join(APP_DATA_DIR, "projects")
SETTINGS_PATH = os.path.join(APP_DATA_DIR, "settings.json")
RECENT_PROJECTS_PATH = os.path.join(APP_DATA_DIR, "recent_projects.json")
LIBRARY_DIR = os.path.join(APP_DATA_DIR, "library")
LIBRARY_ASSETS_DIR = os.path.join(LIBRARY_DIR, "assets")
LIBRARY_DB_PATH = os.path.join(LIBRARY_DIR, "library.json")


def ensure_directories():
    """Đảm bảo mọi thư mục làm việc đã được khởi tạo"""
    for d in [
        APP_DATA_DIR,
        TEMP_DIR,
        OUTPUT_DIR,
        PROJECTS_DIR,
        LIBRARY_DIR,
        LIBRARY_ASSETS_DIR,
    ]:
        os.makedirs(d, exist_ok=True)


# Tự động chạy khi import
ensure_directories()
