from __future__ import annotations

import ctypes
import ctypes.wintypes
import importlib
import json
import multiprocessing
import os
import queue
import subprocess
import sys
import threading
import uuid

import webview

from src.api import stt, tts
from src.core import library, project, subtitles
from src.core.env import OUTPUT_DIR, TEMP_DIR
from src.core.media_server import MediaServer
from src.core.runtime import ensure_feature_ready, get_runtime_status
from src.core.settings import get_settings, save_settings
from src.utils.app_metadata import get_app_version


def _get_dialog_kind(kind_name: str, legacy_name: str):
    file_dialog = getattr(webview, "FileDialog", None)
    if file_dialog is not None and hasattr(file_dialog, kind_name):
        return getattr(file_dialog, kind_name)
    return getattr(webview, legacy_name)


OPEN_DIALOG_KIND = _get_dialog_kind("OPEN", "OPEN_DIALOG")
SAVE_DIALOG_KIND = _get_dialog_kind("SAVE", "SAVE_DIALOG")
FOLDER_DIALOG_KIND = _get_dialog_kind("FOLDER", "FOLDER_DIALOG")


def _get_render_api():
    return importlib.import_module("src.api.render")


def _run_export_video_job(
    project_json: str,
    config_json: str,
    result_queue: multiprocessing.queues.Queue,
) -> None:
    def progress_callback(payload: dict) -> None:
        result_queue.put({"type": "progress", "payload": payload})

    ensure_feature_ready("render", progress_callback=progress_callback)
    result = _get_render_api().render_video(
        project_json, config_json, progress_callback
    )
    result_queue.put({"type": "result", "result": result})


def _cleanup_export_output_path(path: str | None) -> None:
    if not path or not isinstance(path, str):
        return
    try:
        if os.path.exists(path):
            os.remove(path)
    except Exception:
        return


def _cleanup_export_temp_dir(path: str | None) -> None:
    if not path or not isinstance(path, str):
        return
    try:
        if os.path.isdir(path):
            for child_name in os.listdir(path):
                child_path = os.path.join(path, child_name)
                if os.path.isdir(child_path):
                    _cleanup_export_temp_dir(child_path)
                else:
                    _cleanup_export_output_path(child_path)
            os.rmdir(path)
    except Exception:
        return


def _resolve_export_temp_audio_path(
    output_path: str | None, audio_codec: str = "aac"
) -> str | None:
    return None


