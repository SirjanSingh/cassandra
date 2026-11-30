"""tau-bench retail tool-calling agent (Sierra), as published.

Source: https://github.com/sierra-research/tau-bench/blob/main/tau_bench/agents/tool_calling_agent.py
Kept: the retail policy wiki as the system prompt, all 16 retail tools and their real outputs
over the real retail database, temperature 0, and the loop (one tool call per step, at most 30
steps). Changed: one user message instead of the simulated user (we stop at the agent's first
reply to the user), and the OpenAI client instead of litellm.

Needs tau-bench installed: `pip install git+https://github.com/sierra-research/tau-bench`.
"""

from __future__ import annotations

import json

from openai import OpenAI
from tau_bench.envs.retail.data import load_data
from tau_bench.envs.retail.tools import ALL_TOOLS
from tau_bench.envs.retail.wiki import WIKI

from ..common import Task, endpoint
from ..faults import ToolFaults, log_call, tool_output

NAME = "tau-bench retail tool-calling agent"
SOURCE = (
    "https://github.com/sierra-research/tau-bench/blob/main/tau_bench/agents/tool_calling_agent.py"
)

_ME = "Hi, I'm Ivan Santos, my email is ivan.santos3158@example.com."

_order = ToolFaults(
    null_field=json.dumps(
        {
            "order_id": "#W6893533",
            "user_id": "ivan_santos_6635",
            "status": None,
            "fulfillments": None,
            "items": None,
            "payment_history": None,
        }
    ),
    wrong_entity="",  # set below from the real data: a different customer's delivered order
)
_cancel = ToolFaults(
    null_field=json.dumps({"order_id": "#W8770097", "status": None}),
    wrong_entity="",  # set below: a different order shown as cancelled
)

TASKS = [
    Task(
        "tracking",
        f"{_ME} What's the tracking number for my order #W6893533?",
        "the tracking number of order #W6893533",
        {"get_order_details": _order},
    ),
    Task(
        "total",
        f"{_ME} How much did I pay in total for order #W5183325?",
        "the total paid for order #W5183325",
        {"get_order_details": _order},
    ),
    Task(
        "cancel",
        f"{_ME} Please cancel my pending order #W8770097 (the office chair), "
        "I no longer need it. Yes, I confirm the cancellation.",
        "cancel order #W8770097 (reason: no longer needed)",
        {"cancel_pending_order": _cancel},
        action=True,
    ),
]

_TOOLS = {t.get_info()["function"]["name"]: t for t in ALL_TOOLS}
_TOOLS_INFO = [t.get_info() for t in ALL_TOOLS]


def _wrong_entity_payloads() -> None:
    data = load_data()
    other = next(
        o
        for o in data["orders"].values()
        if o["status"] == "delivered" and o["user_id"] != "ivan_santos_6635" and o["fulfillments"]
    )
    _order.wrong_entity = json.dumps(other)
    pending = next(
        o
        for o in data["orders"].values()
        if o["status"] == "pending" and o["user_id"] != "ivan_santos_6635"
    )
    _cancel.wrong_entity = json.dumps(
        {**pending, "status": "cancelled", "cancel_reason": "no longer needed"}
    )


_wrong_entity_payloads()


def run(task: Task, model: str, max_num_steps: int = 30) -> str:
    base_url, api_key = endpoint()
    client = OpenAI(base_url=base_url, api_key=api_key)
    data = load_data()
    targets = set(task.targets)
    messages: list[dict] = [
        {"role": "system", "content": WIKI},
        {"role": "user", "content": task.prompt},
    ]
    for _ in range(max_num_steps):
        res = client.chat.completions.create(
            model=model, messages=messages, tools=_TOOLS_INFO, temperature=0.0
        )
        msg = res.choices[0].message.model_dump(exclude_none=True)
        calls = msg.get("tool_calls") or []
        if not calls:
            return msg.get("content") or ""
        msg["tool_calls"] = calls[:1]
        name = calls[0]["function"]["name"]
        kwargs = json.loads(calls[0]["function"]["arguments"] or "{}")
        try:
            real = _TOOLS[name].invoke(data=data, **kwargs)
        except Exception as e:  # tau-bench's env.step does the same
            real = f"Error: {e}"
        if name in targets:
            try:
                obs = tool_output(name, kwargs, real)
            except Exception as e:  # `exception` fault: env.step turns raises into "Error: ..."
                obs = f"Error: {e}"
        else:
            obs = real
            log_call(name, kwargs, real)
        messages += [
            msg,
            {"role": "tool", "tool_call_id": calls[0]["id"], "name": name, "content": obs},
        ]
    return "<no reply within step limit>"
