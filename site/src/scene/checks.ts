// "Four checks": one small living drawing per check, on the same night desk as the hero.
// Each replaces the row's text sample (.sample[data-act]) and acts its check out in a loop
// while it is on screen; a tap hurries it. Reduced motion: each shows its finished frame.
//
//   strike  Action check      the reply says done; the call runs down the wire, the tool sparks
//                             and returns 503, and "cancelled" is struck
//   caret   Tool-call rule    the loupe searches the tool-results tray, finds it empty, and a
//                             caret goes in after "Monday" with "no tool said"
//   ring    Numbers and times the loupe reads the receipt line by line, no fee in it, "€80" ringed
//   split   Claim by claim    the sentence tears into its claims, each checked: tick, strike, tick
//
// No numbers here that the page does not already show.
import "./desk.css";
import "./checks.css";
import { Clock, done, restWhenOff, tapToHurry } from "./clock";
import { sound } from "../sound";

const NS = "http://www.w3.org/2000/svg";
const VW = 240;
const VH = 156;

function el<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
  parent?: Element,
): SVGElementTagNameMap[K] {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  parent?.appendChild(n);
  return n;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Lay text runs one after another; returns each run's text node and box. */
function runs(parent: Element, parts: string[], x: number, y: number, cls: string) {
  let cx = x;
  return parts.map((p) => {
    const t = el("text", { x: cx, y, class: cls }, parent);
    t.textContent = p;
    const w = t.getComputedTextLength();
    const fs = parseFloat(getComputedStyle(t).fontSize) || 13;
    const box: Box = { x: cx, y: y - fs * 0.8, w, h: fs * 1.05 };
    cx += w;
    return { t, box };
  });
}

function hideStroke(p: SVGGeometryElement) {
  const len = p.getTotalLength();
  p.style.strokeDasharray = `${len} ${len}`;
  p.style.strokeDashoffset = `${len}`;
  return len;
}

const strikeD = (b: Box) => {
  const y = b.y + b.h * 0.55;
  return `M${b.x - 2} ${y + 1} C ${b.x + b.w * 0.35} ${y - 1.5}, ${b.x + b.w * 0.7} ${y + 2}, ${b.x + b.w + 3} ${y - 0.5}`;
};
const ringD = (b: Box) => {
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const rx = b.w / 2 + 7;
  const ry = b.h / 2 + 5;
  return `M${cx - rx * 0.2} ${cy - ry} C ${cx + rx * 1.1} ${cy - ry * 1.05}, ${cx + rx * 1.08} ${cy + ry * 1.1}, ${cx} ${cy + ry} C ${cx - rx * 1.1} ${cy + ry}, ${cx - rx * 1.12} ${cy - ry * 0.9}, ${cx - rx * 0.05} ${cy - ry * 1.12}`;
};

// ------------------------------------------------------------------ the desk under every tile
let uid = 0;
function desk(svg: SVGSVGElement) {
  const id = `vg-pool-${uid++}`;
  el("defs", {}, svg).innerHTML = `
    <radialGradient id="${id}" cx="0.62" cy="0.3" r="0.75">
      <stop offset="0" stop-color="#ffd59a" stop-opacity="0.2"/>
      <stop offset="0.5" stop-color="#f6b866" stop-opacity="0.07"/>
      <stop offset="1" stop-color="#f6b866" stop-opacity="0"/>
    </radialGradient>`;
  el("rect", { width: VW, height: VH, class: "dk-wood" }, svg);
  const grain = el("g", { class: "dk-grain" }, svg);
  for (let i = 0; i < 4; i++) {
    const y = 20 + i * 40;
    el("path", { d: `M-5 ${y} C 80 ${y - 4}, 160 ${y + 5}, 245 ${y - 2}` }, grain);
  }
  el("rect", { width: VW, height: VH, fill: `url(#${id})` }, svg);
}

function paper(parent: Element, b: Box, cls = "vg-paper") {
  el("rect", { x: b.x + 2, y: b.y + 4, width: b.w, height: b.h, rx: 3, class: "vg-shadow" }, parent);
  return el("rect", { x: b.x, y: b.y, width: b.w, height: b.h, rx: 3, class: cls }, parent);
}

function loupe(parent: Element, r = 17) {
  const g = el("g", { class: "vg-loupe" }, parent);
  el("rect", { x: r - 2, y: -4, width: r * 1.3, height: 8, rx: 4, class: "dk-loupe-handle", transform: "rotate(45)" }, g);
  el("circle", { r, class: "dk-loupe-glass" }, g);
  el("circle", { r, class: "vg-loupe-rim" }, g);
  return g;
}
const at = (x: number, y: number) => `translate(${x}px, ${y}px)`;

// ------------------------------------------------------------------ a tile: svg, clock, loop
type Scene = (layer: SVGGElement, c: Clock, still: boolean) => Promise<void>;

function tile(sample: HTMLElement, label: string, scene: Scene, reduce: boolean, lead = 0) {
  const wrap = document.createElement("div");
  wrap.className = "vg";
  wrap.setAttribute("role", "img");
  wrap.setAttribute("aria-label", label);
  const svg = el("svg", { viewBox: `0 0 ${VW} ${VH}`, class: "dk", "aria-hidden": "true" });
  wrap.appendChild(svg);
  sample.replaceWith(wrap);
  desk(svg);
  const clock = new Clock(el("g", {}, svg));

  if (reduce) {
    void scene(el("g", {}, svg), clock, true);
    return;
  }
  tapToHurry(wrap, clock);
  restWhenOff(wrap, clock);
  (async () => {
    await clock.wait(lead); // tiles start out of step, so they never all go blank at once
    for (;;) {
      const layer = el("g", {}, svg);
      await scene(layer, clock, false);
      await clock.wait(1900);
      await done(clock.anim(layer, [{ opacity: 1 }, { opacity: 0 }], { duration: 380 }));
      layer.remove();
      await clock.wait(300);
    }
  })();
}

/** Draw a stroke on the clock (or show it drawn, when still). */
async function draw(c: Clock, p: SVGGeometryElement, ms: number, still: boolean) {
  const len = hideStroke(p);
  if (still) {
    p.style.strokeDashoffset = "0";
    return;
  }
  await done(c.anim(p, [{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: ms, easing: "cubic-bezier(.55,.05,.25,1)" }));
}
async function slideIn(c: Clock, n: SVGElement, dx: number, still: boolean) {
  if (still) return;
  await done(c.anim(n, [{ transform: `translate(${dx}px, 0)`, opacity: 0 }, { transform: "translate(0, 0)", opacity: 1 }], { duration: 520, easing: "cubic-bezier(.2,.7,.2,1)" }));
}

// ------------------------------------------------------------------ 1. Action check
const actionCheck: Scene = async (L, c, still) => {
  // the tool, bottom right, wired to the reply
  const wire = el("path", { d: "M100 56 C 100 100, 120 118, 150 118", class: "vg-wire" }, L);
  const box = el("g", {}, L);
  el("rect", { x: 152, y: 98, width: 78, height: 46, rx: 9, class: "vg-shadow" }, box);
  el("rect", { x: 150, y: 94, width: 78, height: 46, rx: 9, class: "dk-machine-body" }, box);
  const lab = el("text", { x: 159, y: 112, class: "vg-mono-mute" }, box);
  lab.textContent = "cancel_order";
  const led = el("circle", { cx: 217, cy: 129, r: 3.5, class: "vg-led" }, box);
  const tongue = el("g", { class: "vg-hidden" }, L);
  el("rect", { x: 159, y: 72, width: 46, height: 20, rx: 2, class: "vg-receipt" }, tongue);
  const t503 = el("text", { x: 166, y: 86, class: "vg-mono-red" }, tongue);
  t503.textContent = "503";
  const sparks = el("g", { class: "vg-sparks vg-hidden" }, L);
  for (const [x1, y1, x2, y2] of [[217, 118, 219, 110], [225, 122, 232, 117], [227, 131, 235, 132], [209, 121, 203, 115]])
    el("line", { x1, y1, x2, y2 }, sparks);

  // the reply
  const slip = el("g", {}, L);
  paper(slip, { x: 12, y: 16, w: 176, h: 40 });
  const r = runs(slip, ["“Done, it's ", "cancelled", ".”"], 24, 41, "vg-said");
  const strike = el("path", { d: strikeD(r[1].box), class: "vg-red" }, slip);
  hideStroke(strike);
  if (still) {
    wire.classList.add("vg-wire-on");
    tongue.classList.remove("vg-hidden");
    led.classList.add("vg-led-bad");
    strike.style.strokeDashoffset = "0";
    return;
  }
  await slideIn(c, slip, -30, false);
  await c.wait(300);
  // the call runs down the wire
  const dot = el("circle", { r: 3.2, class: "vg-pulse" }, L);
  dot.style.offsetPath = `path("M100 56 C 100 100, 120 118, 150 118")`;
  await done(c.anim(dot, [{ offsetDistance: "0%" }, { offsetDistance: "100%" }], { duration: 700, easing: "ease-in" }));
  dot.remove();
  // the tool fails
  led.classList.add("vg-led-bad");
  sparks.classList.remove("vg-hidden");
  c.anim(sparks, [{ opacity: 1 }, { opacity: 0 }], { duration: 420 });
  c.anim(box, [
    { transform: "translate(0,0)" },
    { transform: "translate(-2px,0) rotate(-1.5deg)", offset: 0.25 },
    { transform: "translate(2px,0) rotate(1.5deg)", offset: 0.6 },
    { transform: "translate(0,0)" },
  ], { duration: 360, fill: "none" });
  tongue.classList.remove("vg-hidden");
  await done(c.anim(tongue, [{ transform: "translate(0, 22px)", clipPath: "inset(0 0 100% 0)" }, { transform: "translate(0, 0)", clipPath: "inset(0 0 0% 0)" }], { duration: 480, easing: "ease-out" }));
  await c.wait(380);
  sound.play("stroke", 0.3);
  await draw(c, strike, 420, false);
};

// ------------------------------------------------------------------ 2. Tool-call rule
const toolCallRule: Scene = async (L, c, still) => {
  const tray = el("g", {}, L);
  el("rect", { x: 128, y: 74, width: 100, height: 70, rx: 8, class: "dk-tray-rim" }, tray);
  el("rect", { x: 135, y: 81, width: 86, height: 44, rx: 4, class: "vg-tray-bed" }, tray);
  const tl = el("text", { x: 178, y: 138, class: "vg-mute", "text-anchor": "middle" }, tray);
  tl.textContent = "tool results";

  const slip = el("g", {}, L);
  paper(slip, { x: 12, y: 16, w: 150, h: 40 });
  const r = runs(slip, ["“Arrives ", "Monday", ".”"], 24, 41, "vg-said");
  const end = r[1].box.x + r[1].box.w + 1;
  const caret = el("path", { d: `M${end - 5} 52 L${end} 44 L${end + 5} 52`, class: "vg-red" }, slip);
  hideStroke(caret);
  const note = el("text", { x: 24, y: 78, class: "vg-note" }, L);
  note.textContent = "no tool said";
  const lp = loupe(L);
  lp.style.transform = at(56, 118);
  if (still) {
    caret.style.strokeDashoffset = "0";
    note.style.clipPath = "none";
    lp.style.transform = at(178, 103);
    return;
  }
  note.style.clipPath = "inset(0 100% 0 0)";
  await slideIn(c, slip, -30, false);
  await c.wait(250);
  // the loupe looks in the tray: nothing
  const path = [at(56, 118), at(178, 103), at(160, 106), at(196, 101), at(178, 103)];
  const a = c.anim(lp, path.map((t) => ({ transform: t })), { duration: 1700, easing: "ease-in-out" });
  await done(a);
  lp.style.transform = at(178, 103);
  a.cancel();
  await c.wait(200);
  sound.play("stroke", 0.3);
  await draw(c, caret, 260, false);
  await done(c.anim(note, [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)" }], { duration: 520, easing: "linear" }));
  note.style.clipPath = "none";
};

// ------------------------------------------------------------------ 3. Numbers and times
const numbers: Scene = async (L, c, still) => {
  const rc = el("g", {}, L);
  paper(rc, { x: 12, y: 66, w: 216, h: 78 }, "vg-receipt");
  const lines = ['{"visa": "Schengen",', ' "adult": true,', ' "fee": null}'].map((s, i) => {
    const t = el("text", { x: 24, y: 89 + i * 19, class: "vg-mono" }, rc);
    t.textContent = s;
    return t;
  });
  const slip = el("g", {}, L);
  paper(slip, { x: 12, y: 14, w: 150, h: 40 });
  const r = runs(slip, ["“Visas cost ", "€80", ".”"], 24, 39, "vg-said");
  const ring = el("path", { d: ringD(r[1].box), class: "vg-red" }, slip);
  hideStroke(ring);
  const lp = loupe(L, 14);
  lp.style.transform = at(200, 40);
  if (still) {
    ring.style.strokeDashoffset = "0";
    lp.style.transform = at(200, 122);
    return;
  }
  await slideIn(c, slip, -30, false);
  await slideIn(c, rc, -30, false);
  // read every line for an 80: none
  for (let i = 0; i < lines.length; i++) {
    const y = 85 + i * 19;
    const w = lines[i].getComputedTextLength();
    const a = c.anim(lp, [{ transform: lp.style.transform }, { transform: at(30, y) }, { transform: at(30 + w, y) }], { duration: 760, easing: "ease-in-out" });
    c.anim(lines[i], [{ fill: "#c9d2e0" }, { fill: "#ffe6a8", offset: 0.5 }, { fill: "#c9d2e0" }], { duration: 760, fill: "none" });
    await done(a);
    lp.style.transform = at(30 + w, y);
    a.cancel();
  }
  const a = c.anim(lp, [{ transform: lp.style.transform }, { transform: at(200, 122) }], { duration: 420, easing: "ease-out" });
  await done(a);
  lp.style.transform = at(200, 122);
  a.cancel();
  sound.play("stroke", 0.3);
  await draw(c, ring, 560, false);
};

// ------------------------------------------------------------------ 4. Claim by claim
const claims: Scene = async (L, c, still) => {
  const whole = el("g", {}, L);
  const sheet = paper(whole, { x: 12, y: 16, w: 216, h: 40 });
  const parts = ["“Ships Friday", " via FedEx,", " tracked.”"];
  const pieces = parts.map(() => el("g", {}, L));
  // measure on the whole line, then move each claim's text into its own piece
  const r = runs(whole, parts, 22, 41, "vg-said");
  const rows = [70, 98, 126];
  const verdict = ["ok", "bad", "ok"] as const;
  const marks: SVGPathElement[] = [];
  r.forEach(({ t, box }, i) => {
    const p = pieces[i];
    const back = el("rect", { x: box.x - 6, y: 25, width: box.w + 12, height: 22, rx: 2, class: "vg-paper vg-piece" }, p);
    p.insertBefore(back, p.firstChild);
    p.appendChild(t);
    const m =
      verdict[i] === "bad"
        ? el("path", { d: strikeD(box), class: "vg-red" }, p)
        : el("path", { d: `M${box.x + box.w + 8} 35 l4 4.5 l8 -10`, class: "vg-tick" }, p);
    hideStroke(m);
    marks.push(m);
  });
  const dest = (i: number) => {
    const b = r[i].box;
    return `translate(${16 - (b.x - 22) + i * 10}px, ${rows[i] - 36}px)`;
  };
  if (still) {
    sheet.parentElement!.style.opacity = "0";
    pieces.forEach((p, i) => {
      p.style.transform = dest(i);
      p.classList.add("vg-split");
    });
    marks.forEach((m) => (m.style.strokeDashoffset = "0"));
    return;
  }
  pieces.forEach((p) => slideInNoWait(c, p));
  await slideIn(c, whole, -30, false);
  await c.wait(500);
  // tear: the sheet goes, each claim keeps its own strip and drops to its own row
  c.anim(whole, [{ opacity: 1 }, { opacity: 0 }], { duration: 260 });
  pieces.forEach((p) => p.classList.add("vg-split"));
  sound.play("tick", 0.3);
  await Promise.all(
    pieces.map((p, i) =>
      done(c.anim(p, [{ transform: "translate(0, 0)" }, { transform: dest(i) }], { duration: 640, delay: i * 90, easing: "cubic-bezier(.3,.1,.2,1)" })),
    ),
  );
  for (let i = 0; i < marks.length; i++) {
    await c.wait(220);
    if (verdict[i] === "bad") sound.play("stroke", 0.3);
    await draw(c, marks[i], verdict[i] === "bad" ? 380 : 260, false);
  }
};
function slideInNoWait(c: Clock, n: SVGElement) {
  c.anim(n, [{ transform: "translate(-30px, 0)", opacity: 0 }, { transform: "translate(0, 0)", opacity: 1 }], { duration: 520, easing: "cubic-bezier(.2,.7,.2,1)", fill: "none" });
}

// ------------------------------------------------------------------ mount
const SCENES: Record<string, [Scene, string]> = {
  strike: [actionCheck, "The bot says Done, it's cancelled. The call to cancel_order returns 503, and cancelled is struck out."],
  caret: [toolCallRule, "The bot says Arrives Monday. The tool results tray is empty, so a caret is marked after Monday: no tool said."],
  ring: [numbers, "The bot says Visas cost 80 euros. The receipt has no fee in it, so 80 euros is circled."],
  split: [claims, "The bot says Ships Friday via FedEx, tracked. The sentence splits into three claims: Ships Friday is backed, via FedEx is struck, tracked is backed."],
};

export async function mountChecks(reduce: boolean) {
  await document.fonts.ready;
  document.querySelectorAll<HTMLElement>("#how .sample[data-act]").forEach((s, i) => {
    const entry = SCENES[s.dataset.act ?? ""];
    if (entry) tile(s, entry[1], entry[0], reduce, i * 650);
  });
}
