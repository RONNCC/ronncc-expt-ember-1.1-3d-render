"""Render a baked living-world .glb (src/living/export-gltf.mjs) in Blender: Cycles 4K stills or an EEVEE clip.

blender -b --factory-startup --python-exit-code 1 -P blender_living.py -- <file.glb> <shot> <still|clip> <frames> <out>

  <shot>    shot name; the camera is Camera_<shot> (the glb's animation clip has the same name)
  <frames>  still: comma list of film frames, or "ends" = first,mid,last frame of the bake
            clip:  "all" or "<a>-<b>" (film frames, 30 fps, frame = round(t*30))
  <out>     still: directory, writes <shot>_f<frame>.png
            clip:  .mp4 path; PNG frames go to <out-without-ext>_frames/, then ffmpeg (libx264, crf 17)

The scene is built by the legacy sandbox/blender/setup_scene.py (imported as a module: world, hemisphere lights,
fog, light energies and tracks, opacity/emissive tracks, ACESFilmic compositor fit) since the living exporter
writes the same extras.ember3d schema. On top of it this script applies the living extras: camera fov per frame
(three vertical fov -> lens on a 24 mm vertical sensor), depth of field (f-stop + focus distance per frame), fog
density per frame (rain thickens the air), material roughness tracks, and the weather wetness on road-like
materials when the page did not already bake their roughness.

Stills are denoised with OpenImageDenoise (oidnDenoise CLI, image l7-blender-oidn; see BLENDER-LIVING.md).
Env: SAMPLES (Cycles, default 64), DENOISE (1; 0 keeps the raw Cycles still), STILL_RES (3840x1920), CLIP_RES (1280x640), EEVEE_SAMPLES (16),
     LEGACY_DIR (default ../blender next to this file). EEVEE needs a GL context: run under Xvfb.
"""
import fnmatch
import json
import math
import os
import shutil
import subprocess
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.environ.get("LEGACY_DIR", os.path.join(HERE, "..", "blender")))
import bpy  # noqa: E402
import mathutils  # noqa: E402

sys.path.insert(0, HERE)
import rain  # noqa: E402
import sea  # noqa: E402
import setup_scene  # noqa: E402
import look  # noqa: E402
import sim_rider  # noqa: E402
import sim_umbrellas  # noqa: E402

ROAD_GLOBS = ("*road*", "*asphalt*", "*street*", "*sidewalk*", "*pavement*", "*kerb*", "*curb*", "*zebra*", "*crossing*", "*ground*")


def res(env, default):
    return [int(x) for x in os.environ.get(env, default).lower().split("x")]


def principled(mat):
    if not mat.use_nodes:
        return None
    return next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)


def add_map_lamp(cfg, scene):
    """The desk lamp over the child's map (the district carries no Light objects). Its light is computed in the materials
    of the table things, the way setup_scene treats unshadowed point lights: a sampled lamp beside hundreds of emissive
    meshes arrives as speckle at low sample counts, and this way the folds of the paper shade cleanly."""
    from mathutils import Vector
    bulb = next((o for o in bpy.data.objects if o.name.startswith("childMap.lampBulb")), None)
    paper = next((o for o in bpy.data.objects if o.name.startswith("childMap.paper")), None)
    if bulb is None or paper is None:
        return None
    scene.frame_set(cfg["frame0"])
    bpy.context.view_layer.update()  # matrix_world of freshly imported children is stale until then
    opts = cfg.get("mapLamp") or {}
    at = bulb.matrix_world.translation.copy()
    aim = paper.matrix_world @ (sum((Vector(c) for c in paper.bound_box), Vector()) / 8) + Vector(opts.get("aimOffset", (0, 0, 0)))
    axis = (aim - at).normalized()
    tint = tuple(opts.get("color", (1.0, 0.78, 0.52)))
    n_mats = 0
    frames = cfg.get("renderFrames") or range(cfg["frame0"], cfg["frame1"] + 1)
    for mat in bpy.data.materials:
        if not mat.use_nodes or not mat.name.startswith("childMap.") or mat.name.startswith("childMap.glow"):
            continue
        p = principled(mat)
        nt = mat.node_tree
        out = next((n for n in nt.nodes if n.type == "OUTPUT_MATERIAL" and n.inputs["Surface"].links), None)
        if p is None or out is None:
            continue

        def node(kind, op, *args):
            n = nt.nodes.new(kind)
            n.operation = op
            for i, v in enumerate(args):
                if isinstance(v, bpy.types.NodeSocket):
                    nt.links.new(v, n.inputs[i])
                else:
                    n.inputs[i].default_value = v
            return n

        def vm(op, *args):
            return node("ShaderNodeVectorMath", op, *args).outputs["Value" if op in ("DOT_PRODUCT", "LENGTH") else "Vector"]

        def m(op, *args):
            return node("ShaderNodeMath", op, *args).outputs[0]

        geo = nt.nodes.new("ShaderNodeNewGeometry")
        to = vm("SUBTRACT", tuple(at), geo.outputs["Position"])
        dist = vm("LENGTH", to)
        unit = vm("NORMALIZE", to)
        bent = p.inputs["Normal"].links  # the folds are a normal map
        normal = bent[0].from_socket if bent else geo.outputs["Normal"]
        facing = m("MAXIMUM", vm("DOT_PRODUCT", normal, unit), 0.0)
        off_axis = m("SUBTRACT", 1.0, m("MULTIPLY", vm("DOT_PRODUCT", unit, tuple(axis)), -1.0))
        cone = m("POWER", math.e, m("MULTIPLY", off_axis, -1.0 / opts.get("spread", 0.12)))
        tinted = tint
        power = m("MULTIPLY", m("DIVIDE", m("MULTIPLY", facing, cone), m("MULTIPLY", dist, dist)), opts.get("power", 0.4))
        dapple = opts.get("dapple", 0.0)
        if dapple:  # the light reaches the table through the leaves of the plaza tree: broad soft patches
            nz = nt.nodes.new("ShaderNodeTexNoise")
            nz.inputs["Scale"].default_value = opts.get("dappleScale", 6.0)
            nz.inputs["Detail"].default_value = 1.5
            nt.links.new(geo.outputs["Position"], nz.inputs["Vector"])
            shade = nt.nodes.new("ShaderNodeMapRange")
            shade.interpolation_type = "SMOOTHSTEP"
            for k, v in zip(("From Min", "From Max", "To Min", "To Max"), (0.38, 0.62, 1.0 - dapple, 1.0 + dapple * 0.45)):
                shade.inputs[k].default_value = v
            nt.links.new(nz.outputs["Fac"], shade.inputs["Value"])
            power = m("MULTIPLY", power, shade.outputs["Result"])
        move = opts.get("move")
        if move:  # a broad soft shadow travels across the table; the light is cool and low before it and warm after it
            def track(points, name):  # value by film frame, straight between the points
                val = nt.nodes.new("ShaderNodeValue")
                val.name = name
                for f in frames:
                    i = max(1, next((k for k, q in enumerate(points) if q[0] >= f), len(points) - 1))
                    (fa, va), (fb, vb) = points[i - 1], points[i]
                    val.outputs[0].default_value = va + (vb - va) * min(1.0, max(0.0, (f - fa) / (fb - fa)))
                    val.outputs[0].keyframe_insert("default_value", frame=f)
                return val.outputs[0]

            def gauss(x, width):
                q = m("DIVIDE", x, width)
                return m("POWER", math.e, m("MULTIPLY", m("MULTIPLY", q, q), -1.0))

            rel = nt.nodes.new("ShaderNodeSeparateXYZ")
            nt.links.new(vm("SUBTRACT", geo.outputs["Position"], tuple(paper.matrix_world.translation)), rel.inputs[0])
            # metres ahead of the middle of the shadow, measured along the table; the shadow lies at a slant
            d = m("SUBTRACT", m("ADD", rel.outputs[0], m("MULTIPLY", rel.outputs[1], move["slant"])), track(move["at"], "ShadowAt"))
            power = m("MULTIPLY", power, m("SUBTRACT", 1.0, m("MULTIPLY", gauss(d, move["width"]), move["depth"])))
            ahead = nt.nodes.new("ShaderNodeMapRange")
            ahead.interpolation_type = "SMOOTHSTEP"
            ahead.inputs["From Min"].default_value, ahead.inputs["From Max"].default_value = -move["width"], move["width"]
            nt.links.new(d, ahead.inputs["Value"])
            trail = m("MULTIPLY", gauss(m("ADD", d, move["trailBehind"]), move["trailWidth"]), track(move["trail"], "TrailAmount"))
            rgb = nt.nodes.new("ShaderNodeCombineXYZ")
            for c in range(3):
                before = track([[f, v[c]] for f, v in move["ahead"]], "AheadColor%d" % c)
                g = m("ADD", 1.0, m("MULTIPLY", ahead.outputs["Result"], m("SUBTRACT", before, 1.0)))
                nt.links.new(m("MULTIPLY", g, m("ADD", 1.0, m("MULTIPLY", trail, move["trailColor"][c]))), rgb.inputs[c])
            tinted = vm("MULTIPLY", rgb.outputs[0], tint)
        em = nt.nodes.new("ShaderNodeEmission")
        base = p.inputs["Base Color"]
        src = base.links[0].from_socket if base.links else tuple(base.default_value)[:3]
        nt.links.new(vm("MULTIPLY", src, tinted), em.inputs["Color"])
        nt.links.new(power, em.inputs["Strength"])
        add = nt.nodes.new("ShaderNodeAddShader")
        nt.links.new(out.inputs["Surface"].links[0].from_socket, add.inputs[0])
        nt.links.new(em.outputs[0], add.inputs[1])
        nt.links.new(add.outputs[0], out.inputs["Surface"])
        mat.cycles.emission_sampling = "NONE"
        n_mats += 1
    return {"materials": n_mats, "bulb": [round(v, 2) for v in at], "distance": round((aim - at).length, 3)}


