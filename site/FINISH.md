# Loops variant: build and deploy

This branch (`site-loops`) is the site from `website-prototype` with the Blender loops wired in:

- The hero's 3D desk (`#stage`) is removed. A looping video sits behind the headline instead
  (16x9 on wide screens, 9x16 on phones).
- A "How it works" row of three square loops (reads, checks, holds) sits between the hero and
  the problem section.
- Renders: `public/media/loops/` (webm first, mp4 second, jpg posters), from commit
  "Add GPU renders of the Cassandra website loops" in paaji-video-kit.
- Wiring: `public/loops/loops.js` and `public/loops/loops.css`. Videos are muted, looped,
  inline, lazy-loaded below the fold, and reduced-motion visitors get the jpg poster only.

## Deploy (preview first)

The Vercel project is `cassandra-site` (team `sirjansinghs-projects`). It has no Git link, so
deploys are CLI uploads of the built `dist` folder. In a cloud session, set `VERCEL_TOKEN` first.

```bash
cd site
npm ci
npm run build                      # type-check + static build into site/dist
cd dist
npx vercel link --yes --project cassandra-site --scope sirjansinghs-projects --token "$VERCEL_TOKEN"
npx vercel deploy --token "$VERCEL_TOKEN"          # preview URL, production untouched
```

Look at the preview on a laptop and a phone. Only when it looks right:

```bash
npx vercel deploy --prod --token "$VERCEL_TOKEN"
```

## Things to know

- The source here is the `website-prototype` tip from 9 Dec 2026. Production was deployed from a
  build on 10 Dec, so small differences are possible (for example `public/og.png` differs from the
  live share card).
- `feature-reads` has a visible jump at its loop point. A note for the render session is in the
  Cassandra loops render notes.
- No build was run on this branch before pushing, so the first `npm run build` is the check.
