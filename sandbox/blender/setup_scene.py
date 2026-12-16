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
    "lights": {"directional": 1.0, "point": 1.0, "spot": 1.0, "byName": {}, "shadows": {}},
    "lightTracks": {}, "opacityTracks": {}, "emissiveTracks": {},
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
    bpy.ops.import_scene.gltf(filepath=path)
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


def setup_lights(cfg, gltf, f0):
    defs = gltf.get("extensions", {}).get("KHR_lights_punctual", {}).get("lights", [])
    kinds = {"SUN": "directional", "POINT": "point", "SPOT": "spot"}
    lc = cfg["lights"]
    report = {}
    for node in gltf.get("nodes", []):
        li = node.get("extensions", {}).get("KHR_lights_punctual", {}).get("light")
        if li is None:
            continue
        ob = bpy.data.objects.get(node.get("name", ""))
        if ob is None or ob.type != "LIGHT":
            continue
        L = ob.data
        kind = kinds[L.type]
        mult = lc.get(kind, 1.0) * by_glob(lc["byName"], ob.name, 1.0)
        intensity = defs[li].get("intensity", 1.0)
        L.energy = light_power(L.type, intensity) * mult
        if L.type != "SUN":
            L.shadow_soft_size = 0.0  # three punctual lights are points
        # world3d has no shadow map; first10s only shadows lights with castShadow (not in glTF)
        L.use_shadow = bool(by_glob(lc["shadows"], ob.name, lc["shadows"].get("default", False)))
        track = cfg["lightTracks"].get(ob.name)
        if track:
            for i, v in enumerate(track):
                L.energy = light_power(L.type, v) * mult
                L.keyframe_insert("energy", frame=f0 + i)
        report[ob.name] = round(L.energy, 4)
    return report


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
    bg_cam.inputs["Color"].default_value = (*cfg["background"], 1)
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


def hemi_group(cfg):
    """three HemisphereLight on a lit material: diffuse += base*(1-metal) * mix(ground, sky, 0.5*n.z+0.5) * I/pi,
    unshadowed. Added as an emission of exactly that, scaled by alpha (Blender is Z-up after import)."""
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
    f0, f1 = cfg["frame0"], cfg["frame1"]

    def colours(i):
        s, gr = [0.0] * 3, [0.0] * 3
        for h in hemis:
            tr = cfg["lightTracks"].get(h["name"])
            I = tr[min(i, len(tr) - 1)] if tr else h["intensity"]
            kk = I * wc["hemiMult"] / math.pi
            s = [a + b * kk for a, b in zip(s, h["sky"])]
            gr = [a + b * kk for a, b in zip(gr, h["ground"])]
        return s, gr

    frames = range(f1 - f0 + 1) if any(h["name"] in cfg["lightTracks"] for h in hemis) else [None]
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


def setup_materials(cfg, gltf, f0):
    gm = {m.get("name"): m for m in gltf.get("materials", [])}
    unlit = {n for n, m in gm.items() if "KHR_materials_unlit" in m.get("extensions", {})}
    rep = {"opacityTracks": 0, "emissiveTracks": 0, "fogged": 0, "overrides": 0, "additive": 0}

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
        else:
            target, scale = sock, 1.0
        for i, v in enumerate(track):
            target.default_value = v * scale
            target.keyframe_insert("default_value", frame=f0 + i)
        mat.surface_render_method = "BLENDED"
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

    hemi, rep["hemi"] = hemi_group(cfg)
    rep["hemiMaterials"] = sum(add_hemi(m, hemi) for m in bpy.data.materials if m.use_nodes) if cfg["hemiLights"] else 0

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

    def bg_over(sock, colour):
        rgb = C.node("CompositorNodeRGB")
        rgb.outputs[0].default_value = (*colour, 1)
        ao = C.node("CompositorNodeAlphaOver")
        tree.links.new(rgb.outputs[0], ao.inputs[1])
        tree.links.new(sock, ao.inputs[2])
        return ao.outputs[0]

    bg = cfg["background"]
    fit = cfg["tonemap"] == "fit" and cfg["toneMapping"] == "ACESFilmic"
    if cfg["backgroundToneMapped"]:
        img = bg_over(img, bg)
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
            img = bg_over(img, [srgb_from_linear(c) for c in bg])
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

    rep = {"shot": cfg["shot"], "extras": cfg["hasExtras"], "override": cfg["override"], "frames": [f0, f1],
           "camera": cam.name}
    rep["lines"] = lines_to_tubes(cfg, scene, cam)
    rep["lights"] = setup_lights(cfg, gltf, f0)
    setup_world(cfg, scene, os.path.dirname(os.path.abspath(glb_path)))
    rep["materials"] = setup_materials(cfg, gltf, f0)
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
