# Cassandra website motion kit

Test motion graphics and drop-in sections for Cassandra's product site. One look throughout:
near-black, glass, cool white light, and **one amber accent that always means "caught"**.
No stock footage, no AI imagery: the 3D is built in Blender from code, the rest is real-looking UI in HTML.

Open `web/demo/index.html` in a browser to see every piece in place on a sample landing page.

## What goes where

| # | Asset | Files | Where on the site |
|---|---|---|---|
| 1 | **Hero loop "the checkpoint"** (Blender, 6 s seamless) | `media/hero-checkpoint-16x9.{webm,mp4,jpg}`, `-9x16` for phones | Full-width behind the headline. Glass answer cards pass through a lens; every third is flagged amber and pulled out of the line. |
| 2 | **Live trace panel** (HTML/CSS/JS, no video) | `web/trace-panel/` | "How it works" section. A real-looking agent trace types in; Cassandra flags "processed" vs `"pending"`. Edit the `TRACE` object to change the story. |
| 3 | **Feature loops** (Blender, 5 s square) | `media/feature-{reads,checks,holds}.{webm,mp4,jpg}` | Three feature cards: reads every tool output / checks each claim / flags before it ships. |
| 4 | **Proof stats + badge** (HTML/CSS/JS) | `web/proof-stats/` | Results section: 43% vs 9% bars that fill on scroll, plus the hackathon 1st-place badge. The note links to docs/EVIDENCE.md. |
| 5 | **Social preview** | `media/og-image.jpg` (1200×630), source in `og/` | `<meta property="og:image">` and Twitter card. |
| — | Lazy video helper | `web/lazy-video.js` | Loads feature loops only when near the screen, pauses off-screen videos, keeps posters for reduced-motion users. |
| — | Blender sources | `blender/` | Re-render at any size or colour. `render_all.sh` does everything (`--gpu` for NVIDIA). |

## Embedding

Hero (poster shows first, so it doesn't hurt page speed):

```html
<video autoplay muted loop playsinline preload="metadata" poster="/media/hero-checkpoint-16x9.jpg" aria-hidden="true">
  <source src="/media/hero-checkpoint-9x16.webm" type="video/webm" media="(max-width: 700px)">
  <source src="/media/hero-checkpoint-9x16.mp4"  type="video/mp4"  media="(max-width: 700px)">
  <source src="/media/hero-checkpoint-16x9.webm" type="video/webm">
  <source src="/media/hero-checkpoint-16x9.mp4"  type="video/mp4">
</video>
```

Put a dark gradient over the top ~40% so the headline stays readable (see `.hero::after` in the demo).
Note: `<source media>` is honoured by Chrome, Safari and Firefox (re-added in 2023); if a browser ignores it, it simply plays the 16:9 file.

Feature card:

```html
<video muted loop playsinline preload="none" poster="/media/feature-checks.jpg" data-src="/media/feature-checks"></video>
<script src="/web/lazy-video.js"></script>
```

Trace panel: `<link rel="stylesheet" href="trace-panel.css"> <div class="cx-trace" data-cx-trace></div> <script src="trace-panel.js"></script>`

React / Next.js: the snippets are plain DOM, so drop the markup into a component and load the script in a `useEffect`,
or ask for a React port.

## Changing colours

- Web: CSS variables at the top of each `.css` (`--cx-amber`, `--cx-cool`, ...).
- 3D: the palette block at the top of `blender/hero_checkpoint.py` and `blender/feature_loops.py`, then re-render.

## Before publishing

- The refund story (₹2,499, order #A1043) is an illustrative example. Keep the "illustrative example" label or swap in a real trace.
- The 43% / 9% figures and caveat come from docs/EVIDENCE.md (RAGTruth test split). Per the repo rule, never show a number that is not in that file.
