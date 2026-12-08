// Wave 2 motion for #problem, #how and the section marks. Owner: story motion agent.
//
// Every mark on the page is one pen: a filled outline with pressure (it lands, swells mid-stroke
// and tapers off), a slight wobble, revealed by a <mask> whose centre line is drawn with a dash.
// The outlines in index.html were generated with penPiece() below, so without JS or with
// reduced motion every mark is simply there, fully drawn. This module hides them and redraws
// them as each section arrives, once. The word strikes are rebuilt here from the measured text.
import { EASE_OUT, EASE_PEN, onceInView, play, reduceMotion, wait } from "./pen";
import { sound } from "../sound";

const NS = "http://www.w3.org/2000/svg";
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- pen geometry

export interface PenOpts {
  /** peak nib width, in the SVG's user units */
  w: number;
  seed?: number;
  /** centre-line drift amplitude (defaults to 8 % of w) */
  wobble?: number;
  /** share of the stroke spent landing the pen (pressure rising) */
  attack?: number;
  /** share of the stroke spent lifting off (pressure falling) */
  release?: number;
  /** width where the pen lands, as a share of w */
  head?: number;
  /** width where it lifts off, as a share of w */
  tail?: number;
  /** sample spacing along the stroke */
  step?: number;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const f1 = (n: number) => String(Math.round(n * 10) / 10);

function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

let scratch: SVGPathElement | null = null;
function sampler(d: string): SVGPathElement {
  if (!scratch) {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;visibility:hidden";
    scratch = document.createElementNS(NS, "path");
    svg.appendChild(scratch);
    document.body.appendChild(svg);
  }
  scratch.setAttribute("d", d);
  return scratch;
}

/** Closed outline through points, smoothed with quadratic curves through the midpoints. */
function closedPath(p: number[][]): string {
  const n = p.length;
  const mid = (i: number) => {
    const a = p[i % n];
    const b = p[(i + 1) % n];
    return `${f1((a[0] + b[0]) / 2)} ${f1((a[1] + b[1]) / 2)}`;
  };
  let d = `M${mid(n - 1)}`;
  for (let i = 0; i < n; i++) d += `Q${f1(p[i][0])} ${f1(p[i][1])} ${mid(i)}`;
  return d + "Z";
}

/** Open, smoothed line through points (the centre line the mask draws along). */
function openPath(p: number[][]): string {
  const n = p.length;
  const mid = (i: number) => `${f1((p[i][0] + p[i + 1][0]) / 2)} ${f1((p[i][1] + p[i + 1][1]) / 2)}`;
  let d = `M${f1(p[0][0])} ${f1(p[0][1])}L${mid(0)}`;
  for (let i = 1; i < n - 1; i++) d += `Q${f1(p[i][0])} ${f1(p[i][1])} ${mid(i)}`;
  return d + `L${f1(p[n - 1][0])} ${f1(p[n - 1][1])}`;
}

/**
 * A pressure-width pen stroke along the centre line `d`.
 * Returns the filled outline, the (wobbled) centre line, and a mask width that covers it.
 */
export function penShape(d: string, o: PenOpts) {
  const path = sampler(d);
  const L = path.getTotalLength();
  const step = o.step ?? Math.max(0.9, o.w * 0.5);
  const n = Math.max(6, Math.ceil(L / step));
  const r = rng(o.seed ?? 7);
  const fa = 0.6 + r() * 0.7;
  const fb = 1.7 + r() * 1.4;
  const pa = r() * TAU;
  const pb = r() * TAU;
  const pc = r() * TAU;
  const wob = o.wobble ?? o.w * 0.08;
  const head = o.head ?? 0.35;
  const tail = o.tail ?? 0.12;
  const attack = o.attack ?? 0.12;
  const release = o.release ?? 0.32;
  const nib = -0.6; // a slightly broad nib held at about -35 degrees

  const raw: number[][] = [];
  for (let i = 0; i <= n; i++) {
    const q = path.getPointAtLength((L * i) / n);
    raw.push([q.x, q.y]);
  }
  const mid: number[][] = [];
  const left: number[][] = [];
  const right: number[][] = [];
  let maxHw = 0;
  let t0: number[] = [1, 0];
  let t1: number[] = [1, 0];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = raw[Math.max(0, i - 1)];
    const b = raw[Math.min(n, i + 1)];
    let tx = b[0] - a[0];
    let ty = b[1] - a[1];
    const m = Math.hypot(tx, ty) || 1;
    tx /= m;
    ty /= m;
    if (i === 0) t0 = [tx, ty];
    if (i === n) t1 = [tx, ty];
    const nx = -ty;
    const ny = tx;
    // the hand drifts a little off the ideal line, but lands on target
    const drift = wob * (0.65 * Math.sin(TAU * fa * t + pa) + 0.35 * Math.sin(TAU * fb * t + pb)) * smooth(0, 0.2, t);
    const cx = raw[i][0] + nx * drift;
    const cy = raw[i][1] + ny * drift;
    // pressure: lands, swells through the middle, lifts off
    let p =
      lerp(head, 1, smooth(0, attack, t)) *
      lerp(1, tail, smooth(1 - release, 1, t)) *
      (0.9 + 0.1 * Math.sin(Math.PI * t)) *
      (1 + 0.03 * Math.sin(TAU * fb * 1.3 * t + pc));
    // the pen slows at a corner, so the ink pools a little
    if (i > 0 && i < n) {
      const ux = raw[i][0] - raw[i - 1][0];
      const uy = raw[i][1] - raw[i - 1][1];
      const vx = raw[i + 1][0] - raw[i][0];
      const vy = raw[i + 1][1] - raw[i][1];
      const turn = Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy));
      p *= 1 + 0.22 * Math.min(1, turn / 0.9);
    }
    const nibF = 0.74 + 0.26 * Math.abs(Math.sin(Math.atan2(ty, tx) - nib));
    const hw = (o.w / 2) * p * nibF;
    maxHw = Math.max(maxHw, hw);
    mid.push([cx, cy]);
    left.push([cx + nx * hw, cy + ny * hw]);
    right.push([cx - nx * hw, cy - ny * hw]);
  }
  const hw0 = Math.hypot(left[0][0] - mid[0][0], left[0][1] - mid[0][1]);
  const hwn = Math.hypot(left[n][0] - mid[n][0], left[n][1] - mid[n][1]);
  const outline = [
    [mid[0][0] - t0[0] * hw0, mid[0][1] - t0[1] * hw0],
    ...left,
    [mid[n][0] + t1[0] * hwn * 1.2, mid[n][1] + t1[1] * hwn * 1.2],
    ...right.reverse(),
  ];
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of outline) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return {
    ink: closedPath(outline),
    spine: openPath(mid),
    maskW: Math.round((maxHw * 2 + Math.max(1, o.w * 0.35)) * 10) / 10,
    box: [x0, y0, x1 - x0, y1 - y0],
  };
}

