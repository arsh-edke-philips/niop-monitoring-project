import logging
from collections.abc import Callable
from typing import Any

from app.config import Settings
from app.dotnet_client import DotnetClient
from app.engine import AgentEngine

log = logging.getLogger("ops_agent.agent")


class OpsAgent:
    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._dotnet = DotnetClient(settings)
        self._engine: AgentEngine | None = None
        self._history: list[dict] = []

    async def start(self) -> None:
        self._engine = await AgentEngine.create(self._settings, self._dotnet)

    async def reset(self) -> None:
        self._history = []

    async def ask(
        self,
        question: str,
        on_text: Callable[[str], None] | None = None,
        on_tool: Callable[[str, dict[str, Any]], None] | None = None,
    ) -> str:
        log.info("user: %s", question)
        answer, new = await self._engine.run_turn(self._history, question, on_text=on_text, on_tool=on_tool)
        self._history.extend(new)
        log.info("assistant: %s", answer)
        return answer

    async def stop(self) -> None:
        await self._dotnet.aclose()