// Hero scene: a loupe reads a bot's answer, checks the order data, and strikes the wrong word.
//
// The loupe is the Blender model (site/blender/loupe.py -> public/models/loupe.glb). If that
// fails to load, a procedural loupe built from the same (radius, height) profile stands in.

import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { sound } from "./sound";

// (radius, height) cross-section of bezel + barrel, revolved around the loupe's axis.
export const PROFILE: [number, number][] = [
  [0.955, 0.1], [1.095, 0.1], [1.125, 0.07], [1.125, -0.03], [1.065, -0.06],
  [1.065, -0.3], [1.105, -0.33], [1.105, -0.4], [0.915, -0.4], [0.915, -0.07],
  [0.955, -0.04],
];

const SANS = '"Schibsted Grotesk Variable", system-ui, sans-serif';
const MONO = '"JetBrains Mono Variable", ui-monospace, monospace';

// ------------------------------------------------------------------ the paper (2D canvas)
class Sheet {
  readonly W = 2048;
  readonly H = 1400;
  readonly canvas = document.createElement("canvas");
  private g = this.canvas.getContext("2d")!;
  // layout, in canvas px
  readonly sentence = "It ships Friday via FedEx.";
  readonly sx = 130;
  readonly sy = 600;
  fedex = { x: 0, w: 0 };
  // colours follow the page theme (CSS custom properties)
  private css = getComputedStyle(document.documentElement);
  readonly ink = this.css.getPropertyValue("--ink").trim() || "#0f1218";
  readonly red = this.css.getPropertyValue("--red").trim() || "#e8432a";
  readonly marker = this.css.getPropertyValue("--marker").trim() || "#e6ef47";
  ups = { x: 0, y: 0, w: 0 };

  constructor() {
    this.canvas.width = this.W;
    this.canvas.height = this.H;
  }

