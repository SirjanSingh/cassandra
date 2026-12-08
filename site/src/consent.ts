// Cookie consent + product analytics (PostHog).
//
// Nothing is loaded and no cookie is set until the visitor presses "Allow". The choice is kept
// in localStorage ("cassandra-consent": "granted" | "denied") and can be changed any time from
// the "Cookie settings" button in the footer.
//
// Analytics is off until a PostHog project key is configured at build time:
//   VITE_POSTHOG_KEY=phc_...   (required)
//   VITE_POSTHOG_HOST=https://eu.i.posthog.com   (optional, default US cloud)
// Without a key the banner is not shown on production builds (there would be nothing to
// consent to); the dev server still shows it so the design can be checked.

type Props = Record<string, string | number | boolean | undefined>;
type PH = { capture: (e: string, p?: Props) => void; opt_out_capturing: () => void; opt_in_capturing: () => void };

const KEY = "cassandra-consent";
const PH_KEY = import.meta.env.VITE_POSTHOG_KEY as string | undefined;
const PH_HOST = (import.meta.env.VITE_POSTHOG_HOST as string | undefined) || "https://us.i.posthog.com";

let ph: PH | null = null;
const queue: [string, Props | undefined][] = [];

function stored(): "granted" | "denied" | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === "granted" || v === "denied" ? v : null;
  } catch {
    return null;
  }
}
function save(v: "granted" | "denied") {
  try {
    localStorage.setItem(KEY, v);
  } catch {
    /* private mode: the choice lasts for this page only */
  }
}

/** Record a product event. A no-op unless the visitor allowed analytics. */
export function track(event: string, props?: Props) {
  if (stored() !== "granted" || !PH_KEY) return;
  if (ph) ph.capture(event, props);
  else queue.push([event, props]);
}

async function start() {
  if (!PH_KEY || ph) return;
  const { default: posthog } = await import("posthog-js");
  posthog.init(PH_KEY, {
    api_host: PH_HOST,
    person_profiles: "identified_only",
    capture_pageview: true,
    capture_pageleave: true,
    autocapture: true,
    persistence: "localStorage+cookie",
    respect_dnt: true,
  });
  ph = posthog as unknown as PH;
  for (const [e, p] of queue.splice(0)) ph.capture(e, p);
}

function stop() {
  ph?.opt_out_capturing();
  // drop anything PostHog already stored
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith("ph_")) localStorage.removeItem(k);
  } catch {
    /* ignore */
  }
  for (const c of document.cookie.split(";")) {
    const name = c.split("=")[0].trim();
    if (name.startsWith("ph_")) document.cookie = `${name}=; Max-Age=0; path=/`;
  }
}

let banner: HTMLElement | null = null;

function openBanner() {
  if (banner) {
    banner.querySelector<HTMLButtonElement>("button")?.focus();
    return;
  }
  banner = document.createElement("section");
  banner.className = "consent";
  banner.setAttribute("role", "dialog");
  banner.setAttribute("aria-label", "Cookies on this site");
  banner.innerHTML = `
    <svg class="consent-ic" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M16 4a12 12 0 1 0 12 12 4 4 0 0 1-4.6-4.1A4 4 0 0 1 19 7.6 4 4 0 0 1 16 4Z" />
      <circle cx="11" cy="14" r="1.6" /><circle cx="15" cy="21" r="1.6" /><circle cx="21.5" cy="19" r="1.3" />
    </svg>
    <div class="consent-body">
      <p class="consent-h">A few cookies?</p>
      <p>We'd like to count visits and see which parts of this page people use, so we can make it better. No ads, nothing sold. <a class="link" href="/data.html#site">What we collect</a></p>
      <div class="consent-btns">
        <button type="button" class="btn btn-ink btn-sm" data-c="granted">Allow</button>
        <button type="button" class="btn btn-line btn-sm" data-c="denied">No thanks</button>
      </div>
    </div>`;
  banner.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-c]");
    if (!b) return;
    const v = b.dataset.c as "granted" | "denied";
    save(v);
    if (v === "granted") start();
    else stop();
    close();
  });
  document.body.append(banner);
  requestAnimationFrame(() => banner?.classList.add("in"));
}

function close() {
  const b = banner;
  banner = null;
  if (!b) return;
  b.classList.remove("in");
  setTimeout(() => b.remove(), 400);
}

export function initConsent() {
  const offerable = !!PH_KEY || import.meta.env.DEV;
  document.querySelectorAll<HTMLButtonElement>("[data-cookie-settings]").forEach((btn) => {
    if (!offerable) {
      btn.hidden = true;
      return;
    }
    btn.addEventListener("click", openBanner);
  });
  if (!offerable) return;
  const v = stored();
  if (v === "granted") start();
  else if (v === null) setTimeout(openBanner, 1400); // after the hero has settled, not over it
}
