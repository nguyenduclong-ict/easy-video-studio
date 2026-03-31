from __future__ import annotations

import ctypes
import ctypes.wintypes
import json
import multiprocessing
import os
import queue
import subprocess
import sys
import threading
import uuid

import webview

from src.api import ai_search, render, stt, tts
from src.core.env import OUTPUT_DIR, TEMP_DIR
from src.core import library, project, subtitles
from src.core.media_server import MediaServer
from src.core.settings import get_settings, save_settings


def _get_dialog_kind(kind_name: str, legacy_name: str):
    file_dialog = getattr(webview, "FileDialog", None)
    if file_dialog is not None and hasattr(file_dialog, kind_name):
        return getattr(file_dialog, kind_name)
    return getattr(webview, legacy_name)


OPEN_DIALOG_KIND = _get_dialog_kind("OPEN", "OPEN_DIALOG")
SAVE_DIALOG_KIND = _get_dialog_kind("SAVE", "SAVE_DIALOG")
FOLDER_DIALOG_KIND = _get_dialog_kind("FOLDER", "FOLDER_DIALOG")


def _run_export_video_job(
    project_json: str,
    config_json: str,
    result_queue: multiprocessing.queues.Queue,
) -> None:
    def progress_callback(payload: dict) -> None:
        result_queue.put({"type": "progress", "payload": payload})

    result = render.render_video(project_json, config_json, progress_callback)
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
    def __init__(self, media_server: MediaServer | None = None):
        self._is_maximized = False
        self._restore_rect = None
        self._media_server = media_server
        self._image_jobs: dict[str, dict] = {}
        self._image_jobs_lock = threading.Lock()
        self._reference_image_jobs: dict[str, dict] = {}
        self._reference_image_jobs_lock = threading.Lock()
        self._stt_jobs: dict[str, dict] = {}
        self._stt_jobs_lock = threading.Lock()
        self._tts_jobs: dict[str, dict] = {}
        self._tts_jobs_lock = threading.Lock()
        self._export_jobs: dict[str, dict] = {}
        self._export_jobs_lock = threading.Lock()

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

    def _emit_image_event(self, event_name: str, payload: dict) -> None:
        self._emit_frontend_event(event_name, payload)

    def _emit_reference_image_event(self, event_name: str, payload: dict) -> None:
        self._emit_frontend_event(event_name, payload)

    def _emit_stt_event(self, event_name: str, payload: dict) -> None:
        self._emit_frontend_event(event_name, payload)

    def _emit_tts_event(self, event_name: str, payload: dict) -> None:
        self._emit_frontend_event(event_name, payload)

    def _emit_export_event(self, event_name: str, payload: dict) -> None:
        self._emit_frontend_event(event_name, payload)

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
                    else "Export failed."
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
                    "error": "Tiến trình tách kịch bản đã dừng đột ngột.",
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
                    else "Không thể tách kịch bản."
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
                    "error": "Tiến trình tạo giọng đọc đã dừng đột ngột.",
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
                    else "Không thể tạo giọng đọc."
                ),
            },
        )

    def _finalize_image_job(self, job_id: str) -> None:
        cleanup_temp_dirs: list[str] = []
        final_event_name = "image-job-completed"
        final_payload: dict[str, object] = {"jobId": job_id}
        with self._image_jobs_lock:
            job = self._image_jobs.get(job_id)
            if not job:
                return
            if job.get("status") == "failed":
                final_event_name = "image-job-failed"
                final_payload["error"] = job.get("error") or "Image generation failed"
            elif job.get("cancelled"):
                final_event_name = "image-job-cancelled"
            if job.get("cleanupRequested"):
                temp_dir = job.get("tempDir")
                if isinstance(temp_dir, str) and temp_dir.strip():
                    cleanup_temp_dirs.append(temp_dir)
                self._image_jobs.pop(job_id, None)
            else:
                job["status"] = (
                    "cancelled"
                    if job.get("cancelled")
                    else job.get("status", "completed")
                )
        self._emit_image_event(final_event_name, final_payload)
        if cleanup_temp_dirs:
            ai_search.cleanup_temp_dirs(cleanup_temp_dirs)

    def _run_image_generation_worker(
        self,
        job_id: str,
        aspect_ratio: str | None,
    ) -> None:
        worker_registered = False
        try:
            with self._image_jobs_lock:
                job = self._image_jobs.get(job_id)
                if not job:
                    return
                job["activeWorkers"] = max(0, int(job.get("activeWorkers", 0))) + 1
                worker_registered = True

            while True:
                work_item: dict | None = None
                with self._image_jobs_lock:
                    job = self._image_jobs.get(job_id)
                    if not job:
                        return
                    for item_id in job.get("order", []):
                        item = job["items"][item_id]
                        if item.get("state") != "queued":
                            continue
                        if item.get("cancelRequested") or job.get("cancelled"):
                            item["state"] = "cancelled"
                            self._emit_image_event(
                                "image-item-cancelled",
                                {"jobId": job_id, "itemId": item_id},
                            )
                            continue
                        item["state"] = "generating"
                        work_item = {
                            "index": item["index"],
                            "itemId": item_id,
                            "attempt": int(item.get("attempt", 0)),
                            "summary": item["summary"],
                            "tempDir": job.get("tempDir"),
                            "imageReferences": job.get("imageReferences", []),
                        }
                        break
                if work_item is None:
                    return

                item_id = str(work_item["itemId"])
                self._emit_image_event(
                    "image-item-generating",
                    {"jobId": job_id, "itemId": item_id},
                )

                try:
                    suggestion = ai_search.generate_image_suggestion(
                        summary_item=work_item["summary"],
                        index=int(work_item["index"]),
                        aspect_ratio=aspect_ratio,
                        temp_dir=str(work_item["tempDir"]),
                        image_references=work_item["imageReferences"],
                    )
                    self._allow_media_path(suggestion.get("url"))
                    self._allow_media_path(suggestion.get("thumbnailUrl"))
                except Exception as exc:
                    with self._image_jobs_lock:
                        job = self._image_jobs.get(job_id)
                        if not job:
                            return
                        item = job["items"].get(item_id)
                        if not item:
                            return
                        if int(item.get("attempt", 0)) != int(
                            work_item.get("attempt", 0)
                        ):
                            event_name = None
                            event_payload = None
                        elif item.get("cancelRequested") or job.get("cancelled"):
                            item["state"] = "cancelled"
                            event_name = "image-item-cancelled"
                            event_payload = {"jobId": job_id, "itemId": item_id}
                        else:
                            item["state"] = "failed"
                            item["error"] = str(exc)
                            event_name = "image-item-failed"
                            event_payload = {
                                "jobId": job_id,
                                "itemId": item_id,
                                "error": str(exc),
                            }
                    if event_name is not None and event_payload is not None:
                        self._emit_image_event(event_name, event_payload)
                    continue

                delete_paths: list[str] = []
                event_name: str | None = None
                event_payload: dict | None = None
                with self._image_jobs_lock:
                    job = self._image_jobs.get(job_id)
                    job_cancelled = bool(job.get("cancelled")) if job else False
                    if not job:
                        delete_paths.extend(
                            [
                                path
                                for path in (
                                    suggestion.get("url"),
                                    suggestion.get("thumbnailUrl"),
                                )
                                if isinstance(path, str)
                            ]
                        )
                        item = None
                    else:
                        item = job["items"].get(item_id)
                    if item is None:
                        pass
                    elif int(item.get("attempt", 0)) != int(
                        work_item.get("attempt", 0)
                    ):
                        delete_paths.extend(
                            [
                                path
                                for path in (
                                    suggestion.get("url"),
                                    suggestion.get("thumbnailUrl"),
                                )
                                if isinstance(path, str)
                            ]
                        )
                    elif item.get("cancelRequested") or job_cancelled:
                        item["state"] = "cancelled"
                        delete_paths.extend(
                            [
                                path
                                for path in (
                                    suggestion.get("url"),
                                    suggestion.get("thumbnailUrl"),
                                )
                                if isinstance(path, str)
                            ]
                        )
                        event_name = "image-item-cancelled"
                        event_payload = {"jobId": job_id, "itemId": item_id}
                    else:
                        item["state"] = "done"
                        item["suggestion"] = suggestion
                        event_name = "image-item-done"
                        event_payload = {
                            "jobId": job_id,
                            "itemId": item_id,
                            "suggestion": suggestion,
                        }
                for path in delete_paths:
                    if os.path.isfile(path):
                        try:
                            os.remove(path)
                        except OSError:
                            pass
                if item is not None and event_name and event_payload:
                    self._emit_image_event(event_name, event_payload)
        finally:
            if worker_registered:
                with self._image_jobs_lock:
                    job = self._image_jobs.get(job_id)
                    if job:
                        job["activeWorkers"] = max(
                            0,
                            int(job.get("activeWorkers", 1)) - 1,
                        )

    def _run_image_generation_job(
        self,
        job_id: str,
        prompt_text: str,
        target_duration: int,
        aspect_ratio: str | None,
        desired_image_count_min: int | None,
        desired_image_count_max: int | None,
        output_language: str | None,
        additional_description: str | None,
        parallelism: int,
    ) -> None:
        summary_result = ai_search.summarize_images(
            prompt_text,
            target_duration,
            desired_image_count_min,
            desired_image_count_max,
            output_language,
            additional_description,
        )
        if not summary_result.get("success"):
            with self._image_jobs_lock:
                job = self._image_jobs.get(job_id)
                if job is not None:
                    job["status"] = "failed"
                    job["error"] = summary_result.get("error") or "Summary failed"
                    job["cleanupRequested"] = True
            self._finalize_image_job(job_id)
            return

        summary_items = summary_result.get("items", [])
        if not isinstance(summary_items, list) or not summary_items:
            with self._image_jobs_lock:
                job = self._image_jobs.get(job_id)
                if job is not None:
                    job["status"] = "failed"
                    job["error"] = "AI did not return any valid image descriptions"
                    job["cleanupRequested"] = True
            self._finalize_image_job(job_id)
            return

        temp_dir = ai_search.create_image_temp_dir()
        summary_payload_items: list[dict] = []
        with self._image_jobs_lock:
            job = self._image_jobs.get(job_id)
            if job is None:
                ai_search.cleanup_temp_dirs([temp_dir])
                return
            job["tempDir"] = temp_dir
            job["status"] = "running"
            job["items"] = {}
            job["order"] = []
            for index, item in enumerate(summary_items):
                item_id = str(item["id"])
                job["order"].append(item_id)
                job["items"][item_id] = {
                    "index": index,
                    "summary": item,
                    "state": "queued",
                    "attempt": 0,
                    "cancelRequested": False,
                    "error": None,
                    "suggestion": None,
                }
                summary_payload_items.append(
                    {
                        **item,
                        "generationState": "queued",
                    }
                )

        self._emit_image_event(
            "image-summary-ready",
            {
                "jobId": job_id,
                "items": summary_payload_items,
                "failedItems": summary_result.get("failedItems", []),
            },
        )

        worker_count = max(1, min(parallelism, len(summary_payload_items)))
        workers = [
            threading.Thread(
                target=self._run_image_generation_worker,
                args=(job_id, aspect_ratio),
                daemon=True,
            )
            for _ in range(worker_count)
        ]
        for worker in workers:
            worker.start()
        for worker in workers:
            worker.join()
        self._finalize_image_job(job_id)

    def _finalize_reference_image_job(
        self,
        job_id: str,
        event_name: str,
        payload: dict | None = None,
    ) -> None:
        temp_dir: str | None = None
        with self._reference_image_jobs_lock:
            job = self._reference_image_jobs.pop(job_id, None)
            if isinstance(job, dict):
                raw_temp_dir = job.get("tempDir")
                if isinstance(raw_temp_dir, str) and raw_temp_dir.strip():
                    temp_dir = raw_temp_dir
        self._emit_reference_image_event(
            event_name,
            {"jobId": job_id, **(payload or {})},
        )
        if temp_dir:
            ai_search.cleanup_temp_dirs([temp_dir])

    def _run_reference_image_generation_job(
        self,
        job_id: str,
        role: str,
        prompt_text: str,
        project_data: dict,
        aspect_ratio: str | None,
    ) -> None:
        temp_dir = ai_search.create_image_temp_dir()
        with self._reference_image_jobs_lock:
            job = self._reference_image_jobs.get(job_id)
            if not job:
                ai_search.cleanup_temp_dirs([temp_dir])
                return
            job["status"] = "generating"
            job["tempDir"] = temp_dir
        self._emit_reference_image_event(
            "reference-image-job-progress",
            {
                "jobId": job_id,
                "role": role,
                "stage": "generating",
                "message": "Generating reference image...",
            },
        )
        try:
            summary_item = {
                "id": f"reference-{role}-{job_id}",
                "description": prompt_text,
                "suggestedStart": 0,
                "suggestedEnd": 5,
            }
            suggestion = ai_search.generate_image_suggestion(
                summary_item=summary_item,
                index=0,
                aspect_ratio=aspect_ratio,
                temp_dir=temp_dir,
            )
            with self._reference_image_jobs_lock:
                job = self._reference_image_jobs.get(job_id)
                if not job or job.get("cancelled"):
                    self._finalize_reference_image_job(
                        job_id,
                        "reference-image-job-cancelled",
                        {"role": role},
                    )
                    return
            raw_path = suggestion.get("url")
            if not isinstance(raw_path, str) or not os.path.isfile(raw_path):
                self._finalize_reference_image_job(
                    job_id,
                    "reference-image-job-failed",
                    {
                        "role": role,
                        "error": "Generated reference image file not found",
                    },
                )
                return
            import_result = library.ensure_project_asset_from_path(
                project_data,
                raw_path,
                source_key=f"ai:reference:{role}:{raw_path}",
                name=suggestion.get("title") or os.path.basename(raw_path),
                kind="image",
            )
            if not import_result.get("success"):
                self._finalize_reference_image_job(
                    job_id,
                    "reference-image-job-failed",
                    {
                        "role": role,
                        "error": import_result.get(
                            "error", "Could not import generated reference image"
                        ),
                    },
                )
                return
            asset = import_result.get("data")
            if isinstance(asset, dict):
                asset_path = asset.get("path")
                if isinstance(asset_path, str):
                    self._allow_media_path(asset_path)
            self._finalize_reference_image_job(
                job_id,
                "reference-image-job-completed",
                {"role": role, "asset": asset, "prompt": prompt_text},
            )
        except Exception as exc:
            self._finalize_reference_image_job(
                job_id,
                "reference-image-job-failed",
                {"role": role, "error": str(exc)},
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
        return {"version": "0.1.0", "platform": sys.platform}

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

        def progress_callback(payload: dict) -> None:
            stage = payload.get("stage")
            if stage == "completed":
                self._emit_export_event("export-video-completed", payload)
            elif stage == "failed":
                self._emit_export_event("export-video-failed", payload)
            else:
                self._emit_export_event("export-video-progress", payload)

        return render.render_video(project_json, config_json, progress_callback)

    def start_export_video_job(self, project_json: str, config_json: str):
        try:
            job_id = f"export-job-{os.urandom(6).hex()}"
            config_payload = json.loads(config_json)
            if not isinstance(config_payload, dict):
                return {"success": False, "error": "Invalid export config"}
            output_path = render.resolve_export_output_path(config_payload)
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
    ):
        try:
            if not text.strip():
                return {"success": False, "error": "Text is empty"}
            job_id = f"voice-job-{os.urandom(6).hex()}"
            ctx = multiprocessing.get_context("spawn")
            result_queue = ctx.Queue()
            worker_process = ctx.Process(
                target=tts.run_voice_generation_job,
                args=(text, voice, speed, pitch, output_dir, result_queue),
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

    def start_image_generation(
        self,
        prompt_text: str,
        target_duration: int,
        aspect_ratio: str | None = None,
        desired_image_count_min: int | None = None,
        desired_image_count_max: int | None = None,
        output_language: str | None = None,
        additional_description: str | None = None,
        parallelism: int = 2,
        image_references_json: str | None = None,
    ):
        try:
            if not prompt_text.strip():
                return {"success": False, "error": "Prompt is empty"}
            parsed_image_references = []
            if isinstance(image_references_json, str) and image_references_json.strip():
                raw_image_references = json.loads(image_references_json)
                if isinstance(raw_image_references, list):
                    parsed_image_references = [
                        item for item in raw_image_references if isinstance(item, dict)
                    ]
            job_id = f"image-job-{os.urandom(6).hex()}"
            with self._image_jobs_lock:
                self._image_jobs[job_id] = {
                    "status": "summarizing",
                    "cancelled": False,
                    "cleanupRequested": False,
                    "tempDir": None,
                    "aspectRatio": aspect_ratio,
                    "outputLanguage": output_language,
                    "additionalDescription": additional_description,
                    "parallelism": max(1, int(parallelism or 1)),
                    "imageReferences": parsed_image_references,
                    "activeWorkers": 0,
                    "items": {},
                    "order": [],
                    "error": None,
                }
            worker = threading.Thread(
                target=self._run_image_generation_job,
                args=(
                    job_id,
                    prompt_text,
                    target_duration,
                    aspect_ratio,
                    desired_image_count_min,
                    desired_image_count_max,
                    output_language,
                    additional_description,
                    max(1, int(parallelism or 1)),
                ),
                daemon=True,
            )
            worker.start()
            return {"success": True, "jobId": job_id}
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def cancel_image_generation(self, job_id: str):
        try:
            events: list[tuple[str, dict]] = []
            should_emit_job_cancelled = False
            with self._image_jobs_lock:
                job = self._image_jobs.get(job_id)
                if not job:
                    return {"success": True}
                job["cancelled"] = True
                job["status"] = "cancelled"
                should_emit_job_cancelled = True
                for item_id in job.get("order", []):
                    item = job["items"].get(item_id)
                    if not item:
                        continue
                    item["cancelRequested"] = True
                    if item.get("state") in {"queued", "generating"}:
                        item["state"] = "cancelled"
                        events.append(
                            (
                                "image-item-cancelled",
                                {"jobId": job_id, "itemId": item_id},
                            )
                        )
            for event_name, payload in events:
                self._emit_image_event(event_name, payload)
            if should_emit_job_cancelled:
                self._emit_image_event("image-job-cancelled", {"jobId": job_id})
            return {"success": True}
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def start_reference_image_generation(
        self,
        role: str,
        prompt: str,
        project_json: str,
        aspect_ratio: str | None = None,
    ):
        try:
            normalized_role = str(role).strip()
            if normalized_role not in {"scene", "character"}:
                return {"success": False, "error": "Invalid reference role"}
            prompt_text = str(prompt or "").strip()
            if not prompt_text:
                return {"success": False, "error": "Prompt is empty"}
            project_data = json.loads(project_json)
            if not isinstance(project_data, dict):
                return {"success": False, "error": "Invalid project payload"}
            job_id = f"reference-image-job-{os.urandom(6).hex()}"
            with self._reference_image_jobs_lock:
                self._reference_image_jobs[job_id] = {
                    "role": normalized_role,
                    "prompt": prompt_text,
                    "cancelled": False,
                    "status": "queued",
                    "tempDir": None,
                }
            self._emit_reference_image_event(
                "reference-image-job-started",
                {"jobId": job_id, "role": normalized_role, "prompt": prompt_text},
            )
            worker = threading.Thread(
                target=self._run_reference_image_generation_job,
                args=(job_id, normalized_role, prompt_text, project_data, aspect_ratio),
                daemon=True,
            )
            worker.start()
            return {"success": True, "jobId": job_id}
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def cancel_reference_image_generation(self, job_id: str):
        try:
            should_emit = False
            role = None
            with self._reference_image_jobs_lock:
                job = self._reference_image_jobs.get(job_id)
                if not job:
                    return {"success": True}
                job["cancelled"] = True
                role = job.get("role")
                if job.get("status") == "queued":
                    should_emit = True
            if should_emit:
                self._finalize_reference_image_job(
                    job_id,
                    "reference-image-job-cancelled",
                    {"role": role},
                )
            return {"success": True}
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def cancel_image_item(self, job_id: str, item_id: str):
        try:
            event_name = None
            event_payload: dict | None = None
            with self._image_jobs_lock:
                job = self._image_jobs.get(job_id)
                if not job:
                    return {"success": True}
                item = job.get("items", {}).get(item_id)
                if not item:
                    return {"success": True}
                item["cancelRequested"] = True
                if item.get("state") == "generating":
                    item["attempt"] = int(item.get("attempt", 0)) + 1
                if item.get("state") in {"queued", "generating"}:
                    item["state"] = "cancelled"
                    event_name = "image-item-cancelled"
                    event_payload = {"jobId": job_id, "itemId": item_id}
            if event_name and event_payload:
                self._emit_image_event(event_name, event_payload)
            return {"success": True}
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def retry_image_item(self, job_id: str, item_id: str):
        try:
            delete_paths: list[str] = []
            aspect_ratio: str | None = None
            should_start_worker = False
            with self._image_jobs_lock:
                job = self._image_jobs.get(job_id)
                if not job:
                    return {"success": False, "error": "Image job not found"}
                item = job.get("items", {}).get(item_id)
                if not item:
                    return {"success": False, "error": "Image item not found"}
                suggestion = item.get("suggestion")
                if isinstance(suggestion, dict):
                    delete_paths.extend(
                        [
                            path
                            for path in (
                                suggestion.get("url"),
                                suggestion.get("thumbnailUrl"),
                            )
                            if isinstance(path, str)
                        ]
                    )
                item["state"] = "queued"
                item["attempt"] = int(item.get("attempt", 0)) + 1
                item["cancelRequested"] = False
                item["error"] = None
                item["suggestion"] = None
                job["cancelled"] = False
                job["status"] = "running"
                aspect_ratio = job.get("aspectRatio")
                active_workers = max(0, int(job.get("activeWorkers", 0)))
                parallelism = max(1, int(job.get("parallelism", 1)))
                should_start_worker = active_workers < parallelism
            for path in delete_paths:
                if os.path.isfile(path):
                    try:
                        os.remove(path)
                    except OSError:
                        pass
            if should_start_worker:
                worker = threading.Thread(
                    target=self._retry_image_item_worker,
                    args=(job_id, aspect_ratio),
                    daemon=True,
                )
                worker.start()
            return {"success": True}
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def _retry_image_item_worker(self, job_id: str, aspect_ratio: str | None) -> None:
        self._run_image_generation_worker(job_id, aspect_ratio)
        self._finalize_image_job(job_id)

    def cleanup_image_generation(self, job_id: str):
        try:
            temp_dirs: list[str] = []
            with self._image_jobs_lock:
                job = self._image_jobs.get(job_id)
                if not job:
                    return {"success": True}
                job["cleanupRequested"] = True
                generating = any(
                    item.get("state") == "generating"
                    for item in job.get("items", {}).values()
                )
                if generating or job.get("status") == "running":
                    job["cancelled"] = True
                    for item in job.get("items", {}).values():
                        item["cancelRequested"] = True
                    return {"success": True}
                temp_dir = job.get("tempDir")
                if isinstance(temp_dir, str) and temp_dir.strip():
                    temp_dirs.append(temp_dir)
                self._image_jobs.pop(job_id, None)
            if temp_dirs:
                ai_search.cleanup_temp_dirs(temp_dirs)
            return {"success": True}
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def rewrite_captions(
        self,
        script_text: str,
        caption_srt: str,
        additional_prompt: str | None = None,
    ):
        try:
            return ai_search.rewrite_captions(
                script_text, caption_srt, additional_prompt
            )
        except Exception as exc:
            return {"success": False, "error": str(exc)}

    def download_suggested_assets(self, items_json: str, project_json: str):
        try:
            items = json.loads(items_json)
            project_data = json.loads(project_json)
            result = ai_search.download_suggested_assets(items, project_data)
            if result.get("success"):
                for item in result.get("importedAssets", []):
                    if isinstance(item, dict):
                        item_path = item.get("path")
                        if isinstance(item_path, str):
                            self._allow_media_path(item_path)
            return result
        except Exception as exc:
            return {"success": False, "error": str(exc)}
