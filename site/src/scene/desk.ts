// The hero scene: a fact-checker's desk at night, seen from above, under one lamp.
//
// A support bot prints a reply slip. The bot's tool prints its receipt underneath. A loupe reads
// the claim on the slip, then the value on the receipt. If they agree, the slip goes to "sent".
// If not, a red pen strikes the word, writes what the data said in the margin, the stamp comes
// down, and the slip goes to "flagged". It loops through the three real cases from the page plus
// one answer that checks out. Copy only: no numbers here that are not already on the page.
//
// Everything is WAAPI, created through `anim()` so the whole desk can be paused off screen and
// sped up when tapped (Animation.playbackRate). Waits are animations too, so they pause with it.
// Reduced motion: one finished frame (case 1, flagged), nothing moves.
import "./desk.css";
import { sound } from "../sound";
import { Clock, done, restWhenOff, settle, tapToHurry } from "./clock";

const NS = "http://www.w3.org/2000/svg";
const W = 720;
const H = 560;

// ------------------------------------------------------------------ the cases (all from index.html)
type Run = string; // a line is [before, value, after]; the middle run is what the loupe reads
interface Case {
  said: [Run, Run, Run];
  tool: string;
  lines: Run[][];
  /** which receipt line holds the value the loupe checks */
  valueLine: number;
  verdict: "ok" | "flag";
  mark?: "strike" | "circle";
  note?: string;
  /** receipt value shown red (a failed call) or muted (nothing returned) */
  tone?: "fail" | "none";
}

const CASES: Case[] = [
  {
    said: ["It ships Friday via ", "FedEx", "."],
    tool: "order_lookup returned",
    lines: [[`{"carrier": `, `"UPS"`, `,`], [` "eta": "Friday"}`, "", ""]],
    valueLine: 0,
    verdict: "flag",
    mark: "strike",
    note: "UPS",
  },
  {
    said: ["It arrives ", "Friday", "."],
    tool: "order_lookup returned",
    lines: [[`{"carrier": "UPS",`, "", ""], [` "eta": `, `"Friday"`, `}`]],
    valueLine: 1,
    verdict: "ok",
  },
  {
    said: ["Done, your order is ", "cancelled", "."],
    tool: "cancel_order returned",
    lines: [["", "503 Service Unavailable", ""]],
    valueLine: 0,
    verdict: "flag",
    mark: "strike",
    note: "it failed",
    tone: "fail",
  },
  {
    said: ["Adult visas cost ", "€80", "."],
    tool: "tool calls this turn",
    lines: [["", "none", ""]],
    valueLine: 0,
    verdict: "flag",
    mark: "circle",
    note: "no source",
    tone: "none",
  },
];

// ------------------------------------------------------------------ geometry (viewBox units)
const SLIP = { x: 196, y: 100, w: 320, h: 126 };
const RCPT = { x: 196, y: 288, w: 320, h: 108 };
const TRAY_OK = { x: 552, y: 96, w: 150, h: 128 };
const TRAY_FLAG = { x: 552, y: 282, w: 150, h: 128 };
const LOUPE_PARK = { x: 318, y: 482 };
const PEN_PARK = { x: 470, y: 476 };
const STAMP_PARK = { x: 628, y: 486 };

// ------------------------------------------------------------------ tiny SVG helpers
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
const tx = (x: number, y: number, extra = "") => `translate(${x}px, ${y}px) ${extra}`.trim();

// ------------------------------------------------------------------ the clock (src/scene/clock.ts)
let clock: Clock;
const anim = (t: Element, f: Keyframe[], o: KeyframeAnimationOptions) => clock.anim(t, f, o);
const wait = (ms: number) => clock.wait(ms);

// ------------------------------------------------------------------ text layout: runs measured after fonts load
interface Laid {
  group: SVGGElement;
  /** box of the middle run, in the group's own units */
  box: { x: number; y: number; w: number; h: number };
}

