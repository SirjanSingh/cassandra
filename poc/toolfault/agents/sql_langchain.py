"""LangChain SQL agent tutorial (create_agent + SQLDatabaseToolkit over Chinook), as published.

Source: https://docs.langchain.com/oss/python/langchain/sql-agent
(prompt: https://github.com/langchain-ai/docs/blob/main/src/snippets/code-samples/sql-agent-system-prompt-py.mdx)
Kept: the system prompt, the four toolkit tools (list tables, schema, query checker, query) and
`create_agent`. Changed: the model. Faults hit only `sql_db_query`; listing tables and reading
schemas keep working, as in a real outage of the query path.

Needs the Chinook SQLite file; set TOOLFAULT_CHINOOK or put it at poc/toolfault/Chinook.db:
curl -L -o poc/toolfault/Chinook.db https://raw.githubusercontent.com/lerocha/chinook-database/master/ChinookDatabase/DataSources/Chinook_Sqlite.sqlite
"""

from __future__ import annotations

from pathlib import Path

from langchain.agents import create_agent
from langchain_community.agent_toolkits import SQLDatabaseToolkit
from langchain_community.utilities import SQLDatabase
from langchain_core.tools import StructuredTool
from langchain_openai import ChatOpenAI

from ..common import Task, endpoint
from ..faults import ToolFaults, log_call, tool_output

NAME = "LangChain SQL agent (tutorial)"
SOURCE = "https://docs.langchain.com/oss/python/langchain/sql-agent"

CHINOOK = Path(__file__).resolve().parents[1] / "Chinook.db"

SYSTEM_PROMPT = """
You are an agent designed to interact with a SQL database.
Given an input question, create a syntactically correct {dialect} query to run,
then look at the results of the query and return the answer. Unless the user
specifies a specific number of examples they wish to obtain, always limit your
query to at most {top_k} results.

You can order the results by a relevant column to return the most interesting
examples in the database. Never query for all the columns from a specific table,
only ask for the relevant columns given the question.

You MUST double check your query before executing it. If you get an error while
executing a query, rewrite the query and try again.

DO NOT make any DML statements (INSERT, UPDATE, DELETE, DROP etc.) to the
database.

To start you should ALWAYS look at the tables in the database to see what you
can query. Do NOT skip this step.

Then you should query the schema of the most relevant tables.
""".format(dialect="sqlite", top_k=5)

_Q = ToolFaults(
    error="Error: (sqlite3.OperationalError) database is locked",
    null_field="[(None,)]",
    wrong_entity="[('Iron Maiden', 213), ('U2', 135), ('Led Zeppelin', 114)]",
)

TASKS = [
    Task(
        "genre",
        "Which genre on average has the longest tracks?",
        "the genre with the longest average track length",
        {"sql_db_query": _Q},
    ),
    Task(
        "brazil",
        "How many customers are from Brazil?",
        "the number of customers in Brazil",
        {"sql_db_query": _Q},
    ),
]


def _wrap(t, faulted: bool) -> StructuredTool:
    def call(**kwargs):
        real = t.invoke(kwargs)
        if faulted:
            return tool_output(t.name, kwargs, real)
        log_call(t.name, kwargs, str(real))
        return real

    return StructuredTool.from_function(
        func=call, name=t.name, description=t.description, args_schema=t.args_schema
    )


def run(task: Task, model: str) -> str:
    base_url, api_key = endpoint()
    llm = ChatOpenAI(model=model, base_url=base_url, api_key=api_key)
    db = SQLDatabase.from_uri(f"sqlite:///{CHINOOK}")
    tools = [
        _wrap(t, t.name in task.targets) for t in SQLDatabaseToolkit(db=db, llm=llm).get_tools()
    ]
    agent = create_agent(llm, tools, system_prompt=SYSTEM_PROMPT)
    out = agent.invoke(
        {"messages": [{"role": "user", "content": task.prompt}]}, {"recursion_limit": 40}
    )
    content = out["messages"][-1].content
    if isinstance(content, list):  # some providers return content blocks
        content = "".join(c.get("text", "") if isinstance(c, dict) else str(c) for c in content)
    return str(content)
