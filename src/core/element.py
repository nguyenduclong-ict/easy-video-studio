from pydantic import BaseModel, ConfigDict
from typing import Any, Optional, List, Dict, Union, Literal


class AudioConfig(BaseModel):
    fadeIn: Optional[float] = None
    fadeOut: Optional[float] = None


class StyleConfig(BaseModel):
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


class Element(BaseModel):
    id: str
    type: Literal["audio", "image", "video", "caption", "effect"]
    subType: Optional[Literal["voice", "bgm", "overlay"]] = None
    name: Optional[str] = None

    start: float
    end: float
    sourceStart: Optional[float] = None
    sourceEnd: Optional[float] = None
    url: Optional[str] = None
    text: Optional[str] = None

    transitionType: Optional[str] = None
    transitionDuration: Optional[float] = None

    fx: Optional[str] = None

    style: Optional[StyleConfig] = None

    volume: Optional[float] = None
    audioConfig: Optional[AudioConfig] = None
    config: Optional[Dict[str, Any]] = None

    model_config = ConfigDict(extra="ignore")
