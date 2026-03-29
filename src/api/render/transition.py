from typing import TypedDict


class TransitionSpec(TypedDict):
    type: str
    duration: float


def normalize_transition_config(
    value,
) -> TransitionSpec | None:
    if not isinstance(value, dict):
        return None
    transition_type = value.get("type")
    if not isinstance(transition_type, str) or not transition_type.strip():
        return None
    duration = float(value.get("duration", 0) or 0)
    if duration <= 0:
        return None
    return {
        "type": transition_type.strip(),
        "duration": duration,
    }


def transition_overlap_duration(
    transition: TransitionSpec | None, current_visual: dict, next_visual: dict | None
) -> float:
    if (
        transition is None
        or transition["type"] != "crossfade"
        or not isinstance(next_visual, dict)
    ):
        return 0.0
    current_end = float(current_visual.get("end", 0) or 0)
    next_start = float(next_visual.get("start", 0) or 0)
    overlap = max(current_end - next_start, 0.0)
    if overlap > 0:
        return min(overlap, transition["duration"])
    if abs(current_end - next_start) <= 0.05:
        return transition["duration"]
    return 0.0


def find_visual_neighbors(
    elements: list[dict], enabled_track_ids: set[str] | None = None
):
    track_visuals: dict[str, list[dict]] = {}
    for element in elements:
        if not isinstance(element, dict):
            continue
        if element.get("type") not in {"image", "video"}:
            continue
        track_id = str(element.get("trackId", ""))
        if enabled_track_ids and track_id and track_id not in enabled_track_ids:
            continue
        track_visuals.setdefault(track_id, []).append(element)

    previous_by_id: dict[str, dict | None] = {}
    next_by_id: dict[str, dict | None] = {}
    for visuals in track_visuals.values():
        visuals.sort(key=lambda item: float(item.get("start", 0) or 0))
        for index, visual in enumerate(visuals):
            visual_id = str(visual.get("id", ""))
            previous_by_id[visual_id] = visuals[index - 1] if index > 0 else None
            next_by_id[visual_id] = (
                visuals[index + 1] if index + 1 < len(visuals) else None
            )
    return previous_by_id, next_by_id
