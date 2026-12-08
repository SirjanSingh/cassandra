// The desk's edge, just above the footer: the end of the shift. The day's flagged slips sit
// in their tray, the loupe and pen are put down, and when you reach it the lamp clicks off.
// Tap it to switch the lamp back on (and off again). Decorative: aria-hidden.
// Reduced motion: the lamp stays on, nothing moves.
import "./desk.css";
import "./edge.css";
import { sound } from "../sound";

const NS = "http://www.w3.org/2000/svg";

export function mountEdge(before: Element, reduce: boolean) {
  const band = document.createElement("div");
  band.className = "edge";
  band.setAttribute("aria-hidden", "true");
  band.innerHTML = `
  <svg class="dk" viewBox="0 0 1200 170" preserveAspectRatio="xMaxYMid slice" xmlns="${NS}">
    <defs>
      <radialGradient id="edge-pool" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#ffd59a" stop-opacity="0.3"/>
        <stop offset="0.5" stop-color="#f6b866" stop-opacity="0.1"/>
        <stop offset="1" stop-color="#f6b866" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="edge-shade" cx="0.42" cy="0.62" r="0.62">
        <stop offset="0" stop-color="#fff1d2"/>
        <stop offset="0.28" stop-color="#ffcf86"/>
        <stop offset="0.36" stop-color="#3a4359"/>
        <stop offset="1" stop-color="#1a2131"/>
      </radialGradient>
      <radialGradient id="edge-coffee" cx="0.45" cy="0.4" r="0.6">
        <stop offset="0" stop-color="#4a3122"/><stop offset="1" stop-color="#22150e"/>
      </radialGradient>
    </defs>
    <rect width="1200" height="170" class="dk-wood"/>
    <g class="dk-grain">
      <path d="M-10 30 C 300 24, 700 38, 1210 28"/><path d="M-10 78 C 300 70, 700 86, 1210 74"/>
      <path d="M-10 126 C 300 120, 700 132, 1210 122"/>
    </g>
    <ellipse class="edge-pool" cx="860" cy="86" rx="420" ry="190" fill="url(#edge-pool)"/>

    <!-- the mug, cold now -->
    <g transform="translate(250 92)">
      <circle r="30" class="dk-mug-rim"/><circle r="24" fill="url(#edge-coffee)"/>
      <path d="M27 -7 q23 0 23 14 q0 14 -23 14" class="dk-mug-handle"/>
    </g>

    <!-- the day's flagged slips, in their tray -->
    <g transform="translate(560 30)">
      <rect width="170" height="112" rx="10" class="dk-tray-rim" style="stroke:#5a2a26"/>
      <rect x="9" y="9" width="152" height="80" rx="5" class="dk-tray-bed"/>
      <g transform="rotate(-4 85 48)"><rect x="24" y="26" width="120" height="44" rx="2" class="dk-pile-sheet"/></g>
      <g transform="rotate(3 85 48)"><rect x="26" y="22" width="120" height="44" rx="2" class="dk-pile-sheet"/><rect x="104" y="48" width="34" height="11" rx="2" class="dk-pile-stamp" transform="rotate(-9 121 53)"/></g>
      <g transform="rotate(-1 85 48)"><rect x="24" y="18" width="120" height="44" rx="2" class="dk-pile-sheet"/><rect x="102" y="44" width="34" height="11" rx="2" class="dk-pile-stamp" transform="rotate(-9 119 49)"/></g>
      <text x="85" y="104" text-anchor="middle" class="dk-tray-label" style="fill:#ff7a60">flagged</text>
    </g>

    <!-- loupe and pen, put down -->
    <g transform="translate(420 70)">
      <rect x="34" y="-7" width="64" height="14" rx="7" class="dk-loupe-handle" transform="rotate(45)"/>
      <circle r="40" class="dk-loupe-glass"/><circle r="40" class="dk-loupe-rim"/>
    </g>
    <g transform="translate(800 120) rotate(-12)">
      <path d="M0 0 L12 -5 L12 5 Z" class="dk-pen-nib"/>
      <rect x="12" y="-6.5" width="104" height="13" rx="6.5" class="dk-pen-body"/>
      <rect x="70" y="-6.5" width="46" height="13" rx="6.5" class="dk-pen-cap"/>
    </g>

    <!-- the lamp -->
    <g class="edge-lamp">
      <circle cx="1010" cy="64" r="76" fill="url(#edge-shade)" class="edge-shade"/>
      <circle cx="1010" cy="64" r="76" class="dk-lamp-rim"/>
    </g>
    <rect width="1200" height="170" class="edge-dark"/>
  </svg>`;
  before.parentElement?.insertBefore(band, before);
  if (reduce) return;

  const dark = band.querySelector<SVGRectElement>(".edge-dark")!;
  let on = true;
  let busy = false;
  const flick = async (toOn: boolean) => {
    busy = true;
    const frames = toOn
      ? [{ opacity: 0.82 }, { opacity: 0.3, offset: 0.35 }, { opacity: 0.7, offset: 0.5 }, { opacity: 0 }]
      : [{ opacity: 0 }, { opacity: 0.5, offset: 0.3 }, { opacity: 0.1, offset: 0.45 }, { opacity: 0.82 }];
    sound.play("tick", 0.5);
    await dark.animate(frames, { duration: toOn ? 700 : 520, easing: "linear", fill: "forwards" }).finished;
    on = toOn;
    band.classList.toggle("edge-off", !on);
    busy = false;
  };

  // the lamp goes off once, the first time the edge is properly in view
  const io = new IntersectionObserver(
    ([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      setTimeout(() => on && !busy && flick(false), 1100);
    },
    { threshold: 0.7 },
  );
  io.observe(band);
  band.addEventListener("click", () => !busy && flick(!on));
}
