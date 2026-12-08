// One pausable, speed-able clock per scene. Every animation in a scene goes through `anim()`,
// and waits are animations too, so pausing the clock (off screen, hidden tab) or speeding it up
// (a tap) covers everything in that scene at once.

export class Clock {
  private live = new Set<Animation>();
  private rate = 1;
  private paused = false;
  private host: Element;

  constructor(host: Element) {
    this.host = host;
  }

  anim = (target: Element, frames: Keyframe[], opts: KeyframeAnimationOptions): Animation => {
    const a = target.animate(frames, { fill: "forwards", ...opts });
    a.playbackRate = this.rate;
    if (this.paused) a.pause();
    this.live.add(a);
    const drop = () => this.live.delete(a);
    a.finished.then(drop, drop);
    return a;
  };

  wait = (ms: number): Promise<void> =>
    done(this.anim(this.host, [{ opacity: 1 }, { opacity: 1 }], { duration: ms, fill: "none" }));

  setRate = (r: number) => {
    this.rate = r;
    this.live.forEach((a) => (a.playbackRate = r));
  };

  setPaused = (p: boolean) => {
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

/** Pause the clock (and CSS loops, via `.dk-off`) while `el` is off screen or the tab is hidden. */
export function restWhenOff(el: Element, clock: Clock, onShow?: () => void) {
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
  el.addEventListener("click", (e) => {
    const box = el.getBoundingClientRect();
    const ring = document.createElement("i");
    ring.className = "dk-ring";
    ring.style.left = `${e.clientX - box.left}px`;
    ring.style.top = `${e.clientY - box.top}px`;
    el.appendChild(ring);
    setTimeout(() => ring.remove(), 650);
    clock.setRate(rate);
    clearTimeout(slow);
    slow = window.setTimeout(() => clock.setRate(1), ms);
  });
}
