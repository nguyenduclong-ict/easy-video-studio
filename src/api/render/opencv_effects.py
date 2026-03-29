from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass
class OpenCVPreprocessResult:
    path: str
    trim_start: float
    trim_end: float


def _require_cv2():
    try:
        import cv2  # type: ignore

        return cv2
    except Exception as exc:
        raise RuntimeError("OpenCV is required for FFmpeg render effects") from exc


def _has_effect(active_effects: list[dict], effect_type: str) -> bool:
    return any(effect.get("type") == effect_type for effect in active_effects)


def requires_opencv_preprocess(active_effects: list[dict]) -> bool:
    return _has_effect(active_effects, "painting")


def _stylize_frame(frame):
    cv2 = _require_cv2()
    return cv2.stylization(frame, sigma_s=60, sigma_r=0.35)


def preprocess_visual_source(
    path: str,
    source_type: str,
    trim_start: float,
    trim_end: float,
    fps: int,
    work_dir: str,
) -> OpenCVPreprocessResult:
    cv2 = _require_cv2()
    os.makedirs(work_dir, exist_ok=True)
    base_name = os.path.splitext(os.path.basename(path))[0]

    if source_type == "image":
        image = cv2.imread(path, cv2.IMREAD_COLOR)
        if image is None:
            raise RuntimeError(f"Could not read image for preprocess: {path}")
        stylized = _stylize_frame(image)
        output_path = os.path.join(work_dir, f"{base_name}-painting.png")
        cv2.imwrite(output_path, stylized)
        return OpenCVPreprocessResult(output_path, trim_start, trim_end)

    capture = cv2.VideoCapture(path)
    if not capture.isOpened():
        raise RuntimeError(f"Could not open video for preprocess: {path}")
    try:
        source_fps = float(capture.get(cv2.CAP_PROP_FPS) or 0.0) or float(fps or 30)
        frame_width = int(capture.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
        frame_height = int(capture.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
        if frame_width <= 0 or frame_height <= 0:
            raise RuntimeError("Could not read video dimensions for preprocess")
        output_path = os.path.join(work_dir, f"{base_name}-painting.mp4")
        fourcc = getattr(cv2, "VideoWriter_fourcc")(*"mp4v")
        writer = cv2.VideoWriter(
            output_path,
            fourcc,
            source_fps,
            (frame_width, frame_height),
        )
        if not writer.isOpened():
            raise RuntimeError("Could not create preprocess video writer")
        try:
            start_frame = max(int(round(trim_start * source_fps)), 0)
            end_frame = max(int(round(trim_end * source_fps)), start_frame + 1)
            capture.set(cv2.CAP_PROP_POS_FRAMES, start_frame)
            current_frame = start_frame
            while current_frame < end_frame:
                ok, frame = capture.read()
                if not ok:
                    break
                writer.write(_stylize_frame(frame))
                current_frame += 1
        finally:
            writer.release()
        return OpenCVPreprocessResult(
            path=output_path,
            trim_start=0.0,
            trim_end=max(trim_end - trim_start, 0.0),
        )
    finally:
        capture.release()
