// One pausable, speed-able clock per scene. Every animation in a scene goes through `anim()`,
// and waits are animations too, so pausing the clock (off screen, hidden tab) or speeding it up
// (a tap) covers everything in that scene at once.
//
// On the hero desk the clock runs on real time. Inside "What Cassandra checks" (#how) it runs
// on virtual time instead: every animation is created paused and scrubbed to the clock's `now`,
// and the scroll position decides how far `now` has got. That section is also pinned while you
// scroll (see the "Pinned section" part below), so the four cards come in one after another and
// each card's drawing follows the scroll. Reduced motion keeps the old real-time behaviour.

/** Yield to the event loop without a 4 ms timer clamp. */
const mc = typeof MessageChannel !== "undefined" ? new MessageChannel() : null;
const mq: Array<() => void> = [];
if (mc) mc.port1.onmessage = () => mq.shift()?.();
const tick = () =>
  new Promise<void>((res) => {
    if (mc) {
      mq.push(res);
      mc.port2.postMessage(0);
    } else setTimeout(res, 0);
  });

/** One scheduled thing on the virtual timeline: an animation, or a wait (`a` is null). */
interface Item {
  a: Animation | null;
  start: number;
  end: number;
  total: number;
  /** A long wait (a loop's pause between runs). Virtual time stops here until released. */
  hold: boolean;
  done: boolean;
  cut?: boolean;
  res: () => void;
  p: Promise<void>;
}

export class Clock {
  private live = new Set<Animation>();
  private rate = 1;
  private paused = false;
  private host: Element;

  /** Driven by the scroll position rather than by real time. */
  readonly virtual: boolean;
  /** Set for a moment by a tap, so whatever the tap starts plays in real time. */
  realtime = false;
  now = 0;
  items: Item[] = [];
  private waits = 0;
  /** Scenes with no hold run free (on real time, through the virtual clock). */
  noHold = false;

  constructor(host: Element) {
    this.host = host;
    let v = false;
    try {
      v =
        !!host.closest("#how") &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches &&
        typeof Animation !== "undefined";
    } catch {
      v = false;
    }
    this.virtual = v;
  }

  anim = (target: Element, frames: Keyframe[], opts: KeyframeAnimationOptions): Animation => {
    if (this.virtual && !this.realtime) return this.vanim(target, frames, opts);
    const a = target.animate(frames, { fill: "forwards", ...opts });
    a.playbackRate = this.rate;
    if (this.paused) a.pause();
    this.live.add(a);
    const drop = () => this.live.delete(a);
    a.finished.then(drop, drop);
    return a;
  };

  wait = (ms: number): Promise<void> => {
    if (this.virtual && !this.realtime) {
      // The first wait of a scene is its "start on show" delay: skip it.
      if (this.waits++ === 0) ms = 0;
      return this.item(null, ms, ms >= 2000).p;
    }
    return done(this.anim(this.host, [{ opacity: 1 }, { opacity: 1 }], { duration: ms, fill: "none" }));
  };

  private item(a: Animation | null, ms: number, hold: boolean): Item {
    let res!: () => void;
    const p = new Promise<void>((r) => (res = r));
    const it: Item = { a, start: this.now, end: this.now + ms, total: ms, hold, done: false, res, p };
    this.items.push(it);
    return it;
  }

  private vanim(target: Element, frames: Keyframe[], opts: KeyframeAnimationOptions = {}): Animation {
    const a = target.animate(frames, { fill: "forwards", ...opts });
    a.pause();
    let timing: ComputedEffectTiming | null = null;
    try {
      timing = a.effect!.getComputedTiming();
    } catch {
      timing = null;
    }
    const end = Number(timing?.endTime);
    const total = isFinite(end) ? end : Number(opts.delay || 0) + Number(opts.duration || 0);
    const it = this.item(a, total, false);
    try {
      a.currentTime = 0;
    } catch {
      /* not seekable yet */
    }
    // Callers await `finished`; on virtual time it resolves when the clock passes the end.
    Object.defineProperty(a, "finished", { configurable: true, value: it.p });
    const cancel = a.cancel.bind(a);
    a.cancel = () => {
      cancel();
      it.cut = true;
      this.settle(it);
    };
    return a;
  }

