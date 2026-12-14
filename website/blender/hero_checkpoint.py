"""Cassandra hero loop: "the checkpoint".

Glass answer cards glide along a beam of light through a lens. Most pass clean.
Every third card is flagged: its claim line turns amber, it lifts out of the
line and fades. The loop is seamless (the conveyor advances exactly three cards).

Run with the pip wheel (`pip install bpy`) or inside Blender:
    python hero_checkpoint.py --out build/hero --res 1280 --samples 32
    python hero_checkpoint.py --out build/hero --stills 1,60,120 --res 640
    python hero_checkpoint.py --out build/hero-portrait --portrait
    blender -b -P hero_checkpoint.py -- --out build/hero
Add --blend to also save scene.blend for hand tweaking.
"""
import argparse
import math
import os
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
ap = argparse.ArgumentParser()
ap.add_argument("--out", default="build/hero")
ap.add_argument("--res", type=int, default=1280, help="long edge in px")
ap.add_argument("--samples", type=int, default=32)
ap.add_argument("--frames", type=int, default=180, help="loop length (30 fps)")
ap.add_argument("--gpu", action="store_true", help="render on an NVIDIA GPU (OptiX, else CUDA)")
ap.add_argument("--stills", default="", help="comma list of frames to render")
ap.add_argument("--portrait", action="store_true", help="9:16 framing for mobile")
ap.add_argument("--square", action="store_true", help="1:1 framing")
ap.add_argument("--blend", action="store_true")
A = ap.parse_args(argv)

# ---- palette (swap for Cassandra brand colours) ---------------------------
INK = (0.006, 0.007, 0.010, 1)        # near-black background
CARD_LINE = (0.62, 0.72, 0.95, 1)     # cool white-blue text lines
LENS = (0.55, 0.70, 1.00, 1)          # lens rim glow
AMBER = (1.00, 0.46, 0.06, 1)         # "caught" accent

D = 1.55            # spacing between cards
PER_LOOP = 3        # cards that pass the lens per loop (every 3rd is flagged)
X_MIN, X_MAX = -9.0, 9.0
CARD_Z = 0.62

# ---- reset -----------------------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene
scn.render.engine = "CYCLES"
scn.cycles.device = "CPU"
if A.gpu:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for backend in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = backend
        except TypeError:
            continue
        prefs.get_devices()
        gpus = [d for d in prefs.devices if d.type == backend]
        if gpus:
            for d in prefs.devices:
                d.use = d.type == backend
            scn.cycles.device = "GPU"
            print("GPU render:", backend, [d.name for d in gpus], flush=True)
            break
    else:
        sys.exit("--gpu given but no OptiX/CUDA device found")
scn.cycles.samples = A.samples
scn.cycles.use_denoising = True
scn.cycles.max_bounces = 6
scn.cycles.transmission_bounces = 6
scn.view_settings.view_transform = "AgX"
scn.view_settings.look = "AgX - Punchy"
if A.portrait:
    scn.render.resolution_x, scn.render.resolution_y = int(A.res * 9 / 16) // 2 * 2, A.res
elif A.square:
    scn.render.resolution_x = scn.render.resolution_y = A.res
else:
    scn.render.resolution_x, scn.render.resolution_y = A.res, int(A.res * 9 / 16) // 2 * 2
scn.render.fps = 30
scn.render.image_settings.file_format = "PNG"
scn.render.image_settings.color_mode = "RGB"

world = bpy.data.worlds.new("w")
scn.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs[0].default_value = (0.010, 0.012, 0.020, 1)
bg.inputs[1].default_value = 0.6


def mat_principled(name, base, rough=0.3, metal=0.0, trans=0.0, emis=None, estr=0.0, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = base
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    p.inputs["Transmission Weight"].default_value = trans
    p.inputs["Alpha"].default_value = alpha
    if emis:
        p.inputs["Emission Color"].default_value = emis
        p.inputs["Emission Strength"].default_value = estr
    return m


def box(name, size, loc, mat, bevel=0.0, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        b = o.modifiers.new("bev", "BEVEL")
        b.width = bevel
        b.segments = 4
    o.data.materials.append(mat)
    if parent:
        o.parent = parent
    return o


# ---- floor: dark glossy, soft reflections ----------------------------------
floor_m = mat_principled("floor", (0.012, 0.013, 0.017, 1), rough=0.22, metal=0.0)
bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, 0))
bpy.context.object.data.materials.append(floor_m)

# beam: the line the answers travel along
beam_m = mat_principled("beam", (0, 0, 0, 1), emis=LENS, estr=2.2)
box("beam", (24, 0.018, 0.004), (0, 0, 0.002), beam_m)
glow_m = mat_principled("beamglow", (0, 0, 0, 1), emis=LENS, estr=0.12)
box("beamglow", (24, 0.5, 0.001), (0, 0, 0.001), glow_m)

