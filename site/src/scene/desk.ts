// The hero scene: a fact-checker's desk at night, seen from above, under one articulated lamp.
//
// A receipt printer (the support bot) feeds out its reply. A thermal printer (the bot's tools)
// feeds out what the tool returned. A loupe reads the claim, then the value on the receipt. If
// they agree, the slip goes to the "sent" tray. If not, the red pen strikes the word, writes what
// the data said in the margin, the stamp comes down, and the slip goes to "flagged". It loops
// through the three real cases from the page plus one answer that checks out. Copy only: no
// numbers here that are not already on the page.
//
// Everything that moves is WAAPI through `anim()` so the desk pauses off screen and hurries when
// tapped (Animation.playbackRate). Waits are animations too. Ambient loops are CSS under `.dk`
// so `.dk-off` pauses them. Static wood (the only filters) lives in its own backdrop SVG.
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
interface P {
  x: number;
  y: number;
}
const BOT = { x: 14, y: 70, w: 184, h: 184 };
const TOOLS = { x: 14, y: 270, w: 184, h: 146 };
const SLOT_X = BOT.x + BOT.w - 2; // paper only exists to the right of the feed slots
const SLIP = { x: 206, y: 86, w: 326, h: 156 };
const RCPT = { x: 206, y: 280, w: 326, h: 124 };
const TRAY_OK = { x: 554, y: 88, w: 156, h: 150 };
const TRAY_FLAG = { x: 554, y: 262, w: 156, h: 150 };
const LOUPE_PARK = { x: 304, y: 486 };
const PEN_PARK = { x: 412, y: 506 };
const STAMP_PARK = { x: 634, y: 488 };
const MUG = { x: 94, y: 474 };
const POOL = { x: 370, y: 246 };
/** every shadow falls this way: down and a little left, away from the lamp head */
const SH = { x: -4, y: 9 };
const PEN_ANGLE = -30;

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
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

// ------------------------------------------------------------------ the clock (src/scene/clock.ts)
let clock: Clock;
const anim = (t: Element, f: Keyframe[], o: KeyframeAnimationOptions) => clock.anim(t, f, o);
const wait = (ms: number) => clock.wait(ms);

// ------------------------------------------------------------------ textures: drawn once, then reused as patterns
function texture(size: number, paint: (c: CanvasRenderingContext2D) => void): string {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  const c = cv.getContext("2d");
  if (!c) return "";
  paint(c);
  return cv.toDataURL();
}
const fibre = () =>
  texture(128, (c) => {
    for (let i = 0; i < 520; i++) {
      c.fillStyle = `rgba(${Math.random() < 0.5 ? "90,70,45" : "255,255,255"},${rnd(0.04, 0.11)})`;
      c.fillRect(rnd(0, 128), rnd(0, 128), rnd(0.6, 1.6), rnd(0.6, 1.6));
    }
    c.lineWidth = 0.5;
    for (let i = 0; i < 70; i++) {
      const x = rnd(0, 128);
      const y = rnd(0, 128);
      const a = rnd(0, Math.PI);
      const l = rnd(2, 7);
      c.strokeStyle = `rgba(110,90,60,${rnd(0.05, 0.12)})`;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 1, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
      c.stroke();
    }
  });
const speckle = () =>
  texture(96, (c) => {
    c.fillStyle = "#fff";
    c.fillRect(0, 0, 96, 96);
    c.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 150; i++) {
      c.fillStyle = `rgba(0,0,0,${rnd(0.5, 1)})`;
      c.beginPath();
      c.arc(rnd(0, 96), rnd(0, 96), rnd(0.3, 1.5), 0, 7);
      c.fill();
    }
  });

// ------------------------------------------------------------------ text layout: runs measured after fonts load
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Laid {
  group: SVGGElement;
  /** box of the middle run, in the group's own units */
  box: Box;
  width: number;
}

function layRuns(parent: Element, runs: Run[], x: number, y: number, cls: string, valueCls = "", size = 0): Laid {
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
      box = { x: cx, y: y - fs * 0.8, w, h: fs * 1.04 };
    }
    cx += w;
  });
  return { group: g, box, width: cx - x };
}

// ------------------------------------------------------------------ shapes
/** a torn strip of paper: teeth on the left and right edges */
function tornPath(x: number, y: number, w: number, h: number, tooth = 4.5) {
  const n = Math.round(h / (tooth * 2));
  const s = h / n;
  let d = `M${x} ${y} H${x + w}`;
  for (let i = 0; i < n; i++) d += ` L${x + w - tooth} ${y + s * (i + 0.5)} L${x + w} ${y + s * (i + 1)}`;
  d += ` H${x}`;
  for (let i = n; i > 0; i--) d += ` L${x + tooth} ${y + s * (i - 0.5)} L${x} ${y + s * (i - 1)}`;
  return d + "Z";
}
/** a soft paper shadow without a blur filter: three stacked, widening, fainter rects */
function paperShadow(parent: Element, x: number, y: number, w: number, h: number, r = 3) {
  const g = el("g", { class: "dk-pshadow" }, parent);
  [
    [7, 0.07],
    [3.5, 0.12],
    [0.5, 0.2],
  ].forEach(([k, o]) =>
    el("rect", { x: x - k + SH.x, y: y - k + SH.y, width: w + k * 2, height: h + k * 2, rx: r + k, opacity: o }, g),
  );
  return g;
}
const blob = (parent: Element, cx: number, cy: number, rx: number, ry: number, o = 1) =>
  el("ellipse", { cx, cy, rx, ry, fill: "url(#dk-g-blob)", opacity: o }, parent);

