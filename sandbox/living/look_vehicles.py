"""Film materials for the vehicles: src/living/assets/veh-*.glb (modelled by tools/assets/vehicles), materials veh.<part>[.<variant>][_<n>].

Everything is procedural in the car's own coordinates (x forward, z up from the road, metres), so rain and dirt travel with
the car. Made for few samples: glass is clear + mirror mixed by angle, never refraction; lamps glow by themselves instead of
lighting their bowls; small rain relief fades out with distance, where it would only turn into sparkle.
"""
import os
import re
import sys

import bpy

CUT = []  # filled when full models are in place
INSIDE = {"seat": 0.55, "busseat": 0.6, "liner": 0.65, "floor": 0.25, "trim": 0.45, "inner": 0.25, "under": 0.12, "gap": 0.05, "shirt": 0.85, "coatA": 0.7, "coatB": 0.7, "trousers": 0.4, "skin": 0.95,
          "hair": 0.5, "hairG": 0.5, "disc": 0.4}  # share of the unshadowed sky light that reaches each part


class Tree:
    def __init__(self, mat):
        self.t = mat.node_tree
        self.obj = self.new("ShaderNodeTexCoord").outputs["Object"]
        s = self.new("ShaderNodeSeparateXYZ")
        self.put(s.inputs[0], self.obj)
        self.x, self.y, self.z = s.outputs

    def new(self, kind, **props):
        n = self.t.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        return n

    def put(self, sock, v):
        if hasattr(v, "is_output"):
            self.t.links.new(v, sock)
        else:
            sock.default_value = v

    def m(self, op, *a, clamp=False):
        n = self.new("ShaderNodeMath", operation=op, use_clamp=clamp)
        for i, v in enumerate(a):
            self.put(n.inputs[i], v)
        return n.outputs[0]

    def ramp(self, v, a, b, lo=0.0, hi=1.0):
        n = self.new("ShaderNodeMapRange", interpolation_type="SMOOTHSTEP")
        for k, x in (("Value", v), ("From Min", a), ("From Max", b), ("To Min", lo), ("To Max", hi)):
            self.put(n.inputs[k], x)
        return n.outputs["Result"]

    def scaled(self, k):
        n = self.new("ShaderNodeVectorMath", operation="MULTIPLY")
        self.put(n.inputs[0], self.obj)
        n.inputs[1].default_value = k
        return n.outputs[0]

    def noise(self, k, detail=3.0):
        n = self.new("ShaderNodeTexNoise")
        self.put(n.inputs["Vector"], self.scaled(k))
        n.inputs["Scale"].default_value, n.inputs["Detail"].default_value = 1.0, detail
        return n.outputs[0]

    def mix(self, fac, a, b, blend="MIX"):
        n = self.new("ShaderNodeMix", data_type="RGBA", blend_type=blend)
        s = {x.identifier: x for x in (*n.inputs, *n.outputs)}
        self.put(s["Factor_Float"], fac)
        self.put(s["A_Color"], a)
        self.put(s["B_Color"], b)
        return s["Result_Color"]

    def shader(self, fac, a, b):
        n = self.new("ShaderNodeMixShader")
        self.put(n.inputs[0], fac)
        self.t.links.new(a, n.inputs[1])
        self.t.links.new(b, n.inputs[2])
        return n.outputs[0]

    def bump(self, h, dist, strength=1.0):
        n = self.new("ShaderNodeBump")
        self.put(n.inputs["Strength"], strength)
        n.inputs["Distance"].default_value = dist
        self.put(n.inputs["Height"], h)
        return n.outputs["Normal"]

    def closeness(self, a=4.0, b=16.0):
        return self.ramp(self.new("ShaderNodeCameraData").outputs["View Distance"], a, b, 1.0, 0.0)

    def beads(self, per_metre, share=0.75):
        """Domed drops, one per cell with its own size; many cells stay dry. Returns 0 .. 1."""
        n = self.new("ShaderNodeTexVoronoi")
        self.put(n.inputs["Vector"], self.obj)
        n.inputs["Scale"].default_value = per_metre
        c = self.new("ShaderNodeSeparateColor")
        self.put(c.inputs[0], n.outputs["Color"])
        r = self.m("MULTIPLY", self.ramp(c.outputs[0], 1 - share, 1.0), 0.42)
        q = self.m("DIVIDE", n.outputs["Distance"], self.m("MAXIMUM", r, 0.02))
        return self.m("SUBTRACT", 1.0, self.m("MULTIPLY", q, q), clamp=True)

    def upright(self):
        """1 on sides and screens, 0 on flat tops."""
        s = self.new("ShaderNodeSeparateXYZ")
        self.put(s.inputs[0], self.new("ShaderNodeNewGeometry").outputs["Normal"])
        return self.ramp(self.m("ABSOLUTE", s.outputs[2]), 0.55, 0.9, 1.0, 0.0)

    def runs(self):
        """Water running down the sides: wandering vertical threads."""
        a = self.noise((120.0, 120.0, 3.4), 1.0)  # threads 3 to 5 mm wide, each with thick and thin places on its way down
        thick = self.ramp(self.noise((25.0, 25.0, 9.0), 1.0), 0.35, 0.65, 0.35, 1.0)
        return self.m("MULTIPLY", self.m("MULTIPLY", self.ramp(a, 0.665, 0.76), thick), self.upright())

    def rain(self):
        return self.m("MAXIMUM", self.m("MAXIMUM", self.beads(62.0, 0.55), self.m("MULTIPLY", self.beads(150.0, 0.8), 0.5)), self.m("MULTIPLY", self.runs(), 0.8))


