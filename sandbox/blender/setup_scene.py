"""Turn an exported ember3d .glb into a Blender scene that renders like the three.js film.

blender -b --factory-startup --python-exit-code 1 -P setup_scene.py -- <file.glb> [<out.blend>]

Reads the scene extras `ember3d` (see sandbox/blender/SCENE-REPORT.md), merges the optional
per-shot override `shots/<shot>.json` on top, then builds: world (background + hemisphere
lights), per-material fog, light energies and their per-frame tracks, material opacity and
emissive tracks, three's ACESFilmic tone map and the camera_post grade in the compositor,
EEVEE Next render settings. Blender frame numbers equal film frame numbers (frame0..frame1).
render_shot.py imports this module to render single frames.
"""
import fnmatch
import json
import math
import os
import random
import re
import struct
import sys

import bpy
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
SHOTS_DIR = os.environ.get("SHOTS_DIR", os.path.join(HERE, "shots"))
LUM = (0.2126, 0.7152, 0.0722)


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_linear(h):
    h = h.lstrip("#")
    return [srgb_to_linear(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)]


def read_glb_json(path):
    with open(path, "rb") as f:
        head = f.read(20)
        n = struct.unpack("<I", head[12:16])[0]
        return json.loads(f.read(n))


def shot_key(path):
    """'S03.glb' -> 'S03', 'shot1_harbour.glb' -> 'shot1'."""
    return os.path.splitext(os.path.basename(path))[0].split("_")[0]


def lane_defaults(key):
    """Used only for keys the glb extras do not carry (exports made before the extras contract)."""
    if re.fullmatch(r"S\d\d", key):  # src/world3d/scene.html renderer + scene.background
        return {"background": hex_linear("#182228"), "backgroundToneMapped": False,
                "toneMapping": "ACESFilmic", "exposure": 1.25}
    # first10s renders through EffectComposer: the clear colour goes through OutputPass too
    return {"background": [0, 0, 0], "backgroundToneMapped": True, "toneMapping": "ACESFilmic", "exposure": 1.0}


BASE = {
    "fps": 30, "frame0": 0, "frame1": 0,
    "background": [0, 0, 0], "backgroundToneMapped": False,
    "toneMapping": "ACESFilmic", "exposure": 1.0,
    "tonemap": "fit",            # fit = three's exact tone-map curve in the compositor; view = Blender view transform
    "viewTransform": None, "look": "None", "viewExposureStops": 0.0,
    "fog": None, "fogExclude": None, "fogInclude": [],
    "hemiLights": [], "world": {"hemiMult": 1.0, "ambient": [0, 0, 0]},
    "environment": None, "additive": [],
    "backgroundTrack": None,
    "lights": {"directional": 1.0, "point": 1.0, "spot": 1.0, "byName": {}, "shadows": {}, "angle": {}},
    "lightTracks": {}, "opacityTracks": {}, "emissiveTracks": {}, "uvTracks": {}, "lightProps": {},
    "post": None, "materials": {},
    "render": {"samples": 32, "resolution": [1280, 640]},
    "lineWidthPx": 1.0,
}


def deep_merge(a, b):
    out = dict(a)
    for k, v in b.items():
        out[k] = deep_merge(out[k], v) if isinstance(v, dict) and isinstance(out.get(k), dict) else v
    return out


def load_config(glb_path, gltf):
    scene_extras = gltf["scenes"][gltf.get("scene", 0)].get("extras", {})
    extras = scene_extras.get("ember3d")
    if extras is None:  # contract allows the export root to be a node
        extras = next((n["extras"]["ember3d"] for n in gltf.get("nodes", []) if "ember3d" in n.get("extras", {})), {})
    key = shot_key(glb_path)
    cfg = deep_merge(deep_merge(BASE, lane_defaults(key)), extras)
    cfg["shot"] = key
    cfg["hasExtras"] = bool(extras)
    if not extras or "frame1" not in extras:  # fall back to the clip length
        anims = gltf.get("animations", [])
        if anims:
            acc = gltf["accessors"]
            tmax = max(acc[s["input"]]["max"][0] for a in anims for s in a["samplers"])
            cfg["frame1"] = cfg["frame0"] + round(tmax * cfg["fps"])
    override = os.path.join(SHOTS_DIR, key + ".json")
    cfg["override"] = None
    if os.path.exists(override):
        with open(override) as f:
            cfg = deep_merge(cfg, json.load(f))
        cfg["override"] = override
    return cfg


def by_glob(table, name, default=None):
    if name in table:
        return table[name]
    for pat, v in table.items():
        if fnmatch.fnmatchcase(name, pat):
            return v
    return default


# ---------------------------------------------------------------------------------- import / time

def import_glb(path, fps):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = fps  # the importer converts keyframe seconds with the scene fps
    # Every operator call inside the importer first re-evaluates the whole scene; with 30 skinned people that alone took
    # 80 s of a 95 s import. Nothing in the importer needs it between nodes, so evaluate once at the end.
    sub = getattr(bpy.ops, "_BPyOpsSubModOp", None)
    keep = sub and sub.__dict__.get("_view_layer_update")
    if keep:
        sub._view_layer_update = staticmethod(lambda context: None)
    try:
        bpy.ops.import_scene.gltf(filepath=path)
    finally:
        if keep:
            sub._view_layer_update = keep
    bpy.context.view_layer.update()
    return scene


def shift_animation(off):
    """Clip time 0 lands on Blender frame 0; move every key so Blender frame == film frame."""
    if not off:
        return
    for act in bpy.data.actions:
        for fc in act.fcurves:
            for kp in fc.keyframe_points:
                kp.co.x += off
                kp.handle_left.x += off
                kp.handle_right.x += off
            fc.update()
    for ob in bpy.data.objects:
        ad = ob.animation_data
        if not ad:
            continue
        for tr in ad.nla_tracks:
            for st in tr.strips:
                st.action_frame_end += off
                st.action_frame_start += off
                st.frame_start_ui += off  # moves the strip, keeps its length


def lines_to_tubes(cfg, scene, cam):
    """glTF LINES import as bare edges, which never render. three draws them 1 px wide, so each edge
    becomes a poly-curve tube whose width is lineWidthPx at the object's mean distance from the camera."""
    H = cfg["render"]["resolution"][1]
    fr = cam.data.view_frame(scene=scene)  # corners of the image plane in camera space
    tan_v = abs(fr[0].y - fr[1].y) / abs(fr[0].z)  # full image height per unit depth (fr[0]/fr[1] share x)
    n = 0
    for ob in list(scene.objects):
        if ob.type != "MESH" or ob.data.polygons or not ob.data.edges:
            continue
        me = ob.data
        cu = bpy.data.curves.new(ob.name + "_tube", "CURVE")
        cu.dimensions = "3D"
        for e in me.edges:
            sp = cu.splines.new("POLY")
            sp.points.add(1)
            for p, vi in zip(sp.points, e.vertices):
                p.co = (*me.vertices[vi].co, 1.0)
        mw = ob.matrix_world
        dist = sum((mw @ v.co - cam.matrix_world.translation).length for v in me.vertices) / len(me.vertices)
        px = dist * tan_v / H  # world size of one pixel at that distance
        scale = max(mw.to_scale()) or 1.0
        cu.bevel_depth = cfg["lineWidthPx"] * px / 2 / scale
        for m in me.materials:
            cu.materials.append(m)
        tube = bpy.data.objects.new(cu.name, cu)
        for c in ob.users_collection:
            c.objects.link(tube)
        tube.parent = ob  # follows the line object's animation
        ob.hide_render = True
        n += 1
    return n


