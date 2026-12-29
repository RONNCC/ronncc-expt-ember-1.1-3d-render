"""The whole district as a .blend to open and look around in: the baked world, its night light, the film's four cameras.

python blend.py <repo> <world.glb> <cameras.json> <out.blend>        (bpy as a module, see tools/world/build.sh)

The materials, lamps and mist are those of the film render (sandbox/living/blender_living.py) with three differences, because
here nobody knows where the eye will be: mist and lamp streaks follow the view and not one camera, the tone curve is
Blender's own so the viewport shows it, and rain is left out (it is built for one camera, frame by frame).
"""
import fnmatch
import json
import math
import os
import re
import sys

import bpy
import bmesh  # it only exists once bpy is in
import numpy as np
from mathutils import Matrix, Vector

REPO, GLB, CAMS, OUT = (os.path.abspath(p) for p in sys.argv[1:5])
LOOK = os.path.join(REPO, "tools", "world", "look")
os.environ["SHOTS_DIR"] = LOOK
os.environ["LEGACY_DIR"] = os.path.join(REPO, "sandbox", "blender")
sys.path.insert(0, os.path.join(REPO, "sandbox", "living"))
import blender_living as living  # noqa: E402
import look  # noqa: E402
import look_buildings as buildings  # noqa: E402
import setup_scene  # noqa: E402

EXPOSURE = {"harbour": 2.8, "crossing": 3.2, "map": 1.6, "tram": 2.2}  # per film camera, as stops on the scene's exposure