class Api:
    def __init__(
        self,
        media_server: MediaServer | None = None,
        initial_runtime_ready: bool = True,
        runtime_model_name: str = "small",
    ):
        self._is_maximized = False
        self._restore_rect = None
        self._media_server = media_server
        self._runtime_model_name = runtime_model_name
        self._stt_jobs: dict[str, dict] = {}
        self._stt_jobs_lock = threading.Lock()
        self._tts_jobs: dict[str, dict] = {}
        self._tts_jobs_lock = threading.Lock()
        self._export_jobs: dict[str, dict] = {}
        self._export_jobs_lock = threading.Lock()
        self._runtime_prepare_jobs: dict[str, dict] = {}
        self._runtime_prepare_jobs_lock = threading.Lock()
        self._app_bootstrap_lock = threading.Lock()
        self._app_bootstrap_state = {
            "error": None,
            "errorKey": None,
            "feature": None,
            "isPreparing": False,
            "isReady": initial_runtime_ready,
            "jobId": "app-runtime-bootstrap",
            "message": (
                "Environment ready."
                if initial_runtime_ready
                else "Preparing application environment..."
            ),
            "messageKey": (
                "Environment ready."
                if initial_runtime_ready
                else "Preparing application environment..."
            ),
            "modelName": runtime_model_name,
            "percent": 100 if initial_runtime_ready else 0,
        }

    def _allow_media_path(self, path: str | None) -> None:
        if not self._media_server or not path:
            return
        self._media_server.allow_path(path)

    def _allow_project_from_result(self, result: dict) -> None:
        if not result.get("success"):
            return
        data = result.get("data")
        if isinstance(data, dict):
            project_path = data.get("path")
            if isinstance(project_path, str):
                self._allow_media_path(project_path)

        project_file_path = result.get("projectFilePath")
        if isinstance(project_file_path, str):
            self._allow_media_path(project_file_path)

    def _emit_frontend_event(self, event_name: str, payload: dict) -> None:
        if not webview.windows:
            return
        serialized_payload = json.dumps(payload, ensure_ascii=False)
        script = (
            f'window.dispatchEvent(new CustomEvent("easy-video-editor:{event_name}", '
            f"{{ detail: {serialized_payload} }}));"
        )
        try:
            webview.windows[0].evaluate_js(script)
        except Exception:
            return

    def _emit_stt_event(self, event_name: str, payload: dict) -> None:
        self._emit_frontend_event(event_name, payload)

    def _emit_tts_event(self, event_name: str, payload: dict) -> None:
        self._emit_frontend_event(event_name, payload)

    def _emit_export_event(self, event_name: str, payload: dict) -> None:
        self._emit_frontend_event(event_name, payload)

    def _emit_runtime_event(self, event_name: str, payload: dict) -> None:
        self._emit_frontend_event(event_name, payload)

    def _get_app_bootstrap_state(self) -> dict:
        with self._app_bootstrap_lock:
            return dict(self._app_bootstrap_state)

    def _set_app_bootstrap_state(self, **updates) -> dict:
        with self._app_bootstrap_lock:
            self._app_bootstrap_state.update(updates)
            return dict(self._app_bootstrap_state)

    def _bootstrap_percent_for_feature(self, feature: str, percent: int | float) -> int:
        ranges = {
            "startup": (0, 20),
            "render": (20, 40),
            "stt-core": (40, 100),
            "stt": (40, 100),
        }
        start, end = ranges.get(feature, (0, 100))
        normalized = max(0, min(float(percent), 100.0))
        return int(round(start + ((end - start) * normalized / 100.0)))

    def _emit_app_bootstrap_event(self, event_name: str, payload: dict) -> None:
        state = self._set_app_bootstrap_state(**payload)
        self._emit_runtime_event(event_name, state)

    def start_app_runtime_bootstrap(self):
        state = self._get_app_bootstrap_state()
        if state.get("isReady") is True:
            return {"success": True, "alreadyReady": True}
        if state.get("isPreparing") is True:
            return {"success": True, "alreadyRunning": True}

        started_state = self._set_app_bootstrap_state(
            error=None,
            errorKey=None,
            feature="startup",
            isPreparing=True,
            isReady=False,
            message="Preparing application environment...",
            messageKey="Preparing application environment...",
            percent=0,
        )
        self._emit_runtime_event("app-runtime-bootstrap-started", started_state)

        def worker() -> None:
            try:
                for feature_name in ("startup", "render", "stt-core"):

                    def progress_callback(
                        payload: dict,
                        active_feature: str = feature_name,
                    ) -> None:
                        percent = self._bootstrap_percent_for_feature(
                            active_feature,
                            payload.get("percent", 0),
                        )
                        self._emit_app_bootstrap_event(
                            "app-runtime-bootstrap-progress",
                            {
                                "error": None,
                                "errorKey": None,
                                "feature": active_feature,
                                "isPreparing": True,
                                "isReady": False,
                                "message": payload.get("message"),
                                "messageKey": payload.get("messageKey"),
                                "messageParams": payload.get("messageParams"),
                                "percent": percent,
                            },
                        )

                    ensure_feature_ready(
                        feature_name,
                        model_name=self._runtime_model_name,
                        progress_callback=progress_callback,
                    )

                completed_state = self._set_app_bootstrap_state(
                    error=None,
                    errorKey=None,
                    feature=None,
                    isPreparing=False,
                    isReady=True,
                    message="Environment ready.",
                    messageKey="Environment ready.",
                    percent=100,
                )
                self._emit_runtime_event(
                    "app-runtime-bootstrap-completed", completed_state
                )
            except BaseException as exc:
                failed_state = self._set_app_bootstrap_state(
                    error=str(exc),
                    errorKey=str(exc),
                    feature=None,
                    isPreparing=False,
                    isReady=False,
                    message="Runtime preparation failed.",
                    messageKey="Runtime preparation failed.",
                    percent=0,
                )
                self._emit_runtime_event("app-runtime-bootstrap-failed", failed_state)

        threading.Thread(
            target=worker,
            name="app-runtime-bootstrap",
            daemon=True,
        ).start()
        return {"success": True}

    def _watch_runtime_prepare_job(
        self,
        job_id: str,
        worker_thread: threading.Thread,
        result_queue: queue.Queue,
    ) -> None:
        final_result: dict | None = None

        while True:
            try:
                message = result_queue.get(timeout=0.2)
            except queue.Empty:
                if worker_thread.is_alive():
                    continue
                with self._runtime_prepare_jobs_lock:
                    job = self._runtime_prepare_jobs.get(job_id)
                    if not job:
                        return
                    if job.get("cancelled"):
                        break
                final_result = {
                    "success": False,
                    "error": "Runtime preparation failed.",
                    "errorKey": "Runtime preparation failed.",
                }
                break

            if not isinstance(message, dict):
                continue

            message_type = message.get("type")
            if message_type == "progress":
                payload = message.get("payload")
                if isinstance(payload, dict):
                    self._emit_runtime_event(
                        "runtime-prepare-progress",
                        {
                            "jobId": job_id,
                            **payload,
                        },
                    )
                continue

            if message_type == "result":
                payload = message.get("result")
                final_result = payload if isinstance(payload, dict) else None
                break

        worker_thread.join(timeout=1)
        with self._runtime_prepare_jobs_lock:
            job = self._runtime_prepare_jobs.pop(job_id, None)
        if not job:
            return

        if job.get("cancelled"):
            self._emit_runtime_event(
                "runtime-prepare-failed",
                {
                    "jobId": job_id,
                    "feature": job.get("feature"),
                    "error": "Runtime preparation was cancelled.",
                    "errorKey": "Runtime preparation was cancelled.",
                    "cancelled": True,
                },
            )
            return

        if final_result and final_result.get("success"):
            self._emit_runtime_event(
                "runtime-prepare-completed",
                {
                    "jobId": job_id,
                    "feature": job.get("feature"),
                    "message": "Environment ready.",
                    "messageKey": "Environment ready.",
                    "percent": 100,
                    "artifacts": final_result.get("artifacts", []),
                },
            )
            return

        self._emit_runtime_event(
            "runtime-prepare-failed",
            {
                "jobId": job_id,
                "feature": job.get("feature"),
                "error": (
                    final_result.get("error")
                    if isinstance(final_result, dict)
                    else "Runtime preparation failed."
                ),
                "errorKey": (
                    final_result.get("errorKey")
                    if isinstance(final_result, dict)
                    and isinstance(final_result.get("errorKey"), str)
                    else "Runtime preparation failed."
                ),
            },
        )

    def _watch_export_video_job(
        self,
        job_id: str,
        worker_process: multiprocessing.process.BaseProcess,
        result_queue: multiprocessing.queues.Queue,
    ) -> None:
        final_result: dict | None = None

        while True:
            try:
                message = result_queue.get(timeout=0.2)
            except queue.Empty:
                if worker_process.is_alive():
                    continue
                with self._export_jobs_lock:
                    job = self._export_jobs.get(job_id)
                    if not job:
                        return
                    if job.get("cancelled"):
                        break
                final_result = {
                    "success": False,
                    "error": "Export process stopped unexpectedly.",
                    "errorKey": "Export process stopped unexpectedly.",
                }
                break

            if not isinstance(message, dict):
                continue

            message_type = message.get("type")
            if message_type == "progress":
                payload = message.get("payload")
                if not isinstance(payload, dict):
                    continue
                stage = payload.get("stage")
                if stage not in {"completed", "failed"}:
                    self._emit_export_event("export-video-progress", payload)
                continue

            if message_type == "result":
                payload = message.get("result")
                final_result = payload if isinstance(payload, dict) else None
                break

        worker_process.join(timeout=1)
        with self._export_jobs_lock:
            job = self._export_jobs.pop(job_id, None)
        if not job:
            return

        if job.get("cancelled"):
            _cleanup_export_output_path(job.get("outputPath"))
            _cleanup_export_output_path(job.get("tempAudioPath"))
            _cleanup_export_temp_dir(job.get("tempWorkDir"))
            self._emit_export_event("export-video-cancelled", {"jobId": job_id})
            return

        if final_result and final_result.get("success"):
            self._emit_export_event(
                "export-video-completed",
                {
                    "jobId": job_id,
                    "message": "Export complete",
                    "messageKey": "Export complete",
                    "percent": 100,
                    "path": final_result.get("path"),
                    "encoder": final_result.get("encoder"),
                    "encoderMode": final_result.get("encoderMode"),
                    "renderDurationSeconds": final_result.get("renderDurationSeconds"),
                },
            )
            return

        self._emit_export_event(
            "export-video-failed",
            {
                "jobId": job_id,
                "message": (
                    final_result.get("error")
                    if isinstance(final_result, dict)
                    else "Export failed"
                ),
                "messageKey": (
                    final_result.get("errorKey")
                    if isinstance(final_result, dict)
                    and isinstance(final_result.get("errorKey"), str)
                    else "Export failed"
                ),
                "percent": 0,
            },
        )

    def _watch_extract_script_job(
        self,
        job_id: str,
        worker_process: multiprocessing.process.BaseProcess,
        result_queue: multiprocessing.queues.Queue,
    ) -> None:
        final_result: dict | None = None

        while True:
            try:
                message = result_queue.get(timeout=0.2)
            except queue.Empty:
                if worker_process.is_alive():
                    continue
                with self._stt_jobs_lock:
                    job = self._stt_jobs.get(job_id)
                    if not job:
                        return
                    if job.get("cancelled"):
                        break
                final_result = {
                    "success": False,
                    "error": "Script extraction stopped unexpectedly.",
                    "errorKey": "Script extraction stopped unexpectedly.",
                }
                break

            if not isinstance(message, dict):
                continue

            if message.get("type") == "progress":
                self._emit_stt_event(
                    "extract-job-progress",
                    {
                        "jobId": job_id,
                        "stage": message.get("stage"),
                        "message": message.get("message"),
                        "messageKey": message.get("messageKey"),
                        "messageParams": message.get("messageParams"),
                    },
                )
                continue

            if message.get("type") == "result":
                payload = message.get("result")
                final_result = payload if isinstance(payload, dict) else None
                break

        worker_process.join(timeout=1)
        with self._stt_jobs_lock:
            job = self._stt_jobs.pop(job_id, None)
        if not job:
            return

        if job.get("cancelled"):
            self._emit_stt_event("extract-job-cancelled", {"jobId": job_id})
            return

        if final_result and final_result.get("success"):
            self._emit_stt_event(
                "extract-job-completed",
                {
                    "jobId": job_id,
                    "text": final_result.get("text"),
                    "detectedLanguage": final_result.get("detectedLanguage"),
                },
            )
            return

        self._emit_stt_event(
            "extract-job-failed",
            {
                "jobId": job_id,
                "error": (
                    final_result.get("error")
                    if isinstance(final_result, dict)
                    else "Could not extract script from the selected file."
                ),
                "errorKey": (
                    final_result.get("errorKey")
                    if isinstance(final_result, dict)
                    and isinstance(final_result.get("errorKey"), str)
                    else "Could not extract script from the selected file."
                ),
            },
        )

    def _watch_voice_generation_job(
        self,
        job_id: str,
        worker_process: multiprocessing.process.BaseProcess,
        result_queue: multiprocessing.queues.Queue,
    ) -> None:
        final_result: dict | None = None

        while True:
            try:
                message = result_queue.get(timeout=0.2)
            except queue.Empty:
                if worker_process.is_alive():
                    continue
                with self._tts_jobs_lock:
                    job = self._tts_jobs.get(job_id)
                    if not job:
                        return
                    if job.get("cancelled"):
                        break
                final_result = {
                    "success": False,
                    "error": "Voice-over generation stopped unexpectedly.",
                    "errorKey": "Voice-over generation stopped unexpectedly.",
                }
                break

            if not isinstance(message, dict):
                continue

            if message.get("type") == "progress":
                self._emit_tts_event(
                    "voice-job-progress",
                    {
                        "jobId": job_id,
                        "stage": message.get("stage"),
                        "message": message.get("message"),
                        "messageKey": message.get("messageKey"),
                        "messageParams": message.get("messageParams"),
                    },
                )
                continue

            if message.get("type") == "result":
                payload = message.get("result")
                final_result = payload if isinstance(payload, dict) else None
                break

        worker_process.join(timeout=1)
        with self._tts_jobs_lock:
            job = self._tts_jobs.pop(job_id, None)
        if not job:
            return

        if job.get("cancelled"):
            self._emit_tts_event("voice-job-cancelled", {"jobId": job_id})
            return

        if final_result and final_result.get("success"):
            path = final_result.get("path")
            if isinstance(path, str):
                self._allow_media_path(path)
            self._emit_tts_event(
                "voice-job-completed",
                {
                    "jobId": job_id,
                    "path": final_result.get("path"),
                    "filename": final_result.get("filename"),
                    "duration": final_result.get("duration"),
                    "captions": final_result.get("captions"),
                },
            )
            return

        self._emit_tts_event(
            "voice-job-failed",
            {
                "jobId": job_id,
                "error": (
                    final_result.get("error")
                    if isinstance(final_result, dict)
                    else "Could not generate voice-over from the current script."
                ),
                "errorKey": (
                    final_result.get("errorKey")
                    if isinstance(final_result, dict)
                    and isinstance(final_result.get("errorKey"), str)
                    else "Could not generate voice-over from the current script."
                ),
            },
        )

    def _get_windows_scale_factor(self) -> float:
        if sys.platform != "win32":
            return 1.0

        try:
            get_dpi_for_system = getattr(ctypes.windll.user32, "GetDpiForSystem", None)
            if get_dpi_for_system is not None:
                return max(get_dpi_for_system() / 96.0, 1.0)
        except Exception:
            pass

        return 1.0

    def _restore_window_rect(self, win: webview.Window, x: int, y: int, w: int, h: int):
        # Resize first, then move. On Windows the inverse order can shift the
        # restored top-left corner because the window bounds get recalculated
        # during resize from a maximized-like state.
        win.resize(w, h)
        win.move(x, y)

    def _infer_stt_mode(self, input_path: str) -> str:
        ext = os.path.splitext(input_path)[1].lower()
        audio_exts = {".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg"}
        video_exts = {".mp4", ".mov", ".mkv", ".avi", ".webm", ".m4v"}
        if ext in audio_exts:
            return "audio"
        if ext in video_exts:
            return "video"
        return "audio"

    def minimize_window(self):
        if webview.windows:
            webview.windows[0].minimize()

    def maximize_window(self):
        if not webview.windows:
            return
        win = webview.windows[0]

        if self._is_maximized:
            if self._restore_rect:
                x, y, w, h = self._restore_rect
                self._restore_window_rect(win, x, y, w, h)
            self._is_maximized = False
            return

        self._restore_rect = (win.x, win.y, win.width, win.height)
        if sys.platform == "win32":
            wa = ctypes.wintypes.RECT()
            ctypes.windll.user32.SystemParametersInfoW(48, 0, ctypes.byref(wa), 0)
            scale = self._get_windows_scale_factor()
            wa_left = int(getattr(wa, "left"))
            wa_top = int(getattr(wa, "top"))
            wa_right = int(getattr(wa, "right"))
            wa_bottom = int(getattr(wa, "bottom"))
            wa_x = int(wa_left / scale)
            wa_y = int(wa_top / scale)
            wa_w = wa_right - wa_left
            wa_h = wa_bottom - wa_top
        else:
            wa_x, wa_y, wa_w, wa_h = 0, 0, 1920, 1080

        win.move(wa_x, wa_y)
        win.resize(wa_w, wa_h)
        self._is_maximized = True

    def close_window(self):
        if webview.windows:
            webview.windows[0].destroy()

    def get_app_info(self):
        return {"version": get_app_version(), "platform": sys.platform}

    def get_runtime_status(self, model_name: str = "small"):
        try:
            return get_runtime_status(model_name)
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def get_app_bootstrap_state(self):
        return {"success": True, "data": self._get_app_bootstrap_state()}

    def prepare_runtime(self, feature: str, model_name: str = "small"):
        if feature not in {"startup", "render", "stt"}:
            return {
                "success": False,
                "error": f"Unsupported runtime feature: {feature}",
            }

        job_id = str(uuid.uuid4())
        result_queue: queue.Queue = queue.Queue()
        cancel_event = threading.Event()

        def progress_callback(payload: dict) -> None:
            result_queue.put({"type": "progress", "payload": payload})

        def worker() -> None:
            try:
                result = ensure_feature_ready(
                    feature,
                    model_name=model_name,
                    progress_callback=progress_callback,
                    cancel_event=cancel_event,
                )
                result_queue.put({"type": "result", "result": result})
            except BaseException as exc:
                result_queue.put(
                    {
                        "type": "result",
                        "result": {
                            "success": False,
                            "error": str(exc),
                            "errorKey": str(exc),
                        },
                    }
                )

        worker_thread = threading.Thread(
            target=worker,
            name=f"runtime-prepare-{job_id}",
            daemon=True,
        )
        with self._runtime_prepare_jobs_lock:
            self._runtime_prepare_jobs[job_id] = {
                "feature": feature,
                "modelName": model_name,
                "cancelEvent": cancel_event,
                "workerThread": worker_thread,
                "resultQueue": result_queue,
                "cancelled": False,
            }

        self._emit_runtime_event(
            "runtime-prepare-started",
            {
                "jobId": job_id,
                "feature": feature,
                "message": "Preparing environment...",
                "messageKey": "Preparing environment...",
                "percent": 0,
            },
        )
        worker_thread.start()
        watcher_thread = threading.Thread(
            target=self._watch_runtime_prepare_job,
            args=(job_id, worker_thread, result_queue),
            name=f"runtime-watch-{job_id}",
            daemon=True,
        )
        watcher_thread.start()
        return {"success": True, "jobId": job_id}

    def cancel_runtime_prepare(self, job_id: str):
        with self._runtime_prepare_jobs_lock:
            job = self._runtime_prepare_jobs.get(job_id)
            if not job:
                return {"success": False, "error": "Runtime prepare job not found."}
            job["cancelled"] = True
            cancel_event = job.get("cancelEvent")
        if isinstance(cancel_event, threading.Event):
            cancel_event.set()
        return {"success": True}

    def open_file_dialog(self, file_types=None, allow_multiple: bool = False):
        if not webview.windows:
            return None
        try:
            result = webview.windows[0].create_file_dialog(
                OPEN_DIALOG_KIND,
                allow_multiple=allow_multiple,
                file_types=file_types or tuple(),
            )
            if allow_multiple:
                return list(result) if result else []
            return result[0] if result else None
        except Exception:
            return [] if allow_multiple else None

    def save_file_dialog(self, save_filename="project.json", file_types=None):
        if not webview.windows:
            return None
        try:
            result = webview.windows[0].create_file_dialog(
                SAVE_DIALOG_KIND,
                save_filename=save_filename,
                file_types=file_types or tuple(),
            )
            return result if isinstance(result, str) else result[0] if result else None
        except Exception:
            return None

    def select_project_directory(self):
        if not webview.windows:
            return {"success": False, "error": "Window is not ready"}
        try:
            result = webview.windows[0].create_file_dialog(FOLDER_DIALOG_KIND)
            path = result if isinstance(result, str) else result[0] if result else None
            if not path:
                return {"success": False, "error": "Cancelled"}
            return {"success": True, "path": path}
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def create_project(self, name: str, base_path: str, aspect_ratio: str = "9:16"):
        result = project.create_project(name, base_path, aspect_ratio)
        self._allow_project_from_result(result)
        return result

    def list_recent_projects(self):
        return project.list_recent_projects()

    def load_project_from_path(self, path: str):
        if not path:
            return {"success": False, "error": "Path is empty"}
        result = project.load_project_from_path(path)
        self._allow_project_from_result(result)
        return result

    def save_project(self, data: str):
        try:
            parsed_data = json.loads(data)
            if not isinstance(parsed_data, dict):
                return {"success": False, "error": "Invalid project payload"}

            project_path = parsed_data.get("path")
            if not isinstance(project_path, str) or not project_path.strip():
                return {"success": False, "error": "Project path is empty"}
            self._allow_media_path(project_path)

            path = os.path.join(project_path, "project.json")
            result = project.save_project(path, parsed_data)
            if result.get("success"):
                project.register_recent_project(parsed_data, path)
            return result
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def save_project_to_path(self, data: str, path: str):
        try:
            parsed_data = json.loads(data)
            if not path:
                return {"success": False, "error": "Path is empty"}
            self._allow_media_path(path)
            result = project.save_project(path, parsed_data)
            if result.get("success"):
                project.register_recent_project(parsed_data, path)
            return result
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def load_project(self):
        path = self.open_file_dialog(
            file_types=("JSON files (*.json)", "All files (*.*)")
        )
        if not path:
            return {"success": False, "error": "Cancelled"}
        if not isinstance(path, str):
            return {"success": False, "error": "Invalid file selection"}
        result = project.load_project_from_path(path)
        self._allow_project_from_result(result)
        return result

    def add_project_assets(self, paths_json: str, project_json: str):
        try:
            paths = json.loads(paths_json)
            project_data = json.loads(project_json)
            if not isinstance(paths, list):
                return {"success": False, "error": "Invalid paths payload"}
            if not isinstance(project_data, dict):
                return {"success": False, "error": "Invalid project payload"}
            result = library.add_project_assets(paths, project_data)
            if result.get("success"):
                for item in result.get("data", []):
                    if isinstance(item, dict):
                        item_path = item.get("path")
                        if isinstance(item_path, str):
                            self._allow_media_path(item_path)
            return result
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def add_project_uploads(self, uploads_json: str, project_json: str):
        try:
            uploads = json.loads(uploads_json)
            project_data = json.loads(project_json)
            if not isinstance(uploads, list):
                return {"success": False, "error": "Invalid uploads payload"}
            if not isinstance(project_data, dict):
                return {"success": False, "error": "Invalid project payload"}
            result = library.add_project_uploads(uploads, project_data)
            if result.get("success"):
                for item in result.get("data", []):
                    if isinstance(item, dict):
                        item_path = item.get("path")
                        if isinstance(item_path, str):
                            self._allow_media_path(item_path)
            return result
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def select_source_video(self):
        path = self.open_file_dialog(
            file_types=(
                "Media files (*.mp4;*.mov;*.mkv;*.avi;*.webm;*.m4v;*.mp3;*.wav;*.m4a;*.aac;*.flac;*.ogg)",
                "Video files (*.mp4;*.mov;*.mkv;*.avi;*.webm;*.m4v)",
                "Audio files (*.mp3;*.wav;*.m4a;*.aac;*.flac;*.ogg)",
                "All files (*.*)",
            )
        )
        if not path:
            return {"success": False, "error": "Cancelled"}
        if not isinstance(path, str):
            return {"success": False, "error": "Invalid file selection"}
        return {
            "success": True,
            "path": path,
            "name": os.path.basename(path),
        }

    def get_library_assets(self):
        try:
            result = library.get_library_assets()
            if result.get("success"):
                for item in result.get("data", []):
                    if isinstance(item, dict):
                        item_path = item.get("path")
                        if isinstance(item_path, str):
                            self._allow_media_path(item_path)
            return result
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def pick_library_files(self, kind: str):
        file_types_map = {
            "image": (
                "Image files (*.png;*.jpg;*.jpeg;*.webp;*.gif)",
                "All files (*.*)",
            ),
            "video": (
                "Video files (*.mp4;*.mov;*.mkv;*.avi;*.webm;*.m4v)",
                "All files (*.*)",
            ),
            "audio": (
                "Audio files (*.mp3;*.wav;*.m4a;*.aac;*.flac;*.ogg)",
                "All files (*.*)",
            ),
        }
        paths = self.open_file_dialog(
            file_types=file_types_map.get(kind, ("All files (*.*)",)),
            allow_multiple=True,
        )
        if not paths:
            return {"success": False, "error": "Cancelled"}
        return {"success": True, "paths": paths}

    def add_library_assets(self, kind: str, paths_json: str):
        try:
            paths = json.loads(paths_json)
            if not isinstance(paths, list):
                return {"success": False, "error": "Invalid paths payload"}
            if kind not in {"image", "video", "audio"}:
                return {"success": False, "error": f"Unsupported library kind: {kind}"}
            library_kind: library.LibraryKind = kind
            result = library.add_library_assets(library_kind, paths)
            if result.get("success"):
                for item in result.get("data", []):
                    if isinstance(item, dict):
                        item_path = item.get("path")
                        if isinstance(item_path, str):
                            self._allow_media_path(item_path)
            return result
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def add_library_uploads(self, kind: str, uploads_json: str):
        try:
            uploads = json.loads(uploads_json)
            if not isinstance(uploads, list):
                return {"success": False, "error": "Invalid uploads payload"}
            if kind not in {"image", "video", "audio"}:
                return {"success": False, "error": f"Unsupported library kind: {kind}"}
            library_kind: library.LibraryKind = kind
            result = library.add_library_uploads(library_kind, uploads)
            if result.get("success"):
                for item in result.get("data", []):
                    if isinstance(item, dict):
                        item_path = item.get("path")
                        if isinstance(item_path, str):
                            self._allow_media_path(item_path)
            return result
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def import_library_asset_to_project(self, asset_id: str, project_json: str):
        try:
            project_data = json.loads(project_json)
            if not isinstance(project_data, dict):
                return {"success": False, "error": "Invalid project payload"}
            result = library.import_library_asset_to_project(asset_id, project_data)
            if result.get("success"):
                data = result.get("data")
                if isinstance(data, dict):
                    asset_path = data.get("path")
                    if isinstance(asset_path, str):
                        self._allow_media_path(asset_path)
            return result
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def remove_project_asset(self, asset_id: str, project_json: str):
        try:
            project_data = json.loads(project_json)
            if not isinstance(project_data, dict):
                return {"success": False, "error": "Invalid project payload"}
            return library.remove_project_asset(asset_id, project_data)
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def remove_library_asset(self, asset_id: str):
        try:
            return library.remove_library_asset(asset_id)
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def rename_library_asset(self, asset_id: str, new_name: str):
        try:
            return library.rename_library_asset(asset_id, new_name)
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def import_srt(self):
        path = self.open_file_dialog(
            file_types=("SRT files (*.srt)", "All files (*.*)"),
            allow_multiple=False,
        )
        if not path:
            return {"success": False, "error": "Cancelled"}
        if isinstance(path, str):
            return subtitles.parse_srt_file(path)
        return {"success": False, "error": "Invalid file selection"}

    def parse_srt_text(self, srt_text: str):
        try:
            return subtitles.parse_srt_text(srt_text)
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def export_srt(self, captions_json: str):
        try:
            captions = json.loads(captions_json)
            if not isinstance(captions, list):
                return {"success": False, "error": "Invalid captions payload"}
            path = self.save_file_dialog(
                "captions.srt",
                file_types=("SRT files (*.srt)", "All files (*.*)"),
            )
            if not path:
                return {"success": False, "error": "Cancelled"}
            self._allow_media_path(path)
            return subtitles.export_srt_file(path, captions)
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def split_captions(
        self,
        captions_json: str,
        max_words: int = 10,
        max_chars: int = 72,
    ):
        try:
            captions = json.loads(captions_json)
            if not isinstance(captions, list):
                return {"success": False, "error": "Invalid captions payload"}
            return subtitles.split_captions(
                captions,
                max_words=int(max_words),
                max_chars=int(max_chars),
                split_on_comma=True,
            )
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def open_folder(self, path: str):
        if not path:
            return {"success": False, "error": "Path is empty"}
        try:
            if sys.platform == "win32":
                os.startfile(path)  # type: ignore[attr-defined]
            elif sys.platform == "darwin":
                subprocess.Popen(["open", path])
            else:
                subprocess.Popen(["xdg-open", path])
            return {"success": True}
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def get_media_server_info(self):
        try:
            if not self._media_server:
                return {"success": False, "error": "Media server is not available"}
            return {
                "success": True,
                "serverUrl": self._media_server.base_url,
                "token": self._media_server.token,
            }
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def get_media_duration(self, path: str):
        try:
            result = library.get_media_duration(path)
            if result.get("success"):
                self._allow_media_path(path)
            return result
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def get_default_export_directory(self):
        try:
            os.makedirs(OUTPUT_DIR, exist_ok=True)
            self._allow_media_path(OUTPUT_DIR)
            return {"success": True, "path": OUTPUT_DIR}
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def export_video(self, project_json: str, config_json: str):
        self._emit_export_event("export-video-started", {"percent": 0})
        ensure_feature_ready("render")

        def progress_callback(payload: dict) -> None:
            stage = payload.get("stage")
            if stage == "completed":
                self._emit_export_event("export-video-completed", payload)
            elif stage == "failed":
                self._emit_export_event("export-video-failed", payload)
            else:
                self._emit_export_event("export-video-progress", payload)

        return _get_render_api().render_video(
            project_json, config_json, progress_callback
        )

    def start_export_video_job(self, project_json: str, config_json: str):
        try:
            ensure_feature_ready("render")
            job_id = f"export-job-{os.urandom(6).hex()}"
            config_payload = json.loads(config_json)
            if not isinstance(config_payload, dict):
                return {"success": False, "error": "Invalid export config"}
            output_path = _get_render_api().resolve_export_output_path(config_payload)
            temp_audio_path = _resolve_export_temp_audio_path(output_path)
            temp_work_dir = os.path.join(
                TEMP_DIR,
                f"render-{job_id}-{uuid.uuid4().hex[:12]}",
            )
            os.makedirs(temp_work_dir, exist_ok=True)
            config_payload["outputPath"] = output_path
            config_payload["_renderWorkDir"] = temp_work_dir
            config_json = json.dumps(config_payload)
            ctx = multiprocessing.get_context("spawn")
            result_queue = ctx.Queue()
            worker_process = ctx.Process(
                target=_run_export_video_job,
                args=(project_json, config_json, result_queue),
                daemon=True,
            )
            with self._export_jobs_lock:
                self._export_jobs[job_id] = {
                    "process": worker_process,
                    "queue": result_queue,
                    "cancelled": False,
                    "outputPath": output_path,
                    "tempAudioPath": temp_audio_path,
                    "tempWorkDir": temp_work_dir,
                }
            self._allow_media_path(output_path)
            worker_process.start()
            self._emit_export_event(
                "export-video-started",
                {"jobId": job_id, "percent": 0, "path": output_path},
            )
            watcher = threading.Thread(
                target=self._watch_export_video_job,
                args=(job_id, worker_process, result_queue),
                daemon=True,
            )
            watcher.start()
            return {"success": True, "jobId": job_id}
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def cancel_export_video_job(self, job_id: str):
        try:
            with self._export_jobs_lock:
                job = self._export_jobs.get(job_id)
                if not job:
                    return {"success": True}
                job["cancelled"] = True
                worker_process = job.get("process")
            if isinstance(worker_process, multiprocessing.process.BaseProcess):
                if worker_process.is_alive():
                    worker_process.terminate()
                worker_process.join(timeout=1)
            return {"success": True}
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def run_tts(
        self,
        text: str,
        voice: str,
        speed: str,
        pitch: float,
        output_dir: str | None = None,
    ):
        return tts.generate_speech(text, voice, speed, pitch, output_dir)

    def get_tts_voices(self, force_refresh: bool = False):
        return tts.list_voices(force_refresh)

    def start_voice_generation_job(
        self,
        text: str,
        voice: str,
        speed: str,
        pitch: float,
        output_dir: str | None = None,
        include_captions: bool = False,
    ):
        try:
            if not text.strip():
                return {"success": False, "error": "Text is empty"}
            job_id = f"voice-job-{os.urandom(6).hex()}"
            ctx = multiprocessing.get_context("spawn")
            result_queue = ctx.Queue()
            worker_process = ctx.Process(
                target=tts.run_voice_generation_job,
                args=(
                    text,
                    voice,
                    speed,
                    pitch,
                    output_dir,
                    result_queue,
                    include_captions,
                ),
                daemon=True,
            )
            with self._tts_jobs_lock:
                self._tts_jobs[job_id] = {
                    "process": worker_process,
                    "queue": result_queue,
                    "cancelled": False,
                }
            worker_process.start()
            self._emit_tts_event("voice-job-started", {"jobId": job_id})
            watcher = threading.Thread(
                target=self._watch_voice_generation_job,
                args=(job_id, worker_process, result_queue),
                daemon=True,
            )
            watcher.start()
            return {"success": True, "jobId": job_id}
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def cancel_voice_generation_job(self, job_id: str):
        try:
            with self._tts_jobs_lock:
                job = self._tts_jobs.get(job_id)
                if not job:
                    return {"success": True}
                job["cancelled"] = True
                worker_process = job.get("process")
            if isinstance(worker_process, multiprocessing.process.BaseProcess):
                if worker_process.is_alive():
                    worker_process.terminate()
                worker_process.join(timeout=1)
            return {"success": True}
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def run_stt(
        self,
        input_path: str,
        language: str,
        mode: str = "auto",
        include_segments: bool = True,
        model_name: str = "small",
    ):
        try:
            ensure_feature_ready("stt", model_name=model_name)
            if mode == "auto":
                mode = self._infer_stt_mode(input_path)
            if mode == "video":
                return stt.transcribe_video(
                    input_path,
                    language,
                    model_name=model_name,
                    include_segments=include_segments,
                )
            return stt.transcribe_audio(
                input_path,
                language,
                model_name=model_name,
                include_segments=include_segments,
            )
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def start_extract_script_job(
        self,
        input_path: str,
        language: str,
        model_name: str = "small",
    ):
        try:
            ensure_feature_ready("stt", model_name=model_name)
            if not input_path:
                return {"success": False, "error": "Input path is empty"}
            mode = self._infer_stt_mode(input_path)
            job_id = f"extract-job-{os.urandom(6).hex()}"
            ctx = multiprocessing.get_context("spawn")
            result_queue = ctx.Queue()
            worker_process = ctx.Process(
                target=stt.run_extract_script_job,
                args=(input_path, language, mode, model_name, result_queue),
                daemon=True,
            )
            with self._stt_jobs_lock:
                self._stt_jobs[job_id] = {
                    "process": worker_process,
                    "queue": result_queue,
                    "cancelled": False,
                }
            worker_process.start()
            self._emit_stt_event(
                "extract-job-started",
                {"jobId": job_id, "mode": mode},
            )
            watcher = threading.Thread(
                target=self._watch_extract_script_job,
                args=(job_id, worker_process, result_queue),
                daemon=True,
            )
            watcher.start()
            return {"success": True, "jobId": job_id}
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def cancel_extract_script_job(self, job_id: str):
        try:
            with self._stt_jobs_lock:
                job = self._stt_jobs.get(job_id)
                if not job:
                    return {"success": True}
                job["cancelled"] = True
                worker_process = job.get("process")
            if isinstance(worker_process, multiprocessing.process.BaseProcess):
                if worker_process.is_alive():
                    worker_process.terminate()
                worker_process.join(timeout=1)
            return {"success": True}
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def get_settings(self):
        try:
            return {"success": True, "data": get_settings()}
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def save_settings(self, settings_json: str):
        try:
            payload = json.loads(settings_json)
            return save_settings(payload)
        except Exception as exc:
            return {"success": False, "error": str(exc)}