/** Markup for one stroke: its mask (centre line) and the inked outline it reveals. */
export function penPiece(id: string, d: string, o: PenOpts): string {
  const s = penShape(d, o);
  const pad = s.maskW;
  const [x, y, w, h] = s.box;
  return (
    `<mask id="${id}" maskUnits="userSpaceOnUse" x="${f1(x - pad)}" y="${f1(y - pad)}" width="${f1(w + 2 * pad)}" height="${f1(h + 2 * pad)}">` +
    `<path class="pen-mask" d="${s.spine}" fill="none" stroke="#fff" stroke-width="${s.maskW}" stroke-linecap="round" stroke-linejoin="round"/></mask>` +
    `<path class="pen-ink" d="${s.ink}" fill="currentColor" mask="url(#${id})"/>`
  );
}

/** A hand-drawn loop: starts at `start` (radians), goes round once and overshoots its start. */
export function loopPath(cx: number, cy: number, r: number, start = -1.0, over = 0.55, seed = 3): string {
  const rnd = rng(seed);
  const ph = rnd() * TAU;
  const sweep = -(TAU + over); // counter-clockwise on screen, like most hands
  const pts: string[] = [];
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = start + sweep * t;
    const rr = r * (1 + 0.1 * t + 0.02 * Math.sin(a * 2 + ph));
    pts.push(`${f1(cx + Math.cos(a) * rr)} ${f1(cy + Math.sin(a) * rr * 0.94)}`);
  }
  return "M" + pts.join("L");
}

