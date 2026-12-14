# 2026-12-14: "What Cassandra checks" follows the scroll

## Why
On phone, tablet and laptop the four cards in #how could scroll past looking empty: each card's
drawing ran on a timer and only started once on screen.

## What changed
- `site/src/scene/clock.ts`
  - Clocks inside `#how` run on virtual time (unless reduced motion is on). Animations are
    created paused and scrubbed to `now`; waits of 2 s or more are holds (a loop's pause).
  - The section pins (`position: sticky` on `#how > .wrap`, plus a `.pin-spacer`). Each half
    screen of scroll brings in the next card, then the page carries on.
    - Grid mode on wide screens: cards still to come show at 0.14 opacity.
    - Deck mode when the grid is too tall: cards stack in one grid cell on an opaque
      background, the ledger narrows (640 to 360 px) to fit tablets.
    - Off when even the deck won't fit: falls back to per-card scroll drawing.
  - `restWhenOff` hands virtual clocks to a scroll driver that maps each card's progress to
    its scene's run; `tapToHurry` plays a tap's nudge in real time.
  - Public API unchanged: `Clock`, `done`, `settle`, `restWhenOff`, `tapToHurry`.
- `site/hotfix/clock-CrEwBUHU.js`: the exact tested bundle for the 10 Dec deploy.

## Verified
Built bundle tested on a Vercel preview (not production) with keyboard scrolling at
500x900, 820x992 and 1280x800. `tsc --strict` passes on clock.ts (CSS imports need Vite types).

## Open
- This branch is based on `website-prototype`; the live site's source is newer and on
  Sirjan's laptop. Merge the clock.ts change into that source before the next deploy.
