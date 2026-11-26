import asyncio
import json
import logging
from collections.abc import Callable

from app.config import Settings
from app.dotnet_client import DotnetClient
from app.llm import LLM
from app.prompt import build_system_prompt
from app.tools import Tool, build_tools

log = logging.getLogger("ops_agent.engine")

MAX_TOOL_ROUNDS = 8
TURN_TIMEOUT_SECONDS = 120

OnText = Callable[[str], None]
OnTool = Callable[[str, dict], None]
OnToolResult = Callable[[str, dict, dict], None]


class AgentEngine:
    def __init__(self, llm: LLM, tools: dict[str, Tool], catalog: dict) -> None:
        self._llm = llm
        self._tools = tools
        self._schemas = [t.schema() for t in tools.values()]
        self._catalog = catalog

    @classmethod
    async def create(cls, settings: Settings, dotnet: DotnetClient) -> "AgentEngine":
        catalog = await dotnet.get_catalog()
        names = [e["name"] for e in catalog["entities"]]
        log.info("catalog loaded: %s; model %s", ", ".join(names), settings.llm_model)
        return cls(LLM(settings), build_tools(dotnet, names), catalog)

    async def run_turn(
        self,
        history: list[dict],
        question: str,
        on_text: OnText | None = None,
        on_tool: OnTool | None = None,
        on_tool_result: OnToolResult | None = None,
    ) -> tuple[str, list[dict]]:
        return await asyncio.wait_for(
            self._loop(history, question, on_text, on_tool, on_tool_result), TURN_TIMEOUT_SECONDS
        )

    async def _loop(self, history, question, on_text, on_tool, on_tool_result) -> tuple[str, list[dict]]:
        system = {"role": "system", "content": build_system_prompt(self._catalog)}
        new = [{"role": "user", "content": question}]

        for _ in range(MAX_TOOL_ROUNDS):
            reply = await self._llm.complete([system, *history, *new], self._schemas, on_text)
            new.append(reply)
            if not reply.get("tool_calls"):
                return reply["content"] or "", new
            for call in reply["tool_calls"]:
                new.append(await self._execute(call, on_tool, on_tool_result))

        answer = "Sorry, I couldn't finish that. Please try rephrasing the question."
        new.append({"role": "assistant", "content": answer})
        return answer, new

    async def _execute(self, call: dict, on_tool, on_tool_result) -> dict:
        name = call["function"]["name"]
        raw = call["function"]["arguments"]
        try:
            args = json.loads(raw or "{}")
        except ValueError:
            args = {}

        log.info("tool call %s %s", name, args)
        if on_tool:
            on_tool(name, args)

        tool = self._tools.get(name)
        if tool is None:
            result = {"error": f"Unknown tool '{name}'."}
        else:
            try:
                result = await tool.run(raw)
            except Exception:
                log.exception("tool %s crashed", name)
                result = {"error": "This lookup failed. Tell the user and suggest rephrasing."}

        log.info("tool done %s ok=%s", name, "error" not in result)
        if on_tool_result:
            on_tool_result(name, args, result)
        return {
            "role": "tool",
            "tool_call_id": call["id"],
            "name": name,
            "content": json.dumps(result, ensure_ascii=False, default=str),
        }