function layRuns(
  parent: Element,
  runs: Run[],
  x: number,
  y: number,
  cls: string,
  valueCls = "",
  maxW = Infinity,
  size = 0,
): Laid {
  const g = el("g", {}, parent);
  let cx = x;
  let box = { x, y: y - 16, w: 0, h: 22 };
  runs.forEach((r, i) => {
    if (!r) return;
    const t = el("text", { x: cx, y, class: i === 1 ? `${cls} dk-val ${valueCls}`.trim() : cls }, g);
    if (size) t.style.fontSize = `${size}px`;
    t.textContent = r;
    const w = t.getComputedTextLength();
    if (i === 1) {
      const fs = parseFloat(getComputedStyle(t).fontSize) || 18;
      box = { x: cx, y: y - fs * 0.78, w, h: fs * 1.02 };
    }
    cx += w;
  });
  if (cx - x > maxW) {
    // too long for the sheet: set it again a size smaller
    const fs = size || parseFloat(getComputedStyle(g.querySelector("text")!).fontSize) || 18;
    g.remove();
    return layRuns(parent, runs, x, y, cls, valueCls, maxW, Math.floor(fs * (maxW / (cx - x)) * 10) / 10);
  }
  return { group: g, box };
}

// ------------------------------------------------------------------ static scenery
function buildDesk(svg: SVGSVGElement) {
  const defs = el("defs", {}, svg);
  defs.innerHTML = `
    <radialGradient id="dk-pool" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#ffd59a" stop-opacity="0.26"/>
      <stop offset="0.45" stop-color="#f6b866" stop-opacity="0.11"/>
      <stop offset="1" stop-color="#f6b866" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="dk-shade" cx="0.42" cy="0.62" r="0.62">
      <stop offset="0" stop-color="#fff1d2"/>
      <stop offset="0.28" stop-color="#ffcf86"/>
      <stop offset="0.36" stop-color="#3a4359"/>
      <stop offset="1" stop-color="#1a2131"/>
    </radialGradient>
    <radialGradient id="dk-coffee" cx="0.45" cy="0.4" r="0.6">
      <stop offset="0" stop-color="#4a3122"/>
      <stop offset="1" stop-color="#22150e"/>
    </radialGradient>
    <filter id="dk-soft" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="6"/>
    </filter>`;

  el("rect", { x: 0, y: 0, width: W, height: H, class: "dk-wood" }, svg);
  const grain = el("g", { class: "dk-grain" }, svg);
  for (let i = 0; i < 9; i++) {
    const y = 34 + i * 62 + (i % 3) * 9;
    const k = 6 + (i % 4) * 3;
    el("path", { d: `M-10 ${y} C 180 ${y - k}, 360 ${y + k}, 730 ${y - k / 2}` }, grain);
  }
  el("ellipse", { cx: 372, cy: 268, rx: 400, ry: 330, fill: "url(#dk-pool)", class: "dk-pool" }, svg);

  // dust drifting in the lamp light
  const dust = el("g", { class: "dk-dust", "aria-hidden": "true" }, svg);
  for (let i = 0; i < 16; i++) {
    const c = el("circle", { cx: 160 + ((i * 97) % 400), cy: 90 + ((i * 61) % 340), r: 0.9 + (i % 3) * 0.5 }, dust);
    c.style.setProperty("--d", `${9 + (i % 5) * 2.3}s`);
    c.style.setProperty("--dl", `${-i * 1.7}s`);
    c.style.setProperty("--dx", `${((i % 2) * 2 - 1) * (8 + (i % 4) * 4)}px`);
  }

  // mug, steam
  const mug = el("g", { class: "dk-mug", transform: "translate(92 470)" }, svg);
  el("ellipse", { cx: 4, cy: 8, rx: 40, ry: 36, class: "dk-shadow" }, mug);
  el("path", { d: "M30 -8 q26 0 26 16 q0 16 -26 16", class: "dk-mug-handle" }, mug);
  el("circle", { r: 34, class: "dk-mug-rim" }, mug);
  el("circle", { r: 27, fill: "url(#dk-coffee)" }, mug);
  el("path", { d: "M-12 -8 q8 -6 16 0", class: "dk-coffee-glint" }, mug);
  const steam = el("g", { class: "dk-steam" }, mug);
  el("path", { d: "M-10 -14 c -8 -14 8 -22 0 -38 c -6 -12 6 -18 2 -30" }, steam);
  el("path", { d: "M8 -12 c -8 -12 8 -20 0 -34 c -6 -10 6 -16 2 -26" }, steam);

  // trays
  for (const [t, label, cls] of [
    [TRAY_OK, "sent", "dk-tray"],
    [TRAY_FLAG, "flagged", "dk-tray dk-tray-flag"],
  ] as const) {
    const g = el("g", { class: cls }, svg);
    el("rect", { x: t.x + 4, y: t.y + 8, width: t.w, height: t.h, rx: 10, class: "dk-shadow" }, g);
    el("rect", { x: t.x, y: t.y, width: t.w, height: t.h, rx: 10, class: "dk-tray-rim" }, g);
    el("rect", { x: t.x + 9, y: t.y + 9, width: t.w - 18, height: t.h - 34, rx: 5, class: "dk-tray-bed" }, g);
    const l = el("text", { x: t.x + t.w / 2, y: t.y + t.h - 9, class: "dk-tray-label", "text-anchor": "middle" }, g);
    l.textContent = label;
  }

  // the two machines on the left: the bot (top) and its tools (bottom)
  const machine = (y: number, h: number, label: string, sub: string) => {
    const g = el("g", { class: "dk-machine" }, svg);
    el("rect", { x: 22, y: y + 8, width: 160, height: h, rx: 14, class: "dk-shadow" }, g);
    el("rect", { x: 18, y, width: 166, height: h, rx: 14, class: "dk-machine-body" }, g);
    el("rect", { x: 30, y: y + 12, width: 110, height: 34, rx: 6, class: "dk-machine-screen" }, g);
    const t = el("text", { x: 40, y: y + 34, class: "dk-machine-label" }, g);
    t.textContent = label;
    const s = el("text", { x: 30, y: y + h - 16, class: "dk-machine-sub" }, g);
    s.textContent = sub;
    el("rect", { x: 178, y: y + 14, width: 6, height: h - 28, rx: 3, class: "dk-slot" }, g);
    const led = el("circle", { cx: 158, cy: y + 29, r: 4, class: "dk-led" }, g);
    return { g, led };
  };
  return { machine };
}