def apply_living(cfg, scene):
    """Living extras the legacy setup does not know. Returns a report dict."""
    f0 = cfg["frame0"]
    rep = {}
    cam = scene.camera
    cc = cfg.get("camera") or {}
    if cc.get("fovTrack"):
        cam.data.sensor_fit = "VERTICAL"
        cam.data.sensor_height = cc.get("sensorHeight", 0.024) * 1000
        for i, fov in enumerate(cc["fovTrack"]):
            cam.data.lens = cam.data.sensor_height / 2 / math.tan(math.radians(fov) / 2)
            cam.data.keyframe_insert("lens", frame=f0 + i)
        rep["fov"] = [cc["fovTrack"][0], cc["fovTrack"][-1]]
    dof = cc.get("dof")
    if dof:
        cam.data.dof.use_dof = True
        cam.data.dof.aperture_fstop = dof["fstop"]
        for i, d in enumerate(dof["focusTrack"]):
            cam.data.dof.focus_distance = d
            cam.data.dof.keyframe_insert("focus_distance", frame=f0 + i)
        rep["dof"] = [dof["fstop"], dof["focusTrack"][0], dof["focusTrack"][-1]]

    fg = bpy.data.node_groups.get("Ember3dFog")
    node = fg.nodes.get("FogDensity") if fg else None
    if node and cfg.get("fogDensityTrack"):
        for i, d in enumerate(cfg["fogDensityTrack"]):
            node.inputs[1].default_value = d
            node.inputs[1].keyframe_insert("default_value", frame=f0 + i)
        rep["fogDensity"] = [cfg["fogDensityTrack"][0], cfg["fogDensityTrack"][-1]]

    rough = cfg.get("roughnessTracks") or {}
    for name, track in rough.items():
        p = principled(bpy.data.materials.get(name)) if bpy.data.materials.get(name) else None
        if p is None:
            continue
        for i, v in enumerate(track):
            p.inputs["Roughness"].default_value = v
            p.inputs["Roughness"].keyframe_insert("default_value", frame=f0 + i)
    rep["roughnessTracks"] = len(rough)

    w = cfg.get("weather")
    if w and not rough:  # the page did not wet any material: apply weather.js wetRoad to road-like materials
        wet = []
        for mat in bpy.data.materials:
            if not any(fnmatch.fnmatchcase(mat.name.lower(), g) for g in ROAD_GLOBS):
                continue
            p = principled(mat)
            if p is None:
                continue
            r0 = p.inputs["Roughness"].default_value
            bc = p.inputs["Base Color"]
            c0 = list(bc.default_value) if not bc.is_linked else None
            for i, (rm, cm) in enumerate(zip(w["roughnessMul"], w["colorMul"])):
                p.inputs["Roughness"].default_value = r0 * rm
                p.inputs["Roughness"].keyframe_insert("default_value", frame=f0 + i)
                if c0:
                    bc.default_value = (c0[0] * cm, c0[1] * cm, c0[2] * cm, c0[3])
                    bc.keyframe_insert("default_value", frame=f0 + i)
            wet.append(mat.name)
        rep["wetMaterials"] = wet
    if w:
        mid = w["a"][len(w["a"]) // 2]
        rep["weatherMid"] = {"rain": mid[0], "wetness": mid[1], "wind": mid[2:]}
    rep["staticSnapshots"] = {k: v["kept"] for k, v in (cfg.get("staticSnapshots") or {}).items()}
    rep["mapLamp"] = add_map_lamp(cfg, scene)
    return rep


# ---------------------------------------------------------------------------------- atmosphere (sky, mist, glow)
# One air for the whole world, switched per shot by an "atmosphere" block in sandbox/blender/shots/<shot>.json.
# Without the block a shot gets only the storm sky (sky.js), at the same picture brightness as in the harbour shot.

SKY_EXPOSURE = 2.96  # exposure the sky radiance was balanced at


def storm_sky(cfg):
    """The dome is seen by the camera and by reflections; it neither lights nor shadows the street (the hemisphere
    lights already stand for its diffuse light)."""
    ob, mat = bpy.data.objects.get("sky.dome"), bpy.data.materials.get("sky.dome")
    if ob is None or mat is None:
        return None
    ob.visible_diffuse = ob.visible_shadow = ob.visible_volume_scatter = ob.visible_transmission = False
    gain = (cfg.get("atmosphere") or {}).get("sky", 1.0) * SKY_EXPOSURE / cfg["exposure"]
    for n in mat.node_tree.nodes:
        if n.type in ("EMISSION", "BACKGROUND"):
            n.inputs["Strength"].default_value *= gain
    return round(gain, 3)


class Nodes:
    """Small expression helper for shader node trees."""

    def __init__(self, tree):
        self.t = tree

    def new(self, kind, **props):
        n = self.t.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        return n

    def feed(self, sock, v):
        if hasattr(v, "links") or hasattr(v, "is_output"):
            self.t.links.new(v, sock)
        else:
            sock.default_value = v

    def m(self, op, *a, clamp=False):
        n = self.new("ShaderNodeMath", operation=op, use_clamp=clamp)
        for i, v in enumerate(a):
            self.feed(n.inputs[i], v)
        return n.outputs[0]

    def v(self, op, a, b):
        n = self.new("ShaderNodeVectorMath", operation=op)
        self.feed(n.inputs[0], a)
        self.feed(n.inputs["Scale"] if op == "SCALE" else n.inputs[1], b)
        return n.outputs[0]

    def unit(self, a):
        n = self.new("ShaderNodeVectorMath", operation="NORMALIZE")
        self.feed(n.inputs[0], a)
        return n.outputs[0]

    def axis(self, vec, i):
        n = self.new("ShaderNodeSeparateXYZ")
        self.feed(n.inputs[0], vec)
        return n.outputs[i]

    def ramp(self, v, a, b, lo=0.0, hi=1.0):
        n = self.new("ShaderNodeMapRange", interpolation_type="SMOOTHSTEP")
        for k, x in (("Value", v), ("From Min", a), ("From Max", b), ("To Min", lo), ("To Max", hi)):
            self.feed(n.inputs[k], x)
        return n.outputs["Result"]

    def noise(self, vec, scale, detail=3.0):
        n = self.new("ShaderNodeTexNoise")
        self.feed(n.inputs["Vector"], vec)
        n.inputs["Scale"].default_value, n.inputs["Detail"].default_value = scale, detail
        return n.outputs[0]


def mist_group(a):
    """Analytic height mist along the ray that hit the surface (camera ray or reflection): no volume sampling noise.
    air:  density * exp(-h/height) everywhere, thickened by rain shafts.
    bank: the cloud that sits on the hills behind the city, from `bankFrom` metres north, broken into drifts."""
    if a["street"] < 1:
        raise ValueError(f"mist.street is a distance in metres (it was a density once): {a['street']}")
    g = bpy.data.node_groups.new("Ember3dMist", "ShaderNodeTree")
    g.interface.new_socket("Fac", in_out="OUTPUT", socket_type="NodeSocketFloat")
    g.interface.new_socket("Color", in_out="OUTPUT", socket_type="NodeSocketColor")
    N = Nodes(g)
    m = N.m
    geo, lp = N.new("ShaderNodeNewGeometry"), N.new("ShaderNodeLightPath")
    P, L = geo.outputs["Position"], lp.outputs["Ray Length"]
    O = N.v("ADD", P, N.v("SCALE", geo.outputs["Incoming"], L))
    p, o = N.new("ShaderNodeSeparateXYZ"), N.new("ShaderNodeSeparateXYZ")
    N.feed(p.inputs[0], P)
    N.feed(o.inputs[0], O)
    hp, ho = m("MAXIMUM", p.outputs["Z"], 0.0), m("MAXIMUM", o.outputs["Z"], 0.0)

    def mean_exp(h0, h1, H):  # mean of exp(-h/H) between two heights
        d = m("SUBTRACT", h1, h0)
        d = m("MULTIPLY", m("ADD", m("MULTIPLY", m("GREATER_THAN", d, 0.0), 2.0), -1.0), m("MAXIMUM", m("ABSOLUTE", d), 0.05))
        e0, e1 = m("EXPONENT", m("DIVIDE", h0, -H)), m("EXPONENT", m("DIVIDE", m("ADD", h0, d), -H))
        return m("DIVIDE", m("MULTIPLY", m("SUBTRACT", e0, e1), H), d)

    # rain shafts: tall soft curtains, fixed in the world by the bearing they stand on
    c = N.new("ShaderNodeCombineXYZ")
    N.feed(c.inputs[0], m("DIVIDE", p.outputs["X"], m("MAXIMUM", L, 1.0)))
    N.feed(c.inputs[1], m("MULTIPLY", m("DIVIDE", p.outputs["Z"], m("MAXIMUM", L, 1.0)), 0.18))
    shafts = N.ramp(N.noise(c.outputs[0], 16.0, 3.0), 0.3, 0.7, 1 - a["shafts"], 1 + a["shafts"])
    air = m("MULTIPLY", m("MULTIPLY", m("MULTIPLY", L, a["density"]), mean_exp(ho, hp, a["height"])), shafts)

    t0 = m("DIVIDE", m("SUBTRACT", a["bankFrom"], o.outputs["Y"]), m("MAXIMUM", m("SUBTRACT", p.outputs["Y"], o.outputs["Y"]), 0.1))
    t0 = m("MINIMUM", m("MAXIMUM", t0, 0.0), 1.0)
    hin = m("ADD", ho, m("MULTIPLY", m("SUBTRACT", hp, ho), t0))
    s = N.new("ShaderNodeMapping")
    N.feed(s.inputs["Vector"], P)
    s.inputs["Scale"].default_value = (0.0045, 0.0028, 0.016)
    drift = N.ramp(N.noise(s.outputs[0], 1.0, 4.0), 0.34, 0.66, a["drift"][0], a["drift"][1])
    bank = m("MULTIPLY", m("MULTIPLY", m("MULTIPLY", L, m("SUBTRACT", 1.0, t0)), a["bank"]), m("MULTIPLY", mean_exp(hin, hp, a["bankHeight"]), drift))
    # between the houses the rain itself fills the air, lit by the signs: src/living/mist.js
    thick = m("POWER", m("DIVIDE", m("MULTIPLY", L, mean_exp(ho, hp, a["streetHeight"])), a["street"]), a["streetPow"])
    street = m("MULTIPLY", thick, N.ramp(p.outputs["Y"], -a["streetFrom"][1], -a["streetFrom"][0], 1.0, 0.0))
    air_all = m("ADD", air, street)
    fac = m("SUBTRACT", 1.0, m("EXPONENT", m("MULTIPLY", m("ADD", air_all, bank), -1.0)))

    mix = N.new("ShaderNodeMix", data_type="RGBA")
    sock = {x.identifier: x for x in (*mix.inputs, *mix.outputs)}
    N.feed(sock["Factor_Float"], N.ramp(hp, a["colorHeights"][0], a["colorHeights"][1]))
    sock["A_Color"].default_value, sock["B_Color"].default_value = (*a["low"], 1), (*a["high"], 1)
    # the open air over the water is darker than the bank, which the city lights from below
    mix2 = N.new("ShaderNodeMix", data_type="RGBA")
    sock2 = {x.identifier: x for x in (*mix2.inputs, *mix2.outputs)}
    N.feed(sock2["Factor_Float"], m("DIVIDE", bank, m("MAXIMUM", m("ADD", air_all, bank), 1e-5)))
    mix3 = N.new("ShaderNodeMix", data_type="RGBA")
    sock3 = {x.identifier: x for x in (*mix3.inputs, *mix3.outputs)}
    N.feed(sock3["Factor_Float"], m("DIVIDE", street, m("MAXIMUM", air_all, 1e-5)))
    sock3["A_Color"].default_value, sock3["B_Color"].default_value = (*a["air"], 1), (*a["streetAir"], 1)
    mix4 = N.new("ShaderNodeMix", data_type="RGBA")
    sock4 = {x.identifier: x for x in (*mix4.inputs, *mix4.outputs)}
    N.feed(sock4["Factor_Float"], N.ramp(L, *a["streetTurn"]))
    sock4["A_Color"].default_value, sock4["B_Color"].default_value = (*a["streetAir"], 1), (*a["streetFar"], 1)
    N.feed(sock3["B_Color"], sock4["Result_Color"])
    N.feed(sock2["A_Color"], sock3["Result_Color"])
    N.feed(sock2["B_Color"], sock["Result_Color"])
    color = sock2["Result_Color"]
    # cloud that lies in the valleys between the ridges: thin sheets standing at fixed distances north, so each
    # ridge behind one is veiled at that height and the one in front of it is not
    for yc, hc, half, amount in a["layers"]:
        t = m("DIVIDE", m("SUBTRACT", yc, o.outputs["Y"]), m("MAXIMUM", m("SUBTRACT", p.outputs["Y"], o.outputs["Y"]), 0.1))
        behind = m("MULTIPLY", m("GREATER_THAN", t, 0.0), m("LESS_THAN", t, 1.0))
        c2 = N.new("ShaderNodeCombineXYZ")
        N.feed(c2.inputs[0], m("MULTIPLY", m("ADD", o.outputs["X"], m("MULTIPLY", m("SUBTRACT", p.outputs["X"], o.outputs["X"]), t)), 0.0055))
        h = m("ADD", ho, m("MULTIPLY", m("SUBTRACT", hp, ho), t))
        N.feed(c2.inputs[1], m("MULTIPLY", h, 0.03))
        N.feed(c2.inputs[2], yc * 0.01)
        wisp = N.noise(c2.outputs[0], 1.0, 5.0)
        d = m("DIVIDE", m("ADD", m("SUBTRACT", h, hc), m("MULTIPLY", m("SUBTRACT", wisp, 0.5), half * 2.5)), half)
        sheet = m("MULTIPLY", m("MULTIPLY", behind, m("EXPONENT", m("MULTIPLY", m("MULTIPLY", d, d), -1.0))), N.ramp(wisp, 0.35, 0.7, 0.25, 1.0))
        k = m("MULTIPLY", sheet, amount, clamp=True)
        veil = N.new("ShaderNodeMix", data_type="RGBA")
        sv = {x.identifier: x for x in (*veil.inputs, *veil.outputs)}
        # the colour stays premultiplied against the factor: new = old*fac*(1-k) + veil*k, over fac' = fac + k - fac*k
        nf = m("SUBTRACT", m("ADD", fac, k), m("MULTIPLY", fac, k))
        N.feed(sv["Factor_Float"], m("DIVIDE", k, m("MAXIMUM", nf, 1e-4), clamp=True))
        N.feed(sv["A_Color"], color)
        sv["B_Color"].default_value = (*a["veil"], 1)
        color, fac = sv["Result_Color"], nf
    if a["shore"]:  # the wet air a lit city stands in: thin over its first row, thicker with every street behind it,
        s = a["shore"]                      # in patches that lie low between the houses
        deep = m("SUBTRACT", 1.0, m("EXPONENT", m("DIVIDE", m("MAXIMUM", m("SUBTRACT", p.outputs["Y"], s["from"]), 0.0), -s["depth"])))
        c3 = N.new("ShaderNodeCombineXYZ")
        for i, k in enumerate((0.014, 0.006, 0.030)):
            N.feed(c3.inputs[i], m("MULTIPLY", p.outputs["XYZ"[i]], k))
        patch = N.ramp(N.noise(c3.outputs[0], 1.0, 3.0), 0.36, 0.64, 1 - s["patches"], 1.0)
        low = m("EXPONENT", m("DIVIDE", hp, -s["height"]))
        k = m("MULTIPLY", m("MULTIPLY", deep, patch), m("MULTIPLY", low, s["amount"]), clamp=True)
        veil = N.new("ShaderNodeMix", data_type="RGBA")
        sv = {x.identifier: x for x in (*veil.inputs, *veil.outputs)}
        nf = m("SUBTRACT", m("ADD", fac, k), m("MULTIPLY", fac, k))
        N.feed(sv["Factor_Float"], m("DIVIDE", k, m("MAXIMUM", nf, 1e-4), clamp=True))
        N.feed(sv["A_Color"], color)
        sv["B_Color"].default_value = (*s["color"], 1)
        color, fac = sv["Result_Color"], nf
    out = N.new("NodeGroupOutput")
    N.feed(out.inputs["Fac"], fac)
    N.feed(out.inputs["Color"], color)
    return g


MIST = {"density": 0.0008, "air": [0.034, 0.049, 0.061], "height": 150.0, "shafts": 0.35, "bank": 0.0075, "bankFrom": 500.0, "bankHeight": 85.0,
        "street": 55.0, "streetPow": 1.6, "streetHeight": 18.0, "streetFrom": [0.0, 20.0],  # three z: from the quay to the first houses
        "streetAir": [0.022, 0.046, 0.050], "streetFar": [0.046, 0.059, 0.084], "streetTurn": [20.0, 90.0],
        "drift": [0.35, 2.0], "low": [0.060, 0.092, 0.114], "high": [0.028, 0.051, 0.071], "colorHeights": [50.0, 260.0],
        "layers": [[990.0, 155.0, 26.0, 0.55], [1310.0, 232.0, 30.0, 0.6]], "veil": [0.085, 0.122, 0.147],
        "shore": None}  # {"from": metres north, "depth", "height": metres, "patches": 0..1, "amount": 0..1, "color": [r, g, b]}


def city_lights(gains):
    """Brightness of the far city's lights in this shot: {"windows": gain, "tallest": gain, "lamps": gain, "edges": gain}."""
    kinds = {"tallest": ("city.crown",), "windows": ("city.flats", "city.homes", "city.bands", "city.glass", "city.crown", "city.shops", "city.shopfront"),
             "lamps": ("city.light.white", "city.light.amber", "city.light.red"), "edges": ("city.light.cool", "city.light.trim")}
    done = 0
    for mat in bpy.data.materials:
        gain = next((gains[k] for k, names in kinds.items() if k in gains and mat.name.startswith(names)), None)
        if gain is None or not mat.use_nodes:
            continue
        for n in mat.node_tree.nodes:
            sock = n.inputs.get("Emission Strength") or (n.inputs.get("Strength") if n.type == "EMISSION" else None)
            if sock is not None and not sock.is_linked:
                sock.default_value *= gain
                done += 1
    return done


def point_lamps(scene):
    """Far lamps are smaller than a pixel: their mirror images are added to the water in closed form (glitter_paths), so a
    few-sample render must not also hit them at random, which gives confetti instead of streaks."""
    obs = [o for o in scene.objects if o.type == "MESH" and any(
        s.material and s.material.name in (
            "city.light.white", "city.light.amber", "city.light.red", "ferry.lamp", "ferry.lamp.lighter", "harbour.pole.lamp",
            "harbour.wheel") for s in o.material_slots)]
    obs += [o for o in scene.objects if o.type == "MESH" and any(
        s.material and s.material.name.startswith("city.shopfront") for s in o.material_slots)]
    for o in obs:
        o.visible_glossy = False
    # Lamps and saloons light their surroundings through real lights, so a bounce that finds one by chance is noise.
    for o in scene.objects:
        if o.type == "MESH" and any(s.material and s.material.name.startswith(
                ("city.", "ferry.lamp", "ferry.saloon", "ferry.green", "harbour.pole.lamp")) for s in o.material_slots):
            o.visible_diffuse = False
    return len(obs)


def glitter_paths(cfg, scene):
    """Streaks of the far-shore lamps on the water, always running from the lamp toward the eye: the formula of
    addGlitter in src/living/district/harbour.js. Lamps come with the water object as glTF extras."""
    ob = bpy.data.objects.get("harbour.water")
    if ob is None or "lamps" not in ob or not ob.material_slots:
        return 0
    flat = [float(v) for v in ob["lamps"]]
    lamps = [flat[i:i + 6] for i in range(0, len(flat), 6)]
    mat = ob.material_slots[0].material
    out, lk = setup_scene.surface_link(mat)
    N = Nodes(mat.node_tree)
    m = N.m
    geo, p, c = N.new("ShaderNodeNewGeometry"), N.new("ShaderNodeSeparateXYZ"), N.new("ShaderNodeSeparateXYZ")
    N.feed(p.inputs[0], geo.outputs["Position"])
    eye = N.new("ShaderNodeCombineXYZ", name="GlitterEye")
    time_ = N.new("ShaderNodeValue", name="GlitterTime")
    N.feed(c.inputs[0], eye.outputs[0])
    f0, f1 = cfg["frame0"], cfg["frame1"]
    for f in cfg.get("renderFrames") or range(f0, f1 + 1):   # only the frames asked for: each frame_set costs
        scene.frame_set(f)
        for i, v in enumerate(scene.camera.matrix_world.translation):
            eye.inputs[i].default_value = v
            eye.inputs[i].keyframe_insert("default_value", frame=f)
        time_.outputs[0].default_value = f / cfg["fps"]
        time_.outputs[0].keyframe_insert("default_value", frame=f)
    scene.frame_set(f0)
    ax, ay = m("SUBTRACT", p.outputs["X"], c.outputs["X"]), m("SUBTRACT", p.outputs["Y"], c.outputs["Y"])
    d = m("MAXIMUM", m("SQRT", m("ADD", m("MULTIPLY", ax, ax), m("MULTIPLY", ay, ay))), 1.0)
    row = m("LOGARITHM", d, math.e)
    side = m("DIVIDE", ax, d)
    q = N.new("ShaderNodeCombineXYZ")
    N.feed(q.inputs[0], m("MULTIPLY", side, 26.0))
    N.feed(q.inputs[1], m("MULTIPLY", row, 34.0))
    N.feed(q.inputs[2], m("MULTIPLY", time_.outputs[0], 1.3))
    facets = N.noise(q.outputs[0], 1.0, 3.0)                       # wave faces that happen to mirror the lamp
    brk = N.ramp(facets, 0.44, 0.66)
    wob = m("MULTIPLY", m("SUBTRACT", N.noise(q.outputs[0], 0.45, 1.0), 0.5), 0.034)
    total = None
    for x, z, r, g, b, k in lamps:
        bx, by = m("SUBTRACT", x, c.outputs["X"]), m("SUBTRACT", -z, c.outputs["Y"])
        L = m("SQRT", m("ADD", m("MULTIPLY", bx, bx), m("MULTIPLY", by, by)))
        off = m("ADD", m("DIVIDE", m("SUBTRACT", m("MULTIPLY", bx, ay), m("MULTIPLY", by, ax)), m("MULTIPLY", L, d)), wob)
        core = m("EXPONENT", m("MULTIPLY", m("MULTIPLY", off, off), -1 / 0.00005))
        amp = m("MULTIPLY", core, m("MULTIPLY", brk, m("POWER", m("MINIMUM", m("DIVIDE", d, L), 1.0), 1.2)))
        sc = N.new("ShaderNodeVectorMath", operation="SCALE")
        sc.inputs[0].default_value = (r * k, g * k, b * k)
        N.feed(sc.inputs["Scale"], amp)
        total = sc.outputs[0] if total is None else N.v("ADD", total, sc.outputs[0])
    shine, at, ahead = ferry_shine(cfg, scene, N, p, c, facets)
    total = N.v("ADD", total, shine)
    if at is not None:
        total = N.v("ADD", total, sea.foam(cfg, scene, N, p, at, ahead, time_.outputs[0]))
    em, add = N.new("ShaderNodeEmission"), N.new("ShaderNodeAddShader")
    N.feed(em.inputs["Color"], total)
    src = lk.from_socket
    N.feed(add.inputs[0], src)
    N.feed(add.inputs[1], em.outputs[0])
    N.feed(out.inputs["Surface"], add.outputs[0])
    return len(lamps)


def ferry_shine(cfg, scene, N, p, eye, facets):
    """The ferry's lit decks in the ripples between it and the viewer: a broken warm patch that moves with the hull.
    Ripple normals in a few-sample render are too coarse to find the windows by themselves."""
    ob = bpy.data.objects.get("ferry.model")
    m = N.m
    at, ahead = N.new("ShaderNodeCombineXYZ", name="FerryAt"), N.new("ShaderNodeCombineXYZ", name="FerryAhead")
    if ob is None:
        return at.outputs[0], None, None
    for f in cfg.get("renderFrames") or range(cfg["frame0"], cfg["frame1"] + 1):
        scene.frame_set(f)
        mw = ob.matrix_world
        fwd = mw.col[0].xyz.normalized()
        for node, v in ((at, mw.translation), (ahead, fwd)):
            for i in range(3):
                node.inputs[i].default_value = v[i]
                node.inputs[i].keyframe_insert("default_value", frame=f)
    scene.frame_set(cfg["frame0"])
    a, h = N.new("ShaderNodeSeparateXYZ"), N.new("ShaderNodeSeparateXYZ")
    N.feed(a.inputs[0], at.outputs[0])
    N.feed(h.inputs[0], ahead.outputs[0])
    tx, ty = m("SUBTRACT", eye.outputs["X"], a.outputs["X"]), m("SUBTRACT", eye.outputs["Y"], a.outputs["Y"])
    tl = m("MAXIMUM", m("SQRT", m("ADD", m("MULTIPLY", tx, tx), m("MULTIPLY", ty, ty))), 1.0)
    rx, ry = m("SUBTRACT", p.outputs["X"], a.outputs["X"]), m("SUBTRACT", p.outputs["Y"], a.outputs["Y"])
    toward = m("DIVIDE", m("ADD", m("MULTIPLY", rx, tx), m("MULTIPLY", ry, ty)), tl)          # metres toward the eye
    aside = m("DIVIDE", m("SUBTRACT", m("MULTIPLY", ry, tx), m("MULTIPLY", rx, ty)), tl)     # metres left or right of her as seen
    near = m("MULTIPLY", N.ramp(toward, 3.0, 9.0), m("SUBTRACT", 1.0, m("MULTIPLY", N.ramp(toward, 12.0, 52.0), 0.95)))
    across = m("SUBTRACT", 1.0, N.ramp(m("ABSOLUTE", aside), 7.0, 17.0))
    amp = m("MULTIPLY", m("MULTIPLY", near, across), N.ramp(facets, 0.38, 0.66))
    sc = N.new("ShaderNodeVectorMath", operation="SCALE")
    sc.inputs[0].default_value = (0.14, 0.136, 0.088)
    N.feed(sc.inputs["Scale"], amp)
    return sc.outputs[0], a, h


def atmosphere(cfg, scene):
    rep = {"sky": storm_sky(cfg), "pointLamps": point_lamps(scene), "sea": sea.apply(cfg, scene), "glitter": glitter_paths(cfg, scene)}
    a = cfg.get("atmosphere")
    if not a:
        return rep
    if a.get("city"):
        rep["cityLights"] = city_lights(a["city"])
    if a.get("mist") is not None:  # replaces the page's linear fog: set "fog": null beside it
        group = mist_group({**MIST, **a["mist"]})
        rep["misted"] = sum(bool(setup_scene.add_fog(mat, group)) for mat in bpy.data.materials
                            if mat.use_nodes and mat.name != "sky.dome")
    if a.get("clamp"):  # a mirrored window caught by one sample in four is confetti, not light
        scene.cycles.sample_clamp_indirect = a["clamp"]
    if a.get("glow"):
        rep["glow"] = light_halos(scene, a["glow"])
    return rep


def light_halos(scene, g):
    """Wet air scatters each lamp into a soft halo. Done on scene-linear light, before the tone map."""
    tree = scene.node_tree
    rl = next(n for n in tree.nodes if n.type == "R_LAYERS")
    glare = tree.nodes.new("CompositorNodeGlare")
    glare.glare_type, glare.quality = "FOG_GLOW", "HIGH"
    glare.threshold, glare.size, glare.mix = g.get("threshold", 0.25), g.get("size", 6), g.get("mix", -0.6)
    dst = [lk.to_socket for lk in rl.outputs["Image"].links]
    tree.links.new(rl.outputs["Image"], glare.inputs[0])
    out = glare.outputs[0]
    k = g.get("streaks")
    if k:  # the long smears a wet window and lens draw through the brightest lamps and tubes
        st = tree.nodes.new("CompositorNodeGlare")
        st.glare_type, st.quality = "STREAKS", "HIGH"
        st.streaks, st.angle_offset = k.get("count", 2), k.get("angle", 0.3)
        st.iterations, st.fade = 4, k.get("fade", 0.93)
        st.threshold, st.mix = k.get("threshold", 1.0), k.get("mix", -0.7)
        tree.links.new(out, st.inputs[0])
        out = st.outputs[0]
    for d in dst:
        tree.links.new(out, d)
    return g


def warm_lamps(cfg, scene):
    """Sodium light from real places beside the road (shop fronts, lamp posts): area lights listed per shot as
    "warmLamps": [{"pos": [x, y, z], "aim": [x, y, z], "size": [w, h], "power": watts, "color": [r, g, b], "spread": degrees,
    "matte": true for one that shows in nothing wet, "noHaze": true for one that leaves the wet air dark}] in Blender coordinates (x east, y north, z up)."""
    for i, spec in enumerate(cfg.get("warmLamps") or []):
        light = bpy.data.lights.new("warm.%d" % i, "AREA")
        light.shape = "RECTANGLE"
        light.size, light.size_y = spec["size"]
        light.energy, light.color = spec["power"], spec["color"]
        if spec.get("spread"):  # degrees: a shaded lamp throws a pool, not light all round
            light.spread = math.radians(spec["spread"])
        ob = bpy.data.objects.new(light.name, light)
        if spec.get("matte"):  # light of the lit cloud above the street; its mirror image in the wet is the sky's, already there
            ob.visible_glossy = False
        if spec.get("noHaze"):  # stands in for a window or a row of bulbs: it lights what it falls on, not the wet air round it, and is no bar of light itself
            ob.visible_volume_scatter = ob.visible_camera = ob.visible_transmission = False
        if spec.get("rel") == "camera":   # pos and aim in the camera's own axes (x right, y up, -z ahead): rides with it
            ob.parent = scene.camera
            ob.visible_camera = ob.visible_glossy = ob.visible_transmission = False   # a fill just out of the lens's reach, never a thing in shot
        ob.location = spec["pos"]
        ob.rotation_euler = (mathutils.Vector(spec["aim"]) - ob.location).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(ob)
    return len(cfg.get("warmLamps") or [])


def road_grain():
    """The stones in the asphalt and the chipped paint over them: grain of a few centimetres, coarser in some places than
    others. Colour only; look_surfaces.py has the water. Low light breaks up on it instead of lying on the road as a flat patch."""
    for mat in bpy.data.materials:
        p = principled(mat)
        if mat.name.split(".")[0] not in ("asphalt", "zebra") or p is None:
            continue
        N = Nodes(mat.node_tree)
        pos = N.new("ShaderNodeNewGeometry").outputs["Position"]
        paint = mat.name.startswith("zebra")
        grain = N.m("MULTIPLY", N.ramp(N.noise(pos, 38.0 if paint else 64.0, 3.0), 0.36, 0.66, 0.65, 1.38 if paint else 1.5), N.ramp(N.noise(pos, 95.0, 1.0), 0.38, 0.62, 0.7, 1.3))
        k = N.ramp(N.noise(pos, 1.7, 3.0), 0.35, 0.65, 0.35, 0.8 if paint else 1.0)  # how bare the stones lie
        gain = N.m("ADD", N.m("MULTIPLY", grain, k), N.m("SUBTRACT", 1.0, k))
        if paint:  # trodden and driven over: grey dirt lies in it, thicker in some places
            dirt = N.m("MULTIPLY", N.ramp(N.noise(pos, 2.6, 5.0), 0.36, 0.64, 0.84, 1.05), N.ramp(N.noise(pos, 9.0, 4.0), 0.34, 0.6, 0.85, 1.05))
            gain = N.v("SCALE", PAINT_DIRT, N.m("MULTIPLY", gain, dirt))
        else:  # between the stripes tyres have left more rubber on one lane than on the next, and wet patches lie across them
            band = N.new("ShaderNodeTexWhiteNoise", noise_dimensions="1D")
            lane = N.m("FLOOR", N.m("DIVIDE", N.m("SUBTRACT", N.m("MULTIPLY", N.axis(pos, 1), -1.0), STRIPES[0]), STRIPES[1]))  # from the middle of one stripe to the middle of the next
            on = N.m("LESS_THAN", N.m("ABSOLUTE", N.m("SUBTRACT", N.axis(pos, 0), sum(STRIPES[3]) / 2)), 4.4)  # beyond the ends of the stripes the road is one: dark and brown
            N.feed(band.inputs["W"], lane)
            dark = N.m("ADD", N.m("MULTIPLY", band.outputs["Value"], 0.55), N.m("MULTIPLY", N.ramp(N.noise(pos, 0.8, 3.0), 0.35, 0.65, 0.0, 1.0), 0.45))
            dark = N.m("MULTIPLY", dark, N.m("ADD", N.m("MULTIPLY", on, 0.6), 0.4))
            shade = N.v("ADD", RUBBER, N.v("SCALE", tuple(b - a for a, b in zip(RUBBER, STONE)), dark))
            hue = N.new("ShaderNodeTexWhiteNoise", noise_dimensions="1D")  # old asphalt is browner, patches laid later bluer
            N.feed(hue.inputs["W"], N.m("ADD", lane, 7.3))
            shade = N.v("MULTIPLY", shade, N.v("ADD", BROWN, N.v("SCALE", tuple(b - a for a, b in zip(BROWN, TEAL)), N.m("MULTIPLY", hue.outputs["Value"], N.m("ADD", N.m("MULTIPLY", on, 0.7), 0.3)))))
            gain = N.v("SCALE", shade, gain)
        tint(mat, N, p, gain)
        if paint:
            tear(mat, N, pos)


STRIPES = 26.56, 1.2, 0.38, (9.8, 18.55)  # the big zebra (crossing.js): z of the first stripe, from stripe to stripe, half its width; from x to x
RUBBER, STONE = (0.36, 0.38, 0.38), (1.02, 1.0, 0.98)
BROWN, TEAL = (1.4, 1.0, 0.86), (0.84, 0.86, 0.9)


def tear(mat, N, pos):
    """The stripes of the zebra have lost their edges in places: here and there a bite is gone and the road shows, between them the line is clean."""
    x, z = N.axis(pos, 0), N.m("MULTIPLY", N.axis(pos, 1), -1.0)
    z0, period, half, (x0, x1) = STRIPES
    v = N.m("ABSOLUTE", N.m("SUBTRACT", N.m("FLOORED_MODULO", N.m("SUBTRACT", z, z0 - period / 2), period), period / 2))
    end = N.m("MINIMUM", N.m("SUBTRACT", x, x0), N.m("SUBTRACT", x1, x))
    inside = N.m("MINIMUM", N.m("SUBTRACT", half, v), end)  # metres in from the edge
    bite = N.m("MULTIPLY", N.ramp(N.noise(pos, 5.5, 3.0), 0.52, 0.68), N.ramp(N.noise(pos, 1.1, 2.0), 0.42, 0.6))
    gone = N.m("ADD", N.m("MULTIPLY", bite, 0.13), N.m("MULTIPLY", N.ramp(N.noise(pos, 38.0, 3.0), 0.4, 0.68), 0.022))
    here = N.m("GREATER_THAN", end, -0.05)  # another zebra lies elsewhere
    keep = N.m("MAXIMUM", N.ramp(N.m("SUBTRACT", inside, gone), 0.0, 0.006, 0.0, 1.0), N.m("SUBTRACT", 1.0, here))
    out = next(n for n in mat.node_tree.nodes if n.bl_idname == "ShaderNodeOutputMaterial" and n.is_active_output)
    mix = N.new("ShaderNodeMixShader")
    N.feed(mix.inputs[0], keep)
    N.feed(mix.inputs[1], N.new("ShaderNodeBsdfTransparent").outputs[0])
    N.feed(mix.inputs[2], out.inputs["Surface"].links[0].from_socket)
    N.feed(out.inputs["Surface"], mix.outputs[0])


PAINT_DIRT = (0.6, 0.655, 0.82)


def tint(mat, N, p, gain):
    """Multiply the base colour by a value or a vector."""
    bc = p.inputs["Base Color"]
    col = bc.links[0].from_socket if bc.is_linked else tuple(bc.default_value)[:3]
    v = N.v("SCALE", col, gain) if gain.type == "VALUE" else N.v("MULTIPLY", col, gain)
    look.feed(mat, "Base Color", v)
    return v


CLEAR_VINYL = (0.238, 0.270, 0.254)  # linear 0x868e8a, the look 3 in actors/pedestrians.js


def umbrella_cloth():
    """Umbrella cloth in the rain: matte, wet in patches that carry a soft sheen, a fine weave with creases, a stitched
    line on the ribs (the "seam" attribute of sim_umbrellas.py). The dark ones are charcoal and slate with a soft
    sheen. No two are alike (Object Info > Random). One look is clear vinyl on thin dark ribs."""
    done = 0
    for mat in bpy.data.materials:
        p = principled(mat)
        if not mat.name.startswith("ped_umbrella") or "frame" in mat.name or p is None:
            continue
        base = p.inputs["Base Color"].default_value
        done += 1
        red = base[0] > 6 * base[1]
        clear = max(abs(a - b) for a, b in zip(base, CLEAR_VINYL)) < 0.02
        dark = not red and max(base[:3]) < 0.1
        N = Nodes(mat.node_tree)
        m = N.m
        rnd = N.new("ShaderNodeObjectInfo").outputs["Random"]
        q = N.new("ShaderNodeSeparateXYZ")
        N.feed(q.inputs[0], N.new("ShaderNodeTexCoord").outputs["Object"])
        x, y = q.outputs["X"], q.outputs["Y"]

        def at(lift):  # a place on the cloth, offset by the umbrella's own number
            c = N.new("ShaderNodeCombineXYZ")
            N.feed(c.inputs[0], x), N.feed(c.inputs[1], y), N.feed(c.inputs[2], m("ADD", m("MULTIPLY", rnd, 40.0), lift))
            return c.outputs[0]

        wet = N.noise(at(0.0), 4.0, 3.0)     # where the water has soaked in
        dirt = N.noise(at(9.0), 7.0, 5.0)
        crease = N.noise(at(17.0), 13.0, 2.0)
        weave = N.noise(at(23.0), 130.0, 1.0)
        seam = N.new("ShaderNodeAttribute")
        seam.attribute_name = "seam"
        shade = m("MULTIPLY", N.ramp(dirt, 0.3, 0.7, 0.82, 1.1), N.ramp(wet, 0.4, 0.62, 1.04, 0.85))
        # the cloth is pulled from the crown to the hem: long creases that run outwards, and a stitched line along every rib
        far = m("MAXIMUM", m("SQRT", m("ADD", m("MULTIPLY", x, x), m("MULTIPLY", y, y))), 0.02)
        ray = N.new("ShaderNodeCombineXYZ")
        N.feed(ray.inputs[0], m("DIVIDE", x, far)), N.feed(ray.inputs[1], m("DIVIDE", y, far))
        N.feed(ray.inputs[2], m("ADD", m("MULTIPLY", rnd, 40.0), m("MULTIPLY", far, 1.6)))
        pull = N.noise(ray.outputs[0], 5.5, 3.0)
        open_ = N.ramp(far, 0.05, 0.3)  # they fade towards the crown
        shade = m("MULTIPLY", shade, m("SUBTRACT", 1.0, m("MULTIPLY", N.ramp(pull, 0.5, 0.72), m("MULTIPLY", open_, 0.3))))
        shade = m("MULTIPLY", shade, m("SUBTRACT", 1.0, m("MULTIPLY", m("POWER", seam.outputs["Fac"], 4.0), 0.55)))
        if clear:  # an even film: no soaked patches, only the pull of the folds and the rib under it
            rib = N.ramp(seam.outputs["Fac"], 0.80, 0.93)
            fold = N.ramp(pull, 0.35, 0.7)
            shade = m("MULTIPLY", N.ramp(dirt, 0.3, 0.7, 0.96, 1.04), m("SUBTRACT", 1.0, m("MULTIPLY", rib, 0.93)))
        if not red:
            shade = m("MULTIPLY", shade, m("ADD", 0.72, m("MULTIPLY", rnd, 0.34)))
        if dark or not red and max(base[:3]) > 0.22:  # soaked: the pale ones go grey
            shade = m("MULTIPLY", shade, 1.0 if dark else 0.65)
        if base[0] > 2 * base[1]:  # wet cloth is a deeper red
            shade = m("MULTIPLY", shade, 0.72 if red else 0.7)
        tint(mat, N, p, shade)
        N.feed(p.inputs["Roughness"], N.ramp(wet, 0.42, 0.66, 0.78, 0.46))
        p.inputs["Specular IOR Level"].default_value = 0.3 if dark else 0.25  # wet cloth, not lacquer
        p.inputs["Sheen Weight"].default_value, p.inputs["Sheen Roughness"].default_value = 0.35 if dark else 0.12, 0.4
        bump = N.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value, bump.inputs["Distance"].default_value = 0.55, 0.012
        N.feed(bump.inputs["Height"], m("ADD", m("ADD", crease, m("MULTIPLY", m("MULTIPLY", pull, open_), 1.6)), m("MULTIPLY", weave, 0.12)))
        look.feed(mat, "Normal", bump.outputs["Normal"])
        mat["look_people"] = 1  # look_people.py leaves this one alone
        mat["glow"] = 0.05 if red else 0.006 if dark else 0.02
        if clear:  # see-through, a little milkier along the folds; the ribs are not
            out, lk = setup_scene.surface_link(mat)
            nt = mat.node_tree
            mix, tr = nt.nodes.new("ShaderNodeMixShader"), nt.nodes.new("ShaderNodeBsdfTransparent")
            tr.inputs[0].default_value = (0.70, 0.88, 1.0, 1)
            nt.links.new(m("MAXIMUM", m("ADD", 0.35, m("MULTIPLY", fold, 0.18)), m("MULTIPLY", rib, 0.85)), mix.inputs[0])
            src = lk.from_socket
            nt.links.new(tr.outputs[0], mix.inputs[1])
            nt.links.new(src, mix.inputs[2])
            nt.links.new(mix.outputs[0], out.inputs["Surface"])
    return done


def umbrella_glow():
    """Street light soaked up by the thin cloth. After look.py, which takes the live view's night floor off everything."""
    for mat in bpy.data.materials:
        if mat.get("glow"):
            p = principled(mat)
            mat.node_tree.links.new(p.inputs["Base Color"].links[0].from_socket, p.inputs["Emission Color"])
            p.inputs["Emission Strength"].default_value = mat["glow"]


def cull_backfaces():
    """three draws single-sided materials front faces only (EEVEE honours use_backface_culling); Cycles ignores
    the flag, so a camera inside or behind a one-sided mesh (building block, sign) would see its back faces.
    Backfacing -> transparent gives Cycles three's look. Returns the number of materials changed."""
    n = 0
    for mat in bpy.data.materials:
        if not (mat.use_nodes and mat.use_backface_culling):
            continue
        out, lk = setup_scene.surface_link(mat)
        if lk is None:
            continue
        nt = mat.node_tree
        geo, tr, mix = nt.nodes.new("ShaderNodeNewGeometry"), nt.nodes.new("ShaderNodeBsdfTransparent"), nt.nodes.new("ShaderNodeMixShader")
        nt.links.new(geo.outputs["Backfacing"], mix.inputs["Fac"])
        nt.links.new(lk.from_socket, mix.inputs[1])
        nt.links.new(tr.outputs[0], mix.inputs[2])
        nt.links.new(mix.outputs[0], out.inputs["Surface"])
        n += 1
    return n


def denoise_aux(scene, aux):
    """Cycles denoising albedo/normal passes -> EXR per frame via a compositor File Output node."""
    scene.view_layers[0].cycles.denoising_store_passes = True
    tree = scene.node_tree
    rl = next(n for n in tree.nodes if n.type == "R_LAYERS")
    fo = tree.nodes.new("CompositorNodeOutputFile")
    fo.base_path = aux
    fo.format.file_format = "OPEN_EXR"
    fo.format.color_depth = "32"
    fo.file_slots.clear()
    for slot, sock in (("alb_", "Denoising Albedo"), ("nrm_", "Denoising Normal")):
        fo.file_slots.new(slot)
        tree.links.new(rl.outputs[sock], fo.inputs[slot])


def oidn(png, aux, f):
    """Denoise the final (tone-mapped sRGB) PNG in place with OpenImageDenoise, albedo + normal as auxiliaries.
    Debian's arm64 Blender has no built-in OIDN, so this runs the oidnDenoise CLI (see BLENDER-LIVING.md)."""
    pfm = lambda name: os.path.join(aux, name + ".pfm")  # noqa: E731
    ff = ["ffmpeg", "-y", "-loglevel", "error", "-i"]
    subprocess.run(ff + [png, "-pix_fmt", "gbrpf32le", pfm("color")], check=True)
    for k in ("alb", "nrm"):
        subprocess.run(ff + [os.path.join(aux, "%s_%04d.exr" % (k, f)), "-pix_fmt", "gbrpf32le", pfm(k)], check=True)
    subprocess.run(["oidnDenoise", "--ldr", pfm("color"), "--srgb", "--alb", pfm("alb"), "--nrm", pfm("nrm"),
                    "-q", "high", "-o", pfm("out")], check=True, stdout=subprocess.DEVNULL)
    subprocess.run(ff + [pfm("out"), "-pix_fmt", "rgb24", png], check=True)


def frames_arg(spec, cfg, mode):
    f0, f1 = cfg["frame0"], cfg["frame1"]
    if spec in ("ends", "all"):
        return [f0, (f0 + f1) // 2, f1] if mode == "still" else list(range(f0, f1 + 1))
    if "-" in spec:
        a, b = (int(x) for x in spec.split("-"))
        return list(range(a, b + 1))
    return [int(x) for x in spec.split(",")]


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if len(argv) != 5 or argv[2] not in ("still", "clip"):
        sys.exit("usage: blender_living.py -- <file.glb> <shot> <still|clip> <frames> <out>")
    glb, shot, mode, spec, out = argv[0], argv[1], argv[2], argv[3], os.path.abspath(argv[4])
    setup_scene.shot_key = lambda path: shot  # legacy derives the shot from the file name ('umbrella_crane' -> 'umbrella')
    t = time.time()
    scene, cfg = setup_scene.setup(glb)
    cfg["renderFrames"] = [f for f in frames_arg(spec, cfg, mode) if cfg["frame0"] <= f <= cfg["frame1"]]
    rep = apply_living(cfg, scene)
    rep["atmosphere"] = atmosphere(cfg, scene)
    rep["umbrellaSim"] = sim_umbrellas.swap()
    rep["umbrellaCloth"] = umbrella_cloth()
    rep["warmLamps"] = warm_lamps(cfg, scene)
    rep["rainParts"] = rain.setup(scene, cfg)
    rep["look"] = look.apply(cfg, scene)
    if cfg.get("roadGrain"):  # look_surfaces.py has stones and worn paint of its own
        road_grain()
    umbrella_glow()
    rep["rider"] = sim_rider.apply(cfg, scene)
    frames = frames_arg(spec, cfg, mode)
    bad = [f for f in frames if not cfg["frame0"] <= f <= cfg["frame1"]]
    if bad:
        sys.exit("frames %s outside bake %d..%d" % (bad, cfg["frame0"], cfg["frame1"]))
    r = scene.render
    r.resolution_percentage = 100
    if mode == "still":
        r.engine = "CYCLES"
        scene.cycles.device = "CPU"
        scene.cycles.samples = int(os.environ.get("SAMPLES", 64))
        scene.cycles.use_adaptive_sampling = True
        scene.cycles.use_denoising = False  # built without OIDN: denoised after the render by oidn()
        scene.cycles.max_bounces = 6
        r.use_persistent_data = True
        rep["backfaceCulled"] = cull_backfaces()
        r.resolution_x, r.resolution_y = res("STILL_RES", "3840x1920")
    else:
        r.engine = "BLENDER_EEVEE_NEXT"
        scene.eevee.taa_render_samples = int(os.environ.get("EEVEE_SAMPLES", 16))
        r.resolution_x, r.resolution_y = res("CLIP_RES", "1280x640")
    setup_scene.apply_render_profile(scene)  # EMBER_* overrides win over the counts set above; defaults untouched
    if cfg.get("pixelFilter"):  # px: a real lens is softer than Cycles' 1.5
        scene.cycles.filter_width = cfg["pixelFilter"]
    rep.update(engine=r.engine, resolution=[r.resolution_x, r.resolution_y], setupSeconds=round(time.time() - t, 1))
    print("LIVING " + json.dumps(rep), flush=True)

    if mode == "still":
        os.makedirs(out, exist_ok=True)
        aux = tempfile.mkdtemp(prefix="oidn_")
        denoise_aux(scene, aux)
        for f in frames:
            t = time.time()
            scene.frame_set(f)
            r.filepath = os.path.join(out, "%s_f%04d.png" % (shot, f))
            bpy.ops.render.render(write_still=True)
            tr = time.time() - t
            if os.environ.get("DENOISE", "1") != "0":
                oidn(r.filepath, aux, f)
            print("WROTE %s render %.1fs denoise %.1fs samples=%d" % (r.filepath, tr, time.time() - t - tr, scene.cycles.samples), flush=True)
        shutil.rmtree(aux)
        return
    fdir = os.path.splitext(out)[0] + "_frames"
    os.makedirs(fdir, exist_ok=True)
    scene.frame_start, scene.frame_end = frames[0], frames[-1]
    r.filepath = os.path.join(fdir, "f")  # Blender appends the 4-digit frame number
    t = time.time()
    bpy.ops.render.render(animation=True)
    n = len(frames)
    print("RENDERED %d frames %.1fs (%.2fs/frame)" % (n, time.time() - t, (time.time() - t) / n), flush=True)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(cfg["fps"]), "-start_number", str(frames[0]),
                    "-i", os.path.join(fdir, "f%04d.png"), "-frames:v", str(n), "-c:v", "libx264", "-crf", "17",
                    "-pix_fmt", "yuv420p", out], check=True)
    print("WROTE " + out, flush=True)


if __name__ == "__main__":  # tools/world/blend.py takes parts of it
    main()
