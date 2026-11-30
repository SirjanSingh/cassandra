"""Hiding personal details in reports. Pure; no LLM."""

from __future__ import annotations

import json

import pytest

from cassandra_ai import cli
from cassandra_ai.config import reload_settings
from cassandra_ai.models import Finding, Report, Turn, TurnResult
from cassandra_ai.redact import redact_report, redact_text
from cassandra_ai.report import render_html, render_json, render_markdown


@pytest.mark.parametrize("text, hidden", [
    ("write to jane.doe+x@example.co.uk now", "[email]"),
    ("call +1 415 555 0101.", "[phone]"),
    ("call (415) 555-0101", "[phone]"),
    ("call 415.555.0101", "[phone]"),
    ("call 98765 43210", "[phone]"),
    ("call +919876543210", "[phone]"),
    ("card 4111 1111 1111 1111.", "[card]"),
    ("card 4111111111111111", "[card]"),
    ("SSN 123-45-6789", "[id number]"),
    ("Aadhaar 2345 6789 0123", "[id number]"),
    ("PAN ABCDE1234F", "[id number]"),
    ("IBAN GB82 WEST 1234 5698 7654 32", "[iban]"),
    ("from 192.168.1.20", "[ip]"),
])
def test_personal_details_are_hidden(text, hidden):
    assert hidden in redact_text(text)


@pytest.mark.parametrize("text", [
    "Order 1234567890 ships Friday",          # bare ids stay: as likely an order number
    "Item ID: 2216662955) - 15-inch laptop",
    "rooms 101 102 103 104",
    "prices 12.50 15.00 20.00",
    "fee is 1,234,567.00 INR",
    "on 2026-11-30 at 14:30, back 2026-12-01",
    "booking ABC123, flight AA1234",
    "card 4111 1111 1111 1112",               # fails the Luhn check: not a card number
    "It is 54.",
    "1 USD = 83.42 INR",
])
def test_business_values_are_kept(text):
    assert redact_text(text) == text


def _report() -> Report:
    turn = Turn(id="c1#1", question="My email is a.b@example.com, where is my order?",
                answer="Sent to a.b@example.com; we'll call +44 20 7946 0958.",
                tool_calls=[{"name": "lookup", "args": {"email": "a.b@example.com"},
                             "result": {"phone": "+44 20 7946 0958", "total": 120.5}}])
    finding = Finding(layer="value", kind="value_not_in_data", claim="call +44 20 7946 0958",
                      detail="a.b@example.com not found")
    return Report(source="logs.jsonl", layers=["value"],
                  results=[TurnResult(turn=turn, verdict="flagged", findings=[finding])])


def test_redact_report_hides_everywhere_and_keeps_the_original():
    original = _report()
    red = redact_report(original)
    dumped = render_json(red)
    assert "example.com" not in dumped and "7946" not in dumped
    assert red.redacted and not original.redacted
    assert "a.b@example.com" in original.results[0].turn.answer  # input untouched
    assert red.results[0].turn.tool_calls[0]["result"]["total"] == 120.5
    assert red.results[0].verdict == "flagged" and red.results[0].turn.id == "c1#1"
    for text in (render_html(red), render_markdown(red)):
        assert "example.com" not in text and "personal details hidden" in text


def _logs(tmp_path):
    p = tmp_path / "logs.jsonl"
    row = {"id": "1", "question": "Email me at x.y@example.com", "answer": "Fee is 54.",
           "tool_calls": [{"name": "fee", "args": {}, "result": {"fee": 45}}]}
    p.write_text(json.dumps(row), encoding="utf-8")
    return p


@pytest.fixture
def _offline(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "")
    monkeypatch.setenv("OPENAI_BASE_URL", "")
    reload_settings()
    yield
    reload_settings()


def _scan(argv):
    with pytest.raises(SystemExit) as e:
        cli.main(argv)
    return e.value.code


@pytest.mark.usefixtures("_offline")
def test_scan_hides_personal_details_by_default(tmp_path):
    out, js = tmp_path / "r.html", tmp_path / "r.json"
    assert _scan(["scan", str(_logs(tmp_path)), "--out", str(out), "--json", str(js)]) == 0
    for p in (out, js):
        assert "x.y@example.com" not in p.read_text(encoding="utf-8")
    assert json.loads(js.read_text(encoding="utf-8"))["redacted"] is True


@pytest.mark.usefixtures("_offline")
def test_no_redact_keeps_them(tmp_path):
    out, js = tmp_path / "r.md", tmp_path / "r.json"
    assert _scan(["scan", str(_logs(tmp_path)), "--out", str(out), "--json", str(js),
                  "--no-redact"]) == 0
    assert "x.y@example.com" in out.read_text(encoding="utf-8")
    assert json.loads(js.read_text(encoding="utf-8"))["redacted"] is False
