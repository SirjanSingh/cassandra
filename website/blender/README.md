# Cassandra website loops (Blender)

Seamless 3D loops for Cassandra's product site, in the same dark glass look as the T10 fly-through.

| Script | Output | What it shows |
|---|---|---|
| `hero_checkpoint.py` | `hero-checkpoint-16x9`, `-9x16` (6 s loop) | Glass answer cards glide through a lens. Every third one is flagged amber and pulled out of the line. |
| `feature_loops.py --which reads` | `feature-reads` (5 s, square) | A scan line reads a tool-output card; the key value lights up. |
| `feature_loops.py --which checks` | `feature-checks` | Answer card and tool card linked line by line; the last pair doesn't match and turns amber. |
| `feature_loops.py --which holds` | `feature-holds` | An answer hits a glass pane, the pane turns amber and the answer is sent back. |

Run everything: `./render_all.sh` (NVIDIA GPU) or `CPU=1 ./render_all.sh`. Needs `pip install bpy`
(Python 3.13) or Blender (`blender -b -P hero_checkpoint.py -- --gpu ...`), plus ffmpeg.
Frames are resumable: rerun and finished frames are skipped. Colours are at the top of each script.
