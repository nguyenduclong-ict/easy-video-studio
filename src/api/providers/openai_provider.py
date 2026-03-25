from __future__ import annotations

import json
from typing import Any
from urllib import error, request

from src.api.providers.base import BaseLLMProvider


class OpenAIProvider(BaseLLMProvider):
    def generate_json(
        self,
        *,
        provider_config: dict[str, Any],
        system_prompt: str,
        user_prompt: str,
        response_schema: dict[str, Any],
    ) -> Any:
        api_key = self.pick_api_key(provider_config.get("apiKeys", ""))
        endpoint = (
            provider_config.get("endpoint")
            or "https://api.openai.com/v1/chat/completions"
        )
        payload = {
            "model": provider_config["model"],
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "response_format": {
                "type": "json_schema",
                "json_schema": {
                    "name": "ai_suggestions",
                    "schema": response_schema,
                },
            },
        }
        body = json.dumps(payload).encode("utf-8")
        req = request.Request(
            endpoint,
            data=body,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        try:
            with request.urlopen(req, timeout=60) as resp:
                data = json.loads(resp.read().decode("utf-8"))
        except error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="ignore")
            raise RuntimeError(f"OpenAI request failed: {exc.code} {detail}") from exc

        try:
            content = data["choices"][0]["message"]["content"]
        except (KeyError, IndexError, TypeError) as exc:
            raise RuntimeError(
                "OpenAI response did not include message content"
            ) from exc
        return self.parse_json_payload(content)
