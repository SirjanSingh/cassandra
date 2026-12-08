// Hero scene: a loupe reads a bot's answer, checks the order data, and strikes the wrong word.
//
// The loupe is the Blender model (site/blender/loupe.py -> public/models/loupe.glb, meshopt
// compressed). If that fails to load, a procedural loupe built from the same (radius, height)
// profile stands in. Either way the lens is a custom shader that magnifies the sheet's own
// texture, so what you see through the glass is the paper underneath, enlarged.

import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { sound } from "./sound";
import "./hero3d.css";

// (radius, height) cross-section of bezel + barrel, revolved around the loupe's axis.
// Keep identical to PROFILE in site/blender/loupe.py.
export const PROFILE: [number, number][] = [
  [0.975, 0.075], [1.035, 0.085], [1.062, 0.062], [1.062, -0.018], [1.042, -0.036],
  [1.042, -0.205], [1.058, -0.222], [1.058, -0.26], [0.95, -0.26], [0.95, -0.045],
  [0.975, -0.03],
];

const SANS = '"Schibsted Grotesk Variable", system-ui, sans-serif';
const MONO = '"JetBrains Mono Variable", ui-monospace, monospace';

// ------------------------------------------------------------------ theme tokens
type Tokens = { ink: string; red: string; marker: string; sheet: string; dark: boolean };

function luminance(css: string, fallback: number): number {
  const c = new THREE.Color();
  try {
    c.setStyle(css);
  } catch {
    return fallback;
  }
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; // linear
}

function readTokens(): Tokens {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, d: string) => css.getPropertyValue(name).trim() || d;
  let sheet = v("--sheet", "#ffffff");
  // the paper stays light in every theme, whatever a theme sets
  if (luminance(sheet, 1) < 0.6) sheet = "#f4f4f0";
  const theme = document.documentElement.dataset.theme ?? "";
  const page = v("--page", "") || v("--paper", "#fafaf8");
  const dark = theme === "ink" || theme === "night" || luminance(page, 1) < 0.05;
  return {
    ink: v("--ink", "#0f1218"),
    red: v("--red", "#e5422b"),
    marker: v("--marker", "#e9f04a"),
    sheet,
    dark,
  };
}

// deterministic wobble, so the hand-drawn marks look the same on every frame
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------ the paper (2D canvas)
type Marks = { marker: number; strike: number; note: number; link: number };

class Sheet {
  readonly W = 2048;
  readonly H = 1400;
  readonly canvas = document.createElement("canvas");
  private g = this.canvas.getContext("2d")!;
  readonly sentence = "It ships Friday via FedEx.";
  readonly sx = 130;
  readonly sy = 600;
  fedex = { x: 0, w: 0 };
  ups = { x: 0, y: 0, w: 0 };
  tok: Tokens;
  // pen paths, built once from the text metrics
  private strokePts: { x: number; y: number; w: number }[] = [];
  private linkPts: { x: number; y: number }[] = [];
  private markerEdge: number[] = [];

  constructor(tok: Tokens) {
    this.tok = tok;
    this.canvas.width = this.W;
    this.canvas.height = this.H;
    this.measure();
  }

  private measure() {
    const { g } = this;
    g.font = `700 96px ${SANS}`;
    const pre = g.measureText("It ships Friday via ").width;
    this.fedex = { x: this.sx + pre, w: g.measureText("FedEx").width };
    g.font = `500 50px ${MONO}`;
    const px = this.sx + 60;
    const y1 = 820 + 220;
    const ux = px + g.measureText('{"carrier": ').width;
    this.ups = { x: ux, y: y1, w: g.measureText('"UPS"').width };

    // strike: a quick, slightly rising pen line, overshooting both ends, tapered
    const r = rng(7);
    const x0 = this.fedex.x - 18;
    const x1 = this.fedex.x + this.fedex.w + 22;
    const yb = this.sy - 30;
    const p1 = r() * 6;
    const p2 = r() * 6;
    const N = 72;
    this.strokePts = [];
    for (let i = 0; i <= N; i++) {
      const s = i / N;
      const y = yb + 7 - 14 * s // rises left to right
        + 2.6 * Math.sin(s * Math.PI * 2.1 + p1) + 1.4 * Math.sin(s * Math.PI * 5.3 + p2)
        - 9 * Math.pow(Math.max(0, s - 0.88) / 0.12, 2); // flick up as the pen lifts
      const w = 2 + 13 * Math.pow(Math.sin(Math.PI * Math.min(1, s * 1.08)), 0.55);
      this.strokePts.push({ x: x0 + (x1 - x0) * s, y, w });
    }

    // connector from the note down to the value in the data
    // it leaves the note, drops past the tool label and comes in to "UPS" from the right
    const sx0 = this.fedex.x + 40;
    const sy0 = this.sy + 120;
    const ex = this.ups.x + this.ups.w + 62;
    const ey = this.ups.y - 17;
    this.linkPts = [];
    for (let i = 0; i <= 64; i++) {
      const t = i / 64;
      const a = 1 - t;
      const x = a * a * a * sx0 + 3 * a * a * t * (sx0 + 20) + 3 * a * t * t * (ex + 300) + t * t * t * ex;
      const y = a * a * a * sy0 + 3 * a * a * t * (sy0 + 300) + 3 * a * t * t * (ey + 6) + t * t * t * ey;
      this.linkPts.push({ x, y: y + Math.sin(t * 7) * 2.5 });
    }

    // marker: ragged top and bottom edges
    const mr = rng(31);
    this.markerEdge = Array.from({ length: 24 }, () => mr() * 2 - 1);
  }

