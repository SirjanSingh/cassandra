#!/usr/bin/env bash
# Turn a folder of PNG frames into web-ready loops: VP9 webm, H.264 mp4 and a JPG poster.
#   ./encode.sh build/hero/frames media/hero-checkpoint-16x9 [poster_frame] [max_width]
# Silent (no audio track), faststart mp4, yuv420p so Safari and phones play it.
set -euo pipefail
frames="$1"; out="$2"; poster="${3:-1}"; width="${4:-1920}"
mkdir -p "$(dirname "$out")"
scale="scale='min($width,iw)':-2:flags=lanczos"
ffmpeg -loglevel error -y -framerate 30 -i "$frames/%04d.png" -vf "$scale" -an \
  -c:v libvpx-vp9 -b:v 0 -crf 34 -row-mt 1 -deadline good -cpu-used 2 -pix_fmt yuv420p "$out.webm"
ffmpeg -loglevel error -y -framerate 30 -i "$frames/%04d.png" -vf "$scale" -an \
  -c:v libx264 -preset slow -crf 22 -pix_fmt yuv420p -movflags +faststart "$out.mp4"
ffmpeg -loglevel error -y -i "$frames/$(printf %04d "$poster").png" -vf "$scale" -q:v 3 "$out.jpg"
ls -lh "$out".*
