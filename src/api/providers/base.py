from __future__ import annotations

import json
from abc import ABC, abstractmethod
from typing import Any


class BaseLLMProvider(ABC):
    @staticmethod
    def pick_api_key(api_keys: str) -> str:
        for key in api_keys.splitlines():
            clean_key = key.strip()
            if clean_key:
                return clean_key
        raise ValueError("Provider has no API key configured")

    @staticmethod
    def parse_json_payload(text: str) -> Any:
        stripped = text.strip()
        if stripped.startswith("```"):
            stripped = stripped.strip("`")
            if "\n" in stripped:
                stripped = stripped.split("\n", 1)[1]
        stripped = stripped.strip()
        if stripped.endswith("```"):
            stripped = stripped[:-3].strip()
        return json.loads(stripped)

    @abstractmethod
    def generate_json(
        self,
        *,
        provider_config: dict[str, Any],
        system_prompt: str,
        user_prompt: str,
        response_schema: dict[str, Any],
    ) -> Any:
        raise NotImplementedError
