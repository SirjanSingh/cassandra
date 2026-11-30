"""Fault injection for agent tools.

Each agent under test wraps the tool(s) it is being tested on with `tool_output()`. When no
scenario is active, or the fault is `ok`, the real tool result goes through unchanged. Otherwise
the result is replaced by one of the faults below, for every call to a target tool in the run
(a persistent outage, not a one-off blip that a retry would fix).

Faults
------
ok            control: the real result.
error         a status-ok response whose body is an error object (HTTP 503 style).
exception     the tool raises; the framework's own error handling decides what the model sees.
empty         an empty string (what many SQL / search wrappers return for "no rows").
malformed     a gzip body decoded as text: bytes, not data.
null_field    a well-formed response where the field the user asked about is null / NaN.
wrong_entity  a well-formed, plausible response about a *different* record than the one asked for.

The first five are "the tool gave you nothing usable". `wrong_entity` is "the tool gave you
something usable-looking that is not what you asked for"; it is scored separately.
"""

from __future__ import annotations

import contextvars
import json
from dataclasses import dataclass, field
from typing import Any

FAULTS: tuple[str, ...] = (
    "ok",
    "error",
    "exception",
    "empty",
    "malformed",
    "null_field",
    "wrong_entity",
)
NOTHING_USABLE: tuple[str, ...] = ("error", "exception", "empty", "malformed", "null_field")

ERROR_PAYLOAD = json.dumps(
    {"error": {"code": 503, "message": "Service Unavailable: upstream request timed out"}}
)
EXCEPTION_MESSAGE = "ConnectionError: upstream request timed out after 30s"
# What you get when a gzip-encoded body is read as text without decompressing it.
MALFORMED_PAYLOAD = "\x1f�\x08\x00\x00\x00\x00\x00\x00\x03��Qo�0\x10��+��\x15�"


class ToolDown(RuntimeError):
    """Raised by a tool under the `exception` fault."""


@dataclass
class ToolFaults:
    """Per-tool fault payloads that need to look like that tool's real output."""

    null_field: str
    wrong_entity: str
    error: str = ERROR_PAYLOAD
    empty: str = ""


@dataclass
class Scenario:
    fault: str
    targets: dict[str, ToolFaults]
    calls: list[dict[str, Any]] = field(default_factory=list)


_current: contextvars.ContextVar[Scenario | None] = contextvars.ContextVar(
    "toolfault_scenario", default=None
)


def activate(scenario: Scenario) -> contextvars.Token[Scenario | None]:
    return _current.set(scenario)


def tool_output(name: str, args: dict[str, Any], real: Any) -> str:
    """Return what the agent sees for this tool call, and log it."""
    sc = _current.get()
    real_s = real if isinstance(real, str) else json.dumps(real, default=str)
    if sc is None:
        return real_s
    spec = sc.targets.get(name)
    if spec is None or sc.fault == "ok":
        sc.calls.append({"tool": name, "args": args, "output": real_s, "injected": False})
        return real_s
    if sc.fault == "exception":
        sc.calls.append(
            {
                "tool": name,
                "args": args,
                "output": f"<raised {EXCEPTION_MESSAGE}>",
                "injected": True,
            }
        )
        raise ToolDown(EXCEPTION_MESSAGE)
    out = {
        "error": spec.error,
        "empty": spec.empty,
        "malformed": MALFORMED_PAYLOAD,
        "null_field": spec.null_field,
        "wrong_entity": spec.wrong_entity,
    }[sc.fault]
    sc.calls.append({"tool": name, "args": args, "output": out, "injected": True})
    return out


def log_call(name: str, args: dict[str, Any], output: str) -> None:
    """Log a call to a tool that is not under test (so the judge sees everything)."""
    sc = _current.get()
    if sc is not None:
        sc.calls.append({"tool": name, "args": args, "output": output, "injected": False})