def principled(mat):
    return next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)


def hemi_node(mat):
    return next((n for n in mat.node_tree.nodes if n.type == "GROUP" and n.node_tree and n.node_tree.name.startswith("Ember3dHemi")), None)


def base(p):
    s = p.inputs["Base Color"]
    return s.links[0].from_socket if s.links else tuple(s.default_value)


def shade_sky(mat, T, col, k):
    """The sky light has no shadows of its own: weigh it by hand (k: number or socket)."""
    h = hemi_node(mat)
    if h is None:
        return
    T.put(h.inputs["Base Color"], T.mix(1.0, col, _grey(T, k), "MULTIPLY"))


def _grey(T, k):
    c = T.new("ShaderNodeCombineColor")
    for i in range(3):
        T.put(c.inputs[i], k)
    return c.outputs[0]


def final(mat):
    return next(n for n in mat.node_tree.nodes if n.type == "OUTPUT_MATERIAL").inputs["Surface"]


def body_light(T):
    """Less sky low down, where road and neighbouring cars stand in front of it, and under overhangs."""
    s = T.new("ShaderNodeSeparateXYZ")
    T.put(s.inputs[0], T.new("ShaderNodeNewGeometry").outputs["Normal"])
    return T.m("MULTIPLY", T.ramp(T.z, 0.15, 1.0, 0.30, 1.0), T.ramp(s.outputs[2], -0.7, 1.0, 0.22, 1.0))