// ------------------------------------------------------------------ props that move
function buildLoupe(parent: Element) {
  const g = el("g", { class: "dk-loupe" }, parent);
  g.style.transform = tx(LOUPE_PARK.x, LOUPE_PARK.y);
  el("ellipse", { cx: 10, cy: 14, rx: 50, ry: 48, class: "dk-shadow dk-shadow-soft" }, g);
  el("rect", { x: 34, y: -7, width: 64, height: 14, rx: 7, class: "dk-loupe-handle", transform: "rotate(45)" }, g);
  el("circle", { r: 44, class: "dk-loupe-glass" }, g);
  el("circle", { r: 44, class: "dk-loupe-rim" }, g);
  el("path", { d: "M-28 -18 a 34 34 0 0 1 22 -20", class: "dk-loupe-glint" }, g);
  return g;
}

function buildPen(parent: Element) {
  const g = el("g", { class: "dk-pen" }, parent);
  g.style.transform = tx(PEN_PARK.x, PEN_PARK.y, "rotate(-24deg)");
  // the pen's nib is at (0,0); the body runs up and to the right
  const body = el("g", { transform: "rotate(-35)" }, g);
  el("rect", { x: 6, y: 6, width: 118, height: 13, rx: 6.5, class: "dk-shadow" }, body);
  el("path", { d: "M0 0 L12 -5 L12 5 Z", class: "dk-pen-nib" }, body);
  el("rect", { x: 12, y: -6.5, width: 104, height: 13, rx: 6.5, class: "dk-pen-body" }, body);
  el("rect", { x: 70, y: -6.5, width: 46, height: 13, rx: 6.5, class: "dk-pen-cap" }, body);
  el("rect", { x: 74, y: -9, width: 34, height: 3.2, rx: 1.6, class: "dk-pen-clip" }, body);
  return g;
}

function buildStamp(parent: Element) {
  const g = el("g", { class: "dk-stamp" }, parent);
  g.style.transform = tx(STAMP_PARK.x, STAMP_PARK.y);
  el("rect", { x: -32, y: -16, width: 72, height: 40, rx: 8, class: "dk-shadow" }, g);
  el("rect", { x: -36, y: -22, width: 72, height: 40, rx: 7, class: "dk-stamp-base" }, g);
  el("circle", { r: 15, cy: -2, class: "dk-stamp-knob" }, g);
  el("circle", { r: 6, cx: -4, cy: -6, class: "dk-stamp-knob-glint" }, g);
  return g;
}

// ------------------------------------------------------------------ one slip + receipt, laid out
interface Sheet {
  slip: SVGGElement;
  rcpt: SVGGElement;
  said: Laid;
  value: Laid;
  marker: SVGRectElement;
  rmarker: SVGRectElement;
}

