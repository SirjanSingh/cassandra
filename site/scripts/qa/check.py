"""Site QA in headless Edge (Playwright, system msedge; no browser download needed).

  python scripts/qa/check.py [--base http://127.0.0.1:5179] [--out qa-out] [--themes paper,ink]

Needs the dev server (npm run dev -- --port 5179 --strictPort). Exits 1 on any failure.
Checks: every page loads with 0 console errors; internal links and #anchors resolve;
tabs (click + arrow keys); copy button; FAQ opens; count-up ends on the real number;
hero desk scene renders (live, and with WebGL off; a still frame with reduced motion);
homepage word count. Screenshots: hero frozen at story seconds, full pages, mobile, per theme
(Paper and Ink, forced with ?theme=paper|ink).

On Sirjan's laptop, if Python hangs at startup (hung WMI), run with
PYTHONPATH=<dir containing the sitecustomize.py WMI workaround>; see site/README.md.
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path
from urllib.request import urlopen

from playwright.sync_api import sync_playwright

PAGES = ["/", "/evidence.html", "/data.html", "/pricing.html", "/404.html"]
WORD_BUDGET = 750  # homepage words, excluding nav and footer


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://127.0.0.1:5179")
    ap.add_argument("--out", default="qa-out")
    ap.add_argument("--themes", default="paper,ink")
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    fails: list[str] = []
    errors: list[str] = []

    def watch(pg, tag):
        pg.on("pageerror", lambda e: errors.append(f"[{tag}] pageerror {e}"))
        pg.on("console", lambda m: errors.append(f"[{tag}] {m.type}: {m.text}") if m.type in ("error", "warning") else None)

    with sync_playwright() as p:
        b = p.chromium.launch(channel="msedge", headless=True)
        ctx = b.new_context(viewport={"width": 1440, "height": 900})
        ctx.grant_permissions(["clipboard-read", "clipboard-write"], origin=a.base)
        pg = ctx.new_page()
        watch(pg, "desktop")

        # ---- pages, links, anchors
        for path in PAGES:
            pg.goto(a.base + path, wait_until="networkidle")
            hrefs = set(pg.eval_on_selector_all("a[href]", "els => els.map(e => e.getAttribute('href'))"))
            for h in sorted(hrefs):
                if h.startswith("#") and len(h) > 1 and pg.locator(h).count() != 1:
                    fails.append(f"{path}: anchor {h} missing")
                elif h.startswith("/"):
                    target, _, frag = h.partition("#")
                    if urlopen(a.base + (target or "/")).status != 200:
                        fails.append(f"{path}: {h} not 200")
            print(f"page {path}: {len(hrefs)} links checked")

        # ---- homepage word count
        pg.goto(a.base + "/", wait_until="networkidle")
        text = pg.evaluate("""() => { const c = document.body.cloneNode(true);
            c.querySelectorAll('nav, header, footer, script, style, svg').forEach(e => e.remove());
            return c.innerText; }""")
        words = len(re.findall(r"[A-Za-z0-9$%'.,-]+", text))
        print(f"homepage words: {words} (budget {WORD_BUDGET})")
        if words > WORD_BUDGET:
            fails.append(f"homepage has {words} words, budget {WORD_BUDGET}")

        # ---- interactions
        pg.click("#t-sdk")
        if not (pg.is_visible("#p-sdk") and not pg.is_visible("#p-scan")):
            fails.append("tab click")
        pg.focus("#t-sdk")
        pg.keyboard.press("ArrowRight")
        if not pg.is_visible("#p-http"):
            fails.append("tab arrow key")
        pg.click(".hero .copy")
        clip = pg.evaluate("navigator.clipboard.readText()")
        if "cassandra" not in clip:
            fails.append("copy button")
        pg.locator("#faq summary").first.click()
        if not pg.locator("#faq details").first.evaluate("d => d.open"):
            fails.append("faq open")
        pg.locator("#proof").scroll_into_view_if_needed()
        pg.wait_for_timeout(1800)
        counts = pg.eval_on_selector_all("#proof [data-count]", "els => els.map(e => [e.dataset.count, e.textContent])")
        if any(c != t for c, t in counts):
            fails.append(f"count-up did not land on real numbers: {counts}")
        print("interactions ok" if not any(f.startswith(("tab", "copy", "faq", "count")) for f in fails) else "interactions FAILED")

        # ---- screenshots per theme
        for theme in a.themes.split(","):
            q = f"theme={theme}&"
            for t in (1.2, 8.5):
                pg.goto(f"{a.base}/?{q}t={t}", wait_until="networkidle")
                pg.wait_for_timeout(2500)
                pg.screenshot(path=str(out / f"{theme}_hero_{t}.png"))
            scene = pg.get_attribute("#stage", "data-scene")
            slips = pg.eval_on_selector_all("#stage .dk-slip", "els => els.length")
            print(f"theme {theme}: scene={scene} slips={slips}")
            if scene != "live" or slips < 1:
                fails.append(f"theme {theme}: hero desk did not render ({scene}, {slips} slips)")
            pg.goto(f"{a.base}/?{q}", wait_until="networkidle")
            h = pg.evaluate("document.body.scrollHeight")
            for y in range(0, h, 450):
                pg.evaluate(f"window.scrollTo(0,{y})")
                pg.wait_for_timeout(110)
            pg.wait_for_timeout(1500)
            pg.screenshot(path=str(out / f"{theme}_home_full.png"), full_page=True)

        # ---- mobile
        m = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        mp = m.new_page()
        watch(mp, "mobile")
        mp.goto(a.base + "/", wait_until="networkidle")
        mp.wait_for_timeout(2500)
        mp.screenshot(path=str(out / "mobile_hero.png"))
        if mp.evaluate("document.documentElement.scrollWidth") > 390:
            fails.append("mobile: horizontal overflow")

        # ---- reduced motion
        r = b.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
        rp = r.new_page()
        watch(rp, "reduced")
        rp.goto(a.base + "/", wait_until="networkidle")
        rp.wait_for_timeout(2500)
        rp.screenshot(path=str(out / "reduced_hero.png"))
        still = rp.evaluate("""() => {
            const s = document.getElementById('stage');
            const imp = s && s.querySelector('.dk-imprint');
            return [s && s.dataset.scene, imp ? getComputedStyle(imp).opacity : null];
        }""")
        if still != ["still", "1"]:
            fails.append(f"reduced motion: hero is not the finished still frame ({still})")
        b.close()

        # ---- no WebGL
        nb = p.chromium.launch(channel="msedge", headless=True, args=["--disable-webgl", "--disable-3d-apis"])
        np_ = nb.new_page(viewport={"width": 1440, "height": 900})
        watch(np_, "nowebgl")
        np_.goto(a.base + "/", wait_until="networkidle")
        np_.wait_for_timeout(2500)
        if np_.get_attribute("#stage", "data-scene") != "live":
            fails.append("hero desk did not render with WebGL off")
        np_.locator("#stage").screenshot(path=str(out / "nowebgl_stage.png"))
        nb.close()

    fails += errors
    print(f"\nscreenshots: {out.resolve()}")
    if fails:
        print("FAILURES:")
        for f in fails:
            print("  -", f)
        return 1
    print("ALL CHECKS PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(main())