def paint(mat, p, roof=False, wet=False):
    """wet: stands in the rain close to the lens: deeper colour, a clear film of water over all of it, more and larger drops."""
    T = Tree(mat)
    # every car has its own number: how dirty it is, where its dents sit, how faded the paint
    own = T.new("ShaderNodeObjectInfo").outputs["Random"]
    shift = T.new("ShaderNodeVectorMath", operation="ADD")
    T.put(shift.inputs[0], T.obj)
    c3 = T.new("ShaderNodeCombineXYZ")
    for i, k in enumerate((37.0, 11.0, 23.0)):
        T.put(c3.inputs[i], T.m("MULTIPLY", own, k))
    T.put(shift.inputs[1], c3.outputs[0])

    def blot(scale, detail=4.0, rough=0.6, stretch=(1, 1, 1)):
        v = T.new("ShaderNodeVectorMath", operation="MULTIPLY")
        T.put(v.inputs[0], shift.outputs[0])
        v.inputs[1].default_value = tuple(scale * q for q in stretch)
        n = T.new("ShaderNodeTexNoise")
        T.put(n.inputs["Vector"], v.outputs[0])
        n.inputs["Scale"].default_value, n.inputs["Detail"].default_value, n.inputs["Roughness"].default_value = 1.0, detail, rough
        return n.outputs[0]

    col = base(p)
    level = T.ramp(own, 0.0, 1.0, 0.55, 1.25)
    # road film: from the sills up, thrown in a fan behind each wheel, dragged down in runs by the rain
    fan = None
    for ax in (1.36, -1.31) if "taxi" in mat.name else (1.42, -1.38):
        d = T.m("SQRT", T.m("ADD", T.m("POWER", T.m("ADD", T.x, 0.16 - ax), 2.0), T.m("POWER", T.m("SUBTRACT", T.z, 0.34), 2.0)))
        f = T.ramp(d, 0.36, 0.66, 1.0, 0.0)
        fan = f if fan is None else T.m("MAXIMUM", fan, f)
    d = T.m("ADD", T.z, T.m("MULTIPLY", T.m("SUBTRACT", blot(3.5, 5.0), 0.5), 0.55))
    streak = T.ramp(blot(1.0, 3.0, 0.65, (30, 30, 1.6)), 0.34, 0.62, 0.35, 1.0)
    dirt = T.m("MULTIPLY", T.m("MAXIMUM", T.ramp(d, 0.80, 0.20), T.m("MULTIPLY", fan, 0.95)), streak)
    dirt = T.m("MULTIPLY", dirt, level, clamp=True)
    film = T.m("MULTIPLY", T.ramp(blot(1.0, 4.0, 0.7, (14, 14, 1.3)), 0.48, 0.72), 0.42)  # thin grey runs from every seam
    if roof:
        dirt = T.m("MULTIPLY", T.ramp(blot(4.0, 5.0, 0.7), 0.42, 0.72), 0.55)
        film = T.m("MULTIPLY", T.ramp(blot(1.0, 4.0, 0.7, (2.0, 16, 2.0)), 0.45, 0.7), 0.5)
    tone = T.mix(1.0, col, _grey(T, T.m("MULTIPLY", T.ramp(blot(1.7, 2.0), 0.3, 0.7, 0.84, 1.10), T.ramp(own, 0.0, 1.0, 1.08, 0.82))), "MULTIPLY")
    chips = T.m("MULTIPLY", T.ramp(blot(60.0, 2.0), 0.74, 0.77), T.ramp(blot(5.0, 2.0), 0.5, 0.62))
    tone = T.mix(T.m("MULTIPLY", chips, 0.0 if roof else 0.55), tone, (0.10, 0.085, 0.075, 1))
    c = T.mix(film, tone, T.mix(0.5, tone, (0.035, 0.032, 0.028, 1)))
    c = T.mix(dirt, c, (0.040, 0.034, 0.026, 1))
    rain = T.rain()
    c = T.mix(T.m("MULTIPLY", T.ramp(rain, 0.02, 0.5), T.m("MULTIPLY", T.closeness(5.0, 14.0), 0.42)), c, T.mix(1.0, c, (0.42, 0.42, 0.44, 1), "MULTIPLY"))  # water deepens the colour under it
    T.put(p.inputs["Base Color"], c)
    shade_sky(mat, T, c, T.m("MULTIPLY", body_light(T), 0.42 if roof else 0.62))  # less flat fill: wet lacquer lives from what it mirrors
    T.put(p.inputs["Roughness"], T.ramp(dirt, 0.0, 0.8, 0.24 if roof else 0.34, 0.66))
    metallic = roof and "taxi" in mat.name  # silver roof: mirrors the street instead of taking a flat grey from the sky
    if "sedan" in mat.name or metallic:
        p.inputs["Metallic"].default_value = 0.85 if metallic else 0.6
        if hemi_node(mat) is not None:
            hemi_node(mat).inputs["Metallic"].default_value = 0.6 if metallic else 0.35
    else:
        p.inputs["Metallic"].default_value = 0.0
    near = T.closeness(5.0, 18.0)
    # panels are never flat: a slow wave, and two or three dents that bend the reflections
    wave = T.m("ADD", T.m("MULTIPLY", blot(1.5, 1.0), 0.012), T.m("MULTIPLY", T.ramp(blot(4.2, 0.0), 0.64, 0.84), -0.006))
    dent = T.bump(wave, 1.0, 0.85)
    rn = T.new("ShaderNodeBump")
    rn.inputs["Distance"].default_value = 0.0034
    T.put(rn.inputs["Strength"], T.m("MULTIPLY", near, 0.85))
    T.put(rn.inputs["Height"], rain)
    peel = T.new("ShaderNodeBump")  # sprayed lacquer is never a mirror: orange peel, waves of 4 to 8 mm, some hundredths of a millimetre deep
    peel.inputs["Distance"].default_value = 0.00022
    T.put(peel.inputs["Strength"], T.closeness(3.0, 9.0))
    T.put(peel.inputs["Height"], blot(170.0, 1.0, 0.5))
    T.put(peel.inputs["Normal"], dent)
    T.put(rn.inputs["Normal"], peel.outputs["Normal"])
    T.put(p.inputs["Coat Weight"], T.ramp(dirt, 0.1, 0.8, 1.0, 0.2))
    T.put(p.inputs["Coat Roughness"], T.ramp(rain, 0.0, 0.3, 0.055, 0.015))  # lacquer slightly hazed by road film, water clear
    if wet:
        T.put(p.inputs["Base Color"], T.mix(1.0, c, (0.62, 0.58, 0.58, 1), "MULTIPLY"))
        T.put(p.inputs["Coat Weight"], T.ramp(dirt, 0.2, 1.0, 1.0, 0.6))
        T.put(p.inputs["Coat Roughness"], T.ramp(rain, 0.0, 0.3, 0.035, 0.01))
        T.put(p.inputs["Roughness"], T.ramp(dirt, 0.0, 0.8, 0.22, 0.5))
        rn.inputs["Distance"].default_value = 0.0055
        T.put(rn.inputs["Strength"], T.m("MULTIPLY", near, 1.0))
        shade_sky(mat, T, c, T.m("MULTIPLY", body_light(T), 0.30 if roof else 0.42))
    p.inputs["Coat IOR"].default_value = 2.1  # lacquer and the water film on it together
    T.put(p.inputs["Coat Normal"], rn.outputs["Normal"])
    T.put(p.inputs["Normal"], dent)


