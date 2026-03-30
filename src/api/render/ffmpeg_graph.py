from __future__ import annotations

import os
import shlex

import imageio_ffmpeg

from .common import preview_stage_metrics
from .ffmpeg_runner import EncoderSettings
from .render_specs import RenderPlan, VisualSegmentSpec


def _round_even(value: float) -> int:
    rounded = max(int(round(value)), 1)
    return rounded if rounded % 2 == 0 else rounded + 1


def _format_float(value: float) -> str:
    return f"{float(value):.6f}"


def _effect_param(effect: dict, key: str, fallback: float) -> float:
    params = effect.get("params")
    if not isinstance(params, dict):
        return fallback
    value = params.get(key)
    return float(value) if isinstance(value, (int, float)) else fallback


def _has_motion_effects(active_effects: list[dict]) -> bool:
    return any(effect.get("type") in {"float", "shake"} for effect in active_effects)


def _motion_sample_factor(source_type: str, active_effects: list[dict]) -> int:
    if source_type == "image" and _has_motion_effects(active_effects):
        return 2
    return 1


def _compute_motion_expression(
    active_effects: list[dict],
    timeline_start: float,
    target_resolution: tuple[int, int],
) -> tuple[str, str, float, float, float]:
    preview_scale = preview_stage_metrics(target_resolution)["scale"]
    x_terms: list[str] = []
    y_terms: list[str] = []
    overscan_scale = 1.0
    max_offset_x = 0.0
    max_offset_y = 0.0
    local_time = f"(t-{_format_float(timeline_start)})"
    for effect in active_effects:
        effect_type = effect.get("type")
        effect_start = float(effect.get("start", timeline_start) or timeline_start)
        effect_local = (
            f"max({local_time}-{_format_float(effect_start - timeline_start)},0)"
        )
        if effect_type == "shake":
            amplitude = _effect_param(effect, "amplitude", 8.0) * preview_scale
            speed = _effect_param(effect, "speed", 7.0)
            x_terms.append(f"(sin({effect_local}*{speed:.6f}*2*PI)*{amplitude:.6f})")
            y_terms.append(
                f"(cos({effect_local}*{speed:.6f}*2*PI)*{(amplitude * 0.45):.6f})"
            )
            overscan_scale = max(overscan_scale, 1.06)
            max_offset_x = max(max_offset_x, amplitude)
            max_offset_y = max(max_offset_y, amplitude * 0.45)
        elif effect_type == "float":
            amplitude_x = _effect_param(effect, "amplitudeX", 12.0) * preview_scale
            amplitude_y = _effect_param(effect, "amplitudeY", 8.0) * preview_scale
            speed = _effect_param(effect, "speed", 1.4)
            x_terms.append(f"(sin({effect_local}*{speed:.6f}*2*PI)*{amplitude_x:.6f})")
            y_terms.append(f"(cos({effect_local}*{speed:.6f}*2*PI)*{amplitude_y:.6f})")
            overscan_scale = max(overscan_scale, 1.02)
            max_offset_x = max(max_offset_x, amplitude_x)
            max_offset_y = max(max_offset_y, amplitude_y)
    return (
        "+".join(x_terms) if x_terms else "0",
        "+".join(y_terms) if y_terms else "0",
        overscan_scale,
        max_offset_x,
        max_offset_y,
    )


def _visual_effect_filters(active_effects: list[dict]) -> list[str]:
    filters: list[str] = []
    for effect in active_effects:
        effect_type = effect.get("type")
        if effect_type == "blackwhite":
            filters.append("hue=s=0")
        elif effect_type == "invert":
            filters.append("negate")
        elif effect_type == "mirror_x":
            filters.append("hflip")
        elif effect_type == "mirror_y":
            filters.append("vflip")
        elif effect_type == "gamma":
            filters.append("eq=gamma=1.5")
        elif effect_type == "noise":
            filters.append("noise=alls=12:allf=t")
    return filters


def _supports_gpu_float_path(
    spec: VisualSegmentSpec,
    plan: RenderPlan,
    encoder_settings: EncoderSettings,
    visual_index: int,
) -> bool:
    if encoder_settings.encoder_mode != "gpu:nvidia":
        return False
    if visual_index != 0 or spec.source_type != "image":
        return False
    if (
        spec.width < plan.target_resolution[0]
        or spec.height < plan.target_resolution[1]
    ):
        return False
    if spec.start_fade > 0 or spec.end_fade > 0:
        return False

    active_effect_types = {str(effect.get("type")) for effect in spec.effects}
    return active_effect_types == {"float"}


