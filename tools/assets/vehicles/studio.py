"""Look at one vehicle by itself on a wet road under street-like lamps, with the film materials.

    flock /tmp/ember-look.lock ~/.cache/ember-local/py/bin/python tools/assets/vehicles/studio.py <name> <out.png> [front|side|rear|nose|...] [WxH] [spp] [paint hex]
"""
import math
import os
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..", "..", "..")
sys.path[:0] = [os.path.join(ROOT, "sandbox", "living")]
import look_vehicles  # noqa: E402

VIEWS = {  # eye, target, vertical fov
    "front": ((5.2, -3.6, 1.45), (0.35, 0.05, 0.68), 27), "side": ((0.1, -8.0, 1.25), (0, 0, 0.75), 22), "rear": ((-5.0, -3.4, 1.55), (-0.35, 0, 0.7), 27),
    "left": ((4.6, 4.4, 1.6), (0.2, 0, 0.7), 27), "nose": ((4.0, -1.5, 0.95), (1.8, -0.25, 0.65), 28), "door": ((0.9, -3.0, 1.35), (0.0, -0.5, 0.85), 34), "tail": ((-3.9, -1.4, 1.1), (-2.0, -0.2, 0.7), 28), "ws": ((3.2, -1.6, 1.9), (0.5, 0, 1.15), 28), "top": ((5, -4, 5), (0, 0, 0.6), 26)}
name, out = sys.argv[1:3]
view = sys.argv[3] if len(sys.argv) > 3 else "front"
w, h = (int(v) for v in (sys.argv[4] if len(sys.argv) > 4 else "800x450").split("x"))
spp = int(sys.argv[5]) if len(sys.argv) > 5 else 24
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "src", "living", "assets", "veh-%s.glb" % name))
D = bpy.data.objects
for o in D:  # metres in object space, as in the film export
    if o.type == "MESH":
        o.data.transform(o.matrix_world)
        o.matrix_world.identity()
        o.scale = (1, 1, 1)
hide = (["far"] if view != "far" else ["near"]) + ["plate_1", "plate_2", "plate_3"]
for o in hide:
    D[o].hide_render = True
axF, axR, track, wr = D["near"]["axles"]
wh = D["wheel"]
for x in (axF, axR):
    for s in (1, -1):
        c = wh.copy()
        sc.collection.objects.link(c)
        c.rotation_mode = "XYZ"
        c.location, c.rotation_euler = (x, s * track, wr), (0, 0.3, 0 if s > 0 else math.pi)
wh.hide_render = True
if len(sys.argv) > 6:
    v = [((c / 255 + 0.055) / 1.055) ** 2.4 for c in bytes.fromhex(sys.argv[6])]
    for m in (("veh.paint", "veh.roof") if name in ("saloon", "estate") else ("veh.paint",)):
        if m in bpy.data.materials:
            bpy.data.materials[m].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*v, 1)
if os.environ.get("LIGHT") != "1":  # LIGHT=1: the browser's version of the model with the film's materials
    import film
    look_vehicles.CUT.append(1)
    full = film.model(name)
    by_mat = {m.name: m for m in bpy.data.materials}
    for node in ("near", "wheel", "plate_0"):
        users = [o for o in sc.objects if o.data == D[node].data] if node == "wheel" else [D[node]]
        for (k, m), me in full.items():
            if k != node:
                continue
            me = me.copy()
            me.materials.append(by_mat.get("veh." + m) or bpy.data.materials.new("veh." + m))
            for u in users:
                c = bpy.data.objects.new("full", me)
                c.matrix_world, c.hide_render = u.matrix_basis.copy(), u is wh
                sc.collection.objects.link(c)
        for u in users:
            u.hide_render = True
look_vehicles.apply({}, sc)

bpy.ops.mesh.primitive_plane_add(size=60)
g = bpy.data.materials.new("floor")
g.use_nodes = True
p = g.node_tree.nodes["Principled BSDF"]
p.inputs["Base Color"].default_value = (0.02, 0.02, 0.022, 1)
p.inputs["Roughness"].default_value = 0.28
bpy.context.object.data.materials.append(g)


def area(at, to, size, power, col):
    li = bpy.data.lights.new("a", "AREA")
    li.size, li.size_y, li.shape, li.energy, li.color = size[0], size[1], "RECTANGLE", power, col
    ob = bpy.data.objects.new("a", li)
    ob.location = at
    ob.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(ob)


area((2, -7, 5), (0, 0, 0.5), (6, 1.2), 420, (1.0, 0.82, 0.58))
area((-3, 7, 4), (0, 0, 0.6), (7, 1.5), 260, (0.65, 0.82, 1.0))
area((8, 2, 5), (0, 0, 0.5), (2, 2), 260, (1.0, 0.9, 0.75))
area((-8, -3, 3), (0, 0, 0.6), (3, 1), 120, (1.0, 0.35, 0.25))
wd = bpy.data.worlds.new("w")
wd.use_nodes = True
wd.node_tree.nodes["Background"].inputs[0].default_value = (0.05, 0.065, 0.085, 1)
wd.node_tree.nodes["Background"].inputs[1].default_value = 0.6
sc.world = wd
eye, at, fov = VIEWS["front" if view == "far" else view]
if name == "minibus":
    eye, at = Vector(eye) * 1.35, Vector(at) + Vector((0, 0, 0.5))
    eye.z = min(eye.z, 1.75) if view != "top" else eye.z
cam = bpy.data.cameras.new("c")
cam.sensor_fit, cam.angle_y = "VERTICAL", math.radians(fov)
co = bpy.data.objects.new("c", cam)
co.location = eye
co.rotation_euler = (Vector(at) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()
sc.collection.objects.link(co)
sc.camera = co
sc.render.engine = "CYCLES"
sc.cycles.samples, sc.cycles.max_bounces, sc.cycles.use_denoising = spp, 4, True
sc.cycles.transparent_max_bounces = 12
sc.cycles.sample_clamp_indirect = 4
sc.view_settings.view_transform = "AgX"
sc.view_settings.exposure = 0.6
sc.render.resolution_x, sc.render.resolution_y, sc.render.filepath = w, h, os.path.abspath(out)
if spp:
    bpy.ops.render.render(write_still=True)