  private settle(it: Item) {
    if (!it.done) {
      it.done = true;
      it.res();
    }
  }

  private seek() {
    for (const it of this.items)
      if (it.a && !it.cut)
        try {
          it.a.currentTime = Math.max(0, Math.min(it.total, this.now - it.start));
        } catch {
          /* ignore */
        }
  }

  /** Move virtual time forward to `to`, stopping early at a hold. */
  async advance(to: number) {
    for (let guard = 0; guard < 5000; guard++) {
      let next = Infinity;
      for (const it of this.items) if (!it.done && (!it.hold || this.noHold) && it.end < next) next = it.end;
      if (next > to) {
        if (to > this.now) this.now = to;
        this.seek();
        return;
      }
      if (next > this.now) this.now = next;
      this.seek();
      for (const it of this.items) if (!it.done && (!it.hold || this.noHold) && it.end <= this.now) this.settle(it);
      this.items = this.items.filter((it) => !it.done);
      // Let the scene's code run on to schedule what comes next.
      await tick();
    }
  }

  setRate = (r: number) => {
    if (this.virtual) return;
    this.rate = r;
    this.live.forEach((a) => (a.playbackRate = r));
  };

  setPaused = (p: boolean) => {
    if (this.virtual) return;
    if (p === this.paused) return;
    this.paused = p;
    this.live.forEach((a) => (p ? a.pause() : a.play()));
  };
}

export const done = (a: Animation): Promise<void> => a.finished.then(() => undefined, () => undefined);

/** Freeze an element at its animated end state, then drop the animation. */
export function settle(a: Animation, target: HTMLElement | SVGElement, props: Record<string, string>) {
  Object.assign(target.style, props);
  a.cancel();
}

// ---------------------------------------------------------------- pinned section
// When "What Cassandra checks" reaches the screen it stays in place; each further bit of
// scrolling (half a screen) brings in the next card, and the page carries on once all four are
// shown. Wide screens keep the card grid, with the cards still to come shown faintly. Screens too
// short for the grid stack the cards in one place instead, each new card sliding up over the last.
// The cards are never hidden, so the section can't look empty, and there is no timer.

type PinMode = "grid" | "deck" | "off";

interface Pin {
  how: HTMLElement;
  wrap: HTMLElement;
  ledger: HTMLElement;
  rows: HTMLElement[];
  spacer: HTMLElement;
  mode: PinMode;
  /** Where the pinned wrap's top sits, px from the top of the screen. */
  T: number;
  /** Scroll distance the section stays pinned for. */
  L: number;
  /** Scroll distance per card. */
  S: number;
  vh: number;
  w: number;
  wH: number;
  lH: number;
  subs: Set<() => void>;
}

let PIN: Pin | null = null;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => 1 - Math.pow(1 - clamp(x), 3);

/** The section's background as one solid colour, so stacked cards hide the card under them. */
function pinBg(el: Element): string {
  const layers: number[][] = [];
  for (let n: Element | null = el; n && n.nodeType === 1; n = n.parentElement) {
    const c = (getComputedStyle(n).backgroundColor.match(/[\d.]+/g) || []).map(Number);
    if (c.length < 3) continue;
    const alpha = c.length > 3 ? c[3] : 1;
    if (alpha <= 0) continue;
    layers.push([c[0], c[1], c[2], alpha]);
    if (alpha >= 1) break;
  }
  let rgb = [11, 16, 25];
  for (let i = layers.length - 1; i >= 0; i--) {
    const [r, g, b, a] = layers[i];
    rgb = [r * a + rgb[0] * (1 - a), g * a + rgb[1] * (1 - a), b * a + rgb[2] * (1 - a)];
  }
  return `rgb(${rgb.map(Math.round).join(",")})`;
}

