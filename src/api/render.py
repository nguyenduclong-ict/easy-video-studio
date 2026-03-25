import os
import json
import uuid
import urllib.request
from moviepy import (
    VideoFileClip,
    ImageClip,
    AudioFileClip,
    TextClip,
    CompositeVideoClip,
    CompositeAudioClip,
)
from src.core.env import TEMP_DIR, OUTPUT_DIR


def download_if_url(path_or_url: str) -> str:
    if path_or_url.startswith("http://") or path_or_url.startswith("https://"):
        ext = path_or_url.split("?")[-1].split(".")[-1]
        if len(ext) > 4 or "/" in ext:
            ext = "jpg"  # default fallback
        local_path = os.path.join(TEMP_DIR, f"dl_{uuid.uuid4().hex[:8]}.{ext}")
        urllib.request.urlretrieve(path_or_url, local_path)
        return local_path
    return path_or_url


def render_video(elements_json: str, config_json: str) -> dict:
    try:
        elements = json.loads(elements_json)
        config = json.loads(config_json)

        aspect_ratio = str(config.get("aspectRatio", "9:16"))
        aspect_to_resolution = {
            "9:16": (1080, 1920),
            "16:9": (1920, 1080),
            "1:1": (1080, 1080),
            "4:5": (1080, 1350),
        }
        target_resolution = aspect_to_resolution.get(
            aspect_ratio, (1080, 1920)
        )  # Default 9:16 portrait

        video_clips = []
        audio_clips = []

        # We need a background to establish the exact video layout & duration if no visual elements span the full time.
        # But for composite, we just drop elements in timeline.
        max_duration = 0

        for el in elements:
            el_type = el.get("type")
            start = el.get("start", 0)
            end = el.get("end", 5)
            duration = end - start
            trim_start = float(el.get("trimStart", el.get("sourceStart", 0)) or 0)
            trim_end_raw = el.get("trimEnd", el.get("sourceEnd", None))
            trim_end = (
                float(trim_end_raw)
                if isinstance(trim_end_raw, (int, float))
                else trim_start + max(duration, 0)
            )
            if end > max_duration:
                max_duration = end

            path = el.get("url", "")
            if not path and el_type != "caption":
                continue

            if el_type == "image":
                local_path = download_if_url(path)
                clip = ImageClip(local_path).with_start(start).with_duration(duration)
                # Resize to cover screen
                clip = clip.resize(height=target_resolution[1])
                if clip.w < target_resolution[0]:
                    clip = clip.resize(width=target_resolution[0])
                clip = clip.crop(
                    x_center=clip.w / 2,
                    y_center=clip.h / 2,
                    width=target_resolution[0],
                    height=target_resolution[1],
                )
                video_clips.append(clip)

            elif el_type == "video":
                local_path = download_if_url(path)
                base_clip = VideoFileClip(local_path)
                base_duration = float(base_clip.duration or 0.0)
                clip_start = max(trim_start, 0.0)
                clip_end = (
                    min(trim_end, base_duration)
                    if trim_end > clip_start
                    else min(clip_start + duration, base_duration)
                )
                if clip_end <= clip_start:
                    continue
                clip = base_clip.subclipped(clip_start, clip_end).with_start(start)
                # Resize similar to image
                clip = clip.resize(height=target_resolution[1])
                clip = clip.crop(
                    x_center=clip.w / 2,
                    y_center=clip.h / 2,
                    width=target_resolution[0],
                    height=target_resolution[1],
                )
                video_clips.append(clip)
                if clip.audio:
                    audio_clips.append(clip.audio.with_start(start))

            elif el_type == "audio":
                local_path = download_if_url(path)
                base_clip = AudioFileClip(local_path)
                base_duration = float(base_clip.duration or 0.0)
                clip_start = max(trim_start, 0.0)
                clip_end = (
                    min(trim_end, base_duration)
                    if trim_end > clip_start
                    else min(clip_start + duration, base_duration)
                )
                if clip_end <= clip_start:
                    continue
                clip = base_clip.subclipped(clip_start, clip_end).with_start(start)

                config = el.get("config", {})
                is_muted = isinstance(config, dict) and bool(config.get("mute"))
                vol = 0.0 if is_muted else el.get("volume", 100) / 100.0
                clip = clip.volumex(vol)
                audio_clips.append(clip)

            elif el_type == "caption":
                txt = el.get("text", "")
                if txt:
                    # Using default ImageMagick fonts or system fonts.
                    # TextClip might fail if ImageMagick not installed on standard OS
                    try:
                        clip = TextClip(
                            txt,
                            fontsize=70,
                            color="white",
                            font="Arial-Bold",
                            stroke_color="black",
                            stroke_width=2,
                            method="caption",
                            align="center",
                            size=(900, None),
                        )
                        clip = (
                            clip.with_position(("center", "center"))
                            .with_start(start)
                            .with_duration(duration)
                        )
                        video_clips.append(clip)
                    except Exception as e:
                        print(
                            "TextClip generation failed (Check ImageMagick):",
                            getattr(e, "message", str(e)),
                        )

        if not video_clips:
            # Create a blank black screen if no visual
            from moviepy import ColorClip

            blank = ColorClip(size=target_resolution, color=(0, 0, 0)).with_duration(
                max_duration or 5
            )
            video_clips.append(blank)

        final_video = CompositeVideoClip(
            video_clips, size=target_resolution
        ).with_duration(max_duration)

        if audio_clips:
            final_audio = CompositeAudioClip(audio_clips)
            final_video = final_video.with_audio(final_audio)

        out_name = f"export_{uuid.uuid4().hex[:8]}.mp4"
        out_path = os.path.join(OUTPUT_DIR, out_name)

        final_video.write_videofile(
            out_path,
            codec="libx264",
            audio_codec="aac",
            fps=30,
            preset="ultrafast",
            threads=4,
        )

        return {"success": True, "path": out_path}

    except Exception as e:
        import traceback

        traceback.print_exc()
        return {"success": False, "error": str(e)}