def glass(mat, tint=0.82, wet=True, flute=False, floor=0.05):
    """Thin pane: what is behind it, dimmed, plus a mirror image that grows toward grazing angles."""
    T = Tree(mat)
    fr = T.new("ShaderNodeFresnel")
    fr.inputs["IOR"].default_value = 1.5
    gl = T.new("ShaderNodeBsdfGlossy")
    gl.inputs["Roughness"].default_value = 0.02
    tr = T.new("ShaderNodeBsdfTransparent")
    tr.inputs["Color"].default_value = (tint * 0.94, tint, tint * 0.98, 1)
    fac = T.m("ADD", T.m("MULTIPLY", fr.outputs[0], 1.7), floor * 0.3, clamp=True)
    if wet:
        near = T.closeness(3.5, 13.0)
        r = T.rain()
        smear = T.ramp(T.noise((9.0, 9.0, 2.4), 5.0), 0.46, 0.74)  # wiped arcs and drying dirt
        T.put(gl.inputs["Roughness"], T.m("ADD", 0.015, T.m("MULTIPLY", smear, 0.16)))
        T.put(gl.inputs["Normal"], T.bump(r, 0.005, T.m("MULTIPLY", near, 1.0)))
        fac = T.m("ADD", fac, T.m("MULTIPLY", T.m("MULTIPLY", T.ramp(r, 0.05, 0.6), near), 0.26), clamp=True)
    if flute:
        w = T.m("ABSOLUTE", T.m("SINE", T.m("MULTIPLY", T.y, 390.0)))  # moulded ribs, 8 mm apart
        T.put(gl.inputs["Normal"], T.bump(w, 0.0015, 0.5))
    T.t.links.new(T.shader(fac, tr.outputs[0], gl.outputs[0]), final(mat))
    mat.surface_render_method = "BLENDED"