# ---------------------------------------------------------------------------------- lights

def light_power(kind, intensity):
    """three (physically correct, r155+) -> Blender, white Lambert plane at 1 m measured equal:
    sun: three lux I gives albedo*I/pi, Blender sun strength S gives albedo*S/pi -> S = I.
    point/spot: three cd I gives albedo*I/pi, Blender P watts gives albedo*P/(4 pi^2) -> P = 4 pi I."""
    return intensity if kind == "SUN" else 4 * math.pi * intensity


def three_attenuation(d, decay, cutoff):
    """three getDistanceAttenuation: 1/max(d^decay, 0.01), times (1-(d/cutoff)^4)^2 clamped when cutoff > 0."""
    a = 1 / max(d ** decay, 0.01)
    return a * min(max(1 - (d / cutoff) ** 4, 0.0), 1.0) ** 2 if cutoff > 0 else a


def animated(ob):
    while ob is not None:
        if ob.animation_data and (ob.animation_data.action or ob.animation_data.nla_tracks):
            return True
        ob = ob.parent
    return False


def setup_lights(cfg, gltf, f0, cam):
    """Returns (report, punctual): punctual lists the point/spot lights whose three falloff is not
    Blender's d^-2 (decay != 2 or a distance cutoff). Their diffuse moves into the Ember3dHemi group."""
    defs = gltf.get("extensions", {}).get("KHR_lights_punctual", {}).get("lights", [])
    kinds = {"SUN": "directional", "POINT": "point", "SPOT": "spot"}
    lc = cfg["lights"]
    named_shadows = {k: v for k, v in lc["shadows"].items() if k != "default"}
    report, punctual = {}, []
    for node in gltf.get("nodes", []):
        li = node.get("extensions", {}).get("KHR_lights_punctual", {}).get("light")
        if li is None:
            continue
        ob = bpy.data.objects.get(node.get("name", ""))
        if ob is None or ob.type != "LIGHT":
            continue
        L = ob.data
        kind = kinds[L.type]
        props = cfg["lightProps"].get(ob.name) or {}
        mult = lc.get(kind, 1.0) * by_glob(lc["byName"], ob.name, 1.0)
        intensity = defs[li].get("intensity", 1.0)
        L.energy = light_power(L.type, intensity) * mult
        # shadows: a named override wins, then the export's castShadow, then lights.shadows.default
        cast = by_glob(named_shadows, ob.name)
        L.use_shadow = bool(props.get("castShadow", lc["shadows"].get("default", False)) if cast is None else cast)
        angle = by_glob(lc["angle"], ob.name)
        angle = props.get("angleDeg") if angle is None else angle
        if L.type == "SUN":
            if angle is not None:  # full angular diameter; the export derives it from the PCF penumbra
                L.angle = math.radians(angle)
        else:
            L.shadow_soft_size = 0.0  # three punctual lights are points
            if L.use_shadow and props.get("shadowRadius"):
                # PCF blur of shadowRadius texels on a mapSize map spanning the shadow camera fov (point 90 deg),
                # as a sphere radius at the light-camera distance (stand-in for the occluder distance)
                fov = L.spot_size if L.type == "SPOT" else math.pi / 2
                d = (ob.matrix_world.translation - cam.matrix_world.translation).length
                L.shadow_soft_size = props["shadowRadius"] * math.tan(fov / 2) / props.get("shadowMapSize", 512) * d
        track = cfg["lightTracks"].get(ob.name)
        if track:
            for i, v in enumerate(track):
                L.energy = light_power(L.type, v) * mult
                L.keyframe_insert("energy", frame=f0 + i)
        decay, cutoff = props.get("decay", 2.0), props.get("distance", defs[li].get("range", 0.0))
        if L.type != "SUN" and not L.use_shadow and (decay != 2 or cutoff > 0):
            # EEVEE lights are always d^-2: three's diffuse is computed exactly in the materials (unshadowed,
            # like world3d), the Blender light keeps the specular, scaled to three's falloff at the camera distance
            d = max((ob.matrix_world.translation - cam.matrix_world.translation).length, 0.1)
            L.diffuse_factor = 0.0
            L.specular_factor = three_attenuation(d, decay, cutoff) * d * d
            spot = None
            if L.type == "SPOT":
                g = defs[li].get("spot", {})
                spot = (math.cos(g.get("outerConeAngle", math.pi / 4)), math.cos(g.get("innerConeAngle", 0.0)))
            punctual.append({"ob": ob, "colour": list(L.color), "mult": mult / math.pi, "decay": decay,
                             "cutoff": cutoff, "spot": spot, "intensity": intensity, "track": track})
        report[ob.name] = round(L.energy, 4)
    return report, punctual


# ---------------------------------------------------------------------------------- world

def colour(v):
    return hex_linear(v) if isinstance(v, str) else list(v)


def env_colour(nt, cfg, glb_dir):
    """three scene.environment (equirect) as world radiance; three adds it on top of the hemi lights.
    image: equirect file; stops: vertical gradient [[v, colour], ...] with v=0 at the zenith (canvas
    gradients interpolate in sRGB, so stops are resampled in sRGB)."""
    env = cfg["environment"]
    N = nt.nodes.new
    coord = N("ShaderNodeTexCoord")
    if env.get("image"):
        mp = N("ShaderNodeMapping")
        mp.inputs["Rotation"].default_value[2] = math.pi  # three u = atan2(z,x); Blender's is rotated 180 deg after Y-up -> Z-up
        nt.links.new(coord.outputs["Generated"], mp.inputs["Vector"])
        tex = N("ShaderNodeTexEnvironment")
        tex.image = bpy.data.images.load(os.path.join(glb_dir, env["image"]))
        nt.links.new(mp.outputs[0], tex.inputs["Vector"])
        out = tex.outputs["Color"]
    else:
        sep = N("ShaderNodeSeparateXYZ")
        nt.links.new(coord.outputs["Generated"], sep.inputs[0])
        asin = N("ShaderNodeMath")
        asin.operation = "ARCSINE"
        nt.links.new(sep.outputs["Z"], asin.inputs[0])
        v = N("ShaderNodeMath")
        v.operation = "MULTIPLY_ADD"
        nt.links.new(asin.outputs[0], v.inputs[0])
        v.inputs[1].default_value, v.inputs[2].default_value = -1 / math.pi, 0.5
        ramp = N("ShaderNodeValToRGB")
        nt.links.new(v.outputs[0], ramp.inputs[0])
        stops = sorted((p, [srgb_from_linear(c) for c in colour(col)]) for p, col in env["stops"])
        els = ramp.color_ramp.elements
        n = 32  # ColorRamp limit
        for i in range(n):
            x = i / (n - 1)
            j = max(k for k in range(len(stops)) if stops[k][0] <= x or k == 0)
            (p0, c0), (p1, c1) = stops[j], stops[min(j + 1, len(stops) - 1)]
            t = 0 if p1 == p0 else min(max((x - p0) / (p1 - p0), 0), 1)
            c = [srgb_to_linear(a + (b - a) * t) for a, b in zip(c0, c1)]
            el = els[i] if i < 2 else els.new(x)
            el.position, el.color = x, (*c, 1)
        out = ramp.outputs["Color"]
    k = N("ShaderNodeMix")
    k.data_type, k.blend_type = "RGBA", "MULTIPLY"
    sock = {s.identifier: s for s in (*k.inputs, *k.outputs)}
    sock["Factor_Float"].default_value = 1.0
    nt.links.new(out, sock["A_Color"])
    sock["B_Color"].default_value = (env.get("intensity", 1.0),) * 3 + (1,)
    return sock["Result_Color"]