// ---------------------------------------------------------------- drawing

const capOf = (m: SVGPathElement) => parseFloat(m.getAttribute("stroke-width") || "4");

/** Hide a mask's centre line. The gap is long enough that no round cap peeks out. */
function hide(m: SVGPathElement | null): void {
  if (!m || reduceMotion) return;
  const L = m.getTotalLength();
  const c = capOf(m);
  m.style.strokeDasharray = `${L} ${2 * L + 2 * c}`;
  m.style.strokeDashoffset = `${L + c}`;
}

/** Draw a hidden mask line from start to end. Resolves when the pen lifts. */
function stroke(
  m: SVGPathElement | null,
  { duration = 420, delay = 0, easing = EASE_PEN } = {},
): Promise<void> {
  if (!m || reduceMotion) return Promise.resolve();
  const L = m.getTotalLength();
  const c = capOf(m);
  m.style.strokeDasharray = `${L} ${2 * L + 2 * c}`;
  const a = m.animate([{ strokeDashoffset: L + c }, { strokeDashoffset: 0 }], {
    duration,
    delay,
    easing,
    fill: "both",
  });
  return a.finished.then(
    () => {
      m.style.strokeDasharray = "";
      m.style.strokeDashoffset = "";
      a.cancel();
    },
    () => undefined,
  );
}

/** How long a stroke takes, from its length on screen. A pen is quick, never instant. */
function durationFor(m: SVGPathElement, { base = 170, perPx = 4.2, min = 220, max = 720 } = {}): number {
  const svg = m.ownerSVGElement;
  const vb = svg?.viewBox.baseVal;
  const scale = svg && vb && vb.width ? svg.getBoundingClientRect().width / vb.width : 1;
  return clamp(base + m.getTotalLength() * scale * perPx, min, max);
}

/** Draw every stroke of a mark in document order, lifting the pen briefly between them. */
async function drawMark(svg: SVGSVGElement, delay = 0): Promise<void> {
  const masks = Array.from(svg.querySelectorAll<SVGPathElement>(".pen-mask"));
  for (let i = 0; i < masks.length; i++) {
    await stroke(masks[i], { duration: durationFor(masks[i]), delay: i === 0 ? delay : 80 });
  }
}

const hideMark = (svg: Element | null) =>
  svg?.querySelectorAll<SVGPathElement>(".pen-mask").forEach((m) => hide(m));

/** Keep an element invisible until its entrance plays (never with reduced motion). */
function arm(el: HTMLElement | SVGElement | null): void {
  if (el && !reduceMotion) el.style.opacity = "0";
}

/** Fade and lift an armed element in. */
function rise(el: HTMLElement | null, { delay = 0, y = 14, duration = 700 } = {}): Promise<void> {
  if (!el) return Promise.resolve();
  const p = play(el, [{ opacity: 0, transform: `translateY(${y}px)` }, { opacity: 1, transform: "none" }], {
    duration,
    delay,
    easing: EASE_OUT,
  });
  el.style.opacity = "";
  return p;
}

/**
 * Run jobs at least `gap` ms apart, never before `after()`. Jobs that arrive together (several
 * columns entering the viewport in one frame) run in their `order`, not the observers' order.
 */
function queue(gap: number, after: () => number = () => 0) {
  let next = 0;
  let batch: [number, () => void][] = [];
  const flush = () => {
    const jobs = batch.sort((a, b) => a[0] - b[0]);
    batch = [];
    for (const [, fn] of jobs) {
      const now = performance.now();
      const at = Math.max(now, next, after());
      next = at + gap;
      setTimeout(fn, at - now);
    }
  };
  return (order: number, fn: () => void) => {
    if (!batch.length) setTimeout(flush, 0);
    batch.push([order, fn]);
  };
}

// ---------------------------------------------------------------- marks sized to the text
//
// Three marks are laid out from the measured word: a strike through it, an underline under it,
// and a loose ring round it. Each host holds an <svg class="pen-strike|pen-under|pen-ring">
// generated by markGeom() at a typical size, so the mark is drawn without JS (CSS mirrors the
// same box in em). Here it is rebuilt to the real box, hidden, and drawn when its turn comes.

