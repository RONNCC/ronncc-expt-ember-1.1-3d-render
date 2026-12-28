"""Look at posed people with the film materials: studio.py <in.json of pose.mjs> <out.png> <view> [<view> ...]
A view is "camera x,y,z:target x,y,z:lens mm" (three.js axes, y up); views are put side by side. RES=440x500 SPP=16 PLAIN=1 (grey)."""
import json, os, sys
import bpy, numpy as np
from mathutils import Vector
src, out, *views = sys.argv[1:]
W, H = map(int, os.environ.get("RES", "440x500").split("x"))
cv = lambda s: Vector((lambda x, y, z: (x, -z, y))(*map(float, s.split(","))))
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene


def material(name, rough, metal=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; p = nt.nodes["Principled BSDF"]
    at = nt.nodes.new("ShaderNodeVertexColor"); at.layer_name = "Col"; nt.links.new(at.outputs[0], p.inputs["Base Color"])
    p.inputs["Roughness"].default_value, p.inputs["Metallic"].default_value = rough, metal
    return m


mat, um, fr = material("people", .55), material("ped_umbrella", .5), material("frame", .3, .6)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../sandbox/living"))
import look_people  # noqa: E402  the film materials
if not os.environ.get("PLAIN"):
    look_people.people(mat); look_people.umbrella(um)
for k, o in enumerate(json.load(open(src))):
    P, C, T = np.array(o["pos"]).reshape(-1, 3), np.array(o["col"]).reshape(-1, 3), np.array(o["idx"]).reshape(-1, 3)
    me = bpy.data.meshes.new(str(k)); me.from_pydata(np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1).tolist(), [], T.tolist()); me.shade_smooth()
    ca = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT"); ca.data.foreach_set("color", np.concatenate([C, np.ones((len(C), 1))], 1).ravel())
    me.materials.append(um if o.get("cloth") else mat if "kind" in o else fr)
    if "kind" in o:
        N = np.array(o["nrm"]).reshape(-1, 3); me.normals_split_custom_set_from_vertices(np.stack([N[:, 0], -N[:, 2], N[:, 1]], 1).tolist())
        vi = np.empty(len(me.loops), int); me.loops.foreach_get("vertex_index", vi)
        q = np.zeros((len(vi), 2)); q[:, 0] = np.array(o["kind"])[vi] / 16
        for name, uv in (("UVMap", q), ("UVMap.001", (np.array(o["uv1"]).reshape(-1, 2) * (1, -1) + (0, 1))[vi])):
            me.uv_layers.new(name=name).data.foreach_set("uv", uv.ravel())
    sc.collection.objects.link(bpy.data.objects.new(str(k), me))
g = bpy.data.meshes.new("g"); g.from_pydata([(-20, -20, 0), (20, -20, 0), (20, 20, 0), (-20, 20, 0)], [], [(0, 1, 2, 3)]); gm = bpy.data.materials.new("g"); gm.use_nodes = True
b = gm.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (.05, .055, .06, 1); b.inputs["Roughness"].default_value = .3; g.materials.append(gm); sc.collection.objects.link(bpy.data.objects.new("g", g))


def area(loc, e, s, col):
    l = bpy.data.lights.new("a", "AREA"); l.energy, l.size, l.color = e, s, col; o = bpy.data.objects.new("a", l); o.location = loc; sc.collection.objects.link(o)
    o.rotation_euler = (Vector((0, 0, 1.1)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()


area((-3, -4, 3.5), 300, 1.6, (1, .86, .7)); area((4, -2, 2.6), 130, 1.5, (.65, .8, 1)); area((0, 4, 3.5), 260, 1.5, (.8, .9, 1))
w = bpy.data.worlds.new("w"); w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.08, .09, .11, 1); sc.world = w
c = bpy.data.cameras.new("c"); co = bpy.data.objects.new("c", c); sc.collection.objects.link(co); sc.camera = co; c.sensor_fit = "VERTICAL"; c.sensor_height = 24
sc.render.engine = "CYCLES"; sc.cycles.samples = int(os.environ.get("SPP", 16)); sc.cycles.use_denoising = True; sc.cycles.transparent_max_bounces = 24
sc.render.use_persistent_data = True; sc.render.resolution_x, sc.render.resolution_y = W, H
tiles = []
for i, v in enumerate(views):
    a, t, lens = v.split(":")
    co.location = cv(a); co.rotation_euler = (cv(t) - cv(a)).to_track_quat("-Z", "Y").to_euler(); c.lens = float(lens)
    sc.render.filepath = f"{out}.{i}.png"; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(f"{out}.{i}.png"); px = np.empty(W * H * 4, "f4"); im.pixels.foreach_get(px); tiles.append(px.reshape(H, W, 4)); os.remove(f"{out}.{i}.png")
A = np.concatenate(tiles, 1); im = bpy.data.images.new("o", A.shape[1], H); im.pixels.foreach_set(A.ravel()); im.filepath_raw = out; im.file_format = "PNG"; im.save()
