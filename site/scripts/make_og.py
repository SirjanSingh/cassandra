"""Render the social card (public/og.png, 1200x630) from the live hero.

Needs the dev server running (npm run dev -- --port 5179). Freezes the hero story at the
moment the correction is visible (?t=8.5, paper theme), hides everything around the stage
(the canvas is transparent and the stage overlaps the headline column), screenshots the
stage at 2x, then lays it out next to the headline with the site's own fonts.

  python scripts/make_og.py [http://127.0.0.1:5179]
"""
import base64
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5179"
SITE = Path(__file__).resolve().parent.parent
# embedded as a data URL: a page made with set_content can't fetch the dev server's font (CORS)
_FONT_FILE = SITE / "node_modules/@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2"
FONT = "data:font/woff2;base64," + base64.b64encode(_FONT_FILE.read_bytes()).decode()

with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge", headless=True)
    pg = b.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=2)
    pg.goto(f"{BASE}/?theme=paper&t=8.5", wait_until="networkidle")
    pg.wait_for_timeout(3000)
    pg.evaluate("""() => {
      let el = document.getElementById('stage');
      while (el && el !== document.body) {
        for (const sib of el.parentElement.children) if (sib !== el) sib.style.visibility = 'hidden';
        el = el.parentElement;
      }
    }""")
    pg.wait_for_timeout(300)
    stage_png = pg.locator("#stage").screenshot()
    stage = "data:image/png;base64," + base64.b64encode(stage_png).decode()

    card = b.new_page(viewport={"width": 1200, "height": 630}, device_scale_factor=1)
    card.set_content(f"""<!doctype html><html><head><style>
      @font-face {{ font-family: S; src: url({FONT}) format('woff2'); font-weight: 100 900; }}
      * {{ margin: 0; box-sizing: border-box; }}
      body {{ width: 1200px; height: 630px; background: #fafaf8; font-family: S, sans-serif; color: #0c0e12;
             display: grid; grid-template-columns: 480px 1fr; gap: 12px; padding: 56px 0 48px 64px; overflow: hidden; }}
      .brand {{ display: flex; align-items: center; gap: 12px; font-weight: 700; font-size: 28px; }}
      h1 {{ margin-top: 64px; font-size: 52px; line-height: 1.04; letter-spacing: -0.035em; font-weight: 700; }}
      p {{ margin-top: 26px; font-size: 22px; line-height: 1.4; color: #5b616b; }}
      .stage {{ align-self: center; width: 112%; }}
      .stage img {{ display: block; width: 100%; }}
    </style></head><body>
      <div>
        <div class="brand">
          <svg width="34" height="34" viewBox="0 0 32 32"><line x1="2" y1="16" x2="7.4" y2="16" stroke="#0f1218" stroke-width="2.4" stroke-linecap="round"/><line x1="24.6" y1="16" x2="30" y2="16" stroke="#0f1218" stroke-width="2.4" stroke-linecap="round"/><circle cx="16" cy="16" r="8.6" fill="none" stroke="#0f1218" stroke-width="2.4"/><line x1="11.3" y1="18.8" x2="20.7" y2="18.8" stroke="#E8432A" stroke-width="2.4" stroke-linecap="round"/></svg>
          Cassandra
        </div>
        <h1>Your bot had the right data. It told the customer something else.</h1>
        <p>Checks each answer against what the bot's tools returned. Open source.</p>
      </div>
      <div class="stage"><img src="{stage}"></div>
    </body></html>""")
    card.wait_for_timeout(800)
    out = SITE / "public" / "og.png"
    card.screenshot(path=str(out))
    print(out, out.stat().st_size, "bytes")

    # apple-touch-icon from the favicon SVG
    icon = b.new_page(viewport={"width": 180, "height": 180})
    svg = (SITE / "public" / "favicon.svg").read_text()
    icon.set_content(f"<html><body style='margin:0'>{svg.replace('<svg ', '<svg width=180 height=180 ')}</body></html>")
    icon.screenshot(path=str(SITE / "public" / "apple-touch-icon.png"), omit_background=True)
    b.close()
