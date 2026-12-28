"""Quick look at a pack: studio.py <pack.glb> <out.png> [look,look] [near|far] [yaw deg] [zoom: full|face|waist] [WxH] [samples]"""
import sys, json, struct, math
import bpy, numpy as np
a = sys.argv[1:] + [None] * 8
glb, out, names, lod, yaw, zoom, res, spp = a[0], a[1], a[2], a[3] or "near", float(a[4] or 25), a[5] or "full", a[6] or "800x500", int(a[7] or 16)
b = open(glb, "rb").read()
n = struct.unpack("<I", b[12:16])[0]
j = json.loads(b[20:20 + n])
data = b[28 + n:]
def acc(i):
    A = j["accessors"][i]; v = j["bufferViews"][A["bufferView"]]
    dt = {5122: "<i2", 5120: "i1", 5121: "u1", 5123: "<u2"}[A["componentType"]]; c = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[A["type"]]
    st = v.get("byteStride", np.dtype(dt).itemsize * c)
    raw = np.frombuffer(data, "u1", v["byteLength"], v["byteOffset"]).reshape(-1, st)
    return np.frombuffer(raw[:, :np.dtype(dt).itemsize * c].tobytes(), dt).reshape(-1, c)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
mat = bpy.data.materials.new("people"); mat.use_nodes = True
nt = mat.node_tree; p = nt.nodes["Principled BSDF"]
at = nt.nodes.new("ShaderNodeVertexColor"); at.layer_name = "Col"; nt.links.new(at.outputs[0], p.inputs["Base Color"]); p.inputs["Roughness"].default_value = 0.6
looks = [l["name"] for l in j["extras"]["looks"]]
sel = names.split(",") if names and names != "all" else looks
TINT = [(.16, .24, .36), (.62, .52, .40), (.75, .8, .86), (.45, .30, .33), (.20, .25, .22), (.55, .50, .22), (.14, .14, .18), (1, 1, 1), (.25, .35, .42), (.42, .22, .26)]
LEG = (.13, .14, .17)
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
for k, nm in enumerate(sel):
    m = next(m for m in j["meshes"] if m["name"] == f"{nm}_{lod}")["primitives"][0]; A = m["attributes"]
    P = acc(A["POSITION"]) / 32767 * 2.2; T = acc(m["indices"]).reshape(-1, 3); C = acc(A["COLOR_0"])[:, :3] / 255.; U = acc(A["TEXCOORD_0"]) / 255.; N = acc(A["NORMAL"]) / 127.
    t = U[:, 1:2]
    C = lin(C) * np.where(t > .75, lin(np.array(TINT[looks.index(nm)])), np.where(t > .25, lin(np.array(LEG)), 1))
    me = bpy.data.meshes.new(nm); Q = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1); me.from_pydata(Q.tolist(), [], T.tolist())
    me.shade_smooth(); NN = np.stack([N[:, 0], -N[:, 2], N[:, 1]], 1); me.normals_split_custom_set_from_vertices((NN / np.linalg.norm(NN, axis=1, keepdims=True)).tolist())
    ca = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT"); ca.data.foreach_set("color", np.concatenate([C, np.ones((len(C), 1))], 1).ravel())
    me.materials.append(mat); o = bpy.data.objects.new(nm, me); sc.collection.objects.link(o)
    o.location.x = (k - (len(sel) - 1) / 2) * 1.15; o.rotation_euler.z = math.radians(yaw)
g = bpy.data.meshes.new("g"); g.from_pydata([(-20, -20, 0), (20, -20, 0), (20, 20, 0), (-20, 20, 0)], [], [(0, 1, 2, 3)]); gm = bpy.data.materials.new("g"); gm.use_nodes = True
gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.03, .035, .04, 1); gm.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = .25; g.materials.append(gm)
sc.collection.objects.link(bpy.data.objects.new("g", g))
from mathutils import Vector
def area(loc, tgt, e, s, col):
    l = bpy.data.lights.new("a", "AREA"); l.energy, l.size, l.color = e, s, col; o = bpy.data.objects.new("a", l); o.location = loc; sc.collection.objects.link(o)
    o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
area((-3, -4, 3.5), (0, 0, 1.1), 260, 1.6, (1, .86, .7)); area((4, -2, 2.6), (0, 0, 1.1), 110, 1.5, (.65, .8, 1)); area((0, 4, 3.5), (0, 0, 1.2), 260, 1.5, (.8, .9, 1))
w = bpy.data.worlds.new("w"); w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.05, .06, .08, 1); sc.world = w
W, H = map(int, res.split("x")); asp = W / H
c = bpy.data.cameras.new("c"); co = bpy.data.objects.new("c", c); sc.collection.objects.link(co); sc.camera = co; c.lens = 70; c.sensor_fit = 'HORIZONTAL'
width = max(1.15 * len(sel), 1.0)
tall = max(next(l["height"] for l in j["extras"]["looks"] if l["name"] == s) for s in sel)
hgt, tz = {"full": (tall * 1.12, tall * .5), "face": (.36, tall - .135), "waist": (.95, tall - .42)}[zoom]
hgt = max(hgt, width / asp if zoom == "full" else 0)
d = hgt / (36 / asp / 70)
co.location = (0, -d, tz + .05 * d); co.rotation_euler = (Vector((0, 0, tz)) - co.location).to_track_quat("-Z", "Y").to_euler()
sc.render.engine = "CYCLES"; sc.cycles.samples = spp; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.filepath = out; sc.view_settings.view_transform = "AgX"
bpy.ops.render.render(write_still=True)