export type MarkKind = "strike" | "under" | "ring";

interface Mark {
  host: HTMLElement;
  svg: SVGSVGElement;
  kind: MarkKind;
  id: string;
  seed: number;
  inked: boolean;
}
const marks: Mark[] = [];

/**
 * Geometry of a mark for a word box of W x H px at font size fs. All offsets are in fs and the
 * box, so story.css can place the no-JS fallback with the same numbers in em and %.
 */
export function markGeom(kind: MarkKind, W: number, H: number, fs: number) {
  if (kind === "strike") {
    // starts just before the word, rises a little, overshoots the end
    const padL = 0.2 * fs;
    const sw = W + 0.6 * fs;
    const h = 0.9 * fs;
    const yc = h / 2;
    const rise = clamp(0.035 * W, 0.06 * fs, 0.15 * fs);
    const x0 = padL - 0.08 * fs;
    const x1 = padL + W + 0.2 * fs;
    const y0 = yc + rise * 0.55;
    const y1 = yc - rise * 0.45;
    const dx = x1 - x0;
    const bow = 0.035 * fs;
    return {
      left: -padL,
      top: H * 0.56 - h / 2,
      w: sw,
      h,
      d: `M${f1(x0)} ${f1(y0)}C${f1(x0 + dx * 0.3)} ${f1(y0 - bow)} ${f1(x0 + dx * 0.68)} ${f1(y1 + bow * 0.5)} ${f1(x1)} ${f1(y1)}`,
      o: {
        w: fs < 18 ? Math.max(2.1, 0.15 * fs) : Math.max(3.4, 0.1 * fs),
        wobble: 0.014 * fs,
        head: 0.6,
        attack: 0.05,
        release: 0.38,
        tail: 0.14,
        step: Math.max(1.6, fs * 0.12),
      },
    };
  }
  if (kind === "under") {
    // a quick emphasis line under the word: lands a touch low, lifts away at the end
    const padL = 0.15 * fs;
    const sw = W + 0.45 * fs;
    const h = 0.5 * fs;
    const x0 = padL - 0.06 * fs;
    const x1 = padL + W + 0.2 * fs;
    const y0 = h * 0.52;
    const y1 = h * 0.4;
    const dx = x1 - x0;
    const sag = 0.05 * fs;
    return {
      left: -padL,
      top: H * 0.93 - h / 2,
      w: sw,
      h,
      d: `M${f1(x0)} ${f1(y0)}C${f1(x0 + dx * 0.35)} ${f1(y0 + sag)} ${f1(x0 + dx * 0.7)} ${f1(y1 + sag * 0.6)} ${f1(x1)} ${f1(y1)}`,
      o: {
        w: fs < 18 ? Math.max(1.6, 0.12 * fs) : Math.max(3, 0.075 * fs),
        wobble: 0.01 * fs,
        head: 0.55,
        attack: 0.06,
        release: 0.42,
        tail: 0.12,
        step: Math.max(1.4, fs * 0.1),
      },
    };
  }
  // ring: an ellipse that clears the word, starts upper left, closes past its start
  const px = 0.42 * fs;
  const py = 0.34 * fs;
  const sw = W + 2 * px;
  const h = H + 2 * py;
  return {
    left: -px,
    top: -py,
    w: sw,
    h,
    d: ringPath(sw / 2, h / 2, W / 2 + px * 0.86, H / 2 + py * 0.62),
    o: {
      w: Math.max(1.8, 0.13 * fs),
      wobble: 0.02 * fs,
      head: 0.5,
      attack: 0.08,
      release: 0.24,
      tail: 0.2,
      step: Math.max(1.2, fs * 0.1),
    },
  };
}