# ---- lens: the checkpoint --------------------------------------------------
lens_glass = mat_principled("lensglass", (0.9, 0.93, 1, 1), rough=0.05, trans=1.0)
bpy.ops.mesh.primitive_torus_add(major_radius=1.05, minor_radius=0.075, major_segments=128,
                                 minor_segments=32, location=(0, 0, CARD_Z),
                                 rotation=(0, math.pi / 2, 0))
lens = bpy.context.object
lens.data.materials.append(lens_glass)
bpy.ops.object.shade_smooth()
rim_m = mat_principled("rim", (0, 0, 0, 1), emis=LENS, estr=6.0)
bpy.ops.mesh.primitive_torus_add(major_radius=0.985, minor_radius=0.006, major_segments=128,
                                 minor_segments=8, location=(0, 0, CARD_Z),
                                 rotation=(0, math.pi / 2, 0))
bpy.context.object.data.materials.append(rim_m)
# scan sheet inside the lens: flashes as each card passes
scan_m = mat_principled("scan", (0, 0, 0, 1), emis=LENS, estr=0.0)
bpy.ops.mesh.primitive_circle_add(vertices=96, radius=0.98, fill_type="NGON",
                                  location=(0, 0, CARD_Z), rotation=(0, math.pi / 2, 0))
scan = bpy.context.object
scan.data.materials.append(scan_m)
scan_m.blend_method = "BLEND"
# make the scan sheet a thin emissive film that does not block light
sn = scan_m.node_tree.nodes
st = scan_m.node_tree.links
tr = sn.new("ShaderNodeBsdfTransparent")
em = sn.new("ShaderNodeEmission")
em.inputs[0].default_value = LENS
mix = sn.new("ShaderNodeAddShader")
st.new(tr.outputs[0], mix.inputs[0])
st.new(em.outputs[0], mix.inputs[1])
st.new(mix.outputs[0], sn["Material Output"].inputs[0])
scan_em = em

# ---- card pool -------------------------------------------------------------
card_glass = mat_principled("cardglass", (0.85, 0.9, 1.0, 1), rough=0.12, trans=0.92)
LINES = [(0.70, 0.11), (0.52, -0.01), (0.62, -0.11), (0.36, -0.21)]  # (length, z offset)
POOL = 15  # multiple of PER_LOOP so a pool slot always holds the same kind of card
cards = []
for k in range(POOL):
    root = bpy.data.objects.new(f"card{k}", None)
    scn.collection.objects.link(root)
    box(f"card{k}_body", (1.06, 0.045, 0.66), (0, 0, 0), card_glass, bevel=0.03, parent=root)
    line_mats = []
    for j, (ln, dz) in enumerate(LINES):
        lm = mat_principled(f"c{k}l{j}", (0, 0, 0, 1), emis=CARD_LINE, estr=1.6)
        box(f"card{k}_l{j}", (ln, 0.004, 0.035), (-0.43 + ln / 2, -0.026, 0.1 + dz), lm,
            parent=root)
        line_mats.append(lm)
    # header dot (status light)
    dm = mat_principled(f"c{k}dot", (0, 0, 0, 1), emis=CARD_LINE, estr=2.0)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.03, depth=0.006, location=(0.42, -0.026, 0.25),
                                        rotation=(math.pi / 2, 0, 0))
    dot = bpy.context.object
    dot.data.materials.append(dm)
    dot.parent = root
    cards.append({"root": root, "lines": line_mats, "dot": dm,
                  "flag": (k % PER_LOOP) == 0})

# ---- amber tether that joins the flagged claim back to the lens ------------
teth_m = mat_principled("tether", (0, 0, 0, 1), emis=AMBER, estr=0.0)
bpy.ops.mesh.primitive_cylinder_add(radius=0.006, depth=1, location=(0, 0, 0))
tether = bpy.context.object
tether.data.materials.append(teth_m)

# ---- lights ----------------------------------------------------------------
def area(loc, rot, size, energy, color):
    light = bpy.data.lights.new("a", "AREA")
    light.size = size
    light.energy = energy
    light.color = color
    o = bpy.data.objects.new("a", light)
    o.location = loc
    o.rotation_euler = rot
    scn.collection.objects.link(o)
    return light

area((0, 4, 5), (math.radians(-40), 0, 0), 9, 260, (0.6, 0.7, 1.0))   # cool back light
area((-6, -3, 3), (math.radians(60), 0, math.radians(-60)), 4, 90, (0.8, 0.85, 1.0))
amber_light = bpy.data.lights.new("amber", "POINT")
amber_light.color = AMBER[:3]
amber_light.shadow_soft_size = 0.3
amber_obj = bpy.data.objects.new("amber", amber_light)
scn.collection.objects.link(amber_obj)

# ---- camera ----------------------------------------------------------------
cam_d = bpy.data.cameras.new("cam")
cam = bpy.data.objects.new("cam", cam_d)
scn.collection.objects.link(cam)
scn.camera = cam
if A.portrait:
    cam.location = (3.2, -7.6, 1.9)
    cam_d.lens = 38
    target = Vector((0.4, 0, 1.0))
