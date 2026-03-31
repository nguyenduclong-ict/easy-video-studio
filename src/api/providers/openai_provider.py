from __future__ import annotations

import base64
import json
from contextlib import ExitStack
from typing import Any, Literal, cast
from urllib import error, request

from openai import OpenAI

from src.api.providers.base import BaseLLMProvider

ImageQuality = Literal["auto", "hd", "high", "low", "medium", "standard"]
ImageEditQuality = Literal["auto", "high", "low", "medium", "standard"]
ImageSize = Literal[
    "1024x1024",
    "1024x1536",
    "1024x1792",
    "1536x1024",
    "1792x1024",
    "256x256",
    "512x512",
    "auto",
]
ImageEditSize = Literal[
    "1024x1024",
    "1024x1536",
    "1536x1024",
    "256x256",
    "512x512",
    "auto",
]


class OpenAIProvider(BaseLLMProvider):
    @staticmethod
    def _build_payload(
        model: str,
        system_prompt: str,
        user_prompt: str,
    ) -> dict[str, Any]:
        return {
            "model": model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }

    @staticmethod
    def _normalize_base_url(endpoint: str | None) -> str:
        normalized = (endpoint or "https://api.openai.com/v1").rstrip("/")
        for suffix in (
            "/chat/completions",
            "/v1/chat/completions",
            "/images/generations",
            "/v1/images/generations",
            "/images/edits",
            "/v1/images/edits",
        ):
            if normalized.endswith(suffix):
                normalized = normalized[: -len(suffix)]
                break
        if not normalized.endswith("/v1"):
            normalized = normalized + "/v1"
        return normalized

    @staticmethod
    def _extract_image_bytes(response: Any) -> bytes:
        if response is None or not getattr(response, "data", None):
            raise ValueError("No image data found in response")

        image_data = response.data[0]
        if getattr(image_data, "url", None):
            return request.urlopen(image_data.url).read()
        if getattr(image_data, "b64_json", None):
            return base64.b64decode(image_data.b64_json)
        raise ValueError("No valid image payload found in response")

    @staticmethod
    def _normalize_edit_size(size: str) -> ImageEditSize:
        if size == "1024x1792":
            return cast(ImageEditSize, "1024x1536")
        if size == "1792x1024":
            return cast(ImageEditSize, "1536x1024")
        return cast(ImageEditSize, size)

    def _send_request(
        self,
        *,
        endpoint: str,
        api_key: str,
        payload: dict[str, Any],
    ) -> dict[str, Any]:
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
        with request.urlopen(req, timeout=self.REQUEST_TIMEOUT_SECONDS) as resp:
            return json.loads(resp.read().decode("utf-8"))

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
        if endpoint.rstrip("/").endswith("/v1"):
            endpoint = endpoint.rstrip("/") + "/chat/completions"

        payload = self._build_payload(
            provider_config["model"],
            system_prompt,
            user_prompt,
        )
        try:
            data = self._send_request(
                endpoint=endpoint,
                api_key=api_key,
                payload=payload,
            )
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

    def generate_image(
        self,
        *,
        provider_config: dict[str, Any],
        prompt: str,
        size: str,
        quality: str,
        reference_images: list[dict[str, Any]] | None = None,
    ) -> bytes:
        client = OpenAI(
            base_url=self._normalize_base_url(provider_config.get("endpoint")),
            api_key=self.pick_api_key(provider_config.get("apiKeys", "")),
        )
        valid_reference_images = [
            item
            for item in (reference_images or [])
            if isinstance(item, dict) and isinstance(item.get("path"), str)
        ]
        if valid_reference_images:
            with ExitStack() as stack:
                opened_images: list[Any] = [
                    stack.enter_context(open(item["path"], "rb"))
                    for item in valid_reference_images
                ]
                response = client.images.edit(
                    model=provider_config["model"],
                    image=opened_images,
                    prompt=prompt,
                    size=self._normalize_edit_size(size),
                    quality=cast(ImageEditQuality, quality),
                )
        else:
            response = client.images.generate(
                model=provider_config["model"],
                prompt=prompt,
                size=cast(ImageSize, size),
                quality=cast(ImageQuality, quality),
            )
        return self._extract_image_bytes(response)
