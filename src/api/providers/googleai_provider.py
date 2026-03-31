from __future__ import annotations

import json
from typing import Any
from urllib import error, parse, request

from src.api.providers.base import BaseLLMProvider


class GoogleAIProvider(BaseLLMProvider):
    def generate_json(
        self,
        *,
        provider_config: dict[str, Any],
        system_prompt: str,
        user_prompt: str,
        response_schema: dict[str, Any],
    ) -> Any:
        api_key = self.pick_api_key(provider_config.get("apiKeys", ""))
        model = provider_config["model"]
        base_endpoint = (
            provider_config.get("endpoint")
            or "https://generativelanguage.googleapis.com/v1beta/models"
        )
        endpoint = f"{base_endpoint}/{parse.quote(model)}:generateContent?key={parse.quote(api_key)}"
        payload = {
            "system_instruction": {
                "parts": [{"text": system_prompt}],
            },
            "contents": [
                {
                    "role": "user",
                    "parts": [{"text": user_prompt}],
                }
            ],
            "generationConfig": {
                "responseMimeType": "application/json",
                "responseSchema": response_schema,
            },
        }
        req = request.Request(
            endpoint,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with request.urlopen(req, timeout=self.REQUEST_TIMEOUT_SECONDS) as resp:
                data = json.loads(resp.read().decode("utf-8"))
        except error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="ignore")
            raise RuntimeError(
                f"Google AI request failed: {exc.code} {detail}"
            ) from exc

        try:
            content = data["candidates"][0]["content"]["parts"][0]["text"]
        except (KeyError, IndexError, TypeError) as exc:
            raise RuntimeError(
                "Google AI response did not include text content"
            ) from exc
        return self.parse_json_payload(content)

    def generate_image(
        self,
        *,
        provider_config: dict[str, Any],
        prompt: str,
        size: str,
        quality: str,
        reference_images: list[dict[str, Any]] | None = None,
    ) -> bytes:
        raise NotImplementedError(
            "Google AI provider does not support image generation in this app"
        )
