// styles.css is linked from each page's <head> so it blocks first paint (no unstyled flash).
import { sound } from "./sound";
import { initTheme } from "./theme";
import { initNav } from "./nav";
import { initConsent, track } from "./consent";
import "./motion/story";
import "./motion/proof";

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------------------------------------------------------------- colour theme (Paper / Ink) and its nav toggle
initTheme();
initNav();
initConsent();

// hero headline: its words ship pre-wrapped in .w spans (index.html), so the rise-in is pure CSS
// and the headline never flashes as plain text before the script runs.

// ---------------------------------------------------------------- count real numbers up when they appear
function countUp(el: HTMLElement) {
  const target = Number(el.dataset.count);
  if (!Number.isFinite(target) || reduce) return;
  const start = performance.now();
  const dur = 900;
  const step = (now: number) => {
    const p = Math.min(1, (now - start) / dur);
    el.textContent = String(Math.round(target * (1 - Math.pow(1 - p, 3))));
    if (p < 1) requestAnimationFrame(step);
    else el.textContent = String(target);
  };
  requestAnimationFrame(step);
}

// ---------------------------------------------------------------- nav border on scroll
const nav = document.getElementById("nav");
const onScroll = () => nav?.classList.toggle("scrolled", window.scrollY > 8);
addEventListener("scroll", onScroll, { passive: true });
onScroll();
// the bar takes the hero's night colours while the hero is under it
const heroSec = document.querySelector(".hero");
if (nav && heroSec) {
  const navH = () => nav.getBoundingClientRect().height;
  const paintNav = () => nav.classList.toggle("over-hero", heroSec.getBoundingClientRect().bottom > navH());
  addEventListener("scroll", paintNav, { passive: true });
  addEventListener("resize", paintNav);
  paintNav();
}

// ---------------------------------------------------------------- reveal on view (one-shot)
const io = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.add("in");
      // sections with their own SVG motion (src/motion/*) handle their counts and sounds
      if (e.target.closest("[data-motion]")) {
        io.unobserve(e.target);
        continue;
      }
      e.target.querySelectorAll<HTMLElement>("[data-count]").forEach(countUp);
      if (e.target.querySelector(".struck") && !reduce) {
        setTimeout(() => sound.play("stroke", 0.35), 300);
      }
      io.unobserve(e.target);
    }
  },
  { rootMargin: "0px 0px -12% 0px", threshold: 0.12 },
);
document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

// ---------------------------------------------------------------- copy buttons
document.querySelectorAll<HTMLButtonElement>("[data-copy]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(btn.dataset.copy ?? "");
      btn.classList.add("done");
      track("command_copied", { command: btn.dataset.copy?.includes("demo") ? "demo" : "install" });
      sound.play("tick", 0.4);
      setTimeout(() => btn.classList.remove("done"), 1600);
    } catch {
      /* clipboard blocked: leave the text selectable */
    }
  });
});

// ---------------------------------------------------------------- tabs (WAI-ARIA pattern)
const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
function select(tab: HTMLButtonElement) {
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
    const panel = document.getElementById(t.getAttribute("aria-controls") ?? "");
    if (panel) panel.hidden = !on;
  }
}
tabs.forEach((t, i) => {
  t.addEventListener("click", () => {
    select(t);
    track("usage_tab", { tab: t.textContent?.trim() });
  });
  t.addEventListener("keydown", (e) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    const next = tabs[(i + d + tabs.length) % tabs.length];
    select(next);
    next.focus();
  });
});

// ---------------------------------------------------------------- sound toggle
const soundBtn = document.getElementById("sound");
const paint = (on: boolean) => {
  soundBtn?.setAttribute("aria-pressed", String(on));
  soundBtn?.setAttribute("title", `Sound effects (${on ? "on" : "off"})`);
};
paint(sound.on);
sound.onChange(paint);
soundBtn?.addEventListener("click", async () => {
  await sound.set(!sound.on);
  sound.play("tick", 0.5);
});
// a remembered "on" still needs a gesture before audio can start
if (sound.on) addEventListener("pointerdown", () => sound.set(true), { once: true });

// ---------------------------------------------------------------- hero: the night desk (src/scene/desk.ts)
const stage = document.getElementById("stage");
if (stage) {
  import("./scene/desk").then((m) => m.mountDesk(stage, reduce));
}
// "Four checks": one living drawing per check (src/scene/checks.ts)
if (document.querySelector("#how .sample[data-act]")) {
  import("./scene/checks").then((m) => m.mountChecks(reduce));
}
// the desk's edge above the footer: the lamp goes off at the end of the page (src/scene/edge.ts)
const foot = document.querySelector("body[data-page='home'] footer");
if (foot) import("./scene/edge").then((m) => m.mountEdge(foot, reduce));

// ---------------------------------------------------------------- analytics events (only sent if the visitor allowed it)
document.querySelectorAll<HTMLDetailsElement>(".faq details").forEach((d) =>
  d.addEventListener("toggle", () => {
    if (d.open) track("faq_opened", { question: d.querySelector("summary")?.textContent?.trim() });
  }),
);
document.querySelectorAll<HTMLAnchorElement>('a[href="#audit"], a[href^="mailto:"], a[href*="github.com"]').forEach((a) =>
  a.addEventListener("click", () => track("cta_clicked", { label: a.textContent?.trim() || a.getAttribute("aria-label") || "", href: a.href })),
);
{
  const marks = [25, 50, 75, 100];
  const seen = new Set<number>();
  const onDepth = () => {
    const h = document.documentElement.scrollHeight - innerHeight;
    const pct = h > 0 ? (scrollY / h) * 100 : 100;
    for (const m of marks) if (pct >= m - 1 && !seen.has(m)) {
      seen.add(m);
      track("scroll_depth", { percent: m });
    }
  };
  addEventListener("scroll", onDepth, { passive: true });
}
document.querySelectorAll("section[id]").forEach((sec) => {
  const o = new IntersectionObserver(
    ([e]) => {
      if (!e.isIntersecting) return;
      o.disconnect();
      track("section_viewed", { section: sec.id });
    },
    { threshold: 0.4 },
  );
  o.observe(sec);
});
