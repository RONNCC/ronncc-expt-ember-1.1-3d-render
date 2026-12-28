"""Film materials for the vehicles: src/living/assets/veh-*.glb (modelled by tools/assets/vehicles), materials veh.<part>[.<variant>][_<n>].

Everything is procedural in the car's own coordinates (x forward, z up from the road, metres), so rain and dirt travel with
the car. Made for few samples: glass is clear + mirror mixed by angle, never refraction; lamps glow by themselves instead of
lighting their bowls; small rain relief fades out with distance, where it would only turn into sparkle.
"""
import re

import bpy

INSIDE = {"seat": 0.30, "busseat": 0.5, "liner": 0.55, "floor": 0.25, "trim": 0.30, "inner": 0.25, "under": 0.12, "gap": 0.05, "shirt": 0.5, "coatA": 0.55, "coatB": 0.55, "trousers": 0.3, "skin": 0.6,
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
        a = self.noise((55.0, 55.0, 2.2), 2.0)
        return self.m("MULTIPLY", self.ramp(a, 0.60, 0.70), self.upright())

    def rain(self):
        return self.m("MAXIMUM", self.m("MAXIMUM", self.beads(70.0), self.m("MULTIPLY", self.beads(170.0, 0.6), 0.45)), self.m("MULTIPLY", self.runs(), 0.7))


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


def paint(mat, p, roof=False):
    T = Tree(mat)
    col = base(p)
    # road film: from the sills upward and behind the wheels, streaked by the rain
    d = T.m("ADD", T.z, T.m("MULTIPLY", T.m("SUBTRACT", T.noise((3.0, 3.0, 5.0), 5.0), 0.5), 0.45))
    dirt = T.m("MULTIPLY", T.ramp(d, 0.62, 0.20), T.ramp(T.noise((26.0, 26.0, 3.0), 3.0), 0.30, 0.62, 0.45, 0.9))
    if roof:
        dirt = T.m("MULTIPLY", T.ramp(T.noise((2.5, 2.5, 9.0), 4.0), 0.5, 0.75), 0.22)
    tone = T.mix(1.0, col, _grey(T, T.ramp(T.noise((1.7, 1.7, 1.7), 2.0), 0.3, 0.7, 0.92, 1.06)), "MULTIPLY")
    c = T.mix(dirt, tone, (0.030, 0.026, 0.021, 1))
    T.put(p.inputs["Base Color"], c)
    shade_sky(mat, T, c, body_light(T))
    T.put(p.inputs["Roughness"], T.ramp(dirt, 0.0, 0.8, 0.30, 0.62))
    if "sedan" in mat.name:  # metallic paint: the flakes mirror the lit street softly, and take less of the flat sky light
        p.inputs["Metallic"].default_value = 0.6
        if hemi_node(mat) is not None:
            hemi_node(mat).inputs["Metallic"].default_value = 0.35
    else:
        p.inputs["Metallic"].default_value = 0.0
    near = T.closeness()
    n = T.bump(T.rain(), 0.0022, T.m("MULTIPLY", near, 0.55))
    T.put(p.inputs["Coat Weight"], T.ramp(dirt, 0.1, 0.8, 1.0, 0.25))
    p.inputs["Coat Roughness"].default_value = 0.035
    p.inputs["Coat IOR"].default_value = 1.55
    T.put(p.inputs["Coat Normal"], n)
    T.put(p.inputs["Normal"], T.bump(T.rain(), 0.0010, T.m("MULTIPLY", near, 0.35)))


def glass(mat, tint=0.72, wet=True, flute=False, floor=0.05):
    """Thin pane: what is behind it, dimmed, plus a mirror image that grows toward grazing angles."""
    T = Tree(mat)
    fr = T.new("ShaderNodeFresnel")
    fr.inputs["IOR"].default_value = 1.5
    gl = T.new("ShaderNodeBsdfGlossy")
    gl.inputs["Roughness"].default_value = 0.02
    tr = T.new("ShaderNodeBsdfTransparent")
    tr.inputs["Color"].default_value = (tint * 0.94, tint, tint * 0.98, 1)
    fac = T.m("ADD", T.m("MULTIPLY", fr.outputs[0], 1.25), floor * 0.3, clamp=True)
    if wet:
        near = T.closeness(3.5, 13.0)
        r = T.rain()
        T.put(gl.inputs["Normal"], T.bump(r, 0.0035, T.m("MULTIPLY", near, 0.9)))
        fac = T.m("ADD", fac, T.m("MULTIPLY", T.m("MULTIPLY", T.ramp(r, 0.05, 0.6), near), 0.16), clamp=True)
    if flute:
        w = T.m("SINE", T.m("MULTIPLY", T.y, 620.0))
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
    T = Tree(mat)
    p.inputs["Metallic"].default_value, p.inputs["Roughness"].default_value = 1.0, 0.12
    p.inputs["Emission Color"].default_value = (1.0, 0.83, 0.55, 1)
    T.put(p.inputs["Emission Strength"], T.m("ADD", 0.05, T.m("MULTIPLY", beam(T, 5.0), 2.6)))
    T.put(p.inputs["Normal"], T.bump(T.m("SINE", T.m("MULTIPLY", T.y, 420.0)), 0.002, 0.5))


def lamp_glass(mat, p, kind):
    """Coloured lamp: moulded prisms under a glossy skin. The glow of brake and tail lamps keeps its own track."""
    T = Tree(mat)
    prisms = T.m("ADD", T.m("ABSOLUTE", T.m("SINE", T.m("MULTIPLY", T.y, 330.0))), T.m("ABSOLUTE", T.m("SINE", T.m("MULTIPLY", T.z, 330.0))))
    c = T.mix(T.m("MULTIPLY", prisms, 0.5), T.mix(1.0, base(p), (0.35, 0.35, 0.35, 1), "MULTIPLY"), base(p))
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
    T.put(p.inputs["Normal"], T.bump(h, 0.005, 0.8))
    p.inputs["Roughness"].default_value = 0.42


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


def apply(cfg, scene):
    done, lit = {}, set()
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
            paint(mat, p, kind == "roof")
        elif kind == "glass":
            glass(mat)
        elif kind == "lens":
            glass(mat, 0.92, False, True)
        elif kind == "reflector":
            lamp_bowl(mat, p)
        elif kind == "bulb":
            glow(p, (1.0, 0.86, 0.62), 9.0)
        elif kind in ("brake", "tail", "amber", "clear"):
            lamp_glass(mat, p, kind)
        elif kind == "tyre":
            tyre(mat, p)
        elif kind in ("chrome", "steel", "alloy", "mirror"):
            metal(mat, p, {"chrome": 0.07, "steel": 0.30, "alloy": 0.24, "mirror": 0.03}[kind], {"chrome": 0.16, "steel": 0.3, "alloy": 0.25, "mirror": 0.02}[kind])
        elif kind in ("plastic", "rubber", "gapbar"):
            plastic(mat, p, 0.42 if kind == "plastic" else 0.5)
        elif kind == "sign":
            glow(p, (1.0, 0.90, 0.70), 0.42)
            p.inputs["Roughness"].default_value = 0.25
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