// ------------------------------------------------------------------ defs shared by both SVGs
function defs(svg: SVGSVGElement, fib: string, spk: string) {
  const d = el("defs", {}, svg);
  d.innerHTML = `
    <radialGradient id="dk-g-blob"><stop offset="0" stop-color="#01030a" stop-opacity=".62"/><stop offset=".55" stop-color="#01030a" stop-opacity=".34"/><stop offset="1" stop-color="#01030a" stop-opacity="0"/></radialGradient>
    <radialGradient id="dk-g-dark" gradientUnits="userSpaceOnUse" cx="${POOL.x}" cy="${POOL.y}" r="470" gradientTransform="translate(${POOL.x} ${POOL.y}) scale(1.08 0.9) translate(${-POOL.x} ${-POOL.y})">
      <stop offset="0" stop-color="#02050c" stop-opacity="0"/><stop offset=".26" stop-color="#02050c" stop-opacity=".02"/>
      <stop offset=".5" stop-color="#02050c" stop-opacity=".34"/><stop offset=".74" stop-color="#02050c" stop-opacity=".66"/><stop offset="1" stop-color="#02050c" stop-opacity=".86"/></radialGradient>
    <radialGradient id="dk-g-warm" gradientUnits="userSpaceOnUse" cx="${POOL.x + 20}" cy="${POOL.y - 20}" r="330">
      <stop offset="0" stop-color="#ffd8a0" stop-opacity=".26"/><stop offset=".5" stop-color="#ffcf86" stop-opacity=".1"/><stop offset="1" stop-color="#ffcf86" stop-opacity="0"/></radialGradient>
    <linearGradient id="dk-g-beam" gradientUnits="userSpaceOnUse" x1="500" y1="50" x2="330" y2="300">
      <stop offset="0" stop-color="#ffe2b4" stop-opacity=".12"/><stop offset="1" stop-color="#ffcf86" stop-opacity="0"/></linearGradient>
    <linearGradient id="dk-g-body" x1="0" y1="0" x2=".2" y2="1"><stop offset="0" stop-color="#34405a"/><stop offset=".5" stop-color="#232c41"/><stop offset="1" stop-color="#171e2e"/></linearGradient>
    <linearGradient id="dk-g-body2" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="#3c4559"/><stop offset="1" stop-color="#1d2331"/></linearGradient>
    <linearGradient id="dk-g-lid2" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="#4a556d"/><stop offset=".5" stop-color="#333c51"/><stop offset="1" stop-color="#242b3b"/></linearGradient>
    <linearGradient id="dk-g-roll" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6d665a"/><stop offset=".35" stop-color="#e9e2d2"/><stop offset=".55" stop-color="#f6f1e6"/><stop offset="1" stop-color="#5d574c"/></linearGradient>
    <linearGradient id="dk-g-troll" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#05080e"/><stop offset=".45" stop-color="#2a3346"/><stop offset=".6" stop-color="#3a4459"/><stop offset="1" stop-color="#070a12"/></linearGradient>
    <linearGradient id="dk-g-steel" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5d687e"/><stop offset=".5" stop-color="#d6dce6"/><stop offset="1" stop-color="#5a6478"/></linearGradient>
    <linearGradient id="dk-g-glare" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".4" stop-color="#fff" stop-opacity=".02"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <linearGradient id="dk-g-walnut" x1="0" y1="0" x2=".25" y2="1"><stop offset="0" stop-color="#7a5539"/><stop offset=".6" stop-color="#5a3c28"/><stop offset="1" stop-color="#3f2a1c"/></linearGradient>
    <linearGradient id="dk-g-bed" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#140d09"/><stop offset=".25" stop-color="#2a1d14"/><stop offset="1" stop-color="#33241a"/></linearGradient>
    <linearGradient id="dk-g-innerl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".5"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
    <linearGradient id="dk-g-paper" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e8e1d2"/><stop offset=".08" stop-color="#f4efe4"/><stop offset=".86" stop-color="#f6f1e7"/><stop offset=".95" stop-color="#fffdf7"/><stop offset="1" stop-color="#ddd5c4"/></linearGradient>
    <linearGradient id="dk-g-thermal" x1="0" y1="0" x2="1" y2=".4"><stop offset="0" stop-color="#121826"/><stop offset=".5" stop-color="#0c111c"/><stop offset=".82" stop-color="#141b2a"/><stop offset="1" stop-color="#0a0e17"/></linearGradient>
    <linearGradient id="dk-g-pen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff8a6c"/><stop offset=".3" stop-color="#ff5a3c"/><stop offset=".7" stop-color="#d93a22"/><stop offset="1" stop-color="#8e2414"/></linearGradient>
    <linearGradient id="dk-g-penshade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#01030a" stop-opacity="0"/><stop offset=".5" stop-color="#01030a" stop-opacity=".5"/><stop offset="1" stop-color="#01030a" stop-opacity="0"/></linearGradient>
    <linearGradient id="dk-g-grip" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a4f5c"/><stop offset=".4" stop-color="#262a33"/><stop offset="1" stop-color="#0e1016"/></linearGradient>
    <linearGradient id="dk-g-chrome" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2f4f8"/><stop offset=".45" stop-color="#9aa3b2"/><stop offset="1" stop-color="#4c5464"/></linearGradient>
    <linearGradient id="dk-g-brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6e2a8"/><stop offset=".3" stop-color="#c79a4e"/><stop offset=".65" stop-color="#7d5a26"/><stop offset="1" stop-color="#e2c27c"/></linearGradient>
    <linearGradient id="dk-g-ebony" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a3a30"/><stop offset=".45" stop-color="#21170f"/><stop offset="1" stop-color="#0d0805"/></linearGradient>
    <radialGradient id="dk-g-lens" cx=".5" cy=".5" r=".5"><stop offset=".72" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient>
    <radialGradient id="dk-g-ceramic" cx=".62" cy=".3" r=".75"><stop offset="0" stop-color="#fbf7ef"/><stop offset=".55" stop-color="#d8cfbf"/><stop offset="1" stop-color="#8e8574"/></radialGradient>
    <radialGradient id="dk-g-wall" cx=".4" cy=".65" r=".6"><stop offset=".6" stop-color="#c9bfad"/><stop offset="1" stop-color="#7a705f"/></radialGradient>
    <radialGradient id="dk-coffee" cx=".42" cy=".62" r=".62"><stop offset="0" stop-color="#3a2417"/><stop offset=".8" stop-color="#20130b"/><stop offset="1" stop-color="#5b3b25"/></radialGradient>
    <radialGradient id="dk-g-knob" cx=".62" cy=".3" r=".7"><stop offset="0" stop-color="#c48a5a"/><stop offset=".45" stop-color="#7a4a2a"/><stop offset="1" stop-color="#2e1a0e"/></radialGradient>
    <linearGradient id="dk-g-block" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="#9c6b43"/><stop offset="1" stop-color="#5e3b22"/></linearGradient>
    <linearGradient id="dk-g-tin" x1="0" y1="0" x2=".2" y2="1"><stop offset="0" stop-color="#5b6578"/><stop offset=".5" stop-color="#363e4e"/><stop offset="1" stop-color="#202633"/></linearGradient>
    <radialGradient id="dk-g-felt" cx=".5" cy=".45" r=".7"><stop offset="0" stop-color="#7a1c12"/><stop offset="1" stop-color="#3a0b07"/></radialGradient>
    <radialGradient id="dk-g-shade" cx=".66" cy=".28" r=".85"><stop offset="0" stop-color="#4d5a70"/><stop offset=".45" stop-color="#263043"/><stop offset="1" stop-color="#0d121d"/></radialGradient>
    <radialGradient id="dk-g-mouth" cx=".42" cy=".6" r=".62"><stop offset="0" stop-color="#fffaf0"/><stop offset=".35" stop-color="#ffe3b0"/><stop offset=".8" stop-color="#e9a95a"/><stop offset="1" stop-color="#8a5a26"/></radialGradient>
    <radialGradient id="dk-g-bulb" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6e2"/><stop offset=".3" stop-color="#ffe0a8" stop-opacity=".9"/><stop offset="1" stop-color="#ffcf86" stop-opacity="0"/></radialGradient>
    <radialGradient id="dk-g-led" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd59a" stop-opacity=".9"/><stop offset="1" stop-color="#ffcf86" stop-opacity="0"/></radialGradient>
    <radialGradient id="dk-g-ledg" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#9df0b8" stop-opacity=".85"/><stop offset="1" stop-color="#5fd38a" stop-opacity="0"/></radialGradient>
    <pattern id="dk-fibre" patternUnits="userSpaceOnUse" width="128" height="128"><image href="${fib}" width="128" height="128"/></pattern>
    <pattern id="dk-spk" patternUnits="userSpaceOnUse" width="96" height="96"><image href="${spk}" width="96" height="96"/></pattern>
    <mask id="dk-speckle" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="url(#dk-spk)"/></mask>
    <clipPath id="dk-feed"><rect x="${SLOT_X}" y="-60" width="${W}" height="${H + 120}"/></clipPath>
    <clipPath id="dk-lens"><circle r="37"/></clipPath>
    <filter id="dk-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6"/></filter>`;
}

// ------------------------------------------------------------------ the static backdrop: wood, planks, knots, a coffee ring
function buildBack(svg: SVGSVGElement) {
  const d = el("defs", {}, svg);
  d.innerHTML = `
    <filter id="dk-woodgrain" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.003 0.06" numOctaves="4" seed="11"/>
      <feColorMatrix values="0 0 0 0 0.14  0 0 0 0 0.18  0 0 0 0 0.27  1.25 0 0 0 -0.5"/>
    </filter>
    <filter id="dk-woodfine" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.02 0.6" numOctaves="2" seed="4"/>
      <feColorMatrix values="0 0 0 0 0.02  0 0 0 0 0.03  0 0 0 0 0.06  0 0 0 1.4 -0.6"/>
    </filter>
    <linearGradient id="dk-g-fade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".1" stop-color="#fff"/><stop offset=".9" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <mask id="dk-edges" maskUnits="userSpaceOnUse" x="-40" y="-90" width="${W + 80}" height="${H + 180}"><rect x="-40" y="-90" width="${W + 80}" height="${H + 180}" fill="url(#dk-g-fade)"/></mask>`;
  const g = el("g", { mask: "url(#dk-edges)" }, svg);
  el("rect", { x: -40, y: -90, width: W + 80, height: H + 180, class: "dk-wood" }, g);
  el("rect", { x: -40, y: -90, width: W + 80, height: H + 180, filter: "url(#dk-woodgrain)" }, g);
  el("rect", { x: -40, y: -90, width: W + 80, height: H + 180, filter: "url(#dk-woodfine)", opacity: 0.3 }, g);
  // planks: a dark seam with a lit lip under it
  const grain = el("g", { class: "dk-grain" }, g);
  for (const y of [-40, 168, 392]) {
    el("path", { d: `M-40 ${y} L${W + 40} ${y + 3}`, class: "dk-seam" }, g);
    el("path", { d: `M-40 ${y + 2} L${W + 40} ${y + 5}`, class: "dk-seam-lip" }, g);
  }
  // long grain lines that bend round two knots
  const knots = [
    { x: 470, y: 452, r: 15 },
    { x: 132, y: 236, r: 11 },
    { x: 640, y: 96, r: 9 },
  ];
  for (let i = 0; i < 26; i++) {
    const y0 = -30 + i * 23 + (i % 3) * 5;
    let dd = `M-40 ${y0}`;
    for (let x = 0; x <= W + 40; x += 40) {
      let y = y0 + Math.sin((x + i * 37) / 140) * 4;
      for (const k of knots) {
        const dx = x - k.x;
        const dy = y0 - k.y;
        const fall = Math.exp(-(dx * dx) / (2 * 60 * 60)) * Math.max(0, 1 - Math.abs(dy) / 70);
        y += Math.sign(dy || 1) * fall * k.r * 1.6;
      }
      dd += ` L${x} ${y.toFixed(1)}`;
    }
    el("path", { d: dd, "stroke-opacity": (0.25 + (i % 4) * 0.12).toFixed(2) }, grain);
  }
  for (const k of knots) {
    for (let j = 0; j < 4; j++)
      el("ellipse", { cx: k.x, cy: k.y, rx: k.r * (1 + j * 0.55) * 1.6, ry: k.r * (1 + j * 0.5) * 0.55, class: "dk-knot", "stroke-opacity": 0.5 - j * 0.1 }, g);
    el("ellipse", { cx: k.x, cy: k.y, rx: k.r * 0.9, ry: k.r * 0.32, class: "dk-knot-core" }, g);
  }
  // an old coffee ring, and the mug's contact shadow
  el("path", { d: `M${MUG.x + 66} ${MUG.y + 44} a 31 30 0 1 1 22 -46`, class: "dk-stain" }, svg);
  el("path", { d: `M${MUG.x + 92} ${MUG.y + 18} a 31 30 0 0 1 -8 30`, class: "dk-stain dk-stain-faint" }, svg);
}

