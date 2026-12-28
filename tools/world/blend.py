"""The whole district as a .blend to open and look around in: the baked world, its night light, the film's four cameras.

python blend.py <repo> <world.glb> <cameras.json> <out.blend>        (bpy as a module, see tools/world/build.sh)

The materials, lamps and mist are those of the film render (sandbox/living/blender_living.py) with three differences, because
here nobody knows where the eye will be: mist and lamp streaks follow the view and not one camera, the tone curve is
Blender's own so the viewport shows it, and rain is left out (it is built for one camera, frame by frame).
"""
import json
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

REPO, GLB, CAMS, OUT = (os.path.abspath(p) for p in sys.argv[1:5])
LOOK = os.path.join(REPO, "tools", "world", "look")
os.environ["SHOTS_DIR"] = LOOK
os.environ["LEGACY_DIR"] = os.path.join(REPO, "sandbox", "blender")
sys.path.insert(0, os.path.join(REPO, "sandbox", "living"))
import blender_living as living  # noqa: E402
import look  # noqa: E402
import setup_scene  # noqa: E402

EXPOSURE = {"harbour": 2.8, "crossing": 4.0, "map": 1.6, "tram": 2.2}  # per film camera, as stops on the scene's exposure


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
        if s["kind"] == "globe":
            ob = L.add_light(scene, "lamp.street", "SPOT", w * 2.2, tint, L.facing(at - Vector((0, 0, 0.2)), (0, 0, -1)), spot_size=math.radians(150), spot_blend=0.9, shadow_soft_size=0.18)
        elif s["kind"] == "panel":
            ob = L.add_light(scene, "lamp.shop", "AREA", w, tint, L.facing(at + Vector(s["normal"]) * 0.4, tuple(s["normal"])), shape="RECTANGLE", size=float(max(s["size"][0], s["size"][1], 0.5)), size_y=float(max(s["size"][2], 0.4)))
        else:
            ob = L.add_light(scene, "lamp.sign", "POINT", w, tint, L.facing(at, (0, 0, -1)), shadow_soft_size=0.35)
        ob.data.use_custom_distance, ob.data.cutoff_distance = True, 28.0
        for c in list(ob.users_collection):
            c.objects.unlink(ob)
        col.objects.link(ob)
        n[s["kind"]] = n.get(s["kind"], 0) + 1
    L.sky_light(rig)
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


def tidy(scene):
    """Top-level things go into named collections, so a kind can be hidden with one click."""
    groups = {"People": ("pedestrians", "locals"), "Traffic": ("living.traffic", "traffic.", "living.signals", "signal."), "Harbour and far shore": ("harbour", "ferries", "far", "sky"),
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
                sp.shading.type = "RENDERED" if scr.name == "Layout" else "SOLID"
                sp.shading.color_type = "TEXTURE"
                r = sp.region_3d
                r.view_perspective = "PERSP"
                m = eye.matrix_world
                q = m.to_quaternion()
                r.view_rotation = q
                r.view_distance = 110
                r.view_location = m.translation + q @ Vector((0, 0, -110))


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
    rep["glitter"] = living.glitter_paths(cfg, scene)
    group = living.mist_group({**living.MIST, **cfg["atmosphere"]["mist"], "shafts": 0.0})
    rep["misted"] = sum(bool(setup_scene.add_fog(m, group)) for m in bpy.data.materials if m.use_nodes and m.name != "sky.dome")
    os.environ["EMBER_LOOK_SKIP"] = "look_lights"  # that part ranks the lamps by what one camera sees
    rep["look"] = look.apply(cfg, scene)
    rep["lamps"] = lamps(scene)
    rep["warmLamps"] = living.warm_lamps(cfg, scene)
    follow_view()
    with open(CAMS) as f:
        eye = film_cameras(scene, json.load(f))
    rep["collections"] = tidy(scene)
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
