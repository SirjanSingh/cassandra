# Session Log: 2026-11-05 - Cloud Run Phoenix URL fix

## Scope
Deployment status check before an investor meeting. The owner reported that the deployed
ShopBot gave wrong answers and that Cassandra's fix never fired.

## Deployment state
- `cassandra-vm` was stopped by the owner on 2026-08-29 to save money. Its ngrok URL is offline,
  and `README.md:274` still links it.
- Cloud Run is a separate copy and is the live demo:
  `https://dashboard-m7jvqfpdba-uc.a.run.app` (project `cassandra-498318`, us-central1).
  `priyalm2503@gmail.com` is the only user on the project.
- Agent Engine, the VM's 10 GB disk, the asia-south1 patient, about 1 GB of images and 2 buckets
  remain. Nothing was deleted. Agent Engine's idle cost is unconfirmed.

## Root cause
Both Cloud Run services had `PHOENIX_BASE_URL=https://app.phoenix.arize.com`, without the space
path. The patient logged `Failed to export span batch code: 410, reason: Gone`, and no new spans
reached Phoenix. The chat still returned 200, so the failure was invisible in the UI.

## Change (env only, no code or image change)
`PHOENIX_BASE_URL=https://app.phoenix.arize.com/s/sirjan-singh036` on both services.
- patient: `patient-00009-5zs` -> `patient-00010-nm2`
- dashboard: `dashboard-00011-m5x` -> `dashboard-00012-2vt`

Rollback: move traffic back to the previous revisions. They carry the broken URL.

## Verification
Three cycles completed on the live URL with `/events` held open, and the new revisions logged no
export errors or pipeline errors:
| Question | Baseline -> candidate | Replay | Red team |
|---|---|---|---|
| Older refund incident from the queue | not captured | FIXED | 0/6 -> 0/6 |
| Germany shipping cost and duration | 8% -> 8% | FIXED | 0/6 -> 2/6 |
| 3 kg parcel to Germany | 33% -> 100% | FIXED | 4/6 -> 6/6 |

## Open items
- Scores vary widely between similar questions. The cause is not established.
- The deployed image reports 12-case evals, but commit `308b308` caps them at 4, and `/cockpit`
  returns 404. The image tag may not match the tree. Inspect it before relying on the tag.
- The patched prompt is proposed only ("A/B queued, not live"), so ShopBot keeps giving wrong
  answers after a cycle. This is by design.
- `run_once` returns after the first failing incident, while the cursor has already advanced, so
  later incidents from the same poll can be lost.
- Logs show the watcher polling while `/events` is connected. It probably stalls with no page open
  because Cloud Run throttles CPU between requests. Not tested directly.
- `@arizeai/phoenix-mcp@latest` floats and now warns that it requires Node >=22 (image has 20).
- `/ask` and `/selfeval` need no login and spend LLM credit.
- Both OpenAI and Gemini keys are set, so the code should prefer OpenAI. The model in use was not
  confirmed.
- After the meeting: review the billing report, remove unused GCP resources, fix the README link.
