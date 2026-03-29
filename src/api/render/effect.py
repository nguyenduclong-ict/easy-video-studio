def normalize_effects(
    elements: list[dict],
    element_id: str,
    enabled_track_ids: set[str] | None = None,
) -> list[dict]:
    allowed_types = {
        "blackwhite",
        "invert",
        "mirror_x",
        "mirror_y",
        "gamma",
        "painting",
        "noise",
        "shake",
        "float",
    }
    normalized: list[dict] = []
    for element in elements:
        if not isinstance(element, dict):
            continue
        if element.get("type") != "effect":
            continue
        sub_type = element.get("subType")
        if sub_type not in (None, "visual-effect"):
            continue
        target_id = element.get("targetElementId", element.get("targetId"))
        if str(target_id or "") != element_id:
            continue
        track_id = element.get("trackId")
        if (
            enabled_track_ids
            and isinstance(track_id, str)
            and track_id not in enabled_track_ids
        ):
            continue
        effect_type = element.get("effectType")
        if (
            not isinstance(effect_type, str)
            or not effect_type.strip()
            or effect_type.strip() not in allowed_types
        ):
            continue
        start = float(element.get("start", 0) or 0)
        end = float(element.get("end", start) or start)
        params = {}
        if isinstance(element.get("params"), dict):
            params = element["params"]
        elif isinstance(element.get("config"), dict):
            params = element["config"]
        normalized.append(
            {
                "type": effect_type.strip(),
                "start": start,
                "end": max(end, start),
                "params": params,
            }
        )
    normalized.sort(key=lambda effect: (float(effect["start"]), float(effect["end"])))
    return normalized


def get_active_effects(effects: list[dict], timeline_time: float):
    return [
        effect
        for effect in effects
        if float(effect.get("start", 0) or 0)
        <= timeline_time
        < float(effect.get("end", 0) or 0)
    ]


def build_effect_segments(start_time: float, end_time: float, effects: list[dict]):
    if end_time <= start_time:
        return []

    boundaries = {float(start_time), float(end_time)}
    for effect in effects:
        effect_start = max(
            float(effect.get("start", start_time) or start_time), start_time
        )
        effect_end = min(float(effect.get("end", end_time) or end_time), end_time)
        if effect_end <= effect_start:
            continue
        boundaries.add(effect_start)
        boundaries.add(effect_end)

    ordered = sorted(boundaries)
    segments: list[tuple[float, float, list[dict]]] = []
    for index in range(len(ordered) - 1):
        seg_start = ordered[index]
        seg_end = ordered[index + 1]
        if seg_end <= seg_start:
            continue
        active = get_active_effects(effects, (seg_start + seg_end) / 2.0)
        segments.append((seg_start, seg_end, active))
    return segments
