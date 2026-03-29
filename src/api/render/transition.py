from typing import TypedDict

from moviepy import ColorClip, vfx

TRANSITION_EPSILON = 0.05


class TransitionSpec(TypedDict):
    type: str
    duration: float


def normalize_transition_config(
    transition: TransitionSpec | dict | None,
) -> TransitionSpec | None:
    if not isinstance(transition, dict):
        return None
    transition_type = transition.get("type")
    duration = transition.get("duration")
    if (
        not isinstance(transition_type, str)
        or not transition_type
        or not isinstance(duration, (int, float))
        or float(duration) <= 0
    ):
        return None
    return TransitionSpec(type=transition_type, duration=float(duration))


def apply_transition(clip, transition: TransitionSpec | dict | None, side: str):
    normalized = normalize_transition_config(transition)
    if normalized is None:
        return clip
    transition_type = normalized["type"]
    duration = normalized["duration"]
    if transition_type == "fade":
        return clip.with_effects(
            [vfx.FadeIn(duration)] if side == "start" else [vfx.FadeOut(duration)]
        )
    if transition_type == "crossfade":
        return clip.with_effects(
            [vfx.CrossFadeIn(duration)]
            if side == "start"
            else [vfx.CrossFadeOut(duration)]
        )
    if transition_type == "flash":
        return clip.with_effects(
            [vfx.FadeIn(duration, [255, 255, 255])]
            if side == "start"
            else [vfx.FadeOut(duration, [255, 255, 255])]
        )
    return clip


def build_flash_overlay(
    transition: TransitionSpec | dict | None,
    boundary_time: float,
    target_resolution: tuple[int, int],
):
    normalized = normalize_transition_config(transition)
    if normalized is None or normalized["type"] != "flash":
        return None
    duration = normalized["duration"]
    return (
        ColorClip(size=target_resolution, color=(255, 255, 255))
        .with_start(boundary_time)
        .with_duration(duration)
        .with_effects([vfx.FadeOut(duration)])
        .with_opacity(0.92)
    )


def transition_overlap_duration(
    transition: TransitionSpec | dict | None,
    current_element: dict,
    neighbor_element: dict | None,
):
    normalized = normalize_transition_config(transition)
    if (
        normalized is None
        or normalized["type"] != "crossfade"
        or not isinstance(neighbor_element, dict)
    ):
        return 0.0
    current_duration = max(
        float(current_element.get("end", 0) or 0)
        - float(current_element.get("start", 0) or 0),
        0.0,
    )
    neighbor_duration = max(
        float(neighbor_element.get("end", 0) or 0)
        - float(neighbor_element.get("start", 0) or 0),
        0.0,
    )
    return max(min(normalized["duration"], current_duration, neighbor_duration), 0.0)


def find_visual_neighbors(
    elements: list[dict], enabled_track_ids: set[str]
) -> tuple[dict[str, dict | None], dict[str, dict | None]]:
    track_visuals: dict[str, list[dict]] = {}
    for element in elements:
        if not isinstance(element, dict):
            continue
        if element.get("type") not in {"image", "video"}:
            continue
        track_id = element.get("trackId")
        if not isinstance(track_id, str):
            continue
        if enabled_track_ids and track_id not in enabled_track_ids:
            continue
        track_visuals.setdefault(track_id, []).append(element)

    previous_by_id: dict[str, dict | None] = {}
    next_by_id: dict[str, dict | None] = {}
    for visual_elements in track_visuals.values():
        visual_elements.sort(
            key=lambda item: (
                float(item.get("start", 0) or 0),
                float(item.get("end", 0) or 0),
            )
        )
        for index, element in enumerate(visual_elements):
            element_id = element.get("id")
            if not isinstance(element_id, str):
                continue
            previous_by_id[element_id] = (
                visual_elements[index - 1] if index > 0 else None
            )
            next_by_id[element_id] = (
                visual_elements[index + 1] if index + 1 < len(visual_elements) else None
            )
    return previous_by_id, next_by_id


def are_adjacent_visuals(left: dict | None, right: dict | None):
    if not isinstance(left, dict) or not isinstance(right, dict):
        return False
    return (
        abs(float(left.get("end", 0) or 0) - float(right.get("start", 0) or 0))
        <= TRANSITION_EPSILON
    )
