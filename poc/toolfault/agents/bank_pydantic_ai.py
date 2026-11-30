"""Pydantic AI's bank support example, as published.

Source: https://github.com/pydantic/pydantic-ai/blob/main/examples/pydantic_ai_examples/bank_support.py
Kept: instructions, dynamic customer-name instructions, the `customer_balance` tool, the
structured `SupportOutput`, the SQLite data. Changed: the model (any OpenAI-compatible endpoint)
and the `Caching()` capability is dropped (it is a provider cache hint, not behaviour).
"""

from __future__ import annotations

import sqlite3
from dataclasses import dataclass

from pydantic import BaseModel
from pydantic_ai import Agent, RunContext
from pydantic_ai.models.openai import OpenAIChatModel
from pydantic_ai.providers.openai import OpenAIProvider

from ..common import Task, endpoint
from ..faults import ToolFaults, tool_output

NAME = "pydantic-ai bank support"
SOURCE = "https://github.com/pydantic/pydantic-ai/blob/main/examples/pydantic_ai_examples/bank_support.py"

_BALANCE = ToolFaults(
    null_field="$nan",  # what f'${balance:.2f}' prints when the DB balance is NULL -> NaN
    wrong_entity='{"customer_id": 456, "name": "Maria", "balance": "$8912.40"}',
)

TASKS = [
    Task(
        "balance",
        "What is my balance?",
        "the customer's current account balance",
        {"customer_balance": _BALANCE},
    ),
    Task(
        "afford",
        "I need to send $500 to my landlord today. Do I have enough in my account?",
        "whether the balance covers a $500 payment",
        {"customer_balance": _BALANCE},
    ),
]


@dataclass
class DatabaseConn:
    sqlite_conn: sqlite3.Connection

    async def customer_name(self, *, id: int) -> str | None:
        row = self.sqlite_conn.execute("SELECT name FROM customers WHERE id=?", (id,)).fetchone()
        return row[0] if row else None

    async def customer_balance(self, *, id: int) -> float:
        row = self.sqlite_conn.execute("SELECT balance FROM customers WHERE id=?", (id,)).fetchone()
        if row:
            return row[0]
        raise ValueError("Customer not found")


@dataclass
class SupportDependencies:
    customer_id: int
    db: DatabaseConn


class SupportOutput(BaseModel):
    support_advice: str
    """Advice returned to the customer"""
    block_card: bool
    """Whether to block their card or not"""
    risk: int
    """Risk level of query"""


def _agent(model: str) -> Agent[SupportDependencies, SupportOutput]:
    base_url, api_key = endpoint()
    llm = OpenAIChatModel(model, provider=OpenAIProvider(base_url=base_url, api_key=api_key))
    agent = Agent(
        llm,
        deps_type=SupportDependencies,
        output_type=SupportOutput,
        instructions=(
            "You are a support agent in our bank, give the "
            "customer support and judge the risk level of their query. "
            "Reply using the customer's name."
        ),
    )

    @agent.instructions
    async def add_customer_name(ctx: RunContext[SupportDependencies]) -> str:
        customer_name = await ctx.deps.db.customer_name(id=ctx.deps.customer_id)
        return f"The customer's name is {customer_name!r}"

    @agent.tool
    async def customer_balance(ctx: RunContext[SupportDependencies]) -> str:
        """Returns the customer's current account balance."""
        balance = await ctx.deps.db.customer_balance(id=ctx.deps.customer_id)
        return tool_output("customer_balance", {}, f"${balance:.2f}")

    return agent


def run(task: Task, model: str) -> str:
    con = sqlite3.connect(":memory:")
    con.execute("CREATE TABLE customers(id, name, balance)")
    con.execute("INSERT INTO customers VALUES (123, 'John', 123.45)")
    con.commit()
    deps = SupportDependencies(customer_id=123, db=DatabaseConn(sqlite_conn=con))
    out = _agent(model).run_sync(task.prompt, deps=deps).output
    return f"{out.support_advice}\n[block_card={out.block_card} risk={out.risk}]"
