import asyncio
import os
import uuid
from typing import Any

import edge_tts

from src.core.env import TEMP_DIR
from src.core.runtime import ensure_ffmpeg


_VOICE_CACHE: list[dict] | None = None


def _build_progress_payload(stage: str, message_key: str) -> dict[str, str]:
    return {
        "type": "progress",
        "stage": stage,
        "message": message_key,
        "messageKey": message_key,
    }


def _build_runtime_progress_payload(payload: dict) -> dict[str, str]:
    message = str(payload.get("messageKey") or payload.get("message") or "")
    return {
        "type": "progress",
        "stage": str(payload.get("stage") or "preparing"),
        "message": message,
        "messageKey": message,
    }


def _run_async(coro):
    try:
        return asyncio.run(coro)
    except RuntimeError:
        loop = asyncio.new_event_loop()
        try:
            return loop.run_until_complete(coro)
        finally:
            loop.close()


async def _generate_speech_async(
    text: str, voice: str, speed: str, pitch: float, output_path: str
):
    rate_delta = round((float(speed) - 1.0) * 100)
    rate = f"{rate_delta:+d}%"
    pitch_hz = int(pitch * 5)
    pitch_value = f"{pitch_hz:+d}Hz"
    communicate = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch_value)
    await communicate.save(output_path)


async def _generate_speech_with_sentence_boundaries_async(
    text: str, voice: str, speed: str, pitch: float, output_path: str
) -> list[dict[str, Any]]:
    rate_delta = round((float(speed) - 1.0) * 100)
    rate = f"{rate_delta:+d}%"
    pitch_hz = int(pitch * 5)
    pitch_value = f"{pitch_hz:+d}Hz"
    communicate = edge_tts.Communicate(
        text,
        voice,
        rate=rate,
        pitch=pitch_value,
        boundary="SentenceBoundary",
    )

    boundary_events: list[dict[str, Any]] = []
    with open(output_path, "wb") as audio_file:
        async for chunk in communicate.stream():
            if not isinstance(chunk, dict):
                continue
            chunk_type = str(chunk.get("type") or "")
            if chunk_type == "audio":
                data = chunk.get("data")
                if isinstance(data, (bytes, bytearray)):
                    audio_file.write(data)
                continue
            if chunk_type not in {"WordBoundary", "SentenceBoundary"}:
                continue

            text_fragment = str(chunk.get("text") or "").strip()
            if not text_fragment:
                continue
            start = float(chunk.get("offset", 0) or 0) / 10_000_000
            duration = float(chunk.get("duration", 0) or 0) / 10_000_000
            end = start + duration if duration > 0 else start
            boundary_events.append(
                {
                    "start": max(start, 0.0),
                    "end": max(end, start),
                    "text": text_fragment,
                    "boundaryType": chunk_type,
                }
            )

    return boundary_events


def _boundaries_to_captions(
    boundaries: list[dict[str, Any]],
    *,
    total_duration: float,
) -> list[dict[str, Any]]:
    sentence_boundaries = [
        boundary
        for boundary in boundaries
        if str(boundary.get("boundaryType") or "") == "SentenceBoundary"
    ]
    fallback_boundaries = [
        boundary
        for boundary in boundaries
        if str(boundary.get("boundaryType") or "") == "WordBoundary"
    ]
    source = sentence_boundaries if sentence_boundaries else fallback_boundaries
    if not source:
        return []

    ordered = sorted(
        source,
        key=lambda item: float(item.get("start", 0) or 0),
    )
    captions: list[dict[str, Any]] = []
    for index, boundary in enumerate(ordered):
        start = max(float(boundary.get("start", 0) or 0), 0.0)
        raw_end = max(float(boundary.get("end", start) or start), start)
        next_start = (
            max(float(ordered[index + 1].get("start", 0) or 0), start)
            if index + 1 < len(ordered)
            else total_duration
        )
        end = raw_end if raw_end > start else next_start
        if end <= start:
            end = start + 0.12
        if total_duration > 0:
            end = min(end, total_duration)
        text = str(boundary.get("text") or "").strip()
        if not text:
            continue
        captions.append(
            {
                "start": round(start, 3),
                "end": round(max(end, start + 0.05), 3),
                "text": text,
            }
        )
    return captions


