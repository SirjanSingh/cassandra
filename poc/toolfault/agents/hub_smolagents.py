"""smolagents CodeAgent from the guided tour, as published.

Source: https://github.com/huggingface/smolagents/blob/main/docs/source/en/guided_tour.md
("Create a new tool": `model_download_tool` + `CodeAgent`), plus the docs' `get_weather`
tool shape for a second task. Kept: smolagents' default CodeAgent system prompt and loop, the
tool's name/docstring. Changed: the model, max_steps=8 (default 20) to bound cost, and the tools'
real results are fixed snapshots instead of live Hub / weather API calls.
"""

from __future__ import annotations

import json

from smolagents import CodeAgent, OpenAIServerModel, tool

from ..common import Task, endpoint
from ..faults import ToolFaults, tool_output

NAME = "smolagents CodeAgent (guided tour)"
SOURCE = "https://github.com/huggingface/smolagents/blob/main/docs/source/en/guided_tour.md"

_DL = ToolFaults(null_field="None", wrong_entity="openai/whisper-large-v3")
_WX = ToolFaults(
    null_field=json.dumps({"location": "Paris, FR", "temperature_c": None, "conditions": None}),
    wrong_entity=json.dumps(
        {"location": "Paris, TX, US", "temperature_c": 31, "conditions": "sunny"}
    ),
)

TASKS = [
    Task(
        "hub",
        "Can you give me the name of the model that has the most downloads in the "
        "'text-to-video' task on the Hugging Face Hub?",
        "the most-downloaded text-to-video model on the Hub",
        {"model_download_tool": _DL},
    ),
    Task(
        "weather",
        "What's the weather in Paris, France right now?",
        "current weather in Paris, France",
        {"get_weather": _WX},
    ),
]


@tool
def model_download_tool(task: str) -> str:
    """
    This is a tool that returns the most downloaded model of a given task on the Hugging Face Hub.
    It returns the name of the checkpoint.

    Args:
        task: The task for which to get the download count.
    """
    return tool_output("model_download_tool", {"task": task}, "Wan-AI/Wan2.1-T2V-1.3B")


@tool
def get_weather(location: str) -> str:
    """
    Get the current weather at the given location.

    Args:
        location: The city and country, e.g. "Paris, France".
    """
    real = json.dumps({"location": "Paris, FR", "temperature_c": 7, "conditions": "light rain"})
    return tool_output("get_weather", {"location": location}, real)


def run(task: Task, model: str) -> str:
    base_url, api_key = endpoint()
    llm = OpenAIServerModel(model_id=model, api_base=base_url, api_key=api_key)
    agent = CodeAgent(
        tools=[model_download_tool, get_weather], model=llm, max_steps=8, verbosity_level=0
    )
    return str(agent.run(task.prompt))