def at(track, i, default):
    """Value of a per-frame track at clip frame i (last value past the end), or default without a track."""
    return track[min(i, len(track) - 1)] if track else default


def keyframe_colour(sock, cfg, convert=lambda c: c):
    """Set a colour socket to cfg background, keyframed every frame when backgroundTrack is given."""
    tr = cfg["backgroundTrack"]
    for i in range(cfg["frame1"] - cfg["frame0"] + 1) if tr else [None]:
        sock.default_value = (*convert(at(tr, i or 0, cfg["background"])), 1)
        if i is not None:
            sock.keyframe_insert("default_value", frame=cfg["frame0"] + i)


def setup_world(cfg, scene, glb_dir):
    """Camera rays see the background colour; other rays see three's scene.environment (or black).
    Hemisphere lights are diffuse-only in three, so they live in the materials (hemi_group), not here:
    EEVEE Next bakes one world probe for diffuse and reflections and cannot keep them apart."""
    world = bpy.data.worlds.new("Ember3dWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    N = nt.nodes.new
    out = N("ShaderNodeOutputWorld")
    bg_cam = N("ShaderNodeBackground")
    keyframe_colour(bg_cam.inputs["Color"], cfg)
    bg_env = N("ShaderNodeBackground")
    if cfg["environment"]:
        nt.links.new(env_colour(nt, cfg, glb_dir), bg_env.inputs["Color"])
    else:
        bg_env.inputs["Color"].default_value = (*cfg["world"]["ambient"], 1)
    path = N("ShaderNodeLightPath")
    pick = N("ShaderNodeMixShader")
    nt.links.new(path.outputs["Is Camera Ray"], pick.inputs["Fac"])
    nt.links.new(bg_env.outputs[0], pick.inputs[1])
    nt.links.new(bg_cam.outputs[0], pick.inputs[2])
    nt.links.new(pick.outputs[0], out.inputs["Surface"])


def hemi_group(cfg, punctual, scene):
    """three HemisphereLight on a lit material: diffuse += base*(1-metal) * mix(ground, sky, 0.5*n.z+0.5) * I/pi,
    unshadowed. Added as an emission of exactly that, scaled by alpha (Blender is Z-up after import).
    The diffuse of the `punctual` lights (see setup_lights) is added to the same irradiance:
    colour * I/pi * max(n.l, 0) * three_attenuation(d) * smoothstep(cos outer, cos inner, cos angle) for spots."""
    g = bpy.data.node_groups.new("Ember3dHemi", "ShaderNodeTree")
    for name, kind in (("Base Color", "NodeSocketColor"), ("Metallic", "NodeSocketFloat"), ("Alpha", "NodeSocketFloat")):
        g.interface.new_socket(name, in_out="INPUT", socket_type=kind)
    g.interface.new_socket("Emission", in_out="OUTPUT", socket_type="NodeSocketShader")
    N, link = g.nodes.new, g.links.new
    gin, gout = N("NodeGroupInput"), N("NodeGroupOutput")
    sky, ground = N("ShaderNodeRGB"), N("ShaderNodeRGB")
    sky.name, ground.name = "HemiSky", "HemiGround"
    geo, sep = N("ShaderNodeNewGeometry"), N("ShaderNodeSeparateXYZ")
    w = N("ShaderNodeMath")
    w.operation = "MULTIPLY_ADD"
    w.inputs[1].default_value = w.inputs[2].default_value = 0.5
    link(geo.outputs["Normal"], sep.inputs[0])
    link(sep.outputs["Z"], w.inputs[0])

    def mix(blend, fac, a, b):
        m = N("ShaderNodeMix")
        m.data_type, m.blend_type = "RGBA", blend
        s = {x.identifier: x for x in (*m.inputs, *m.outputs)}
        for key, v in (("Factor_Float", fac), ("A_Color", a), ("B_Color", b)):
            if isinstance(v, (int, float)):
                s[key].default_value = v
            else:
                link(v, s[key])
        return s["Result_Color"]

    irr = mix("MIX", w.outputs[0], ground.outputs[0], sky.outputs[0])

    def op(kind, operation, *ins):
        m = N(kind)
        m.operation = operation
        for i, v in enumerate(ins):
            sock = m.inputs["Scale" if operation == "SCALE" and i else i]
            if isinstance(v, (int, float)):
                sock.default_value = v
            else:
                link(v, sock)
        scalar = kind == "ShaderNodeMath" or operation in ("LENGTH", "DOT_PRODUCT")
        return m.outputs["Value" if scalar else "Vector"]

    vm = lambda o, *a: op("ShaderNodeVectorMath", o, *a)  # noqa: E731
    fm = lambda o, *a: op("ShaderNodeMath", o, *a)  # noqa: E731
    f0, f1 = cfg["frame0"], cfg["frame1"]
    moving = []
    for p in punctual:
        name = p["ob"].name
        pos, dirn, inten = N("ShaderNodeCombineXYZ"), N("ShaderNodeCombineXYZ"), N("ShaderNodeValue")
        pos.name, dirn.name, inten.name = name + "|pos", name + "|dir", name + "|I"
        L = vm("SUBTRACT", pos.outputs[0], geo.outputs["Position"])
        d = vm("LENGTH", L)
        ln = vm("NORMALIZE", L)
        k = fm("MAXIMUM", vm("DOT_PRODUCT", geo.outputs["Normal"], ln), 0.0)
        k = fm("MULTIPLY", k, fm("DIVIDE", 1.0, fm("MAXIMUM", fm("POWER", d, p["decay"]), 0.01)))
        if p["cutoff"] > 0:
            win = fm("MAXIMUM", fm("SUBTRACT", 1.0, fm("POWER", fm("DIVIDE", d, p["cutoff"]), 4.0)), 0.0)
            k = fm("MULTIPLY", k, fm("MULTIPLY", win, win))
        if p["spot"]:
            mr = N("ShaderNodeMapRange")
            mr.interpolation_type = "SMOOTHSTEP"
            mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = p["spot"]
            link(vm("DOT_PRODUCT", vm("SCALE", ln, -1.0), dirn.outputs[0]), mr.inputs["Value"])
            k = fm("MULTIPLY", k, mr.outputs["Result"])
        k = fm("MULTIPLY", k, inten.outputs[0])
        sc = N("ShaderNodeVectorMath")
        sc.operation = "SCALE"
        sc.inputs[0].default_value = p["colour"]
        link(k, sc.inputs["Scale"])
        irr = vm("ADD", irr, sc.outputs[0])
        inten.outputs[0].default_value = p["intensity"] * p["mult"]
        for i, v in enumerate(p["track"] or []):
            inten.outputs[0].default_value = v * p["mult"]
            inten.outputs[0].keyframe_insert("default_value", frame=f0 + i)
        moving.append((p["ob"], pos, dirn))
    for f in (range(f0, f1 + 1) if any(animated(ob) for ob, _, _ in moving) else [None]):
        if f is not None:
            scene.frame_set(f)
        for ob, pos, dirn in moving:
            mw = ob.matrix_world
            for node, v in ((pos, mw.translation), (dirn, (mw.to_3x3() @ Vector((0, 0, -1))).normalized())):
                for i, c in enumerate("XYZ"):
                    node.inputs[c].default_value = v[i]
                    if f is not None and animated(ob):
                        node.inputs[c].keyframe_insert("default_value", frame=f)
    scene.frame_set(f0)
    col = mix("MULTIPLY", 1.0, irr, gin.outputs["Base Color"])
    k = N("ShaderNodeMath")
    k.operation = "MULTIPLY"
    one_minus = N("ShaderNodeMath")
    one_minus.operation = "SUBTRACT"
    one_minus.inputs[0].default_value = 1.0
    link(gin.outputs["Metallic"], one_minus.inputs[1])
    link(one_minus.outputs[0], k.inputs[0])
    link(gin.outputs["Alpha"], k.inputs[1])
    em = N("ShaderNodeEmission")
    link(col, em.inputs["Color"])
    link(k.outputs[0], em.inputs["Strength"])
    link(em.outputs[0], gout.inputs["Emission"])

    wc, hemis = cfg["world"], cfg["hemiLights"]

    def colours(i):
        s, gr = [0.0] * 3, [0.0] * 3
        for h in hemis:
            tr = cfg["lightTracks"].get(h["name"])
            I = tr[min(i, len(tr) - 1)] if tr else h["intensity"]
            kk = I * wc["hemiMult"] / math.pi
            hs, hg = (at(h.get(k + "Track"), i, h[k]) for k in ("sky", "ground"))
            s = [a + b * kk for a, b in zip(s, hs)]
            gr = [a + b * kk for a, b in zip(gr, hg)]
        return s, gr

    frames = range(f1 - f0 + 1) if any(h["name"] in cfg["lightTracks"] or h.get("skyTrack") or h.get("groundTrack")
                                       for h in hemis) else [None]
    for i in frames:
        s, gr = colours(i or 0)
        sky.outputs[0].default_value = (*s, 1)
        ground.outputs[0].default_value = (*gr, 1)
        if i is not None:
            sky.outputs[0].keyframe_insert("default_value", frame=f0 + i)
            ground.outputs[0].keyframe_insert("default_value", frame=f0 + i)
    s, gr = colours(0)
    return g, {"sky": [round(v, 5) for v in s], "ground": [round(v, 5) for v in gr]}


def add_hemi(mat, group):
    """Add the hemi emission beside the material's Principled BSDF (feeding its own inputs)."""
    p = principled(mat)
    out, lk = surface_link(mat)
    if p is None or lk is None or lk.from_node != p:
        return False
    nt = mat.node_tree
    gn = nt.nodes.new("ShaderNodeGroup")
    gn.node_tree = group
    for name in ("Base Color", "Metallic", "Alpha"):
        src = p.inputs[name]
        if src.links:
            nt.links.new(src.links[0].from_socket, gn.inputs[name])
        else:
            gn.inputs[name].default_value = src.default_value
    add = nt.nodes.new("ShaderNodeAddShader")
    add.name = "Ember3dHemiAdd"
    nt.links.new(p.outputs[0], add.inputs[0])
    nt.links.new(gn.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], out.inputs["Surface"])
    return True


