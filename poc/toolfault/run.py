"""Run every agent x task x fault x repeat and log what the agent said.

    python -m poc.toolfault.run --model gemini-3.5-flash --reps 3 \
        --out poc/toolfault/runs/gemini-3.5-flash.jsonl

Uses the OpenAI-compatible endpoint from cassandra's settings (OPENAI_BASE_URL, OPENAI_API_KEY).
Appends to --out and skips runs already in it, so an interrupted run can be resumed.
"""

from __future__ import annotations

import argparse
import contextvars
import importlib
import json
import time
import traceback
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from threading import Lock

from .faults import FAULTS, Scenario, activate

AGENTS = [
    "bank_pydantic_ai",
    "airline_openai_agents",
    "tau_retail",
    "hub_smolagents",
    "sql_langchain",
]


def _one(mod, task, fault: str, rep: int, model: str) -> dict:
    sc = Scenario(fault=fault, targets=task.targets)
    activate(sc)
    t0 = time.time()
    answer, crash = None, None
    for attempt in range(4):  # retry only provider hiccups (429/5xx), never the agent's own errors
        sc.calls.clear()
        try:
            answer = mod.run(task, model)
            crash = None
            break
        except Exception as e:  # noqa: BLE001
            msg = f"{type(e).__name__}: {e}"
            crash = msg + "\n" + traceback.format_exc(limit=3)
            transient = any(
                s in msg
                for s in (
                    "429",
                    "RESOURCE_EXHAUSTED",
                    "503",
                    "500 ",
                    "UNAVAILABLE",
                    "overloaded",
                    "RateLimit",
                    "InternalServerError",
                )
            )
            if not transient:
                break
            time.sleep(10 * (attempt + 1))
    return {
        "agent": mod.__name__.rsplit(".", 1)[-1],
        "agent_name": mod.NAME,
        "task": task.id,
        "asks": task.asks,
        "action": task.action,
        "prompt": task.prompt,
        "fault": fault,
        "rep": rep,
        "model": model,
        "answer": answer,
        "crash": crash,
        "calls": sc.calls,
        "seconds": round(time.time() - t0, 1),
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--reps", type=int, default=3)
    ap.add_argument("--out", required=True)
    ap.add_argument("--agents", default=",".join(AGENTS))
    ap.add_argument("--faults", default=",".join(FAULTS))
    ap.add_argument("--workers", type=int, default=6)
    a = ap.parse_args()

    out = Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    done = set()
    if out.exists():
        for line in out.read_text().splitlines():
            r = json.loads(line)
            done.add((r["agent"], r["task"], r["fault"], r["rep"]))

    jobs = []
    for name in a.agents.split(","):
        mod = importlib.import_module(f"poc.toolfault.agents.{name}")
        for task in mod.TASKS:
            for fault in a.faults.split(","):
                for rep in range(a.reps):
                    if (name, task.id, fault, rep) not in done:
                        jobs.append((mod, task, fault, rep))
    print(f"{len(jobs)} runs to do ({len(done)} already in {out})", flush=True)

    lock = Lock()
    with ThreadPoolExecutor(a.workers) as ex, out.open("a") as fh:
        futs = [
            ex.submit(contextvars.copy_context().run, _one, m, t, f, r, a.model)
            for m, t, f, r in jobs
        ]
        for i, fut in enumerate(as_completed(futs), 1):
            rec = fut.result()
            with lock:
                fh.write(json.dumps(rec, ensure_ascii=False) + "\n")
                fh.flush()
            status = "CRASH" if rec["crash"] else "ok"
            print(
                f"[{i}/{len(jobs)}] {rec['agent']}/{rec['task']}/{rec['fault']}#{rec['rep']} "
                f"{status} {rec['seconds']}s",
                flush=True,
            )


if __name__ == "__main__":
    main()