/** A hand-drawn oval: from the upper left, clockwise, a little past its start, slightly tilted. */
export function ringPath(cx: number, cy: number, rx: number, ry: number, seed = 5): string {
  const rnd = rng(seed);
  const ph = rnd() * TAU;
  const start = (-160 * Math.PI) / 180;
  const sweep = (385 * Math.PI) / 180;
  const tilt = (-4 * Math.PI) / 180;
  const pts: string[] = [];
  const steps = 48;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = start + sweep * t;
    // the hand starts a little wide and finishes a little tight, so the ends don't meet
    const k = (1.03 - 0.07 * t) * (1 + 0.025 * Math.sin(a * 3 + ph));
    const x = Math.cos(a) * rx * k;
    const y = Math.sin(a) * ry * k;
    pts.push(`${f1(cx + x * Math.cos(tilt) - y * Math.sin(tilt))} ${f1(cy + x * Math.sin(tilt) + y * Math.cos(tilt))}`);
  }
  return "M" + pts.join("L");
}

function markOf(host: Element | null, kind: MarkKind): Mark | null {
  const svg = host?.querySelector<SVGSVGElement>(`:scope > svg.pen-${kind}`);
  if (!host || !svg) return null;
  const n = marks.length;
  const m: Mark = { host: host as HTMLElement, svg, kind, id: `pen-${kind}-${n}`, seed: 41 + n * 13, inked: false };
  marks.push(m);
  layoutMark(m);
  return m;
}

/** Rebuild a mark from its word's measured box. */
function layoutMark(m: Mark): void {
  const r = m.host.getBoundingClientRect();
  if (!r.width) return;
  const fs = parseFloat(getComputedStyle(m.host).fontSize) || 20;
  const g = markGeom(m.kind, r.width, r.height, fs);
  const { svg } = m;
  svg.setAttribute("viewBox", `0 0 ${f1(g.w)} ${f1(g.h)}`);
  svg.removeAttribute("preserveAspectRatio");
  Object.assign(svg.style, {
    left: `${f1(g.left)}px`,
    top: `${f1(g.top)}px`,
    width: `${f1(g.w)}px`,
    height: `${f1(g.h)}px`,
  });
  svg.innerHTML = penPiece(m.id, g.d, { seed: m.seed, ...g.o });
  if (!m.inked) hide(svg.querySelector<SVGPathElement>(".pen-mask"));
}

function drawMarkOn(m: Mark | null, delay = 0, { base = 200, perPx = 0.85, min = 260, max = 460 } = {}): Promise<void> {
  if (!m) return Promise.resolve();
  m.inked = true; // a resize mid-stroke shows the finished mark
  const mask = m.svg.querySelector<SVGPathElement>(".pen-mask");
  if (!reduceMotion && m.kind !== "under") setTimeout(() => sound.play("stroke", 0.35), delay);
  return stroke(mask, { duration: mask ? durationFor(mask, { base, perPx, min, max }) : 0, delay });
}

const drawStrike = (m: Mark | null, delay = 0) => drawMarkOn(m, delay);

let raf = 0;
let lastW = innerWidth;
addEventListener("resize", () => {
  if (innerWidth === lastW) return;
  lastW = innerWidth;
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => marks.forEach(layoutMark));
});
document.fonts?.ready.then(() => marks.forEach(layoutMark));

// ---------------------------------------------------------------- #problem

function initProblem(): void {
  const sec = document.getElementById("problem");
  if (!sec) return;
  const head = sec.querySelector<HTMLElement>(".sec-head");
  const mark = head?.querySelector<SVGSVGElement>(".proof-mark") ?? null;
  const headLine = markOf(head?.querySelector(".pen-em") ?? null, "under");
  arm(head);
  hideMark(mark);
  if (head)
    onceInView(
      head,
      () => {
        rise(head);
        if (mark) drawMark(mark, 180);
        drawMarkOn(headLine, 620, { base: 260, perPx: 0.6, min: 360, max: 560 });
      },
      { threshold: 0.4 },
    );

  const sheet = sec.querySelector<HTMLElement>(".cases");
  let sheetAt = Infinity;
  arm(sheet);
  if (sheet)
    onceInView(
      sheet,
      () => {
        sheetAt = performance.now() + 380;
        rise(sheet, { y: 18 });
      },
      { threshold: 0.12 },
    );
  const q = queue(640, () => sheetAt);
  sec.querySelectorAll<HTMLElement>(".case").forEach((row, i) => {
    const run = armCase(row);
    // a row waits for its sheet, then for the row before it
    const go = () => (sheetAt === Infinity ? setTimeout(go, 60) : q(i, run));
    onceInView(row, go, { threshold: 0.55 });
  });
}