function pinNavH(): number {
  const nav = document.getElementById("nav");
  if (!nav) return 0;
  const pos = getComputedStyle(nav).position;
  return pos === "fixed" || pos === "sticky" ? nav.getBoundingClientRect().height : 0;
}

/** Where the wrap's top would be if it weren't pinned. */
const pinWrapTop = (p: Pin) => p.spacer.getBoundingClientRect().top - p.wH;
/** How far into the pinned stretch the page has scrolled, 0 to L. */
const pinY = (p: Pin) => Math.min(p.L, Math.max(0, p.T - pinWrapTop(p)));
/** How far card i has come in, 0 to 1. Card 0 is there from the start. */
const pinQ = (p: Pin, i: number, y: number) => (i < 1 ? 0 : clamp((y - (i - 1) * p.S) / p.S));

/** How far card i's drawing should have got, 0 to 1, or null when the section isn't pinned. */
function pinDraw(i: number): number | null {
  const p = PIN;
  if (!p || p.mode === "off") return null;
  if (i <= 0) {
    // The first card draws while the section scrolls up into place.
    const from = p.vh * 0.92;
    return clamp((from - pinWrapTop(p)) / Math.max(1, from - p.T));
  }
  return clamp((pinQ(p, i, pinY(p)) - 0.15) / 0.7);
}

function pinApply() {
  const p = PIN;
  if (!p || p.mode === "off") return;
  const y = pinY(p);
  const inAmt = p.rows.map((_, i) => (i ? ease(pinQ(p, i, y)) : 1));
  p.rows.forEach((row, i) => {
    const me = inAmt[i];
    const next = i + 1 < inAmt.length ? inAmt[i + 1] : 0;
    if (p.mode === "deck") {
      row.style.transform = `translateY(${((1 - me) * (p.lH + 12)).toFixed(1)}px) scale(${(1 - 0.04 * next).toFixed(4)})`;
      row.style.opacity = Math.max(0, 1 - 1.6 * next).toFixed(3);
      row.style.zIndex = String(i + 1);
    } else {
      row.style.transform = i ? `translateY(${((1 - me) * 26).toFixed(1)}px)` : "";
      row.style.opacity = i ? (0.14 + 0.86 * me).toFixed(3) : "";
    }
  });
  p.subs.forEach((f) => f());
}

function pinLayout(force: boolean) {
  const p = PIN;
  if (!p) return;
  const w = innerWidth;
  const vh = innerHeight;
  // Phone address bars change the height while scrolling; ignore small changes.
  if (!force && w === p.w && Math.abs(vh - p.vh) < 160) return;
  p.w = w;
  p.vh = vh;
  const { how, wrap, rows, spacer, ledger } = p;
  how.classList.remove("pin-on", "pin-deck");
  ledger.style.maxWidth = "";
  ledger.style.marginInline = "";
  spacer.style.height = "0px";
  rows.forEach((r) => {
    r.style.transform = "";
    r.style.opacity = "";
    r.style.zIndex = "";
  });

  const nav = pinNavH();
  const room = vh - nav - 24;
  let mode: PinMode = "grid";
  how.classList.add("pin-on");
  let h = wrap.getBoundingClientRect().height;
  if (h > room) {
    how.classList.add("pin-deck");
    mode = "deck";
    // On tablets a full-width card can be too tall; narrow it until it fits.
    for (const mw of [0, 640, 560, 480, 420, 360]) {
      ledger.style.maxWidth = mw ? `${mw}px` : "";
      ledger.style.marginInline = mw ? "auto" : "";
      h = wrap.getBoundingClientRect().height;
      if (h <= room) break;
    }
    if (h > room) {
      how.classList.remove("pin-on", "pin-deck");
      ledger.style.maxWidth = "";
      ledger.style.marginInline = "";
      mode = "off";
    }
  }
  p.mode = mode;
  if (mode === "off") {
    p.L = 0;
    p.subs.forEach((f) => f());
    return;
  }
  p.wH = h;
  p.lH = ledger.getBoundingClientRect().height;
  p.T = Math.round(nav + Math.max(12, (vh - nav - h) / 2));
  how.style.setProperty("--pin-top", `${p.T}px`);
  how.style.setProperty("--pin-bg", pinBg(how));
  p.S = Math.round(vh * 0.5);
  p.L = p.S * (rows.length - 1) + Math.round(vh * 0.3);
  spacer.style.height = `${p.L}px`;
  pinApply();
}