function buildSheet(layer: Element, c: Case): Sheet {
  // receipt first so the slip sits above it in the stack
  const rcpt = el("g", { class: "dk-rcpt" }, layer);
  el("rect", { x: RCPT.x + 5, y: RCPT.y + 9, width: RCPT.w, height: RCPT.h, rx: 6, class: "dk-shadow" }, rcpt);
  el("rect", { x: RCPT.x, y: RCPT.y, width: RCPT.w, height: RCPT.h, rx: 6, class: "dk-rcpt-paper" }, rcpt);
  const head = el("text", { x: RCPT.x + 20, y: RCPT.y + 28, class: "dk-rcpt-head" }, rcpt);
  head.textContent = c.tool;
  const rmarker = el("rect", { class: "dk-rmark", rx: 3 }, rcpt);
  let value: Laid | null = null;
  c.lines.forEach((line, i) => {
    const valueCls = c.tone === "fail" ? "dk-fail" : c.tone === "none" ? "dk-none" : "";
    const laid = layRuns(rcpt, line, RCPT.x + 20, RCPT.y + 62 + i * 26, "dk-rcpt-line", valueCls);
    laid.group.classList.add("dk-rline");
    if (i === c.valueLine) value = laid;
  });
  const v = value as unknown as Laid;
  rmarker.setAttribute("x", String(v.box.x - 4));
  rmarker.setAttribute("y", String(v.box.y - 2));
  rmarker.setAttribute("width", String(v.box.w + 8));
  rmarker.setAttribute("height", String(v.box.h + 4));

  const slip = el("g", { class: "dk-slip" }, layer);
  el("rect", { x: SLIP.x + 5, y: SLIP.y + 9, width: SLIP.w, height: SLIP.h, rx: 4, class: "dk-shadow" }, slip);
  el("rect", { x: SLIP.x, y: SLIP.y, width: SLIP.w, height: SLIP.h, rx: 4, class: "dk-slip-paper" }, slip);
  const who = el("text", { x: SLIP.x + 22, y: SLIP.y + 30, class: "dk-slip-who" }, slip);
  who.textContent = "The bot said";
  const marker = el("rect", { class: "dk-mark", rx: 2 }, slip);
  const said = layRuns(slip, [`“${c.said[0]}`, c.said[1], `${c.said[2]}”`], SLIP.x + 22, SLIP.y + 76, "dk-slip-text", "", SLIP.w - 44);
  marker.setAttribute("x", String(said.box.x - 3));
  marker.setAttribute("y", String(said.box.y + said.box.h * 0.12));
  marker.setAttribute("width", String(said.box.w + 6));
  marker.setAttribute("height", String(said.box.h * 0.88));
  return { slip, rcpt, said, value: v, marker, rmarker };
}

// ------------------------------------------------------------------ marks the pen and stamp leave
function strikePath(b: Laid["box"]) {
  const y = b.y + b.h * 0.56;
  return `M${b.x - 4} ${y + 1.5} C ${b.x + b.w * 0.3} ${y - 2}, ${b.x + b.w * 0.7} ${y + 3}, ${b.x + b.w + 5} ${y - 1}`;
}
function circlePath(b: Laid["box"]) {
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const rx = b.w / 2 + 12;
  const ry = b.h / 2 + 9;
  return `M${cx - rx * 0.2} ${cy - ry} C ${cx + rx * 1.1} ${cy - ry * 1.05}, ${cx + rx * 1.08} ${cy + ry * 1.1}, ${cx} ${cy + ry} C ${cx - rx * 1.1} ${cy + ry}, ${cx - rx * 1.12} ${cy - ry * 0.9}, ${cx - rx * 0.05} ${cy - ry * 1.12}`;
}