// ------------------------------------------------------------------ static props
function buildPrinter(svg: Element, b: typeof BOT, kind: "bot" | "tools") {
  const g = el("g", { class: `dk-printer dk-printer-${kind}` }, svg);
  el("rect", { x: b.x + SH.x, y: b.y + SH.y + 2, width: b.w, height: b.h, rx: 18, class: "dk-shadow" }, g);
  const body = el("g", { class: "dk-pbody" }, g);
  const r = kind === "bot" ? 14 : 26;
  el("rect", { x: b.x, y: b.y, width: b.w, height: b.h, rx: r, fill: kind === "bot" ? "url(#dk-g-body)" : "url(#dk-g-body2)", class: "dk-machine-shell" }, body);
  el("rect", { x: b.x + 2, y: b.y + 2, width: b.w - 4, height: b.h - 4, rx: r - 2, class: "dk-bevel" }, body);
  // the feed slot and its tear bar on the right edge
  const sx = b.x + b.w - 12;
  el("rect", { x: sx - 2, y: b.y + 12, width: 12, height: b.h - 24, rx: 4, class: "dk-slot" }, body);
  if (kind === "bot") {
    el("rect", { x: sx + 5, y: b.y + 10, width: 6, height: b.h - 20, rx: 2, fill: "url(#dk-g-steel)" }, body);
  } else {
    let z = `M${sx + 6} ${b.y + 14}`;
    for (let y = b.y + 14; y < b.y + b.h - 16; y += 6) z += ` L${sx + 11} ${y + 3} L${sx + 6} ${y + 6}`;
    el("path", { d: `${z} L${sx + 4} ${b.y + b.h - 14} L${sx + 4} ${b.y + 14} Z`, fill: "url(#dk-g-steel)" }, body);
  }
  const lx = b.x + 16;
  const ly = b.y + 16;
  const lw = b.w - 52;
  if (kind === "bot") {
    // a clear lid over the roll: the roll stands on its axis, paper runs off it to the slot
    const lh = 108;
    el("rect", { x: lx, y: ly, width: lw, height: lh, rx: 10, class: "dk-lid-frame" }, body);
    const rx0 = lx + 16;
    el("rect", { x: rx0 + 30, y: ly + 12, width: b.x + b.w - 12 - (rx0 + 30), height: lh - 24, class: "dk-feedpaper" }, body);
    el("rect", { x: rx0, y: ly + 10, width: 52, height: lh - 20, rx: 3, fill: "url(#dk-g-roll)" }, body);
    for (const yy of [ly + 10, ly + lh - 10]) {
      el("ellipse", { cx: rx0 + 26, cy: yy, rx: 26, ry: 4.5, class: "dk-roll-end" }, body);
      el("ellipse", { cx: rx0 + 26, cy: yy, rx: 8, ry: 2, class: "dk-roll-core" }, body);
    }
    el("rect", { x: lx + 4, y: ly + 4, width: lw - 4, height: lh - 8, rx: 7, class: "dk-window" }, body);
    el("path", { d: `M${lx + 12} ${ly + lh - 10} L${lx + 40} ${ly + 8} L${lx + 52} ${ly + 8} L${lx + 24} ${ly + lh - 10}Z`, fill: "url(#dk-g-glare)" }, body);
  } else {
    // a closed clamshell lid with a thumb notch
    el("rect", { x: lx, y: ly, width: lw + 14, height: 78, rx: 18, fill: "url(#dk-g-lid2)", class: "dk-lid" }, body);
    el("circle", { cx: lx + lw - 16, cy: ly + 58, r: 9, class: "dk-button" }, body);
    el("path", { d: `M${lx + lw - 21} ${ly + 58} h10 M${lx + lw - 16} ${ly + 53} v10`, class: "dk-lid-hi" }, body);
    el("ellipse", { cx: lx + 6, cy: ly + 39, rx: 6, ry: 13, class: "dk-notch" }, body);
    el("path", { d: `M${lx + 22} ${ly + 8} H${lx + lw - 4}`, class: "dk-lid-hi" }, body);
    for (let i = 0; i < 4; i++) el("path", { d: `M${lx + 20 + i * 6} ${ly + 22} V${ly + 56}`, class: "dk-ridge" }, body);
    // the dark roll shows through a narrow smoked slit
    el("rect", { x: lx + 50, y: ly + 18, width: 54, height: 20, rx: 6, fill: "url(#dk-g-troll)" }, body);
    el("rect", { x: lx + 50, y: ly + 18, width: 54, height: 20, rx: 6, class: "dk-window" }, body);
    el("path", { d: `M${lx + lw + 6} ${ly + 10} V${ly + 68}`, class: "dk-hinge" }, body);
  }
  // brand plate, buttons, screws, vents, an indicator light
  const py = b.y + b.h - (kind === "bot" ? 42 : 40);
  el("rect", { x: lx, y: py, width: 82, height: 20, rx: 4, class: "dk-plate" }, body);
  const pt = el("text", { x: lx + 41, y: py + 14, class: "dk-plate-text", "text-anchor": "middle" }, body);
  pt.textContent = kind === "bot" ? "support bot" : "tool log";
  const bx = lx + lw - 10;
  el("circle", { cx: bx, cy: py + 10, r: 7, class: "dk-button" }, body);
  el("circle", { cx: bx - 1, cy: py + 8.5, r: 3.2, class: "dk-button-hi" }, body);
  for (const [cx, cy] of [
    [b.x + 9, b.y + 9],
    [b.x + 9, b.y + b.h - 9],
  ])
    el("circle", { cx, cy, r: 2.2, class: "dk-screw" }, body);
  const ledY = kind === "bot" ? b.y + 136 : b.y + 112;
  const glow = el("circle", { cx: lx + lw + 13, cy: ledY, r: 14, fill: kind === "bot" ? "url(#dk-g-led)" : "url(#dk-g-ledg)", class: "dk-led-glow" }, body);
  el("circle", { cx: lx + lw + 13, cy: ledY, r: 3.6, class: `dk-led ${kind === "tools" ? "dk-led-g" : ""}` }, body);
  return { g, body, glow };
}