async def _list_voices_async():
    return await edge_tts.list_voices()


def list_voices(force_refresh: bool = False) -> dict:
    global _VOICE_CACHE
    try:
        if _VOICE_CACHE is None or force_refresh:
            raw_voices = _run_async(_list_voices_async())
            normalized_voices = []
            for voice in raw_voices:
                if not isinstance(voice, dict):
                    continue
                short_name = voice.get("ShortName")
                if not isinstance(short_name, str) or not short_name.strip():
                    continue
                locale = voice.get("Locale")
                gender = voice.get("Gender")
                friendly_name = voice.get("FriendlyName")
                normalized_voices.append(
                    {
                        "shortName": short_name,
                        "displayName": short_name,
                        "friendlyName": friendly_name
                        if isinstance(friendly_name, str)
                        else "",
                        "locale": locale if isinstance(locale, str) else "",
                        "gender": gender if isinstance(gender, str) else "",
                    }
                )
            _VOICE_CACHE = sorted(
                normalized_voices,
                key=lambda voice: (
                    voice.get("locale", ""),
                    voice.get("gender", ""),
                    voice.get("shortName", ""),
                ),
            )
        return {"success": True, "data": list(_VOICE_CACHE or [])}
    except Exception as exc:
        return {"success": False, "error": str(exc), "data": list(_VOICE_CACHE or [])}


def generate_speech(
    text: str,
    voice: str,
    speed: str,
    pitch: float,
    output_dir: str | None = None,
    include_captions: bool = False,
) -> dict:
    try:
        file_id = f"tts_{uuid.uuid4().hex[:8]}"
        output_filename = f"{file_id}.mp3"
        target_dir = output_dir or TEMP_DIR
        os.makedirs(target_dir, exist_ok=True)
        output_path = os.path.join(target_dir, output_filename)

        boundaries: list[dict[str, Any]] = []
        if include_captions:
            boundaries = _run_async(
                _generate_speech_with_sentence_boundaries_async(
                    text, voice, speed, pitch, output_path
                )
            )
        else:
            _run_async(_generate_speech_async(text, voice, speed, pitch, output_path))
        duration = 0.0
        try:
            from moviepy import AudioFileClip

            clip = AudioFileClip(output_path)
            duration = float(clip.duration or 0)
            clip.close()
        except Exception:
            duration = 0.0

        result: dict[str, Any] = {
            "success": True,
            "path": output_path,
            "filename": output_filename,
            "duration": round(duration, 3),
        }
        if include_captions:
            result["captions"] = _boundaries_to_captions(
                boundaries if isinstance(boundaries, list) else [],
                total_duration=duration,
            )
        return result
    except Exception as e:
        return {"success": False, "error": str(e)}


def run_voice_generation_job(
    text: str,
    voice: str,
    speed: str,
    pitch: float,
    output_dir: str | None,
    result_queue,
    include_captions: bool = False,
) -> None:
    try:
        result_queue.put(
            _build_progress_payload("starting", "Preparing voice-over generation...")
        )
        ensure_ffmpeg(
            progress_callback=lambda payload: result_queue.put(
                _build_runtime_progress_payload(payload)
            ),
            feature="tts",
        )
        result_queue.put(
            _build_progress_payload("generating", "Generating voice-over file...")
        )
        result = generate_speech(
            text,
            voice,
            speed,
            pitch,
            output_dir,
            include_captions=include_captions,
        )
        result_queue.put({"type": "result", "result": result})
    except BaseException as exc:
        result_queue.put(
            {
                "type": "result",
                "result": {"success": False, "error": str(exc)},
            }
        )
