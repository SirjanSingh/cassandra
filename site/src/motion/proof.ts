// Wave 2 motion for #proof (report sheet and benchmark). Owner: proof motion agent.
//
// Report sheet: it lifts in, the bar builds segment by segment (flagged, backed, declined,
// no data) with each legend number counting with its segment, the finding slides out from
// under the bar like a slip pulled from a stack, then a red pen circles the unbacked "€80".
// Benchmark: two tracks of 88 ticks (one per bad answer). On the same clock, 38 ticks turn
// red on Cassandra's track and 8 turn ink on the judge's, and the percentages count with them.
//
// Every visual step is a WAAPI animation created up front with an absolute delay, and the
// numbers are read off those animations each frame. So scrubbing with
// document.getAnimations().forEach(a => { a.pause(); a.currentTime = T }) shows the true frame.
// The markup and CSS default to the final state; proof.ts only hides things ([data-armed])
// when motion is allowed, and plays once per element.
import "./proof.css";
import { draw, onceInView, prime, reduceMotion, EASE_OUT, EASE_PEN } from "./pen";
import { sound } from "../sound";

const root = document.getElementById("proof");
if (root) {
  const sheet = root.querySelector<HTMLElement>(".sheet");
  const bench = root.querySelector<HTMLElement>(".bench");
  if (sheet) setupSheet(sheet);
  if (bench) setupBench(bench);
}

// ---------------------------------------------------------------- shared

type Anim = { anim: Animation; delay: number; duration: number };

function animate(
  el: Element,
  keyframes: Keyframe[],
  { delay = 0, duration = 500, easing = EASE_OUT, fill = "backwards" as FillMode } = {},
): Anim {
  return { anim: el.animate(keyframes, { delay, duration, easing, fill }), delay, duration };
}

/** Eased progress of an animation in [0, 1], robust to pausing and scrubbing. */
function progress({ anim, delay, duration }: Anim): number {
  const t = Number(anim.currentTime ?? 0);
  if (t <= delay) return 0;
  if (t >= delay + duration) return 1;
  return anim.effect?.getComputedTiming().progress ?? 1;
}

