from __future__ import annotations

from collections.abc import Mapping
from typing import Any, Literal

from .crossfade import apply_opacity_factor
from .fade import apply_luma_factor
from .types import VisualTransitionFactors


def _get_transition_strength(
    timeline_time: float,
    start: float,
    end: float,
    duration: float,
    *,
    edge: Literal["start", "end"],
) -> float:
    if duration <= 0:
        return 1.0
    if edge == "start":
        window_start = start - duration
        if window_start <= timeline_time <= start:
            return max(0.0, min(1.0, (timeline_time - window_start) / duration))
        return 1.0
    if edge == "end":
        window_end = end + duration
        if end <= timeline_time <= window_end:
            return max(0.0, min(1.0, 1.0 - (timeline_time - end) / duration))
        return 1.0
    return 1.0


def _apply_transition(
    factors: VisualTransitionFactors,
    transition_type: str,
    strength: float,
    *,
    edge: Literal["start", "end"],
) -> None:
    normalized_type = transition_type
    if transition_type in {"crossfade", "cross-fade"}:
        normalized_type = "fadein" if edge == "start" else "fadeout"
    elif transition_type == "slide":
        normalized_type = "fadein" if edge == "start" else "fadeout"

    if normalized_type in {"fadein", "fade-in"} and edge == "start":
        factors.opacity = apply_opacity_factor(factors.opacity, strength)
        return
    if normalized_type in {"fadeout", "fade-out"} and edge == "end":
        factors.opacity = apply_opacity_factor(factors.opacity, strength)
        return
    if normalized_type == "fade":
        factors.luma = apply_luma_factor(factors.luma, strength)
        return
    factors.opacity = apply_opacity_factor(factors.opacity, strength)


def resolve_visual_transition_factors(
    *,
    timeline_time: float,
    start: float,
    end: float,
    transition_start: Mapping[str, Any] | None,
    transition_end: Mapping[str, Any] | None,
) -> VisualTransitionFactors:
    factors = VisualTransitionFactors()
    if transition_start is not None:
        strength = _get_transition_strength(
            timeline_time,
            start,
            end,
            float(transition_start["duration"]),
            edge="start",
        )
        transition_type = str(transition_start.get("type") or "").lower()
        _apply_transition(factors, transition_type, strength, edge="start")
    if transition_end is not None:
        strength = _get_transition_strength(
            timeline_time,
            start,
            end,
            float(transition_end["duration"]),
            edge="end",
        )
        transition_type = str(transition_end.get("type") or "").lower()
        _apply_transition(factors, transition_type, strength, edge="end")
    factors.opacity = max(0.0, min(1.0, factors.opacity))
    factors.luma = max(0.0, min(1.0, factors.luma))
    return factors