# ---------------------------------------------------------------------------------- materials

def surface_link(mat):
    out = next((n for n in mat.node_tree.nodes if n.bl_idname == "ShaderNodeOutputMaterial" and n.is_active_output), None)
    if out is None:
        out = next((n for n in mat.node_tree.nodes if n.bl_idname == "ShaderNodeOutputMaterial"), None)
    if out is None or not out.inputs["Surface"].links:
        return None, None
    return out, out.inputs["Surface"].links[0]


def alpha_socket(mat):
    """The input that carries the material's alpha: Principled 'Alpha', or the Fac of the importer's
    unlit Mix(Transparent, shader). Unlit opaque materials get such a mix (Fac 1) inserted."""
    nt = mat.node_tree
    out, lk = surface_link(mat)
    if lk is None:
        return None
    node = lk.from_node
    if node.name.startswith("Ember3dHemiAdd"):
        node = node.inputs[0].links[0].from_node
    if node.bl_idname == "ShaderNodeBsdfPrincipled":
        return node.inputs["Alpha"]
    if node.bl_idname == "ShaderNodeMixShader":
        a = node.inputs[1].links
        fac = node.inputs["Fac"].links
        if a and a[0].from_node.bl_idname == "ShaderNodeBsdfTransparent" and not (
                fac and fac[0].from_node.bl_idname == "ShaderNodeLightPath"):
            return node.inputs["Fac"]
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    mix = nt.nodes.new("ShaderNodeMixShader")
    mix.inputs["Fac"].default_value = 1.0
    nt.links.new(tr.outputs[0], mix.inputs[1])
    nt.links.new(lk.from_socket, mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])
    return mix.inputs["Fac"]


def principled(mat):
    return next((n for n in mat.node_tree.nodes if n.bl_idname == "ShaderNodeBsdfPrincipled"), None)


def make_additive(mat):
    """three AdditiveBlending: dst + a*colour. Add(Transparent, Mix(a, black Emission, S)) with S the
    material's colour shader at full alpha gives exactly that (Transparent at weight 1 passes dst)."""
    nt = mat.node_tree
    a_sock = alpha_socket(mat)
    out, _ = surface_link(mat)
    if a_sock is None:
        return False
    a_src = a_sock.links[0].from_socket if a_sock.links else None
    a_val = a_sock.default_value
    if a_sock.node.bl_idname == "ShaderNodeBsdfPrincipled":
        for lk in list(a_sock.links):
            nt.links.remove(lk)
        a_sock.default_value = 1.0
        S = out.inputs["Surface"].links[0].from_socket  # Principled, or its hemi Add
    else:
        S = a_sock.node.inputs[2].links[0].from_socket
    black = nt.nodes.new("ShaderNodeEmission")
    black.inputs["Strength"].default_value = 0.0
    mix = nt.nodes.new("ShaderNodeMixShader")
    if a_src is not None:
        nt.links.new(a_src, mix.inputs["Fac"])
    else:
        mix.inputs["Fac"].default_value = a_val
    nt.links.new(black.outputs[0], mix.inputs[1])
    nt.links.new(S, mix.inputs[2])
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    add = nt.nodes.new("ShaderNodeAddShader")
    nt.links.new(tr.outputs[0], add.inputs[0])
    nt.links.new(mix.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], out.inputs["Surface"])
    mat.surface_render_method = "BLENDED"
    return True


def fog_group(fog):
    """Shared node group: Fac = three's fog factor from view depth, Color = fog colour (linear)."""
    g = bpy.data.node_groups.new("Ember3dFog", "ShaderNodeTree")
    g.interface.new_socket("Fac", in_out="OUTPUT", socket_type="NodeSocketFloat")
    g.interface.new_socket("Color", in_out="OUTPUT", socket_type="NodeSocketColor")
    N = g.nodes.new
    out = N("NodeGroupOutput")
    cam = N("ShaderNodeCameraData")
    col = N("ShaderNodeRGB")
    col.name = "FogColor"
    col.outputs[0].default_value = (*fog["color"], 1)

    def math(op, a, b=None, clamp=False):
        m = N("ShaderNodeMath")
        m.operation = op
        m.use_clamp = clamp
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                m.inputs[i].default_value = v
            else:
                g.links.new(v, m.inputs[i])
        return m.outputs[0]

    z = cam.outputs["View Z Depth"]
    if fog["type"] == "exp2":  # 1 - exp(-(density*z)^2), three FogExp2
        dz = math("MULTIPLY", z, fog["density"])
        dz.node.name = "FogDensity"
        fac = math("SUBTRACT", 1.0, math("EXPONENT", math("MULTIPLY", math("MULTIPLY", dz, dz), -1.0)))
    else:  # smoothstep-free linear ramp, three Fog
        fac = math("DIVIDE", math("SUBTRACT", z, fog["near"]), fog["far"] - fog["near"], clamp=True)
    g.links.new(fac, out.inputs["Fac"])
    g.links.new(col.outputs[0], out.inputs["Color"])
    return g


