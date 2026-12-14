#!/usr/bin/env bash
# Render every Cassandra website loop and encode it for the web.
#   ./render_all.sh            # GPU (OptiX/CUDA), final quality
#   CPU=1 ./render_all.sh      # CPU fallback, lower samples
# Output: build/ (frames, resumable) and media/ (webm + mp4 + jpg posters).
set -euo pipefail
cd "$(dirname "$0")"
PY=${PY:-python3}
if [ -n "${CPU:-}" ]; then G=""; HS=20; FS=16; else G="--gpu"; HS=128; FS=96; fi
$PY hero_checkpoint.py $G --out build/hero-16x9 --res 1920 --samples $HS
$PY hero_checkpoint.py $G --out build/hero-9x16 --res 1920 --samples $HS --portrait
for w in reads checks holds; do
  $PY feature_loops.py $G --which $w --out build/feat-$w --res 1080 --samples $FS
done
./encode.sh build/hero-16x9/frames media/hero-checkpoint-16x9 1 1920
./encode.sh build/hero-9x16/frames media/hero-checkpoint-9x16 1 1080
for w in reads checks holds; do ./encode.sh build/feat-$w/frames media/feature-$w 100 1080; done