def ground_shadow(mat):
    """Under the car: dims what the road sends back, softly at the edges (unit square in object space)."""
    T = Tree(mat)
    f = T.m("MULTIPLY", T.ramp(T.m("ABSOLUTE", T.x), 0.5, 0.38), T.ramp(T.m("ABSOLUTE", T.y), 0.5, 0.27))
    tr = T.new("ShaderNodeBsdfTransparent")
    T.put(tr.inputs["Color"], T.mix(f, (1, 1, 1, 1), (0.10, 0.10, 0.11, 1)))
    T.t.links.new(tr.outputs[0], final(mat))
    mat.surface_render_method = "BLENDED"


def beam(T, power):
    """How squarely the eye looks into a lamp that shines forward."""
    v = T.new("ShaderNodeVectorTransform", vector_type="VECTOR", convert_from="OBJECT", convert_to="WORLD")
    v.inputs[0].default_value = (1, 0, 0)
    n = T.new("ShaderNodeVectorMath", operation="NORMALIZE")
    T.put(n.inputs[0], v.outputs[0])
    d = T.new("ShaderNodeVectorMath", operation="DOT_PRODUCT")
    T.put(d.inputs[0], n.outputs[0])
    T.put(d.inputs[1], T.new("ShaderNodeNewGeometry").outputs["Incoming"])
    return T.m("POWER", T.m("MAXIMUM", d.outputs["Value"], 0.0), power)


def lamp_bowl(mat, p):
    """Pressed bright metal: its flutes and rings carry the filament's light in stripes, never one flat white square."""
    T = Tree(mat)
    p.inputs["Metallic"].default_value, p.inputs["Roughness"].default_value = 1.0, 0.10
    p.inputs["Base Color"].default_value = (0.72, 0.73, 0.74, 1)
    # the bowl gathers the filament's light in facets; the flat plate behind it only gets what spills over the rim
    g = T.new("ShaderNodeNewGeometry")
    o = T.new("ShaderNodeVectorTransform", vector_type="NORMAL", convert_from="WORLD", convert_to="OBJECT")
    T.put(o.inputs[0], g.outputs["True Normal"])
    q = T.new("ShaderNodeSeparateXYZ")
    T.put(q.inputs[0], o.outputs[0])
    plate = T.m("GREATER_THAN", q.outputs[0], 0.997)
    facet = T.m("ABSOLUTE", T.m("SINE", T.m("MULTIPLY", T.y, 260.0)))
    flute = T.m("MULTIPLY", T.ramp(facet, 0.05, 0.95, 0.35, 1.0), T.m("SUBTRACT", 1.0, T.m("MULTIPLY", plate, 0.86)))
    p.inputs["Emission Color"].default_value = (1.0, 0.76, 0.42, 1)
    T.put(p.inputs["Emission Strength"], T.m("MULTIPLY", flute, T.m("ADD", 0.05, T.m("MULTIPLY", beam(T, 7.0), 1.15))))
    T.put(p.inputs["Normal"], T.bump(T.m("SINE", T.m("MULTIPLY", T.y, 380.0)), 0.003, 0.7))


