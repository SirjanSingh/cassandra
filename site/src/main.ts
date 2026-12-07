import "@fontsource-variable/schibsted-grotesk";
import "@fontsource-variable/jetbrains-mono";
import "./styles.css";
import { sound } from "./sound";

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------------------------------------------------------------- colour theme preview (?theme=night|blue)
const theme = new URLSearchParams(location.search).get("theme");
if (theme === "night" || theme === "blue") document.documentElement.dataset.theme = theme;

// ---------------------------------------------------------------- hero headline: wrap words for the rise-in
document.querySelectorAll<HTMLElement>(".intro").forEach((el) => {
  if (reduce) return;
  const words = (el.textContent ?? "").trim().split(/\s+/);
  el.setAttribute("aria-label", words.join(" "));
  el.innerHTML = words
    .map((w, i) => `<span class="w" aria-hidden="true" style="--i:${i}">${w}</span>`)
    .join(" ");
});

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

// ---------------------------------------------------------------- reveal on view (one-shot)
const io = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.add("in");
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
  t.addEventListener("click", () => select(t));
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

// ---------------------------------------------------------------- 3D hero (code-split)
const stage = document.getElementById("stage");
if (stage) {
  import("./hero3d").then((m) => m.mountHero(stage, reduce));
}
