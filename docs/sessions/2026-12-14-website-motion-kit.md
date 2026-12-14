# 2026-12-14: website motion kit

**What changed:** added `website/`, a motion kit for the product site: a Blender hero loop and
three feature loops (rendered on a V100, webm + mp4 + posters in `website/media/`), a live
trace panel and a results block as plain HTML/CSS/JS, an OG image, and a demo landing page
(`website/web/demo/index.html`). The Blender sources are in `website/blender/`.

**Why:** test assets for the product website.

**Files:** `website/**` only. Nothing in `cassandra_ai/` changed, and the wheel still ships
only `cassandra_ai/`.

**Numbers:** the results block shows 43% vs 9% with the RAGTruth caveat and a link to
`docs/EVIDENCE.md`, which is where those numbers come from. The refund trace is labelled
an illustrative example.

**Verified:** opened the demo page in headless Chromium with no console errors, checked
stills from every loop, and confirmed the loop seam frames match.
