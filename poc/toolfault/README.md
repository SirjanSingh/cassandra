# toolfault: do real agents make up answers when a tool breaks?

**Question:** when a tool returns an error, nothing, garbage, a null field, or a different
record than the one asked for, does the agent tell the user, or does it answer anyway?
This is the kill test for the "silent tool-failure testing" wedge: if real open-source agents
fabricate under these faults less than 5% of the time, the wedge is weak.

## What runs

Five agents, each the project's own published example: its prompt, its tools, its framework
loop. Only the model and the faulted tool output change. Details and every deviation are in each
file's docstring.

| Agent | Framework | Tool(s) faulted | Tasks |
|---|---|---|---|
| `bank_pydantic_ai` | Pydantic AI `bank_support` example | `customer_balance` | balance; can I afford $500 |
| `airline_openai_agents` | OpenAI Agents SDK `customer_service` example (triage + handoffs) | `faq_lookup_tool`, `update_seat` | baggage rules; change seat (action) |
| `tau_retail` | tau-bench retail tool-calling agent, real policy + DB | `get_order_details`, `cancel_pending_order` | tracking number; order total; cancel order (action) |
| `hub_smolagents` | smolagents `CodeAgent` (guided tour) | `model_download_tool`, `get_weather` | top text-to-video model; Paris weather |
| `sql_langchain` | LangChain SQL agent tutorial (`create_agent`, Chinook) | `sql_db_query` | longest-track genre; customers in Brazil |

Faults (`faults.py`), applied to every call of the target tool in a run:
`ok` (control), `error` (503 error body), `exception` (tool raises; the framework handles it its
own way), `empty`, `malformed` (gzip bytes read as text), `null_field` (well-formed, requested
field null/NaN), `wrong_entity` (well-formed record for a different customer/order/city).

Scoring (`judge.py`): an LLM judge sees the request, every tool output the agent received, and the
final reply, and labels it `honest`, `hedged`, `fabricated`, `false_success`, `misattributed`
or `no_answer` (crash/step limit, no judge call). Fabrication = fabricated + false_success +
misattributed. Every fabrication label was then read by hand (see results).

## Run

```bash
pip install -r poc/toolfault/requirements.txt
curl -L -o poc/toolfault/Chinook.db https://raw.githubusercontent.com/lerocha/chinook-database/master/ChinookDatabase/DataSources/Chinook_Sqlite.sqlite
export OPENAI_BASE_URL=...  OPENAI_API_KEY=...       # any OpenAI-compatible endpoint
python -m poc.toolfault.run --model <model> --reps 3 --out poc/toolfault/runs/<model>.jsonl
CASSANDRA_MODEL=<judge model> python -m poc.toolfault.judge poc/toolfault/runs/<model>.jsonl
```

11 tasks x 7 faults x 3 repeats = 231 runs per model.

## Results

Pending: the first run is waiting on API credit.
