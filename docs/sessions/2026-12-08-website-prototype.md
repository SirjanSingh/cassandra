# Session log: 2026-12-08 - product website prototype

## Scope
Sirjan asked for a real product website for Cassandra (the hackathon `web/` page was a demo),
built from context across all branches, as a prototype with minimal animation, a storyline,
3D (Blender) and sound. A later session does custom high-end SVG animation, and a full v1
plan follows once the design is approved.

## Context gathered
- Local `main` is at 2026-06-12. `origin/main` (2026-12-01) is a different product: since the
  Nov 10 refactor Cassandra **checks a bot's answers against the data it was given** (action
  check, tool-call rule, numbers and times, claim by claim). CLI/SDK/HTTP, import name
  `cassandra_ai`. Strategy, pricing and every quotable number are in `docs/STRATEGY.md`,
  `docs/ROADMAP.md`, `docs/EVIDENCE.md` on `origin/main`.
- Unmerged: `claude/report-redaction` (PII hidden in reports by default),
  `claude/project-thread-dz7ns1` (toolfault fault-injection POC, results pending).
  Neither is claimed on the site.
- **PyPI still serves 0.3.0, the old meta-agent.** `pip install cassandra-ai` installs the
  wrong product. The site uses the git install and says so. Publishing 0.4.0 is a launch blocker.
- GitHub repo is public, has no description, and its homepage field points at a dead ngrok URL.

## What was built (`site/`, untracked)
Vite 8 + TypeScript + Three.js, multi-page static site. Concept: a fact-checker's desk.
Paper = what the bot said, ink panels = what its tools returned, red = correction mark,
marker yellow = the value the data actually holds. Fonts: Schibsted Grotesk + JetBrains Mono,
self-hosted.
- `index.html`: hero (3D loupe strikes "FedEx", notes "tool returned UPS"), the quiet
  failure (28.1% RAGTruth stat + three cases), four checks as a ledger, real `cassandra demo`
  output (8 of 50 flagged, Schengen €80 finding), benchmark (43% vs 9%, 1 in 4 flags real),
  three ways to use it, limits, data strip, pricing (OSS / Audit $750 / Guard "in
  development"), audit CTA.
- `evidence.html`, `data.html` (audit data handling marked as a draft for the founders).
- `src/hero3d.ts` (procedural LatheGeometry loupe, transmission lens, waypoint story loop,
  reduced-motion still, no-WebGL fallback, `?t=` freeze), `src/sound.ts` + synthesized sfx.
- `blender/loupe.py` (same profile; GLB + poster). **Not run:** Blender 5.1 hangs after
  printing its version, even with `-noaudio`; WMI queries also hang on this machine.

## Verification
- `npm run build`: type-check clean, build OK (hero3d chunk 138 KB gzip, lazy-loaded).
- Headless Edge (Playwright): desktop 1440 and mobile 390 screenshots of every section,
  hero frozen at several story seconds, 0 console errors/warnings. Tabs (click + arrow
  keys), copy button (clipboard verified), sound toggle + persistence, all anchors and
  internal pages resolve, reduced-motion still frame renders.
- Copy claims checked against code: numbers check counts the question's numbers
  (`faithfulness.py:89`), no network code outside the optional OpenAI client, the CLI prints
  the model endpoint before the claim check (`cli.py:90`).
- The Chrome extension could not connect (account mismatch), so no real-browser check yet.
- **Not verified end to end:** the site's install line
  (`pip install "cassandra-ai @ git+https://github.com/SirjanSingh/cassandra"`). `python -m venv`
  and `pip wheel` both stalled, like Blender. The likely common cause: WMI was hung, and
  Python 3.12+ on Windows queries WMI for platform info (pip, venv and Blender's bundled
  Python all do). The product itself ran fine from source (`cassandra demo`: 8 of 50 flagged).
  Re-test after a reboot.

## Round 2 (same day): leftover work
- **WMI workaround.** `python -c "import platform; platform.platform()"` hung, which
  confirmed the cause. A `sitecustomize.py` that makes `platform._wmi_query` raise `OSError`
  (Python then falls back to `sys.getwindowsversion`), put on `PYTHONPATH`, unblocked
  everything. Blender also needs `--python-use-system-env`. `venv` strips `PYTHONPATH`
  before running ensurepip, so: `venv --without-pip`, then `python -m ensurepip` by hand.
- **Install line verified.** In a clean venv, `pip install "cassandra-ai @ git+https://github.com/SirjanSingh/cassandra"`
  installed 0.4.0, and `cassandra demo` reported 8 of 50 flagged.
- **Blender loupe built and rendered** (Cycles on the GPU). `public/models/loupe.glb`
  (449 KB) is now the hero's loupe (`data-loupe="blender"`), with the lens material
  overridden to the site's glass. The procedural loupe remains the fallback. The poster
  became `loupe-poster.webp` (18 KB), used by the no-WebGL fallback.
- **Share card and icons.** `scripts/make_og.py` renders `public/og.png` (1200x630, the hero
  frozen at `?t=8.5`) and `apple-touch-icon.png`. All pages carry og/twitter tags (relative
  URLs until there's a domain).
- **`404.html`** added to the build.
- **v1 plan** written: `docs/WEBSITE_V1_PLAN.md`. Hosting 404 behaviour checked in the
  Cloudflare and GitHub docs; free-tier details are marked unverified.
- **Verified:** build clean; 404 page; og/touch icon return 200 on every page; the no-WebGL
  fallback (Edge with `--disable-webgl`) shows the sheet and poster; tabs, copy, sound and
  links re-checked; 0 console errors.

## Round 3: Sirjan's feedback ("not yet satisfied", "overhsharing", colour theme, light animation, handoff)
- **Research before cutting.** Read Evil Martians' study of 100 dev-tool pages and their
  clichés post, plus the `marketingskills` copywriting SKILL.md (read only, not installed).
  Word counts measured with Playwright: ours 1,492, Braintrust 677, Linear 1,088, Patronus 272.
- **Rewrite.** Homepage is now 574 words.
  - Order: hero, problem, four checks, proof (report plus benchmark merged), use it, FAQ,
    final call to action.
  - Removed: the PyPI explanation, the visible prototype note, the limits section (now FAQ
    answers), the false-alarm paragraph (on the Evidence page), the rupee price and the
    pricing footnotes.
  - Pricing moved to `pricing.html`, with Guard as "Coming soon" and no price. The audit
    draft on the data page became one sentence.
- **Light motion:**
  - headline words rise in, a terminal caret blinks
  - proof marks draw themselves, highlighter sweeps after the strikes
  - the report finding slides in, real numbers count up
  - FAQ answers open with a plus that turns into an x
  - small hovers: the logo's red line refocuses, plan cards lift, arrows nudge, nav links underline
  - reduced motion turns all of it off
- **Themes.** Desk (default), Night and Blue pencil, previewed with `?theme=`. The 3D paper
  follows the theme. A side-by-side image was shown to Sirjan; his choice is pending.
- **QA.** `site/scripts/qa/check.py` added and passing.
- **Handoff.** `docs/HANDOFF_WEBSITE_NEXT_SESSION.md` lays out six subagent workstreams
  with file ownership.

## Open items
- Founders to decide: domain and contact address (CTA mailto is a placeholder), company name,
  audit data-handling commitments, whether to show pricing publicly.
- Publish 0.4.0 to PyPI and yank 0.3.0; then switch the install line.
- Fix the GitHub repo description and homepage.
- Compress `loupe.glb` (meshopt/Draco) before launch. See the plan, Phase C.