elif A.square:
    cam.location = (3.4, -6.8, 1.6)
    cam_d.lens = 40
    target = Vector((0.2, 0, 0.75))
else:
    cam.location = (3.6, -6.4, 1.45)
    cam_d.lens = 42
    target = Vector((0.5, 0, 0.75))
cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
cam_d.dof.use_dof = True
cam_d.dof.focus_distance = (cam.location - Vector((0, 0, CARD_Z))).length
cam_d.dof.aperture_fstop = 2.2


# ---- animation -------------------------------------------------------------
def smooth(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def set_frame(f):
    T = A.frames
    t = (f - 1) / T                      # 0..1 over the loop
    shift = t * PER_LOOP * D             # conveyor advance
    scan_e = 0.0
    tether_on = None
    amber_e = 0.0
    amber_pos = (0, 0, 0)
    for k, c in enumerate(cards):
        # pool slot k holds card n where n ≡ k (mod POOL); pick the n nearest the frame
        x = k * D + shift
        x = (x - X_MIN) % (POOL * D) + X_MIN
        z, y, rx, rz, sc = CARD_Z, 0.0, 0.0, 0.0, 1.0
        line_col, line_e, dot_col, dot_e = CARD_LINE, 1.6, CARD_LINE, 2.0
        if c["flag"] and x > -0.1:
            p = (x + 0.1) / (D * 2.2)    # progress after crossing the lens
            caught = smooth(0.0, 0.12, p)
            lift = smooth(0.38, 1.0, p)  # starts once the card is clear of the lens
            fade = smooth(0.78, 1.15, p)
            z = CARD_Z + 2.6 * lift ** 1.4  # pulled up and out of frame
            y = 0.7 * lift
            x0 = x
            x = x - 0.55 * max(0.0, x0 - 1.5) * lift  # it stalls, out of the flow
            rx = math.radians(-14) * lift
            rz = math.radians(10) * lift
            sc = 1.0 - 0.15 * fade
            line_col = AMBER
            line_e = 1.6 + 5.0 * caught * (1 - fade)
            dot_col, dot_e = AMBER, 2.0 + 10 * caught * (1 - fade)
            amber_e = max(amber_e, 18 * caught * (1 - fade))
            amber_pos = (x, y - 0.5, z + 0.1)
            if 0.05 < p < 1.0:
                tether_on = (Vector((x - 0.25, y, z + 0.1)), Vector((0.0, 0.0, CARD_Z + 1.12)),
                             caught * (1 - fade))
            if fade >= 0.999:
                sc = 0.0
        # lens scan flash when any card is inside the lens
        scan_e = max(scan_e, 0.22 * max(0.0, 1 - abs(x) / 0.55) ** 2)
        r = c["root"]
        r.location = (x, y, z)
        r.rotation_euler = (rx, 0, rz)
        r.scale = (sc, sc, sc)
        hide = sc == 0.0 or x > X_MAX - 0.5
        for ch in r.children:
            ch.hide_render = hide
        # only the first ("claim") line goes amber; the rest dim
        for j, lm in enumerate(c["lines"]):
            p_ = lm.node_tree.nodes["Principled BSDF"]
            if j == 0:
                p_.inputs["Emission Color"].default_value = line_col
                p_.inputs["Emission Strength"].default_value = line_e
            else:
                p_.inputs["Emission Color"].default_value = CARD_LINE
                p_.inputs["Emission Strength"].default_value = 1.6 if line_col is CARD_LINE else 0.6
        dp = c["dot"].node_tree.nodes["Principled BSDF"]
        dp.inputs["Emission Color"].default_value = dot_col
        dp.inputs["Emission Strength"].default_value = dot_e
    scan_em.inputs[1].default_value = scan_e
    amber_light.energy = amber_e
    if amber_e > 0:
        amber_obj.location = amber_pos
    tp = teth_m.node_tree.nodes["Principled BSDF"]
    if tether_on:
        a, b, s = tether_on
        mid = (a + b) / 2
        tether.location = mid
        tether.scale = (1, 1, (a - b).length)
        tether.rotation_euler = (a - b).to_track_quat("Z", "Y").to_euler()
        tether.hide_render = False
        tp.inputs["Emission Strength"].default_value = 14 * s
    else:
        tether.hide_render = True


os.makedirs(os.path.join(A.out, "frames"), exist_ok=True)
if A.blend:
    set_frame(1)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(os.path.join(A.out, "scene.blend")))
frames = [int(s) for s in A.stills.split(",") if s] or range(1, A.frames + 1)
for f in frames:
    path = os.path.join(A.out, "frames", f"{f:04d}.png")
    if os.path.exists(path) and not A.stills:
        continue  # resumable
    set_frame(f)
    bpy.context.view_layer.update()  # bpy renders stale transforms without this
    scn.render.filepath = os.path.abspath(path)
    bpy.ops.render.render(write_still=True)
    print("frame", f, flush=True)
