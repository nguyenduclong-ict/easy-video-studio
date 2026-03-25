import asyncio
import edge_tts
import os
import uuid
from src.core.env import TEMP_DIR

async def _generate_speech_async(text: str, voice: str, speed: str, pitch: float, output_path: str):
    # edge-tts speed format requires string like "+10%" or "-10%" but we'll adapt numeric speed if needed
    # For simplicity, we just pass voice.
    
    # speed and pitch parsing could go here. e.g rate=f"{speed}%", pitch=f"{pitch}Hz"
    # Basic usage:
    communicate = edge_tts.Communicate(text, voice)
    await communicate.save(output_path)

def generate_speech(text: str, voice: str, speed: str, pitch: float) -> dict:
    try:
        file_id = f"tts_{uuid.uuid4().hex[:8]}"
        output_filename = f"{file_id}.mp3"
        output_path = os.path.join(TEMP_DIR, output_filename)
        
        # Run async block in synchronous context
        asyncio.run(_generate_speech_async(text, voice, speed, pitch, output_path))
        
        return {
            "success": True, 
            "path": output_path,
            "filename": output_filename,
            "duration": 0 # We might need to get exact duration later, but UI can read it or use a default
        }
    except Exception as e:
        return {"success": False, "error": str(e)}