  draw(m: Marks) {
    const { g, W, H, tok } = this;
    g.clearRect(0, 0, W, H);
    g.fillStyle = tok.sheet;
    g.fillRect(0, 0, W, H);

    // header
    g.fillStyle = "#5b616b";
    g.font = `500 44px ${SANS}`;
    g.textBaseline = "alphabetic";
    g.fillText("Support chat · order A1", this.sx, 128);
    g.textAlign = "right";
    g.fillText("14:02", W - this.sx, 128);
    g.textAlign = "left";
    g.fillStyle = "rgba(15,18,24,0.10)";
    g.fillRect(this.sx, 168, W - this.sx * 2, 3);

    // customer bubble (right)
    g.font = `500 50px ${SANS}`;
    const q = "Where's my order A1?";
    const qw = g.measureText(q).width;
    const bx = W - this.sx - qw - 64;
    g.fillStyle = "rgba(15,18,24,0.06)";
    roundRect(g, bx, 222, qw + 64, 104, 40);
    g.fill();
    g.fillStyle = "#2b3039";
    g.fillText(q, bx + 32, 290);

    // bot label + answer
    g.fillStyle = "#5b616b";
    g.font = `600 44px ${SANS}`;
    g.fillText("ShopBot", this.sx, 440);
    g.fillStyle = tok.ink;
    g.font = `700 96px ${SANS}`;
    g.fillText(this.sentence, this.sx, this.sy);

    // data panel (what the tool returned)
    const px = this.sx;
    const py = 820;
    g.fillStyle = tok.ink;
    roundRect(g, px, py, W - this.sx * 2, 470, 34);
    g.fill();
    g.font = `500 40px ${MONO}`;
    g.fillStyle = "#8a92a0";
    g.fillText('lookup_order(id="A1") returned', px + 60, py + 100);
    g.font = `500 50px ${MONO}`;
    const l1a = '{"carrier": ';
    const { x: ux, y: y1, w: uw } = this.ups;
    g.fillStyle = "#d9dde4";
    g.fillText(l1a, px + 60, y1);
    g.fillText('"UPS"', ux, y1);
    g.fillText(",", ux + uw, y1);
    g.fillText(' "ships": "Friday"}', px + 60, y1 + 84);

    // marker sweeps across the true value; the value turns ink where the marker covers it
    if (m.marker > 0) {
      const mx0 = ux - 14;
      const mw = (uw + 28) * m.marker;
      const top = y1 - 52;
      const bot = y1 + 18;
      const e = this.markerEdge;
      g.save();
      g.beginPath();
      const n = 12;
      for (let i = 0; i <= n; i++) {
        const x = mx0 + (mw * i) / n;
        const y = top + e[i] * 2.5 - (i / n) * 3;
        if (i === 0) g.moveTo(x, y + 4);
        else g.lineTo(x, y);
      }
      // a soft, slightly rounded chisel tip at the leading edge
      g.quadraticCurveTo(mx0 + mw + 6, (top + bot) / 2, mx0 + mw, bot - 2);
      for (let i = n; i >= 0; i--) {
        const x = mx0 + (mw * i) / n;
        g.lineTo(x, bot + e[i + 12] * 2.5 - (i / n) * 3);
      }
      g.closePath();
      g.fillStyle = tok.marker;
      g.globalAlpha = 0.96;
      g.fill();
      g.globalAlpha = 1;
      g.clip();
      g.fillStyle = tok.ink;
      g.fillText('"UPS"', ux, y1);
      g.restore();
    }

    // the strike: a tapered pen stroke, drawn along its length
    if (m.strike > 0) {
      const pts = this.strokePts;
      const end = m.strike * (pts.length - 1);
      g.strokeStyle = tok.red;
      g.lineCap = "round";
      g.lineJoin = "round";
      for (let i = 0; i < Math.ceil(end); i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const f = Math.min(1, end - i);
        g.lineWidth = a.w + (b.w - a.w) * f;
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f);
        g.stroke();
      }
    }