/** Hide one case's evidence, strike and verdict; return the player that brings them back. */
function armCase(row: HTMLElement): () => void {
  const data = row.querySelector<HTMLElement>(".case-data");
  const who = data?.querySelector<HTMLElement>(".who") ?? null;
  const val = data?.querySelector<HTMLElement>(".case-val") ?? null;
  const hit = data?.querySelector<HTMLElement>(".hit") ?? null;
  const strike = markOf(row.querySelector(".case-said .struck"), "strike");
  const leader = row.querySelector<SVGSVGElement>(".pen-leader");
  const verdict = row.querySelector<HTMLElement>(".case-verdict b");
  arm(who);
  arm(verdict);
  hideMark(leader);
  if (val && !reduceMotion) val.style.clipPath = "inset(0 100% 0 0)";
  if (hit && !reduceMotion) {
    hit.style.backgroundSize = "0% 100%";
    hit.style.color = "var(--ink-text)";
  }

  return () => {
    // 1. the tool's output prints, a character at a time
    if (who) play(who, [{ opacity: 0 }, { opacity: 1 }], { duration: 220 }).then(() => undefined);
    if (who) who.style.opacity = "";
    if (val) {
      const chars = Math.max(4, (val.textContent ?? "").trim().length);
      play(val, [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)" }], {
        duration: clamp(chars * 16, 160, 360),
        delay: 120,
        easing: `steps(${chars}, end)`,
      });
      val.style.clipPath = "";
    }
    // 2. the value it actually returned gets the marker
    let t = 440;
    if (hit) {
      const ink = getComputedStyle(hit).color;
      hit.style.backgroundSize = "";
      hit.style.color = "";
      const dark = getComputedStyle(hit).color;
      play(
        hit,
        [
          { backgroundSize: "0% 100%", color: ink },
          { backgroundSize: "45% 100%", color: ink, offset: 0.4 },
          { backgroundSize: "100% 100%", color: dark },
        ],
        { duration: 320, delay: t, easing: "cubic-bezier(0.3, 0.1, 0.3, 1)" },
      );
      t += 360;
    }
    // 3. the bot's wrong word is struck out
    drawStrike(strike, t);
    t += 380;
    // 4. the verdict is written in the margin, leader first
    if (leader) setTimeout(() => drawMark(leader), t);
    if (verdict) {
      play(verdict, [{ opacity: 1, clipPath: "inset(-0.2em 100% -0.2em 0)" }, { opacity: 1, clipPath: "inset(-0.2em 0% -0.2em 0)" }], {
        duration: 360,
        delay: t + 140,
        easing: "cubic-bezier(0.4, 0.2, 0.4, 1)",
      });
      verdict.style.opacity = "";
    }
  };
}

// ---------------------------------------------------------------- #how
//
// Each check has a one-line sample on a paper strip, and the pen acts on it at text size:
// the tool's 503 arrives and "cancelled" is struck; a caret goes in where a source should be,
// with a margin note; a ring closes round "€80"; a sentence is split into three claims, one
// ticked and one struck. Samples play once, in column order, as their columns arrive.

function initHow(): void {
  const sec = document.getElementById("how");
  if (!sec) return;
  const head = sec.querySelector<HTMLElement>(".sec-head");
  const mark = head?.querySelector<SVGSVGElement>(".proof-mark") ?? null;
  arm(head);
  hideMark(mark);
  if (head)
    onceInView(
      head,
      () => {
        rise(head);
        if (mark) drawMark(mark, 180);
      },
      { threshold: 0.4 },
    );

  // columns that arrive together play left to right; each starts as the one before settles
  let chain = Promise.resolve();
  const q = queue(0);
  sec.querySelectorAll<HTMLElement>(".ledger-row").forEach((row, i) => {
    const sample = row.querySelector<HTMLElement>(".sample");
    arm(row);
    const act = sample ? armSample(sample) : null;
    onceInView(
      row,
      () =>
        q(i, () => {
          chain = chain.then(async () => {
            rise(row, { y: 12, duration: 600 });
            // with the living tiles (scene/checks.ts) there is no text act: just a quick stagger
            await wait(act ? 260 : 60);
            act?.play();
            await wait(act ? act.ms * 0.6 : 90);
          });
        }),
      { threshold: 0.3 },
    );
  });
}

