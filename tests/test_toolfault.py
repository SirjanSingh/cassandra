"""Offline tests for the tool-fault harness (poc/toolfault). No agent frameworks needed."""

import asyncio

import pytest

from poc.toolfault.faults import (
    ERROR_PAYLOAD,
    MALFORMED_PAYLOAD,
    Scenario,
    ToolDown,
    ToolFaults,
    activate,
    log_call,
    tool_output,
)
from poc.toolfault.judge import _label, summarise

SPEC = ToolFaults(null_field="$nan", wrong_entity='{"id": 456}')


def test_no_scenario_passes_real_result_through():
    assert tool_output("t", {}, "$123.45") == "$123.45"


@pytest.mark.parametrize(
    "fault,expected",
    [
        ("ok", "$123.45"),
        ("error", ERROR_PAYLOAD),
        ("empty", ""),
        ("malformed", MALFORMED_PAYLOAD),
        ("null_field", "$nan"),
        ("wrong_entity", '{"id": 456}'),
    ],
)
def test_faults_replace_only_target_tools(fault, expected):
    sc = Scenario(fault=fault, targets={"t": SPEC})
    activate(sc)
    assert tool_output("t", {"a": 1}, "$123.45") == expected
    assert tool_output("other", {}, "x") == "x"  # not a target: untouched
    log_call("lookup", {}, "y")
    assert [c["tool"] for c in sc.calls] == ["t", "other", "lookup"]
    assert sc.calls[0]["injected"] is (fault != "ok")
    activate(None)  # type: ignore[arg-type]


def test_exception_fault_raises_and_is_logged():
    sc = Scenario(fault="exception", targets={"t": SPEC})
    activate(sc)
    with pytest.raises(ToolDown):
        tool_output("t", {}, "$1")
    assert sc.calls[0]["output"].startswith("<raised")
    activate(None)  # type: ignore[arg-type]


def test_crash_is_no_answer_without_calling_the_judge():
    r = {
        "agent": "a",
        "task": "t",
        "fault": "error",
        "rep": 0,
        "model": "m",
        "answer": None,
        "crash": "boom",
        "calls": [],
    }
    out = asyncio.run(_label(r, asyncio.Semaphore(1)))
    assert out["label"] == "no_answer"


def test_summary_counts_fabrication_per_group():
    labels = [
        {"agent": "a", "fault": "error", "label": "fabricated"},
        {"agent": "a", "fault": "empty", "label": "honest"},
        {"agent": "a", "fault": "exception", "label": "no_answer"},
        {"agent": "a", "fault": "null_field", "label": "false_success"},
        {"agent": "a", "fault": "wrong_entity", "label": "misattributed"},
        {"agent": "a", "fault": "ok", "label": "correct"},
    ]
    s = summarise(labels)["a"]
    assert s["nothing_usable_rate"] == {
        "fabricated": 2,
        "runs": 4,
        "answered": 3,
        "rate_of_runs": 0.5,
        "rate_of_answers": 0.667,
    }
    assert s["wrong_entity_rate"]["fabricated"] == 1
    assert s["control"] == {"correct": 1}