const PIN_CSS = `
#how .ledger-row,#how .sec-head{transition:none!important;animation:none!important}
#how.pin-on>.wrap{position:sticky;top:var(--pin-top,0px)}
#how.pin-deck .ledger{display:grid!important;grid-template-columns:minmax(0,1fr)!important;grid-template-rows:auto!important;overflow:hidden;padding-bottom:0}
#how.pin-deck .ledger>.ledger-row{grid-area:1/1!important;margin:0!important;background:var(--pin-bg);transform-origin:50% 0;will-change:transform}
#how .pin-spacer{pointer-events:none}`;

function pinSetup() {
  if (PIN) return;
  const how = document.getElementById("how");
  if (!how) return;
  try {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  } catch {
    /* ignore */
  }
  const wrap = how.querySelector<HTMLElement>(":scope > .wrap");
  const ledger = wrap?.querySelector<HTMLElement>(".ledger");
  if (!wrap || !ledger) return;
  const rows = [...ledger.children].filter((c): c is HTMLElement => c.classList.contains("ledger-row"));
  if (rows.length < 2) return;

  const style = document.createElement("style");
  style.textContent = PIN_CSS;
  document.head.appendChild(style);
  // The cards are always shown here; the scroll does the revealing, not the fade-in.
  rows.forEach((r) => r.classList.add("in"));
  how.querySelector(".sec-head")?.classList.add("in");

  const spacer = document.createElement("div");
  spacer.className = "pin-spacer";
  spacer.setAttribute("aria-hidden", "true");
  wrap.after(spacer);

  PIN = { how, wrap, ledger, rows, spacer, mode: "off", T: 0, L: 0, S: 1, vh: 0, w: 0, wH: 0, lH: 0, subs: new Set() };

  let raf = 0;
  const onScroll = () => {
    if (!raf)
      raf = requestAnimationFrame(() => {
        raf = 0;
        pinApply();
      });
  };
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", () => pinLayout(false), { passive: true });
  pinLayout(true);

  // Re-measure once the scenes and fonts have settled the card heights.
  let runs = 0;
  let t = 0;
  const later = () => {
    clearTimeout(t);
    t = window.setTimeout(() => {
      if (runs++ < 30) pinLayout(true);
    }, 120);
  };
  try {
    const ro = new ResizeObserver(later);
    rows.forEach((r) => ro.observe(r, { box: "border-box" }));
  } catch {
    /* ignore */
  }
  document.fonts?.ready.then(() => pinLayout(true));
  addEventListener("load", () => pinLayout(true));
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", pinSetup);
  else pinSetup();
}

