"""Build the Cassandra loupe in Blender, export it as GLB and render a transparent poster.

Run headless (no .blend needed):
  blender --background --factory-startup --python-use-system-env --python site/blender/loupe.py -- <out_dir>
  then compress: npx @gltf-transform/cli meshopt <out_dir>/loupe.glb <out_dir>/loupe.glb

Outputs in <out_dir>:
  loupe.glb          the model the site's Three.js hero loads (Y-up, ~2.3 units across)
  loupe-poster.png   transparent render, used when WebGL is off or motion is reduced
"""
import math
import sys
from pathlib import Path

import bmesh
import bpy

OUT = Path(sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else ".").resolve()
OUT.mkdir(parents=True, exist_ok=True)

GRAPHITE = (0.105, 0.115, 0.135, 1.0)   # satin graphite bezel (linear)
GRAPHITE_DARK = (0.030, 0.034, 0.042, 1.0)
RED = (0.78, 0.055, 0.025, 1.0)          # --red, #e5422b

# ---------------------------------------------------------------- reset
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def material(name, color, metallic=0.0, rough=0.4, transmission=0.0, ior=1.45, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = color
    p.inputs["Metallic"].default_value = metallic
    p.inputs["Roughness"].default_value = rough
    p.inputs["IOR"].default_value = ior
    p.inputs["Transmission Weight"].default_value = transmission
    p.inputs["Coat Weight"].default_value = coat
    return m


M_BODY = material("body", GRAPHITE, metallic=1.0, rough=0.3, coat=0.5)
M_KNURL = material("knurl", GRAPHITE_DARK, metallic=1.0, rough=0.42)
M_ACCENT = material("accent", RED, metallic=0.1, rough=0.32)
M_GLASS = material("lens", (0.96, 0.98, 1.0, 1.0), rough=0.0, transmission=1.0, ior=1.5)


def link(obj):
    bpy.context.collection.objects.link(obj)
    return obj


def lathe(name, profile, steps=160):
    """Spin a closed (r, z) profile around Z into a solid of revolution."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    verts = [bm.verts.new((r, 0.0, z)) for r, z in profile]
    edges = [bm.edges.new((verts[i], verts[(i + 1) % len(verts)])) for i in range(len(verts))]
    bmesh.ops.spin(
        bm, geom=verts + edges, cent=(0, 0, 0), axis=(0, 0, 1),
        angle=math.tau, steps=steps, use_merge=True,
    )
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    for poly in me.polygons:
        poly.use_smooth = True
    return link(bpy.data.objects.new(name, me))


# ---------------------------------------------------------------- body (bezel + barrel)
# Keep identical to PROFILE in site/src/hero3d.ts (the procedural web fallback).
PROFILE = [
    (0.975, 0.075), (1.035, 0.085), (1.062, 0.062), (1.062, -0.018), (1.042, -0.036),
    (1.042, -0.205), (1.058, -0.222), (1.058, -0.26), (0.95, -0.26), (0.95, -0.045),
    (0.975, -0.03),
]
body = lathe("body", PROFILE, steps=192)
body.data.materials.append(M_BODY)

# ---------------------------------------------------------------- knurled grip
knurl_me = bpy.data.meshes.new("knurl")
bm = bmesh.new()
N = 180
for i in range(N):
    a = i / N * math.tau
    res = bmesh.ops.create_cube(bm, size=1.0)
    vs = res["verts"]
    bmesh.ops.scale(bm, vec=(0.016, 0.014, 0.13), verts=vs)
    bmesh.ops.rotate(
        bm, cent=(0, 0, 0), verts=vs,
        matrix=__import__("mathutils").Matrix.Rotation(a, 3, "Z"),
    )
    bmesh.ops.translate(bm, vec=(math.cos(a) * 1.046, math.sin(a) * 1.046, -0.12), verts=vs)
bm.to_mesh(knurl_me)
bm.free()
knurl = link(bpy.data.objects.new("knurl", knurl_me))
knurl.data.materials.append(M_KNURL)

# ---------------------------------------------------------------- red index ring
# inlaid in the top of the bezel: the logo's circle and red line
bpy.ops.mesh.primitive_torus_add(
    major_radius=1.005, minor_radius=0.0075, major_segments=192, minor_segments=10,
    location=(0, 0, 0.082),
)
accent = bpy.context.active_object
accent.name = "accent"
accent.data.materials.append(M_ACCENT)
bpy.ops.object.shade_smooth()

# ---------------------------------------------------------------- lens (biconvex)
bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=32, radius=1.0, location=(0, 0, 0.02))
lens = bpy.context.active_object
lens.name = "lens"
lens.scale = (0.975, 0.975, 0.115)
bpy.ops.object.transform_apply(scale=True)
bpy.ops.object.shade_smooth()
lens.data.materials.append(M_GLASS)

# ---------------------------------------------------------------- export GLB
for o in bpy.data.objects:
    o.select_set(o.type == "MESH")
bpy.ops.export_scene.gltf(
    filepath=str(OUT / "loupe.glb"), export_format="GLB", use_selection=True,
    export_apply=True, export_yup=True, export_texcoords=False,
)

# ---------------------------------------------------------------- poster render
group = bpy.data.objects.new("rig", None)
link(group)
for o in (body, knurl, accent, lens):
    o.parent = group
# seen the way the hero's camera sees it: from about 62 degrees above the desk
group.rotation_euler = (math.radians(58), math.radians(-6), math.radians(4))

cam_data = bpy.data.cameras.new("cam")
cam_data.lens = 85
cam = link(bpy.data.objects.new("cam", cam_data))
cam.location = (0, -7.6, 0.6)
cam.rotation_euler = (math.radians(86), 0, 0)
scene.camera = cam


def area(name, loc, rot, size, power, color=(1, 1, 1)):
    d = bpy.data.lights.new(name, "AREA")
    d.size, d.energy, d.color = size, power, color
    o = link(bpy.data.objects.new(name, d))
    o.location, o.rotation_euler = loc, [math.radians(v) for v in rot]


area("key", (-3.5, -4.0, 4.5), (50, 0, -40), 4.0, 900)
area("rim", (3.8, 2.5, 2.0), (-70, 0, 125), 2.5, 700, (1.0, 0.93, 0.88))
area("fill", (3.0, -4.0, -1.0), (100, 0, 35), 5.0, 180, (0.85, 0.9, 1.0))

world = bpy.data.worlds.new("world")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.75, 0.76, 0.77, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.35

scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
for backend in ("OPTIX", "CUDA"):
    try:
        prefs.compute_device_type = backend
        prefs.get_devices()
        if any(d.type == backend for d in prefs.devices):
            for d in prefs.devices:
                d.use = d.type == backend
            scene.cycles.device = "GPU"
            break
    except TypeError:
        continue
scene.cycles.samples = 96
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.cycles.film_transparent_glass = True  # the lens shows the page under it
scene.render.resolution_x = scene.render.resolution_y = 900
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "AgX"
scene.render.filepath = str(OUT / "loupe-poster.png")
bpy.ops.render.render(write_still=True)
print("CASSANDRA-LOUPE-DONE", OUT, "device:", scene.cycles.device)
