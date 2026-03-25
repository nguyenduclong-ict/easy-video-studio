from src.api.providers.base import BaseLLMProvider
from src.api.providers.googleai_provider import GoogleAIProvider
from src.api.providers.openai_provider import OpenAIProvider


def create_provider(provider_type: str) -> BaseLLMProvider:
    provider_type = provider_type.lower()
    if provider_type == "openai":
        return OpenAIProvider()
    if provider_type == "googleai":
        return GoogleAIProvider()
    raise ValueError(f"Unsupported provider type: {provider_type}")
