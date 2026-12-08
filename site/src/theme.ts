// Colour theme: Paper (light) and Ink (dark).
// The inline script in each page's <head> already set <html data-theme> before first paint
// (?theme=paper|ink, then localStorage "cassandra-theme", then prefers-color-scheme).
// This module wires the nav toggle, keeps <meta name="theme-color"> in step, and follows the
// OS setting live until the visitor picks a theme themselves.

export type Theme = "paper" | "ink";

const KEY = "cassandra-theme";
const META: Record<Theme, string> = { paper: "#fafaf8", ink: "#0b1019" };
const NAME: Record<Theme, string> = { paper: "light", ink: "dark" };

const root = document.documentElement;
const dark = matchMedia("(prefers-color-scheme: dark)");

function saved(): Theme | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === "paper" || v === "ink" ? v : null;
  } catch {
    return null;
  }
}

export function currentTheme(): Theme {
  return root.dataset.theme === "ink" ? "ink" : "paper";
}

function paintToggle(btn: HTMLElement | null, t: Theme) {
  if (!btn) return;
  const next: Theme = t === "ink" ? "paper" : "ink";
  const label = `Switch to ${NAME[next]} theme`;
  btn.setAttribute("aria-label", label);
  btn.setAttribute("title", label);
}

export function applyTheme(t: Theme, persist = false) {
  root.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", META[t]);
  paintToggle(document.getElementById("theme"), t);
  if (persist) {
    try {
      localStorage.setItem(KEY, t);
    } catch {
      /* storage blocked: the choice lasts for this page only */
    }
  }
  document.dispatchEvent(new CustomEvent("themechange", { detail: { theme: t } }));
}

export function initTheme() {
  const forced = new URLSearchParams(location.search).get("theme");
  const t: Theme =
    forced === "paper" || forced === "ink" ? forced : saved() ?? (dark.matches ? "ink" : "paper");
  if (root.dataset.theme !== t) root.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", META[t]);

  const btn = document.getElementById("theme");
  paintToggle(btn, t);
  btn?.addEventListener("click", () => applyTheme(currentTheme() === "ink" ? "paper" : "ink", true));

  // follow the OS until the visitor has chosen (a forced ?theme= wins for this load)
  dark.addEventListener("change", (e) => {
    if (saved() || forced === "paper" || forced === "ink") return;
    applyTheme(e.matches ? "ink" : "paper");
  });
}
