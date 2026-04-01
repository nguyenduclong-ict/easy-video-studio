import asyncio
import os
import uuid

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
) -> dict:
    try:
        file_id = f"tts_{uuid.uuid4().hex[:8]}"
        output_filename = f"{file_id}.mp3"
        target_dir = output_dir or TEMP_DIR
        os.makedirs(target_dir, exist_ok=True)
        output_path = os.path.join(target_dir, output_filename)

        # Run async block in synchronous context
        asyncio.run(_generate_speech_async(text, voice, speed, pitch, output_path))
        duration = 0.0
        try:
            from moviepy import AudioFileClip

            clip = AudioFileClip(output_path)
            duration = float(clip.duration or 0)
            clip.close()
        except Exception:
            duration = 0.0

        return {
            "success": True,
            "path": output_path,
            "filename": output_filename,
            "duration": round(duration, 3),
        }
    except Exception as e:
        return {"success": False, "error": str(e)}


def run_voice_generation_job(
    text: str,
    voice: str,
    speed: str,
    pitch: float,
    output_dir: str | None,
    result_queue,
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
        result = generate_speech(text, voice, speed, pitch, output_dir)
        result_queue.put({"type": "result", "result": result})
    except BaseException as exc:
        result_queue.put(
            {
                "type": "result",
                "result": {"success": False, "error": str(exc)},
            }
        )