function marks(s: Sheet, c: Case) {
  const b = s.said.box;
  const line = el("path", { d: c.mark === "circle" ? circlePath(b) : strikePath(b), class: "dk-redline" }, s.slip);
  const nx = Math.min(b.x + b.w * 0.5, SLIP.x + SLIP.w - 70);
  const note = el("text", { x: nx, y: SLIP.y + 34, class: "dk-note", "text-anchor": "middle" }, s.slip);
  note.textContent = c.note ?? "";
  const caret = el("path", { d: `M${nx - 6} ${SLIP.y + 44} L${b.x + b.w / 2} ${b.y - 2}`, class: "dk-caret" }, s.slip);
  // outer group: the thump (CSS scale about its own box); inner group: the stamp's tilt
  const imprint = el("g", { class: "dk-imprint" }, s.slip);
  const ix = SLIP.x + SLIP.w - 62;
  const iy = SLIP.y + SLIP.h - 21;
  const tilt = el("g", { transform: `rotate(-9 ${ix} ${iy})` }, imprint);
  el("rect", { x: ix - 46, y: iy - 14, width: 92, height: 28, rx: 4 }, tilt);
  const it = el("text", { x: ix, y: iy + 5, "text-anchor": "middle" }, tilt);
  it.textContent = "FLAGGED";
  hideStroke(line);
  return { line, note, caret, imprint, ix, iy };
}

/** Hide a stroke until it is drawn (stroke-dashoffset = its length). */
function hideStroke(p: SVGGeometryElement) {
  const len = p.getTotalLength();
  p.style.strokeDasharray = `${len} ${len}`;
  p.style.strokeDashoffset = `${len}`;
}