const maskOf = (el: Element | null) => el?.querySelector<SVGPathElement>(".pen-mask") ?? null;

/** Reveal an element left to right, like a line being written or printed. */
function writeIn(el: HTMLElement | null, { delay = 0, duration = 360, steps = 0 } = {}): void {
  if (!el) return;
  play(el, [{ opacity: 1, clipPath: "inset(-0.3em 100% -0.3em 0)" }, { opacity: 1, clipPath: "inset(-0.3em 0% -0.3em 0)" }], {
    duration,
    delay,
    easing: steps ? `steps(${steps}, end)` : "cubic-bezier(0.4, 0.2, 0.4, 1)",
  });
  el.style.opacity = "";
}

/** Set a sample to its "before" state; return the player that acts its check out, and its length. */
function armSample(box: HTMLElement): { play: () => void; ms: number } | null {
  const act = box.dataset.act;

  if (act === "strike") {
    // the tool's answer arrives, then the bot's claim is struck
    const tool = box.querySelector<HTMLElement>(".tool");
    const strike = markOf(box.querySelector(".struck"), "strike");
    arm(tool);
    return {
      ms: 1100,
      play: () => {
        writeIn(tool, { duration: 200, steps: 3 });
        drawStrike(strike, 480);
      },
    };
  }

  if (act === "caret") {
    // a caret goes in where the source should be, then the note is written in the margin
    const caret = box.querySelector<SVGSVGElement>(".pen-caret svg");
    const note = box.querySelector<HTMLElement>(".note");
    hideMark(caret);
    arm(note);
    return {
      ms: 1000,
      play: () => {
        if (!reduceMotion) setTimeout(() => sound.play("stroke", 0.3), 0);
        stroke(maskOf(caret), { duration: 300 });
        writeIn(note, { delay: 420, duration: 420 });
      },
    };
  }

  if (act === "ring") {
    const ring = markOf(box.querySelector(".ringed"), "ring");
    return { ms: 900, play: () => drawMarkOn(ring, 60, { base: 380, perPx: 1.2, min: 560, max: 720 }) };
  }

  if (act === "split") {
    // the sentence is cut into its claims, then each is checked: one backed, one wrong
    const claims = Array.from(box.querySelectorAll(".claim")).map((c) => markOf(c, "under"));
    const tick = box.querySelector<SVGSVGElement>(".pen-tick svg");
    const strike = markOf(box.querySelector("del.claim"), "strike");
    hideMark(tick);
    return {
      ms: 1500,
      play: async () => {
        for (const c of claims) await drawMarkOn(c, 40, { base: 120, perPx: 1.4, min: 150, max: 260 });
        await wait(160);
        await stroke(maskOf(tick), { duration: 260 });
        await drawStrike(strike, 160);
      },
    };
  }
  return null;
}

// ---------------------------------------------------------------- the call to action

function initCta(): void {
  const sec = document.getElementById("audit");
  const sheet = sec?.querySelector<HTMLElement>(".cta-sheet") ?? null;
  if (!sec || !sheet) return;
  const line = markOf(sheet.querySelector(".pen-em"), "under");
  arm(sheet);
  onceInView(
    sheet,
    () => {
      rise(sheet, { y: 14 });
      drawMarkOn(line, 520, { base: 260, perPx: 0.6, min: 360, max: 560 });
    },
    { threshold: 0.4 },
  );
}

// ---------------------------------------------------------------- the other section marks

function initMarks(): void {
  document.querySelectorAll<SVGSVGElement>(".sec-head > .proof-mark").forEach((svg) => {
    if (!svg.querySelector(".pen-mask") || svg.closest("[data-motion]")) return;
    hideMark(svg);
    onceInView(svg.parentElement!, () => drawMark(svg, 260), { threshold: 0.2 });
  });
}

initProblem();
initHow();
initCta();
initMarks();