def denser(cfg):
    """The bake has a sample every third film frame; its per-frame lists are stretched to film frames."""
    step = round(30 / cfg["fps"])
    n0 = cfg["frame1"] - cfg["frame0"] + 1

    def walk(v):
        if isinstance(v, dict):
            return {k: walk(x) for k, x in v.items()}
        if isinstance(v, list) and len(v) == n0 and n0 > 4:
            return [v[i // step] for i in range(n0 * step)]
        return v
    keep = {k: cfg[k] for k in ("rain",) if k in cfg}
    out = walk({k: v for k, v in cfg.items() if k not in keep})
    out.update(keep, fps=30, frame0=0, frame1=n0 * step - 1)
    return out


def follow_view():
    """Replace what the film render ties to one camera: distance to the eye, and the eye itself."""
    g = bpy.data.node_groups.get("Ember3dMist")
    if g:
        cam = g.nodes.new("ShaderNodeCameraData")
        for link in list(g.links):
            if link.from_node.type == "LIGHT_PATH" and link.from_socket.name == "Ray Length":
                g.links.new(cam.outputs["View Distance"], link.to_socket)
    for mat in bpy.data.materials:
        eye = mat.node_tree.nodes.get("GlitterEye") if mat.use_nodes else None
        if eye is None:
            continue
        N = living.Nodes(mat.node_tree)
        geo, cam = N.new("ShaderNodeNewGeometry"), N.new("ShaderNodeCameraData")
        at = N.v("ADD", geo.outputs["Position"], N.v("SCALE", geo.outputs["Incoming"], cam.outputs["View Distance"]))
        for link in list(eye.outputs[0].links):
            mat.node_tree.links.new(at, link.to_socket)
        mat.node_tree.nodes.remove(eye)
        t = mat.node_tree.nodes["GlitterTime"].outputs[0]
        t.driver_remove("default_value")
        if mat.node_tree.animation_data and mat.node_tree.animation_data.action:
            act = mat.node_tree.animation_data.action
            for fc in [f for f in act.fcurves if "GlitterTime" in f.data_path or "GlitterEye" in f.data_path]:
                act.fcurves.remove(fc)
        t.driver_add("default_value").driver.expression = "frame/30"


def one_crowd(scene):
    """The people at their jobs arrive as thousands of limbs, each colour a material: make them one object that carries its colours."""
    def under(ob):
        while ob:
            if ob.name.split(".")[0] == "locals":
                return True
            ob = ob.parent
        return False
    obs = []
    for ob in scene.objects:
        if ob.type != "MESH" or not under(ob) or ob.animation_data or len(ob.material_slots) != 1:
            continue
        p = look.principled(ob.material_slots[0].material)
        if p is None or p.inputs["Alpha"].is_linked or p.inputs["Alpha"].default_value < 1 or p.inputs["Emission Strength"].default_value > 0 and max(p.inputs["Emission Color"].default_value[:3]) > 0:
            continue
        base = p.inputs["Base Color"]
        if base.is_linked:  # vertex colour times the material's own
            mix = base.links[0].from_node
            base = next((i for i in mix.inputs if i.enabled and i.type == "RGBA" and not i.is_linked), None) if mix.type == "MIX" else None
            if base is None:
                continue
        obs.append((ob, np.array(base.default_value[:3])))
    if not obs:
        return 0
    mat = bpy.data.materials.new("locals")
    mat.use_nodes = True
    nt = mat.node_tree
    p = look.principled(mat)
    c = nt.nodes.new("ShaderNodeVertexColor")
    c.layer_name = "Col"
    nt.links.new(c.outputs["Color"], p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = 0.8
    bpy.context.view_layer.update()
    known, V, L, T, C, NN, at = {}, [], [], [], [], [], 0
    for ob, rgb in obs:
        me = ob.data
        if me.name not in known:
            n = len(me.loops)
            v, li, nn, lt = np.empty(len(me.vertices) * 3), np.empty(n, np.int32), np.empty(n * 3, np.float32), np.empty(len(me.polygons), np.int32)
            me.vertices.foreach_get("co", v)
            me.loops.foreach_get("vertex_index", li)
            me.corner_normals.foreach_get("vector", nn)
            me.polygons.foreach_get("loop_total", lt)
            c = np.ones(n * 4, np.float32)
            if len(me.color_attributes) and me.color_attributes[0].domain == "CORNER":
                me.color_attributes[0].data.foreach_get("color", c)
            known[me.name] = v.reshape(-1, 3), li, nn.reshape(-1, 3), lt, c.reshape(-1, 4)
        v, li, nn, lt, c = known[me.name]
        m = np.array(ob.matrix_world)
        if abs(np.linalg.det(m[:3, :3])) < 1e-12:
            continue
        V.append(v @ m[:3, :3].T + m[:3, 3])
        L.append(li + at)
        T.append(lt)
        C.append(c * (*rgb, 1))
        w = nn @ np.linalg.inv(m[:3, :3])
        NN.append(w / np.maximum(np.linalg.norm(w, axis=1, keepdims=True), 1e-9))
        at += len(v)
    V, L, T, C, NN = (np.concatenate(x) for x in (V, L, T, C, NN))
    me = bpy.data.meshes.new("people.at.work")
    me.vertices.add(len(V))
    me.vertices.foreach_set("co", V.astype(np.float32).ravel())
    me.loops.add(len(L))
    me.loops.foreach_set("vertex_index", L.astype(np.int32))
    me.polygons.add(len(T))
    me.polygons.foreach_set("loop_start", np.concatenate(([0], np.cumsum(T)[:-1])).astype(np.int32))
    me.update(calc_edges=True)
    me.color_attributes.new("Col", "BYTE_COLOR", "CORNER").data.foreach_set("color", C.astype(np.float32).ravel())
    me.normals_split_custom_set(NN.astype(np.float32))
    me.materials.append(mat)
    group = next(o for o in scene.objects if o.name.split(".")[0] == "locals")
    scene.collection.objects.link(bpy.data.objects.new("people.at.work", me))
    bpy.data.batch_remove([o for o, _ in obs])
    bpy.data.batch_remove([o for o in group.children_recursive if o.type == "EMPTY" and not any(k.type == "MESH" for k in o.children_recursive)])
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    return len(obs)


def fill(scene):
    """The page's amber light from the south stood in for the lamps, on walls up to the roofs: the lamps are real here. The glow on
    the horizon is seen, not a wall of light, and as grey-blue as the cloud over it."""
    for ob in scene.objects:
        if ob.type == "LIGHT" and ob.data.type == "SUN" and ob.data.color[0] > 2 * ob.data.color[2]:
            ob.data.energy *= 0.12
        elif ob.type == "MESH" and any(s.material and s.material.name == "sky.glow" for s in ob.material_slots):
            ob.visible_diffuse = False
    m = bpy.data.materials.get("sky.glow")
    for em in [n for n in m.node_tree.nodes if n.type == "EMISSION" and n.inputs["Color"].is_linked] if m else ():
        cool = m.node_tree.nodes.new("ShaderNodeVectorMath")
        cool.operation, cool.inputs[1].default_value = "MULTIPLY", (0.20, 0.42, 0.72)
        m.node_tree.links.new(em.inputs["Color"].links[0].from_socket, cool.inputs[0])
        m.node_tree.links.new(cool.outputs[0], em.inputs["Color"])


SPILL = 1.0  # how much of their light shop fronts and signs throw on the street


def farther(scene):
    """The page lets the haze swallow both ends of the far shore; seen from the roofs here the city, the hills and the sea just
    stopped. They go on to either side: the same meshes again (no weight in the file), the hills mirrored so they meet. The
    sea out there is a still sheet: a moving one would cost as much again as the harbour's."""
    n = 0
    roofs = scene.objects["harbour.city.roof"]
    low = roofs.data.copy()  # without the slabs of the landmark towers
    bm = bmesh.new()
    bm.from_mesh(low)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if max((roofs.matrix_world @ v.co).z for v in f.verts) > 92], context="FACES")
    bm.to_mesh(low)
    bm.free()
    for ob in list(scene.objects):
        if ob.type != "MESH" or not ob.name.startswith(("harbour.city.", "harbour.hills")):
            continue
        if ob.name.endswith(("crown", "light.cool", "light.trim")):  # the landmark towers stand once
            continue
        flip, box = not ob.name.startswith("harbour.city."), [(ob.matrix_world @ Vector(c)).x for c in ob.bound_box]
        for side in (-1, 1):
            two = ob.copy()  # shares the mesh
            two.data = low if ob is roofs else ob.data
            for c in ob.users_collection:
                c.objects.link(two)
            two.parent = None
            if flip:
                at = max(box) if side > 0 else min(box)
                two.matrix_world = Matrix.Translation((2 * at, 0, 0)) @ Matrix.Scale(-1, 4, (1, 0, 0)) @ ob.matrix_world
            else:
                two.matrix_world = Matrix.Translation((side * 1338, 26, 0)) @ ob.matrix_world
            n += 1
    for ob in scene.objects:  # what closes the streets to the east and west stood across the open sea as well
        if ob.name.startswith(("district.far.glow", "district.far.ridge")):
            bm = bmesh.new()
            bm.from_mesh(ob.data)
            back = ob.matrix_world.inverted()
            north = (back.to_3x3() @ Vector((0, 1, 0))).normalized()
            for y in (-300, -240, -180, -120, -60, 0):
                bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=back @ Vector((0, y, 0)), plane_no=north, clear_outer=y == 0)
            for where, items in ((bm.verts, bm.verts), (bm.loops, [q for f in bm.faces for q in f.loops])):
                for layer in list(where.layers.float_color.values()) + list(where.layers.color.values()):
                    for q in items:
                        y = (ob.matrix_world @ (q.vert if hasattr(q, "vert") else q).co).y
                        c = q[layer]
                        q[layer] = (c[0], c[1], c[2], c[3] * min(1.0, max(0.0, -y / 300)))
            bm.to_mesh(ob.data)
            bm.free()
    sea = scene.objects["harbour.water"]
    box = [sea.matrix_world @ Vector(c) for c in sea.bound_box]
    x0, x1, y0, y1 = min(v.x for v in box), max(v.x for v in box), min(v.y for v in box), max(v.y for v in box)
    me = bpy.data.meshes.new("harbour.water.far")
    far, z = 1500, sea.matrix_world.translation.z - 0.05
    me.from_pydata([(x, y, z) for a, b in ((x0 - far, x0 + 1), (x1 - 1, x1 + far)) for x, y in ((a, y0), (b, y0), (b, y1 + 30), (a, y1 + 30))], [], [(0, 1, 2, 3), (4, 5, 6, 7)])
    me.uv_layers.new(name="UVMap")
    me.materials.append(sea.active_material)
    for c in sea.users_collection:
        c.objects.link(bpy.data.objects.new("harbour.water.far", me))
    land = bpy.data.meshes.new("district.far.land")  # dark ground behind the last houses, where there was nothing
    land.from_pydata([(x0 - far, y0 - 900, z - 0.3), (x1 + far, y0 - 900, z - 0.3), (x1 + far, y0 + 2, z - 0.3), (x0 - far, y0 + 2, z - 0.3)], [], [(0, 1, 2, 3)])
    m = bpy.data.materials.new("district.far.land")
    m.use_nodes = True
    m.node_tree.nodes.clear()
    k = buildings.N(m)
    em, out, mist = k.new("ShaderNodeEmission"), k.new("ShaderNodeOutputMaterial"), k.new("ShaderNodeMix", data_type="RGBA")
    mist.inputs["A"].default_value, mist.inputs["B"].default_value = (0.009, 0.016, 0.023, 1), (0.034, 0.056, 0.076, 1)
    k.put(mist.inputs["Factor"], k.ramp(k.new("ShaderNodeCameraData").outputs["View Distance"], 90.0, 520.0))
    k.put(em.inputs["Color"], mist.outputs["Result"])
    k.put(out.inputs["Surface"], em.outputs[0])
    land.materials.append(m)
    scene.collection.objects.link(bpy.data.objects.new("district.far.land", land))
    return n


