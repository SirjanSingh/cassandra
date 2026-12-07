# Website v1 plan

*Written 2026-12-08, after the prototype in `site/`. Product facts come from `origin/main`
(0.4.0): `docs/STRATEGY.md`, `docs/ROADMAP.md`, `docs/EVIDENCE.md`. Hour figures are my
estimates, not measurements.*

## 1. What v1 is for

Two visitors, two actions. Everything on the site serves one of them.

| Visitor | Arrives from | The one thing we want them to do |
|---|---|---|
| The engineer who built the bot | GitHub, HN, a teammate's link | Run `cassandra demo`, then `cassandra scan` on their own logs |
| The person who owns bot quality (CX lead, founder) | Our outreach messages (`docs/OUTREACH.md`) | Ask for an Answer Audit |

**How we'll know it works, without analytics.** The site promises no cookies and no
analytics:
- Audit requests: count the emails.
- Engineer interest: GitHub's traffic page shows referrers and clones.

If we later want page analytics, use a cookieless tool (Plausible, or self-hosted Umami),
and change the footer line on the same day.

## 2. Decisions only the founders can make (blocking)

| # | Decision | Why it blocks | My suggestion |
|---|---|---|---|
| D1 | Company name and domain | Logo, email, share-card URLs, footer, launch posts | Decide between Cassandra-as-product-only and one of the shortlisted company names (Assay, Priam, Fiducial). Check the .com and trademark before anything else |
| D2 | Contact address and channel | The audit CTA is a placeholder | A real inbox on the domain, plus a Cal.com link for the 30-minute call. No log uploads through the site |
| D3 | Show prices publicly? | `pricing.html` shows the $750 audit; Guard says "Coming soon" (applied 2026-12-08 as my call) | Keep the $750 audit public (it qualifies leads). Keep Guard unpriced until a pilot runs |
| D4 | Audit data-handling promises | `data.html` has a draft marked as such | Agree on retention (30 days?), who sees logs, NDA/DPA. Then remove the draft label |
| D5 | Free audits for 3 teams | Hero and pricing say so | Keep while it's true. Remove the line the day the third one is booked |

## 3. Product blockers the site depends on

1. **Publish 0.4.0 to PyPI and yank 0.3.0.** PyPI still serves the old meta-agent. Today
   the site installs from git, and that line was verified in a clean venv on 2026-12-08. After
   publishing, switch every install line to `pip install cassandra-ai` and delete the note.
2. **GitHub repo:** set a description (the one-liner) and point the homepage at the new
   domain. The homepage field currently points at a dead ngrok URL.
3. **Merge `claude/report-redaction`** if it's ready. Then the site can say "personal
   details are hidden in reports by default", which matters to audit buyers. Until it's
   merged, the site must not say it.

## 4. Work, in order

### Phase A: content complete (~8 to 10 h)
Done 2026-12-08: the homepage was cut to 574 words, pricing moved to `pricing.html`, and
limits went into a 4-question FAQ. The QA script fails above 750 words.
- **`/report` sample page:** host the real `cassandra demo` HTML report (regenerated at
  build time from the released package), linked from the report section. It's the most
  convincing thing we have, and it's real output.
- **`/audit` page:** a direct landing page for outreach messages. What you send, what you
  get, the qualifying question, how data is handled (from D4), the contact (D2).
- **Docs:** keep linking the GitHub README for v1. A docs site is v1.1, once people ask
  questions the README doesn't answer.
- **Privacy note and terms:** only when a form or analytics exists. Until then the data page
  and the footer line are accurate, and fake legal pages would be worse than none.
- **Copy pass with `human-writing`:** check every number against EVIDENCE.md again on the
  day of launch.

### Phase B: the motion session, custom SVG (~8 to 12 h, its own session)
Replace the prototype's CSS reveals with drawn, story-driven animation. One idea per section:
1. **Proof marks draw themselves:** the section marks (dele, caret, circle, equals) as
   hand-drawn SVG paths with pen-pressure width, drawn on scroll.