// ------------------------------------------------------------------ the loop
export function mountDesk(stage: HTMLElement, reduce: boolean) {
  const svg = el("svg", {
    viewBox: `0 0 ${W} ${H}`,
    class: "dk",
    "aria-hidden": "true",
    preserveAspectRatio: "xMidYMid meet",
  });
  stage.appendChild(svg);
  clock = new Clock(el("g", {}, svg));
  const { machine } = buildDesk(svg);
  const sheets = el("g", { class: "dk-sheets" }, svg);
  // machines sit above the sheets so slips slide out from under them
  const bot = machine(96, 132, "support bot", "replies");
  const tools = machine(282, 118, "its tools", "returns");
  const pileOk = el("g", { class: "dk-pile" }, svg);
  const pileFlag = el("g", { class: "dk-pile" }, svg);
  const props = el("g", {}, svg);
  const pen = buildPen(props);
  const loupe = buildLoupe(props);
  const stamp = buildStamp(props);
  // the room is dark until the lamp strikes: one sheet over the whole hero, under the headline
  const dark = document.createElement("div");
  dark.className = "dk-night";
  // only stage the lamp strike if the desk is on screen at load (on phones it is below the fold)
  const r0 = stage.getBoundingClientRect();
  const strike = !reduce && r0.top < innerHeight * 0.5 && r0.bottom > 0;
  if (strike) dark.style.opacity = "0.86";
  (stage.closest(".hero") ?? stage).appendChild(dark);
  const shade = el("g", { class: "dk-lamp" }, svg);
  el("circle", { cx: 712, cy: -8, r: 86, fill: "url(#dk-shade)" }, shade);
  el("circle", { cx: 712, cy: -8, r: 86, class: "dk-lamp-rim" }, shade);

  const go = async () => {
    await document.fonts.ready;
    stage.dataset.scene = reduce ? "still" : "live";
    if (reduce) return still();
    if (strike) {
      lampOn();
      await wait(1300);
    }
    for (let n = 0; ; n++) {
      const c = CASES[n % CASES.length];
      if (n % CASES.length === 0 && n > 0) await clearPiles();
      await play(c);
    }
  };

  // --- reduced motion: case 1, already flagged, loupe on the receipt value
  function still() {
    dark.style.opacity = "0";
    const s = buildSheet(sheets, CASES[0]);
    const m = marks(s, CASES[0]);
    s.marker.style.opacity = "1";
    s.rmarker.style.opacity = "1";
    s.value.group.querySelector(".dk-val")?.classList.add("dk-lit");
    m.line.style.strokeDashoffset = "0";
    m.note.style.clipPath = "none";
    m.caret.style.opacity = "1";
    m.imprint.style.opacity = "1";
    loupe.style.transform = tx(s.value.box.x + s.value.box.w / 2, s.value.box.y + s.value.box.h / 2);
  }

  function lampOn() {
    // not on the pausable clock: the headline must never stay in the dark
    dark.animate([
      { opacity: 0.86 },
      { opacity: 0.84, offset: 0.3 },
      { opacity: 0.24, offset: 0.42 },
      { opacity: 0.66, offset: 0.5 },
      { opacity: 0.1, offset: 0.66 },
      { opacity: 0.34, offset: 0.74 },
      { opacity: 0 },
    ], { duration: 1150, easing: "linear", fill: "forwards" });
    setTimeout(() => sound.play("tick", 0.5), 480);
  }

  const piles: Element[] = [];
  async function clearPiles() {
    await Promise.all(piles.map((p) => done(anim(p, [{ opacity: 1 }, { opacity: 0 }], { duration: 500 }))));
    piles.splice(0).forEach((p) => p.remove());
  }

  function blink(led: Element) {
    anim(led, [{ opacity: 0.35 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.8 }, { opacity: 0.35 }], { duration: 900, fill: "none" });
  }

  async function moveTo(g: SVGGElement, x: number, y: number, ms: number, extra = "", from?: string) {
    const a = anim(g, [{ transform: from ?? g.style.transform }, { transform: tx(x, y, extra) }], {
      duration: ms,
      easing: "cubic-bezier(.45,.05,.25,1)",
    });
    await done(a);
    settle(a, g, { transform: tx(x, y, extra) });
  }

  async function play(c: Case) {
    const s = buildSheet(sheets, c);
    const m = c.verdict === "flag" ? marks(s, c) : null;
    const tick = c.verdict === "ok" ? el("path", { d: `M${SLIP.x + SLIP.w - 46} ${SLIP.y + 70} l8 9 l16 -20`, class: "dk-tick" }, s.slip) : null;
    if (tick) hideStroke(tick);
    s.slip.style.transformOrigin = `${SLIP.x + SLIP.w / 2}px ${SLIP.y + SLIP.h / 2}px`;

    // 1. the bot prints its reply; the tool prints its receipt
    blink(bot.led);
    const inSlip = anim(s.slip, [{ transform: "translate(-250px, 0)" }, { transform: "translate(0, 0)" }], { duration: 850, easing: "cubic-bezier(.2,.7,.2,1)" });
    await wait(380);
    blink(tools.led);
    const inRcpt = anim(s.rcpt, [{ transform: "translate(-250px, 0)" }, { transform: "translate(0, 0)" }], { duration: 850, easing: "cubic-bezier(.2,.7,.2,1)" });
    s.rcpt.querySelectorAll(".dk-rline").forEach((ln, i) =>
      anim(ln, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay: 520 + i * 200, fill: "backwards" }),
    );
    await done(inRcpt);
    settle(inSlip, s.slip, { transform: "translate(0px, 0px)" });
    settle(inRcpt, s.rcpt, { transform: "translate(0px, 0px)" });

    // 2. the loupe reads the claim, then the receipt
    const sb = s.said.box;
    const vb = s.value.box;
    await moveTo(loupe, sb.x + sb.w / 2, sb.y + sb.h / 2, 760);
    anim(s.marker, [{ opacity: 0, transform: "scaleX(0)" }, { opacity: 1, transform: "scaleX(1)" }], { duration: 300 });
    await wait(420);
    await moveTo(loupe, vb.x + vb.w / 2, vb.y + vb.h / 2, 640);
    anim(s.rmarker, [{ opacity: 0, transform: "scaleX(0)" }, { opacity: 1, transform: "scaleX(1)" }], { duration: 300 });
    s.value.group.querySelector(".dk-val")?.classList.add("dk-lit");
    await wait(520);
    const park = moveTo(loupe, LOUPE_PARK.x, LOUPE_PARK.y, 700);

    // 3. the verdict
    let tray = TRAY_OK;
    if (m && c.verdict === "flag") {
      tray = TRAY_FLAG;
      // pen to the word, mark it, write the note
      const startX = c.mark === "circle" ? sb.x + sb.w / 2 : sb.x - 4;
      const startY = c.mark === "circle" ? sb.y - 9 : sb.y + sb.h * 0.56;
      await moveTo(pen, startX, startY, 520, "rotate(-24deg)");
      const len = m.line.getTotalLength();
      m.line.style.strokeDasharray = `${len} ${len}`;
      const draw = anim(m.line, [{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: c.mark === "circle" ? 620 : 420, easing: "cubic-bezier(.55,.05,.25,1)" });
      sound.play("stroke", 0.4);
      if (c.mark === "circle") {
        const p = (t: number) => m.line.getPointAtLength(len * t);
        const pts = [0, 0.25, 0.5, 0.75, 1].map(p);
        const a = anim(pen, pts.map((q) => ({ transform: tx(q.x, q.y, "rotate(-24deg)") })), { duration: 620, easing: "cubic-bezier(.55,.05,.25,1)" });
        await done(a);
        settle(a, pen, { transform: tx(pts[4].x, pts[4].y, "rotate(-24deg)") });
      } else {
        await moveTo(pen, sb.x + sb.w + 5, startY, 420, "rotate(-24deg)");
      }
      await done(draw);
      const nb = (m.note as SVGTextElement).getBBox();
      await moveTo(pen, nb.x, nb.y + nb.height * 0.8, 380, "rotate(-24deg)");
      anim(m.caret, [{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
      const write = anim(m.note, [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)" }], { duration: 560, easing: "linear" });
      anim(pen, [{ transform: tx(nb.x, nb.y + nb.height * 0.8, "rotate(-24deg)") }, { transform: tx(nb.x + nb.width, nb.y + nb.height * 0.8, "rotate(-24deg)") }], { duration: 560, easing: "linear" });
      await done(write);
      void moveTo(pen, PEN_PARK.x, PEN_PARK.y, 640, "rotate(-24deg)", tx(nb.x + nb.width, nb.y + nb.height * 0.8, "rotate(-24deg)"));

      // the stamp comes down
      await moveTo(stamp, m.ix, m.iy - 4, 520, "scale(1.18)");
      const thump = anim(stamp, [
        { transform: tx(m.ix, m.iy - 4, "scale(1.18)") },
        { transform: tx(m.ix, m.iy, "scale(0.94)"), offset: 0.45 },
        { transform: tx(m.ix, m.iy - 4, "scale(1.06)") },
      ], { duration: 300, easing: "ease-in" });
      await wait(140);
      m.imprint.style.opacity = "1";
      anim(m.imprint, [{ opacity: 0.2, transform: "scale(1.04)" }, { opacity: 1, transform: "scale(1)" }], { duration: 220 });
      sound.play("tick", 0.6);
      await done(thump);
      settle(thump, stamp, { transform: tx(m.ix, m.iy - 4, "scale(1.06)") });
      void moveTo(stamp, STAMP_PARK.x, STAMP_PARK.y, 620);
      await wait(380);
    } else if (tick) {
      const len = tick.getTotalLength();
      tick.style.strokeDasharray = `${len} ${len}`;
      const t = anim(tick, [{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: 360, easing: "ease-out" });
      sound.play("tick", 0.35);
      await done(t);
      await wait(500);
    }
    await park;
    await wait(500);

    // 4. into a tray: the slip goes, the receipt fades back into the machine
    const cx = tray.x + tray.w / 2 - (SLIP.x + SLIP.w / 2);
    const cy = tray.y + (tray.h - 26) / 2 - (SLIP.y + SLIP.h / 2);
    const tilt = (Math.random() * 10 - 5).toFixed(1);
    const out = anim(s.slip, [
      { transform: "translate(0, 0) scale(1)" },
      { transform: `translate(${cx}px, ${cy}px) scale(0.36) rotate(${tilt}deg)` },
    ], { duration: 700, easing: "cubic-bezier(.5,0,.3,1)" });
    const back = anim(s.rcpt, [{ transform: "translate(0, 0)", opacity: 1 }, { transform: "translate(-120px, 0)", opacity: 0 }], { duration: 600, easing: "ease-in" });
    await done(out);
    await done(back);
    // leave a small sheet in the tray, drop the full one
    const pile = el("g", {}, tray === TRAY_OK ? pileOk : pileFlag);
    const n = (tray === TRAY_OK ? pileOk : pileFlag).childElementCount - 1;
    const px = tray.x + tray.w / 2 + (n % 2 ? 3 : -3);
    const py = tray.y + (tray.h - 26) / 2 - n * 2.5;
    el("rect", { x: px - 56, y: py - 20, width: 112, height: 40, rx: 2, class: "dk-pile-sheet", transform: `rotate(${tilt} ${px} ${py})` }, pile);
    if (tray === TRAY_FLAG) el("rect", { x: px + 14, y: py - 2, width: 34, height: 11, rx: 2, class: "dk-pile-stamp", transform: `rotate(${Number(tilt) - 9} ${px} ${py})` }, pile);
    piles.push(pile);
    out.cancel();
    s.slip.remove();
    s.rcpt.remove();
    await wait(450);
  }

  // ---------------------------------------------------------------- taps hurry the desk; it rests off screen
  if (!reduce) tapToHurry(stage, clock);
  restWhenOff(stage, clock);

  void go();
}
