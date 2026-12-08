// The desk's edge, just above the footer: the end of the shift. The day's flagged slips sit in
// their wire tray, the loupe and the uncapped pen are put down, the mug has gone cold, and the
// lamp is still on. When the band is properly in view the lamp clicks off, once; the window's
// cold light stays on the desk. Tap the band to switch the lamp back on (and off again).
// Decorative: aria-hidden. Reduced motion: the lamp stays on and nothing moves.
//
// The lamp sits at the right and the svg is sliced from the right (xMaxYMid), so on a phone the
// band shows the tray, the pen, the mug and the lamp; the loupe and the window light are extras
// for wider screens.
import "./desk.css";
import "./edge.css";
import { sound } from "../sound";

const NS = "http://www.w3.org/2000/svg";

/** A paper clip, top-down, about 26 by 8. */
const CLIP = "M3 1.5 H22.5 A3.2 3.2 0 0 1 22.5 7.9 H5 A2.1 2.1 0 0 1 5 3.7 H19.5";

function clip(x: number, y: number, rot: number) {
  return `<g transform="translate(${x} ${y}) rotate(${rot})">
    <path d="${CLIP}" class="edge-clip-sh" transform="translate(-3 3)"/>
    <path d="${CLIP}" class="edge-clip"/>
  </g>`;
}

/** A slip in the tray: paper, one line of the day's text, and its red mark. */
function slip(x: number, y: number, rot: number, text: string, mark: string) {
  return `<g transform="translate(${x} ${y}) rotate(${rot})">
    <rect x="-2" y="3" width="164" height="40" rx="1.5" class="edge-sheet-sh"/>
    <rect width="164" height="40" rx="1.5" fill="url(#edge-paper)"/>
    <path d="M1 0.6 H163" stroke="#fff" stroke-width="0.8" opacity="0.7"/>
    <text x="12" y="25" class="edge-said">${text}</text>
    ${mark}
  </g>`;
}