2. **Hero:** the strike becomes a real pen path, not a straight line. The margin note is
   written stroke by stroke, and the connector arrow draws toward "UPS".
3. **"The quiet failure":** the three cases play in sequence. Each wrong word is struck
   only after its data panel's value lights up.
4. **The four checks:** each ledger glyph animates what that check does (the action check's
   tick is crossed out, the caret is inserted, the circle closes, the claim splits into lines).
5. **Benchmark:** the 88-tick track becomes literal. Each tick is one bad answer, and 38
   turn red one by one for the claim check versus 8 for the judge.
6. **Report:** the bar segments count up, and the finding card slides out of the sheet.

Rules:
- Every animation still works with reduced motion (it shows the final state).
- No scroll-jacking, and nothing loops except the hero.
- Use GSAP only if hand-written WAAPI gets unwieldy.

### Phase C: 3D and assets (~4 to 6 h)
- **Compress `loupe.glb`** (449 KB) with meshopt or Draco; expect well under 100 KB.
  Load three.js only when the hero is visible (it's already a separate chunk, 146 KB gzip).
- **Blender:**
  - a paper normal map, so the sheet has fibre under raking light;
  - a turntable frame sequence of the loupe for low-end mobile, in place of live WebGL;
  - one share card per page (`scripts/make_og.py` already does the home page).
- Keep the procedural loupe as the fallback: same profile, zero download.

### Phase D: ship (~4 h)
- **Hosting:** Cloudflare Pages or GitHub Pages. Both serve a root `404.html` for unknown
  paths (verified in their docs on 2026-12-08). A custom domain is required, not
  `*.pages.dev`. My pick: Cloudflare Pages. Before choosing, confirm the free-tier limits,
  custom-domain setup and per-branch preview deploys on each pricing page (not checked yet).
  Cloudflare's debugging docs note that zone-level caching on a proxied custom domain can
  serve stale assets after a deploy, so leave caching rules off at first.
- Absolute `og:image` URLs and canonical tags, plus `sitemap.xml` and `robots.txt`.
- **Lighthouse targets:** 95+ on performance, accessibility and best practices, on mobile.
- One real-browser pass on Chrome, Safari (iOS) and Firefox. The 2026-12-08 checks were
  headless Edge only, because the Chrome extension couldn't connect.

## 5. Using the DGX (only where it beats the laptop)

Check quota live first (`quota -s`). It was about 8.6 GB free on 2026-11-26 and has been
near full since.

| Job | Why the DGX | Size |
|---|---|---|
| Blender Cycles frame sequences (turntable, a 10 s hero clip) | GPU time; the laptop's RTX 4050 is fine for stills but slow for sequences | Portable Blender ~400 MB in `~`, renders to `/tmp` then copy off (reboots wipe `/tmp`) |
| Voiceover for a 45 to 60 s launch clip | Breeze-TTS-2 is already set up there (`~/tts/dl.sh`) | 7.2 GB of weights: only if quota allows, then delete again |
| Claim check on a local open model, for a "runs fully local" number | Would let the site say "nothing leaves your network" with a measured quality figure | A new EVIDENCE.md entry first; the site quotes it only after that |

## 6. Launch checklist
- [ ] D1 to D5 decided, and the draft labels removed
- [ ] 0.4.0 on PyPI; install lines switched; GitHub description and homepage set
- [ ] Every number on every page matches EVIDENCE.md (method and caveat linked)
- [ ] Vibecoded-tells scan passes (`~/.claude/radar/notes/vibecoded-website-tells.md`)
- [ ] Every link and button works (the Playwright link check in the prototype session)
- [ ] Reduced motion, no WebGL, mobile 390 px, keyboard-only: all checked
- [ ] Custom domain, absolute share-card URL, 404 served by the host

## 7. Not in v1
Blog, docs site, logins, dashboards, a pricing calculator, customer logos, testimonials or
usage counts. Logos and testimonials come only after real audits, with written permission.