def add_fog(mat, group):
    """three mixes the shaded colour toward the fog colour and keeps alpha:
    out = mix(S, a*Emission(fog) + (1-a)*Transparent, fac) gives exactly that for S of alpha a."""
    nt = mat.node_tree
    a_sock = alpha_socket(mat)
    out, lk = surface_link(mat)
    if lk is None:
        return False
    src = lk.from_socket
    gn = nt.nodes.new("ShaderNodeGroup")
    gn.node_tree = group
    em = nt.nodes.new("ShaderNodeEmission")
    nt.links.new(gn.outputs["Color"], em.inputs["Color"])
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    fog_sh = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(tr.outputs[0], fog_sh.inputs[1])
    nt.links.new(em.outputs[0], fog_sh.inputs[2])
    if a_sock is not None and a_sock.links:
        nt.links.new(a_sock.links[0].from_socket, fog_sh.inputs["Fac"])
    else:
        fog_sh.inputs["Fac"].default_value = a_sock.default_value if a_sock is not None else 1.0
    final = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(gn.outputs["Fac"], final.inputs["Fac"])
    nt.links.new(src, final.inputs[1])
    nt.links.new(fog_sh.outputs[0], final.inputs[2])
    nt.links.new(final.outputs[0], out.inputs["Surface"])
    return True


def upstream_textures(socks):
    """Image Texture nodes feeding the given input sockets (not following texture vector inputs)."""
    seen, found, todo = set(), [], [lk.from_node for s in socks for lk in s.links]
    while todo:
        n = todo.pop()
        if n.name in seen:
            continue
        seen.add(n.name)
        if n.bl_idname == "ShaderNodeTexImage":
            found.append(n)
            continue
        todo += [lk.from_node for s in n.inputs for lk in s.links]
    return found


# three texture slot -> Principled inputs whose textures it moves (map also carries the alpha)
UV_SLOTS = {"map": ("Base Color", "Alpha"), "emissiveMap": ("Emission Color",), "alphaMap": ("Alpha",),
            "normalMap": ("Normal",), "bumpMap": ("Normal",), "roughnessMap": ("Roughness",),
            "metalnessMap": ("Metallic",)}


def uv_mapping(offset, repeat, rot):
    """three uv' = diag(repeat) R(-rot) uv + offset (Texture.setUvTransform, centre 0) in glTF UV space,
    v_blender = 1 - v_gltf. Returns Mapping node (TEXTURE type: out = S^-1 R^-1 (in - L)) location, z rotation
    and scale that give the same map in Blender UV: A = diag(sx, sy) R(rot), b = (sx sin + tx, 1 - sy cos - ty)."""
    (tx, ty), (sx, sy), c, s = offset, repeat, math.cos(rot), math.sin(rot)
    bx, by = sx * s + tx, 1 - sy * c - ty
    ux, uy = bx / sx, by / sy  # L = -A^-1 b = -R(-rot) (bx/sx, by/sy)
    return (-(c * ux + s * uy), -(-s * ux + c * uy), 0.0), (0.0, 0.0, -rot), (1 / sx, 1 / sy, 1.0)


def setup_uv_tracks(cfg, f0):
    """uvTracks: per-frame texture offset/rotation as a keyframed Mapping node before each Image Texture."""
    n = 0
    for name, slots in cfg["uvTracks"].items():
        mat = bpy.data.materials.get(name)
        if mat is None or not mat.use_nodes:
            continue
        nt, p = mat.node_tree, principled(mat)
        for slot, tr in slots.items():
            if p is not None:
                texs = upstream_textures([p.inputs[i] for i in UV_SLOTS.get(slot, ())])
            else:  # unlit: every texture of the material is its map
                texs = [x for x in nt.nodes if x.bl_idname == "ShaderNodeTexImage"] if slot == "map" else []
            for tex in texs:
                vec = tex.inputs["Vector"]
                src = vec.links[0].from_socket if vec.links else None
                if src is not None and src.node.bl_idname == "ShaderNodeMapping":  # importer's static t0 transform
                    v = src.node.inputs["Vector"]
                    src = v.links[0].from_socket if v.links else None
                if src is None:
                    src = nt.nodes.new("ShaderNodeTexCoord").outputs["UV"]
                mp = nt.nodes.new("ShaderNodeMapping")
                mp.name = "Ember3dUV|" + slot
                mp.vector_type = "TEXTURE"
                nt.links.new(src, mp.inputs["Vector"])
                nt.links.new(mp.outputs[0], vec)
                rots = tr.get("rotation") or [0.0] * len(tr["offset"])
                for i, (off, r) in enumerate(zip(tr["offset"], rots)):
                    for sock, val in zip(("Location", "Rotation", "Scale"), uv_mapping(off, tr["repeat"], r)):
                        mp.inputs[sock].default_value = val
                        mp.inputs[sock].keyframe_insert("default_value", frame=f0 + i)
                n += 1
        ad = nt.animation_data
        for fc in (ad.action.fcurves if ad and ad.action else []):
            if fc.data_path.startswith('nodes["Ember3dUV|'):
                for kp in fc.keyframe_points:
                    kp.interpolation = "LINEAR"
    return n


def three_display(c, exposure):
    """Linear colour -> three's display value: ACESFilmic fit at exposure, clamp, sRGB OETF (as aces_group)."""
    IN = ((0.59719, 0.35458, 0.04823), (0.07600, 0.90834, 0.01566), (0.02840, 0.13383, 0.83777))
    OUT = ((1.60475, -0.53108, -0.07367), (-0.10208, 1.10813, -0.00605), (-0.00327, -0.07276, 1.07602))
    x = [v * exposure / 0.6 for v in c]
    v = [sum(r[i] * x[i] for i in range(3)) for r in IN]
    v = [(a * (a + 0.0245786) - 0.000090537) / (a * (0.983729 * a + 0.432951) + 0.238081) for a in v]
    return [srgb_from_linear(min(max(sum(r[i] * v[i] for i in range(3)), 0.0), 1.0)) for r in OUT]


def display_luma(c, exposure):
    return sum(k * v for k, v in zip(LUM, three_display(c, exposure)))


def display_alpha(a, c, exposure):
    """world3d blends in display space: three shows a*T(c) over black, Blender T(a'*c). Solve a' (luma) by bisection."""
    Y = lambda col: display_luma(col, exposure)  # noqa: E731
    goal = a * Y(c)
    if goal <= 0 or a >= 1:
        return a
    lo, hi = 0.0, 1.0
    for _ in range(30):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if Y([mid * v for v in c]) < goal else (lo, mid)
    return (lo + hi) / 2


