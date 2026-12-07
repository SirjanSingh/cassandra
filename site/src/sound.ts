// Two tiny synthesized sounds (see scripts/make_sfx.py). Off by default; the visitor's
// choice is remembered. Nothing is fetched or decoded until sound is turned on.

type Name = "tick" | "stroke";

const KEY = "cassandra-sound";
let ctx: AudioContext | null = null;
const buffers = new Map<Name, AudioBuffer>();
let enabled = localStorage.getItem(KEY) === "on";
const listeners = new Set<(on: boolean) => void>();

async function load(): Promise<void> {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === "suspended") await ctx.resume();
  await Promise.all(
    (["tick", "stroke"] as Name[]).map(async (n) => {
      if (buffers.has(n)) return;
      const res = await fetch(`/sfx/${n}.wav`);
      buffers.set(n, await ctx!.decodeAudioData(await res.arrayBuffer()));
    }),
  );
}

export const sound = {
  get on(): boolean {
    return enabled;
  },
  async set(on: boolean): Promise<void> {
    enabled = on;
    localStorage.setItem(KEY, on ? "on" : "off");
    if (on) await load().catch(() => undefined);
    listeners.forEach((fn) => fn(on));
  },
  onChange(fn: (on: boolean) => void): void {
    listeners.add(fn);
  },
  play(name: Name, volume = 0.5): void {
    if (!enabled || !ctx || ctx.state !== "running") return;
    const buf = buffers.get(name);
    if (!buf) return;
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.value = volume;
    src.buffer = buf;
    src.playbackRate.value = 0.94 + Math.random() * 0.12;
    src.connect(gain).connect(ctx.destination);
    src.start();
  },
};
