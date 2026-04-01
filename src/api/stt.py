from __future__ import annotations

import os
import re
import tempfile
from typing import TYPE_CHECKING, Any

from src.core.env import RUNTIME_MODELS_DIR, TEMP_DIR
from src.core.runtime import (
    ensure_ffmpeg,
    ensure_stt_packages,
    ensure_stt_model,
)

if TYPE_CHECKING:
    from whisper.model import Whisper

_MODEL_CACHE: dict[str, Any] = {}
_FFMPEG_READY = False


def _build_progress_payload(stage: str, message_key: str) -> dict[str, str]:
    return {
        "type": "progress",
        "stage": stage,
        "message": message_key,
        "messageKey": message_key,
    }


def _normalize_language(language: str | None) -> str | None:
    if not language:
        return None
    normalized = language.strip().lower()
    if normalized in {"auto", ""}:
        return None
    return normalized.split("-", 1)[0]


def _ensure_ffmpeg() -> None:
    global _FFMPEG_READY
    if _FFMPEG_READY:
        return
    ensure_ffmpeg(feature="stt")
    _FFMPEG_READY = True


def _resolve_device() -> str:
    try:
        import torch
    except ImportError:
        return "cpu"
    return "cuda" if torch.cuda.is_available() else "cpu"


def _split_sentences(text: str) -> list[str]:
    clean_text = re.sub(r"\s+", " ", text).strip()
    if not clean_text:
        return []

    parts = re.split(r"(?<=[.!?â€¦])\s+", clean_text)
    sentences = [part.strip() for part in parts if part.strip()]
    return sentences


def _format_transcript_text(raw_text: str, segments: list[dict[str, Any]]) -> str:
    # Prefer sentence-level split for better readability in script panel.
    sentences = _split_sentences(raw_text)
    if sentences:
        return "\n".join(sentences)

    # Fallback: one line per Whisper segment when punctuation is missing.
    segment_lines = [
        str(segment.get("text", "")).strip()
        for segment in segments
        if str(segment.get("text", "")).strip()
    ]
    return "\n".join(segment_lines).strip()


def ensure_model(model_name: str = "small") -> tuple[Whisper, str]:
    _ensure_ffmpeg()
    ensure_stt_packages(feature="stt")

    try:
        import whisper
    except ImportError as exc:
        raise RuntimeError(
            "Whisper is not installed. Install 'openai-whisper' to enable STT."
        ) from exc

    device = _resolve_device()
    cache_key = f"{model_name}:{device}"
    if cache_key in _MODEL_CACHE:
        return _MODEL_CACHE[cache_key], device

    ensure_stt_model(model_name)
    model = whisper.load_model(
        model_name, device=device, download_root=RUNTIME_MODELS_DIR
    )
    _MODEL_CACHE[cache_key] = model
    return model, device


def extract_audio_from_video(input_path: str) -> str:
    _ensure_ffmpeg()

    if not os.path.exists(input_path):
        raise FileNotFoundError(f"Video file not found: {input_path}")

    fd, output_path = tempfile.mkstemp(prefix="stt_", suffix=".mp3", dir=TEMP_DIR)
    os.close(fd)
    from moviepy import VideoFileClip

    clip = VideoFileClip(input_path)
    try:
        if clip.audio is None:
            raise RuntimeError("Video has no audio track")
        clip.audio.write_audiofile(output_path, logger=None)
    finally:
        if clip.audio is not None:
            clip.audio.close()
        clip.close()
    return output_path


def transcribe_audio(
    audio_path: str,
    language: str,
    model_name: str = "small",
    include_segments: bool = True,
) -> dict[str, Any]:
    _ensure_ffmpeg()

    if not os.path.exists(audio_path):
        return {"success": False, "error": f"Audio file not found: {audio_path}"}

    try:
        model, device = ensure_model(model_name)
        result = model.transcribe(
            audio_path,
            language=_normalize_language(language),
            verbose=False,
            fp16=(device == "cuda"),
        )
    except FileNotFoundError as exc:
        return {
            "success": False,
            "error": f"Missing runtime dependency: {exc}",
        }
    except Exception as exc:
        return {"success": False, "error": str(exc)}

    segments: list[dict[str, Any]] = []
    if include_segments:
        raw_segments = result.get("segments", [])
        iterable_segments = raw_segments if isinstance(raw_segments, list) else []
        segments = [
            {
                "start": round(float(segment.get("start", 0)), 3),
                "end": round(float(segment.get("end", 0)), 3),
                "text": str(segment.get("text", "")).strip(),
            }
            for segment in iterable_segments
            if isinstance(segment, dict) and str(segment.get("text", "")).strip()
        ]
    raw_text = str(result.get("text", "")).strip()
    formatted_text = _format_transcript_text(raw_text, segments)
    response: dict[str, Any] = {
        "success": True,
        "text": formatted_text,
        "detectedLanguage": result.get("language"),
        "device": device,
    }
    if include_segments:
        response["segments"] = segments
    return response


def transcribe_video(
    video_path: str,
    language: str,
    model_name: str = "base",
    include_segments: bool = True,
) -> dict[str, Any]:
    try:
        extracted_audio = extract_audio_from_video(video_path)
    except Exception as exc:
        return {"success": False, "error": str(exc)}

    result = transcribe_audio(
        extracted_audio,
        language,
        model_name,
        include_segments=include_segments,
    )
    result["audioPath"] = extracted_audio
    return result


def run_extract_script_job(
    input_path: str,
    language: str,
    mode: str,
    model_name: str,
    result_queue: Any,
) -> None:
    try:
        result_queue.put(
            _build_progress_payload("starting", "Preparing script extraction...")
        )
        if mode == "video":
            result_queue.put(
                _build_progress_payload(
                    "extracting-audio",
                    "Extracting audio from the selected video...",
                )
            )
            result_queue.put(
                _build_progress_payload("transcribing", "Transcribing speech...")
            )
            result = transcribe_video(
                input_path,
                language,
                model_name=model_name,
                include_segments=False,
            )
        else:
            result_queue.put(
                _build_progress_payload("transcribing", "Transcribing speech...")
            )
            result = transcribe_audio(
                input_path,
                language,
                model_name=model_name,
                include_segments=False,
            )
        result_queue.put({"type": "result", "result": result})
    except BaseException as exc:
        result_queue.put(
            {
                "type": "result",
                "result": {"success": False, "error": str(exc)},
            }
        )