def _build_gpu_float_chain(
    input_label: str,
    label: str,
    spec: VisualSegmentSpec,
    plan: RenderPlan,
) -> tuple[list[str], str, str]:
    motion_x, motion_y, _, _, _ = _compute_motion_expression(
        spec.effects,
        timeline_start=0.0,
        target_resolution=plan.target_resolution,
    )
    gpu_base_label = f"{label}_gpu_base"
    gpu_input_label = f"{label}_gpu_input"
    gpu_output_label = f"{label}_gpu_out"
    target_label = f"{label}_target"
    filter_steps = [
        (
            f"color=c=black:s={plan.target_resolution[0]}x{plan.target_resolution[1]}:"
            f"r={plan.fps}:d={_format_float(spec.visible_duration)},format=nv12,"
            f"hwupload_cuda[{gpu_base_label}]"
        ),
        (
            f"{input_label}format=nv12,hwupload_cuda,"
            f"scale_cuda={spec.width}:{spec.height}[{gpu_input_label}]"
        ),
        (
            f"[{gpu_base_label}][{gpu_input_label}]"
            f"overlay_cuda=x='{_format_float(spec.x)}+({motion_x})':"
            f"y='{_format_float(spec.y)}+({motion_y})'[{gpu_output_label}]"
        ),
        (
            f"[{gpu_output_label}]hwdownload,format=nv12,format=rgba,"
            f"setpts=PTS+{_format_float(spec.start)}/TB[{target_label}]"
        ),
    ]
    return filter_steps, target_label, "0"