export function mountEdge(before: Element, reduce: boolean) {
  const band = document.createElement("div");
  band.className = "edge";
  band.setAttribute("aria-hidden", "true");
  band.innerHTML = `
  <svg class="dk edge-svg" viewBox="0 0 1200 200" preserveAspectRatio="xMaxYMid slice" xmlns="${NS}">
    <defs>
      <radialGradient id="edge-wood" cx="0.88" cy="0.5" r="0.95">
        <stop offset="0" stop-color="#2d2a2c"/>
        <stop offset="0.18" stop-color="#202333"/>
        <stop offset="0.5" stop-color="#131a2a"/>
        <stop offset="1" stop-color="#0a0e18"/>
      </radialGradient>
      <filter id="edge-noise" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.005 0.3" numOctaves="2" seed="4"/>
        <feColorMatrix values="0 0 0 0 0.72  0 0 0 0 0.76  0 0 0 0 0.9  1.6 0 0 0 -0.78"/>
      </filter>
      <filter id="edge-blur" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="3.2"/>
      </filter>
      <filter id="edge-soft" x="-10%" y="-10%" width="120%" height="120%">
        <feGaussianBlur stdDeviation="2.4"/>
      </filter>
      <radialGradient id="edge-pool" cx="0.88" cy="0.5" r="0.62">
        <stop offset="0" stop-color="#ffcf86" stop-opacity="0.34"/>
        <stop offset="0.3" stop-color="#ffbf70" stop-opacity="0.12"/>
        <stop offset="1" stop-color="#ffbf70" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="edge-fall" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#03050b" stop-opacity="0.5"/>
        <stop offset="0.55" stop-color="#03050b" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="edge-spill" cx="1058" cy="100" r="150" gradientUnits="userSpaceOnUse">
        <stop offset="0.5" stop-color="#ffd59a" stop-opacity="0"/>
        <stop offset="0.53" stop-color="#ffd59a" stop-opacity="0.42"/>
        <stop offset="0.7" stop-color="#ffcf86" stop-opacity="0.12"/>
        <stop offset="1" stop-color="#ffcf86" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="edge-window" x1="0" y1="0" x2="0.4" y2="1">
        <stop offset="0" stop-color="#b9cbff" stop-opacity="0.14"/>
        <stop offset="1" stop-color="#b9cbff" stop-opacity="0.025"/>
      </linearGradient>
      <radialGradient id="edge-shade" cx="0.4" cy="0.36" r="0.75">
        <stop offset="0" stop-color="#3c465f"/>
        <stop offset="0.55" stop-color="#222a3e"/>
        <stop offset="1" stop-color="#141a29"/>
      </radialGradient>
      <radialGradient id="edge-bulb">
        <stop offset="0" stop-color="#fffbf2"/>
        <stop offset="0.45" stop-color="#ffe2a8"/>
        <stop offset="1" stop-color="#ffb860"/>
      </radialGradient>
      <radialGradient id="edge-bulbhalo">
        <stop offset="0.55" stop-color="#ffd59a" stop-opacity="0.5"/>
        <stop offset="1" stop-color="#ffd59a" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="edge-ember">
        <stop offset="0" stop-color="#ff9a4a" stop-opacity="0.9"/>
        <stop offset="1" stop-color="#ff5a3c" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="edge-paper" x1="1" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fffaf0"/><stop offset="0.55" stop-color="#f3eee3"/><stop offset="1" stop-color="#ddd3bf"/>
      </linearGradient>
      <linearGradient id="edge-metal" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#f1f3f7"/><stop offset="0.42" stop-color="#a4adbc"/>
        <stop offset="0.58" stop-color="#6a7386"/><stop offset="1" stop-color="#c9cfd9"/>
      </linearGradient>
      <linearGradient id="edge-handle" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#6b4a30"/><stop offset="0.45" stop-color="#3e2a1b"/><stop offset="1" stop-color="#1e140d"/>
      </linearGradient>
      <linearGradient id="edge-pen" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ff8466"/><stop offset="0.38" stop-color="#d93a22"/><stop offset="1" stop-color="#7c1d10"/>
      </linearGradient>
      <radialGradient id="edge-ceramic" cx="0.38" cy="0.32" r="0.8">
        <stop offset="0" stop-color="#fbf7ee"/><stop offset="0.7" stop-color="#e4dccd"/><stop offset="1" stop-color="#b9b0a0"/>
      </radialGradient>
      <radialGradient id="edge-coffee" cx="0.42" cy="0.38" r="0.7">
        <stop offset="0" stop-color="#3e2a1c"/><stop offset="1" stop-color="#170f09"/>
      </radialGradient>
      <radialGradient id="edge-glass" cx="0.34" cy="0.3" r="0.8">
        <stop offset="0" stop-color="#fff6e2" stop-opacity="0.16"/>
        <stop offset="1" stop-color="#ffe6b8" stop-opacity="0.03"/>
      </radialGradient>
    </defs>

    <!-- the desk: lit wood, grain, two plank seams -->
    <rect width="1200" height="200" fill="url(#edge-wood)"/>
    <rect width="1200" height="200" filter="url(#edge-noise)" opacity="0.07"/>
    <g class="edge-grain">
      <path d="M-10 34 C 300 28, 700 42, 1210 31"/><path d="M-10 78 C 260 72, 640 90, 1210 76"/>
      <path d="M-10 118 C 330 110, 760 126, 1210 114"/><path d="M-10 158 C 280 152, 700 166, 1210 156"/>
      <path d="M-10 186 C 300 182, 720 192, 1210 184"/>
      <ellipse cx="520" cy="138" rx="16" ry="4" fill="none"/><ellipse cx="521" cy="138" rx="7" ry="1.8" fill="#070a12" stroke="none" opacity="0.5"/>
    </g>
    <path d="M0 60 H1200" class="edge-seam"/><path d="M0 61.4 H1200" class="edge-seam-hi"/>
    <path d="M0 142 H1200" class="edge-seam"/><path d="M0 143.4 H1200" class="edge-seam-hi"/>

    <!-- cold light from a window, off to the left -->
    <g class="edge-window" fill="url(#edge-window)" filter="url(#edge-soft)">
      <path d="M70 22 L180 22 L152 94 L38 94 Z"/><path d="M190 22 L300 22 L272 94 L162 94 Z"/>
      <path d="M34 102 L148 102 L118 178 L2 178 Z"/><path d="M158 102 L268 102 L238 178 L128 178 Z"/>
      <path d="M560 -6 L700 -6 L780 206 L610 206 Z" opacity="0.6"/>
    </g>

    <!-- what the lamp does: its warm pool, the ring of light under the shade, the shadows -->
    <g class="edge-lit">
      <rect width="1200" height="200" fill="url(#edge-pool)" class="edge-breathe"/>
      <circle cx="1058" cy="100" r="150" fill="url(#edge-spill)"/>
      <g filter="url(#edge-blur)" fill="#02040a">
        <circle cx="430" cy="102" r="44" fill="none" stroke="#02040a" stroke-width="9" opacity="0.5"/>
        <rect x="470" y="96" width="62" height="14" rx="7" transform="rotate(45 462 102)" opacity="0.45"/>
        <rect x="597" y="42" width="168" height="116" rx="8" opacity="0.5"/>
        <circle cx="883" cy="78" r="34" opacity="0.55"/>
        <path d="M858 66 C 836 64, 832 92, 858 90" fill="none" stroke="#02040a" stroke-width="9" opacity="0.45"/>
        <path d="M822 160 L940 112" stroke="#02040a" stroke-width="10" stroke-linecap="round" opacity="0.4"/>
        <rect x="954" y="140" width="40" height="11" rx="5.5" transform="rotate(28 974 145)" opacity="0.4"/>
      </g>
    </g>

    <!-- a coffee ring where the mug stood earlier, and paper clips -->
    <g class="edge-ring">
      <circle cx="300" cy="128" r="27" stroke-width="2.4" opacity="0.34"/>
      <path d="M276 116 A27 27 0 0 1 318 106" stroke-width="1.2" opacity="0.55"/>
      <circle cx="301" cy="129" r="23.5" stroke-width="0.8" opacity="0.18"/>
    </g>
    ${clip(120, 150, 18)}${clip(206, 58, -34)}${clip(556, 156, 72)}${clip(790, 46, -8)}${clip(1004, 160, 12)}

    <!-- the loupe, put down -->
    <g transform="translate(436 96)">
      <g transform="rotate(45)">
        <rect x="44" y="-7" width="60" height="14" rx="7" fill="url(#edge-handle)"/>
        <path d="M49 -3.6 H100" stroke="#d29a68" stroke-width="1" stroke-linecap="round" opacity="0.4"/>
        <rect x="36" y="-6" width="11" height="12" rx="1.5" fill="url(#edge-metal)"/>
      </g>
      <clipPath id="edge-lens"><circle r="36"/></clipPath>
      <g clip-path="url(#edge-lens)" fill="none" stroke="#323d5c" stroke-width="2.2">
        <path d="M-50 -18 C -20 -22, 10 -14, 50 -20" opacity="0.7"/><path d="M-50 22 C -10 16, 20 28, 50 20" opacity="0.6"/>
        <ellipse cx="25" cy="34" rx="24" ry="7" opacity="0.5"/>
      </g>
      <circle r="38" fill="url(#edge-glass)"/>
      <circle r="38" fill="none" stroke="#05070c" stroke-width="7" opacity="0.5"/>
      <circle r="38" fill="none" stroke="url(#edge-metal)" stroke-width="4.5"/>
      <path d="M-30.8 -14.4 A34 34 0 0 1 -14.4 -30.8" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity="0.55"/>
    </g>

    <!-- the day's flagged slips, in their wire tray -->
    <g transform="translate(604 36) scale(0.8)">
      <rect width="200" height="140" rx="6" fill="#0b101b"/>
      <rect x="14" y="16" width="176" height="116" fill="#0d1320"/>
      <g class="edge-wires">
        <path d="M0 0 L14 16 M200 0 L190 16 M0 140 L14 132 M200 140 L190 132"/>
        <path d="M25 0 L36 16 M50 0 L58 16 M75 0 L80 16 M100 0 L102 16 M125 0 L124 16 M150 0 L146 16 M175 0 L168 16"/>
        <path d="M0 28 L14 40 M0 56 L14 64 M0 84 L14 88 M0 112 L14 112"/>
        <path d="M200 28 L190 40 M200 56 L190 64 M200 84 L190 88 M200 112 L190 112"/>
        <rect x="7" y="8" width="188" height="128" rx="3"/>
      </g>
      ${slip(22, 84, 3.5, "“Arrives Monday.”", `<path d="M127 29 L131.5 21 L136 29" class="edge-ink"/>`)}
      ${slip(16, 52, -4, "“Visas cost €80.”", `<ellipse cx="111" cy="20.5" rx="21" ry="12" class="edge-ink" transform="rotate(-4 111 20.5)"/>`)}
      ${slip(22, 18, 1.5, "“Done, it's cancelled.”", `<path d="M76 21 C 96 18.5, 118 23, 142 19.5" class="edge-ink"/>`)}
      <rect width="200" height="140" rx="6" fill="none" stroke="#05070d" stroke-width="5" opacity="0.6"/>
      <rect width="200" height="140" rx="6" fill="none" stroke="url(#edge-metal)" stroke-width="3"/>
      <path d="M6 -0.6 H194 Q200.6 -0.6 200.6 6 V134" fill="none" stroke="#ffe6bd" stroke-width="1" opacity="0.55"/>
      <g transform="translate(104 141) rotate(-2)">
        <rect x="-30" y="-8" width="60" height="18" rx="1.5" fill="url(#edge-paper)"/>
        <rect x="-5" y="-11" width="10" height="7" rx="1.2" fill="url(#edge-metal)"/>
        <text x="0" y="6.5" text-anchor="middle" class="edge-tag">flagged</text>
      </g>
    </g>

    <!-- the mug, gone cold: no steam, a tide mark round the coffee -->
    <g transform="translate(893 70)">
      <path d="M-28 -12 C -50 -14, -54 14, -28 12" fill="none" stroke="#b9b0a0" stroke-width="9" stroke-linecap="round"/>
      <path d="M-28 -12 C -50 -14, -54 14, -28 12" fill="none" stroke="url(#edge-ceramic)" stroke-width="6.5" stroke-linecap="round"/>
      <circle r="32" fill="url(#edge-ceramic)"/>
      <circle r="26.5" fill="#cfc6b5"/>
      <circle r="25" fill="url(#edge-coffee)"/>
      <circle r="22.5" fill="none" stroke="#5a3d26" stroke-width="1" opacity="0.7"/>
      <ellipse cx="-7" cy="-9" rx="7" ry="3" fill="#fff" opacity="0.06" transform="rotate(-30 -7 -9)"/>
    </g>

    <!-- the pen, uncapped, and its cap -->
    <g transform="translate(826 162) rotate(-22)">
      <path d="M0 0 L12 -3.6 L12 3.6 Z" fill="url(#edge-metal)"/>
      <rect x="11" y="-4.6" width="18" height="9.2" rx="2.5" fill="#1b202c"/>
      <rect x="28" y="-5.6" width="96" height="11.2" rx="5.6" fill="url(#edge-pen)"/>
      <path d="M33 -2.8 H118" stroke="#ffd0c2" stroke-width="1.2" stroke-linecap="round" opacity="0.5"/>
    </g>
    <g transform="translate(958 146) rotate(28)">
      <rect width="40" height="12" rx="6" fill="url(#edge-pen)"/>
      <rect x="6" y="-2.4" width="26" height="3" rx="1.5" fill="url(#edge-metal)"/>
      <circle cx="40" cy="6" r="3.2" fill="#7c1d10"/>
    </g>

    <!-- the lamp, seen from above: its base and sprung arm run off the right edge; light
         leaks from the vents round the cap of the shade -->
    <g>
      <circle cx="1214" cy="34" r="44" fill="url(#edge-shade)"/>
      <circle cx="1214" cy="34" r="44" fill="none" stroke="#56627f" stroke-width="2"/>
      <circle cx="1214" cy="34" r="30" fill="none" stroke="#0b0f19" stroke-width="1" opacity="0.6"/>
      <path d="M1108 82 L1152 52 L1206 36" fill="none" stroke="#070a12" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" opacity="0.6"/>
      <path d="M1108 82 L1152 52 L1206 36" fill="none" stroke="url(#edge-metal)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M1116 72 l4 4 l4 -7 l4 4 l4 -7 l4 4 l4 -7 l4 4" fill="none" stroke="#8b95a8" stroke-width="1.1" stroke-linejoin="round"/>
      <circle cx="1152" cy="52" r="6.5" fill="url(#edge-metal)"/>
      <circle cx="1152" cy="52" r="2.2" fill="#2a3245"/>
    </g>
    <g transform="translate(1058 100)">
      <circle r="76" fill="url(#edge-shade)"/>
      <circle r="76" fill="none" stroke="#5a6684" stroke-width="2.2"/>
      <circle r="71" fill="none" stroke="#0b0f19" stroke-width="1" opacity="0.5"/>
      <path d="M-52 -40 A66 66 0 0 1 -6 -66" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity="0.1"/>
      <circle r="17" fill="#161c2a"/>
      <g class="edge-bulb">
        <circle r="30" fill="url(#edge-bulbhalo)"/>
        <g fill="none" stroke="#ffe2a8" stroke-width="2.4" stroke-linecap="round">
          <path d="M-14.7 -8.5 A17 17 0 0 1 -8.5 -14.7"/><path d="M8.5 -14.7 A17 17 0 0 1 14.7 -8.5"/>
          <path d="M14.7 8.5 A17 17 0 0 1 8.5 14.7"/><path d="M-8.5 14.7 A17 17 0 0 1 -14.7 8.5"/>
          <path d="M-3 -17 A17 17 0 0 1 3 -17"/><path d="M17 -3 A17 17 0 0 1 17 3"/>
          <path d="M3 17 A17 17 0 0 1 -3 17"/><path d="M-17 3 A17 17 0 0 1 -17 -3"/>
        </g>
      </g>
      <circle class="edge-ember" r="18" fill="url(#edge-ember)" opacity="0"/>
      <circle r="11" fill="url(#edge-metal)"/>
      <circle r="11" fill="none" stroke="#0b0f19" stroke-width="0.8" opacity="0.6"/>
      <circle cx="-3" cy="-3" r="3" fill="#fff" opacity="0.35"/>
    </g>

    <rect width="1200" height="200" fill="url(#edge-fall)" pointer-events="none"/>
    <rect width="1200" height="200" class="edge-dark"/>
    <!-- the window's light is still there with the lamp off -->
    <g class="edge-window edge-window-top" fill="url(#edge-window)" filter="url(#edge-soft)">
      <path d="M70 22 L180 22 L152 94 L38 94 Z"/><path d="M190 22 L300 22 L272 94 L162 94 Z"/>
      <path d="M34 102 L148 102 L118 178 L2 178 Z"/><path d="M158 102 L268 102 L238 178 L128 178 Z"/>
      <path d="M560 -6 L700 -6 L780 206 L610 206 Z" opacity="0.6"/>
    </g>
  </svg>`;
  before.parentElement?.insertBefore(band, before);
  if (reduce) return;

  const dark = band.querySelector<SVGRectElement>(".edge-dark")!;
  const lit = [...band.querySelectorAll<SVGGElement>(".edge-lit, .edge-bulb")];
  const ember = band.querySelector<SVGCircleElement>(".edge-ember")!;
  let on = true;
  let busy = false;
  const DARK = 0.58;
  const flick = async (toOn: boolean) => {
    busy = true;
    // a real switch: the filament catches (or dies) with a stutter, not a fade
    const d = toOn ? [DARK, 0.32, 0.62, 0.12, 0] : [0, 0.45, 0.08, 0.6, DARK];
    const offs = toOn ? [0, 0.25, 0.4, 0.62, 1] : [0, 0.18, 0.3, 0.5, 1];
    const opts: KeyframeAnimationOptions = { duration: toOn ? 640 : 520, easing: "linear", fill: "forwards" };
    sound.play("tick", 0.5);
    lit.forEach((g) => g.animate(d.map((v, i) => ({ opacity: 1 - v / DARK, offset: offs[i] })), opts));
    if (!toOn) ember.animate([{ opacity: 0 }, { opacity: 0.9, offset: 0.3 }, { opacity: 0 }], { duration: 2200, easing: "ease-out" });
    await dark.animate(d.map((v, i) => ({ opacity: v, offset: offs[i] })), opts).finished;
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
  // the lamp's breathing rests while the band is off screen
  new IntersectionObserver(([e]) => band.classList.toggle("edge-rest", !e.isIntersecting)).observe(band);
  band.addEventListener("click", () => !busy && flick(!on));
}