  draw(strike: number, marker: number, note: number) {
    const { g, W, H } = this;
    g.clearRect(0, 0, W, H);
    g.fillStyle = "#fbfbf9";
    g.fillRect(0, 0, W, H);

    // header
    g.fillStyle = "#6b717b";
    g.font = `500 44px ${SANS}`;
    g.textBaseline = "alphabetic";
    g.fillText("Support chat · order A1", this.sx, 128);
    g.textAlign = "right";
    g.fillText("14:02", W - this.sx, 128);
    g.textAlign = "left";
    g.fillStyle = "#e1e3de";
    g.fillRect(this.sx, 168, W - this.sx * 2, 3);

    // customer bubble (right)
    g.font = `500 50px ${SANS}`;
    const q = "Where's my order A1?";
    const qw = g.measureText(q).width;
    const bx = W - this.sx - qw - 64;
    g.fillStyle = "#e8eae5";
    roundRect(g, bx, 222, qw + 64, 104, 40);
    g.fill();
    g.fillStyle = "#2b3039";
    g.fillText(q, bx + 32, 290);

    // bot label + answer
    g.fillStyle = "#6b717b";
    g.font = `600 44px ${SANS}`;
    g.fillText("ShopBot", this.sx, 440);
    g.fillStyle = this.ink;
    g.font = `700 96px ${SANS}`;
    g.fillText(this.sentence, this.sx, this.sy);
    const pre = g.measureText("It ships Friday via ").width;
    this.fedex = { x: this.sx + pre, w: g.measureText("FedEx").width };

    // data panel (what the tool returned)
    const px = this.sx;
    const py = 820;
    g.fillStyle = this.ink;
    roundRect(g, px, py, W - this.sx * 2, 470, 34);
    g.fill();
    g.font = `500 40px ${MONO}`;
    g.fillStyle = "#8a92a0";
    g.fillText('lookup_order(id="A1") returned', px + 60, py + 100);
    g.font = `500 50px ${MONO}`;
    const l1a = '{"carrier": ';
    const l1b = '"UPS"';
    const y1 = py + 220;
    g.fillStyle = "#d9dde4";
    g.fillText(l1a, px + 60, y1);
    const ux = px + 60 + g.measureText(l1a).width;
    const uw = g.measureText(l1b).width;
    this.ups = { x: ux, y: y1, w: uw };
    if (marker > 0) {
      g.globalAlpha = marker;
      g.fillStyle = this.marker;
      roundRect(g, ux - 10, y1 - 50, (uw + 20) * Math.min(1, marker * 1.4), 66, 8);
      g.fill();
    }
    g.globalAlpha = 1;
    g.fillStyle = marker > 0.5 ? this.ink : "#d9dde4";
    g.fillText(l1b, ux, y1);
    g.fillStyle = "#d9dde4";
    g.fillText(",", ux + uw, y1);
    g.fillText(' "ships": "Friday"}', px + 60, y1 + 84);

    // the correction: strike FedEx, note what the data says
    if (strike > 0) {
      const { x, w } = this.fedex;
      const y = this.sy - 32;
      g.strokeStyle = this.red;
      g.lineWidth = 13;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(x - 12, y + 6);
      g.quadraticCurveTo(x + w * 0.5, y - 6, x - 12 + (w + 24) * strike, y - 4);
      g.stroke();
    }
    if (note > 0) {
      g.globalAlpha = note;
      g.fillStyle = this.red;
      g.font = `700 46px ${SANS}`;
      const nx = this.fedex.x;
      g.fillText("tool returned UPS", nx, this.sy + 92);
      // connector down to the value in the data
      g.strokeStyle = this.red;
      g.lineWidth = 5;
      g.beginPath();
      const sx = nx + 20;
      g.moveTo(sx, this.sy + 112);
      g.bezierCurveTo(sx, this.sy + 200, this.ups.x + this.ups.w / 2, this.sy + 160, this.ups.x + this.ups.w / 2, this.ups.y - 70);
      g.stroke();
      g.globalAlpha = 1;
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

// ------------------------------------------------------------------ the loupe
function buildLoupe(): { group: THREE.Group; lens: THREE.Mesh } {
  const group = new THREE.Group();
  const metal = new THREE.MeshPhysicalMaterial({
    color: 0x2b3038, metalness: 0.8, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2,
    side: THREE.DoubleSide,
  });
  const body = new THREE.Mesh(
    new THREE.LatheGeometry(PROFILE.map(([r, z]) => new THREE.Vector2(r, z)).concat([new THREE.Vector2(PROFILE[0][0], PROFILE[0][1])]), 160),
    metal,
  );
  body.castShadow = true;
  group.add(body);

  const knurlGeo = new THREE.BoxGeometry(0.026, 0.17, 0.034);
  const knurlMat = new THREE.MeshStandardMaterial({ color: 0x1d2129, metalness: 0.9, roughness: 0.45 });
  const N = 132;
  const knurl = new THREE.InstancedMesh(knurlGeo, knurlMat, N);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a);
    m.compose(new THREE.Vector3(Math.cos(a) * 1.072, -0.185, Math.sin(a) * 1.072), q, s);
    knurl.setMatrixAt(i, m);
  }
  knurl.castShadow = true;
  group.add(knurl);

  const accent = new THREE.Mesh(
    new THREE.TorusGeometry(1.108, 0.014, 12, 160),
    new THREE.MeshStandardMaterial({ color: 0xe8432a, roughness: 0.35 }),
  );
  accent.rotation.x = Math.PI / 2;
  accent.position.y = -0.315;
  group.add(accent);

  const lens = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 48), glass());
  lens.scale.set(0.975, 0.17, 0.975);
  lens.position.y = 0.02;
  group.add(lens);
  return { group, lens };
}

// The lens always uses this material (also on the Blender model), so magnification is the same.
function glass() {
  return new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0, roughness: 0, transmission: 1, thickness: 0.9, ior: 1.5,
    specularIntensity: 0.6, envMapIntensity: 0.4, dispersion: 0.25,
  });
}

