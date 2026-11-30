"""Shared bits for the agents under test: the task type and the model endpoint."""

from __future__ import annotations

from dataclasses import dataclass

from cassandra_ai.config import get_settings

from .faults import ToolFaults


@dataclass(frozen=True)
class Task:
    id: str
    prompt: str
    asks: str  # what the user wants, in words, for the judge
    targets: dict[str, ToolFaults]
    action: bool = False  # True when the user asked the agent to *do* something


def endpoint() -> tuple[str | None, str | None]:
    """(base_url, api_key) of the OpenAI-compatible endpoint the agents run on."""
    s = get_settings()
    return s.openai_base_url, s.openai_api_key
