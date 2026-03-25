import webview
import sys
import json
from src.core import project
from src.api import tts
from src.api import render

class Api:
    def __init__(self):
        self._is_maximized = False
        self._restore_rect = None  # (x, y, width, height)

    def minimize_window(self):
        if webview.windows:
            webview.windows[0].minimize()

    def maximize_window(self):
        """Toggle maximize/restore — chiếm toàn màn hình trừ taskbar."""
        if not webview.windows:
            return
        win = webview.windows[0]

        if self._is_maximized:
            # Restore về kích thước cũ
            if self._restore_rect:
                x, y, w, h = self._restore_rect
                win.move(x, y)
                win.resize(w, h)
            self._is_maximized = False
        else:
            # Lưu vị trí hiện tại bằng pywebview API
            self._restore_rect = (win.x, win.y, win.width, win.height)

            # Lấy work area của màn hình (trừ taskbar) qua ctypes
            if sys.platform == "win32":
                import ctypes
                import ctypes.wintypes
                wa = ctypes.wintypes.RECT()
                ctypes.windll.user32.SystemParametersInfoW(48, 0, ctypes.byref(wa), 0)
                wa_x, wa_y = wa.left, wa.top
                wa_w, wa_h = wa.right - wa.left, wa.bottom - wa.top
            else:
                wa_x, wa_y, wa_w, wa_h = 0, 0, 1920, 1080

            win.move(wa_x, wa_y)
            win.resize(wa_w, wa_h)
            self._is_maximized = True

    def close_window(self):
        if webview.windows:
            webview.windows[0].destroy()

    def get_app_info(self):
        return {
            "version": "0.1.0",
            "platform": sys.platform
        }

    def open_file_dialog(self, file_types=None):
        """Mở hộp thoại chọn file, trả về đường dẫn file đầu tiên hoặc None"""
        if not webview.windows:
            return None
            
        try:
            # File types format in pywebview: ('All files (*.*)', 'Images (*.jpg;*.png)')
            result = webview.windows[0].create_file_dialog(
                webview.OPEN_DIALOG, 
                allow_multiple=False,
                file_types=file_types or tuple()
            )
            return result[0] if result else None
        except Exception as e:
            return None

    def save_file_dialog(self, default_name="project", save_filename=""):
        """Mở hộp thoại lưu file"""
        if not webview.windows:
            return None
        try:
            result = webview.windows[0].create_file_dialog(
                webview.SAVE_DIALOG, 
                save_filename=save_filename
            )
            return result if isinstance(result, str) else result[0] if result else None
        except Exception as e:
            return None

    def save_project(self, data: str):
        """Nhận chuỗi JSON từ frontend để lưu project"""
        try:
            parsed_data = json.loads(data)
            path = self.save_file_dialog(save_filename="project.json")
            if not path:
                return {"success": False, "error": "Cancelled"}
                
            return project.save_project(path, parsed_data)
        except Exception as e:
            return {"success": False, "error": str(e)}

    def load_project(self):
        """Mở dialog cho chọn file json rồi parse trả về frontend"""
        path = self.open_file_dialog(file_types=('JSON files (*.json)', 'All files (*.*)'))
        if not path:
            return {"success": False, "error": "Cancelled"}
            
        return project.load_project(path)

    def export_video(self, elements_json: str, config_json: str):
        return render.render_video(elements_json, config_json)

    def run_tts(self, text: str, voice: str, speed: str, pitch: float):
        return tts.generate_speech(text, voice, speed, pitch)

    def run_stt(self, audio_path: str, language: str):
        pass
