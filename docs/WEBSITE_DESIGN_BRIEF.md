# Website design pass: brief for subagents

*Written 2026-12-08 by the orchestrating session. Branch `website-prototype`, site in `site/`.
Sirjan's ask: make the site "best in design", clean and professional, with custom themes,
custom SVG and animation, done by subagents. He left the calls to us ("improvise"), so the
calls below are the orchestrator's. Founder decisions D1 to D4 stay as placeholders.*

## 1. What we keep
- **The concept:** a fact-checker's desk. Paper is what the bot said. Dark "ink" panels are
  what its tools returned. Red is a correction (strike plus margin note). Marker yellow is the
  value the data actually holds. The 3D loupe in the hero. This is what makes the site ours.
- **The copy and every number.** Copy was cut to 574 words and accepted. Do not add, remove
  or reword visible text unless your workstream says so. Numbers come only from
  `docs/EVIDENCE.md` on `origin/main`.
- **Fonts:** Schibsted Grotesk (all text) and JetBrains Mono (only code, data and tool output).

## 2. What is wrong today (from the orchestrator's review)
1. **The hero has no presence.** The 3D scene sits small inside a grey rounded card, so it
   reads like a screenshot pasted into a box. The loupe reads as a heavy black ring, and the
   lens does nothing visible.
2. **Everything has the same rhythm.** One 1180 px column, left-aligned, hairline, repeat.
   No section feels designed for its content.
3. **The small red glyph above each heading** reads like the icon-above-heading template.
   The marks are good (they're proofreader's marks); their placement is not.
4. **Surfaces are muddy.** `#f2f3f0` page with `#fbfbf9` cards and grey borders gives low,
   greyish contrast. It looks unfinished, not clean.
5. **The final call to action** is the generic centered dark block.
6. **Three preview themes (Desk, Night, Blue pencil)** with no way for a visitor to switch.

## 3. Direction: "the proof sheet"
Clean, editorial and exact, like a well-set printed proof: lots of white, a strict grid,
hairlines that mean something, colour only where it carries meaning.

**Themes (two, both first-class):** a visitor toggle in the nav. The default follows
`prefers-color-scheme`. The choice is saved in `localStorage` under `cassandra-theme`.
`?theme=paper|ink` forces one (QA and screenshots). The theme is set by an inline script in
`<head>`, so the page never flashes the wrong theme.

| Token | Paper (light) | Ink (dark) | Meaning |
|---|---|---|---|
| `--page` | `#fafaf8` | `#0b0d11` | page background |
| `--surface` | `#ffffff` | `#12151b` | raised sheets and cards |
| `--sunken` | `#f1f1ed` | `#0e1015` | wells and alternate sections |
| `--line` | `#e3e3dd` | `#23272f` | hairlines |
| `--text` | `#0c0e12` | `#eceef2` | body and headings |
| `--mute` | `#5b616b` | `#9aa1ac` | secondary text (AA on `--page` and `--surface`) |
| `--ink` | `#0f1218` | `#05070a` | tool-output panels (dark in both themes) |
| `--ink-text` / `--ink-mute` | `#d9dde4` / `#8a92a0` | same | text on ink panels |
| `--red` | `#e5422b` | `#ff5a3c` | corrections only, plus focus rings |
| `--marker` | `#e9f04a` | `#e6ef47` | the true value only |
| `--sheet` | `#ffffff` | `#f4f4f0` | the paper in the 3D hero (paper stays light in both) |

These are starting values: the theme agent may tune them for contrast and feel, but must
keep the token **names** `--ink`, `--red`, `--marker` and `--sheet` (the 3D hero reads them),
and must keep red and marker meaning what they mean. No purple, no gradients as decoration,
no cream-plus-terracotta.

**Type:** one scale, used everywhere. Display about 76 px (hero h1), h2 about 48 px, h3
about 21 px, body 17 to 18 px, small 14 px. Headings tight (-0.03 em to -0.04 em), body
normal. Mono never used for labels or eyebrows.

