// Mobile menu: at 980 px and below the nav links leave the bar and live in a panel that the
// menu button opens (disclosure pattern). Escape closes it and returns focus to the button;
// following a link, clicking outside, or widening past the breakpoint also closes it.

const WIDE = matchMedia("(min-width: 981px)");

export function initNav() {
  const btn = document.getElementById("menu-btn");
  const panel = document.getElementById("nav-panel");
  const header = document.getElementById("nav");
  if (!btn || !panel || !header) return;

  const isOpen = () => btn.getAttribute("aria-expanded") === "true";
  const set = (open: boolean, returnFocus = false) => {
    btn.setAttribute("aria-expanded", String(open));
    btn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    btn.setAttribute("title", open ? "Close menu" : "Menu");
    panel.hidden = !open;
    if (open) panel.querySelector<HTMLElement>("a")?.focus();
    else if (returnFocus) btn.focus();
  };

  btn.addEventListener("click", () => set(!isOpen()));
  panel.addEventListener("click", (e) => {
    if ((e.target as Element).closest("a")) set(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isOpen()) {
      e.preventDefault();
      set(false, true);
    }
  });
  document.addEventListener("click", (e) => {
    if (isOpen() && !header.contains(e.target as Node)) set(false);
  });
  // focus leaving the header (Tab past the last link) closes the panel
  header.addEventListener("focusout", (e) => {
    const to = e.relatedTarget as Node | null;
    if (isOpen() && to && !header.contains(to)) set(false);
  });
  WIDE.addEventListener("change", (e) => {
    if (e.matches && isOpen()) set(false);
  });
}