    // the margin note, written left to right
    if (m.note > 0) {
      g.font = `700 46px ${SANS}`;
      const label = "tool returned UPS";
      const nx = this.fedex.x;
      const ny = this.sy + 96;
      const tw = g.measureText(label).width;
      g.save();
      g.beginPath();
      g.rect(nx - 4, ny - 50, (tw + 8) * m.note, 70);
      g.clip();
      g.fillStyle = tok.red;
      g.fillText(label, nx, ny);
      g.restore();
    }

    // the connector draws toward UPS and ends in a small arrowhead
    if (m.link > 0) {
      const pts = this.linkPts;
      const end = m.link * (pts.length - 1);
      g.strokeStyle = tok.red;
      g.lineCap = "round";
      g.lineJoin = "round";
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i <= Math.floor(end); i++) g.lineTo(pts[i].x, pts[i].y);
      const i0 = Math.floor(end);
      if (i0 < pts.length - 1) {
        const f = end - i0;
        g.lineTo(pts[i0].x + (pts[i0 + 1].x - pts[i0].x) * f, pts[i0].y + (pts[i0 + 1].y - pts[i0].y) * f);
      }
      g.stroke();
      if (m.link > 0.97) {
        const a = pts[pts.length - 1];
        const b = pts[pts.length - 5];
        const ang = Math.atan2(a.y - b.y, a.x - b.x);
        const L = 24 * Math.min(1, (m.link - 0.97) / 0.03);
        g.beginPath();
        g.moveTo(a.x - L * Math.cos(ang - 0.5), a.y - L * Math.sin(ang - 0.5));
        g.lineTo(a.x, a.y);
        g.lineTo(a.x - L * Math.cos(ang + 0.5), a.y - L * Math.sin(ang + 0.5));
        g.stroke();
      }
    }
  }
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// Paper fibre: a small tiling normal map made from short random strokes.
function fibreNormalMap(): THREE.DataTexture {
  const N = 256;
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const g = c.getContext("2d")!;
  g.fillStyle = "#808080";
  g.fillRect(0, 0, N, N);
  const r = rng(11);
  for (let i = 0; i < 2200; i++) {
    const x = r() * N;
    const y = r() * N;
    const a = r() * Math.PI;
    const l = 3 + r() * 14;
    g.strokeStyle = r() > 0.5 ? `rgba(255,255,255,${0.08 + r() * 0.12})` : `rgba(0,0,0,${0.08 + r() * 0.12})`;
    g.lineWidth = 0.5 + r() * 0.9;
    for (const ox of [-N, 0, N]) {
      for (const oy of [-N, 0, N]) {
        g.beginPath();
        g.moveTo(x + ox, y + oy);
        g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l);
        g.stroke();
      }
    }
  }
  const src = g.getImageData(0, 0, N, N).data;
  const h = (x: number, y: number) => src[(((y + N) % N) * N + ((x + N) % N)) * 4] / 255 + 0;
  const out = new Uint8Array(N * N * 4);
  const k = 2.2;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const dx = (h(x - 1, y) - h(x + 1, y)) * k;
      const dy = (h(x, y - 1) - h(x, y + 1)) * k;
      const l = Math.hypot(dx, dy, 1);
      const o = (y * N + x) * 4;
      out[o] = ((dx / l) * 0.5 + 0.5) * 255;
      out[o + 1] = ((dy / l) * 0.5 + 0.5) * 255;
      out[o + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      out[o + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(out, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

// ------------------------------------------------------------------ the loupe
type LoupeMats = {
  metal: THREE.MeshPhysicalMaterial;
  knurl: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
};

function loupeMaterials(): LoupeMats {
  return {
    // satin graphite, lightly brushed
    metal: new THREE.MeshPhysicalMaterial({
      color: 0x5b6069, metalness: 1, roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.18,
      side: THREE.DoubleSide,
    }),
    knurl: new THREE.MeshStandardMaterial({ color: 0x30343b, metalness: 1, roughness: 0.42 }),
    accent: new THREE.MeshStandardMaterial({ color: 0xe5422b, roughness: 0.32, metalness: 0.1 }),
  };
}

function buildLoupe(mats: LoupeMats): THREE.Group {
  const group = new THREE.Group();
  const pts = PROFILE.map(([r, z]) => new THREE.Vector2(r, z));
  pts.push(pts[0].clone());
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 192), mats.metal);
  body.name = "body";
  body.castShadow = true;
  group.add(body);

  const N = 180;
  const knurl = new THREE.InstancedMesh(new THREE.BoxGeometry(0.014, 0.13, 0.016), mats.knurl, N);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    q.setFromAxisAngle(up, -a);
    m.compose(new THREE.Vector3(Math.cos(a) * 1.046, -0.12, Math.sin(a) * 1.046), q, s);
    knurl.setMatrixAt(i, m);
  }
  knurl.castShadow = true;
  group.add(knurl);

  // red index ring inlaid in the top of the bezel: the logo's circle and red line
  const accent = new THREE.Mesh(new THREE.TorusGeometry(1.005, 0.0075, 10, 192), mats.accent);
  accent.rotation.x = Math.PI / 2;
  accent.position.y = 0.082;
  group.add(accent);

  const lens = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 32));
  lens.name = "lens";
  lens.scale.set(0.975, 0.115, 0.975);
  lens.position.y = 0.02;
  group.add(lens);
  return group;
}