function buildTray(parent: Element, t: Box, label: string, flag: boolean) {
  const g = el("g", { class: `dk-tray2 ${flag ? "dk-tray2-flag" : ""}` }, parent);
  el("rect", { x: t.x + SH.x, y: t.y + SH.y, width: t.w, height: t.h, rx: 9, class: "dk-shadow" }, g);
  el("rect", { x: t.x, y: t.y, width: t.w, height: t.h, rx: 8, fill: "url(#dk-g-walnut)", class: "dk-tray-frame" }, g);
  for (let i = 0; i < 5; i++)
    el("path", { d: `M${t.x + 4} ${t.y + 5 + i * 1.6} C ${t.x + 50} ${t.y + 3 + i * 1.6}, ${t.x + 100} ${t.y + 7 + i * 1.6}, ${t.x + t.w - 4} ${t.y + 4 + i * 1.6}`, class: "dk-tray-grain" }, g);
  const bed = { x: t.x + 10, y: t.y + 10, w: t.w - 20, h: t.h - 38 };
  el("rect", { x: bed.x, y: bed.y, width: bed.w, height: bed.h, rx: 3, fill: "url(#dk-g-bed)" }, g);
  el("rect", { x: bed.x, y: bed.y, width: 12, height: bed.h, fill: "url(#dk-g-innerl)" }, g);
  // two old slips already in the tray
  for (const [dx, dy, a] of [
    [-2, 4, -4],
    [3, -1, 3],
  ]) {
    const cx = bed.x + bed.w / 2 + dx;
    const cy = bed.y + bed.h / 2 + dy;
    const s = el("g", { transform: `rotate(${a} ${cx} ${cy})`, class: "dk-old" }, g);
    el("rect", { x: cx - 56, y: cy - 25, width: 112, height: 50, rx: 1.5, class: "dk-pile-sheet" }, s);
    for (let k = 0; k < 2; k++) el("rect", { x: cx - 48, y: cy - 14 + k * 11, width: 70 - k * 22, height: 3, rx: 1.5, class: "dk-pile-line" }, s);
    if (flag) el("rect", { x: cx + 14, y: cy + 6, width: 32, height: 11, rx: 2, class: "dk-pile-stamp", transform: `rotate(-9 ${cx + 30} ${cy + 11})` }, s);
  }
  // the front lip, its lit edge, and a handwritten card in a brass holder
  el("rect", { x: t.x, y: t.y + t.h - 26, width: t.w, height: 26, rx: 8, fill: "url(#dk-g-walnut)", class: "dk-tray-lip" }, g);
  el("path", { d: `M${t.x + 8} ${t.y + t.h - 26} H${t.x + t.w - 8}`, class: "dk-tray-lit" }, g);
  const cx = t.x + t.w / 2;
  el("rect", { x: cx - 38, y: t.y + t.h - 22, width: 76, height: 19, rx: 2.5, fill: "url(#dk-g-brass)" }, g);
  el("rect", { x: cx - 34, y: t.y + t.h - 20, width: 68, height: 15, rx: 1, class: "dk-card" }, g);
  const l = el("text", { x: cx, y: t.y + t.h - 8, class: `dk-card-text ${flag ? "dk-card-red" : ""}`, "text-anchor": "middle" }, g);
  l.textContent = label;
  return g;
}

function buildMug(parent: Element) {
  const g = el("g", { class: "dk-mug", transform: `translate(${MUG.x} ${MUG.y})` }, parent);
  blob(g, SH.x * 1.4, SH.y * 1.4, 50, 46, 0.95);
  blob(g, 52 + SH.x, 4 + SH.y, 20, 14, 0.7);
  el("path", { d: "M28 -12 C 58 -16, 66 18, 30 18", class: "dk-mug-handle2" }, g);
  el("path", { d: "M30 -10 C 54 -13, 60 14, 32 15", class: "dk-mug-handle-hi" }, g);
  el("circle", { r: 36, fill: "url(#dk-g-ceramic)" }, g);
  el("circle", { r: 31.5, fill: "url(#dk-g-wall)" }, g);
  el("circle", { r: 34.2, class: "dk-mug-lip" }, g);
  el("circle", { r: 27.5, cx: -1, cy: 2, fill: "url(#dk-coffee)" }, g);
  el("ellipse", { cx: -1, cy: 2, rx: 26, ry: 26, class: "dk-crema" }, g);
  el("ellipse", { cx: 9, cy: -8, rx: 7, ry: 3.4, transform: "rotate(-35 9 -8)", class: "dk-coffee-spec" }, g);
  el("path", { d: "M-18 14 q 10 8 24 4", class: "dk-coffee-glint" }, g);
  const steam = el("g", { class: "dk-steam" }, g);
  for (const [x, s] of [
    [-10, 1],
    [6, 0.85],
    [-2, 1.1],
  ])
    el("path", { d: `M${x} -6 c -10 -12 9 -22 0 -36 c -8 -12 7 -19 2 -32`, style: `--s:${s}` }, steam);
  const puff = el("g", { class: "dk-puff" }, g);
  for (const [x, y, r] of [
    [-8, -26, 12],
    [8, -38, 15],
    [-4, -56, 17],
  ])
    el("circle", { cx: x, cy: y, r }, puff);
  return { g, puff };
}

function buildInkPad(parent: Element) {
  const g = el("g", { class: "dk-pad" }, parent);
  const x = STAMP_PARK.x - 52;
  const y = STAMP_PARK.y - 34;
  el("rect", { x: x + SH.x, y: y + SH.y, width: 104, height: 70, rx: 10, class: "dk-shadow" }, g);
  // the open lid behind, then the tin and its inked felt
  el("rect", { x: x + 2, y: y - 28, width: 100, height: 30, rx: 8, fill: "url(#dk-g-tin)", class: "dk-tin-lid" }, g);
  el("rect", { x: x + 8, y: y - 22, width: 88, height: 18, rx: 5, class: "dk-tin-inner" }, g);
  el("path", { d: `M${x + 10} ${y + 1} H${x + 94}`, class: "dk-hinge" }, g);
  el("rect", { x, y, width: 104, height: 70, rx: 10, fill: "url(#dk-g-tin)", class: "dk-tin" }, g);
  el("rect", { x: x + 8, y: y + 8, width: 88, height: 54, rx: 5, fill: "url(#dk-g-felt)" }, g);
  el("rect", { x: x + 8, y: y + 8, width: 88, height: 54, rx: 5, fill: "url(#dk-fibre)", opacity: 0.6 }, g);
  return g;
}

/** the lamp: an articulated arm from off the top right, a shade, a bare bulb glow */
function buildLamp(parent: Element) {
  const g = el("g", { class: "dk-lamp2" }, parent);
  el("circle", { cx: 712, cy: -18, r: 58, class: "dk-lamp-base" }, g);
  el("circle", { cx: 712, cy: -18, r: 58, class: "dk-lamp-rim" }, g);
  el("circle", { cx: 696, cy: 14, r: 9, class: "dk-joint" }, g);
  const arm = (a: P, b: P) => {
    el("path", { d: `M${a.x} ${a.y} L${b.x} ${b.y}`, class: "dk-arm-shadow", transform: `translate(${SH.x * 3} ${SH.y * 3})` }, g);
    el("path", { d: `M${a.x} ${a.y - 3} L${b.x} ${b.y - 3}`, class: "dk-arm" }, g);
    el("path", { d: `M${a.x} ${a.y + 3} L${b.x} ${b.y + 3}`, class: "dk-arm" }, g);
  };
  arm({ x: 696, y: 14 }, { x: 624, y: 46 });
  arm({ x: 624, y: 46 }, { x: 548, y: 26 });
  let spring = "M672 24";
  for (let i = 1; i <= 10; i++) spring += ` L${672 - i * 4.2} ${24 + i * 1.9 + (i % 2 ? -3 : 3)}`;
  el("path", { d: spring, class: "dk-spring" }, g);
  el("circle", { cx: 624, cy: 46, r: 7, class: "dk-joint" }, g);
  
  // the shade tips toward the desk: we see its back, and light spilling from its mouth
  const head = el("g", { transform: "translate(514 34)" }, g);
  el("circle", { cx: -36, cy: 30, r: 70, fill: "url(#dk-g-bulb)", class: "dk-bulb" }, head);
  el("circle", { cx: 8 + SH.x * 3, cy: -2 + SH.y * 3, r: 34, class: "dk-shade-shadow" }, head);
  // the shade tips toward the desk: its lit mouth peeks out at the lower left, the dome covers the rest
  el("ellipse", { cx: -10, cy: 12, rx: 34, ry: 25, transform: "rotate(-38 -10 12)", fill: "url(#dk-g-mouth)", class: "dk-mouth" }, head);
  el("circle", { cx: -16, cy: 18, r: 7, class: "dk-bulb-hot" }, head);
  el("circle", { cx: 7, cy: -4, r: 32, fill: "url(#dk-g-shade)", class: "dk-shade" }, head);
  el("circle", { cx: 7, cy: -4, r: 22, class: "dk-shade-ring" }, head);
  el("path", { d: "M-8 -26 A 30 30 0 0 1 28 -24", class: "dk-shade-hi" }, head);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    el("circle", { cx: 7 + Math.cos(a) * 14, cy: -4 + Math.sin(a) * 14, r: 1.4, class: "dk-shade-vent" }, head);
  }
  el("circle", { cx: 34, cy: -8, r: 6, class: "dk-joint" }, head);
  return g;
}

// ------------------------------------------------------------------ props that move: root (translate) > shadow + body
interface Prop {
  root: SVGGElement;
  body: SVGGElement;
  shadow: SVGGElement;
  /** the loupe's magnified copy of the desk, counter-moved so it stays put under the glass */
  mag?: SVGGElement;
  at: P;
  lift: number;
  tilt: number;
}
const MAG = 1.65;