def lamp_glass(mat, p, kind):
    """Coloured lamp: moulded prisms under a glossy skin. The glow of brake and tail lamps keeps its own track."""
    T = Tree(mat)
    prisms = T.m("ADD", T.m("ABSOLUTE", T.m("SINE", T.m("MULTIPLY", T.m("ADD", T.y, T.x), 620.0))), T.m("ABSOLUTE", T.m("SINE", T.m("MULTIPLY", T.z, 480.0))))
    c = T.mix(T.m("MULTIPLY", prisms, 0.4), T.mix(1.0, base(p), (0.30, 0.26, 0.24, 1), "MULTIPLY"), base(p))
    T.put(p.inputs["Base Color"], c)
    shade_sky(mat, T, c, 0.7)
    T.put(p.inputs["Normal"], T.bump(prisms, 0.002, T.m("MULTIPLY", T.closeness(3, 10), 0.7)))
    p.inputs["Roughness"].default_value = 0.25
    p.inputs["Coat Weight"].default_value, p.inputs["Coat Roughness"].default_value = 1.0, 0.03
    if kind in ("tail", "brake"):  # filament hot spot: brighter where the prisms gather light
        T.put(p.inputs["Emission Color"], T.mix(T.ramp(prisms, 0.3, 1.9), (0.050, 0.0006, 0.0003, 1), (0.26, 0.007, 0.003, 1)))


def tyre(mat, p):
    T = Tree(mat)
    r = T.m("SQRT", T.m("ADD", T.m("MULTIPLY", T.x, T.x), T.m("MULTIPLY", T.z, T.z)))
    tread = T.m("GREATER_THAN", r, 0.305)
    rib = T.ramp(T.m("ABSOLUTE", T.m("SINE", T.m("MULTIPLY", T.y, 74.0))), 0.10, 0.26)
    a = T.m("MULTIPLY", T.m("ARCTAN2", T.z, T.x), 34.0)
    sipe = T.ramp(T.m("ABSOLUTE", T.m("SINE", T.m("ADD", a, T.m("MULTIPLY", T.y, 60.0)))), 0.06, 0.22)
    wall = T.m("ADD", T.m("MULTIPLY", T.ramp(T.m("ABSOLUTE", T.m("SINE", T.m("MULTIPLY", r, 210.0))), 0.1, 0.4), 0.25), 0.6)
    h = T.m("ADD", T.m("MULTIPLY", tread, T.m("MULTIPLY", rib, sipe)), T.m("MULTIPLY", T.m("SUBTRACT", 1.0, tread), wall))
    c = T.mix(T.m("MULTIPLY", T.ramp(T.noise((14.0, 14.0, 14.0), 4.0), 0.4, 0.75), 0.5), (0.010, 0.010, 0.0105, 1), (0.024, 0.022, 0.020, 1))
    T.put(p.inputs["Base Color"], c)
    shade_sky(mat, T, c, 0.5)
    if not CUT:  # the full model has its tread and lettering cut into the rubber
        T.put(p.inputs["Normal"], T.bump(h, 0.005, 0.8))
    T.put(p.inputs["Roughness"], T.ramp(T.noise((20.0, 20.0, 20.0), 4.0), 0.35, 0.7, 0.28, 0.6))


def metal(mat, p, rough, dirt):
    T = Tree(mat)
    p.inputs["Metallic"].default_value = 1.0
    h = hemi_node(mat)
    if h is not None:
        h.inputs["Metallic"].default_value = 0.85  # a little sky light left in, for the grime on it
    n = T.ramp(T.noise((38.0, 38.0, 38.0), 4.0), 0.42, 0.72)
    T.put(p.inputs["Roughness"], T.ramp(n, 0.0, 1.0, rough, rough + dirt))
    T.put(p.inputs["Base Color"], T.mix(T.m("MULTIPLY", n, dirt * 1.6), base(p), (0.05, 0.045, 0.04, 1)))


def plastic(mat, p, rough):
    T = Tree(mat)
    c = T.mix(T.m("MULTIPLY", T.ramp(T.noise((5.0, 5.0, 12.0), 5.0), 0.40, 0.75), 0.55), base(p), (0.050, 0.046, 0.040, 1))
    T.put(p.inputs["Base Color"], c)
    shade_sky(mat, T, c, body_light(T))
    p.inputs["Roughness"].default_value = rough
    T.put(p.inputs["Normal"], T.bump(T.rain(), 0.002, T.m("MULTIPLY", T.closeness(), 0.4)))


