from __future__ import annotations

import json
import re
from abc import ABC, abstractmethod
from typing import Any, Optional


class BaseLLMProvider(ABC):
    REQUEST_TIMEOUT_SECONDS = 1200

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
        try:
            return json.loads(stripped)
        except json.JSONDecodeError:
            payload = BaseLLMProvider._extract_json_string(stripped)
            if payload is None:
                raise ValueError("No JSON object or array found in response")
            try:
                return json.loads(payload)
            except json.JSONDecodeError:
                return json.loads(BaseLLMProvider._sanitize_json_string(payload))

    @staticmethod
    def _extract_json_string(text: str) -> Optional[str]:
        text = text.strip()

        first_bracket_idx = -1
        first_bracket = None
        for index, char in enumerate(text):
            if char == "[":
                first_bracket_idx = index
                first_bracket = "["
                break
            if char == "{":
                first_bracket_idx = index
                first_bracket = "{"
                break
        if first_bracket_idx == -1 or first_bracket is None:
            return None

        expected_last = "]" if first_bracket == "[" else "}"
        last_bracket_idx = text.rfind(expected_last)

        if last_bracket_idx == -1 or last_bracket_idx <= first_bracket_idx:
            return None

        return text[first_bracket_idx : last_bracket_idx + 1]

    @staticmethod
    def _sanitize_json_string(text: str) -> str:
        pattern = r'\\(?![\\/bfnrtu"])'
        return re.sub(pattern, r"\\\\", text)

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

    @abstractmethod
    def generate_image(
        self,
        *,
        provider_config: dict[str, Any],
        prompt: str,
        size: str,
        quality: str,
        reference_images: list[dict[str, Any]] | None = None,
    ) -> bytes:
        raise NotImplementedError
