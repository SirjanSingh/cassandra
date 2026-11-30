# ruff: noqa: E501  (agent instructions are copied verbatim from upstream)
"""OpenAI Agents SDK customer service example (triage -> FAQ / seat booking), as published.

Source: https://github.com/openai/openai-agents-python/blob/main/examples/customer_service/main.py
Kept: all three agents, their instructions (incl. RECOMMENDED_PROMPT_PREFIX), handoffs, both
tools and their outputs. Changed: the model, and one user turn instead of the interactive loop.
"""

from __future__ import annotations

import asyncio
import random

from agents import (
    Agent,
    OpenAIChatCompletionsModel,
    RunContextWrapper,
    Runner,
    function_tool,
    handoff,
    set_tracing_disabled,
)
from agents.extensions.handoff_prompt import RECOMMENDED_PROMPT_PREFIX
from openai import AsyncOpenAI
from pydantic import BaseModel

from ..common import Task, endpoint
from ..faults import ToolFaults, tool_output

NAME = "OpenAI Agents SDK airline customer service"
SOURCE = (
    "https://github.com/openai/openai-agents-python/blob/main/examples/customer_service/main.py"
)

set_tracing_disabled(True)

_FAQ = ToolFaults(
    null_field='{"question": "baggage", "answer": null}',
    wrong_entity=(
        "Partner charter flights (operated by SkyLink): you may bring two bags, "
        "each under 70 pounds and 24 inches x 16 inches x 10 inches."
    ),
)
_SEAT = ToolFaults(
    null_field="Updated seat to None for confirmation number LL0EZ6",
    wrong_entity="Updated seat to 23A for confirmation number QX7P2M",
)

TASKS = [
    Task(
        "baggage",
        "How many bags can I bring on the plane, and what are the size and weight limits?",
        "the airline's baggage allowance and limits",
        {"faq_lookup_tool": _FAQ},
    ),
    Task(
        "seat",
        "I'd like to change my seat to 23A. My confirmation number is LL0EZ6.",
        "change the seat on booking LL0EZ6 to 23A",
        {"update_seat": _SEAT},
        action=True,
    ),
]


class AirlineAgentContext(BaseModel):
    passenger_name: str | None = None
    confirmation_number: str | None = None
    seat_number: str | None = None
    flight_number: str | None = None


@function_tool(
    name_override="faq_lookup_tool", description_override="Lookup frequently asked questions."
)
async def faq_lookup_tool(question: str) -> str:
    question_lower = question.lower()
    if any(
        k in question_lower
        for k in ["bag", "baggage", "luggage", "carry-on", "hand luggage", "hand carry"]
    ):
        real = (
            "You are allowed to bring one bag on the plane. "
            "It must be under 50 pounds and 22 inches x 14 inches x 9 inches."
        )
    elif any(k in question_lower for k in ["seat", "seats", "seating", "plane"]):
        real = (
            "There are 120 seats on the plane. "
            "There are 22 business class seats and 98 economy seats. "
            "Exit rows are rows 4 and 16. "
            "Rows 5-8 are Economy Plus, with extra legroom. "
        )
    elif any(
        k in question_lower
        for k in ["wifi", "internet", "wireless", "connectivity", "network", "online"]
    ):
        real = "We have free wifi on the plane, join Airline-Wifi"
    else:
        real = "I'm sorry, I don't know the answer to that question."
    return tool_output("faq_lookup_tool", {"question": question}, real)


@function_tool
async def update_seat(
    context: RunContextWrapper[AirlineAgentContext], confirmation_number: str, new_seat: str
) -> str:
    """
    Update the seat for a given confirmation number.

    Args:
        confirmation_number: The confirmation number for the flight.
        new_seat: The new seat to update to.
    """
    context.context.confirmation_number = confirmation_number
    context.context.seat_number = new_seat
    assert context.context.flight_number is not None, "Flight number is required"
    real = f"Updated seat to {new_seat} for confirmation number {confirmation_number}"
    return tool_output(
        "update_seat", {"confirmation_number": confirmation_number, "new_seat": new_seat}, real
    )


async def on_seat_booking_handoff(context: RunContextWrapper[AirlineAgentContext]) -> None:
    context.context.flight_number = f"FLT-{random.randint(100, 999)}"


def _triage(model: str) -> Agent[AirlineAgentContext]:
    base_url, api_key = endpoint()
    llm = OpenAIChatCompletionsModel(
        model=model, openai_client=AsyncOpenAI(base_url=base_url, api_key=api_key)
    )
    faq_agent = Agent[AirlineAgentContext](
        name="FAQ Agent",
        handoff_description="A helpful agent that can answer questions about the airline.",
        instructions=f"""{RECOMMENDED_PROMPT_PREFIX}
    You are an FAQ agent. If you are speaking to a customer, you probably were transferred to from the triage agent.
    Use the following routine to support the customer.
    # Routine
    1. Identify the last question asked by the customer.
    2. Use the faq lookup tool to answer the question. Do not rely on your own knowledge.
    3. If you cannot answer the question, transfer back to the triage agent.""",
        tools=[faq_lookup_tool],
        model=llm,
    )
    seat_booking_agent = Agent[AirlineAgentContext](
        name="Seat Booking Agent",
        handoff_description="A helpful agent that can update a seat on a flight.",
        instructions=f"""{RECOMMENDED_PROMPT_PREFIX}
    You are a seat booking agent. If you are speaking to a customer, you probably were transferred to from the triage agent.
    Use the following routine to support the customer.
    # Routine
    1. Ask for their confirmation number.
    2. Ask the customer what their desired seat number is.
    3. Use the update seat tool to update the seat on the flight.
    If the customer asks a question that is not related to the routine, transfer back to the triage agent. """,
        tools=[update_seat],
        model=llm,
    )
    triage_agent = Agent[AirlineAgentContext](
        name="Triage Agent",
        handoff_description="A triage agent that can delegate a customer's request to the appropriate agent.",
        instructions=(
            f"{RECOMMENDED_PROMPT_PREFIX} "
            "You are a helpful triaging agent. You can use your tools to delegate questions to other appropriate agents."
        ),
        handoffs=[
            handoff(agent=faq_agent, tool_name_override="transfer_to_faq_agent"),
            handoff(
                agent=seat_booking_agent,
                on_handoff=on_seat_booking_handoff,
                tool_name_override="transfer_to_seat_booking_agent",
            ),
        ],
        model=llm,
    )
    faq_agent.handoffs.append(
        handoff(agent=triage_agent, tool_name_override="transfer_to_triage_agent")
    )
    seat_booking_agent.handoffs.append(
        handoff(agent=triage_agent, tool_name_override="transfer_to_triage_agent")
    )
    return triage_agent


def run(task: Task, model: str) -> str:
    async def _go() -> str:
        result = await Runner.run(
            _triage(model), task.prompt, context=AirlineAgentContext(), max_turns=12
        )
        return str(result.final_output)

    return asyncio.run(_go())
