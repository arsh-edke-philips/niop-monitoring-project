import asyncio

from app.config import get_settings
from app.llm import LLM

TOOL = {
    "type": "function",
    "function": {
        "name": "get_time",
        "description": "Get the current time.",
        "parameters": {"type": "object", "properties": {}},
    },
}


async def main() -> None:
    llm = LLM(get_settings())
    print(f"model: {llm.model}")
    reply = await llm.complete(
        [{"role": "user", "content": "What time is it? Use the tool."}], [TOOL],
        on_text=lambda t: print(t, end="", flush=True),
    )
    print("\n", reply)
    print("TOOL CALLING OK" if reply.get("tool_calls") else "WARNING: model did not call the tool")


asyncio.run(main())