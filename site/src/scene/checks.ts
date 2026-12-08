// "Four checks": one small living still life per check, on the same night desk as the hero.
// Each replaces the row's text sample (.sample[data-act]) and acts its check out in a loop
// while it is on screen; a tap hurries it (and nudges something on the desk). Reduced motion:
// each shows its finished frame and nothing moves.
//
//   strike  Action check      the reply is clipped to a wire; the call runs down it, the
//                             cancel_order relay sparks, trips, prints 503, and the red pen
//                             strikes "cancelled"
//   caret   Tool-call rule    the loupe searches the wire tray of tool results, finds it empty,
//                             and the pen puts a caret after "Monday" and writes "no tool said"
//   ring    Numbers and times the loupe reads the receipt line by line (magnified under the
//                             lens), marks the null fee, and the pen rings "€80"
//   split   Claim by claim    the sentence tears into its claims, each checked: tick, strike, tick
//
// Light comes from a lamp off the top right corner, so every shadow falls down and to the left.
// No numbers here that the page does not already show.
import "./desk.css";
import "./checks.css";
import { Clock, done, restWhenOff, tapToHurry } from "./clock";
import { sound } from "../sound";

const NS = "http://www.w3.org/2000/svg";
const VW = 240;
const VH = 156;
type P = [number, number];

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

let uid = 0;
const nid = (p: string) => `${p}-${uid++}`;
const tr = (p: P) => `translate(${p[0].toFixed(2)}px, ${p[1].toFixed(2)}px)`;
const f1 = (n: number) => n.toFixed(1);