def from_above(scene, fronts, k=0.32):
    """The streets seen from over the roofs: wet asphalt throws the lamps' light away from there and the roads lay grey. Soft discs
    of light on the ground, one under each lamp and shop, that only show from farther than a street's width (roofs-walk.js does the same)."""
    bpy.context.view_layer.update()  # the lamps were hung a moment ago
    spots = []
    for ob in scene.objects:
        if ob.type == "LIGHT" and ob.name.startswith("lamp.street"):
            at, low = ob.matrix_world.translation, ob.matrix_world.translation.z < 3.5
            spots.append((at.x, at.y, 3.5 if low else 11.0, 3.5 if low else 8.5, (0.30, 0.135, 0.032) if low else (0.40, 0.18, 0.042)))
        elif ob.type == "LIGHT" and ob.name.startswith("lamp.place"):
            at = ob.matrix_world.translation
            if at.z < 6 and at.y < 24:  # not the boats'
                spots.append((at.x, at.y, 3.4, 3.4, (0.24, 0.11, 0.03)))
    for s in fronts:
        if s["normal"] is not None and s["at"][2] < 7:
            at = s["at"] + np.array(s["normal"]) * 1.9
            spots.append((at[0], at[1], 3.6, 3.6, tuple(0.24 * v for v in s["tint"])))
    co, uv, col = [], [], []
    for x, y, rx, ry, c in spots:
        for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            co.append((x + u * rx, y + v * ry, 0.32))
            uv.append((u, v))
            col.append((*c, 1.0))
    me = bpy.data.meshes.new("lamp.above")
    me.from_pydata(co, [], [(i, i + 1, i + 2, i + 3) for i in range(0, len(co), 4)])
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", np.array(uv, np.float32).ravel())
    me.color_attributes.new("Color", "FLOAT_COLOR", "POINT").data.foreach_set("color", np.array(col, np.float32).ravel())
    m = bpy.data.materials.new("lamp.above")
    m.use_nodes = True
    m.surface_render_method = "BLENDED"
    m.node_tree.nodes.clear()
    n = buildings.N(m)
    at, eye = n.new("ShaderNodeUVMap"), n.new("ShaderNodeCameraData")
    r = n.new("ShaderNodeVectorMath", operation="DOT_PRODUCT")
    n.put(r.inputs[0], at.outputs[0])
    n.put(r.inputs[1], at.outputs[0])
    soft = n.m("POWER", n.m("SUBTRACT", 1.0, n.m("MINIMUM", r.outputs["Value"], 1.0)), 3.0)
    far = n.ramp(eye.outputs["View Distance"], 30.0, 75.0)
    look_down = n.new("ShaderNodeSeparateXYZ")
    n.put(look_down.inputs[0], n.geo.outputs["Incoming"])
    steep = n.ramp(look_down.outputs["Z"], 0.12, 0.3)  # not along the street from the far end of it
    em, clear, both, out = n.new("ShaderNodeEmission"), n.new("ShaderNodeBsdfTransparent"), n.new("ShaderNodeAddShader"), n.new("ShaderNodeOutputMaterial")
    n.put(em.inputs["Color"], n.new("ShaderNodeVertexColor").outputs["Color"])
    n.put(em.inputs["Strength"], n.m("MULTIPLY", n.m("MULTIPLY", soft, k), n.m("MULTIPLY", far, steep)))
    n.put(both.inputs[0], clear.outputs[0])
    n.put(both.inputs[1], em.outputs[0])
    n.put(out.inputs["Surface"], both.outputs[0])
    me.materials.append(m)
    ob = bpy.data.objects.new("lamp.above", me)
    bpy.data.collections["Lamps"].objects.link(ob)
    ob.visible_diffuse = ob.visible_glossy = ob.visible_shadow = ob.visible_transmission = False
    return len(spots)


def seen_far(scene):
    """From over the roofs the town was one grey-brown with white panes in it. The dark of the sky deepens above the shops, and rooms
    far off are drawn as lamplight: dim ones brighter, the brightest no longer white, most of them warm and one in four cool."""
    for g in bpy.data.node_groups:
        if g.name.startswith("Ember3dHemi"):
            for x in g.nodes:
                if x.type == "MIX" and x.data_type == "VECTOR":  # look_lights.sky_light: [5] is the light above the shops
                    x.inputs[5].default_value = [v * 0.6 for v in x.inputs[5].default_value]
    n = 0
    for m in bpy.data.materials:
        if not (m.use_nodes and m.name.startswith("fk.room")):
            continue
        k = buildings.N(m)
        far = k.ramp(k.new("ShaderNodeCameraData").outputs["View Distance"], 25.0, 70.0)
        cell = k.new("ShaderNodeTexWhiteNoise", noise_dimensions="3D")
        snap = k.new("ShaderNodeVectorMath", operation="SNAP")
        k.put(snap.inputs[0], k.P)
        snap.inputs[1].default_value = (2.9, 2.9, 3.1)
        k.put(cell.inputs["Vector"], snap.outputs[0])
        cool = k.ramp(cell.outputs["Value"], 0.74, 0.76)
        for e in [x for x in m.node_tree.nodes if x.type == "EMISSION" and x.inputs["Color"].is_linked]:
            c, bw = e.inputs["Color"].links[0].from_socket, k.new("ShaderNodeRGBToBW")
            k.put(bw.inputs[0], c)
            bright = k.ramp(bw.outputs[0], 0.06, 0.5)
            lamp = k.mix(k.m("ADD", 0.5, k.m("MULTIPLY", bright, 0.4)), c, k.mix(cool, (1.0, 0.5, 0.17), (0.42, 0.82, 1.0)), "MULTIPLY")
            lamp = k.gain(lamp, k.m("SUBTRACT", 2.3, k.m("MULTIPLY", bright, 1.98)))
            k.put(e.inputs["Color"], k.mix(far, c, lamp))
            n += 1
    return n


