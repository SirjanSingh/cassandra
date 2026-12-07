"""Synthesize the site's two UI sounds (no samples, no licences): a pen tap and a pen stroke.

  python site/scripts/make_sfx.py site/public/sfx

Both are tiny mono 16-bit WAVs. The site plays them only after the visitor turns sound on.
"""
import sys
import wave
from pathlib import Path

import numpy as np

SR = 22050
rng = np.random.default_rng(7)


def bandpass(x: np.ndarray, lo: float, hi: float, taps: int = 255) -> np.ndarray:
    n = np.arange(taps) - (taps - 1) / 2
    h = (2 * hi / SR) * np.sinc(2 * hi * n / SR) - (2 * lo / SR) * np.sinc(2 * lo * n / SR)
    h *= np.blackman(taps)
    return np.convolve(x, h, mode="same")


def write(path: Path, x: np.ndarray, peak: float = 0.6) -> None:
    x = x / (np.max(np.abs(x)) + 1e-9) * peak
    pcm = (x * 32767).astype(np.int16)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def tick() -> np.ndarray:
    """Pen tip touching paper: a short bright click with a soft body."""
    t = np.arange(int(SR * 0.05)) / SR
    click = bandpass(rng.standard_normal(t.size), 1800, 7000) * np.exp(-t / 0.004)
    body = np.sin(2 * np.pi * 1350 * t) * np.exp(-t / 0.012) * 0.35
    return click + body


def stroke() -> np.ndarray:
    """A quick red-pen strike: filtered paper friction with a slight grain."""
    dur = 0.24
    t = np.arange(int(SR * dur)) / SR
    noise = bandpass(rng.standard_normal(t.size), 1400, 5200)
    grain = 1 + 0.35 * np.sin(2 * np.pi * 38 * t + rng.uniform(0, 6)) * rng.uniform(0.6, 1, t.size)
    env = np.minimum(1, t / 0.012) * np.exp(-np.maximum(0, t - 0.15) / 0.03)
    return noise * grain * env


if __name__ == "__main__":
    out = Path(sys.argv[1] if len(sys.argv) > 1 else "public/sfx")
    out.mkdir(parents=True, exist_ok=True)
    write(out / "tick.wav", tick(), 0.5)
    write(out / "stroke.wav", stroke(), 0.45)
    for f in sorted(out.glob("*.wav")):
        print(f, f.stat().st_size, "bytes")