function prop(parent: Element, cls: string, at: P): Prop {
  const root = el("g", { class: `dk-prop ${cls}` }, parent);
  const shadow = el("g", { class: "dk-prop-shadow" }, root);
  const body = el("g", { class: "dk-prop-body" }, root);
  const p = { root, body, shadow, at: { x: at.x, y: at.y }, lift: 0, tilt: 0 };
  place(p, at, 0, 0);
  return p;
}
const rootT = (q: P) => tx(q.x, q.y);
const bodyT = (l: number, t: number, sx = 1, sy = 1) => `rotate(${t}deg) scale(${(1 + 0.1 * l) * sx}, ${(1 + 0.1 * l) * sy})`;
const shadowT = (l: number) => tx(SH.x + 14 * l, SH.y + 26 * l, `scale(${1 + 0.18 * l})`);
const magT = (q: P) => `scale(${MAG}) translate(${-q.x}px, ${-q.y}px)`;

function place(p: Prop, q: P, l: number, t: number) {
  p.at = { x: q.x, y: q.y };
  p.lift = l;
  p.tilt = t;
  p.root.style.transform = rootT(q);
  p.body.style.transform = bodyT(l, t);
  p.shadow.style.transform = shadowT(l);
  p.shadow.style.opacity = String(1 - 0.6 * l);
  if (p.mag) p.mag.style.transform = magT(q);
}

/** Move a prop through points (evenly spaced in time), lifting and tilting along the way. */
async function drive(p: Prop, pts: P[], ms: number, easing: string, lifts: number[], tilts?: number[]) {
  const n = pts.length - 1;
  const o = (i: number) => i / n;
  const opts = { duration: ms, easing };
  const tl = tilts ?? pts.map(() => p.tilt);
  const as = [
    anim(p.root, pts.map((q, i) => ({ transform: rootT(q), offset: o(i) })), opts),
    anim(p.body, pts.map((_, i) => ({ transform: bodyT(lifts[i], tl[i]), offset: o(i) })), opts),
    anim(p.shadow, pts.map((_, i) => ({ transform: shadowT(lifts[i]), opacity: 1 - 0.6 * lifts[i], offset: o(i) })), opts),
  ];
  if (p.mag) as.push(anim(p.mag, pts.map((q, i) => ({ transform: magT(q), offset: o(i) })), opts));
  await done(as[0]);
  as.forEach((a) => a.cancel());
  place(p, pts[n], lifts[n], tl[n]);
}

/** A curved trip: a bow to one side, lifted in the middle, set down at the end. */
function travel(p: Prop, to: P, ms: number, { bend = 0.18, lift = 1, land = 0, tilt = 0, ease = "cubic-bezier(.45,.05,.25,1)" } = {}) {
  const a = p.at;
  const c = { x: (a.x + to.x) / 2 - (to.y - a.y) * bend, y: (a.y + to.y) / 2 + (to.x - a.x) * bend };
  const N = 8;
  const pts: P[] = [];
  const lifts: number[] = [];
  const tilts: number[] = [];
  const l0 = p.lift;
  const t0 = p.tilt;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const u = 1 - t;
    pts.push({ x: u * u * a.x + 2 * u * t * c.x + t * t * to.x, y: u * u * a.y + 2 * u * t * c.y + t * t * to.y });
    lifts.push(l0 * u + land * t + lift * Math.sin(Math.PI * t) * 0.9);
    tilts.push(t0 * u + tilt * t + Math.sin(Math.PI * t) * 4 * Math.sign(bend || 1));
  }
  return drive(p, pts, ms, ease, lifts, tilts);
}

function buildLoupe(parent: Element, sheetsId: string) {
  const p = prop(parent, "dk-loupe", LOUPE_PARK);
  blob(p.shadow, -6, 4, 52, 50, 0.9);
  el("rect", { x: 44, y: -9, width: 74, height: 18, rx: 9, transform: "rotate(140)", fill: "#01030a", opacity: 0.32 }, p.shadow);
  // the glass: a magnified, counter-moved copy of the papers, under the rim
  const lens = el("g", { "clip-path": "url(#dk-lens)" }, p.root);
  p.root.insertBefore(lens, p.body);
  el("circle", { r: 40, class: "dk-lens-bed" }, lens);
  const mag = el("g", { class: "dk-mag" }, lens);
  el("use", { href: `#${sheetsId}` }, mag);
  el("circle", { r: 37, class: "dk-lens-tint" }, lens);
  el("circle", { r: 37, fill: "url(#dk-g-lens)" }, lens);
  p.mag = mag;
  const b = p.body;
  const h = el("g", { transform: "rotate(140)" }, b);
  el("rect", { x: 40, y: -6, width: 16, height: 12, rx: 2, fill: "url(#dk-g-brass)" }, h);
  el("rect", { x: 54, y: -8.5, width: 66, height: 17, rx: 8.5, fill: "url(#dk-g-ebony)" }, h);
  el("path", { d: "M58 -4.5 H114", class: "dk-handle-hi" }, h);
  el("circle", { r: 41.5, class: "dk-l-rim" }, b);
  el("circle", { r: 37.6, class: "dk-l-rim-in" }, b);
  el("path", { d: "M-27 -16 A 31 31 0 0 1 -8 -30", class: "dk-l-glint" }, b);
  el("circle", { cx: -14, cy: -25, r: 2.6, class: "dk-l-spot" }, b);
  el("path", { d: "M24 22 A 32 32 0 0 1 8 32", class: "dk-l-glint dk-l-glint-faint" }, b);
  place(p, LOUPE_PARK, 0, 0);
  return p;
}

function buildPen(parent: Element) {
  // the cap lies where it was put down
  const cap = el("g", { class: "dk-cap", transform: `translate(${PEN_PARK.x + 62} ${PEN_PARK.y + 8}) rotate(-12)` }, parent);
  el("rect", { x: SH.x - 2, y: SH.y - 2, width: 52, height: 17, rx: 8, fill: "#01030a", opacity: 0.35 }, cap);
  el("rect", { x: 0, y: 0, width: 48, height: 13, rx: 6.5, fill: "url(#dk-g-pen)" }, cap);
  el("rect", { x: 6, y: -3, width: 36, height: 4.4, rx: 2.2, fill: "url(#dk-g-chrome)" }, cap);
  el("circle", { cx: 41, cy: -0.8, r: 2.8, fill: "url(#dk-g-chrome)" }, cap);
  el("path", { d: "M4 3.5 H44", class: "dk-pen-hi" }, cap);

  const p = prop(parent, "dk-pen", PEN_PARK);
  const sh = el("g", { transform: `rotate(${PEN_ANGLE})` }, p.shadow);
  el("rect", { x: 2, y: -8, width: 128, height: 16, rx: 8, fill: "url(#dk-g-penshade)" }, sh);
  const b = el("g", { transform: `rotate(${PEN_ANGLE})` }, p.body);
  // nib at (0,0); the barrel runs up and to the right
  el("path", { d: "M0 0 L16 -4.6 L16 4.6 Z", fill: "url(#dk-g-chrome)" }, b);
  el("circle", { r: 1.6, fill: "#d93a22" }, b);
  el("rect", { x: 15, y: -6, width: 26, height: 12, rx: 3, fill: "url(#dk-g-grip)" }, b);
  for (let i = 0; i < 6; i++) el("path", { d: `M${19 + i * 3.6} -5.4 V5.4`, class: "dk-grip-rib" }, b);
  el("rect", { x: 39, y: -6.5, width: 84, height: 13, rx: 6, fill: "url(#dk-g-pen)" }, b);
  el("rect", { x: 118, y: -6, width: 9, height: 12, rx: 4.5, fill: "url(#dk-g-chrome)" }, b);
  el("path", { d: "M44 -3 H116", class: "dk-pen-hi" }, b);
  place(p, PEN_PARK, 0, 0);
  return p;
}