def lamps(scene, most=110):
    """look_lights.py for a free eye: every street lamp, and the strongest shop fronts and signs, as real lights."""
    import look_lights as L
    rig = {**L.RIG, "gain": 2.4}
    bpy.context.view_layer.update()
    for ob in scene.objects:
        if ob.type == "MESH" and any(s.material and L.match(s.material.name, L.FAKES) for s in ob.material_slots):
            ob.hide_render = ob.hide_viewport = True
    col = bpy.data.collections.new("Lamps")
    scene.collection.children.link(col)
    todo = []
    for s in L.sources(scene):
        if s["kind"] == "lens":
            continue
        k, tint = L.split(s["colour"])
        strong = s["power"] * (1 if s["kind"] == "globe" else min(k, 3.0) * min(s["area"], 6.0))
        if s["kind"] == "globe" and max(s["size"]) < 0.1:
            strong *= 0.08
        todo.append((s["kind"] == "globe" and strong > 50, strong, tint, s))
    todo.sort(key=lambda t: (t[0], t[1]), reverse=True)
    n = {}
    for _, watts, tint, s in todo[:most]:
        at, w = Vector(s["at"]), watts * rig["gain"]
        if s["kind"] == "globe":  # the wide roads are nearly black and swallow most of it
            ob = L.add_light(scene, "lamp.street", "SPOT", w * (20 if at.y < -60 else 11 if at.y < -30 else 7), tint, L.facing(at - Vector((0, 0, 0.2)), (0, 0, -1)), spot_size=math.radians(150), spot_blend=0.9, shadow_soft_size=0.18)
        elif s["kind"] == "panel":
            ob = L.add_light(scene, "lamp.shop", "AREA", w * 2, tint, L.facing(at + Vector(s["normal"]) * 0.4, tuple(s["normal"])), shape="RECTANGLE", size=float(max(s["size"][0], s["size"][1], 0.5)), size_y=float(max(s["size"][2], 0.4)))
        else:
            ob = L.add_light(scene, "lamp.sign", "POINT", w * 2, tint, L.facing(at, (0, 0, -1)), shadow_soft_size=0.35)
        ob.data.use_custom_distance, ob.data.cutoff_distance = True, 28.0
        for c in list(ob.users_collection):
            c.objects.unlink(ob)
        col.objects.link(ob)
        n[s["kind"]] = n.get(s["kind"], 0) + 1
    # The places keep their lamps' light in the browser's own shaders: here each knot of bulbs gets a light.
    bulbs = []
    for ob in scene.objects:
        if ob.type != "MESH" or ob.hide_render:
            continue
        for i, slot in enumerate(ob.material_slots):
            if slot.material and re.fullmatch(r"glow(_\d+)?|lamp\.globe|harbour\.pole\.lamp", slot.material.name):
                got = L.faces(ob, i)
                if got:
                    c, _, a = got
                    for g in L.groups(c, 2.6):
                        lo = c[g].min(axis=0)
                        bulbs.append((float(a[g].sum()), Vector(((c[g] * a[g, None]).sum(axis=0) / a[g].sum()).tolist()), float(lo[2])))
    bulbs.sort(key=lambda b: -b[0])
    for area, at, low in bulbs[:90]:
        ob = L.add_light(scene, "lamp.place", "POINT", 130 * min(max(area / 0.15, 0.6), 2.2), (1.0, 0.72, 0.42), Matrix.Translation((at.x, at.y, low - 0.12)), shadow_soft_size=0.12)
        ob.data.use_shadow = False  # it hangs inside its own shade or stands on its post
        ob.data.use_custom_distance, ob.data.cutoff_distance = True, 11.0
        scene.collection.objects.unlink(ob)
        col.objects.link(ob)
    for x, z in ((1.95, 1.0), (3.85, 1.0), (5.75, 1.0), (2.2, 3.55), (4.75, 3.55), (7.35, 2.7), (7.35, 4.6)):  # the tea house: GLOBES in place-interiors-room.js, from ROOM's corner
        ob = L.add_light(scene, "lamp.teahouse", "POINT", 20, (1.0, 0.68, 0.36), Matrix.Translation((43.3 + x, 18.1 - z, 2.22)), shadow_soft_size=0.13)
        ob.data.use_shadow = False
        ob.data.use_custom_distance, ob.data.cutoff_distance = True, 6.0
        scene.collection.objects.unlink(ob)
        col.objects.link(ob)
    n["bulbs"] = [min(len(bulbs), 90), len(bulbs)]
    fill(scene)
    L.sky_light(rig)
    # The other shop fronts, light boxes, hanging signs and bulbs, some hundreds: their light is summed once on a grid over the
    # district and looked up by the materials, so it costs no lamps and the viewport stays quick.
    many = L.fronts(scene, {**rig, "gain": rig["gain"] * SPILL})
    many += [{"kind": "bulb", "tint": (1.0, 0.72, 0.42), "at": np.array((at.x, at.y, low - 0.12)), "normal": None, "size": np.array([0.3] * 3),
              "watts": 100 * min(max(area / 0.15, 0.35), 2.2)} for area, at, low in bulbs[90:]]
    n["above"] = from_above(scene, many)
    if many:
        P = np.array([s["at"] for s in many])

        class Wide:
            pass
        Wide.P = np.concatenate((P, [P.min(axis=0) - 6, P.max(axis=0) + 6] * (1 + len(P) // 40)))
        grid = L.light_grid

        def light_grid(eye, lights, share):  # up to the roofs; six bits of each number are plenty and pack to a fifth of the size
            im, *rest = grid(eye, lights, share, floor=1.25, top=30.0, most=200)
            px = np.empty(im.size[0] * im.size[1] * 4, np.float32)
            im.pixels.foreach_get(px)
            px[px < 2e-4] = 0
            px = (px.view(np.int32) & ~0x1FFFF).view(np.float32)
            im.pixels.foreach_set(px)
            im.update()
            im.pack()
            return (im, *rest)
        L.light_grid = light_grid
        n["grid"] = L.soft_part(Wide, many, 1.0)
        L.light_grid = grid
    L.floors()
    for ob in scene.objects:  # a sign or a lamp globe does not stand in its own light
        if ob.type == "MESH" and any(s.material and any(r[1] in ("sign", "lens", "globe") and fnmatch.fnmatchcase(s.material.name.lower(), r[0]) for r in L.SOURCES)
                                     for s in ob.material_slots):
            ob.visible_shadow = False

    class Everywhere:  # vehicles() wants the ones near the picture: here that is all of them
        P = np.array([o.matrix_world.translation for o in scene.objects if L.match(o.name, L.VEHICLES) and "/" not in o.name and o.children] or [(0, 0, 0)])
    n["cars"] = L.vehicles(scene, Everywhere, {**rig, "cars": 40})
    for ob in scene.objects:  # headlamps burnt white patches into the wet road for an eye at any height
        if ob.type == "LIGHT" and ob.name.startswith("light.head"):
            ob.data.energy *= 0.03
            ob.data.shadow_soft_size = 0.15
    n["rooms"] = seen_far(scene)
    return {"made": n, "of": len(todo)}


def film_cameras(scene, cams):
    col = bpy.data.collections.new("Film cameras")
    scene.collection.children.link(col)
    old = scene.camera
    base = scene.view_settings.exposure
    for c in cams:
        data = bpy.data.cameras.new("Film: " + c["name"])
        data.sensor_fit, data.sensor_height = "VERTICAL", 24
        data.clip_start, data.clip_end, data.display_size = 0.02, 6000, 1.0
        ob = bpy.data.objects.new(data.name, data)
        ob.rotation_mode = "QUATERNION"
        col.objects.link(ob)
        prev = None
        for i, (x, y, z, tx, ty, tz, fov, focus) in enumerate(c["frames"]):
            f = c["frame0"] + i
            p, t = Vector((x, -z, y)), Vector((tx, -tz, ty))
            q = (t - p).to_track_quat("-Z", "Y")
            if prev and q.dot(prev) < 0:
                q.negate()
            ob.location, ob.rotation_quaternion, prev = p, q, q
            data.lens = 12 / math.tan(math.radians(fov) / 2)
            ob.keyframe_insert("location", frame=f)
            ob.keyframe_insert("rotation_quaternion", frame=f)
            data.keyframe_insert("lens", frame=f)
            if c["fstop"]:
                data.dof.focus_distance = focus
                data.dof.keyframe_insert("focus_distance", frame=f)
        if c["fstop"]:
            data.dof.use_dof, data.dof.aperture_fstop = True, c["fstop"]
        m = scene.timeline_markers.new(c["name"], frame=c["frame0"])
        m.camera = ob
        scene.view_settings.exposure = math.log2(EXPOSURE[c["name"]])
        scene.keyframe_insert("view_settings.exposure", frame=c["frame0"])
    for fc in scene.animation_data.action.fcurves:
        if fc.data_path == "view_settings.exposure":
            for k in fc.keyframe_points:
                k.interpolation = "CONSTANT"
    # one more, still, for looking at the district from above; it is not in the film
    data = bpy.data.cameras.new("Overview")
    data.clip_end, data.lens = 6000, 26
    ob = bpy.data.objects.new("Overview", data)
    ob.location = (-32, -98, 44)
    ob.rotation_euler = (Vector((26, -14, 4)) - ob.location).to_track_quat("-Z", "Y").to_euler()
    col.objects.link(ob)
    if old:
        bpy.data.objects.remove(old)
    scene.camera = bpy.data.objects["Film: " + cams[0]["name"]]
    scene.view_settings.exposure = base
    return ob


def place_cameras(scene):
    """One still camera at each place the page's bar goes to: pick one in the Outliner and press Ctrl + numpad 0."""
    col = bpy.data.collections.new("Place cameras")
    scene.collection.children.link(col)
    page = open(os.path.join(REPO, "src/living/camera/walk-mode.js")).read()
    better = {"crossing": ((28, 4.6, 32), (13, 1.2, 31.5))}  # as fly-page.js VIEWS
    n = 0
    for key, name, pos, look in re.findall(r"id: '(\w+)', name: '([^']+)', pos: \[([^\]]+)\][^}]*look: \[([^\]]+)\]", page):
        (x, z), at = (float(v) for v in pos.split(",")), tuple(float(v) for v in look.split(","))
        eye, at = better.get(key, ((x, 1.8, z), at))
        data = bpy.data.cameras.new(name[0].upper() + name[1:])
        data.clip_start, data.clip_end, data.lens, data.display_size = 0.05, 6000, 24, 0.6
        ob = bpy.data.objects.new(data.name, data)
        ob.location = (eye[0], -eye[2], eye[1])
        ob.rotation_euler = (Vector((at[0], -at[2], at[1])) - ob.location).to_track_quat("-Z", "Y").to_euler()
        col.objects.link(ob)
        n += 1
    return n


def tidy(scene):
    """Top-level things go into named collections, so a kind can be hidden with one click."""
    groups = {"People": ("people.at.work", "people.still", "pedestrians", "skinned_peds", "locals"), "Traffic": ("living.traffic", "traffic.", "living.signals", "signal."), "Harbour and far shore": ("harbour", "ferries", "far", "sky"),
              "Places": ("place.",), "Rain puddles": ("weather",)}
    root = next((c for c in scene.collection.children if c.name.startswith("Collection")), None) or scene.collection
    made = {}

    def move(ob, col):
        for c in list(ob.users_collection):
            c.objects.unlink(ob)
        col.objects.link(ob)
        for k in ob.children:
            move(k, col)
    tops = []

    def heads(obs, depth=0):  # the exporter wraps the district in a group or two
        for o in obs:
            if o.type == "EMPTY" and depth < 3 and not any(o.name.startswith(p) for ps in groups.values() for p in ps) and len(o.children) and any(
                    k.type == "EMPTY" and len(k.children) > 3 for k in o.children):
                heads(o.children, depth + 1)
            else:
                tops.append(o)
    heads([o for o in scene.objects if o.parent is None and o.type not in ("LIGHT", "CAMERA")])
    for o in tops:
        name = next((g for g, ps in groups.items() if any(o.name.startswith(p) for p in ps)), "Streets and buildings")
        if name not in made:
            made[name] = bpy.data.collections.new(name)
            scene.collection.children.link(made[name])
        move(o, made[name])
    return {k: len(v.objects) for k, v in made.items()}


def screens(eye):
    """Every 3D view opens on the district from above, drawn as it renders, with room to fly."""
    for scr in bpy.data.screens:
        for area in scr.areas:
            for sp in area.spaces:
                if sp.type != "VIEW_3D":
                    continue
                sp.clip_start, sp.clip_end, sp.lens = 0.05, 6000, 35
                sp.overlay.show_floor = sp.overlay.show_axis_x = sp.overlay.show_axis_y = sp.overlay.show_extras = sp.overlay.show_relationship_lines = False
                sp.shading.type = "MATERIAL" if scr.name == "Layout" else "SOLID"  # not "RENDERED": Blender turns that into Solid whenever it opens a file
                sp.shading.use_scene_lights = sp.shading.use_scene_world = True  # so it shows the night all the same
                sp.shading.color_type = "TEXTURE"
                r = sp.region_3d
                r.view_perspective = "PERSP"
                m = eye.matrix_world
                q = m.to_quaternion()
                r.view_rotation = q
                r.view_distance = 110
                r.view_location = m.translation + q @ Vector((0, 0, -110))


def wet_places():
    """Rain on the paving of the quay and the lanes: the film never goes there, so its wet road stops at the kerb. Damp stones
    with standing water in the hollows, joints that catch the light."""
    done = []
    for m in bpy.data.materials:
        p = look.principled(m)
        if p is None or not re.fullmatch(r"(flags|setts|plank)(_\d+)?", m.name) or not p.inputs["Base Color"].is_linked or p.inputs["Roughness"].is_linked:
            continue
        nt, src = m.node_tree, p.inputs["Base Color"].links[0].from_socket

        def node(kind, *args, **props):
            x = nt.nodes.new(kind)
            for k, v in props.items():
                setattr(x, k, v)
            for i, v in enumerate(args):
                if v is not None:
                    nt.links.new(v, x.inputs[i]) if hasattr(v, "is_output") else setattr(x.inputs[i], "default_value", v)
            return x

        def noise(scale, detail):
            x = node("ShaderNodeTexNoise", at)
            x.inputs["Scale"].default_value, x.inputs["Detail"].default_value = scale, detail
            return x.outputs[0]

        def span(v, a, b, c, d):
            return node("ShaderNodeMapRange", v, a, b, c, d, interpolation_type="SMOOTHSTEP").outputs[0]
        at = node("ShaderNodeNewGeometry").outputs["Position"]
        water = span(noise(0.42, 3.0), 0.52, 0.60, 0.0, 1.0)
        if m.name.startswith("plank"):
            water = node("ShaderNodeMath", water, 0.35, operation="MULTIPLY").outputs[0]
        patch = span(noise(1.7, 4.0), 0.3, 0.7, 0.30, 0.52)
        rough = node("ShaderNodeMix", water)
        nt.links.new(patch, rough.inputs[2])
        rough.inputs[3].default_value = 0.045
        nt.links.new(rough.outputs[0], p.inputs["Roughness"])
        dark = node("ShaderNodeMath", water, -0.42, 0.86, operation="MULTIPLY_ADD").outputs[0]
        tone = node("ShaderNodeVectorMath", src, operation="SCALE")
        nt.links.new(dark, tone.inputs["Scale"])
        nt.links.new(tone.outputs[0], p.inputs["Base Color"])
        grey = node("ShaderNodeRGBToBW", src).outputs[0]
        lift = node("ShaderNodeMath", grey, node("ShaderNodeMath", 1.0, water, operation="SUBTRACT").outputs[0], operation="MULTIPLY").outputs[0]
        ripple = node("ShaderNodeMath", noise(9.0, 2.0), water, operation="MULTIPLY").outputs[0]
        bump = node("ShaderNodeBump")
        bump.inputs["Strength"].default_value, bump.inputs["Distance"].default_value = 0.6, 0.02
        nt.links.new(node("ShaderNodeMath", ripple, 0.12, lift, operation="MULTIPLY_ADD").outputs[0], bump.inputs["Height"])
        nt.links.new(bump.outputs[0], p.inputs["Normal"])
        p.inputs["Specular IOR Level"].default_value = 0.5
        done.append(m.name)
    return done


# How worn the things of a place are whose age is drawn by a shader in the page, and so stays behind there: object -> 0..1.
WORN = {"lanes.stone": 0.9, "harbourfront.brick": 0.8, "above.roofs": 1.0, "district.roof": 0.9, "shop.wingkee.roof": 0.9, "lanes.matte": 0.7, "harbourfront.matte": 0.6, "mainroad.matte": 0.7,
        "lanes.metal": 0.8, "harbourfront.metal": 0.7, "mainroad.metal": 0.8, "tramstreet.*.solid": 0.6, "shops.*.solid": 0.7, "street.marketStall.stallWood": 0.8, "interiors.*solid": 0.35, "harbourfront.junk.matte": 1.0, "harbourfront.sampans.*": 1.0}
PLASTER = ["lanes.plaster", "harbourfront.plaster", "shop.wingkee.wkWall"]  # old render: paint lost, cracks, bare brick


def worn(scene):
    """Rain runs, soot, damp feet and chipped paint on walls and things that came out in one clean colour."""
    paint, done = buildings.paint, {}
    for ob in scene.objects:
        if ob.type != "MESH" or not ob.material_slots:
            continue
        mat, k = ob.material_slots[0].material, next((v for q, v in WORN.items() if fnmatch.fnmatch(ob.name, q)), None)
        old = any(fnmatch.fnmatch(ob.name, q) for q in PLASTER)
        if (k is None and not old) or mat is None or mat.name in done or look.principled(mat) is None:
            continue
        base = look.principled(mat).inputs["Base Color"]
        n = buildings.N(mat)
        if base.is_linked:
            own = base.links[0].from_socket
        else:
            rgb = n.new("ShaderNodeRGB")
            rgb.outputs[0].default_value = base.default_value
            own = rgb.outputs[0]
        done[mat.name] = k or 1.0
        if old:
            buildings.paint = lambda _, own=own: own
            buildings.wall(mat, "plaster")
            continue
        mid, blotch, runs = n.noise(3.4, 5.0, 0.65), n.noise(0.6, 4.0, 0.6), n.noise(1.0, 4.0, 0.6, n.at(6.0, 6.0, 0.4))
        way = n.new("ShaderNodeSeparateXYZ")
        n.put(way.inputs[0], n.geo.outputs["Normal"])
        side = n.ramp(n.m("ABSOLUTE", way.outputs["Z"]), 0.35, 0.8, 1.0, 0.0)
        col = n.gain(own, n.m("MULTIPLY", n.ramp(mid, 0.25, 0.75, 1 - 0.32 * k, 1 + 0.2 * k), n.ramp(blotch, 0.3, 0.7, 1 - 0.32 * k, 1 + 0.16 * k)))
        chip = n.ramp(n.noise(7.0, 6.0, 0.7), 0.64, 0.655)
        col = n.mix(n.m("MULTIPLY", chip, 0.5 * k), col, (0.075, 0.062, 0.05))
        col = n.mix(n.m("MULTIPLY", side, n.ramp(runs, 0.48, 0.68, 0.0, 0.75 * k)), col, n.gain(col, 0.25))
        foot = n.ramp(n.m("ADD", n.z()["Z"], n.m("MULTIPLY", mid, -0.5)), -0.2, 0.55, 0.65 * k, 0.0)
        look.feed(mat, "Base Color", n.mix(foot, col, n.gain(col, 0.3)))
        look.feed(mat, "Normal", n.bump(n.m("SUBTRACT", mid, chip), 0.3 * k, 0.008))
    buildings.paint = paint
    return done


def ripples(scene):
    """Small wind ripples on the harbour near the eye. The film sees the water from a lookout; from the quay it lay there like glass."""
    ob = scene.objects.get("harbour.water")
    m = ob.material_slots[0].material if ob and ob.material_slots else None
    if m is None or look.principled(m) is None:
        return False
    n, p = buildings.N(m), look.principled(m)
    old = p.inputs["Normal"].links[0].from_socket if p.inputs["Normal"].is_linked else None
    clock = n.new("ShaderNodeValue", label="time")
    for f in (0, 600):
        clock.outputs[0].default_value = f / 30.0
        clock.outputs[0].keyframe_insert("default_value", frame=f)
    for fc in m.node_tree.animation_data.action.fcurves:
        for k in fc.keyframe_points:
            k.interpolation = "LINEAR"

    def wave(sx, sy, turn, pace, detail):
        t = n.new("ShaderNodeVectorRotate", rotation_type="Z_AXIS")
        n.put(t.inputs["Vector"], n.P)
        t.inputs["Angle"].default_value = turn
        x = n.new("ShaderNodeTexNoise", noise_dimensions="4D")
        n.put(x.inputs["Vector"], n.at(sx, sy, 0.0, t.outputs[0]))
        n.put(x.inputs["W"], n.m("MULTIPLY", clock.outputs[0], pace))
        x.inputs["Scale"].default_value, x.inputs["Detail"].default_value, x.inputs["Distortion"].default_value = 1.0, detail, 0.6
        return x.outputs["Fac"]
    height = n.m("ADD", n.m("MULTIPLY", wave(0.55, 1.5, 0.3, 0.5, 2.0), 1.0), n.m("MULTIPLY", wave(2.2, 5.0, -0.5, 0.9, 2.0), 0.28))
    eye = n.new("ShaderNodeCameraData")
    gust = n.ramp(n.noise(0.05, 2.0), 0.35, 0.65, 0.55, 1.0)
    b = n.new("ShaderNodeBump")
    b.inputs["Distance"].default_value = 0.16
    n.put(b.inputs["Strength"], n.m("MULTIPLY", gust, n.ramp(eye.outputs["View Distance"], 25.0, 140.0, 1.0, 0.0)))
    n.put(b.inputs["Height"], height)
    if old:
        n.put(b.inputs["Normal"], old)
    look.feed(m, "Normal", b.outputs["Normal"])
    return True


def bark(scene):
    """The banyan: ribs that run up its trunk and down its hanging roots, brown in the hollows, wet on the ribs. Its planter stays."""
    ob = scene.objects.get("tramstreet.banyan.solid")
    if ob is None or look.principled(ob.material_slots[0].material) is None:
        return False
    m = ob.material_slots[0].material.copy()
    m.name = "banyan.bark"
    ob.data.materials[0] = m
    p, nt = look.principled(m), m.node_tree

    def node(kind, *args, **props):
        x = nt.nodes.new(kind)
        for k, v in props.items():
            setattr(x, k, v)
        for i, v in enumerate(args):
            if v is not None:
                nt.links.new(v, x.inputs[i]) if hasattr(v, "is_output") else setattr(x.inputs[i], "default_value", v)
        return x

    def noise(scale, detail, along, bend):
        x = node("ShaderNodeTexNoise", node("ShaderNodeVectorMath", at, (1.0, 1.0, along), operation="MULTIPLY").outputs[0])
        x.inputs["Scale"].default_value, x.inputs["Detail"].default_value, x.inputs["Distortion"].default_value = scale, detail, bend
        return x.outputs[0]

    def span(v, a, b, c, d):
        return node("ShaderNodeMapRange", v, a, b, c, d, interpolation_type="SMOOTHSTEP").outputs[0]
    at = node("ShaderNodeNewGeometry").outputs["Position"]
    tree = span(node("ShaderNodeSeparateXYZ", at).outputs["Z"], 0.58, 0.8, 0.0, 1.0)
    rib = span(noise(8.0, 5.0, 0.09, 0.5), 0.36, 0.64, 0.0, 1.0)
    grain = noise(34.0, 3.0, 0.22, 0.0)
    tone = node("ShaderNodeVectorMath", (0.95, 0.67, 0.43), span(rib, 0.0, 1.0, 0.5, 1.9), operation="SCALE")
    nt.links.new(span(rib, 0.0, 1.0, 0.5, 1.9), tone.inputs["Scale"])
    src = p.inputs["Base Color"].links[0].from_socket if p.inputs["Base Color"].is_linked else None
    if src is None:
        return False
    whole = node("ShaderNodeMix", tree, data_type="VECTOR")
    whole.inputs[4].default_value = (1, 1, 1)
    nt.links.new(tone.outputs[0], whole.inputs[5])
    nt.links.new(node("ShaderNodeVectorMath", src, whole.outputs[1], operation="MULTIPLY").outputs[0], p.inputs["Base Color"])
    height = node("ShaderNodeMath", grain, 0.25, rib, operation="MULTIPLY_ADD").outputs[0]
    bump = node("ShaderNodeBump")
    bump.inputs["Distance"].default_value = 0.05
    nt.links.new(node("ShaderNodeMath", tree, 0.9, operation="MULTIPLY").outputs[0], bump.inputs["Strength"])
    nt.links.new(height, bump.inputs["Height"])
    nt.links.new(bump.outputs[0], p.inputs["Normal"])
    nt.links.new(span(rib, 0.4, 1.0, 0.85, 0.45), p.inputs["Roughness"])
    return True


def lighter():
    """Leave out what the file does not need: texture coordinates nobody reads, and keys on a straight line."""
    reads = {"UVMAP", "TEX_IMAGE", "ATTRIBUTE", "NORMAL_MAP", "TANGENT", "VERTEX_COLOR"}
    needs = {m.name: m.use_nodes and any(n.type in reads or (n.type == "TEX_COORD" and n.outputs["UV"].is_linked) for n in m.node_tree.nodes) for m in bpy.data.materials}
    uvs = 0
    for me in bpy.data.meshes:
        if not any(m and needs[m.name] for m in me.materials):
            while me.uv_layers:
                me.uv_layers.remove(me.uv_layers[0])
                uvs += 1
    was = now = 0
    for act in bpy.data.actions:
        for fc in act.fcurves:
            k = len(fc.keyframe_points)
            was += k
            if k > 2:
                co = np.empty(k * 2)
                fc.keyframe_points.foreach_get("co", co)
                co = co.reshape(-1, 2)
                x, y = co[:, 0], co[:, 1]
                on = np.abs(y[1:-1] - (y[:-2] + (y[2:] - y[:-2]) * (x[1:-1] - x[:-2]) / (x[2:] - x[:-2]))) < 1e-7
                keep = np.concatenate(([True], ~on, [True]))
                if keep.sum() < k * 0.8 and not fc.data_path.startswith("view_settings"):
                    co = co[keep]
                    fc.keyframe_points.clear()
                    fc.keyframe_points.add(len(co))
                    fc.keyframe_points.foreach_set("co", co.ravel())
                    fc.keyframe_points.foreach_set("interpolation", [1] * len(co))  # linear
                    fc.update()
            now += len(fc.keyframe_points)
    return {"uvs": uvs, "keys": [was, now]}


def plain_colours():
    """Solid view, which opens at once on any computer, shows each material's colour."""
    for m in bpy.data.materials:
        p = look.principled(m)
        if p is None:
            continue
        c, k = p.inputs["Base Color"], p.inputs["Emission Strength"].default_value
        rgb = np.array(c.default_value[:3])
        if c.is_linked:
            n = c.links[0].from_node
            rgb = np.array((0.3, 0.3, 0.3)) if n.type != "RGB" else np.array(n.outputs[0].default_value[:3])
        e = p.inputs["Emission Color"]
        if k > 0 and not e.is_linked:
            rgb = np.maximum(rgb, np.array(e.default_value[:3]) * min(k, 1.0))
        m.diffuse_color = (*np.clip(rgb, 0, 1), 1)


def main():
    gltf = setup_scene.read_glb_json(GLB)
    setup_scene.shot_key = lambda path: "world"
    load = setup_scene.load_config
    raw = {}

    def config(path, g):
        ex = g["scenes"][g.get("scene", 0)]["extras"]["ember3d"]
        if ex["fps"] != 30:
            g["scenes"][g.get("scene", 0)]["extras"]["ember3d"] = denser(ex)
        raw.update(load(path, g))
        return raw
    setup_scene.load_config = config
    fetch = setup_scene.import_glb

    def bring(path, fps):
        scene = fetch(path, fps)
        print("CROWD", one_crowd(scene), flush=True)
        return scene
    setup_scene.import_glb = bring

    def view(cfg, scene):  # no compositor: the viewport must show what a render gives
        vs = scene.view_settings
        vs.view_transform, vs.look, vs.exposure = cfg["viewTransform"], cfg["look"], math.log2(cfg["exposure"])
        scene.render.film_transparent = False
        scene.use_nodes = False
    setup_scene.setup_compositor = view
    scene, cfg = setup_scene.setup(GLB)
    rep = living.apply_living({**cfg, "camera": {}}, scene)
    rep["sky"] = living.storm_sky(cfg)
    living.point_lamps(scene)
    rep["sea"] = living.sea.apply(cfg, scene)
    bpy.data.objects["harbour.water"].modifiers["Ocean"].viewport_resolution = 10  # quicker while playing; a render has all of it
    rep["glitter"] = living.glitter_paths(cfg, scene)
    group = living.mist_group({**living.MIST, **cfg["atmosphere"]["mist"], "shafts": 0.0})
    rep["misted"] = sum(bool(setup_scene.add_fog(m, group)) for m in bpy.data.materials if m.use_nodes and m.name != "sky.dome")
    rep["umbrellas"] = living.sim_umbrellas.swap()  # the film's cloth on bent ribs
    rep["umbrellaCloth"] = living.umbrella_cloth()
    for m in bpy.data.materials:  # clear vinyl: made for a view from above; seen from under it the milky patches hide the street
        if m.name.startswith("ped_umbrella") and m.use_nodes:
            for mix in [n for n in m.node_tree.nodes if n.type == "MIX_SHADER" and n.inputs[1].is_linked and n.inputs[1].links[0].from_node.type == "BSDF_TRANSPARENT" and n.inputs[0].is_linked]:
                less = m.node_tree.nodes.new("ShaderNodeMath")
                less.operation, less.inputs[1].default_value = "MULTIPLY", 0.4
                m.node_tree.links.new(mix.inputs[0].links[0].from_socket, less.inputs[0])
                m.node_tree.links.new(less.outputs[0], mix.inputs[0])
    os.environ["EMBER_LOOK_SKIP"] = "look_lights"  # that part ranks the lamps by what one camera sees
    rep["look"] = look.apply(cfg, scene)
    living.umbrella_glow()
    rep["farther"] = farther(scene)
    rep["worn"] = worn(scene)
    rep["wetPlaces"], rep["bark"], rep["ripples"] = wet_places(), bark(scene), ripples(scene)
    rep["lamps"] = lamps(scene)
    rep["warmLamps"] = living.warm_lamps(cfg, scene)
    follow_view()
    with open(CAMS) as f:
        eye = film_cameras(scene, json.load(f))
    rep["places"] = place_cameras(scene)
    rep["collections"] = tidy(scene)
    back = scene.camera, scene.frame_current
    scene.camera = bpy.data.objects["Film: tram"]
    with open(CAMS) as f:
        tram = next(c for c in json.load(f) if c["name"] == "tram")  # she drifts with the camera during her shot only
    shot = {"frame0": tram["frame0"], "frame1": tram["frame0"] + len(tram["frames"]) - 1}
    rep["rider"] = living.sim_rider.apply({**cfg, "renderFrames": [592], **shot}, scene)  # after tidy: her lamps go by her collection
    scene.cycles.use_light_tree = True  # sim_rider.py turns it off for the film's few lamps; with the world's 190 the light would come out noisy and washed out
    scene.camera = back[0]
    scene.frame_set(back[1])
    rep["lighter"] = lighter()
    plain_colours()
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.eevee.taa_render_samples, scene.eevee.taa_samples = 32, 8
    scene.eevee.use_raytracing = True  # wet road
    scene.render.use_simplify = False
    scene.cycles.samples, scene.cycles.max_bounces, scene.cycles.use_denoising, scene.cycles.sample_clamp_indirect = 64, 3, True, 0.3
    scene.render.resolution_x, scene.render.resolution_y = 1920, 960
    scene.frame_set(188 + 90)
    bpy.context.view_layer.update()
    screens(eye)
    txt = bpy.data.texts.new("READ ME")
    txt.write("The harbour district, night. Made from the same code as walk.html.\n\n"
              "Look around: middle mouse drag turns, wheel zooms, Shift + middle drag slides, numpad . centres on the selection.\n"
              "Fly: View > Navigation > Walk Navigation, then W A S D, Q and E.\n"
              "Film cameras: play the timeline and press numpad 0. The markers switch between the four cameras.\n"
              "Place cameras: eight spots to start from, such as The plaza or The alley. Click one in the Outliner, then View > Cameras > Set Active Object as Camera.\n"
              "Z chooses how it is drawn. Solid is quickest.\n")
    rep["animated"] = len(bpy.data.actions)
    if "ember3d_config" in scene:
        del scene["ember3d_config"]
    print("WORLD " + json.dumps(rep), flush=True)
    bpy.ops.file.pack_all()
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True)
    print("WROTE %s %.1f MB" % (OUT, os.path.getsize(OUT) / 1e6), flush=True)
    sys.stdout.flush()
    os._exit(0)


main()
