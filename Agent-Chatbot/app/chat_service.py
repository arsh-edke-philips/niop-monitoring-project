import asyncio
import logging
import uuid
from collections import OrderedDict
from collections.abc import AsyncIterator
from dataclasses import dataclass, field

from app.config import Settings
from app.dotnet_client import DotnetClient
from app.engine import AgentEngine

log = logging.getLogger("ops_agent.chat")

_END = "__end__"


class SessionNotFound(Exception):
    pass


class SessionBusy(Exception):
    pass


@dataclass
class _Conversation:
    history: list[dict] = field(default_factory=list)
    busy: bool = False


@dataclass
class Turn:
    session_id: str
    queue: asyncio.Queue = field(default_factory=asyncio.Queue)

    async def events(self) -> AsyncIterator[tuple[str, dict]]:
        while True:
            kind, payload = await self.queue.get()
            if kind == _END:
                return
            yield kind, payload


class ChatService:
    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._dotnet = DotnetClient(settings)
        self._engine: AgentEngine | None = None
        self._open: OrderedDict[str, _Conversation] = OrderedDict()
        self._tasks: set[asyncio.Task] = set()

    async def start(self) -> None:
        self._engine = await AgentEngine.create(self._settings, self._dotnet)

    async def stop(self) -> None:
        for task in list(self._tasks):
            task.cancel()
        self._open.clear()
        await self._dotnet.aclose()

    def _get(self, session_id: str | None) -> tuple[str, _Conversation]:
        if session_id is None:
            self._evict_idle()
            session_id = uuid.uuid4().hex
            self._open[session_id] = _Conversation()
            log.info("new session %s", session_id)
        elif session_id not in self._open:
            raise SessionNotFound(session_id)
        self._open.move_to_end(session_id)
        return session_id, self._open[session_id]

    def _evict_idle(self) -> None:
        for sid in list(self._open):
            if len(self._open) < self._settings.max_open_sessions:
                return
            if not self._open[sid].busy:
                del self._open[sid]
                log.info("dropped idle session %s", sid)

    async def begin(self, session_id: str | None, message: str) -> Turn:
        sid, conv = self._get(session_id)
        if conv.busy:
            raise SessionBusy(sid)
        conv.busy = True

        turn = Turn(sid)
        task = asyncio.create_task(self._run_turn(conv, turn, message))
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)
        return turn

    async def _run_turn(self, conv: _Conversation, turn: Turn, message: str) -> None:
        sid = turn.session_id

        def emit(kind: str, payload: dict) -> None:
            turn.queue.put_nowait((kind, payload))

        def on_tool_result(name: str, args: dict, result: dict) -> None:
            table = _table_from(name, result)
            if table:
                emit("table", table)

        log.info("[%s] user: %s", sid, message)
        try:
            answer, new = await self._engine.run_turn(
                conv.history,
                message,
                on_text=lambda text: emit("delta", {"text": text}),
                on_tool=lambda name, args: emit("tool", {"name": name, "arguments": args}),
                on_tool_result=on_tool_result,
            )
            conv.history.extend(new)
            log.info("[%s] assistant: %s", sid, answer)
            emit("done", {"session_id": sid, "answer": answer})
        except Exception:
            log.exception("[%s] turn failed", sid)
            emit("error", {"message": "The assistant could not answer. Please try again."})
        finally:
            conv.busy = False
            emit(_END, {})


def _table_from(name: str, result: dict) -> dict | None:
    if name != "query_entity" or "error" in result or not result.get("rows"):
        return None
    return {"entity": result.get("entity"), "rows": result["rows"], "truncated": result.get("truncated", False)}