**Grid and rhythm:** a 12-column grid inside about 1200 px. Proofreader's marks move into a
**left margin rail** beside the section heading on desktop (the way an editor marks a proof
in the margin), and above it on mobile. Give each section a layout that fits its content
instead of one stacked column. Section padding around 128 to 160 px on desktop.

**Hero:** no card. The 3D scene bleeds toward the right edge of the viewport, taking about
55 % of the width, on a transparent canvas over the page background, with a soft contact
shadow under the paper. The headline column stays on the grid.

**Interface details:** buttons and inputs share one radius (6 to 8 px). Focus rings are
visible and red. Icons are inline SVG with one stroke width. Hover states are subtle.

## 4. Rules for every agent
- No em dashes. No emoji icons. No purple. No small uppercase or monospace labels above
  headings. No pulsing dots. No cards nested in cards.
- No invented numbers. Every link and button works, or isn't there.
- Every animation has a `prefers-reduced-motion` path that shows the final state. No
  scroll-jacking. Nothing loops except the hero.
- Touch only the files you own (your brief lists them). Another agent is editing other files
  in the same tree at the same time: re-read a file right before each edit.
- Don't commit. Don't push. Don't start another dev server: one already runs at
  `http://127.0.0.1:5179` (`cd site && npx vite --port 5179 --strictPort --host 127.0.0.1`
  if it's down; if Vite says the port is taken, it's still serving).
- Windows laptop, low RAM (about 2.5 GB free) and low disk (C: 2.5 GB, D: 5.4 GB). No large
  downloads. Keep headless browsers short-lived and close them.
- `python`, not `python3`. Playwright uses system Edge: `chromium.launch(channel="msedge")`.
- If pip, venv or Blender hang, the Windows WMI service is hung: put
  `D:\tmp\claude\s\482577079428\scratchpad\nowmi` on `PYTHONPATH` (its `sitecustomize.py`
  stops Python asking WMI). Blender also needs `--python-use-system-env`.
- Before you finish: `cd site && npm run build` passes, and you've looked at your own
  screenshots at 1440 and 390 wide in both themes.
- Report: what you changed and why, files touched, screenshot paths, anything you couldn't
  do, and anything another workstream must handle.

## 5. Motion (wave 2): custom SVG, one idea per section
Principle: **every animation acts out what Cassandra does** (read, compare, mark). Marks are
drawn the way an editor draws them: a quick pen, slight wobble, tapered ends, never perfectly
straight. Each section plays once, when it scrolls into view, and then holds still. Nothing
moves for decoration.

Shared helper: `site/src/motion/pen.ts` (`onceInView`, `prime`, `draw`, `play`, `wait`,
`reduceMotion`). Use WAAPI and SVG; no animation library.

| Section | The idea |
|---|---|
| Section marks (all) | Each proofreader's mark in the margin rail is drawn with a pen stroke as its section arrives. Pressure-width strokes: a filled calligraphic shape revealed by an animated mask stroke |
| `#problem` heading | "one detail" is struck by a hand-drawn SVG line, not CSS line-through |
| `#problem` cases | The three cases play in turn: the tool data appears, its true value gets the marker sweep, then the bot's wrong word is struck by pen, then the verdict appears |
| `#how` ledger | Each glyph acts out its check as its row arrives: the tick gets crossed out, the caret is inserted, the circle closes round a number, the claim line splits into three |
| `#proof` report | The bar segments grow in order with the counts; the finding slides out of the sheet; the unbacked "€80" gets a red pen circle (marker yellow means the true value, and €80 isn't one) |
| `#proof` benchmark | Two tracks of 88 ticks, one per bad answer in the RAGTruth test split. 38 turn red one by one for claim by claim, 8 for the standard judge, counting up to 43 % and 9 % |
| Final call to action | One hand-drawn mark only (an underline or a circle), drawn once |

Numbers: RAGTruth test split, 88 bad answers by human label; claim by claim caught 38 (43 %),
the whole-answer judge 8 (9 %). Source: `docs/EVIDENCE.md` on `origin/main`.
