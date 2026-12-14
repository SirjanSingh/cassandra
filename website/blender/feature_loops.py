"""Cassandra feature-card loops (square, seamless), same look as the hero.

  reads   - "Reads every tool output": a scan line sweeps a JSON card; the key value lights up.
  checks  - "Checks each claim": answer card and tool card face each other; links join
            matching lines (cool), the last pair does not match and turns amber.
  holds   - "Flags it before your user sees it": an answer slides toward a glass pane,
            the pane turns amber, and the answer is held back and returned.

    python feature_loops.py --which reads --out build/feat-reads --res 800 --samples 20
    python feature_loops.py --which checks --stills 1,60 --res 400
"""
import argparse
import math
import os
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
ap = argparse.ArgumentParser()
ap.add_argument("--which", choices=["reads", "checks", "holds"], required=True)
ap.add_argument("--out", default=None)
ap.add_argument("--res", type=int, default=800)
ap.add_argument("--samples", type=int, default=20)
ap.add_argument("--frames", type=int, default=150)
ap.add_argument("--gpu", action="store_true", help="render on an NVIDIA GPU (OptiX, else CUDA)")
ap.add_argument("--stills", default="")
A = ap.parse_args(argv)
A.out = A.out or f"build/feat-{A.which}"

LINE = (0.62, 0.72, 0.95, 1)
COOL = (0.55, 0.70, 1.00, 1)
AMBER = (1.00, 0.46, 0.06, 1)
GREEN = (0.45, 0.85, 0.62, 1)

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
scn.view_settings.view_transform = "AgX"
scn.view_settings.look = "AgX - Punchy"
scn.render.resolution_x = scn.render.resolution_y = A.res
scn.render.fps = 30
world = bpy.data.worlds.new("w")
scn.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.010, 0.012, 0.020, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 0.6