def build_ffmpeg_command(
    plan: RenderPlan,
    encoder_settings: EncoderSettings,
) -> tuple[list[str], float]:
    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
    input_args: list[str] = []
    filter_steps: list[str] = []
    current_canvas = "base0"
    filter_steps.append(
        f"color=c=black:s={plan.target_resolution[0]}x{plan.target_resolution[1]}:r={plan.fps}:d={_format_float(plan.final_duration)},format=rgba[{current_canvas}]"
    )

    next_input_index = 0
    visual_labels: list[tuple[str, VisualSegmentSpec]] = []
    for index, spec in enumerate(plan.visual_specs):
        source_duration = max(spec.visible_duration, 0.05)
        input_fps = plan.fps
        if not _supports_gpu_float_path(spec, plan, encoder_settings, index):
            input_fps = plan.fps * _motion_sample_factor(spec.source_type, spec.effects)
        if spec.source_type == "image":
            input_args.extend(
                [
                    "-loop",
                    "1",
                    "-framerate",
                    str(input_fps),
                    "-t",
                    _format_float(source_duration),
                    "-i",
                    spec.path,
                ]
            )
        else:
            input_args.extend(["-i", spec.path])
        label = f"vsrc{index}"
        visual_labels.append((label, spec))
        next_input_index += 1

    audio_input_start = next_input_index
    for spec in plan.audio_specs:
        input_args.extend(["-i", spec.path])
        next_input_index += 1

    caption_input_start = next_input_index
    for spec in plan.caption_specs:
        if spec.path.lower().endswith(".ffconcat"):
            input_args.extend(["-f", "concat", "-safe", "0", "-i", spec.path])
        else:
            input_args.extend(
                [
                    "-loop",
                    "1",
                    "-framerate",
                    str(plan.fps),
                    "-t",
                    _format_float(spec.duration),
                    "-i",
                    spec.path,
                ]
            )
        next_input_index += 1

    for visual_index, (label, spec) in enumerate(visual_labels):
        input_label = f"[{visual_index}:v]"
        if _supports_gpu_float_path(spec, plan, encoder_settings, visual_index):
            gpu_steps, target_label, x_expr = _build_gpu_float_chain(
                input_label,
                label,
                spec,
                plan,
            )
            filter_steps.extend(gpu_steps)
            next_canvas = f"canvas{visual_index + 1}"
            filter_steps.append(
                (
                    f"[{current_canvas}][{target_label}]overlay=x='{x_expr}':y='0':"
                    f"enable='between(t,{_format_float(spec.start)},"
                    f"{_format_float(spec.start + spec.visible_duration)})':"
                    f"eof_action=pass:shortest=0[{next_canvas}]"
                )
            )
            current_canvas = next_canvas
            continue

        motion_x, motion_y, overscan_scale, max_offset_x, max_offset_y = (
            _compute_motion_expression(spec.effects, spec.start, plan.target_resolution)
        )
        motion_enabled = motion_x != "0" or motion_y != "0"
        motion_sample_factor = _motion_sample_factor(spec.source_type, spec.effects)
        motion_fps = plan.fps * motion_sample_factor
        required_overscan_x = 1.0 + ((max_offset_x * 2.0) / max(float(spec.width), 1.0))
        required_overscan_y = 1.0 + (
            (max_offset_y * 2.0) / max(float(spec.height), 1.0)
        )
        overscan_scale = max(overscan_scale, required_overscan_x, required_overscan_y)
        supersample_factor = 2 if motion_enabled else 1
        crop_width = _round_even(spec.width * supersample_factor)
        crop_height = _round_even(spec.height * supersample_factor)
        actual_width = _round_even(spec.width * overscan_scale * supersample_factor)
        actual_height = _round_even(spec.height * overscan_scale * supersample_factor)
        base_x = spec.x - max((actual_width - spec.width) / 2.0, 0.0)
        base_y = spec.y - max((actual_height - spec.height) / 2.0, 0.0)

        chain: list[str] = []
        if spec.source_type == "video":
            chain.extend(
                [
                    f"trim=start={_format_float(spec.trim_start)}:end={_format_float(spec.trim_end)}",
                    "setpts=PTS-STARTPTS",
                ]
            )
            if spec.visible_duration > spec.duration + 0.001:
                chain.append(
                    f"tpad=stop_mode=clone:stop_duration={_format_float(spec.visible_duration - spec.duration)}"
                )
        else:
            chain.append("setpts=PTS-STARTPTS")
        chain.append(f"fps={motion_fps}")
        chain.extend(_visual_effect_filters(spec.effects))
        if (
            spec.width == plan.target_resolution[0]
            and spec.height == plan.target_resolution[1]
        ):
            chain.append(
                f"scale={actual_width}:{actual_height}:force_original_aspect_ratio=increase"
            )
            chain.append(f"crop={actual_width}:{actual_height}")
        else:
            chain.append(f"scale={actual_width}:{actual_height}")
        chain.append("format=rgba")
        if motion_enabled and (
            actual_width > crop_width or actual_height > crop_height
        ):
            margin_x = max((actual_width - crop_width) / 2.0, 0.0)
            margin_y = max((actual_height - crop_height) / 2.0, 0.0)
            motion_x_scaled = f"(({motion_x})*{supersample_factor})"
            motion_y_scaled = f"(({motion_y})*{supersample_factor})"
            crop_x = (
                f"max(min({_format_float(margin_x)}-({motion_x_scaled}),"
                f"{_format_float(max(actual_width - crop_width, 0.0))}),0)"
            )
            crop_y = (
                f"max(min({_format_float(margin_y)}-({motion_y_scaled}),"
                f"{_format_float(max(actual_height - crop_height, 0.0))}),0)"
            )
            chain.append(
                f"crop={crop_width}:{crop_height}:x='{crop_x}':y='{crop_y}':exact=1"
            )
            chain.append(f"scale={spec.width}:{spec.height}:flags=lanczos")
        if motion_sample_factor > 1:
            weights = " ".join(["1"] * motion_sample_factor)
            chain.append(f"tmix=frames={motion_sample_factor}:weights='{weights}'")
            chain.append(f"fps={plan.fps}")
        if spec.start_fade > 0:
            chain.append(f"fade=t=in:st=0:d={_format_float(spec.start_fade)}:alpha=1")
        if spec.end_fade > 0:
            chain.append(
                f"fade=t=out:st={_format_float(spec.fade_out_start)}:d={_format_float(spec.end_fade)}:alpha=1"
            )
        chain.append(f"setpts=PTS+{_format_float(spec.start)}/TB")
        filter_steps.append(f"{input_label}{','.join(chain)}[{label}]")

        if motion_enabled and (
            actual_width > spec.width or actual_height > spec.height
        ):
            x_expr = _format_float(spec.x)
            y_expr = _format_float(spec.y)
        else:
            x_expr = f"{_format_float(base_x)}+({motion_x})"
            y_expr = f"{_format_float(base_y)}+({motion_y})"
        next_canvas = f"canvas{visual_index + 1}"
        filter_steps.append(
            f"[{current_canvas}][{label}]overlay=x='{x_expr}':y='{y_expr}':enable='between(t,{_format_float(spec.start)},{_format_float(spec.start + spec.visible_duration)})':eof_action=pass:shortest=0[{next_canvas}]"
        )
        current_canvas = next_canvas

    for flash_index, spec in enumerate(plan.flash_specs):
        flash_label = f"flash{flash_index}"
        next_canvas = f"flashcanvas{flash_index}"
        filter_steps.append(
            f"color=c=white@0.92:s={plan.target_resolution[0]}x{plan.target_resolution[1]}:r={plan.fps}:d={_format_float(spec.duration)},format=rgba,fade=t=out:st=0:d={_format_float(spec.duration)}:alpha=1[{flash_label}]"
        )
        filter_steps.append(
            f"[{current_canvas}][{flash_label}]overlay=enable='between(t,{_format_float(spec.start)},{_format_float(spec.start + spec.duration)})':eof_action=pass:shortest=0[{next_canvas}]"
        )
        current_canvas = next_canvas

    for caption_index, spec in enumerate(plan.caption_specs):
        caption_label = f"caption{caption_index}"
        input_index = caption_input_start + caption_index
        if spec.path.lower().endswith(".ffconcat"):
            filter_steps.append(
                f"[{input_index}:v]format=rgba,setpts=PTS-STARTPTS[{caption_label}]"
            )
        else:
            filter_steps.append(
                f"[{input_index}:v]format=rgba,setpts=PTS+{_format_float(spec.start)}/TB[{caption_label}]"
            )
        next_canvas = f"captioncanvas{caption_index}"
        if spec.path.lower().endswith(".ffconcat"):
            filter_steps.append(
                f"[{current_canvas}][{caption_label}]overlay=x='0':y='0':eof_action=pass:shortest=0[{next_canvas}]"
            )
        else:
            filter_steps.append(
                f"[{current_canvas}][{caption_label}]overlay=x='{_format_float(spec.x)}':y='{_format_float(spec.y)}':enable='between(t,{_format_float(spec.start)},{_format_float(spec.start + spec.duration)})':eof_action=pass:shortest=0[{next_canvas}]"
            )
        current_canvas = next_canvas

    audio_output_label = None
    if plan.audio_specs:
        audio_labels: list[str] = []
        for audio_index, spec in enumerate(plan.audio_specs):
            input_index = audio_input_start + audio_index
            label = f"a{audio_index}"
            delay_ms = max(int(round(spec.start * 1000.0)), 0)
            chain = [
                f"atrim=start={_format_float(spec.trim_start)}:end={_format_float(spec.trim_end)}",
                "asetpts=PTS-STARTPTS",
                f"volume={spec.volume:.6f}",
                f"adelay={delay_ms}|{delay_ms}",
            ]
            filter_steps.append(f"[{input_index}:a]{','.join(chain)}[{label}]")
            audio_labels.append(f"[{label}]")
        audio_output_label = "aout"
        filter_steps.append(
            f"{''.join(audio_labels)}amix=inputs={len(audio_labels)}:normalize=0:duration=longest[{audio_output_label}]"
        )

    filter_complex = ";".join(filter_steps)
    filter_script_path = os.path.join(plan.work_dir, "filter_complex.ffscript")
    with open(filter_script_path, "w", encoding="utf-8") as script_file:
        script_file.write(filter_complex)
    command_log_path = os.path.join(plan.work_dir, "ffmpeg-command.txt")
    command = [
        ffmpeg_exe,
        "-y",
        "-nostdin",
        "-hide_banner",
        "-loglevel",
        "error",
        "-stats_period",
        "0.5",
        "-progress",
        "pipe:1",
        "-filter_threads",
        str(encoder_settings.filter_threads),
        "-filter_complex_threads",
        str(encoder_settings.filter_complex_threads),
        *input_args,
        "-filter_complex_script",
        filter_script_path,
        "-map",
        f"[{current_canvas}]",
    ]
    if audio_output_label is not None:
        command.extend(
            [
                "-map",
                f"[{audio_output_label}]",
                "-c:a",
                "aac",
                "-b:a",
                plan.audio_bitrate,
            ]
        )
    else:
        command.append("-an")
    command.extend(
        [
            "-c:v",
            encoder_settings.codec,
            "-preset",
            encoder_settings.preset,
            "-pix_fmt",
            "yuv420p",
            "-r",
            str(plan.fps),
            "-t",
            _format_float(plan.final_duration),
            "-threads",
            str(encoder_settings.threads),
            plan.output_path,
        ]
    )
    print("FFmpeg render command prepared:")
    print(f"  Filter script: {filter_script_path}")
    print(f"  Command log: {command_log_path}")
    print(f"  Filter length: {len(filter_complex)} chars")
    print(f"  Command args: {len(command)}")
    print(f"  Selected codec: {encoder_settings.codec}")
    print(f"  Encoder mode: {encoder_settings.encoder_mode}")
    print(f"  CPU budget: {encoder_settings.cpu_budget_percent}%")
    print(
        "  Thread caps:"
        f" encode={encoder_settings.threads},"
        f" filter={encoder_settings.filter_threads},"
        f" filter_complex={encoder_settings.filter_complex_threads}"
    )
    print("  Command preview:")
    command_text = " ".join(shlex.quote(part) for part in command)
    with open(command_log_path, "w", encoding="utf-8") as command_file:
        command_file.write(command_text)
    print("   " + " ".join(shlex.quote(part) for part in command[:24]))
    if len(command) > 24:
        print(f"   ... ({len(command) - 24} more args)")
    return command, plan.final_duration
