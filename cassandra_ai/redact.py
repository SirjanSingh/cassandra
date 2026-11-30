"""Hide personal details in a report before it is shared.

Reports quote the bot's answers, the customer's questions and the tool results, and those
often carry customers' emails, phone numbers, card numbers and ID numbers. A report is
meant to be forwarded, so `cassandra scan` hides these by default (`--no-redact` keeps
them).

Redaction runs on the finished report only. The checks always see the real text, so a
hidden value never changes a verdict.

This is pattern matching, not a guarantee: it finds well-formed emails, phone numbers,
payment cards (Luhn-checked), IBANs, US SSNs, Indian Aadhaar and PAN numbers, and IP
addresses. It does not find names or street addresses, and it skips numbers stored as JSON
numbers rather than text. Pure: no network, env or LLM.
"""

from __future__ import annotations

import re
from typing import Any

from .models import Report, Turn, TurnResult

_EMAIL = re.compile(r"(?<![\w.+-])[\w.+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}")
_IBAN = re.compile(r"\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?\b")
_SSN = re.compile(r"\b\d{3}-\d{2}-\d{4}\b")
_AADHAAR = re.compile(r"(?<!\d)(?<!\d[ -])\d{4}[ -]\d{4}[ -]\d{4}(?![ -]?\d)")
_PAN = re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b")
_CARD = re.compile(r"(?<![\w.])\d(?:[ -]?\d){12,18}(?!\w|\.\d)")
_PHONE = re.compile(r"(?<![\w#$.+-])(?:\+\d{10,15}|(?:\+\d{1,3}[ .-]?)?(?:\(\d{1,5}\) ?)?\d{2,5}"
                    r"(?:[ .-]\d{2,5}){0,3})(?![\w]|[.,]?\d|[ .-]\d)")
_IPV4 = re.compile(r"\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b")
_DATE = re.compile(r"\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}")


def _digits(s: str) -> str:
    return re.sub(r"\D", "", s)


def _luhn(number: str) -> bool:
    total = 0
    for i, ch in enumerate(reversed(number)):
        d = int(ch)
        if i % 2:
            d = d * 2 - 9 if d > 4 else d * 2
        total += d
    return total % 10 == 0


def _card(m: re.Match[str]) -> str:
    return "[card]" if _luhn(_digits(m.group())) else m.group()


def _phone(m: re.Match[str]) -> str:
    text = m.group()
    if not 10 <= len(_digits(text)) <= 15 or _DATE.search(text):
        return text
    if text[0] in "+(":
        return "[phone]"
    # Without a +country or (area) prefix, only the shapes people write phones in: 2 to 4
    # groups that aren't a list of same-length numbers. A bare run of digits is as likely
    # an order or item number, so it stays.
    groups = re.split(r"[ .-]", text)
    if len(groups) < 2 or (len(groups) > 2 and len({len(g) for g in groups}) == 1):
        return text
    return "[phone]"


def redact_text(text: str) -> str:
    """Return `text` with personal details replaced by labels like [email] or [phone]."""
    if not text:
        return text
    text = _EMAIL.sub("[email]", text)
    text = _IBAN.sub("[iban]", text)
    text = _SSN.sub("[id number]", text)
    text = _PAN.sub("[id number]", text)
    text = _CARD.sub(_card, text)
    text = _AADHAAR.sub("[id number]", text)
    text = _IPV4.sub("[ip]", text)
    return _PHONE.sub(_phone, text)


def redact_value(value: Any) -> Any:
    """Redact every string inside a JSON-like value (dict keys are kept as they are)."""
    if isinstance(value, str):
        return redact_text(value)
    if isinstance(value, dict):
        return {k: redact_value(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [redact_value(v) for v in value]
    return value


def _turn(t: Turn) -> Turn:
    return t.model_copy(update={
        "question": redact_text(t.question),
        "answer": redact_text(t.answer),
        "tool_calls": redact_value(t.tool_calls),
        "context": redact_value(t.context),
    })


def _result(r: TurnResult) -> TurnResult:
    findings = [f.model_copy(update={"claim": redact_text(f.claim),
                                     "detail": redact_text(f.detail)}) for f in r.findings]
    return r.model_copy(update={"turn": _turn(r.turn), "findings": findings,
                                "note": redact_text(r.note)})


def redact_report(report: Report) -> Report:
    """A copy of `report` with personal details hidden everywhere it quotes the logs."""
    return report.model_copy(update={"results": [_result(r) for r in report.results],
                                     "redacted": True})


__all__ = ["redact_text", "redact_value", "redact_report"]
