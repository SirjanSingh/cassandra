# Cassandra website (prototype)

Product site for `cassandra-ai`: the answer checker on `main` (0.4.0), not the retired
Phoenix meta-agent demo in `web/`.

```bash
cd site
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + static build into site/dist
```

## Pages

| File | What |
|---|---|
| `index.html` | Hero, the quiet failure, four checks, proof (real report + benchmark), use it, FAQ, audit CTA. Budget: 750 words |
| `evidence.html` | Every number with method and caveats, from `docs/EVIDENCE.md` on `main` |
| `data.html` | Where data goes in each mode. The audit sentence still needs founder sign-off (D4) |
| `pricing.html` | Open source / Answer Audit / Guard (coming soon) |
| `404.html` | Not-found page, served by the host for unknown paths |

The v1 plan is in `docs/WEBSITE_V1_PLAN.md`.

## Pieces

- `src/hero3d.ts`: Three.js hero. A loupe reads the bot's answer, checks the order data,
  strikes the wrong word. `?t=7.5` freezes the loop at that second (screenshots, social cards).
  Reduced motion gets one still frame; no WebGL gets the 2D sheet.
- `src/sound.ts` + `public/sfx/`: two synthesized sounds, off by default
  (`python scripts/make_sfx.py public/sfx` regenerates them).
- `blender/loupe.py`: builds the loupe the hero uses (`public/models/loupe.glb`) and a
  transparent poster render (the no-WebGL fallback uses it as `loupe-poster.webp`). If the
  GLB fails to load, `hero3d.ts` builds the same loupe from the same profile.
  `blender -b --factory-startup --python blender/loupe.py -- public/models`
  On Sirjan's laptop the Windows WMI service hung on 2026-12-08, and every Python 3.12+
  process that asks for platform info froze (pip, venv, Blender). The workaround is a
  `sitecustomize.py` that makes `platform._wmi_query` raise `OSError`, put on `PYTHONPATH`.
  Blender also needs `--python-use-system-env` to honour that.
- `scripts/make_og.py`: renders `public/og.png` (share card) and `apple-touch-icon.png`
  from the live hero. Needs the dev server on port 5179.
- `404.html`: "This page isn't in the data." with the missing path struck out.

## QA

`python scripts/qa/check.py --out qa-out` (dev server on 5179). It checks links, interactions,
both themes (`?theme=paper`, `?theme=ink`), mobile overflow, reduced motion, the no-WebGL
fallback, console errors and the 750-word homepage budget, and saves screenshots.

## Themes

Two themes, Paper (light) and Ink (dark), defined as tokens at the top of `src/styles.css`.
An inline script in each page's `<head>` sets `<html data-theme>` before first paint:
`?theme=paper|ink` wins, then the visitor's choice in `localStorage` (`cassandra-theme`), then
`prefers-color-scheme`. `src/theme.ts` wires the nav toggle (`#theme`), keeps
`<meta name="theme-color">` in step and fires a `themechange` event on `document`. The 3D hero
reads `--ink`, `--red`, `--marker` and `--sheet`, so those token names stay.

## Rules this site follows

Every number comes from `docs/EVIDENCE.md` with its caveat. No logos, testimonials or
counts we don't have. No em dashes, no emoji icons, no purple. Every link resolves.
