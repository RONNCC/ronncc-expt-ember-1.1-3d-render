"""Render pose.mjs output: studio_pose.py <in.json> <out.png> <x,y,z camera> <x,y,z target> <lens mm> [WxH] [samples]   (three.js axes, y up)"""
import json, os, sys
import bpy, numpy as np
from mathutils import Vector
src, out, cam, tgt, lens = sys.argv[1:6]
W, H = map(int, (sys.argv[6] if len(sys.argv) > 6 else "800x480").split("x")); spp = int(sys.argv[7]) if len(sys.argv) > 7 else 12
cv = lambda s: Vector((lambda x, y, z: (x, -z, y))(*map(float, s.split(","))))
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
mat = bpy.data.materials.new("people"); mat.use_nodes = True; nt = mat.node_tree; p = nt.nodes["Principled BSDF"]
at = nt.nodes.new("ShaderNodeVertexColor"); at.layer_name = "Col"; nt.links.new(at.outputs[0], p.inputs["Base Color"]); p.inputs["Roughness"].default_value = .55
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../sandbox/living"))
import look_people  # the film materials
um = mat.copy(); um.name = "ped_umbrella"; fr = mat.copy(); fr.name = "frame"
fr.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = .3; fr.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = .6
if os.environ.get("PLAIN") is None:
    look_people.people(mat); look_people.umbrella(um)
for k, o in enumerate(json.load(open(src))):
    P = np.array(o["pos"]).reshape(-1, 3); C = np.array(o["col"]).reshape(-1, 3); T = np.array(o["idx"]).reshape(-1, 3)
    me = bpy.data.meshes.new(str(k)); me.from_pydata(np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1).tolist(), [], T.tolist()); me.shade_smooth()
    ca = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT"); ca.data.foreach_set("color", np.concatenate([C, np.ones((len(C), 1))], 1).ravel()); me.materials.append(um if o.get('cloth') else mat if 'kind' in o else fr)
    if 'kind' in o:
        uv = me.uv_layers.new(name='UVMap'); vi = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', vi); q = np.zeros((len(vi), 2)); q[:, 0] = np.array(o['kind'])[vi] / 16; uv.data.foreach_set('uv', q.ravel())
    sc.collection.objects.link(bpy.data.objects.new(str(k), me))
g = bpy.data.meshes.new("g"); g.from_pydata([(-20, -20, 0), (20, -20, 0), (20, 20, 0), (-20, 20, 0)], [], [(0, 1, 2, 3)]); gm = bpy.data.materials.new("g"); gm.use_nodes = True
b = gm.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (.05, .055, .06, 1); b.inputs["Roughness"].default_value = .3; g.materials.append(gm); sc.collection.objects.link(bpy.data.objects.new("g", g))
def area(loc, e, s, col):
    l = bpy.data.lights.new("a", "AREA"); l.energy, l.size, l.color = e, s, col; o = bpy.data.objects.new("a", l); o.location = loc; sc.collection.objects.link(o)
    o.rotation_euler = (Vector((0, 0, 1.1)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
area((-3, -4, 3.5), 300, 1.6, (1, .86, .7)); area((4, -2, 2.6), 130, 1.5, (.65, .8, 1)); area((0, 4, 3.5), 260, 1.5, (.8, .9, 1))
w = bpy.data.worlds.new("w"); w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.08, .09, .11, 1); sc.world = w
c = bpy.data.cameras.new("c"); co = bpy.data.objects.new("c", c); sc.collection.objects.link(co); sc.camera = co; c.lens = float(lens); c.sensor_fit = "HORIZONTAL"
co.location = cv(cam); co.rotation_euler = (cv(tgt) - cv(cam)).to_track_quat("-Z", "Y").to_euler()
sc.render.engine = "CYCLES"; sc.cycles.samples = spp; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.filepath = out
bpy.ops.render.render(write_still=True)