/** Repaint numbers every frame until all the given animations have finished. */
function follow(anims: Animation[], render: () => void, done: () => void): void {
  const frame = () => {
    render();
    if (anims.every((a) => a.playState === "finished")) done();
    else requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

const finalCount = (el: HTMLElement) => (el.textContent = el.dataset.count ?? el.textContent);

// ---------------------------------------------------------------- report sheet

// When each bar segment grows (ms after the sheet starts to arrive). Durations are compressed
// from the segment widths so the small ones still read; each starts as the last one settles.
const SEGMENTS: Array<[delay: number, duration: number]> = [
  [240, 380], // flagged, 16 %
  [560, 500], // backed, 62 %
  [1000, 260], // declined, 14 %
  [1210, 210], // no data, 8 %
];
const SLIP_AT = 1480;
const SLIP_FOR = 680;
const CIRCLE_AT = 2240;
const CIRCLE_FOR = 640;

function setupSheet(sheet: HTMLElement) {
  const circle = setupCircle(sheet.querySelector<HTMLElement>(".unbacked"));
  if (reduceMotion) return;
  sheet.dataset.armed = "";
  circle?.hide();
  onceInView(sheet, () => playSheet(sheet, circle), { threshold: 0.3 });
}

function playSheet(sheet: HTMLElement, circle: Circle | null) {
  const segs = Array.from(sheet.querySelectorAll<HTMLElement>(".bar > i"));
  const keys = Array.from(sheet.querySelectorAll<HTMLElement>(".legend > span"));
  const nums = keys.map((k) => k.querySelector<HTMLElement>("b[data-count]"));
  const summary = sheet.querySelector<HTMLElement>(".summary [data-count]");
  const finding = sheet.querySelector<HTMLElement>(".finding");
  const slip = sheet.querySelector<HTMLElement>(".slip");

  // hold each legend number's final width so counting from 0 never nudges the words after it
  nums.forEach((b) => {
    if (!b) return;
    b.style.display = "inline-block";
    b.style.minWidth = `${b.getBoundingClientRect().width}px`;
  });

  delete sheet.dataset.armed;
  const all: Anim[] = [];
  all.push(
    animate(sheet, [{ opacity: 0, transform: "translateY(18px)" }, { opacity: 1, transform: "none" }], {
      duration: 560,
    }),
  );

  const grow = segs.map((seg, i) => {
    const [delay, duration] = SEGMENTS[i] ?? [0, 1];
    const a = animate(seg, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], {
      delay,
      duration,
      easing: "cubic-bezier(0.5, 0, 0.2, 1)",
    });
    setTimeout(() => sound.play("tick", 0.3), delay);
    if (keys[i]) {
      all.push(animate(keys[i], [{ opacity: 0.28 }, { opacity: 1 }], { delay, duration: 220, easing: "linear" }));
    }
    return a;
  });
  all.push(...grow);

  if (finding && slip) {
    // the slot is the hairline under the legend; the slip is clipped to it while it slides out
    const clip = "inset(0 -40px 0 -40px)";
    all.push(animate(finding, [{ clipPath: clip }, { clipPath: clip }], { delay: SLIP_AT, duration: SLIP_FOR }));
    all.push(
      animate(
        slip,
        [
          { transform: "translateY(-100%)", opacity: 0 },
          { opacity: 1, offset: 0.3 },
          { transform: "none", opacity: 1 },
        ],
        { delay: SLIP_AT, duration: SLIP_FOR, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
      ),
    );
  }

  if (circle) {
    circle.draw(CIRCLE_AT, CIRCLE_FOR);
    setTimeout(() => sound.play("stroke", 0.35), CIRCLE_AT);
  }

  // the numbers are read off the bar itself: the flagged count rides the flagged segment
  const counters: Array<[HTMLElement | null, Anim]> = [[summary, grow[0]], ...nums.map((b, i) => [b, grow[i]] as [HTMLElement | null, Anim])];
  const render = () => {
    for (const [el, a] of counters) {
      if (el && a) el.textContent = String(Math.round(Number(el.dataset.count) * progress(a)));
    }
  };
  render();
  follow(
    grow.map((g) => g.anim),
    render,
    () => counters.forEach(([el]) => el && finalCount(el)),
  );
}

// ---------------------------------------------------------------- the red pen circle

type Circle = { hide(): void; draw(delay: number, duration: number): void };

/** A hand-drawn loop round `target`: a filled, pressure-tapered stroke revealed by a mask. */
function setupCircle(target: HTMLElement | null): Circle | null {
  const svg = target?.querySelector<SVGSVGElement>(".pen-circle");
  const ink = svg?.querySelector<SVGPathElement>(".ink");
  if (!target || !svg || !ink) return null;
  const NS = "http://www.w3.org/2000/svg";
  const id = "proof-pen-mask";
  const mask = document.createElementNS(NS, "mask");
  mask.id = id;
  mask.setAttribute("maskUnits", "userSpaceOnUse");
  const spine = document.createElementNS(NS, "path");
  spine.setAttribute("fill", "none");
  spine.setAttribute("stroke", "#fff");
  spine.setAttribute("stroke-linecap", "butt");
  spine.setAttribute("stroke-linejoin", "round");
  mask.append(spine);
  svg.prepend(mask);
  ink.setAttribute("mask", `url(#${id})`);

  let drawn = reduceMotion;
  const measure = () => {
    const r = svg.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    const g = loop(r.width, r.height);
    svg.setAttribute("viewBox", `0 0 ${r.width.toFixed(2)} ${r.height.toFixed(2)}`);
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    mask.setAttribute("x", "-4");
    mask.setAttribute("y", "-4");
    mask.setAttribute("width", String(r.width + 8));
    mask.setAttribute("height", String(r.height + 8));
    ink.setAttribute("d", g.outline);
    spine.setAttribute("d", g.spine);
    spine.setAttribute("stroke-width", g.maskWidth.toFixed(2));
    if (!drawn) prime(spine);
  };
  measure();
  document.fonts?.ready.then(measure);
  new ResizeObserver(measure).observe(target);

  return {
    hide: () => prime(spine),
    draw: (delay, duration) => {
      draw(spine, { delay, duration, easing: EASE_PEN }).then(() => {
        drawn = true;
      });
    },
  };
}

/**
 * Geometry of the loop for an overlay of w x h px: the ellipse that fits it, tilted a little,
 * drawn clockwise from the upper left, wobbling, starting outside and finishing inside its own
 * start so the two ends never meet. Widths taper at both ends like a pen landing and lifting.
 */
function loop(w: number, h: number) {
  const N = 72;
  const cx = w / 2;
  const cy = h / 2 + 0.6;
  const rx = w / 2 - 1.6;
  const ry = h / 2 - 1.4;
  const tilt = (-5 * Math.PI) / 180;
  const start = (-158 * Math.PI) / 180;
  const sweep = (338 * Math.PI) / 180;
  const W = 2.5;
  const smooth = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const th = start + sweep * t;
    const drift = 1.05 - 0.1 * t; // spirals inward: the end tucks inside the start
    const wob = 1 + 0.03 * Math.sin(3 * th + 0.9) + 0.015 * Math.sin(5 * th + 2.1);
    const x = rx * drift * wob * Math.cos(th);
    const y = ry * drift * wob * Math.sin(th);
    pts.push([cx + x * Math.cos(tilt) - y * Math.sin(tilt), cy + x * Math.sin(tilt) + y * Math.cos(tilt)]);
  }
  const left: string[] = [];
  const right: string[] = [];
  pts.forEach(([x, y], i) => {
    const [ax, ay] = pts[Math.max(0, i - 1)];
    const [bx, by] = pts[Math.min(N, i + 1)];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const nx = -(by - ay) / len;
    const ny = (bx - ax) / len;
    const t = i / N;
    const half = (W / 2) * (0.3 + 0.7 * smooth(0, 0.14, t)) * (1 - 0.72 * smooth(0.8, 1, t));
    left.push(`${(x + nx * half).toFixed(2)} ${(y + ny * half).toFixed(2)}`);
    right.push(`${(x - nx * half).toFixed(2)} ${(y - ny * half).toFixed(2)}`);
  });
  const outline = `M${left.join("L")}L${right.reverse().join("L")}Z`;
  const spine = `M${pts.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join("L")}`;
  return { outline, spine, maskWidth: W * 1.7 };
}

// ---------------------------------------------------------------- benchmark race

const TOTAL = 88; // bad answers in the RAGTruth test split
const RACE_AT = 260;
const RACE_FOR = 1300;
const PACE = 1.35; // >1: ticks come fast, then ease out

function setupBench(bench: HTMLElement) {
  if (reduceMotion) return;
  bench.dataset.armed = "";
  onceInView(bench, () => playBench(bench), { threshold: 0.3 });
}

function playBench(bench: HTMLElement) {
  const tracks = Array.from(bench.querySelectorAll<HTMLElement>(".track"));
  const counts = Array.from(bench.querySelectorAll<HTMLElement>(".hbar-label [data-count]"));
  const lead = Math.max(...tracks.map((t) => t.querySelectorAll("i.on").length));

  delete bench.dataset.armed;
  const all: Anim[] = [
    animate(bench, [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], {
      duration: 480,
    }),
  ];

  // one clock for both tracks: tick k lands at the same moment on each, so the judge's
  // track simply stops early while Cassandra's keeps going
  const at = (k: number) => RACE_AT + RACE_FOR * (1 - Math.pow(1 - k / lead, 1 / PACE));
  const perTrack = tracks.map((track) => {
    const on = Array.from(track.querySelectorAll<HTMLElement>("i.on"));
    const off = track.querySelector<HTMLElement>("i:not(.on)");
    const muted = off ? getComputedStyle(off).backgroundColor : "transparent";
    return on.map((tick, i) => {
      const lit = getComputedStyle(tick).backgroundColor;
      const delay = at(i + 1) - 90;
      if (track.classList.contains("red")) setTimeout(() => sound.play("tick", 0.12), delay);
      return animate(
        tick,
        [
          { backgroundColor: muted, transform: "scaleY(0.6)" },
          { backgroundColor: lit, transform: "scaleY(1.18)", offset: 0.4 },
          { backgroundColor: lit, transform: "scaleY(1)" },
        ],
        { delay, duration: 300, easing: "cubic-bezier(0.3, 0.7, 0.4, 1)" },
      );
    });
  });
  perTrack.forEach((t) => all.push(...t));

  // a tick counts the moment it starts to turn
  const render = () =>
    perTrack.forEach((ticks, i) => {
      const lit = ticks.filter((a) => Number(a.anim.currentTime ?? 0) >= a.delay).length;
      if (counts[i]) counts[i].textContent = String(Math.round((lit / TOTAL) * 100));
    });
  render();
  follow(
    all.map((a) => a.anim),
    render,
    () => counts.forEach(finalCount),
  );
}
