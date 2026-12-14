# 2026-12-14: site-loops branch

Scope: a variant of the product site with the Blender loops in place of the 3D desk, for Sirjan
to compare and deploy from a cloud session.

Changes (branch `site-loops`, from `website-prototype` 392a3ad):
- `site/index.html`: removed `#stage` (the desk never mounts, `main.ts` checks for it), added the
  hero video, a "How it works" row of three feature loops, `loops.css`, poster preloads and
  `loops.js`.
- `site/public/media/loops/`: 15 render files (webm, mp4, jpg) from paaji-video-kit commit 1442914.
- `site/public/loops/`: the wiring script and styles.
- `site/FINISH.md`: build and deploy steps, preview first.

Verification: the same wiring was checked on a Vercel preview of the live build (desktop and
phone widths). This source build was not run here; run `npm run build` before deploying.

Open: `feature-reads` loop seam; production deploy waits on Sirjan.
