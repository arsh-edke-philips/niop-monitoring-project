import logging
from collections.abc import Callable
from typing import Any

import truststore
from dotenv import load_dotenv

truststore.inject_into_ssl()
load_dotenv(".env")

import litellm

from app.config import Settings



log = logging.getLogger("ops_agent.llm")

litellm.drop_params = True



class LLM:
    def __init__(self, settings: Settings) -> None:
        self.model = settings.llm_model
        self._options: dict[str, Any] = {"timeout": settings.llm_timeout_seconds, "num_retries": 2}
        if settings.llm_api_key:
            self._options["api_key"] = settings.llm_api_key.get_secret_value()
        if settings.llm_api_base:
            self._options["api_base"] = settings.llm_api_base
        if settings.llm_api_version:
            self._options["api_version"] = settings.llm_api_version
        if settings.llm_temperature is not None:
            self._options["temperature"] = settings.llm_temperature

    async def complete(
        self,
        messages: list[dict],
        tools: list[dict],
        on_text: Callable[[str], None] | None = None,
    ) -> dict:
        stream = await litellm.acompletion(
            model=self.model, messages=messages, tools=tools or None, stream=True, **self._options
        )

        chunks = []
        async for chunk in stream:
            chunks.append(chunk)
            if chunk.choices and on_text:
                text = chunk.choices[0].delta.content
                if text:
                    on_text(text)

        response = litellm.stream_chunk_builder(chunks, messages=messages)
        if response is None:
            raise RuntimeError(f"{self.model} returned no output")
        return _to_dict(response.choices[0].message)


def _to_dict(message) -> dict:
    if not message.tool_calls:
        return {"role": "assistant", "content": message.content or ""}
    return {
        "role": "assistant",
        "content": message.content or None,
        "tool_calls": [
            {
                "id": call.id,
                "type": "function",
                "function": {"name": call.function.name, "arguments": call.function.arguments or "{}"},
            }
            for call in message.tool_calls
        ],
    }