/** Small deterministic noise, so torn edges and fibres look the same on every loop. */
function rng(seed: number) {
  let s = (seed * 9301 + 49297) % 233280 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** A point in `from`'s user space, expressed in `to`'s user space (both rendered). */
function mapPt(from: SVGGraphicsElement, to: SVGGraphicsElement, x: number, y: number): P {
  const a = from.getCTM();
  const b = to.getCTM();
  if (!a || !b) return [x, y];
  const m = b.inverse().multiply(a);
  return [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Run {
  t: SVGTextElement;
  box: Box;
}

/** Lay text runs one after another; returns each run's text node and box. */
function runs(parent: Element, parts: string[], x: number, y: number, cls: string): Run[] {
  let cx = x;
  return parts.map((p) => {
    const t = el("text", { x: cx, y, class: cls }, parent);
    t.textContent = p;
    const w = t.getComputedTextLength();
    const fs = parseFloat(getComputedStyle(t).fontSize) || 13;
    const box: Box = { x: cx, y: y - fs * 0.78, w, h: fs * 1.02 };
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
function showStroke(p: SVGGeometryElement) {
  hideStroke(p);
  p.style.strokeDashoffset = "0";
}

/** Run an animation on the clock, then keep its end state as plain style and drop it. */
async function go(c: Clock, n: Element, frames: Keyframe[], opts: KeyframeAnimationOptions) {
  const a = c.anim(n, frames, opts);
  await done(a);
  keep(a);
}
function keep(a: Animation) {
  try {
    a.commitStyles();
  } catch {
    /* the node left the page mid-loop: nothing to keep */
  }
  a.cancel();
}

// ------------------------------------------------------------------ shared paint (defined once)
let defsMade = false;
function sharedDefs() {
  if (defsMade) return;
  defsMade = true;
  const svg = el("svg", { width: 0, height: 0, "aria-hidden": "true", focusable: "false" });
  svg.setAttribute("style", "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none");
  svg.innerHTML = `<defs>
    <radialGradient id="vg-wood" cx="0.84" cy="0.04" r="1.08">
      <stop offset="0" stop-color="#2f2b2c"/>
      <stop offset="0.2" stop-color="#232535"/>
      <stop offset="0.5" stop-color="#151b2b"/>
      <stop offset="1" stop-color="#0a0e18"/>
    </radialGradient>
    <radialGradient id="vg-pool" cx="0.86" cy="0.02" r="0.72">
      <stop offset="0" stop-color="#ffcf86" stop-opacity="0.26"/>
      <stop offset="0.4" stop-color="#ffbf70" stop-opacity="0.08"/>
      <stop offset="1" stop-color="#ffbf70" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="vg-fall" cx="0.86" cy="0.02" r="1.15">
      <stop offset="0" stop-color="#03050b" stop-opacity="0"/>
      <stop offset="0.5" stop-color="#03050b" stop-opacity="0.06"/>
      <stop offset="1" stop-color="#03050b" stop-opacity="0.5"/>
    </radialGradient>
    <filter id="vg-woodnoise" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.008 0.32" numOctaves="2" seed="11"/>
      <feColorMatrix values="0 0 0 0 0.72  0 0 0 0 0.76  0 0 0 0 0.9  1.6 0 0 0 -0.78"/>
    </filter>
    <linearGradient id="vg-paper" x1="1" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fffaf0"/>
      <stop offset="0.55" stop-color="#f3eee3"/>
      <stop offset="1" stop-color="#e0d7c4"/>
    </linearGradient>
    <pattern id="vg-fibre" width="19" height="13" patternUnits="userSpaceOnUse">
      <g stroke="#7d6f55" stroke-width="0.35" stroke-linecap="round" opacity="0.2" fill="none">
        <path d="M2 3 l5 0.7"/><path d="M11 9 l4 -0.9"/><path d="M6 11.5 l2.6 0.3"/>
        <path d="M14 2.5 l3.4 0.6"/><path d="M1 8 l1.8 -0.4"/>
      </g>
      <circle cx="9" cy="5" r="0.32" fill="#6b5f48" opacity="0.25"/>
      <circle cx="17" cy="11" r="0.28" fill="#6b5f48" opacity="0.2"/>
    </pattern>
    <linearGradient id="vg-rcpt" x1="1" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#18202f"/>
      <stop offset="0.45" stop-color="#0b101b"/>
      <stop offset="1" stop-color="#060910"/>
    </linearGradient>
    <linearGradient id="vg-metal" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f1f3f7"/>
      <stop offset="0.42" stop-color="#a4adbc"/>
      <stop offset="0.58" stop-color="#6a7386"/>
      <stop offset="1" stop-color="#c9cfd9"/>
    </linearGradient>
    <linearGradient id="vg-brass" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f6dfa6"/>
      <stop offset="0.5" stop-color="#b48d48"/>
      <stop offset="1" stop-color="#6c5127"/>
    </linearGradient>
    <linearGradient id="vg-box" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#36435f"/>
      <stop offset="0.5" stop-color="#232c42"/>
      <stop offset="1" stop-color="#181f30"/>
    </linearGradient>
    <linearGradient id="vg-handle" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#6b4a30"/>
      <stop offset="0.45" stop-color="#3e2a1b"/>
      <stop offset="1" stop-color="#1e140d"/>
    </linearGradient>
    <linearGradient id="vg-penbody" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ff8466"/>
      <stop offset="0.38" stop-color="#d93a22"/>
      <stop offset="1" stop-color="#7c1d10"/>
    </linearGradient>
    <radialGradient id="vg-glass" cx="0.34" cy="0.3" r="0.8">
      <stop offset="0" stop-color="#fff6e2" stop-opacity="0.2"/>
      <stop offset="0.6" stop-color="#ffe6b8" stop-opacity="0.05"/>
      <stop offset="1" stop-color="#0a0e18" stop-opacity="0.25"/>
    </radialGradient>
    <radialGradient id="vg-ringshadow">
      <stop offset="0.6" stop-color="#02040a" stop-opacity="0"/>
      <stop offset="0.8" stop-color="#02040a" stop-opacity="0.5"/>
      <stop offset="0.9" stop-color="#02040a" stop-opacity="0.18"/>
      <stop offset="1" stop-color="#02040a" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="vg-halo">
      <stop offset="0" stop-color="#ff5a3c" stop-opacity="0.75"/>
      <stop offset="0.35" stop-color="#ff5a3c" stop-opacity="0.22"/>
      <stop offset="1" stop-color="#ff5a3c" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="vg-glow">
      <stop offset="0" stop-color="#fffaf0" stop-opacity="1"/>
      <stop offset="0.3" stop-color="#ffcf86" stop-opacity="0.75"/>
      <stop offset="1" stop-color="#ffcf86" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="vg-floor" x1="1" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#02040a" stop-opacity="0.55"/>
      <stop offset="0.5" stop-color="#02040a" stop-opacity="0.15"/>
      <stop offset="1" stop-color="#02040a" stop-opacity="0"/>
    </linearGradient>
  </defs>`;
  document.body.appendChild(svg);
}

// ------------------------------------------------------------------ the desk under every tile
function desk(svg: SVGSVGElement, i: number, reduce: boolean): SVGGElement {
  el("rect", { width: VW, height: VH, fill: "url(#vg-wood)" }, svg);
  el("rect", { width: VW, height: VH, filter: "url(#vg-woodnoise)", opacity: 0.07 }, svg);
  // long grain and one plank seam
  const r = rng(40 + i);
  const grain = el("g", { fill: "none", stroke: "#2a3450", "stroke-width": 0.6, "stroke-linecap": "round" }, svg);
  for (let k = 0; k < 7; k++) {
    const y = 8 + k * 21 + r() * 8;
    const a = (r() - 0.5) * 6;
    el("path", { d: `M-4 ${f1(y)} C 70 ${f1(y + a)}, 150 ${f1(y - a * 1.4)}, 244 ${f1(y + a * 0.6)}`, opacity: f1(0.25 + r() * 0.35) }, grain);
  }
  // a knot, with the grain bending round it
  const kx = 40 + r() * 150;
  const ky = 128 + r() * 18;
  el("ellipse", { cx: f1(kx), cy: f1(ky), rx: 7, ry: 2.2, fill: "none", stroke: "#2a3450", "stroke-width": 0.6, opacity: 0.55 }, grain);
  el("ellipse", { cx: f1(kx + 0.6), cy: f1(ky), rx: 3.4, ry: 1, fill: "#070a12", opacity: 0.5 }, grain);
  el("path", { d: `M-4 ${f1(ky - 4)} C ${f1(kx - 30)} ${f1(ky - 4)}, ${f1(kx - 12)} ${f1(ky - 6.5)}, ${f1(kx)} ${f1(ky - 6.5)} S ${f1(kx + 30)} ${f1(ky - 4)}, 244 ${f1(ky - 3)}`, opacity: 0.45 }, grain);
  el("path", { d: `M0 117 H${VW}`, stroke: "#04060c", "stroke-width": 1.4, opacity: 0.85 }, svg);
  el("path", { d: `M0 118.4 H${VW}`, stroke: "#ffe2b0", "stroke-width": 0.5, opacity: 0.06 }, svg);
  el("rect", { width: VW, height: VH, fill: "url(#vg-pool)", class: "vg-breathe" }, svg);

  // above the props: light falling off away from the lamp, and dust in the beam
  const top = el("g", { "pointer-events": "none" }, svg);
  el("rect", { width: VW, height: VH, fill: "url(#vg-fall)" }, top);
  if (!reduce) {
    for (let k = 0; k < 5; k++) {
      const m = el("circle", { cx: f1(150 + r() * 80), cy: f1(6 + r() * 60), r: f1(0.45 + r() * 0.5), class: "vg-mote" }, top);
      m.style.setProperty("--d", `${(7 + r() * 6).toFixed(1)}s`);
      m.style.setProperty("--dl", `${(-r() * 8).toFixed(1)}s`);
      m.style.setProperty("--dx", `${(-6 - r() * 10).toFixed(1)}px`);
      m.style.setProperty("--dy", `${(4 + r() * 10).toFixed(1)}px`);
    }
  }
  return top;
}

/** A soft shadow without a filter: the shape, then a few widening faint outlines of it. */
function softShadow(parent: Element, d: string, k = 1) {
  const g = el("g", {}, parent);
  el("path", { d, fill: "#02040a", opacity: f1(0.34 * k) }, g);
  for (const [w, o] of [
    [2.4, 0.13],
    [5, 0.07],
    [8.5, 0.035],
  ])
    el("path", { d, fill: "none", stroke: "#02040a", "stroke-width": w, "stroke-linejoin": "round", opacity: (o * k).toFixed(3) }, g);
  return g;
}
const rrD = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h} H${x + r} Q${x} ${y + h} ${x} ${y + h - r} V${y + r} Q${x} ${y} ${x + r} ${y} Z`;

// ------------------------------------------------------------------ paper slips
interface Slip {
  g: SVGGElement;
  body: SVGGElement;
  sh: SVGGElement;
  r: Run[];
  w: number;
  h: number;
}
/** A slip torn off a pad: straight top, slightly ragged bottom. */
function slipD(w: number, h: number, seed: number) {
  const r = rng(seed);
  let d = `M0.8 0 H${f1(w - 0.8)} Q${w} 0 ${w} 0.8 V${h}`;
  for (let x = w; x > 0; ) {
    x = Math.max(0, x - 2.2 - r() * 2.6);
    d += ` L${f1(x)} ${(h + (r() - 0.5) * 1.5).toFixed(2)}`;
  }
  return `${d} V0.8 Q0 0 0.8 0 Z`;
}
function slip(
  parent: Element,
  x: number,
  y: number,
  parts: string[],
  o: { h?: number; base?: number; minW?: number; rot?: number; seed?: number } = {},
): Slip {
  const h = o.h ?? 34;
  const g = el("g", { transform: `translate(${x} ${y}) rotate(${o.rot ?? 0})` }, parent);
  const body = el("g", { class: "vg-lift" }, g);
  const sh = el("g", {}, body);
  sh.style.transform = "translate(-3px, 4px)";
  const paper = el("path", { fill: "url(#vg-paper)" }, body);
  const fibre = el("path", { fill: "url(#vg-fibre)" }, body);
  const edge = el("path", { fill: "none", stroke: "#ffffff", "stroke-width": 0.7, opacity: 0.75 }, body);
  const r = runs(body, parts, 12, o.base ?? 22, "vg-said");
  const last = r[r.length - 1].box;
  const w = Math.round(Math.max(o.minW ?? 0, last.x + last.w + 12));
  const d = slipD(w, h, o.seed ?? 3);
  paper.setAttribute("d", d);
  fibre.setAttribute("d", d);
  edge.setAttribute("d", `M1.2 0.5 H${w - 1.2} M${w - 0.5} 1.2 V${h - 2}`);
  softShadow(sh, d);
  return { g, body, sh, r, w, h };
}

/** A slip lands on the desk: drops in a touch large, its shadow closing in under it. */
async function land(c: Clock, s: { body: SVGGElement; sh: SVGGElement }, delay = 0, from: P = [10, -14], rot = -3) {
  const ease = "cubic-bezier(.22,.8,.3,1)";
  const b = c.anim(
    s.body,
    [
      { transform: `translate(${from[0]}px, ${from[1]}px) rotate(${rot}deg) scale(1.06)`, opacity: 0 },
      { transform: `translate(${-from[0] * 0.04}px, 1px) rotate(${-rot * 0.15}deg) scale(0.995)`, opacity: 1, offset: 0.7 },
      { transform: "none", opacity: 1 },
    ],
    { duration: 720, delay, easing: ease },
  );
  const sh = c.anim(
    s.sh,
    [
      { transform: "translate(-10px, 13px)", opacity: 0.35 },
      { transform: "translate(-3px, 4px)", opacity: 1 },
    ],
    { duration: 720, delay, easing: ease },
  );
  await done(b);
  keep(b);
  keep(sh);
}

// ------------------------------------------------------------------ the red pen
interface Pen {
  g: SVGGElement;
  lift: SVGGElement;
  sh: SVGGElement;
  at: P;
}
const PEN_ANGLE = 50;
const PEN_HOME: P = [VW + 24, VH + 34];
const UP = "translate(-7px, 9px)";
const DOWN = "translate(-2.2px, 2.8px)";

function makePen(parent: Element): Pen {
  const g = el("g", {}, parent);
  const sh = el("g", {}, g);
  const shIn = el("g", { transform: `rotate(${PEN_ANGLE})` }, sh);
  el("rect", { x: 2, y: -3.3, width: 66, height: 6.6, rx: 3.3, fill: "#02040a", opacity: 0.34 }, shIn);
  el("rect", { x: 1, y: -5, width: 68, height: 10, rx: 5, fill: "#02040a", opacity: 0.12 }, shIn);
  const lift = el("g", {}, g);
  const b = el("g", { transform: `rotate(${PEN_ANGLE})` }, lift);
  el("path", { d: "M0 0 L7 -2.1 L7 2.1 Z", fill: "url(#vg-metal)" }, b);
  el("circle", { r: 0.75, fill: "#8e2414" }, b);
  el("rect", { x: 6.5, y: -2.8, width: 11, height: 5.6, rx: 1.6, fill: "#1b202c" }, b);
  el("path", { d: "M8.5 -1.3 H16", stroke: "#5b6478", "stroke-width": 0.5, opacity: 0.8 }, b);
  el("rect", { x: 16.5, y: -3.4, width: 51, height: 6.8, rx: 3.4, fill: "url(#vg-penbody)" }, b);
  el("rect", { x: 16.5, y: -3.4, width: 2.6, height: 6.8, fill: "#9f2915" }, b);
  el("path", { d: "M21 -1.7 H64", stroke: "#ffd0c2", "stroke-width": 0.8, "stroke-linecap": "round", opacity: 0.55 }, b);
  el("rect", { x: 44, y: -4.9, width: 21, height: 1.9, rx: 0.95, fill: "url(#vg-metal)" }, b);
  g.style.transform = tr(PEN_HOME);
  sh.style.transform = UP;
  return { g, lift, sh, at: PEN_HOME };
}
async function penTo(c: Clock, pen: Pen, to: P, ms = 420, ease = "cubic-bezier(.45,.05,.25,1)") {
  await go(c, pen.g, [{ transform: tr(pen.at) }, { transform: tr(to) }], { duration: ms, easing: ease });
  pen.at = to;
}
async function penTouch(c: Clock, pen: Pen, down: boolean) {
  const ms = down ? 110 : 140;
  const s = c.anim(pen.sh, [{ transform: down ? UP : DOWN }, { transform: down ? DOWN : UP }], { duration: ms, easing: "ease-out" });
  const l = c.anim(pen.lift, [{ transform: down ? "scale(1.05)" : "scale(1)" }, { transform: down ? "scale(1)" : "scale(1.05)" }], { duration: ms, easing: "ease-out" });
  await done(s);
  keep(s);
  keep(l);
}
/** Draw `path` with the nib travelling along it. */
async function penStroke(c: Clock, pen: Pen, path: SVGGeometryElement, ms: number, ease = "cubic-bezier(.4,.1,.45,1)") {
  const len = hideStroke(path);
  const host = pen.g.parentNode as SVGGraphicsElement;
  const n = Math.max(10, Math.ceil(len / 2.5));
  const pts: P[] = [];
  for (let i = 0; i <= n; i++) {
    const q = path.getPointAtLength((len * i) / n);
    pts.push(mapPt(path, host, q.x, q.y));
  }
  await penTo(c, pen, pts[0], 300);
  await penTouch(c, pen, true);
  sound.play("stroke", 0.28);
  const a = c.anim(pen.g, pts.map((p) => ({ transform: tr(p) })), { duration: ms, easing: ease });
  const b = c.anim(path, [{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: ms, easing: ease });
  await done(a);
  keep(a);
  b.cancel();
  path.style.strokeDashoffset = "0";
  pen.at = pts[n];
  await penTouch(c, pen, false);
}
/** Write a line of text: revealed left to right while the nib loops along its x-height. */
async function penWrite(c: Clock, pen: Pen, text: SVGTextElement, ms: number) {
  const host = pen.g.parentNode as SVGGraphicsElement;
  const bb = text.getBBox();
  const n = Math.max(8, Math.round(bb.width / 3.2));
  const pts: P[] = [];
  for (let i = 0; i <= n; i++) {
    const y = bb.y + bb.height * (i % 2 ? 0.32 : 0.78);
    pts.push(mapPt(text, host, bb.x + (bb.width * i) / n, y));
  }
  text.style.clipPath = "inset(0 100% 0 0)";
  await penTo(c, pen, pts[0], 300);
  await penTouch(c, pen, true);
  // each up-down of the nib is one eased stroke, and the ink follows it exactly
  const ease = "cubic-bezier(.45,.05,.55,.95)";
  const a = c.anim(pen.g, pts.map((p) => ({ transform: tr(p), easing: ease })), { duration: ms });
  const b = c.anim(
    text,
    pts.map((_, i) => ({ clipPath: `inset(0 ${(100 - (100 * i) / n).toFixed(2)}% 0 0)`, easing: ease })),
    { duration: ms },
  );
  await done(a);
  keep(a);
  b.cancel();
  text.style.clipPath = "none";
  pen.at = pts[n];
  await penTouch(c, pen, false);
}

// ------------------------------------------------------------------ the loupe
interface Loupe {
  g: SVGGElement;
  lift: SVGGElement;
  counter: SVGGElement | null;
  s: number;
  at: P;
}
const lensT = (s: number) => (p: P) => `scale(${s}) translate(${(-p[0]).toFixed(2)}px, ${(-p[1]).toFixed(2)}px)`;

/** A loupe; with `target`, the glass shows that group magnified `s` times. */
function makeLoupe(parent: Element, r: number, start: P, target: SVGGElement | null = null, s = 1.6): Loupe {
  const g = el("g", {}, parent);
  const sh = el("g", { transform: "translate(-6 7)" }, g);
  el("circle", { r: r + 6, fill: "url(#vg-ringshadow)" }, sh);
  el("rect", { x: r + 1, y: -3.8, width: r * 1.5 + 6, height: 7.6, rx: 3.8, fill: "#02040a", opacity: 0.3, transform: "rotate(45)" }, sh);
  el("circle", { r: r - 2, fill: "#02040a", opacity: 0.08 }, sh);
  const lift = el("g", {}, g);
  const hd = el("g", { transform: "rotate(45)" }, lift);
  el("rect", { x: r + 5, y: -3.9, width: r * 1.5, height: 7.8, rx: 3.9, fill: "url(#vg-handle)" }, hd);
  el("path", { d: `M${f1(r + 9)} -2.1 H${f1(r * 2.5 + 1)}`, stroke: "#d29a68", "stroke-width": 0.7, "stroke-linecap": "round", opacity: 0.45 }, hd);
  el("rect", { x: r - 1.5, y: -3.4, width: 7.5, height: 6.8, rx: 1, fill: "url(#vg-metal)" }, hd);
  const cid = nid("vg-lens");
  const cp = el("clipPath", { id: cid }, lift);
  el("circle", { r: r - 1 }, cp);
  const lens = el("g", { "clip-path": `url(#${cid})` }, lift);
  let counter: SVGGElement | null = null;
  if (target) {
    el("circle", { r, fill: "#121827" }, lens);
    counter = el("g", {}, lens);
    // the copy sits where the original does, in the loupe's parent space
    const a = target.getCTM();
    const b = (parent as SVGGraphicsElement).getCTM();
    const m = a && b ? b.inverse().multiply(a) : null;
    el("use", { href: `#${target.id}`, transform: m ? `matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e} ${m.f})` : "" }, counter);
  }
  el("circle", { r, fill: "url(#vg-glass)" }, lens);
  el("circle", { r, fill: "none", stroke: "#05070c", "stroke-width": 4.2, opacity: 0.55 }, lift);
  el("circle", { r, fill: "none", stroke: "url(#vg-metal)", "stroke-width": 2.6 }, lift);
  el("circle", { r: r - 1.6, fill: "none", stroke: "#ffffff", "stroke-width": 0.4, opacity: 0.25 }, lift);
  const a0 = (205 * Math.PI) / 180;
  const a1 = (250 * Math.PI) / 180;
  const gr = r - 3.8;
  el(
    "path",
    {
      d: `M${f1(Math.cos(a0) * gr)} ${f1(Math.sin(a0) * gr)} A${gr} ${gr} 0 0 1 ${f1(Math.cos(a1) * gr)} ${f1(Math.sin(a1) * gr)}`,
      fill: "none",
      stroke: "#ffffff",
      "stroke-width": 1.5,
      "stroke-linecap": "round",
      opacity: 0.6,
    },
    lift,
  );
  el("circle", { cx: f1(r * 0.42), cy: f1(r * 0.5), r: 0.9, fill: "#fff", opacity: 0.35 }, lift);
  const lp: Loupe = { g, lift, counter, s, at: start };
  placeLoupe(lp, start);
  return lp;
}
function placeLoupe(lp: Loupe, p: P) {
  lp.at = p;
  lp.g.style.transform = tr(p);
  if (lp.counter) lp.counter.style.transform = lensT(lp.s)(p);
}
/** Glide the loupe through `pts`, easing in and out of each one (it looks, then moves on). */
async function loupeTo(c: Clock, lp: Loupe, pts: P[], seg: number, ease = "cubic-bezier(.45,.05,.35,1)") {
  const all = [lp.at, ...pts];
  const duration = seg * pts.length;
  const a = c.anim(lp.g, all.map((p) => ({ transform: tr(p), easing: ease })), { duration });
  const b = lp.counter ? c.anim(lp.counter, all.map((p) => ({ transform: lensT(lp.s)(p), easing: ease })), { duration }) : null;
  await done(a);
  keep(a);
  if (b) keep(b);
  lp.at = pts[pts.length - 1];
}
/** A small "no" of the glass: a decaying shake. */
function loupeShake(c: Clock, lp: Loupe, amp = 7) {
  return go(
    c,
    lp.lift,
    [0, -amp, amp * 0.8, -amp * 0.45, amp * 0.2, 0].map((d) => ({ transform: `rotate(${d}deg)` })),
    { duration: 620, easing: "ease-in-out" },
  );
}

// ------------------------------------------------------------------ a tile: svg, clock, loop
interface Ctx {
  c: Clock;
  still: boolean;
  react: (fn: () => void) => void;
}
type Scene = (layer: SVGGElement, x: Ctx) => Promise<void>;

function tile(sample: HTMLElement, label: string, scene: Scene, reduce: boolean, i: number, lead = 0) {
  const wrap = document.createElement("div");
  wrap.className = "vg";
  wrap.setAttribute("role", "img");
  wrap.setAttribute("aria-label", label);
  const svg = el("svg", { viewBox: `0 0 ${VW} ${VH}`, class: "dk vg-svg", "aria-hidden": "true" });
  wrap.appendChild(svg);
  sample.replaceWith(wrap);
  const top = desk(svg, i, reduce);
  const clock = new Clock(el("g", {}, svg));
  let reaction: (() => void) | null = null;
  const ctx: Ctx = { c: clock, still: reduce, react: (fn) => (reaction = fn) };
  const layer = () => {
    const g = el("g", {});
    svg.insertBefore(g, top);
    return g;
  };

  if (reduce) {
    void scene(layer(), ctx);
    return;
  }
  tapToHurry(wrap, clock);
  wrap.addEventListener("click", () => reaction?.());
  restWhenOff(wrap, clock);
  (async () => {
    await clock.wait(lead);
    let first = true;
    for (;;) {
      const L = layer();
      reaction = null;
      await scene(L, ctx);
      // the first hold differs per tile, so the four never reset together
      await clock.wait(2200 + (first ? i * 900 : 0));
      first = false;
      reaction = null;
      await done(clock.anim(L, [{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: "ease-in" }));
      L.remove();
      await clock.wait(320);
    }
  })();
}

const strikeD = (b: Box) => {
  const y = b.y + b.h * 0.56;
  return `M${f1(b.x - 2.5)} ${f1(y + 1.2)} C ${f1(b.x + b.w * 0.3)} ${f1(y - 1.4)}, ${f1(b.x + b.w * 0.68)} ${f1(y + 1.8)}, ${f1(b.x + b.w + 3)} ${f1(y - 0.8)}`;
};
const ringD = (b: Box) => {
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const rx = b.w / 2 + 6;
  const ry = b.h / 2 + 4.5;
  return `M${f1(cx - rx * 0.15)} ${f1(cy - ry * 1.02)} C ${f1(cx + rx * 1.12)} ${f1(cy - ry * 1.1)}, ${f1(cx + rx * 1.1)} ${f1(cy + ry * 1.12)}, ${f1(cx)} ${f1(cy + ry)} C ${f1(cx - rx * 1.12)} ${f1(cy + ry * 0.98)}, ${f1(cx - rx * 1.1)} ${f1(cy - ry * 0.95)}, ${f1(cx + rx * 0.2)} ${f1(cy - ry * 1.16)}`;
};
const tickD = (x: number, y: number) => `M${f1(x)} ${f1(y)} l3.6 4.4 l8.4 -11`;

// ------------------------------------------------------------------ 1. Action check
const actionCheck: Scene = async (L, { c, still, react }) => {
  const X = 150;
  const Y = 86;
  const W = 80;
  const H = 58;
  const T: P = [X - 3, Y + 32]; // the binding post the wire goes into

  // the wire, from the clip on the slip to the relay
  const wd = `M47 60 C 46 98, 66 ${T[1] + 4}, 104 ${T[1] + 3} S 134 ${T[1]}, ${T[0] - 2.5} ${T[1]}`;
  el("path", { d: wd, class: "vg-wire-sh", transform: "translate(-2.5 3.5)" }, L);
  el("path", { d: wd, class: "vg-wire" }, L);
  el("path", { d: wd, class: "vg-wire-hi", transform: "translate(0.6 -0.7)" }, L);
  const trail = el("path", { d: wd, class: "vg-trail" }, L);
  trail.style.opacity = "0";

  // the relay: a little switch box with a breaker, a status lamp and a ticket slot
  const dev = el("g", { transform: `translate(${X} ${Y})` }, L);
  const db = el("g", { class: "vg-lift" }, dev);
  softShadow(el("g", { transform: "translate(-4 5)" }, db), rrD(0, 0, W, H, 7), 1.1);
  el("rect", { width: W, height: H, rx: 7, fill: "url(#vg-box)", stroke: "#45537a", "stroke-width": 0.8 }, db);
  el("path", { d: `M7 0.9 H${W - 7} M${W - 0.9} 7 V${H - 9}`, stroke: "#ffdcaa", "stroke-width": 0.8, opacity: 0.38, fill: "none" }, db);
  el("rect", { x: 5, y: 21, width: W - 10, height: H - 26, rx: 3.5, fill: "#111726", stroke: "#070a12", "stroke-width": 0.9 }, db);
  el("path", { d: `M8.5 ${H - 5.4} H${W - 8.5}`, stroke: "#3a4766", "stroke-width": 0.6, opacity: 0.8 }, db);
  const sr = rng(5);
  for (const [sx, sy] of [
    [5, 5],
    [W - 5, 5],
    [5, H - 5],
    [W - 5, H - 5],
  ]) {
    el("circle", { cx: sx, cy: sy, r: 1.9, fill: "url(#vg-metal)" }, db);
    el("path", { d: "M-1.2 0 H1.2", stroke: "#3d4556", "stroke-width": 0.55, transform: `translate(${sx} ${sy}) rotate(${Math.round(sr() * 180)})` }, db);
  }
  // the label tape
  el("rect", { x: 10, y: 6, width: W - 20, height: 12, rx: 1.4, fill: "#0b0d12" }, db);
  el("path", { d: `M11 6.6 H${W - 11}`, stroke: "#ffffff", "stroke-width": 0.5, opacity: 0.18 }, db);
  const lab = el("text", { x: W / 2, y: 14.9, class: "vg-dymo", "text-anchor": "middle" }, db);
  lab.textContent = "cancel_order";
  // the breaker: a lever on a dark plate
  const brk = el("g", { transform: `translate(18 ${H / 2 + 8})` }, db);
  el("rect", { x: -6.5, y: -10, width: 13, height: 20, rx: 2.2, fill: "#090d16", stroke: "#2c3753", "stroke-width": 0.7 }, brk);
  el("path", { d: "M-4 -8 H4 M-4 8 H4", stroke: "#3c4867", "stroke-width": 0.6 }, brk);
  const lever = el("g", {}, brk);
  el("rect", { x: -2.4, y: -9, width: 4.8, height: 9.5, rx: 2.4, fill: "url(#vg-metal)" }, lever);
  el("circle", { r: 2.5, fill: "#283149", stroke: "#0a0d15", "stroke-width": 0.5 }, brk);
  // the status lamp: dark until something fails
  const lamp = el("g", { transform: `translate(${W - 17} ${H / 2 + 8})` }, db);
  const halo = el("circle", { r: 15, fill: "url(#vg-halo)", opacity: 0 }, lamp);
  el("circle", { r: 5.4, fill: "url(#vg-metal)" }, lamp);
  el("circle", { r: 3.8, fill: "#3a1612" }, lamp);
  const hot = el("circle", { r: 3.8, fill: "#ff5a3c", opacity: 0 }, lamp);
  el("circle", { cx: -1.3, cy: -1.3, r: 1.1, fill: "#fff", opacity: 0.45 }, lamp);
  // the binding post where the wire lands
  const post = el("g", { transform: `translate(${T[0] - X} ${T[1] - Y})` }, dev);
  el("rect", { x: -1, y: -4.2, width: 4.5, height: 8.4, rx: 1, fill: "#1a2030" }, post);
  el("circle", { r: 3.6, fill: "url(#vg-brass)" }, post);
  el("circle", { r: 1.4, fill: "#3b2c14" }, post);
  // the ticket slot, and the ticket that comes out of it
  el("rect", { x: W / 2 - 16, y: -1.2, width: 32, height: 2.6, rx: 1.3, fill: "#04060b" }, dev);
  const tcid = nid("vg-slot");
  el("rect", { x: W / 2 - 22, y: -40, width: 44, height: 40 }, el("clipPath", { id: tcid }, dev));
  const tk = el("g", {}, el("g", { "clip-path": `url(#${tcid})` }, dev));
  const tr2 = rng(9);
  let tkd = `M${W / 2 - 14} 1`;
  for (let x = W / 2 - 14; x < W / 2 + 14; x += 2.8) tkd += ` L${f1(x + 1.4)} ${f1(-26 - tr2() * 1.6)} L${f1(x + 2.8)} -25`;
  tkd += ` L${W / 2 + 14} 1 Z`;
  el("path", { d: tkd, fill: "url(#vg-rcpt)", stroke: "#2a3652", "stroke-width": 0.6 }, tk);
  const t503 = el("text", { x: W / 2, y: -10, class: "vg-ticket", "text-anchor": "middle" }, tk);
  t503.textContent = "503";
  tk.style.transform = "translateY(27px)";

  // the spark at the post, and the smoke after it
  const sp = el("g", { transform: `translate(${T[0]} ${T[1]})` }, L);
  const flash = el("circle", { r: 11, fill: "url(#vg-glow)", opacity: 0 }, sp);
  const rays: SVGLineElement[] = [];
  for (let k = 0; k < 7; k++) {
    const a = (-150 + k * 34 + (k % 2) * 9) * (Math.PI / 180);
    const ray = el("line", { x1: f1(Math.cos(a) * 3), y1: f1(Math.sin(a) * 3), x2: f1(Math.cos(a) * (9 + (k % 3) * 2)), y2: f1(Math.sin(a) * (9 + (k % 3) * 2)), class: "vg-ray", opacity: 0 }, sp);
    rays.push(ray);
  }
  const bits = [0, 1, 2, 3, 4].map(() => el("circle", { r: 0.9, fill: "#ffe2a8", opacity: 0 }, sp));
  const smoke = [0, 1].map((k) =>
    el("path", { d: k ? "M0 0 c -2 -4, 3 -6, 0 -10 s -3 -7, 1.5 -11" : "M0 0 c 2.5 -3, -2.5 -7, 0.5 -11 s 3 -6, -1 -10", class: "vg-smoke", opacity: 0 }, sp),
  );

  // the reply, clipped to the wire
  const S = slip(L, 10, 12, ["“Done, it's ", "cancelled", ".”"], { h: 36, seed: 21 });
  const clip = el("g", { transform: "translate(37 33)" }, S.body);
  el("rect", { x: -3.3, y: 4, width: 6.6, height: 11, rx: 2.2, fill: "#8e2414" }, clip);
  el("path", { d: "M-3.3 7 H3.3", stroke: "#5a160b", "stroke-width": 0.6 }, clip);
  el("rect", { x: -2.9, y: -4.5, width: 5.8, height: 9.5, rx: 1.2, fill: "url(#vg-metal)" }, clip);
  el("path", { d: "M-2.9 -1.2 l1 1 l1 -1 l1 1 l1 -1 l1 1", fill: "none", stroke: "#4d5566", "stroke-width": 0.5 }, clip);
  const strike = el("path", { d: strikeD(S.r[1].box), class: "vg-ink" }, S.body);
  hideStroke(strike);

  const tripped = () => {
    lever.style.transform = "rotate(180deg)";
    hot.style.opacity = "1";
    halo.style.opacity = "1";
    tk.style.transform = "none";
  };
  if (still) {
    tripped();
    showStroke(strike);
    return;
  }

  const spark = (big: boolean) => {
    sound.play("tick", 0.32);
    c.anim(flash, [{ opacity: 0, transform: "scale(.3)" }, { opacity: 1, transform: "scale(1)", offset: 0.22 }, { opacity: 0, transform: "scale(1.5)" }], { duration: 440, easing: "ease-out", fill: "none" });
    rays.forEach((r, k) =>
      c.anim(r, [{ opacity: 1, transform: "scale(.35)" }, { opacity: 0.9, transform: "scale(1)", offset: 0.4 }, { opacity: 0, transform: "scale(1.3)" }], { duration: 280 + k * 26, delay: k % 2 ? 40 : 0, easing: "cubic-bezier(.1,.8,.3,1)", fill: "none" }),
    );
    bits.forEach((b, k) => {
      const vx = -12 + k * 6.5 + (k % 2) * 2;
      const vy = -16 - (k % 3) * 5;
      const fr: Keyframe[] = [];
      for (let s = 0; s <= 6; s++) {
        const t = s / 6;
        fr.push({ transform: `translate(${f1(vx * t)}px, ${f1(vy * t + 28 * t * t)}px)`, opacity: t < 0.75 ? 1 : (1 - t) * 4 });
      }
      c.anim(b, fr, { duration: 520 + k * 40, easing: "linear", fill: "none" });
    });
    c.anim(
      db,
      [0, -2.4, 2, -1.3, 0.7, -0.3, 0].map((d, k) => ({ transform: `translate(${d}px, 0) rotate(${(d * 0.5).toFixed(2)}deg)`, offset: k / 6 })),
      { duration: big ? 480 : 380, easing: "ease-out", fill: "none" },
    );
    c.anim(hot, [{ opacity: 1 }, { opacity: 0.3 }, { opacity: 1 }, { opacity: 0.6 }, { opacity: 1 }], { duration: 360, fill: "none" });
    smoke.forEach((s, k) =>
      c.anim(
        s,
        [
          { opacity: 0, transform: "translate(0, 0) scale(.6)" },
          { opacity: 0.5, transform: "translate(-1px, -4px) scale(.9)", offset: 0.25 },
          { opacity: 0, transform: `translate(${k ? -7 : -3}px, -20px) scale(1.5)` },
        ],
        { duration: 1700 + k * 400, delay: 140 + k * 220, easing: "cubic-bezier(.2,.6,.4,1)", fill: "none" },
      ),
    );
  };

  await land(c, S, 0, [6, -12], -2.5);
  await c.wait(280);
  // the call runs down the wire as a short travelling light
  const len = trail.getTotalLength();
  const seg = 16;
  trail.style.strokeDasharray = `${seg} ${len + seg}`;
  trail.style.opacity = "1";
  const head = el("circle", { r: 5, fill: "url(#vg-glow)" }, L);
  const pts: Keyframe[] = [];
  for (let k = 0; k <= 24; k++) {
    const q = trail.getPointAtLength((len * k) / 24);
    pts.push({ transform: `translate(${f1(q.x)}px, ${f1(q.y)}px)` });
  }
  const ease = "cubic-bezier(.55,0,.85,.55)";
  const ha = c.anim(head, pts, { duration: 820, easing: ease });
  await done(c.anim(trail, [{ strokeDashoffset: seg }, { strokeDashoffset: -len + 2 }], { duration: 820, easing: ease }));
  ha.cancel();
  head.remove();
  trail.style.opacity = "0";
  // anticipation, then the relay fails
  await go(c, db, [{ transform: "none" }, { transform: "scale(1.03, .97)" }], { duration: 110, easing: "ease-in" });
  db.style.transform = "none";
  spark(true);
  hot.style.opacity = "1";
  react(() => spark(false));
  c.anim(lever, [{ transform: "rotate(0deg)" }, { transform: "rotate(204deg)", offset: 0.6 }, { transform: "rotate(172deg)", offset: 0.82 }, { transform: "rotate(180deg)" }], { duration: 420, easing: "cubic-bezier(.3,.7,.4,1)" });
  c.anim(halo, [{ opacity: 0 }, { opacity: 0.9, offset: 0.2 }, { opacity: 0.3, offset: 0.35 }, { opacity: 1 }], { duration: 520 });
  await c.wait(260);
  await go(c, tk, [{ transform: "translateY(27px)" }, { transform: "translateY(-2.5px)", offset: 0.75 }, { transform: "translateY(0)" }], { duration: 640, easing: "cubic-bezier(.25,.7,.3,1)" });
  await c.wait(420);
  // the red pen strikes the claim
  const pen = makePen(L);
  await penStroke(c, pen, strike, 460);
  await penTo(c, pen, PEN_HOME, 520, "cubic-bezier(.5,0,.7,.4)");
};

// ------------------------------------------------------------------ 2. Tool-call rule
const toolCallRule: Scene = async (L, { c, still, react }) => {
  // the tool-results tray: an empty wire basket with depth
  const X = 116;
  const Y = 62;
  const W = 114;
  const H = 78;
  const inset = { l: 11, t: 12, r: 7, b: 6 };
  const fx = X + inset.l;
  const fy = Y + inset.t;
  const fw = W - inset.l - inset.r;
  const fh = H - inset.t - inset.b;
  softShadow(el("g", { transform: "translate(-4 5)" }, L), rrD(X, Y, W, H, 4), 1.1);
  const tray = el("g", { id: nid("vg-tray") }, L);
  el("rect", { x: X, y: Y, width: W, height: H, rx: 4, fill: "#0b101b" }, tray);
  el("rect", { x: fx, y: fy, width: fw, height: fh, fill: "#0d1320" }, tray);
  const mesh = el("g", { stroke: "#56627e", "stroke-width": 0.55, fill: "none" }, tray);
  for (let x = fx + 7; x < fx + fw; x += 7.5) el("path", { d: `M${f1(x)} ${fy} V${fy + fh}` }, mesh);
  for (let y = fy + 7; y < fy + fh; y += 7.5) el("path", { d: `M${fx} ${f1(y)} H${fx + fw}` }, mesh);
  el("rect", { x: fx, y: fy, width: fw, height: fh, fill: "url(#vg-floor)" }, tray);
  // walls: wires from the rim down to the floor, and one ring halfway
  const walls = el("g", { stroke: "#6a7693", "stroke-width": 0.6, fill: "none", opacity: 0.9 }, tray);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  for (let t = 0; t <= 1.001; t += 1 / 9) {
    el("path", { d: `M${f1(lerp(X, X + W, t))} ${Y} L${f1(lerp(fx, fx + fw, t))} ${fy}` }, walls);
    el("path", { d: `M${f1(lerp(X, X + W, t))} ${Y + H} L${f1(lerp(fx, fx + fw, t))} ${fy + fh}` }, walls);
  }
  for (let t = 0; t <= 1.001; t += 1 / 6) {
    el("path", { d: `M${X} ${f1(lerp(Y, Y + H, t))} L${fx} ${f1(lerp(fy, fy + fh, t))}` }, walls);
    el("path", { d: `M${X + W} ${f1(lerp(Y, Y + H, t))} L${fx + fw} ${f1(lerp(fy, fy + fh, t))}` }, walls);
  }
  el("rect", { x: f1(lerp(X, fx, 0.5)), y: f1(lerp(Y, fy, 0.5)), width: f1(lerp(W, fw, 0.5)), height: f1(lerp(H, fh, 0.5)), rx: 2 }, walls);
  el("rect", { x: X, y: Y, width: W, height: H, rx: 4, fill: "none", stroke: "#05070d", "stroke-width": 3.6, opacity: 0.6 }, tray);
  el("rect", { x: X, y: Y, width: W, height: H, rx: 4, fill: "none", stroke: "url(#vg-metal)", "stroke-width": 2.2 }, tray);
  el("path", { d: `M${X + 4} ${Y - 0.4} H${X + W - 4} Q${X + W + 0.4} ${Y - 0.4} ${X + W + 0.4} ${Y + 4} V${Y + H - 4}`, fill: "none", stroke: "#ffe6bd", "stroke-width": 0.7, opacity: 0.55 }, tray);
  // the tag clipped to the front of the tray
  const tag = el("g", { transform: `translate(${X + W / 2 + 4} ${Y + H + 1}) rotate(-2.5)` }, L);
  softShadow(el("g", { transform: "translate(-2 2.5)" }, tag), rrD(-31, -6, 62, 15, 1.5), 0.8);
  el("rect", { x: -31, y: -6, width: 62, height: 15, rx: 1.5, fill: "url(#vg-paper)" }, tag);
  el("rect", { x: -31, y: -6, width: 62, height: 15, rx: 1.5, fill: "url(#vg-fibre)" }, tag);
  el("rect", { x: -4, y: -8.5, width: 8, height: 5.5, rx: 1, fill: "url(#vg-metal)" }, tag);
  const tl = el("text", { x: 0, y: 5.3, class: "vg-tag", "text-anchor": "middle" }, tag);
  tl.textContent = "tool results";

  // the reply: two lines tall, so the correction can go under it
  const S = slip(L, 10, 12, ["“Arrives ", "Monday", ".”"], { h: 53, minW: 122, seed: 33 });
  const mb = S.r[1].box;
  const end = mb.x + mb.w + 0.8;
  const caret = el("path", { d: `M${f1(end - 4.2)} 33.5 L${f1(end + 0.3)} 26.2 L${f1(end + 4.6)} 33.2`, class: "vg-ink" }, S.body);
  hideStroke(caret);
  const note = el("text", { x: f1(mb.x + 2), y: 46, class: "vg-note" }, S.body);
  note.textContent = "no tool said";
  note.style.clipPath = "inset(0 100% 0 0)";

  const rest: P = [X + W / 2 + 2, Y + H / 2 - 2];
  const lp = makeLoupe(L, 18, still ? rest : [-30, VH + 30], tray, 1.55);
  if (still) {
    showStroke(caret);
    note.style.clipPath = "none";
    return;
  }
  await land(c, S, 0, [8, -12], -2);
  await c.wait(200);
  // the loupe looks through the tray: corners, middle, again
  await loupeTo(c, lp, [rest], 950, "cubic-bezier(.3,.1,.2,1)");
  react(() => void loupeShake(c, lp, 5));
  await loupeTo(c, lp, [
    [X + 30, Y + 26],
    [X + W - 24, Y + 46],
    [X + 36, Y + 52],
    [X + W - 30, Y + 24],
    rest,
  ], 420);
  await c.wait(260);
  await loupeShake(c, lp);
  await c.wait(260);
  // nothing in it: the pen marks where the claim has no source
  const pen = makePen(L);
  await penStroke(c, pen, caret, 300, "cubic-bezier(.5,.1,.5,1)");
  await penWrite(c, pen, note, 950);
  await penTo(c, pen, PEN_HOME, 520, "cubic-bezier(.5,0,.7,.4)");
};

// ------------------------------------------------------------------ 3. Numbers and times
const numbers: Scene = async (L, { c, still, react }) => {
  // the receipt: the tool's data, on dark thermal paper with torn ends
  const RX = 22;
  const RY = 56;
  const RW = 172;
  const RH = 86;
  const rcWrap = el("g", { transform: `translate(${RX} ${RY}) rotate(1.2)` }, L);
  const rcBody = el("g", { class: "vg-lift" }, rcWrap);
  const r = rng(17);
  let rd = "M0 2";
  for (let x = 0; x < RW; x += 4) rd += ` L${f1(x + 2)} ${f1(r() * 1.8)} L${f1(x + 4)} 2`;
  rd += ` V${RH - 2}`;
  for (let x = RW; x > 0; x -= 4) rd += ` L${f1(x - 2)} ${f1(RH - r() * 1.8)} L${f1(x - 4)} ${RH - 2}`;
  rd += " Z";
  const rsh = el("g", {}, rcBody);
  rsh.style.transform = "translate(-3px, 4px)";
  softShadow(rsh, rd, 1.2);
  const rc = el("g", { id: nid("vg-rc") }, rcBody);
  el("path", { d: rd, fill: "url(#vg-rcpt)", stroke: "#26324e", "stroke-width": 0.6 }, rc);
  el("path", { d: `M${RW - 0.4} 4 V${RH - 6}`, stroke: "#ffe2b0", "stroke-width": 0.5, opacity: 0.25 }, rc);
  const ly = [26, 46, 66];
  const l1 = el("text", { x: 12, y: ly[0], class: "vg-mono" }, rc);
  l1.textContent = '{"visa": "Schengen",';
  const l2 = el("text", { x: 12, y: ly[1], class: "vg-mono" }, rc);
  l2.textContent = ' "adult": true,';
  const mark = el("rect", { class: "vg-marker" }, rc);
  const l3 = runs(rc, [' "fee": ', "null", "}"], 12, ly[2], "vg-mono");
  const nb = l3[1].box;
  mark.setAttribute("x", f1(nb.x - 2));
  mark.setAttribute("y", f1(nb.y - 1.2));
  mark.setAttribute("width", f1(nb.w + 3.2));
  mark.setAttribute("height", f1(nb.h + 2.4));
  mark.style.transform = "scaleX(0)";
  const lines = [[l1], [l2], l3.map((x) => x.t)];

  const S = slip(L, 10, 10, ["“Visas cost ", "€80", ".”"], { h: 34, seed: 7 });
  const ring = el("path", { d: ringD(S.r[1].box), class: "vg-ink" }, S.body);
  hideStroke(ring);

  const rest: P = [214, 124];
  const lp = makeLoupe(L, 15, still ? rest : [VW + 30, 30], rc, 1.7);
  const marked = () => {
    mark.style.transform = "none";
    l3[1].t.classList.add("vg-on-marker");
  };
  if (still) {
    marked();
    showStroke(ring);
    return;
  }
  await Promise.all([land(c, S, 0, [6, -12], -2), land(c, { body: rcBody, sh: rsh }, 160, [-8, 14], 2.5)]);
  react(() => void loupeShake(c, lp, 5));
  // read every line, under the glass
  for (let i = 0; i < 3; i++) {
    const t = lines[i];
    const last = t[t.length - 1];
    const x0 = 12 + 6;
    const x1 = Number(last.getAttribute("x")) + last.getComputedTextLength() - 6;
    const a = mapPt(rc, L, x0, ly[i] - 4);
    const b = mapPt(rc, L, i === 2 ? nb.x + nb.w / 2 : x1, ly[i] - 4);
    await loupeTo(c, lp, [a], i ? 300 : 620, "cubic-bezier(.4,.1,.3,1)");
    t.forEach((n) => c.anim(n, [{ fill: "#c9d2e0" }, { fill: "#ffe2a8", offset: 0.2 }, { fill: "#ffe2a8", offset: 0.8 }, { fill: "#c9d2e0" }], { duration: 820, fill: "none" }));
    await loupeTo(c, lp, [b], 820, "cubic-bezier(.45,.05,.55,.95)");
  }
  // the fee is null: marked, and the glass rests
  await c.wait(200);
  await go(c, mark, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 300, easing: "cubic-bezier(.3,.6,.3,1)" });
  l3[1].t.classList.add("vg-on-marker");
  await c.wait(320);
  await loupeTo(c, lp, [rest], 620, "cubic-bezier(.3,.1,.2,1)");
  // and the number that came from nowhere is ringed
  const pen = makePen(L);
  await penStroke(c, pen, ring, 640, "cubic-bezier(.35,.1,.45,1)");
  await penTo(c, pen, PEN_HOME, 520, "cubic-bezier(.5,0,.7,.4)");
};

// ------------------------------------------------------------------ 4. Claim by claim
const claims: Scene = async (L, { c, still, react }) => {
  const SX = 8;
  const SY = 16;
  const H = 30;
  const parts = ["“Ships Friday", " via FedEx,", " tracked.”"];
  const verdict = ["ok", "bad", "ok"] as const;
  // measure the whole line once, then cut the paper between the claims
  const meas = el("g", { opacity: 0 }, L);
  const m = runs(meas, parts, 10, 20, "vg-said vg-said-s");
  meas.remove();
  const W = Math.round(m[2].box.x + m[2].box.w + 10);
  const cuts = [0, m[1].box.x + 1.6, m[2].box.x + 1.6, W];
  const r = rng(29);
  const tears = [1, 2].map((k) => {
    const pts: P[] = [];
    for (let y = 0; y <= H; y += 2.4) pts.push([cuts[k] + (r() - 0.5) * 3.4, Math.min(y, H)]);
    pts[pts.length - 1][1] = H;
    return pts;
  });
  const whole = el("g", { transform: `translate(${SX} ${SY})` }, L);
  const wholeBody = el("g", { class: "vg-lift" }, whole);
  // while the slip is whole it casts one shadow; each strip casts its own once torn
  const wholeSh = el("g", {}, wholeBody);
  softShadow(wholeSh, rrD(0, 0, W, H, 0.8));
  wholeSh.style.transform = "translate(-3px, 4px)";
  const strips = [0, 1, 2].map((i) => {
    const left = i ? tears[i - 1] : null;
    const right = i < 2 ? tears[i] : null;
    const x0 = cuts[i];
    const x1 = cuts[i + 1];
    let d = `M${f1(left ? left[0][0] : x0 + 0.8)} 0`;
    d += right ? ` H${f1(right[0][0])}` : ` H${f1(x1 - 0.8)} Q${x1} 0 ${x1} 0.8 V${H - 0.8} Q${x1} ${H} ${f1(x1 - 0.8)} ${H}`;
    if (right) d += right.map((p) => ` L${f1(p[0])} ${f1(p[1])}`).join("");
    d += left ? ` H${f1(left[left.length - 1][0])}` : ` H0.8 Q0 ${H} 0 ${H - 0.8} V0.8 Q0 0 0.8 0`;
    if (left) d += [...left].reverse().map((p) => ` L${f1(p[0])} ${f1(p[1])}`).join("");
    d += " Z";
    const g = el("g", {}, wholeBody);
    const body = el("g", { class: "vg-lift" }, g);
    const sh = el("g", {}, body);
    sh.style.transform = "translate(-3px, 4px)";
    softShadow(sh, d);
    if (!still) sh.style.opacity = "0";
    el("path", { d, fill: "url(#vg-paper)" }, body);
    el("path", { d, fill: "url(#vg-fibre)" }, body);
    // torn edges show their fibres: a bright lip and a fuzzy shadow line
    const lips = el("g", { class: "vg-lips" }, body);
    for (const t of [left, right]) {
      if (!t) continue;
      const pd = t.map((p, k) => `${k ? "L" : "M"}${f1(p[0])} ${f1(p[1])}`).join(" ");
      el("path", { d: pd, fill: "none", stroke: "#fffdf7", "stroke-width": 1.1, opacity: 0.9 }, lips);
      el("path", { d: pd, fill: "none", stroke: "#c8bca4", "stroke-width": 0.5, opacity: 0.8, transform: `translate(${t === left ? 1 : -1} 0)` }, lips);
    }
    if (!still) lips.style.opacity = "0";
    const [run] = runs(body, [parts[i]], m[i].box.x, 20, "vg-said vg-said-s");
    const mk =
      verdict[i] === "bad"
        ? el("path", { d: strikeD(run.box), class: "vg-ink" }, body)
        : el("path", { d: tickD(x1 + 7, 15.5), class: "vg-tick" }, body);
    hideStroke(mk);
    return { g, body, sh, mk, x0, x1, lips };
  });
  // where each claim lands: its own row, a little askew
  const rows = [0, 42, 84];
  const rot = [-1.6, 1.4, -0.8];
  const dest = (i: number) => {
    const dx = 2 + i * 9 - strips[i].x0;
    return `translate(${f1(dx)}px, ${rows[i]}px) rotate(${rot[i]}deg)`;
  };
  // the struck claim ends up pushed a little aside
  const aside = (i: number) => `translate(${f1(2 + i * 9 - strips[i].x0 + 5)}px, ${rows[i]}px) rotate(${rot[i] + 1.2}deg)`;
  let pushed = false;
  const now = (i: number) => (pushed && verdict[i] === "bad" ? aside(i) : dest(i));
  if (still) {
    wholeSh.style.opacity = "0";
    strips.forEach((s, i) => {
      s.body.style.transform = verdict[i] === "bad" ? aside(i) : dest(i);
      showStroke(s.mk);
    });
    return;
  }
  await land(c, { body: wholeBody, sh: wholeSh }, 0, [8, -12], -2);
  await c.wait(460);
  // tension, then the tear
  await Promise.all(
    strips.map((s, i) =>
      go(c, s.body, [{ transform: "none" }, { transform: `translate(${(i - 1) * 1.4}px, ${i === 1 ? -0.6 : 0.4}px) rotate(${(i - 1) * 0.9}deg)` }], { duration: 200, easing: "cubic-bezier(.5,0,.8,.4)" }),
    ),
  );
  sound.play("tick", 0.3);
  strips.forEach((s) => {
    c.anim(s.lips, [{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
    s.sh.style.opacity = "1";
  });
  c.anim(wholeSh, [{ opacity: 1 }, { opacity: 0 }], { duration: 120 });
  await Promise.all(
    strips.map(async (s, i) => {
      const from = s.body.style.transform || "none";
      const dx = 2 + i * 9 - s.x0;
      const sh = c.anim(s.sh, [{ transform: "translate(-3px, 4px)" }, { transform: "translate(-8px, 11px)", offset: 0.45 }, { transform: "translate(-3px, 4px)" }], { duration: 760, delay: i * 110, easing: "ease-in-out" });
      await go(
        c,
        s.body,
        [
          { transform: from },
          { transform: `translate(${f1(dx * 0.55)}px, ${f1(rows[i] * 0.45 - 5)}px) rotate(${rot[i] * 2.6}deg) scale(1.04)`, offset: 0.45 },
          { transform: `translate(${f1(dx)}px, ${rows[i] + 1.2}px) rotate(${rot[i] * 0.6}deg)`, offset: 0.8 },
          { transform: dest(i) },
        ],
        { duration: 760, delay: i * 110, easing: "cubic-bezier(.3,.1,.3,1)" },
      );
      keep(sh);
    }),
  );
  react(() =>
    strips.forEach((s, i) =>
      c.anim(s.body, [{ transform: now(i) }, { transform: `${now(i)} rotate(${i % 2 ? 2.4 : -2.4}deg)`, offset: 0.3 }, { transform: `${now(i)} rotate(${i % 2 ? -1 : 1}deg)`, offset: 0.65 }, { transform: now(i) }], { duration: 520, delay: i * 60, easing: "ease-out", fill: "none" }),
    ),
  );
  await c.wait(260);
  // each claim checked against the documents: backed ones tick, the pen strikes the other
  const pen = makePen(L);
  for (let i = 0; i < 3; i++) {
    if (verdict[i] === "bad") {
      await penStroke(c, pen, strips[i].mk, 420, "cubic-bezier(.5,.1,.5,1)");
      pushed = true;
      void go(c, strips[i].body, [{ transform: dest(i) }, { transform: aside(i) }], { duration: 420, easing: "cubic-bezier(.22,1,.36,1)" });
      await penTo(c, pen, PEN_HOME, 420, "cubic-bezier(.5,0,.7,.4)");
    } else {
      const len = hideStroke(strips[i].mk);
      sound.play("tick", 0.22);
      await go(c, strips[i].mk, [{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: 300, easing: "cubic-bezier(.5,0,.3,1)" });
    }
    await c.wait(160);
  }
};

// ------------------------------------------------------------------ mount
const SCENES: Record<string, [Scene, string]> = {
  strike: [actionCheck, "The bot says Done, it's cancelled. The call to cancel_order returns 503, and cancelled is struck out."],
  caret: [toolCallRule, "The bot says Arrives Monday. The tool results tray is empty, so a caret is marked after Monday: no tool said."],
  ring: [numbers, "The bot says Visas cost 80 euros. The receipt has no fee in it, so 80 euros is circled."],
  split: [claims, "The bot says Ships Friday via FedEx, tracked. The sentence tears into three claims: Ships Friday is backed, via FedEx is struck, tracked is backed."],
};

export async function mountChecks(reduce: boolean) {
  await document.fonts.ready;
  const samples = document.querySelectorAll<HTMLElement>("#how .sample[data-act]");
  if (samples.length) sharedDefs();
  samples.forEach((s, i) => {
    const entry = SCENES[s.dataset.act ?? ""];
    if (entry) tile(s, entry[1], entry[0], reduce, i, i * 260);
  });
}
