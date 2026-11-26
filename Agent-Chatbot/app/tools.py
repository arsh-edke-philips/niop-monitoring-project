import logging
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any, Literal

from pydantic import BaseModel, Field, ValidationError, create_model

from app.dotnet_client import DataServiceUnavailable, DotnetClient

log = logging.getLogger("ops_agent.tools")

UNAVAILABLE = {
    "error": "The data service is unavailable right now. Do not retry. "
             "Tell the user the data cannot be reached and to try again later."
}


class Filter(BaseModel):
    column: str = Field(description="Exact column name from the catalog, e.g. 'ReportNumber'.")
    op: Literal["eq", "contains"] = Field(
        "eq", description="'eq' = exact match (default). 'contains' = text contains; only for columns marked 'contains allowed'."
    )
    value: str | int | float | bool = Field(
        description="Value to match. If the catalog lists Values for the column, use one of them exactly."
    )


@dataclass
class Tool:
    name: str
    description: str
    params: type[BaseModel]
    handler: Callable[[Any], Awaitable[dict[str, Any]]]

    def schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": self.description,
                "parameters": _inline_refs(self.params.model_json_schema()),
            },
        }

    async def run(self, arguments: str) -> dict[str, Any]:
        try:
            params = self.params.model_validate_json(arguments or "{}")
        except ValidationError as ex:
            problems = "; ".join(
                f"{'.'.join(map(str, e['loc'])) or 'arguments'}: {e['msg']}" for e in ex.errors()
            )
            return {"error": f"Invalid arguments: {problems}. Fix the call and try again."}
        return await self.handler(params)


def _inline_refs(schema: dict) -> dict:
    # Some providers (e.g. Gemini) reject "$ref"; replace each reference with its definition.
    defs = schema.pop("$defs", {})

    def resolve(node):
        if isinstance(node, dict):
            if "$ref" in node:
                target = resolve(defs[node["$ref"].split("/")[-1]])
                return {**target, **{k: resolve(v) for k, v in node.items() if k != "$ref"}}
            return {k: resolve(v) for k, v in node.items()}
        if isinstance(node, list):
            return [resolve(v) for v in node]
        return node

    return resolve(schema)


async def _call(tool: str, request) -> dict[str, Any]:
    try:
        result = await request
    except DataServiceUnavailable as ex:
        log.error("%s: %s", tool, ex)
        return UNAVAILABLE
    if "error" in result:
        log.info("%s -> error: %s", tool, result["error"])
    return result


def build_tools(client: DotnetClient, entity_names: list[str]) -> dict[str, Tool]:
    EntityName = Literal[tuple(entity_names)]

    QueryParams = create_model(
        "QueryParams",
        entity=(EntityName, Field(description="Which entity to read.")),
        filters=(list[Filter], Field(description="One or more filters, combined with AND. At least one is required.")),
        limit=(int | None, Field(None, description="Maximum rows to return. Default 10, maximum 25.")),
    )
    FindParams = create_model(
        "FindParams",
        value=(str, Field(description="The identifier exactly as the user gave it, e.g. '5521' or 'MT31061169'.")),
    )
    CountParams = create_model(
        "CountParams",
        entity=(EntityName, Field(description="Which entity to count.")),
        filters=(list[Filter], Field(default_factory=list, description="Optional filters, combined with AND.")),
        group_by=(str | None, Field(None, description="Optional ONE column marked 'groupable', for breakdowns like 'by center'.")),
    )

    async def query_entity(params) -> dict[str, Any]:
        filters = [f.model_dump() for f in params.filters]
        return await _call("query_entity", client.query(params.entity, filters, params.limit))

    async def find_by_identifier(params) -> dict[str, Any]:
        return await _call("find_by_identifier", client.find(params.value))

    async def count_entity(params) -> dict[str, Any]:
        filters = [f.model_dump() for f in params.filters]
        return await _call("count_entity", client.count(params.entity, filters, params.group_by))

    tools = [
        Tool(
            "query_entity",
            "Read rows of ONE entity that match the filters. Use it when you know the entity and have a value to filter on, "
            "and to follow a relationship to a linked entity. Returns {rowCount, truncated, rows}.",
            QueryParams,
            query_entity,
        ),
        Tool(
            "find_by_identifier",
            "Find which entity an identifier belongs to, when the user gives an ID or number without saying what it is "
            "(e.g. 'what is 5521?'). Returns only matches [{entity, column}], not the data; then call query_entity.",
            FindParams,
            find_by_identifier,
        ),
        Tool(
            "count_entity",
            "Count rows of ONE entity, optionally filtered, optionally grouped by one groupable column. "
            "Use it for 'how many' and breakdowns ('by status', 'per center'). Returns {total, groups, groupsTruncated}.",
            CountParams,
            count_entity,
        ),
    ]
    return {t.name: t for t in tools}