def mat(name, base=(0, 0, 0, 1), rough=0.3, trans=0.0, emis=None, estr=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = base
    p.inputs["Roughness"].default_value = rough
    p.inputs["Transmission Weight"].default_value = trans
    if emis:
        p.inputs["Emission Color"].default_value = emis
        p.inputs["Emission Strength"].default_value = estr
    return m


def glow_mat(name, col):
    """Additive emission film: light without a solid surface."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.type != "OUTPUT_MATERIAL":
            nt.nodes.remove(n)
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    em = nt.nodes.new("ShaderNodeEmission")
    em.name = "Principled BSDF"  # so emis() can drive it
    em.inputs[0].default_value = col
    add = nt.nodes.new("ShaderNodeAddShader")
    nt.links.new(tr.outputs[0], add.inputs[0])
    nt.links.new(em.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], nt.nodes["Material Output"].inputs[0])
    return m


def emis(m, col=None, s=None):
    p = m.node_tree.nodes["Principled BSDF"]
    if p.type == "EMISSION":
        if col is not None:
            p.inputs[0].default_value = col
        if s is not None:
            p.inputs[1].default_value = s
        return
    if col is not None:
        p.inputs["Emission Color"].default_value = col
    if s is not None:
        p.inputs["Emission Strength"].default_value = s


def box(size, loc, m, bevel=0.0, parent=None, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        b = o.modifiers.new("b", "BEVEL")
        b.width, b.segments = bevel, 4
    o.data.materials.append(m)
    if parent:
        o.parent = parent
    return o


GLASS = mat("glass", (0.85, 0.9, 1.0, 1), rough=0.12, trans=0.92)
floor = mat("floor", (0.012, 0.013, 0.017, 1), rough=0.25)
bpy.ops.mesh.primitive_plane_add(size=40)
bpy.context.object.data.materials.append(floor)


def card(name, loc, lines, w=1.3, h=1.6, rot=(0, 0, 0)):
    """Upright glass card facing -y; lines = list of (length, z) in card space."""
    root = bpy.data.objects.new(name, None)
    scn.collection.objects.link(root)
    root.location = loc
    root.rotation_euler = rot
    box((w, 0.05, h), (0, 0, 0), GLASS, bevel=0.035, parent=root)
    mats = []
    for j, (ln, z) in enumerate(lines):
        m = mat(f"{name}l{j}", emis=LINE, estr=1.5)
        box((ln, 0.004, 0.045), (-w / 2 + 0.14 + ln / 2, -0.03, z), m, parent=root)
        mats.append(m)
    return root, mats


def area(loc, rot, size, energy, color=(0.7, 0.78, 1.0)):
    light = bpy.data.lights.new("a", "AREA")
    light.size, light.energy, light.color = size, energy, color
    o = bpy.data.objects.new("a", light)
    o.location, o.rotation_euler = loc, rot
    scn.collection.objects.link(o)
    return light


area((0, 3, 4.5), (math.radians(-40), 0, 0), 7, 200)
area((-4, -3, 3), (math.radians(60), 0, math.radians(-55)), 3, 70, (0.85, 0.88, 1.0))

cam_d = bpy.data.cameras.new("cam")
cam = bpy.data.objects.new("cam", cam_d)
scn.collection.objects.link(cam)
scn.camera = cam
cam_d.lens = 50
cam_d.dof.use_dof = True
cam_d.dof.aperture_fstop = 2.8


def aim(loc, target):
    cam.location = loc
    cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    cam_d.dof.focus_distance = (Vector(loc) - Vector(target)).length


def ss(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def bump(a, b, c, d, x):
    """0 -> 1 between a..b, hold, 1 -> 0 between c..d (keeps loops seamless)."""
    return ss(a, b, x) * (1 - ss(c, d, x))


def link(m):
    bpy.ops.mesh.primitive_cylinder_add(radius=0.008, depth=1)
    o = bpy.context.object
    o.data.materials.append(m)
    return o


def place_link(o, a, b, s):
    a, b = Vector(a), Vector(b)
    if s <= 0.001:
        o.hide_render = True
        return
    o.hide_render = False
    end = a + (b - a) * s
    o.location = (a + end) / 2
    o.scale = (1, 1, max(1e-4, (end - a).length))
    o.rotation_euler = (end - a).to_track_quat("Z", "Y").to_euler()


# ---------------------------------------------------------------------------
if A.which == "reads":
    lines = [(0.35, 0.58), (0.80, 0.42), (0.62, 0.26), (0.92, 0.10), (0.48, -0.06),
             (0.70, -0.22), (0.30, -0.38), (0.56, -0.54)]
    root, lm = card("json", (0, 0, 1.0), lines)
    KEY = 3                                     # the value that matters
    scan_m = glow_mat("scan", COOL)
    scan = box((1.5, 0.004, 0.008), (0, -0.07, 1.0), scan_m)
    glow_m = glow_mat("glow", COOL)
    glow = box((1.3, 0.001, 0.16), (0, -0.065, 1.0), glow_m)
    aim((1.5, -4.9, 1.45), (0, 0, 1.0))
    cam_d.lens = 68

    def frame(f):
        t = (f - 1) / A.frames
        sweep = ss(0.08, 0.62, t)                         # scan top -> bottom
        z = 1.0 + 0.72 - 1.44 * sweep
        vis = bump(0.04, 0.1, 0.6, 0.68, t)
        scan.location.z = glow.location.z = z
        emis(scan_m, s=6 * vis)
        emis(glow_m, s=0.07 * vis)
        for j, m in enumerate(lm):
            lz = 1.0 + lines[j][1]
            hit = max(0.0, 1 - abs(lz - z) / 0.12) * vis
            if j == KEY:
                lit = bump(0.0, 0.05, 0.86, 0.98, t - (0.08 + 0.54 * (0.8 - lines[j][1]) / 1.6))
                emis(m, (0.25, 0.48, 1.0, 1), 1.5 + 4 * lit + 3 * hit)
            else:
                emis(m, LINE, 1.5 + 3 * hit)
        root.rotation_euler.z = math.radians(-6 + 4 * math.sin(2 * math.pi * t))

elif A.which == "checks":
    L = [(0.80, 0.45), (0.60, 0.15), (0.90, -0.15), (0.50, -0.45)]
    R = [(0.70, 0.45), (0.85, 0.15), (0.55, -0.15), (0.75, -0.45)]
    lroot, lm = card("ans", (-1.0, 0, 1.0), L, rot=(0, 0, math.radians(18)))
    rroot, rm = card("tool", (1.0, 0, 1.0), R, rot=(0, 0, math.radians(-18)))
    bpy.context.view_layer.update()
    links = []
    for j in range(4):
        m = mat(f"lk{j}", emis=COOL, estr=0)
        links.append((link(m), m))
    aim((0, -5.2, 1.7), (0, 0, 1.0))

    def frame(f):
        t = (f - 1) / A.frames
        bpy.context.view_layer.update()
        for j in range(4):
            o, m = links[j]
            start = 0.06 + j * 0.12
            s = ss(start, start + 0.1, t) * (1 - ss(0.88, 0.97, t))
            a = lroot.matrix_world @ Vector((-0.65 + 0.14 + L[j][0], -0.03, L[j][1]))
            b = rroot.matrix_world @ Vector((-0.65 + 0.14, -0.03, R[j][1]))
            place_link(o, a, b, s)
            bad = j == 3
            col = AMBER if bad else COOL
            done = ss(start + 0.1, start + 0.14, t) * (1 - ss(0.88, 0.97, t))
            emis(m, col, 5 * s)
            emis(lm[j], col if (bad and done > 0) else LINE, 1.5 + (5 if bad else 2) * done)
            emis(rm[j], col if (bad and done > 0) else LINE, 1.5 + (5 if bad else 2) * done)
        lroot.location.z = rroot.location.z = 1.0 + 0.03 * math.sin(2 * math.pi * t)

else:  # holds
    pane_m = mat("pane", (0.9, 0.93, 1, 1), rough=0.08, trans=1.0)
    pane = box((0.04, 2.0, 2.0), (0.55, 0, 1.0), pane_m, bevel=0.02)
    edge_m = mat("edge", emis=COOL, estr=3)
    for z in (0.0, 2.0):
        box((0.02, 2.0, 0.012), (0.55, 0, z + (0.006 if z == 0 else -0.006)), edge_m)
    for y in (-1.0, 1.0):
        box((0.02, 0.012, 2.0), (0.55, y, 1.0), edge_m)
    lines = [(0.6, 0.18), (0.42, 0.04), (0.5, -0.10)]
    root, lm = card("msg", (-1.6, 0, 1.0), lines, w=0.9, h=0.6)
    aim((-0.6, -5.4, 1.9), (0.2, 0, 1.0))

    def frame(f):
        t = (f - 1) / A.frames
        go = ss(0.05, 0.38, t)                     # approach
        back = ss(0.62, 0.95, t)                   # returned to sender
        x = -1.6 + 1.45 * go - 1.45 * back
        hit = bump(0.36, 0.42, 0.62, 0.8, t)
        root.location.x = x - 0.04 * hit
        root.rotation_euler.z = math.radians(8 * hit)
        emis(edge_m, AMBER if hit > 0.02 else COOL, 3 + 7 * hit)
        emis(lm[0], AMBER if hit > 0.02 else LINE, 1.5 + 5 * hit)
        for m in lm[1:]:
            emis(m, LINE, 1.5 - 0.8 * hit)


os.makedirs(os.path.join(A.out, "frames"), exist_ok=True)
frames = [int(s) for s in A.stills.split(",") if s] or range(1, A.frames + 1)
for f in frames:
    path = os.path.join(A.out, "frames", f"{f:04d}.png")
    if os.path.exists(path) and not A.stills:
        continue
    frame(f)
    bpy.context.view_layer.update()  # bpy renders stale transforms without this
    scn.render.filepath = os.path.abspath(path)
    bpy.ops.render.render(write_still=True)
    print("frame", f, flush=True)
