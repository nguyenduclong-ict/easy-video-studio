import os
import asyncio
import uuid

import edge_tts
from moviepy import AudioFileClip

from src.core.env import TEMP_DIR


async def _generate_speech_async(
    text: str, voice: str, speed: str, pitch: float, output_path: str
):
    rate_delta = round((float(speed) - 1.0) * 100)
    rate = f"{rate_delta:+d}%"
    pitch_hz = int(pitch * 5)
    pitch_value = f"{pitch_hz:+d}Hz"
    communicate = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch_value)
    await communicate.save(output_path)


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
            {
                "type": "progress",
                "stage": "starting",
                "message": "Đang chuẩn bị tạo giọng đọc...",
            }
        )
        result_queue.put(
            {
                "type": "progress",
                "stage": "generating",
                "message": "Đang tạo file giọng đọc...",
            }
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