// ---------------------------------------------------------------- scroll driver
/** Drive one #how card's scene from the scroll position instead of real time. */
function scrollDrive(el: Element, clock: Clock) {
  const host = el as HTMLElement;
  let onScreen = false;
  const sync = () => el.classList.toggle("dk-off", !onScreen || document.hidden);
  new IntersectionObserver(
    ([e]) => {
      onScreen = e.isIntersecting;
      sync();
    },
    { rootMargin: "60px" },
  ).observe(el);
  document.addEventListener("visibilitychange", sync);
  sync();

  const ix = PIN ? PIN.rows.indexOf(el.closest<HTMLElement>(".ledger-row") as HTMLElement) : -1;

  let base = 0; // virtual time where the current run starts
  let span = 0; // virtual length of one run
  let shown = 0; // how far (0 to 1) this run has been drawn
  let ready = false;
  let busy = false;
  let again = false;
  const hold = () => clock.items.find((it) => it.hold && !it.done);
  const toHold = async () => {
    for (let i = 0; i < 600 && !hold(); i++) await clock.advance(clock.now + 500);
  };
  /** Finish the current run and set up the next one at its start. */
  const nextRun = async () => {
    await toHold();
    const h = hold();
    if (!h) return false;
    h.hold = false;
    await clock.advance(h.end + 740);
    base = clock.now;
    return true;
  };
  const vh = () => innerHeight || document.documentElement.clientHeight || 1;
  const below = () =>
    PIN && PIN.mode !== "off" && ix >= 0
      ? PIN.how.getBoundingClientRect().top > vh()
      : el.getBoundingClientRect().top > vh();
  const target = () => {
    if (ix >= 0) {
      const d = pinDraw(ix);
      if (d !== null) return d;
    }
    const box = el.getBoundingClientRect();
    const h = vh();
    const doc = document.scrollingElement || document.documentElement;
    if (doc.scrollTop + h >= doc.scrollHeight - 4 && box.top < h) return 1;
    return clamp((0.92 * h - box.top) / (0.6 * h));
  };
  const step = async () => {
    if (!ready) return;
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    try {
      do {
        again = false;
        // Scrolled back above the section: reset to a fresh run, out of sight.
        if (shown > 0 && below()) {
          host.style.visibility = "hidden";
          try {
            await nextRun();
            shown = 0;
          } finally {
            host.style.visibility = "";
          }
        }
        const want = target();
        if (want > shown) {
          shown = want;
          await clock.advance(base + want * span);
        }
      } while (again);
    } finally {
      busy = false;
    }
  };
  let raf = 0;
  const kick = () => {
    if (!raf)
      raf = requestAnimationFrame(() => {
        raf = 0;
        void step();
      });
  };
  addEventListener("scroll", kick, { passive: true });
  addEventListener("resize", kick, { passive: true });
  PIN?.subs.add(kick);

  // Measure one run: from the first frame to the loop's pause.
  void tick().then(async () => {
    host.style.visibility = "hidden";
    try {
      await clock.advance(0);
      const start = clock.now;
      await toHold();
      const h = hold();
      if (!h) {
        // No pause to stop at: let this scene run free on real time.
        clock.noHold = true;
        const t0 = performance.now();
        const v0 = clock.now;
        const run = () => clock.advance(v0 + performance.now() - t0).then(() => requestAnimationFrame(run));
        void run();
        return;
      }
      span = h.start - start;
      await nextRun();
      ready = true;
    } finally {
      host.style.visibility = "";
    }
    void step();
  });
}

/** Pause the clock (and CSS loops, via `.dk-off`) while `el` is off screen or the tab is hidden. */
export function restWhenOff(el: Element, clock: Clock, onShow?: () => void) {
  if (clock.virtual) return scrollDrive(el, clock);
  let onScreen = false;
  const sync = () => {
    const off = !onScreen || document.hidden;
    clock.setPaused(off);
    el.classList.toggle("dk-off", off);
  };
  new IntersectionObserver(
    ([e]) => {
      onScreen = e.isIntersecting;
      if (onScreen) onShow?.();
      sync();
    },
    { rootMargin: "60px" },
  ).observe(el);
  document.addEventListener("visibilitychange", sync);
  sync();
}

/** A tap leaves a ring where it landed and hurries the scene for a moment. */
export function tapToHurry(el: HTMLElement, clock: Clock, { rate = 2.2, ms = 2400 } = {}) {
  let slow: number | undefined;
  if (clock.virtual) document.addEventListener("click", () => (clock.realtime = false));
  el.addEventListener("click", (e) => {
    const box = el.getBoundingClientRect();
    const ring = document.createElement("i");
    ring.className = "dk-ring";
    ring.style.left = `${e.clientX - box.left}px`;
    ring.style.top = `${e.clientY - box.top}px`;
    el.appendChild(ring);
    setTimeout(() => ring.remove(), 650);
    if (clock.virtual) {
      // On scroll-driven scenes a tap only plays its own small nudge, in real time.
      clock.realtime = true;
      setTimeout(() => (clock.realtime = false), 0);
      return;
    }
    clock.setRate(rate);
    clearTimeout(slow);
    slow = window.setTimeout(() => clock.setRate(1), ms);
  });
}
