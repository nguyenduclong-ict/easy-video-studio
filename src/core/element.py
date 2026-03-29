from pydantic import BaseModel, ConfigDict, model_validator
from typing import Any, Optional, Dict, Union, Literal, List


class AudioConfig(BaseModel):
    fadeIn: Optional[float] = None
    fadeOut: Optional[float] = None


class LayoutConfig(BaseModel):
    xPct: float
    yPct: float
    widthPct: Optional[float] = None
    heightPct: Optional[float] = None


class StyleConfig(BaseModel):
    backgroundMode: Optional[Literal["box", "per-line"]] = None
    backgroundPaddingX: Optional[int] = None
    backgroundPaddingY: Optional[int] = None
    backgroundRadius: Optional[int] = None
    # Tuple support in frontend -> list in python
    position: Optional[
        Union[
            Literal["center", "top", "bottom", "left", "right"], List[Union[int, float]]
        ]
    ] = None
    size: Optional[Union[List[Union[int, float]], float]] = None
    opacity: Optional[float] = None
    color: Optional[str] = None
    fontSize: Optional[int] = None
    fontFamily: Optional[str] = None
    fontStyle: Optional[Literal["normal", "italic"]] = None
    fontWeight: Optional[int] = None
    shadowBlur: Optional[int] = None
    shadowColor: Optional[str] = None
    shadowEnabled: Optional[bool] = None
    shadowOffsetX: Optional[int] = None
    shadowOffsetY: Optional[int] = None
    strokeColor: Optional[str] = None
    strokeEnabled: Optional[bool] = None
    strokeWidth: Optional[int] = None
    backgroundEnabled: Optional[bool] = None
    backgroundColor: Optional[str] = None
    backgroundWrap: Optional[bool] = None
    textEffect: Optional[Literal["full", "word-by-word"]] = None
    textAlign: Optional[Literal["left", "center", "right"]] = None
    layout: Optional[LayoutConfig] = None


class TransitionConfig(BaseModel):
    type: str
    duration: float


VisualEffectType = Literal[
    "blackwhite",
    "invert",
    "mirror_x",
    "mirror_y",
    "gamma",
    "painting",
    "noise",
    "shake",
    "float",
]


class Element(BaseModel):
    id: str
    type: Literal["audio", "image", "video", "caption", "effect"]
    subType: Optional[
        Literal["voice", "bgm", "overlay", "transition", "visual-effect"]
    ] = None
    name: Optional[str] = None

    start: float
    end: float
    trackId: Optional[str] = None
    trimStart: Optional[float] = None
    trimEnd: Optional[float] = None
    originalDuration: Optional[float] = None
    assetId: Optional[str] = None
    url: Optional[str] = None
    text: Optional[str] = None

    transitionType: Optional[str] = None
    transitionDuration: Optional[float] = None
    transitionStart: Optional[TransitionConfig] = None
    transitionEnd: Optional[TransitionConfig] = None
    targetElementId: Optional[str] = None
    effectType: Optional[VisualEffectType] = None
    params: Optional[Dict[str, Any]] = None

    style: Optional[StyleConfig] = None

    volume: Optional[float] = None
    audioConfig: Optional[AudioConfig] = None
    config: Optional[Dict[str, Any]] = None

    @model_validator(mode="before")
    @classmethod
    def migrate_source_window(cls, data: Any):
        if isinstance(data, dict):
            if "trimStart" not in data and "sourceStart" in data:
                data["trimStart"] = data.get("sourceStart")
            if "trimEnd" not in data and "sourceEnd" in data:
                data["trimEnd"] = data.get("sourceEnd")
            if "originalDuration" not in data and "duration" in data:
                data["originalDuration"] = data.get("duration")
        return data

    model_config = ConfigDict(extra="ignore")