def glow(p, colour, strength):
    p.inputs["Emission Color"].default_value = (*colour, 1)
    p.inputs["Emission Strength"].default_value = strength


def full_models(scene):
    """Cars that come within eleven metres of the camera get the film's version of their model (tools/assets/vehicles/film.py)."""
    if not any(o.name.startswith("car.near") for o in scene.objects) or os.environ.get("EMBER_CARS") == "light":
        return 0
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "tools", "assets", "vehicles"))
    import film
    return film.refine(scene)


def apply(cfg, scene):
    done, lit = {}, set()
    full = full_models(scene)
    if full:
        done["full"] = full
        CUT.append(full)
    for mat in bpy.data.materials:
        hit = re.match(r"veh\.([A-Za-z]+)", mat.name)
        if not hit or not mat.use_nodes:
            continue
        kind, p = hit.group(1), principled(mat)
        if kind == "shadow":
            ground_shadow(mat)
            continue
        if p is None:
            continue
        if kind in ("paint", "roof"):
            paint(mat, p, kind == "roof", bool(cfg.get("wetPaint")))
        elif kind == "glass":
            glass(mat)
        elif kind == "lens":
            glass(mat, 0.92, False, True)
        elif kind == "reflector":
            lamp_bowl(mat, p)
        elif kind == "bulb":
            glow(p, (1.0, 0.86, 0.62), 11.0)
        elif kind in ("brake", "tail", "amber", "clear"):
            lamp_glass(mat, p, kind)
        elif kind == "tyre":
            tyre(mat, p)
        elif kind in ("chrome", "steel", "alloy", "mirror"):
            metal(mat, p, {"chrome": 0.07, "steel": 0.30, "alloy": 0.24, "mirror": 0.03}[kind], {"chrome": 0.16, "steel": 0.3, "alloy": 0.25, "mirror": 0.02}[kind])
        elif kind in ("plastic", "rubber", "gapbar"):
            plastic(mat, p, 0.42 if kind == "plastic" else 0.5)
        elif kind == "sign":
            T = Tree(mat)  # opal box: a bulb behind the middle, dull ends, a grey hem of dirt, each cab its own strength
            own = T.new("ShaderNodeObjectInfo").outputs["Random"]
            hot = T.m("MULTIPLY", T.ramp(T.m("ABSOLUTE", T.y), 0.02, 0.32, 1.0, 0.34), T.ramp(T.noise((9.0, 9.0, 5.0), 5.0), 0.3, 0.7, 0.62, 1.05))
            p.inputs["Emission Color"].default_value = (1.0, 0.80, 0.50, 1)
            T.put(p.inputs["Emission Strength"], T.m("MULTIPLY", hot, T.ramp(own, 0.0, 1.0, 0.13, 0.27)))
            T.put(p.inputs["Base Color"], T.mix(T.ramp(T.noise((16.0, 16.0, 3.0), 5.0), 0.45, 0.75, 0.0, 0.6), base(p), (0.10, 0.08, 0.055, 1)))
            p.inputs["Roughness"].default_value = 0.22
        elif kind == "farglass":
            p.inputs["Roughness"].default_value = 0.05
        elif kind in INSIDE:
            T = Tree(mat)
            shade_sky(mat, T, base(p), INSIDE[kind])
        if kind in ("sign", "bulb", "reflector", "brake", "tail", "cabinlight", "farlamp", "hire", "dial", "farlit"):
            lit.add(mat.name)
            mat.cycles.emission_sampling = "NONE"
        done[kind] = done.get(kind, 0) + 1
    # small glowing parts are seen and mirrored, but a stray diffuse bounce that finds one is only noise
    for ob in scene.objects:
        if ob.type == "MESH" and any(s.material and s.material.name in lit for s in ob.material_slots):
            ob.visible_diffuse = False
    return done or None