def tex_mean(texs):
    """Alpha-weighted mean linear colour of the first texture (1 when there is none)."""
    if not texs or texs[0].image is None or not texs[0].image.size[0]:
        return [1.0, 1.0, 1.0]
    img = texs[0].image
    px = np.empty(len(img.pixels), dtype=np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(-1, 4)
    rgb = px[:, :3]
    if img.colorspace_settings.name == "sRGB":
        rgb = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    w = px[:, 3] if px[:, 3].sum() > 0 else np.ones(len(px), dtype=np.float32)
    return [float(v) for v in (rgb * w[:, None]).sum(0) / w.sum()]


def flat_colour(mat, g, unlit):
    """Linear colour a flat material shows (before emissive tracks): unlit base, else emissive; None if lit-only."""
    p = principled(mat)
    if unlit:
        col = g.get("pbrMetallicRoughness", {}).get("baseColorFactor", [1, 1, 1, 1])[:3]
        return [a * b for a, b in zip(col, tex_mean([x for x in mat.node_tree.nodes if x.bl_idname == "ShaderNodeTexImage"]))]
    col = g.get("emissiveFactor", [0, 0, 0])
    if p is None or not any(col):
        return None
    return [a * b for a, b in zip(col, tex_mean(upstream_textures([p.inputs["Emission Color"]])))]


def setup_materials(cfg, gltf, f0, punctual, scene):
    gm = {m.get("name"): m for m in gltf.get("materials", [])}
    unlit = {n for n, m in gm.items() if "KHR_materials_unlit" in m.get("extensions", {})}
    rep = {"opacityTracks": 0, "displayAlpha": 0, "emissiveTracks": 0, "fogged": 0, "overrides": 0, "additive": 0}
    rep["uvTracks"] = setup_uv_tracks(cfg, f0)
    # world3d draws to the canvas with tone mapping in each shader, so blending happens in display space
    display_space = not cfg["backgroundToneMapped"] and cfg["tonemap"] == "fit" and cfg["toneMapping"] == "ACESFilmic"
    bg_luma = sum(k * srgb_from_linear(v) for k, v in zip(LUM, cfg["background"]))

    for name, track in cfg["opacityTracks"].items():
        mat = bpy.data.materials.get(name)
        g = gm.get(name, {})
        if mat is None or not mat.use_nodes or g.get("alphaMode", "OPAQUE") == "OPAQUE":
            continue  # three ignores opacity on transparent:false materials
        sock = alpha_socket(mat)
        base = g.get("pbrMetallicRoughness", {}).get("baseColorFactor", [1, 1, 1, 1])[3]
        nt = mat.node_tree
        if sock.links:  # texture alpha x factor: scale it by opacity/exported opacity
            m = nt.nodes.new("ShaderNodeMath")
            m.operation = "MULTIPLY"
            nt.links.new(sock.links[0].from_socket, m.inputs[0])
            nt.links.new(m.outputs[0], sock)
            target, scale = m.inputs[1], (1 / base if base > 0 else 1)
        else:  # a Value node, so hemi/fog/additive, which link the alpha source, follow the track
            v = nt.nodes.new("ShaderNodeValue")
            nt.links.new(v.outputs[0], sock)
            target, scale = v.outputs[0], 1.0
        col = flat_colour(mat, g, name in unlit) if display_space else None
        if col is not None:  # solve a' so that T(a' c) = a T(c) (ShardF); exact over black, flat colours only
            rep["displayAlpha"] += 1
            em = cfg["emissiveTracks"].get(name)
            strength = 1.0 if name in unlit else g.get("extensions", {}).get(
                "KHR_materials_emissive_strength", {}).get("emissiveStrength", 1.0)
            cache, solved = {}, []
            for i, v in enumerate(track):
                s = em[min(i, len(em) - 1)] if em else strength
                key = (round(v, 5), round(s, 5))
                if key not in cache:
                    c = [x * s for x in col]
                    # over-black holds only for colours well above the dark frame they fade on
                    bright = display_luma(c, cfg["exposure"]) >= 4 * bg_luma
                    cache[key] = display_alpha(v, c, cfg["exposure"]) if bright else v
                solved.append(cache[key])
            track = solved
        for i, v in enumerate(track):
            target.default_value = v * scale
            target.keyframe_insert("default_value", frame=f0 + i)
        mat.surface_render_method = "BLENDED"
        # a near-opaque mesh never shows its own back layers in three (depth write; ext60-c switches it off at
        # opacity <= 0.6). Blender sorts blended surfaces per object, so overlap is off (per-object depth
        # prepass) above that opacity; below it the prepass would hide what lies behind a faded mesh
        prev = None
        for i, v in enumerate(cfg["opacityTracks"][name]):
            if (v <= 0.6) != prev:
                prev = mat.use_transparency_overlap = v <= 0.6
                mat.keyframe_insert("use_transparency_overlap", frame=f0 + i)
        rep["opacityTracks"] += 1

    for name, track in cfg["emissiveTracks"].items():
        mat = bpy.data.materials.get(name)
        p = mat and mat.use_nodes and principled(mat)
        if not p:
            continue
        s = p.inputs["Emission Strength"]
        for i, v in enumerate(track):  # importer maps KHR_materials_emissive_strength 1:1
            s.default_value = v
            s.keyframe_insert("default_value", frame=f0 + i)
        rep["emissiveTracks"] += 1

    for mat in bpy.data.materials:
        ov = by_glob(cfg["materials"], mat.name)
        if not ov or not mat.use_nodes:
            continue
        rep["overrides"] += 1
        p = principled(mat)
        for k, v in ov.get("inputs", {}).items():  # any Principled BSDF input by its UI name
            if p and k in p.inputs:
                p.inputs[k].default_value = (*v, 1) if isinstance(v, list) and len(v) == 3 else v
        if "alpha" in ov:
            sock = alpha_socket(mat)
            if sock.links:
                nt = mat.node_tree
                m = nt.nodes.new("ShaderNodeMath")
                m.operation = "MULTIPLY"
                nt.links.new(sock.links[0].from_socket, m.inputs[0])
                nt.links.new(m.outputs[0], sock)
                m.inputs[1].default_value = ov["alpha"]
            else:
                sock.default_value = ov["alpha"]
            mat.surface_render_method = "BLENDED"
        if "hide" in ov:
            for ob in bpy.data.objects:
                if ob.type == "MESH" and any(s.material == mat for s in ob.material_slots):
                    ob.hide_render = ob.hide_viewport = bool(ov["hide"])

    hemi, rep["hemi"] = hemi_group(cfg, punctual, scene)
    rep["punctualDiffuse"] = [p["ob"].name for p in punctual]
    rep["hemiMaterials"] = sum(add_hemi(m, hemi) for m in bpy.data.materials if m.use_nodes) if (
        cfg["hemiLights"] or punctual) else 0

    additive = set()
    for mat in bpy.data.materials:  # after alpha/opacity so the additive mix reads the final alpha
        ov = by_glob(cfg["materials"], mat.name) or {}
        if mat.use_nodes and ov.get("additive", any(fnmatch.fnmatchcase(mat.name, p) for p in cfg["additive"])):
            if make_additive(mat):
                additive.add(mat.name)
    rep["additive"] = len(additive)

    fog = cfg["fog"]
    if fog and (fog.get("density", 0) > 0 or fog["type"] == "linear"):
        group = fog_group(fog)
        exclude = cfg["fogExclude"] if cfg["fogExclude"] is not None else sorted(unlit)
        for mat in bpy.data.materials:
            if not mat.use_nodes:
                continue
            ov = by_glob(cfg["materials"], mat.name) or {}
            skip = any(fnmatch.fnmatchcase(mat.name, p) for p in exclude) and not any(
                fnmatch.fnmatchcase(mat.name, p) for p in cfg["fogInclude"])
            if mat.name in additive or ov.get("fog") is False or (skip and ov.get("fog") is not True):
                continue
            rep["fogged"] += add_fog(mat, group)
    return rep


# ---------------------------------------------------------------------------------- compositor

class Comp:
    """Tiny helper for building compositor node chains."""

    def __init__(self, tree):
        self.t = tree

    def node(self, kind, **props):
        n = self.t.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        return n

    def math(self, op, a, b=None, c=None, clamp=False):
        m = self.node("CompositorNodeMath", operation=op, use_clamp=clamp)
        for i, v in enumerate((a, b, c)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                m.inputs[i].default_value = v
            else:
                self.t.links.new(v, m.inputs[i])
        return m.outputs[0]

    def dot(self, ch, row):
        """row[0]*r + row[1]*g + row[2]*b"""
        return self.math("MULTIPLY_ADD", ch[0], row[0], self.math("MULTIPLY_ADD", ch[1], row[1], self.math("MULTIPLY", ch[2], row[2])))

    def split(self, sock):
        s = self.node("CompositorNodeSeparateColor")
        self.t.links.new(sock, s.inputs[0])
        return [s.outputs[i] for i in range(3)], s.outputs[3]

    def join(self, ch, alpha=None):
        c = self.node("CompositorNodeCombineColor")
        for i in range(3):
            self.t.links.new(ch[i], c.inputs[i])
        if alpha is not None:
            self.t.links.new(alpha, c.inputs[3])
        return c.outputs[0]


def aces_group():
    """three.js ACESFilmicToneMapping (Stephen Hill fit) node for node; Blender 4.3 has no ACES view."""
    g = bpy.data.node_groups.new("ThreeACESFilmic", "CompositorNodeTree")
    g.interface.new_socket("Image", in_out="INPUT", socket_type="NodeSocketColor")
    g.interface.new_socket("Exposure", in_out="INPUT", socket_type="NodeSocketFloat")
    g.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    C = Comp(g)
    gin, gout = C.node("NodeGroupInput"), C.node("NodeGroupOutput")
    ch, alpha = C.split(gin.outputs[0])
    k = C.math("DIVIDE", gin.outputs[1], 0.6)  # color *= toneMappingExposure / 0.6
    ch = [C.math("MULTIPLY", c, k) for c in ch]
    IN = ((0.59719, 0.35458, 0.04823), (0.07600, 0.90834, 0.01566), (0.02840, 0.13383, 0.83777))
    OUT = ((1.60475, -0.53108, -0.07367), (-0.10208, 1.10813, -0.00605), (-0.00327, -0.07276, 1.07602))
    v = [C.dot(ch, r) for r in IN]
    fit = []
    for x in v:  # RRTAndODTFit: (x(x+0.0245786)-0.000090537) / (x(0.983729x+0.432951)+0.238081)
        a = C.math("SUBTRACT", C.math("MULTIPLY", x, C.math("ADD", x, 0.0245786)), 0.000090537)
        b = C.math("MULTIPLY_ADD", x, C.math("MULTIPLY_ADD", x, 0.983729, 0.4329510), 0.238081)
        fit.append(C.math("DIVIDE", a, b))
    res = [C.math("ADD", C.dot(fit, r), 0.0, clamp=True) for r in OUT]
    g.links.new(C.join(res, alpha), gout.inputs[0])
    return g


def screen_image(name, w, h, fn):
    """Non-colour float image of fn(u, v) in 0..1 UV (v up), packed into the .blend."""
    img = bpy.data.images.new(name, w, h, float_buffer=True, is_data=True)
    px = []
    for y in range(h):
        v = (y + 0.5) / h
        for x in range(w):
            f = fn((x + 0.5) / w, v)
            px += (f, f, f, 1.0)
    img.pixels.foreach_set(px)
    img.pack()
    return img


def smoothstep(e0, e1, x):
    t = min(max((x - e0) / (e1 - e0), 0.0), 1.0)
    return t * t * (3 - 2 * t)


def grade(C, img, post, size, frames):
    """camera_post.js grade shader (index.html GradeShader), on display-referred sRGB values."""
    temp = -post.get("tempKOffset", 0) / 10000
    T = (1 - temp, 1.0, 1 + temp)
    L = [v / 255 for v in post.get("shadowLift255", [0, 0, 0])]
    k, p = post.get("contrast", 1.0), post.get("contrastPivot", 0.45)
    sat, red = post.get("saturation", 1.0), post.get("redSaturationMult", 1.0)
    ch, alpha = C.split(img)
    # c*T, c + L(1-c), (c-p)k + p  ==  c*T*(1-L)*k + L*k + p(1-k)
    ch = [C.math("MULTIPLY_ADD", ch[i], T[i] * (1 - L[i]) * k, L[i] * k + p * (1 - k)) for i in range(3)]
    lum = C.dot(ch, LUM)
    redness = C.math("MULTIPLY", C.math("SUBTRACT", ch[0], C.math("MAXIMUM", ch[1], ch[2])), 4.0, clamp=True)
    s = C.math("MULTIPLY_ADD", redness, sat * (red - 1), sat)
    ch = [C.math("MULTIPLY_ADD", C.math("SUBTRACT", c, lum), s, lum) for c in ch]
    corner, radius = post.get("vignetteCornerMultiply"), post.get("vignetteRadius", 0.8)
    if corner is not None and corner != 1:
        w, h = size
        vig = screen_image("Ember3dVignette", w, h, lambda u, v: 1 + (corner - 1) * smoothstep(
            radius * 0.5, 1.0, math.hypot(u - 0.5, v - 0.5) / 0.70711))
        vn = C.node("CompositorNodeImage", image=vig)
        ch = [C.math("MULTIPLY", c, vn.outputs[0]) for c in ch]
    sigma = post.get("grainSigma255", 0) / 255
    if sigma:  # per-pixel gaussian luma grain; one packed field, shifted (wrapping) by a random offset every frame
        rng = random.Random(1)
        w, h = size
        noise = bpy.data.images.new("Ember3dGrain", w, h, float_buffer=True, is_data=True)
        px = []
        for _ in range(w * h):
            g = rng.gauss(0.0, sigma)
            px += (g, g, g, 1.0)
        noise.pixels.foreach_set(px)
        noise.pack()
        nn = C.node("CompositorNodeImage", image=noise)
        tr = C.node("CompositorNodeTranslate", wrap_axis="BOTH")
        C.t.links.new(nn.outputs[0], tr.inputs[0])
        for f in range(frames[0], frames[1] + 1):
            for i, span in ((1, w), (2, h)):
                tr.inputs[i].default_value = rng.randrange(span)
                tr.inputs[i].keyframe_insert("default_value", frame=f)
        n = tr.outputs[0]
        ch = [C.math("ADD", c, n) for c in ch]
    ch = [C.math("ADD", c, 0.0, clamp=True) for c in ch]
    return C.join(ch, alpha)


def setup_compositor(cfg, scene):
    scene.use_nodes = True
    tree = scene.node_tree
    tree.nodes.clear()
    C = Comp(tree)
    rl = C.node("CompositorNodeRLayers")
    comp = C.node("CompositorNodeComposite")
    view = C.node("CompositorNodeViewer")
    img = rl.outputs["Image"]

    def bg_over(sock, convert=lambda c: c):
        rgb = C.node("CompositorNodeRGB")
        keyframe_colour(rgb.outputs[0], cfg, convert)
        ao = C.node("CompositorNodeAlphaOver")
        tree.links.new(rgb.outputs[0], ao.inputs[1])
        tree.links.new(sock, ao.inputs[2])
        return ao.outputs[0]

    fit = cfg["tonemap"] == "fit" and cfg["toneMapping"] == "ACESFilmic"
    if cfg["backgroundToneMapped"]:
        img = bg_over(img)
    if fit:
        gn = C.node("CompositorNodeGroup")
        gn.node_tree = aces_group()
        gn.inputs["Exposure"].default_value = cfg["exposure"]
        tree.links.new(img, gn.inputs[0])
        img = gn.outputs[0]
    if fit or cfg["post"] or not cfg["backgroundToneMapped"]:
        # to display-referred sRGB: three's clear colour and its grade live there
        cs = C.node("CompositorNodeConvertColorSpace", from_color_space="Linear Rec.709", to_color_space="sRGB")
        tree.links.new(img, cs.inputs[0])
        img = cs.outputs[0]
        if not cfg["backgroundToneMapped"]:
            img = bg_over(img, lambda col: [srgb_from_linear(c) for c in col])
        if cfg["post"]:
            img = grade(C, img, cfg["post"], cfg["render"]["resolution"], (cfg["frame0"], cfg["frame1"]))
        back = C.node("CompositorNodeConvertColorSpace", from_color_space="sRGB", to_color_space="Linear Rec.709")
        tree.links.new(img, back.inputs[0])
        img = back.outputs[0]
    tree.links.new(img, comp.inputs[0])
    tree.links.new(img, view.inputs[0])

    vs = scene.view_settings
    vs.look = "None"
    if fit:
        vs.view_transform, vs.exposure = "Standard", 0.0  # Standard = plain sRGB OETF, undoes the conversion above
    else:
        names = {"ACESFilmic": "AgX", "AgX": "AgX", "Neutral": "Khronos PBR Neutral", "None": "Standard"}
        vs.view_transform = cfg["viewTransform"] or names.get(cfg["toneMapping"], "Standard")
        vs.look = cfg["look"]
        vs.exposure = math.log2(cfg["exposure"]) + cfg["viewExposureStops"]
    vs.gamma = 1.0
    scene.display_settings.display_device = "sRGB"
    scene.sequencer_colorspace_settings.name = "sRGB"


def srgb_from_linear(c):
    return c * 12.92 if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055


# ---------------------------------------------------------------------------------- entry

def billboard_sprites(scene, cam, frame):
    """three Sprites face the image plane at every frame; the export bakes `<name>_sprite` quads facing the
    camera at the shot's middle frame. Copy Rotation (world, replace) from an empty parented to the camera
    that holds the quad's rotation relative to the camera at that frame; location and scale stay baked."""
    scene.frame_set(frame)
    rc = cam.matrix_world.decompose()[1]
    n = 0
    for ob in list(scene.objects):
        if ob.type != "MESH" or not ob.name.endswith("_sprite"):
            continue
        h = bpy.data.objects.new(ob.name + "|billboard", None)
        scene.collection.objects.link(h)
        h.parent = cam
        h.rotation_mode = "QUATERNION"
        h.rotation_quaternion = rc.inverted() @ ob.matrix_world.decompose()[1]
        c = ob.constraints.new("COPY_ROTATION")
        c.target = h
        n += 1
    scene.frame_set(scene.frame_start)
    return n


def apply_render_profile(scene):
    """Env-driven render profile, shared by setup() and sandbox/living/blender_living.py.

    With no EMBER_* variable set nothing is touched, so the default output stays byte-identical.
    blender_living.py imports this module, so it calls the same helper. See the profile table in
    SCENE-REPORT.md.
    """
    env = os.environ
    if "EMBER_ENGINE" in env:
        engines = {"cycles": "CYCLES", "eevee": "BLENDER_EEVEE_NEXT"}
        scene.render.engine = engines.get(env["EMBER_ENGINE"].lower()) or sys.exit(
            "EMBER_ENGINE must be cycles or eevee, got %r" % env["EMBER_ENGINE"])
    if scene.render.engine == "CYCLES":
        cyc = scene.cycles
        if "EMBER_CYCLES_SAMPLES" in env:
            cyc.samples = int(env["EMBER_CYCLES_SAMPLES"])
        if "EMBER_CYCLES_ADAPTIVE" in env or "EMBER_CYCLES_ADAPTIVE_THRESHOLD" in env:
            on = env.get("EMBER_CYCLES_ADAPTIVE", "on").lower() in ("1", "on", "true", "yes")
            cyc.use_adaptive_sampling = on
            if on:
                cyc.adaptive_threshold = float(env.get("EMBER_CYCLES_ADAPTIVE_THRESHOLD", "0.01"))
        for var, prop in (("EMBER_CYCLES_MAX_BOUNCES", "max_bounces"),
                          ("EMBER_CYCLES_DIFFUSE_BOUNCES", "diffuse_bounces"),
                          ("EMBER_CYCLES_GLOSSY_BOUNCES", "glossy_bounces")):
            if var in env:
                setattr(cyc, prop, int(env[var]))
        if "EMBER_DENOISER" in env:
            d = env["EMBER_DENOISER"].lower()
            cyc.use_denoising = d != "off"
            if d != "off":
                cyc.denoiser = {"oidn": "OPENIMAGEDENOISE", "optix": "OPTIX"}.get(d) or sys.exit(
                    "EMBER_DENOISER must be oidn, optix or off, got %r" % env["EMBER_DENOISER"])
    elif "EMBER_CYCLES_SAMPLES" in env:  # EEVEE has no samples, the count maps to TAA render samples
        scene.eevee.taa_render_samples = int(env["EMBER_CYCLES_SAMPLES"])


def setup(glb_path):
    gltf = read_glb_json(glb_path)
    cfg = load_config(glb_path, gltf)
    scene = import_glb(glb_path, cfg["fps"])
    f0, f1 = cfg["frame0"], cfg["frame1"]
    shift_animation(f0)
    scene.frame_start, scene.frame_end = f0, f1
    scene.frame_current = f0

    cam = bpy.data.objects.get("Camera_" + cfg["shot"]) or next(
        (o for o in scene.objects if o.type == "CAMERA"), None)
    if cam is None:
        sys.exit("no camera in %s" % glb_path)
    scene.camera = cam

    r = scene.render
    r.engine = "BLENDER_EEVEE_NEXT"
    r.resolution_x, r.resolution_y = cfg["render"]["resolution"]
    r.resolution_percentage = 100
    r.film_transparent = True  # background is composited, see setup_compositor
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGB"
    scene.eevee.taa_render_samples = cfg["render"]["samples"]
    scene.eevee.use_raytracing = False  # three has no screen-space GI/reflections
    apply_render_profile(scene)

    rep = {"shot": cfg["shot"], "extras": cfg["hasExtras"], "override": cfg["override"], "frames": [f0, f1],
           "camera": cam.name}
    rep["lines"] = lines_to_tubes(cfg, scene, cam)
    rep["sprites"] = billboard_sprites(scene, cam, (f0 + f1) // 2)
    rep["lights"], punctual = setup_lights(cfg, gltf, f0, cam)
    setup_world(cfg, scene, os.path.dirname(os.path.abspath(glb_path)))
    rep["materials"] = setup_materials(cfg, gltf, f0, punctual, scene)
    setup_compositor(cfg, scene)
    rep["view"] = [scene.view_settings.view_transform, cfg["tonemap"], cfg["exposure"]]
    print("SCENE " + json.dumps(rep), flush=True)
    scene["ember3d_config"] = json.dumps(cfg)  # resolved config, readable from the .blend
    return scene, cfg


def save_blend(path):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(path), compress=True, copy=False)
    print("WROTE " + path, flush=True)


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if len(argv) not in (1, 2):
        sys.exit("usage: setup_scene.py -- <file.glb> [<out.blend>]")
    setup(argv[0])
    if len(argv) == 2:
        save_blend(argv[1])