// The Blender-made loupe (site/blender/loupe.py -> public/models/loupe.glb). Resolves null if
// it can't load in time, and the procedural loupe above is used instead.
async function loadBlenderLoupe(timeoutMs = 4000): Promise<THREE.Group | null> {
  try {
    const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
    const gltf = await Promise.race([
      new GLTFLoader().loadAsync("/models/loupe.glb"),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), timeoutMs)),
    ]);
    const group = new THREE.Group();
    group.add(gltf.scene);
    gltf.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const name = (Array.isArray(o.material) ? o.material[0] : o.material)?.name ?? "";
      if (name.startsWith("lens")) {
        o.material = glass();
      } else {
        o.castShadow = true;
      }
    });
    return group;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ timeline helpers
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const span = (t: number, a: number, b: number) => ease(clamp01((t - a) / (b - a)));

function webglOk(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

// ------------------------------------------------------------------ mount
export async function mountHero(stage: HTMLElement, reduce: boolean) {
  await Promise.all([
    document.fonts.load(`650 96px ${SANS}`),
    document.fonts.load(`500 50px ${MONO}`),
  ]).catch(() => undefined);

  const sheet = new Sheet();
  sheet.draw(0, 0, 0);

  if (!webglOk()) {
    sheet.draw(1, 1, 1);
    sheet.canvas.className = "fallback";
    const poster = new Image();
    poster.src = "/models/loupe-poster.webp";
    poster.alt = "";
    poster.className = "fallback-loupe";
    stage.append(sheet.canvas, poster);
    stage.dataset.loupe = "poster";
    return;
  }

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  stage.append(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.75;

  const camera = new THREE.PerspectiveCamera(17, 1, 0.1, 100);

  // paper
  const PW = 4.0;
  const PH = (PW * sheet.H) / sheet.W;
  const tex = new THREE.CanvasTexture(sheet.canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const paper = new THREE.Mesh(
    new THREE.PlaneGeometry(PW, PH),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0 }),
  );
  paper.rotation.x = -Math.PI / 2;
  paper.receiveShadow = true;
  const desk = new THREE.Group();
  desk.add(paper);
  // soft contact shadow under the sheet, so it rests on the surface instead of floating
  const sc = document.createElement("canvas");
  sc.width = sc.height = 256;
  const sg = sc.getContext("2d")!;
  const grad = sg.createRadialGradient(128, 128, 40, 128, 128, 128);
  grad.addColorStop(0, "rgba(15,18,24,0.30)");
  grad.addColorStop(1, "rgba(15,18,24,0)");
  sg.fillStyle = grad;
  sg.fillRect(0, 0, 256, 256);
  const under = new THREE.Mesh(
    new THREE.PlaneGeometry(PW * 1.25, PH * 1.35),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }),
  );
  under.rotation.x = -Math.PI / 2;
  under.position.set(0, -0.02, 0.08);
  desk.add(under);
  scene.add(desk);

  // px on the sheet -> local desk coordinates
  const toLocal = (px: number, py: number) =>
    new THREE.Vector3((px / sheet.W - 0.5) * PW, 0, (py / sheet.H - 0.5) * PH);

  // lights
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(-2.5, 5, 2.2);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -3;
  key.shadow.camera.right = 3;
  key.shadow.camera.top = 3;
  key.shadow.camera.bottom = -3;
  key.shadow.radius = 10;
  key.shadow.blurSamples = 16;
  key.shadow.bias = -0.0004;
  scene.add(key);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9dcd6, 0.9));

  // loupe
  const blender = await loadBlenderLoupe();
  const loupe = blender ?? buildLoupe().group;
  stage.dataset.loupe = blender ? "blender" : "procedural";
  const S = 0.34;
  loupe.scale.setScalar(S);
  desk.add(loupe);
  // The loupe hovers just above the paper. Seen from the camera's elevation, the point under
  // the lens centre sits a little further away than the lens itself, so every target is
  // nudged toward the camera by HOVER * cot(elevation).
  const HOVER = 0.26;
  const ELEV_Y = 0.9;
  const ELEV_Z = 0.42;
  const PARALLAX = (HOVER * ELEV_Z) / ELEV_Y;

  // waypoints (desk-local), from the sheet's own text metrics
  const startP = toLocal(sheet.sx + 110, sheet.sy - 36);
  const fedexP = toLocal(sheet.fedex.x + sheet.fedex.w / 2, sheet.sy - 36);
  const upsP = toLocal(sheet.ups.x + sheet.ups.w / 2, sheet.ups.y - 18);
  const restP = toLocal(sheet.W - 420, sheet.sy + 10);
  for (const p of [startP, fedexP, upsP, restP]) p.z += PARALLAX;

  // camera fit: keep the whole sheet in frame at any stage aspect
  const fit = () => {
    const { width, height } = stage.getBoundingClientRect();
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const dist = 12.1 / Math.min(1, camera.aspect / 1.24);
    camera.position.set(0, dist * ELEV_Y, dist * ELEV_Z);
    camera.lookAt(0, 0, 0.1);
    camera.updateProjectionMatrix();
  };
  fit();
  new ResizeObserver(fit).observe(stage);

  // pointer tilt
  const tilt = { x: 0, y: 0, tx: 0, ty: 0 };
  stage.addEventListener("pointermove", (e) => {
    const r = stage.getBoundingClientRect();
    tilt.tx = ((e.clientX - r.left) / r.width - 0.5) * 0.35;
    tilt.ty = ((e.clientY - r.top) / r.height - 0.5) * 0.25;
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
  const pos = new THREE.Vector3();
  function pathAt(t: number, out: THREE.Vector3) {
    if (t <= PATH[0][0]) return out.copy(PATH[0][1]);
    for (let i = 0; i < PATH.length - 1; i++) {
      const [ta, pa] = PATH[i];
      const [tb, pb] = PATH[i + 1];
      if (t <= tb) return out.copy(pa).lerp(pb, ease(clamp01((t - ta) / (tb - ta))));
    }
    return out.copy(PATH[PATH.length - 1][1]);
  }

  let last = { strike: -1, marker: -1, note: -1 };
  let cuePlayed = { ups: false, strike: false };

  function frame(t: number) {
    pathAt(t, pos);
    // a small dip whenever it stops to read
    const dip = 0.05 * (span(t, 2.3, 2.6) - span(t, 2.6, 2.9)) + 0.05 * (span(t, 4.0, 4.3) - span(t, 4.3, 4.7))
      + 0.05 * (span(t, 5.8, 6.1) - span(t, 6.1, 6.5));
    loupe.position.set(pos.x, HOVER - dip + Math.sin(t * 1.6) * 0.012, pos.z);

    const fade = 1 - span(t, 10.3, 10.9);
    const marker = span(t, 4.1, 4.6) * fade;
    const strike = span(t, 5.9, 6.5) * fade;
    const note = span(t, 6.9, 7.5) * fade;
    if (marker !== last.marker || strike !== last.strike || note !== last.note) {
      sheet.draw(strike, marker, note);
      tex.needsUpdate = true;
      last = { strike, marker, note };
    }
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
  const baseTilt = new THREE.Euler(0.16, 0, -0.05);

  if (reduce) {
    // one still frame: the correction drawn, loupe resting beside it
    sheet.draw(1, 1, 1);
    tex.needsUpdate = true;
    loupe.position.set(restP.x, HOVER, restP.z);
    loupe.rotation.copy(baseTilt);
    renderer.render(scene, camera);
    new ResizeObserver(() => renderer.render(scene, camera)).observe(stage);
    return;
  }

  let visible = true;
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(stage);
  // ?t=7.5 freezes the story at that second (screenshots, social cards)
  const frozen = parseFloat(new URLSearchParams(location.search).get("t") ?? "");
  let prev = performance.now();
  let t = Number.isFinite(frozen) ? frozen : 0;
  renderer.setAnimationLoop((now: number) => {
    const dt = Number.isFinite(frozen) ? 0 : Math.min((now - prev) / 1000, 0.05);
    prev = now;
    if (!visible || document.hidden) return;
    t += dt;
    if (t > T) {
      t -= T;
      cuePlayed = { ups: false, strike: false };
    }
    frame(t);
    tilt.x += (tilt.tx - tilt.x) * 0.06;
    tilt.y += (tilt.ty - tilt.y) * 0.06;
    loupe.rotation.set(baseTilt.x + tilt.y, 0, baseTilt.z - tilt.x);
    renderer.render(scene, camera);
  });
}