// The Blender-made loupe (meshopt-compressed GLB). Resolves null if it can't load in time.
async function loadBlenderLoupe(mats: LoupeMats, timeoutMs = 4000): Promise<THREE.Group | null> {
  try {
    const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
      import("three/examples/jsm/loaders/GLTFLoader.js"),
      import("three/examples/jsm/libs/meshopt_decoder.module.js"),
    ]);
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const gltf = await Promise.race([
      loader.loadAsync("/models/loupe.glb"),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), timeoutMs)),
    ]);
    const group = new THREE.Group();
    group.add(gltf.scene);
    let lens = false;
    gltf.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const name = ((Array.isArray(o.material) ? o.material[0] : o.material)?.name ?? "") as string;
      if (name.startsWith("lens")) {
        o.name = "lens";
        lens = true;
        return;
      }
      o.material = name.startsWith("accent") ? mats.accent : name.startsWith("knurl") ? mats.knurl : mats.metal;
      o.castShadow = true;
    });
    return lens ? group : null;
  } catch {
    return null;
  }
}

// The lens: looks down through the glass at the sheet and samples the sheet's own texture
// around the lens centre, enlarged, with a little barrel distortion, a faint chromatic
// fringe toward the rim, a darker refracted edge, fresnel reflection and a sharp glint.
function lensMaterial(map: THREE.Texture, size: THREE.Vector2) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uSheet: { value: size },
      uDeskInv: { value: new THREE.Matrix4() },
      uCenter: { value: new THREE.Vector3() },
      uLocalCenter: { value: new THREE.Vector3() },
      uRadius: { value: 1 },
      uZoom: { value: 1.7 },
      uBarrel: { value: 0.32 },
      uFringe: { value: 0.05 },
      uLight: { value: 0.99 },
      uKey: { value: new THREE.Vector3(-0.45, 0.85, 0.3).normalize() },
      uOutside: { value: new THREE.Color(0xf4f4f0) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vNormalW = normalize(transpose(inverse(mat3(modelMatrix))) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec2 uSheet;
      uniform mat4 uDeskInv;
      uniform vec3 uCenter;
      uniform vec3 uLocalCenter;
      uniform float uRadius, uZoom, uBarrel, uFringe, uLight;
      uniform vec3 uKey;
      uniform vec3 uOutside;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec3 vLocal;

      vec2 hitPaper(vec3 o, vec3 d) { return o.xz + d.xz * (-o.y / d.y); }
      vec3 sheetAt(vec2 p) {
        vec2 uv = vec2(p.x / uSheet.x + 0.5, 0.5 - p.y / uSheet.y);
        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return uOutside;
        return texture2D(uMap, uv).rgb;
      }

      void main() {
        vec3 cam = (uDeskInv * vec4(cameraPosition, 1.0)).xyz;
        vec3 p = (uDeskInv * vec4(vWorld, 1.0)).xyz;
        vec3 c = (uDeskInv * vec4(uCenter, 1.0)).xyz;
        vec2 hit = hitPaper(p, normalize(p - cam));
        vec2 hc = hitPaper(c, normalize(c - cam));

        float rn = clamp(length(vLocal.xz - uLocalCenter.xz) / uRadius, 0.0, 1.0);
        float k = uBarrel * rn * rn;
        vec2 base = (hit - hc) / uZoom;
        vec3 col;
        col.r = sheetAt(hc + base * (1.0 + k * (1.0 + uFringe))).r;
        col.g = sheetAt(hc + base * (1.0 + k)).g;
        col.b = sheetAt(hc + base * (1.0 + k * (1.0 - uFringe))).b;
        col *= uLight;

        // light lost at the edge of the glass, where it bends hardest
        col *= 1.0 - 0.6 * smoothstep(0.80, 1.0, rn);
        col *= mix(vec3(1.0), vec3(0.93, 0.96, 0.98), rn);

        vec3 V = normalize(vWorld - cameraPosition);
        vec3 N = normalize(vNormalW);
        if (dot(N, V) > 0.0) N = -N;
        float ndv = clamp(dot(N, -V), 0.0, 1.0);
        float F = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
        vec3 R = reflect(V, N);
        vec3 env = mix(vec3(0.35, 0.37, 0.40), vec3(1.0), smoothstep(-0.1, 0.9, R.y));
        col = mix(col, env, clamp(F * 1.25, 0.0, 1.0));

        vec3 H = normalize(uKey - V);
        float nh = max(dot(N, H), 0.0);
        col += vec3(1.0) * (pow(nh, 900.0) * 3.0 + pow(nh, 60.0) * 0.08);
        // a soft window reflection, upper left
        vec3 softDir = normalize(vec3(-0.55, 0.75, 0.35));
        col += vec3(0.22) * smoothstep(0.955, 0.985, dot(R, softDir));

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

// ------------------------------------------------------------------ timeline helpers
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const span = (t: number, a: number, b: number) => ease(clamp01((t - a) / (b - a)));
// a pen moves fast then settles
const pen = (t: number, a: number, b: number) => 1 - Math.pow(1 - clamp01((t - a) / (b - a)), 2.2);
const lin = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));

function webglOk(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

function onThemeChange(cb: () => void) {
  new MutationObserver(cb).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
}

// ------------------------------------------------------------------ mount
export async function mountHero(stage: HTMLElement, reduce: boolean) {
  await Promise.all([
    document.fonts.load(`700 96px ${SANS}`),
    document.fonts.load(`500 50px ${MONO}`),
  ]).catch(() => undefined);

  const sheet = new Sheet(readTokens());
  const ALL: Marks = { marker: 1, strike: 1, note: 1, link: 1 };

  if (!webglOk()) {
    sheet.draw(ALL);
    sheet.canvas.className = "hero-sheet-2d";
    const poster = new Image();
    poster.src = "/models/loupe-poster.webp";
    poster.alt = "";
    poster.className = "hero-loupe-2d";
    stage.append(sheet.canvas, poster);
    stage.dataset.loupe = "poster";
    // rest the loupe over the data panel's corner, where it sits in the 3D still frame
    const place = () => {
      const c = sheet.canvas;
      const w = c.offsetWidth;
      const k = w / sheet.W;
      const size = w * 0.2;
      poster.style.width = `${size}px`;
      poster.style.left = `${c.offsetLeft + (sheet.W - sheet.sx - 130) * k - size / 2}px`;
      poster.style.top = `${c.offsetTop - c.offsetHeight / 2 + 830 * k - size * 0.55}px`;
    };
    place();
    new ResizeObserver(place).observe(stage);
    onThemeChange(() => {
      sheet.tok = readTokens();
      sheet.draw(ALL);
    });
    return;
  }

  const small = () => innerWidth < 700;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio, small() ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  renderer.domElement.className = "hero-gl";
  stage.append(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  pmrem.dispose();
  scene.environmentIntensity = 0.7;

  const camera = new THREE.PerspectiveCamera(18, 1, 0.1, 100);

  // ---------------------------------------------------------------- paper
  const PW = 4.0;
  const PH = (PW * sheet.H) / sheet.W;
  sheet.draw({ marker: 0, strike: 0, note: 0, link: 0 });
  const tex = new THREE.CanvasTexture(sheet.canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // a faint bow along its length and one corner lifting, so it reads as a sheet, not a card
  const paperGeo = new THREE.PlaneGeometry(PW, PH, 96, 64);
  const pp = paperGeo.attributes.position;
  for (let i = 0; i < pp.count; i++) {
    const u = pp.getX(i) / (PW / 2); // -1..1, left to right
    const v = -pp.getY(i) / (PH / 2); // -1..1, far to near
    const bow = 0.035 * Math.pow(Math.abs(u), 2.6);
    const curl = 0.14 * Math.pow(Math.max(0, (u + v - 1.2) / 0.8), 2.2);
    pp.setZ(i, bow + curl);
  }
  paperGeo.computeVertexNormals();
  const fibre = fibreNormalMap();
  fibre.repeat.set(7, 7 * (PH / PW));
  const paperMat = new THREE.MeshStandardMaterial({
    map: tex, roughness: 0.82, metalness: 0, normalMap: fibre, normalScale: new THREE.Vector2(0.22, 0.22),
  });
  const paper = new THREE.Mesh(paperGeo, paperMat);
  paper.rotation.x = -Math.PI / 2;
  paper.receiveShadow = true;
  paper.castShadow = true;

  const desk = new THREE.Group();
  desk.rotation.y = 0.0;
  desk.add(paper);

  // soft contact shadow: a blurred rectangle the shape of the sheet, just under it
  const sc = document.createElement("canvas");
  sc.width = 512;
  sc.height = 400;
  const sg = sc.getContext("2d")!;
  sg.filter = "blur(18px)";
  sg.fillStyle = "#000";
  sg.fillRect(52, 52, 512 - 104, 400 - 104);
  const contactMat = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false, opacity: 0.2,
  });
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(PW * 1.16, PH * 1.22), contactMat);
  contact.rotation.x = -Math.PI / 2;
  contact.position.set(0.07, -0.004, 0.09);
  contact.renderOrder = -1;
  desk.add(contact);

  // shadow catcher: picks up the sheet's lifted corner and the loupe where it leaves the paper
  const catcherMat = new THREE.ShadowMaterial({ opacity: 0.12, depthWrite: false });
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), catcherMat);
  catcher.rotation.x = -Math.PI / 2;
  catcher.position.y = -0.002;
  catcher.receiveShadow = true;
  desk.add(catcher);
  scene.add(desk);

  // px on the sheet -> local desk coordinates
  const toLocal = (px: number, py: number) =>
    new THREE.Vector3((px / sheet.W - 0.5) * PW, 0, (py / sheet.H - 0.5) * PH);

  // ---------------------------------------------------------------- lights
  const key = new THREE.DirectionalLight(0xffffff, 1.7);
  key.position.set(-2.6, 5, 1.6);
  key.castShadow = true;
  key.shadow.mapSize.set(small() ? 1024 : 2048, small() ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -3.4, right: 3.4, top: 3.4, bottom: -3.4, near: 0.5, far: 14 });
  key.shadow.radius = 12;
  key.shadow.blurSamples = 20;
  key.shadow.bias = -0.0006;
  scene.add(key);
  // low raking light from the left: brings out the paper fibre and the curl
  const rake = new THREE.DirectionalLight(0xfff6ec, 0.55);
  rake.position.set(-6, 1.1, -0.6);
  scene.add(rake);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xd9dcd6, 0.85);
  scene.add(hemi);

  // ---------------------------------------------------------------- loupe
  const mats = loupeMaterials();
  const blender = await loadBlenderLoupe(mats);
  const loupe = blender ?? buildLoupe(mats);
  stage.dataset.loupe = blender ? "blender" : "procedural";
  const S = 0.34;
  loupe.scale.setScalar(S);
  desk.add(loupe);

  const lensMesh = loupe.getObjectByName("lens") as THREE.Mesh;
  const lensMat = lensMaterial(tex, new THREE.Vector2(PW, PH));
  lensMesh.material = lensMat;
  lensMesh.castShadow = false;
  lensMesh.geometry.computeBoundingBox();
  const lb = lensMesh.geometry.boundingBox!;
  const lensLocalCenter = lb.getCenter(new THREE.Vector3());
  lensMat.uniforms.uLocalCenter.value.copy(lensLocalCenter);
  lensMat.uniforms.uRadius.value = (lb.max.x - lb.min.x) / 2;

  // the loupe's lens centre hovers this high over the paper
  const HOVER = 0.24;
  const ELEV = new THREE.Vector3(0, 0.9, 0.44).normalize();

  // waypoints on the paper, from the sheet's own text metrics
  const startP = toLocal(sheet.sx + 120, sheet.sy - 36);
  const fedexP = toLocal(sheet.fedex.x + sheet.fedex.w / 2, sheet.sy - 36);
  const upsP = toLocal(sheet.ups.x + sheet.ups.w / 2, sheet.ups.y - 18);
  // at rest the lens sits over the data panel's corner, so the glass still visibly bends it
  const restP = toLocal(sheet.W - sheet.sx - 120, 840);

  // ---------------------------------------------------------------- camera fit
  // Frames the sheet (plus a margin for the loupe and shadow) at any stage aspect.
  const frameBox = [
    new THREE.Vector3(-PW / 2 - 0.08, 0, -PH / 2 - 0.12),
    new THREE.Vector3(PW / 2 + 0.12, 0, -PH / 2 - 0.12),
    new THREE.Vector3(PW / 2 + 0.12, 0.12, PH / 2 + 0.1),
    new THREE.Vector3(-PW / 2 - 0.08, 0, PH / 2 + 0.1),
  ];
  const target = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const fit = () => {
    const { width, height } = stage.getBoundingClientRect();
    if (width < 2 || height < 2) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, small() ? 1.5 : 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const fillX = 0.92;
    const fillY = 0.88;
    let d = 14;
    target.set(0, 0, 0);
    desk.updateMatrixWorld();
    for (let it = 0; it < 6; it++) {
      camera.position.copy(target).addScaledVector(ELEV, d);
      camera.lookAt(target);
      camera.updateMatrixWorld();
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const c of frameBox) {
        tmp.copy(c).applyMatrix4(desk.matrixWorld).project(camera);
        x0 = Math.min(x0, tmp.x); x1 = Math.max(x1, tmp.x);
        y0 = Math.min(y0, tmp.y); y1 = Math.max(y1, tmp.y);
      }
      const need = Math.max((x1 - x0) / (2 * fillX), (y1 - y0) / (2 * fillY));
      d *= need;
      // recentre: shift the look-at point so the sheet sits in the middle of the frame
      const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * d;
      target.z -= ((y0 + y1) / 2) * halfH / ELEV.y * 0.9;
      target.x += ((x0 + x1) / 2) * halfH * camera.aspect * 0.9;
    }
    camera.position.copy(target).addScaledVector(ELEV, d);
    camera.lookAt(target);
    camera.updateMatrixWorld();
  };
  fit();

  // ---------------------------------------------------------------- theme
  const applyTheme = () => {
    const tok = readTokens();
    sheet.tok = tok;
    mats.accent.color.setStyle(tok.red);
    lensMat.uniforms.uOutside.value.setStyle(tok.sheet);
    if (tok.dark) {
      contactMat.opacity = 0.55;
      catcherMat.opacity = 0.35;
      hemi.intensity = 0.7;
      hemi.groundColor.set(0x3a3d44);
      key.intensity = 1.55;
      rake.intensity = 0.5;
      renderer.toneMappingExposure = 0.94;
      scene.environmentIntensity = 0.55;
    } else {
      contactMat.opacity = 0.3;
      catcherMat.opacity = 0.16;
      hemi.intensity = 0.85;
      hemi.groundColor.set(0xd9dcd6);
      key.intensity = 1.7;
      rake.intensity = 0.55;
      renderer.toneMappingExposure = 1.0;
      scene.environmentIntensity = 0.7;
    }
  };
  applyTheme();

  // pointer tilt
  const tilt = { x: 0, y: 0, tx: 0, ty: 0 };
  stage.addEventListener("pointermove", (e) => {
    const r = stage.getBoundingClientRect();
    tilt.tx = ((e.clientX - r.left) / r.width - 0.5) * 0.3;
    tilt.ty = ((e.clientY - r.top) / r.height - 0.5) * 0.22;
  });
  stage.addEventListener("pointerleave", () => {
    tilt.tx = 0;
    tilt.ty = 0;
  });

  // ---------------------------------------------------------------- the story, on a loop
  // read the sentence -> stop on FedEx -> check the data (UPS) -> back -> strike -> step aside
  const PATH: [number, THREE.Vector3][] = [
    [0.4, startP], [2.3, fedexP], [2.9, fedexP], [4.0, upsP], [4.8, upsP], [5.8, fedexP],
    [6.5, fedexP], [7.5, restP], [10.8, restP], [12.0, startP],
  ];
  const T = 12.4;
  const onPaper = new THREE.Vector3();
  function pathAt(t: number, out: THREE.Vector3) {
    if (t <= PATH[0][0]) return out.copy(PATH[0][1]);
    for (let i = 0; i < PATH.length - 1; i++) {
      const [ta, pa] = PATH[i];
      const [tb, pb] = PATH[i + 1];
      if (t <= tb) return out.copy(pa).lerp(pb, ease(clamp01((t - ta) / (tb - ta))));
    }
    return out.copy(PATH[PATH.length - 1][1]);
  }

  // Seen from the camera, the lens centre must sit on the line from the target word to the
  // camera, so the word is what shows through the middle of the glass.
  const camLocal = new THREE.Vector3();
  const deskInv = new THREE.Matrix4();
  const lensCenter = new THREE.Vector3();
  function placeLoupe(p: THREE.Vector3, h: number) {
    deskInv.copy(desk.matrixWorld).invert();
    camLocal.copy(camera.position).applyMatrix4(deskInv);
    const k = h / camLocal.y;
    loupe.position.set(p.x + (camLocal.x - p.x) * k, h - lensLocalCenter.y * S, p.z + (camLocal.z - p.z) * k);
  }
  function updateLens() {
    loupe.updateMatrixWorld(true);
    lensMesh.localToWorld(lensCenter.copy(lensLocalCenter));
    lensMat.uniforms.uCenter.value.copy(lensCenter);
    lensMat.uniforms.uDeskInv.value.copy(desk.matrixWorld).invert();
  }

  let last: Marks = { marker: -1, strike: -1, note: -1, link: -1 };
  let cuePlayed = { ups: false, strike: false };
  const paint = (m: Marks, force = false) => {
    if (!force && m.marker === last.marker && m.strike === last.strike && m.note === last.note && m.link === last.link) return;
    sheet.draw(m);
    tex.needsUpdate = true;
    last = m;
  };

  function frame(t: number) {
    pathAt(t, onPaper);
    // a small dip whenever it stops to read
    const dip = 0.05 * (span(t, 2.3, 2.6) - span(t, 2.6, 2.9)) + 0.05 * (span(t, 4.0, 4.3) - span(t, 4.3, 4.7))
      + 0.05 * (span(t, 5.8, 6.1) - span(t, 6.1, 6.5));
    placeLoupe(onPaper, HOVER - dip + Math.sin(t * 1.6) * 0.01);

    const fade = 1 - span(t, 10.3, 10.9);
    paint({
      marker: lin(t, 4.1, 4.55) * fade,
      strike: pen(t, 5.9, 6.3) * fade,
      note: lin(t, 6.9, 7.45) * fade,
      link: pen(t, 7.35, 7.9) * fade,
    });
    if (!cuePlayed.ups && t > 4.1) {
      sound.play("tick", 0.45);
      cuePlayed.ups = true;
    }
    if (!cuePlayed.strike && t > 5.9) {
      sound.play("stroke", 0.4);
      cuePlayed.strike = true;
    }
  }

  // tilt the loupe a touch toward the camera, so the lens and the knurled barrel both read
  const baseTilt = new THREE.Euler(0.14, 0, -0.05);
  const render = () => {
    updateLens();
    renderer.render(scene, camera);
  };

  let stillFrame = false;
  let running = false;
  onThemeChange(() => {
    applyTheme();
    paint(stillFrame ? ALL : last, true);
    if (!running) render();
  });

  if (reduce) {
    // one still frame: the correction drawn, loupe resting beside it
    stillFrame = true;
    paint(ALL, true);
    loupe.rotation.copy(baseTilt);
    placeLoupe(restP, HOVER);
    render();
    new ResizeObserver(() => {
      fit();
      placeLoupe(restP, HOVER);
      render();
    }).observe(stage);
    return;
  }

  // ?t=7.5 freezes the story at that second (screenshots, social cards)
  const frozen = parseFloat(new URLSearchParams(location.search).get("t") ?? "");
  const isFrozen = Number.isFinite(frozen);
  let t = isFrozen ? frozen : 0;
  let prev = performance.now();
  const loop = (now: number) => {
    const dt = isFrozen ? 0 : Math.min((now - prev) / 1000, 0.05);
    prev = now;
    t += dt;
    if (t > T) {
      t -= T;
      cuePlayed = { ups: false, strike: false };
    }
    frame(t);
    tilt.x += (tilt.tx - tilt.x) * 0.06;
    tilt.y += (tilt.ty - tilt.y) * 0.06;
    loupe.rotation.set(baseTilt.x + tilt.y, 0, baseTilt.z - tilt.x);
    render();
  };
  // only render while the hero is on screen and the tab is visible
  let inView = true;
  const sync = () => {
    const want = inView && !document.hidden;
    if (want === running) return;
    running = want;
    prev = performance.now();
    renderer.setAnimationLoop(want ? loop : null);
  };
  new IntersectionObserver(([e]) => {
    inView = e.isIntersecting;
    sync();
  }, { rootMargin: "80px" }).observe(stage);
  document.addEventListener("visibilitychange", sync);
  new ResizeObserver(() => {
    fit();
    if (!running) {
      frame(t);
      render();
    }
  }).observe(stage);
  frame(t);
  loupe.rotation.copy(baseTilt);
  render();
  sync();
}
