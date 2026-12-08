# 2026-12-08: night-desk hero (animation plan, step 1)

## Scope
Sirjan said the earlier motion work missed what he meant by animation: he wanted a living,
drawn scene like the NexGen Pickleball Club page (1 to 4 Dec), not moving text. Plan:
`docs/WEBSITE_ANIMATION_PLAN.md`. This session built step 1 only (the hero), then stopped
for his review, as the plan's gate says.

## Backup
Before any change, the site as it was went to `D:\projs\cassandra-site-backup-2026-12-08\`
(source without `node_modules`, plus a built copy in `built/`, see `BACKUP_README.md`) so
Sirjan can show it to Kshitij.

## Changes
- **New hero scene** `site/src/scene/desk.ts` + `desk.css`: a top-down desk at night under a
  lamp. The room starts dark and the lamp flickers on; the support bot prints a reply slip, its
  tool prints a receipt, a loupe reads both, and on a mismatch a red pen strikes the word,
  writes the data's value in the margin, a stamp thumps FLAGGED and the slip drops into the
  flagged tray. Loops the page's three real cases plus one answer that checks out (no new
  numbers). Ambient: dust in the lamp light, steam off the mug. Tap: a ring and the desk runs
  2.2x for 2.4 s. Paused off screen and in hidden tabs. Reduced motion: one finished frame.
  - Built on WAAPI through one `anim()` clock so pause and speed-up cover every animation,
    waits included.
  - The lamp-strike darkness is a sheet over the whole hero and is not on that clock, so the
    headline can never stay dark. It only plays if the desk is on screen at load (not on phones).
- **Hero is always night** (local tokens in `.hero`), in both page themes.
- **Type:** h1/h2 now Instrument Serif (`@fontsource/instrument-serif`, new dependency), body
  stays Schibsted Grotesk, code stays JetBrains Mono. Chosen after a web search on dev-tool
  and editorial pairings (Instrument Serif is the common display partner for a grotesk).
- `main.ts` mounts the desk instead of `hero3d.ts`. `hero3d.ts`, three.js and the GLB are no
  longer loaded on the home page but are not deleted yet.
- `scripts/qa/check.py`: hero checks now look for the desk (`#stage[data-scene]`), including
  the reduced-motion still frame and WebGL off.

## Verification
- Watched it in the browser at 1440x900 and 390x844. All four cases play. Fixes made after
  watching: the long "cancelled" sentence now shrinks to fit its slip; the value under the
  marker turns dark so "503" stays readable; the stamp no longer covers the text; the lede no
  longer runs into the bot machine; the darkness no longer covers the headline on phones.
- Tap verified (ring shown, rate 2.2 then back to 1).
- `python site/scripts/qa/check.py` prints ALL CHECKS PASSED (homepage 606 words).

## Open
- Sirjan approved the hero; step 2 is below. His review of the sections is next.
- Decide whether to delete `hero3d.ts`, the Blender loupe and three.js for good.
- Nothing committed.

## Step 2: the sections (same day, after Sirjan said yes to the hero)
- **Shared clock** `site/src/scene/clock.ts` (pause off screen, tap to hurry, settle). The hero
  now uses it too.
- **Four checks** `site/src/scene/checks.ts` + `checks.css`: each `.sample[data-act]` is replaced
  at runtime by a small night-desk tile that loops while on screen, staggered so they never all
  reset together; a tap hurries it; reduced motion shows each finished frame.
  - Action check: the call runs down a wire, `cancel_order` sparks and returns 503, "cancelled" struck.
  - Tool-call rule: the loupe searches an empty "tool results" tray, caret after "Monday", "no tool said".
  - Numbers and times: the loupe reads each receipt line, no fee there, "€80" ringed.
  - Claim by claim: the sentence tears into three strips: tick, strike, tick.
  Without JS the old text samples stay. story.ts already skips rows whose sample is gone.
- **Desk edge** `site/src/scene/edge.ts` + `edge.css`, home page only, above the footer: the
  day's flagged slips in their tray, loupe and pen put down; the lamp clicks off once when you
  reach it, and a tap toggles it. Decorative (aria-hidden). `xMaxYMid slice` keeps the lamp in
  frame on phones.
- **Ink theme retinted** to the hero's navy (`--page #0b1019` etc., theme-color metas and
  `theme.ts` updated) so the page runs on from the hero.
- Footer labels back to the sans; pricing plan titles set larger for the serif.
- **Not done, on purpose:** the plan's benchmark "bead jars". The existing tick tracks already
  animate the real 38/88 and 8/88 and read more clearly; replacing them would trade accuracy
  for decoration.

### Verification
- Watched all four tiles and the edge at 1440x900 and 390x844, both themes; reduced-motion
  still frames checked with Playwright; Evidence and Pricing pages checked with the serif.
- `python site/scripts/qa/check.py` prints ALL CHECKS PASSED. Nothing committed.
