# Handoff: website, next session (run it with subagents)

*Written 2026-12-08 at the end of the prototype session. Branch `website-prototype`.*

Sirjan's words at the end of this session: he is **not yet satisfied**. He found the copy
**oversharing** (now cut, see "State"). He wants a **colour theme decision**, and he wants
the next session to **use subagents** to do everything. The prototype is not v1; v1 is
`docs/WEBSITE_V1_PLAN.md`.

## 0. Read first (orchestrator only, ~10 min)
1. This file.
2. `docs/WEBSITE_V1_PLAN.md`: phases A to D, founder decisions D1 to D5, launch checklist.
3. `docs/sessions/2026-12-08-website-prototype.md`: what was built and verified, and why.
4. `site/README.md`: how to run, file map, the WMI workaround.
5. Product truth is on `origin/main`, not the stale local tree. Read `docs/STRATEGY.md` and
   `docs/EVIDENCE.md` with `git show origin/main:docs/EVIDENCE.md`. Every number on the site
   must come from EVIDENCE.md.

## 1. Ask Sirjan before spawning anything (one message, these four)
1. **Theme:** Desk (current), Night or Blue pencil. Preview at `/?theme=night` and
   `/?theme=blue`. Or a new direction, and if so, what he dislikes about these three.
2. **What still isn't satisfying?** The hero, the type, the story order, the 3D, or something else.
   His answer reprioritises the workstreams below.
3. **The founder decisions from the plan:** D1 domain and name, D2 contact email, D3 public
   prices, D4 audit data handling. Any he can't answer yet stay as placeholders.
4. **The hosting choice**, if D1 is decided.

## 2. State at handoff
- **Pages:** `index` (574 words, down from 1,492), `evidence`, `data`, `pricing`, `404`.
  - Home order: hero, problem (3 cases), four checks, proof (real report plus the 43% vs 9%
    benchmark), use it (tabs), FAQ (4 questions), final call to action.
  - Pricing moved to its own page. Guard says "Coming soon" with no price.
- **Copy rules applied** (from Evil Martians' study of 100 dev-tool pages, their clichés
  post, and the `marketingskills` copywriting skill):
  - one idea per section, at most about 3 sentences
  - one call to action per page
  - pricing on its own page
  - limitations go in the FAQ or on the Evidence page, never on the main story
  - no internal notes on any page
  - QA fails if the homepage goes over 750 words
- **Motion:** a 3D hero loop (the Blender GLB loupe), words rising in on the hero, a terminal caret, proof marks drawing themselves,
  highlighter sweeps, count-up on real numbers, FAQ open, small hover touches. All of it
  has a reduced-motion path.
- **Themes:** `[data-theme]` token overrides at the end of `src/styles.css`. `hero3d.ts`
  reads `--ink`, `--red` and `--marker`, so the 3D paper follows the theme.
- **Placeholders still on the site:**
  - `mailto:hello@example.com` (D2)
  - relative `og:image` (needs the domain)
  - the git install line (until 0.4.0 is on PyPI)
  - the data page's audit promise ("we agree in writing who sees them and when they are
    deleted"), which D4 must confirm
- **QA:** `python site/scripts/qa/check.py --out <dir>` must print `ALL CHECKS PASSED`.

## 3. Environment gotchas (this laptop)
- **Hung WMI:** pip, venv and Blender freeze. Put the `sitecustomize.py` workaround on
  `PYTHONPATH` (recipe in `site/README.md`). Blender also needs `--python-use-system-env`.
- **Low resources:**
  - RAM: about 2.3 GB free, and Claude Code kills background shells under memory pressure.
  - Disk: C: 2.7 GB free, D: 5.4 GB free.
  - Rules: keep at most 2 subagents running at once, and no large downloads.
- **Browser:** the Chrome extension can't connect (account mismatch). QA uses Playwright
  with system Edge (`channel="msedge"`).
- **Dev server:** `cd site && npx vite --port 5179 --strictPort --host 127.0.0.1`. If it
  says another Vite process holds the lock, the old one is still serving: just use it.
- **Commits:** author is Sirjan, with no co-author or AI trailer (global CLAUDE.md). Commit
  on `website-prototype`; never push without being asked.

## 4. Workstreams (one subagent each)

**File ownership is strict: a file belongs to one workstream.** `src/styles.css` is shared,
so W2 puts all new motion CSS in a new `src/motion.css` (imported from `main.ts`), and W4
edits only the theme block and `:root` tokens. Run agents with `isolation: "worktree"` when
two run at once, and merge their branches one at a time.

| ID | Goal | Owns | Depends on | Suggested agent |
|---|---|---|---|---|
| W1 | Content: `/report` (real `cassandra demo` HTML) and an `/audit` landing page; copy pass on every page | `report.html`, `audit.html`, copy in the other pages, `vite.config.ts` inputs | Answers to questions 1.2 and 1.3 | `general-purpose` with the `human-writing` skill |
| W2 | Phase B: custom SVG motion, one idea per section (plan §4B) | `src/motion.ts`, `src/motion.css`, `public/svg/*` | Theme picked (W4) | `engineering-frontend-developer` |
| W3 | Phase C: compress the GLB (meshopt), paper normal map, a turntable for low-end mobile | `blender/*`, `public/models/*`, loader code in `hero3d.ts` | none | `blender-addon-engineer` |
| W4 | Apply the chosen theme as the default; delete the unused theme blocks; fix contrast | `:root` tokens and the theme block in `styles.css`, `theme-color` meta | Answer to question 1.1 | `design-ui-designer` |
| W5 | Phase D: deploy, sitemap, robots, absolute share-card URLs, canonical tags | `public/robots.txt`, `public/sitemap.xml`, deploy config | D1 domain | `engineering-devops-automator` |
| W6 | QA gate: `scripts/qa/check.py`, the vibecoded-tells scan, Lighthouse on mobile; report only, no edits | none (read-only) | After each merge | `design-ui-finish-gate-reviewer`, then `testing-reality-checker` |

**Order:**
1. Ask the four questions.
2. W4 and W3 in parallel.
3. W1 and W2 in parallel, each in its own worktree.
4. W6 after each merge.
5. W5 last, once the domain exists.

## 5. Prompt skeleton for every subagent
Each agent starts cold. Give it:
- the goal and the files it owns (from the table)
- this file's sections 2 and 3
- the acceptance criteria below

Shared rules, pasted into every prompt:
- No em dashes, no emoji icons, no purple, no small monospace labels above headings.
- No invented numbers. Every figure must come from EVIDENCE.md on `origin/main`.
- Every link and button must work, or not be there.
- One idea per section. Keep the homepage under 750 words.
- Every animation has a reduced-motion path. No scroll-jacking.
- Don't touch files you don't own. Don't commit; report the diff instead.
- Done means `python site/scripts/qa/check.py` prints `ALL CHECKS PASSED`, plus screenshots
  of what changed, at desktop 1440 and mobile 390.

## 6. Definition of done for the session
- Sirjan has seen before and after screenshots of every changed section, and said yes.
- QA passes, Lighthouse on mobile is 90 or more in all four categories (target 95), and the
  tells scan is clean.
- The plan's launch checklist is updated (ticks plus remaining blockers).
- A session note goes in `docs/sessions/`. Commits on `website-prototype` are authored by
  Sirjan only.
