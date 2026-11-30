# Session log: 2026-11-30 — hide personal details in reports

Branch: `claude/report-redaction`, cut from `main` at 0.4.0 (PRs #1-#3 merged).

## Why

Reports are meant to be forwarded (to a client, a manager, a vendor), and they quote the
customer's question, the bot's answer and the tool results verbatim. Those carry customers'
emails, phone numbers and sometimes card or ID numbers. Sirjan picked this as the next piece
on Nov 30.

## What changed

- `cassandra_ai/redact.py` (new, pure): `redact_text`, `redact_value` (walks JSON-like data,
  strings only), `redact_report` (copy of a `Report` with every quoted string redacted and
  `redacted=True`). Labels: `[email]`, `[phone]`, `[card]`, `[iban]`, `[id number]`, `[ip]`.
  - Cards must pass the Luhn check. Aadhaar needs the grouped 4-4-4 form.
  - Phones: `+country` or `(area)` forms always; otherwise 2-4 separated groups that are
    not a list of same-length numbers. A bare digit run stays (order / item ids).
- `models.Report.redacted: bool = False`.
- `report.py`: header says "personal details hidden" when redacted.
- `cli.py`: redaction on by default for `scan` and `demo`, applied to the report and the
  `--json` file; `--no-redact` turns it off. The checks run on the raw text first.
- `cassandra_ai/__init__.py` exports `redact_report`, `redact_text`.
- Docs: README (scan section), CHANGELOG (0.4.0 Added), ARCHITECTURE (module table),
  CLAUDE.md (way out, command line), EVIDENCE §4 (false-positive check).

Not changed: `cassandra serve` and `cassandra_ai.check()` return raw results; they go back
to the bot owner's own code, not into a shareable file.

## Verification (local, Python 3.13; GitHub Actions still blocked by the billing lock)

- `tests/test_redact.py`: 13 hide cases, 10 keep cases (order ids, prices, dates, a
  non-Luhn 16-digit number), report-level and CLI default / `--no-redact` tests.
- `pytest -q`: 94 passed. `ruff check .` clean. `mypy cassandra_ai scripts` clean.
- `cassandra demo` still flags 8 of 50.
- tau-bench false-positive run: see `docs/EVIDENCE.md` §4.

## Open

- Names and street addresses aren't caught. A per-audit `--redact-also` list of terms
  (customer names, company names) would cover the done-for-you audit case if asked for.
