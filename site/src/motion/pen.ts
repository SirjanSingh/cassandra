// Shared primitives for the hand-drawn SVG motion. Both motion modules import from here.
// Rule: without JS, or with reduced motion, everything shows in its final state.

export const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

export const EASE_PEN = "cubic-bezier(0.55, 0.05, 0.25, 1)"; // a pen: quick start, settles
export const EASE_OUT = "cubic-bezier(0.22, 0.61, 0.36, 1)";

/** Call `cb` once, the first time `el` is well inside the viewport. */
export function onceInView(
  el: Element,
  cb: () => void,
  { threshold = 0.35, rootMargin = "0px 0px -10% 0px" } = {},
): void {
  const io = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        io.disconnect();
        cb();
      }
    },
    { threshold, rootMargin },
  );
  io.observe(el);
}

/** Hide a stroke so a later `draw` can reveal it. Does nothing with reduced motion. */
export function prime(path: SVGGeometryElement): void {
  if (reduceMotion) return;
  const len = path.getTotalLength();
  path.style.strokeDasharray = `${len} ${len}`;
  path.style.strokeDashoffset = `${len}`;
}

/** Draw a primed stroke from its start to its end. Resolves when done (at once with reduced motion). */
export function draw(
  path: SVGGeometryElement,
  { duration = 600, delay = 0, easing = EASE_PEN } = {},
): Promise<void> {
  if (reduceMotion) {
    path.style.strokeDasharray = "";
    path.style.strokeDashoffset = "";
    return Promise.resolve();
  }
  const len = path.getTotalLength();
  path.style.strokeDasharray = `${len} ${len}`;
  const anim = path.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], {
    duration,
    delay,
    easing,
    fill: "forwards",
  });
  return anim.finished.then(() => {
    path.style.strokeDashoffset = "0";
    anim.cancel();
  });
}

/** Animate any element with WAAPI, skipping straight to the end with reduced motion. */
export function play(
  el: Element,
  keyframes: Keyframe[],
  { duration = 500, delay = 0, easing = EASE_OUT } = {},
): Promise<void> {
  if (reduceMotion) return Promise.resolve();
  return el.animate(keyframes, { duration, delay, easing, fill: "backwards" }).finished.then(() => {});
}

export const wait = (ms: number) =>
  reduceMotion ? Promise.resolve() : new Promise<void>((r) => setTimeout(r, ms));