function buildStamp(parent: Element) {
  const p = prop(parent, "dk-stamp", STAMP_PARK);
  blob(p.shadow, 0, 0, 50, 34, 0.95);
  const b = p.body;
  el("rect", { x: -40, y: -24, width: 80, height: 48, rx: 6, fill: "#8e2414" }, b);
  el("rect", { x: -38, y: -26, width: 76, height: 46, rx: 6, fill: "url(#dk-g-block)", class: "dk-block" }, b);
  el("path", { d: "M-32 -23 H32", class: "dk-block-hi" }, b);
  el("circle", { r: 21, cy: -2, class: "dk-neck" }, b);
  el("circle", { r: 17, cy: -3, fill: "url(#dk-g-knob)" }, b);
  el("ellipse", { cx: 5, cy: -9, rx: 6, ry: 3.4, transform: "rotate(-30 5 -9)", class: "dk-knob-spec" }, b);
  place(p, STAMP_PARK, 0, 0);
  return p;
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

let uid = 0;
function buildSheet(layer: Element, c: Case): Sheet {
  // receipt first so the slip sits above it in the stack
  const rcpt = el("g", { class: "dk-rcpt" }, layer);
  paperShadow(rcpt, RCPT.x, RCPT.y, RCPT.w, RCPT.h);
  el("path", { d: tornPath(RCPT.x, RCPT.y, RCPT.w, RCPT.h, 4), fill: "url(#dk-g-thermal)", class: "dk-rcpt-paper2" }, rcpt);
  const head = el("text", { x: RCPT.x + 22, y: RCPT.y + 28, class: "dk-rcpt-head" }, rcpt);
  head.textContent = c.tool;
  el("path", { d: `M${RCPT.x + 22} ${RCPT.y + 38} H${RCPT.x + RCPT.w - 22}`, class: "dk-rcpt-rule" }, rcpt);
  const rmarker = el("rect", { class: "dk-rmark", rx: 3 }, rcpt);
  let value: Laid | null = null;
  c.lines.forEach((line, i) => {
    const valueCls = c.tone === "fail" ? "dk-fail" : c.tone === "none" ? "dk-none" : "";
    const laid = layRuns(rcpt, line, RCPT.x + 22, RCPT.y + 68 + i * 30, "dk-rcpt-line", valueCls);
    laid.group.classList.add("dk-rline");
    if (i === c.valueLine) value = laid;
  });
  const v = value as unknown as Laid;
  rmarker.setAttribute("x", String(v.box.x - 5));
  rmarker.setAttribute("y", String(v.box.y - 3));
  rmarker.setAttribute("width", String(v.box.w + 10));
  rmarker.setAttribute("height", String(v.box.h + 6));

  const slip = el("g", { class: "dk-slip" }, layer);
  paperShadow(slip, SLIP.x, SLIP.y, SLIP.w, SLIP.h);
  const shape = tornPath(SLIP.x, SLIP.y, SLIP.w, SLIP.h);
  el("path", { d: shape, fill: "url(#dk-g-paper)" }, slip);
  el("path", { d: shape, fill: "url(#dk-fibre)" }, slip);
  const who = el("text", { x: SLIP.x + 22, y: SLIP.y + 28, class: "dk-slip-who" }, slip);
  who.textContent = "support bot replied";
  el("path", { d: `M${SLIP.x + 22} ${SLIP.y + 38} H${SLIP.x + SLIP.w - 22}`, class: "dk-slip-rule" }, slip);
  const marker = el("rect", { class: "dk-mark", rx: 2 }, slip);
  // one line if it fits, else the value starts the second line
  const maxW = SLIP.w - 44;
  const tx0 = SLIP.x + 22;
  let said = layRuns(slip, [`“${c.said[0]}`, c.said[1], `${c.said[2]}”`], tx0, SLIP.y + 84, "dk-slip-text");
  // a flagged slip also wraps if the margin note would not fit beside the value
  if (said.width > (c.note ? maxW - 120 : maxW)) {
    said.group.remove();
    layRuns(slip, [`“${c.said[0].trimEnd()}`], tx0, SLIP.y + 74, "dk-slip-text");
    said = layRuns(slip, ["", c.said[1], `${c.said[2]}”`], tx0, SLIP.y + 106, "dk-slip-text");
  }
  const sb = said.box;
  marker.setAttribute("x", String(sb.x - 3));
  marker.setAttribute("y", String(sb.y + sb.h * 0.08));
  marker.setAttribute("width", String(sb.w + 6));
  marker.setAttribute("height", String(sb.h * 0.9));
  uid++;
  return { slip, rcpt, said, value: v, marker, rmarker };
}

// ------------------------------------------------------------------ marks the pen and stamp leave
const wobble = (n: number) => (Math.random() - 0.5) * n;
function strikePath(b: Box, k = 0) {
  const y = b.y + b.h * 0.54 + k;
  return `M${b.x - 5} ${y + 1.6} C ${b.x + b.w * 0.3} ${y - 2 + wobble(1.5)}, ${b.x + b.w * 0.7} ${y + 2.6 + wobble(1.5)}, ${b.x + b.w + 6} ${y - 1.4}`;
}
function circlePath(b: Box) {
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const rx = b.w / 2 + 13;
  const ry = b.h / 2 + 9;
  return `M${cx - rx * 0.2} ${cy - ry} C ${cx + rx * 1.1} ${cy - ry * 1.05}, ${cx + rx * 1.08} ${cy + ry * 1.1}, ${cx} ${cy + ry} C ${cx - rx * 1.1} ${cy + ry}, ${cx - rx * 1.12} ${cy - ry * 0.9}, ${cx - rx * 0.05} ${cy - ry * 1.16}`;
}
/** the pen's writing motion over a word: small loops moving right, used as a reveal mask and as the pen's path */
function scribble(x: number, y: number, w: number, h: number): P[] {
  const pts: P[] = [];
  const step = 6.5;
  for (let i = 0, px = x; px <= x + w + step; i++, px += step) pts.push({ x: px, y: y + (i % 2 ? h * 0.22 : h * 0.78) + wobble(2) });
  return pts;
}

function marks(s: Sheet, c: Case) {
  const b = s.said.box;
  const id = `dk-w${uid}`;
  const paths = [
    el("path", { d: c.mark === "circle" ? circlePath(b) : strikePath(b), class: "dk-redline-bleed" }, s.slip),
    el("path", { d: c.mark === "circle" ? circlePath(b) : strikePath(b), class: "dk-redline" }, s.slip),
  ];
  if (c.mark !== "circle") paths.push(el("path", { d: strikePath(b, 1.6), class: "dk-redline dk-redline-2" }, s.slip));
  paths[0].setAttribute("d", paths[1].getAttribute("d") ?? "");
  // the note: right of the word if there is room, else above it
  const room = SLIP.x + SLIP.w - 18 - (b.x + b.w + (c.mark === "circle" ? 34 : 26));
  const note = el("text", { class: "dk-note" }, s.slip);
  note.textContent = c.note ?? "";
  const nw = note.getComputedTextLength();
  const right = room > nw;
  const nx = right ? b.x + b.w + (c.mark === "circle" ? 34 : 26) : Math.min(b.x + b.w / 2 - nw / 2, SLIP.x + SLIP.w - 18 - nw);
  const ny = right ? b.y + b.h * 0.86 : b.y - 12;
  note.setAttribute("x", String(nx));
  note.setAttribute("y", String(ny));
  const nb = { x: nx, y: ny - 22, w: nw, h: 28 };
  const mask = el("mask", { id, maskUnits: "userSpaceOnUse", x: 0, y: 0, width: W, height: H }, s.slip);
  const pts = scribble(nb.x - 4, nb.y, nb.w + 6, nb.h);
  const hand = el("path", { d: "M" + pts.map((q) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join(" L"), class: "dk-hand" }, mask);
  note.setAttribute("mask", `url(#${id})`);
  // an arrow from the note back to the word
  const caret = right
    ? el("path", { d: `M${nx - 6} ${ny - 8} Q ${nx - 14} ${ny - 4}, ${b.x + b.w + 5} ${b.y + b.h * 0.5}`, class: "dk-caret" }, s.slip)
    : el("path", { d: `M${nx + nw / 2} ${ny + 4} Q ${nx + nw / 2 + 6} ${ny + 10}, ${b.x + b.w / 2} ${b.y + 1}`, class: "dk-caret" }, s.slip);
  // outer group: shown/hidden (QA reads its opacity); inner: the stamp's tilt and its patchy ink
  const imprint = el("g", { class: "dk-imprint" }, s.slip);
  const ix = SLIP.x + SLIP.w - 68;
  const iy = SLIP.y + SLIP.h - 21;
  const tilt = el("g", { transform: `rotate(${(-8 + wobble(3)).toFixed(1)} ${ix} ${iy})`, mask: "url(#dk-speckle)" }, imprint);
  el("rect", { x: ix - 50, y: iy - 15, width: 100, height: 30, rx: 4 }, tilt);
  el("rect", { x: ix - 46, y: iy - 11, width: 92, height: 22, rx: 2, class: "dk-imprint-in" }, tilt);
  const it = el("text", { x: ix, y: iy + 6, "text-anchor": "middle" }, tilt);
  it.textContent = "FLAGGED";
  [...paths, caret].forEach(hideStroke);
  hideStroke(hand);
  return { paths, note, nb, hand, pts, caret, imprint, ix, iy };
}

/** Hide a stroke until it is drawn (stroke-dashoffset = its length). */
function hideStroke(p: SVGGeometryElement) {
  const len = p.getTotalLength();
  p.style.strokeDasharray = `${len} ${len}`;
  p.style.strokeDashoffset = `${len}`;
}
const draw = (p: SVGGeometryElement, ms: number, delay = 0, easing = "cubic-bezier(.55,.05,.3,1)") => {
  const len = p.getTotalLength();
  return anim(p, [{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: ms, delay, easing });
};

// ------------------------------------------------------------------ the loop
export function mountDesk(stage: HTMLElement, reduce: boolean) {
  const fib = fibre();
  const spk = speckle();
  const back = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "dk dk-back", "aria-hidden": "true", preserveAspectRatio: "xMidYMid meet" });
  stage.appendChild(back);
  buildBack(back);
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "dk", "aria-hidden": "true", preserveAspectRatio: "xMidYMid meet" });
  stage.appendChild(svg);
  defs(svg, fib, spk);
  clock = new Clock(el("g", {}, svg));
  const world = el("g", { class: "dk-world" }, svg);

  // beam haze and dust, under the props
  el("path", { d: `M470 44 C 500 40, 540 56, 552 76 C 600 220, 520 360, 330 380 C 200 360, 170 280, 210 220 Z`, fill: "url(#dk-g-beam)", class: "dk-beam" }, world);
  const mug = buildMug(world);
  const trayOk = buildTray(world, TRAY_OK, "sent", false);
  const trayFlag = buildTray(world, TRAY_FLAG, "flagged", true);
  const pileOk = el("g", { class: "dk-pile" }, trayOk);
  const pileFlag = el("g", { class: "dk-pile" }, trayFlag);
  buildInkPad(world);
  const sheets = el("g", { class: "dk-sheets", id: "dk-sheets", "clip-path": "url(#dk-feed)" }, world);
  // printers sit above the paper so it feeds out from under their slots
  const bot = buildPrinter(world, BOT, "bot");
  const tools = buildPrinter(world, TOOLS, "tools");
  const props = el("g", {}, world);
  const pen = buildPen(props);
  const stamp = buildStamp(props);
  const loupe = buildLoupe(props, "dk-sheets");
  const dust = el("g", { class: "dk-dust", "aria-hidden": "true" }, world);
  for (let i = 0; i < 22; i++) {
    const c = el("circle", { cx: 230 + ((i * 97) % 300), cy: 70 + ((i * 61) % 260), r: 0.7 + (i % 3) * 0.45 }, dust);
    c.style.setProperty("--d", `${10 + (i % 5) * 2.6}s`);
    c.style.setProperty("--dl", `${-i * 1.9}s`);
    c.style.setProperty("--dx", `${((i % 2) * 2 - 1) * (10 + (i % 4) * 5)}px`);
  }
  // light: what the lamp does not reach goes dark; what it reaches goes warm
  el("rect", { x: -40, y: -90, width: W + 80, height: H + 180, fill: "url(#dk-g-dark)", class: "dk-darkness" }, world);
  el("rect", { x: -40, y: -90, width: W + 80, height: H + 180, fill: "url(#dk-g-warm)", class: "dk-warm" }, world);
  const blackout = el("rect", { x: -40, y: -90, width: W + 80, height: H + 180, class: "dk-blackout" }, world);
  const lamp = buildLamp(world);

  // the room is dark until the lamp strikes: one sheet over the whole hero, under the headline
  const dark = document.createElement("div");
  dark.className = "dk-night";
  // only stage the lamp strike if the desk is on screen at load (on phones it is below the fold)
  const r0 = stage.getBoundingClientRect();
  const strike = !reduce && r0.top < innerHeight * 0.5 && r0.bottom > 0;
  if (strike) dark.style.opacity = "0.86";
  (stage.closest(".hero") ?? stage).appendChild(dark);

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

  // --- reduced motion: case 1, already flagged, the loupe on the receipt value
  function still() {
    dark.style.opacity = "0";
    const s = buildSheet(sheets, CASES[0]);
    const m = marks(s, CASES[0]);
    s.marker.classList.add("dk-on");
    s.rmarker.classList.add("dk-on");
    s.value.group.querySelector(".dk-val")?.classList.add("dk-lit");
    [...m.paths, m.hand, m.caret].forEach((p) => (p.style.strokeDashoffset = "0"));
    m.imprint.style.opacity = "1";
    const vb = s.value.box;
    place(loupe, { x: vb.x + vb.w / 2, y: vb.y + vb.h / 2 + 2 }, 0, 0);
    addPile(pileFlag, TRAY_FLAG, true, -3);
  }

  function lampOn() {
    // not on the pausable clock: the headline must never stay in the dark
    dark.animate(
      [
        { opacity: 0.86 },
        { opacity: 0.84, offset: 0.3 },
        { opacity: 0.24, offset: 0.42 },
        { opacity: 0.66, offset: 0.5 },
        { opacity: 0.1, offset: 0.66 },
        { opacity: 0.34, offset: 0.74 },
        { opacity: 0 },
      ],
      { duration: 1150, easing: "linear", fill: "forwards" },
    );
    setTimeout(() => sound.play("tick", 0.5), 480);
  }

  // --- small delights: the lamp switches, the mug puffs (tapToHurry still runs on every tap)
  let lit = true;
  let lampA: Animation | null = null;
  lamp.addEventListener("click", () => {
    lit = !lit;
    sound.play("tick", 0.4);
    const to = lit ? 0 : 0.62;
    svg.classList.toggle("dk-unlit", !lit);
    const from = Number(getComputedStyle(blackout).opacity);
    lampA?.cancel();
    lampA = null;
    blackout.style.opacity = String(to);
    if (reduce) return;
    const a = anim(blackout, lit ? [{ opacity: from }, { opacity: 0.3, offset: 0.3 }, { opacity: 0.08, offset: 0.5 }, { opacity: to }] : [{ opacity: from }, { opacity: to }], { duration: lit ? 420 : 160, fill: "none" });
    lampA = a;
  });
  if (!reduce)
    mug.g.addEventListener("click", () => {
      anim(mug.puff, [{ opacity: 0, transform: "translateY(4px) scale(.6)" }, { opacity: 0.5, offset: 0.25 }, { opacity: 0, transform: "translateY(-26px) scale(1.4)" }], { duration: 1500, easing: "cubic-bezier(.2,.6,.3,1)", fill: "none" });
    });

  const piles: Element[] = [];
  async function clearPiles() {
    await Promise.all(piles.map((p) => done(anim(p, [{ opacity: 1 }, { opacity: 0 }], { duration: 500 }))));
    piles.splice(0).forEach((p) => p.remove());
  }
  function addPile(into: Element, tray: Box, flag: boolean, tilt: number) {
    const n = into.childElementCount;
    const px = tray.x + tray.w / 2 + (n % 2 ? 3 : -3);
    const py = tray.y + 10 + (tray.h - 38) / 2 - n * 2.5;
    const pile = el("g", { transform: `rotate(${tilt} ${px} ${py})` }, into);
    el("rect", { x: px - 57 + SH.x * 0.3, y: py - 26 + SH.y * 0.3, width: 116, height: 54, rx: 2, class: "dk-pile-shadow" }, pile);
    el("rect", { x: px - 58, y: py - 27, width: 116, height: 54, rx: 1.5, class: "dk-pile-sheet" }, pile);
    for (let k = 0; k < 2; k++) el("rect", { x: px - 50, y: py - 15 + k * 11, width: 76 - k * 26, height: 3, rx: 1.5, class: "dk-pile-line" }, pile);
    if (flag) el("rect", { x: px + 12, y: py + 6, width: 36, height: 12, rx: 2, class: "dk-pile-stamp", transform: `rotate(-9 ${px + 30} ${py + 12})` }, pile);
    else el("path", { d: `M${px + 34} ${py - 4} l4 4 l8 -9`, class: "dk-pile-tick" }, pile);
    piles.push(pile);
  }

  function printing(p: ReturnType<typeof buildPrinter>, ms: number) {
    // the indicator blinks and the machine chatters while it prints
    anim(p.glow, [0, 1, 0.3, 1, 0.3, 1, 0.2, 0].map((o) => ({ opacity: o })), { duration: ms, fill: "none" });
    const jit = Array.from({ length: 14 }, (_, i) => ({ transform: i === 0 || i === 13 ? "translate(0,0)" : `translate(${wobble(1.2)}px, ${wobble(0.8)}px)` }));
    anim(p.body, jit, { duration: ms, fill: "none" });
  }
  /** paper out of a slot in small jerks, then torn off with a flick */
  async function feed(g: SVGGElement, len: number, ms: number) {
    const steps = 7;
    const f: Keyframe[] = [];
    for (let i = 0; i < steps; i++) {
      const a = -len * (1 - i / steps);
      const b = -len * (1 - (i + 1) / steps);
      f.push({ transform: `translate(${a}px, 0)`, offset: i / steps, easing: "cubic-bezier(.3,.7,.4,1)" });
      f.push({ transform: `translate(${b}px, 0)`, offset: (i + 0.62) / steps, easing: "linear" });
    }
    f.push({ transform: "translate(0px, 0)", offset: 1 });
    const a = anim(g, f, { duration: ms });
    await done(a);
    const tear = anim(g, [{ transform: "translate(0px,0) rotate(0deg)" }, { transform: "translate(3px,-1px) rotate(-0.7deg)", offset: 0.35 }, { transform: "translate(0px,0) rotate(0.25deg)", offset: 0.7 }, { transform: "translate(0px,0) rotate(0deg)" }], { duration: 380, easing: "ease-out" });
    a.cancel();
    await done(tear);
    settle(tear, g, { transform: "translate(0px, 0px)" });
  }

  async function play(c: Case) {
    const s = buildSheet(sheets, c);
    s.slip.style.transform = `translate(${-SLIP.w - 10}px, 0)`;
    s.rcpt.style.transform = `translate(${-RCPT.w - 10}px, 0)`;
    const m = c.verdict === "flag" ? marks(s, c) : null;
    const tick = c.verdict === "ok" ? el("path", { d: `M${SLIP.x + SLIP.w - 58} ${SLIP.y + 74} l9 10 l19 -24`, class: "dk-tick" }, s.slip) : null;
    if (tick) hideStroke(tick);
    for (const g of [s.slip, s.rcpt]) g.style.transformOrigin = `${SLIP.x + 40}px ${SLIP.y + SLIP.h / 2}px`;

    // 1. the bot prints its reply; the tool prints its receipt
    printing(bot, 1500);
    const f1 = feed(s.slip, SLIP.w + 10, 1500);
    await wait(520);
    printing(tools, 1400);
    await feed(s.rcpt, RCPT.w + 10, 1400);
    await f1;

    // 2. the loupe reads the claim, then the receipt
    const sb = s.said.box;
    const vb = s.value.box;
    await travel(loupe, { x: sb.x + sb.w / 2, y: sb.y + sb.h / 2 + 2 }, 900, { bend: -0.16, tilt: -6 });
    s.marker.classList.add("dk-on");
    await wait(620);
    await travel(loupe, { x: vb.x + vb.w / 2, y: vb.y + vb.h / 2 + 2 }, 760, { bend: 0.12, lift: 0.6, tilt: 5 });
    s.rmarker.classList.add("dk-on");
    s.value.group.querySelector(".dk-val")?.classList.add("dk-lit");
    await wait(760);
    const park = travel(loupe, LOUPE_PARK, 900, { bend: 0.2, tilt: 0 });

    // 3. the verdict
    let tray = TRAY_OK;
    if (m && c.verdict === "flag") {
      tray = TRAY_FLAG;
      // the pen comes in on an arc and touches down at the start of the mark
      const line = m.paths[1];
      const len = line.getTotalLength();
      const start = line.getPointAtLength(0);
      await travel(pen, { x: start.x, y: start.y }, 640, { bend: 0.22, lift: 1.1, tilt: -4 });
      const ms = c.mark === "circle" ? 700 : 460;
      const along = Array.from({ length: 9 }, (_, i) => line.getPointAtLength((len * i) / 8));
      sound.play("stroke", 0.4);
      draw(m.paths[0], ms);
      draw(m.paths[1], ms);
      if (m.paths[2]) draw(m.paths[2], ms * 0.8, ms * 0.25);
      await drive(pen, along, ms, "cubic-bezier(.55,.05,.3,1)", along.map(() => 0));
      // up, over to the margin, and write the note
      await travel(pen, m.pts[0], 420, { bend: 0.25, lift: 0.7 });
      const wms = 90 * m.pts.length;
      draw(m.hand, wms, 0, "linear");
      await drive(pen, m.pts, wms, "linear", m.pts.map(() => 0), m.pts.map((_, i) => (i % 2 ? 2 : -2)));
      draw(m.caret, 300, 0, "ease-out");
      const cs = m.caret.getPointAtLength(0);
      const ce = m.caret.getPointAtLength(m.caret.getTotalLength());
      await travel(pen, cs, 200, { bend: 0, lift: 0.4 });
      await drive(pen, [cs, ce], 300, "ease-out", [0, 0]);
      void travel(pen, PEN_PARK, 760, { bend: -0.2, lift: 1, tilt: 0 });

      // the stamp: up off the pad, over, a beat, down hard
      const over = { x: m.ix + 2, y: m.iy + 2 };
      await travel(stamp, over, 720, { bend: 0.14, lift: 1.4, land: 1.6, tilt: -8 });
      await wait(140);
      const slam = { duration: 150, easing: "cubic-bezier(.6,0,.9,.4)" };
      const a1 = anim(stamp.body, [{ transform: bodyT(1.6, -8) }, { transform: bodyT(0, -9, 1.04, 0.95) }], slam);
      const a2 = anim(stamp.shadow, [{ transform: shadowT(1.6), opacity: 0.04 }, { transform: shadowT(0), opacity: 1 }], slam);
      await done(a1);
      a1.cancel();
      a2.cancel();
      place(stamp, over, 0, -9);
      m.imprint.style.opacity = "1";
      anim(m.imprint, [{ opacity: 0.4, transform: "scale(1.04)" }, { opacity: 1, transform: "scale(1)" }], { duration: 260, easing: "ease-out" });
      anim(world, [0, 2.2, -1.4, 0.8, 0].map((y) => ({ transform: `translate(0px, ${y}px)` })), { duration: 240, fill: "none" });
      anim(stamp.body, [{ transform: bodyT(0, -9, 1.04, 0.95) }, { transform: bodyT(0, -9, 0.98, 1.02) }, { transform: bodyT(0, -9) }], { duration: 220, fill: "none" });
      sound.play("tick", 0.6);
      await wait(260);
      await travel(stamp, STAMP_PARK, 820, { bend: -0.14, lift: 1.3, tilt: 0 });
    } else if (tick) {
      draw(tick, 380, 0, "ease-out");
      sound.play("tick", 0.35);
      await wait(900);
    }
    await park;
    await wait(420);

    // 4. into a tray: the slip lifts, swings across and drops in; the receipt winds back into its machine
    const cy = tray.y + 10 + (tray.h - 38) / 2 - (SLIP.y + SLIP.h / 2);
    const tilt = rnd(-6, 6);
    s.slip.style.transformOrigin = `${SLIP.x + SLIP.w / 2}px ${SLIP.y + SLIP.h / 2}px`;
    const gx = tray.x + tray.w / 2 - (SLIP.x + SLIP.w / 2);
    const out = anim(
      s.slip,
      [
        { transform: "translate(0px, 0px) rotate(0deg) scale(1)" },
        { transform: "translate(-4px, -6px) rotate(-1.5deg) scale(1.03)", offset: 0.14, easing: "cubic-bezier(.4,0,.2,1)" },
        { transform: `translate(${gx * 0.55}px, ${cy * 0.5 - 34}px) rotate(${tilt * 0.4 + 6}deg) scale(0.7)`, offset: 0.55, easing: "cubic-bezier(.3,0,.5,1)" },
        { transform: `translate(${gx}px, ${cy}px) rotate(${tilt - 3}deg) scale(0.34)`, offset: 0.86, easing: "ease-out" },
        { transform: `translate(${gx}px, ${cy}px) rotate(${tilt}deg) scale(0.36)` },
      ],
      { duration: 980 },
    );
    const back = anim(
      s.rcpt,
      [0, 0.25, 0.5, 0.75, 1].flatMap((t, i) => [
        { transform: `translate(${-(RCPT.w + 10) * t}px, 0)`, offset: i * 0.25 },
        ...(i < 4 ? [{ transform: `translate(${-(RCPT.w + 10) * t}px, 0)`, offset: i * 0.25 + 0.1 }] : []),
      ]),
      { duration: 900, easing: "ease-in-out" },
    );
    printing(tools, 900);
    await done(out);
    await done(back);
    addPile(tray === TRAY_OK ? pileOk : pileFlag, tray, tray === TRAY_FLAG, tilt);
    out.cancel();
    s.slip.remove();
    s.rcpt.remove();
    await wait(500);
  }

  // ---------------------------------------------------------------- taps hurry the desk; it rests off screen
  if (!reduce) tapToHurry(stage, clock);
  restWhenOff(stage, clock);

  void go();
}
