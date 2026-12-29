"""Ground of the street for the film, and surface shaders other parts can use.

Everything is procedural and placed by world position (metres), so patterns run on across objects and nothing needs UVs.
One height field drives a surface: it gives the bump, and where it lies below the water level the surface turns into a
puddle: flat, mirror-smooth and dark, with damp asphalt round it. src/living/district/ground.js makes the geometry
(kerb stones, seams, ironwork, litter); the walking view draws the same surfaces from textures made there.

For other parts:  t = Tree(mat.node_tree); s = wet_concrete(t, t.pos(), (r, g, b)); dress(mat, s)
A surface is a dict: color, rough, height (metres) and optionally metal. Colours are linear.
"""
import bpy
from mathutils import Vector

import look

_done = {}


class Tree:
    """Short expressions over a shader node tree. Every argument may be a socket or a plain value."""

    def __init__(self, nt):
        self.nt, self._pos, self._near, self._graze = nt, None, None, None

    def new(self, kind, **props):
        n = self.nt.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        return n

    def put(self, sock, v):
        if hasattr(v, "is_output"):
            self.nt.links.new(v, sock)
        elif sock.type == "RGBA" and hasattr(v, "__len__") and len(v) == 3:
            sock.default_value = (*v, 1)
        else:
            sock.default_value = v

    def m(self, op, *a):
        n = self.new("ShaderNodeMath", operation=op)
        for i, v in enumerate(a):
            self.put(n.inputs[i], v)
        return n.outputs[0]

    def add(self, *a):
        s = a[0]
        for b in a[1:]:
            s = self.m("ADD", s, b)
        return s

    def mul(self, *a):
        s = a[0]
        for b in a[1:]:
            s = self.m("MULTIPLY", s, b)
        return s

    def sub(self, a, b):
        return self.m("SUBTRACT", a, b)

    def ramp(self, v, a, b, lo=0.0, hi=1.0):  # smoothstep from a to b
        flip = a > b if not hasattr(a, "is_output") and not hasattr(b, "is_output") else False
        n = self.new("ShaderNodeMapRange", interpolation_type="SMOOTHSTEP")
        for i, x in enumerate((v, b, a, hi, lo) if flip else (v, a, b, lo, hi)):
            self.put(n.inputs[i], x)
        return n.outputs[0]

    def mix(self, f, a, b, blend="MIX"):
        n = self.new("ShaderNodeMix", data_type="RGBA", blend_type=blend)
        for i, v in ((0, f), (6, a), (7, b)):
            self.put(n.inputs[i], v)
        return n.outputs[2]

    def lerp(self, f, a, b):
        n = self.new("ShaderNodeMix", data_type="FLOAT")
        for i, v in ((0, f), (2, a), (3, b)):
            self.put(n.inputs[i], v)
        return n.outputs[0]

    def tint(self, col, k):  # colour times a number
        n = self.new("ShaderNodeVectorMath", operation="SCALE")
        self.put(n.inputs[0], col if hasattr(col, "is_output") else tuple(col)[:3])
        self.put(n.inputs["Scale"], k)
        return n.outputs[0]

    def pos(self):  # three.js axes: x east, y up, z south
        if self._pos is None:
            s = self.xyz(self.new("ShaderNodeNewGeometry").outputs["Position"])
            self._pos = self.vec(s[0], s[2], self.m("MULTIPLY", s[1], -1.0))
        return self._pos

    def xyz(self, v):
        n = self.new("ShaderNodeSeparateXYZ")
        self.put(n.inputs[0], v)
        return n.outputs

    def vec(self, x, y, z=0.0):
        n = self.new("ShaderNodeCombineXYZ")
        for i, v in enumerate((x, y, z)):
            self.put(n.inputs[i], v)
        return n.outputs[0]

    def scale(self, v, s):
        n = self.new("ShaderNodeVectorMath", operation="MULTIPLY")
        self.put(n.inputs[0], v)
        n.inputs[1].default_value = s
        return n.outputs[0]

    def noise(self, v, scale, detail=3.0, rough=0.55, warp=0.0):
        n = self.new("ShaderNodeTexNoise")
        self.put(n.inputs["Vector"], v)
        for k, x in (("Scale", scale), ("Detail", detail), ("Roughness", rough), ("Distortion", warp)):
            n.inputs[k].default_value = x
        return n.outputs[0]

    def new_colour(self, v, scale, detail):  # three noises at once
        n = self.new("ShaderNodeTexNoise")
        self.put(n.inputs["Vector"], v)
        n.inputs["Scale"].default_value, n.inputs["Detail"].default_value = scale, detail
        return n.outputs[1]

    def vadd(self, a, b):
        n = self.new("ShaderNodeVectorMath", operation="ADD")
        self.put(n.inputs[0], a)
        self.put(n.inputs[1], b)
        return n.outputs[0]

    def cells(self, v, scale, feature="F1", jitter=1.0):
        n = self.new("ShaderNodeTexVoronoi", feature=feature)
        self.put(n.inputs["Vector"], v)
        n.inputs["Scale"].default_value, n.inputs["Randomness"].default_value = scale, jitter
        return n.outputs

    def rnd(self, x, y=0.0, z=0.0):  # one random number and colour per whole-numbered cell
        n = self.new("ShaderNodeTexWhiteNoise", noise_dimensions="3D")
        self.put(n.inputs["Vector"], self.vec(x, y, z))
        return n.outputs

    def near(self, a, b):  # 1 close to the eye, 0 beyond b metres: fine grain below a pixel is only noise
        if self._near is None:
            self._near = self.new("ShaderNodeLightPath").outputs["Ray Length"]
        return self.ramp(self._near, b, a)

    def graze(self, a=0.50, b=0.14):
        """0 looking down on the ground, 1 along it (the eye's slope against world up): there a film of rain hides what lies
        under it, fills the grain, and gives back the lights beyond instead."""
        if self._graze is None:
            self._graze = {}
        if (a, b) not in self._graze:
            self._graze[a, b] = self.ramp(self.xyz(self.new("ShaderNodeNewGeometry").outputs["Incoming"])[2], a, b)
        return self._graze[a, b]

    def bump(self, height, strength=1.0, normal=None):
        n = self.new("ShaderNodeBump")
        n.inputs["Distance"].default_value = 1.0  # heights are metres
        self.put(n.inputs["Strength"], strength)
        self.put(n.inputs["Height"], height)
        if normal is not None:
            self.put(n.inputs["Normal"], normal)
        return n.outputs[0]


# ---------------------------------------------------------------------------------------------- shared surfaces

def grime(t, p, scale=1.0, streaks=False):
    """0 clean .. 1 dirty: blotches, or runs down a wall."""
    v = t.scale(p, (3.0, 0.22, 3.0)) if streaks else p
    return t.ramp(t.add(t.mul(t.noise(v, 1.1 * scale, 5.0, 0.65), 0.7), t.mul(t.noise(p, 0.35 * scale, 2.0), 0.3)), 0.42, 0.66)


def wet_concrete(t, p, color, wet=0.6, pits=1.0):
    """Cast concrete or worked stone in the rain: sand grain, blow holes, stains, a broken film of water."""
    near = t.near(3.0, 12.0)
    grain = t.noise(p, 320.0, 1.0)
    pit = t.mul(t.ramp(t.cells(p, 46.0)[0], 0.2, 0.08), t.ramp(t.noise(p, 6.0, 1.0), 0.5, 0.6), pits)
    dirt, film = grime(t, p), t.ramp(t.noise(p, 2.6, 4.0, 0.6), 0.40, 0.62)
    k = t.mul(t.add(0.62, t.mul(t.noise(p, 9.0, 4.0, 0.7), 0.76)), t.lerp(near, 1.0, t.add(0.72, t.mul(grain, 0.56))), t.sub(1.0, t.mul(pit, 0.6)), t.sub(1.0, t.mul(film, 0.3 * wet)))
    c = t.mix(t.mul(dirt, 0.55), t.tint(color, k), t.tint((0.055, 0.05, 0.036), k))
    h = t.sub(t.mul(t.add(t.mul(grain, 0.0007), t.mul(t.noise(p, 24.0, 2.0), 0.0022)), t.lerp(film, 1.0, 0.35)), t.mul(pit, 0.0025))
    return {"color": c, "rough": t.lerp(t.mul(film, wet), 0.52, 0.16), "height": h}


def tiles(t, u, v, size, joint=0.005, bond=0.5, lip=0.0025, tilt=0.007, chip=0.004, p=None):
    """Laid units (pavers, wall tiles, slabs) over the plane u, v in metres. Returns a dict: top (1 on a unit, 0 in the
    joint), edge (metres to the joint), id (random colour of the unit), k (random number), height (metres)."""
    row = t.m("FLOOR", t.m("DIVIDE", v, size[1]))
    x = t.add(t.m("DIVIDE", u, size[0]), t.mul(t.m("FLOORED_MODULO", row, 2.0), bond))
    col = t.m("FLOOR", x)
    fx, fy = t.sub(x, col), t.sub(t.m("DIVIDE", v, size[1]), row)
    a = t.sub(t.mul(0.5, size[0]), t.mul(t.m("ABSOLUTE", t.sub(fx, 0.5)), size[0]))
    b = t.sub(t.mul(0.5, size[1]), t.mul(t.m("ABSOLUTE", t.sub(fy, 0.5)), size[1]))
    q = t.vec(u, v) if p is None else p
    edge = t.sub(t.m("SMOOTH_MIN", a, b, 0.012), t.mul(t.ramp(t.noise(q, 38.0, 3.0, 0.7), 0.52, 0.75), chip))  # broken arrises
    r = t.rnd(col, row, 3.0)
    c = t.xyz(r[1])
    top = t.ramp(edge, joint * 0.5, joint * 0.5 + 0.004)
    lean = t.mul(t.add(t.mul(t.sub(fx, 0.5), t.sub(c[0], 0.5), size[0]), t.mul(t.sub(fy, 0.5), t.sub(c[1], 0.5), size[1])), tilt * 2)
    return {"top": top, "edge": edge, "id": r[1], "k": r[0], "height": t.add(t.mul(top, 0.004), t.mul(t.sub(c[2], 0.5), lip * 2), lean)}


def puddles(t, p, lie, level=0.0, soft=0.004):
    """Water where the ground lies below the level (metres): water 0..1, and damp 0..1 reaching a little further."""
    return t.ramp(lie, level + soft, level - soft), t.ramp(lie, level + 0.022, level)


def ripples(t, p, depth=1.0):
    """The skin of a puddle in rain and wind. Rings from single drops are drawn by rain_splash.py."""
    return t.mul(t.add(t.mul(t.noise(t.scale(p, (1.0, 1.0, 1.7)), 11.0, 2.0, 0.5, 0.6), 0.0011), t.mul(t.noise(p, 42.0, 1.0), 0.00022)), depth)


# ---------------------------------------------------------------------------------------------- the road

LANES = (27.5, 30.5, 33.5, 36.5)


def road(t, paint=None, patch=False, gutter=False):
    """Asphalt with whatever is laid on it, as one height field, so water covers paint, patch and stone alike."""
    p = t.pos()
    x, _, z = t.xyz(p)
    near, mid = t.near(2.5, 8.5), t.near(4.0, 9.5)
    # the lie of the land, metres: long swells, ruts under the wheels, a fall toward the kerb
    main = t.mul(t.m("GREATER_THAN", z, 26.0), t.m("LESS_THAN", z, 38.0))
    off = t.m("ABSOLUTE", t.sub(t.m("ABSOLUTE", t.sub(t.m("FLOORED_MODULO", t.sub(z, 26.0), 3.0), 1.5)), 0.75))
    rut = t.mul(t.ramp(off, 0.42, 0.0), main)
    side = t.m("ABSOLUTE", t.sub(z, 32.0))
    lie = t.add(t.mul(t.sub(t.noise(p, 0.42, 3.0, 0.5), 0.5), 0.13), t.mul(t.sub(t.noise(p, 2.3, 4.0, 0.6), 0.5), 0.034),
                t.mul(rut, -0.0065), t.mul(t.ramp(side, 4.9, 6.0), main, -0.013))
    # stones: two sizes of chippings in black binder, polished under the wheels
    v1, v2 = t.cells(p, 105.0), t.cells(p, 62.0)
    s1, s2 = t.ramp(v1[0], 0.62, 0.12), t.mul(t.ramp(v2[0], 0.55, 0.15), t.ramp(t.xyz(v2[1])[0], 0.42, 0.5))
    stone = t.m("MAXIMUM", t.mul(s1, 0.8), s2)
    tone = t.xyz(t.mix(s2, v1[1], v2[1]))
    wear = t.noise(p, 0.9, 5.0, 0.65)
    bare = t.ramp(t.add(wear, t.mul(rut, 0.10)), 0.36, 0.66)  # binder worn off the stone tops
    grey = t.add(0.052, t.mul(t.m("POWER", tone[1], 1.7), 0.085))
    chips = t.mix(tone[2], (0.86, 0.97, 1.12), (1.12, 1.0, 0.86))
    c = t.mix(t.mul(stone, t.lerp(bare, 0.25, 0.9)), (0.026, 0.031, 0.037) if not patch else (0.017, 0.0195, 0.023), t.tint(chips, grey if not patch else t.mul(grey, 0.7)))
    c = t.mix(near, (0.047, 0.056, 0.066) if not patch else (0.029, 0.034, 0.040), c)  # far off, the mean of the same stones
    c = t.tint(c, t.add(0.55, t.mul(t.noise(p, 6.0, 5.0, 0.7), 0.9)))
    crack = t.cells(t.new_warp(p, 0.10, 3.0), 0.9, "DISTANCE_TO_EDGE")[0]
    cracked = t.mul(t.ramp(crack, 0.010, 0.003), t.ramp(t.noise(p, 0.5, 2.0), 0.55, 0.62), near)
    c = t.tint(c, t.sub(1.0, t.mul(cracked, 0.8)))
    oil = t.mul(t.ramp(t.noise(t.scale(p, (0.45, 1.0, 1.6)), 1.7, 4.0, 0.6), 0.60, 0.70), main)
    c = t.mix(t.mul(oil, 0.6), c, (0.008, 0.008, 0.009))
    h = t.sub(t.mul(stone, t.lerp(near, 0.0003, 0.0021), t.lerp(bare, 0.8, 1.1)), t.mul(cracked, 0.004))
    if gutter:
        g = wet_concrete(t, p, (0.135, 0.14, 0.132))
        c, h = g["color"], g["height"]
        lie = t.sub(lie, 0.004)
    rough = t.lerp(near, 0.17, t.lerp(t.mul(bare, stone), 0.40, 0.26))
    laid = 0.0
    if paint:
        lay, half = (t.xyz(t.new("ShaderNodeAttribute", attribute_name=k).outputs["Vector"]) for k in ("lay", "lay.half"))
        side, end = (t.sub(half[i], t.m("ABSOLUTE", lay[i])) for i in (1, 0))  # metres in from the long side and from the end
        chew, low = t.noise(p, 17.0, 5.0, 0.7), t.graze()
        above = t.ramp(t.add(t.m("MINIMUM", t.m("DIVIDE", side, half[2]), 1.0), t.mul(t.sub(chew, 0.5), 1.3)), 0.02, 0.52)  # thins out toward the edge
        # at eye level a straight side reads as a slab: there tyres and years have bitten into it, a hand wide in places
        bite = t.add(t.mul(t.sub(t.noise(p, 3.4, 3.0, 0.6), 0.5), 0.26), t.mul(t.sub(chew, 0.5), 0.17))
        k = t.m("MINIMUM", t.m("DIVIDE", half[1], 0.25), 1.0)  # a thin line has less to lose
        eye = t.ramp(t.sub(t.add(t.m("MINIMUM", side, end), t.mul(bite, k)), t.mul(0.028, k)), -0.012, t.mul(0.05, k))
        rim = t.lerp(low, above, eye)
        # old paint wears off in soft patches and off the tops of the stones, not in chips
        worn = t.add(t.mul(t.noise(p, 1.6, 5.0, 0.68), 0.75), t.mul(chew, 0.25), t.mul(rut, -0.05))
        solid = t.lerp(low, t.lerp(t.ramp(worn, 0.30, 0.52), 0.55, 1.0), t.lerp(t.ramp(t.sub(worn, t.mul(rut, 0.045)), 0.33, 0.50), 0.22, 1.0))
        laid = t.mul(rim, solid, t.lerp(t.mul(stone, near), 1.0, 0.72))
        blotch = t.add(0.42, t.mul(t.noise(p, 3.1, 6.0, 0.72), 0.75), t.mul(t.noise(p, 260.0, 2.0, 0.6), 0.36))  # damp patches, and grain
        pc = t.mix(t.mul(grime(t, p, 1.6), 0.55), t.tint(paint, blotch), t.tint((0.050, 0.044, 0.030), blotch))
        # at eye level a painted stripe is dim olive, half lost under the reflections; from above it keeps its colour
        pc = t.mix(t.graze(), pc, t.mix(1.0, pc, (0.80, 0.86, 0.72), "MULTIPLY"))
        c = t.mix(laid, c, pc)
        h = t.lerp(laid, h, t.add(t.lerp(low, 0.0022, 0.0002), t.mul(h, 0.7)))  # a skin that follows the stones under it
        rough = t.lerp(laid, rough, t.lerp(near, 0.19, 0.34))
    rough = t.lerp(t.graze(), rough, t.mul(rough, 0.72))
    water, damp = puddles(t, p, t.add(lie, t.mul(h, 1.2), t.mul(laid, t.lerp(t.graze(), 0.0012, 0.0))), -0.0065)
    c = t.tint(c, t.mul(t.lerp(damp, 1.18, 0.84), t.lerp(water, 1.0, 0.62)))
    rough = t.lerp(water, t.mul(rough, t.lerp(damp, 1.0, 0.72)), 0.035)
    h = t.lerp(water, h, ripples(t, p))
    return {"color": c, "rough": rough, "height": h, "strength": t.lerp(mid, 0.18, 1.0), "water": water}


def _warp(self, p, amount, scale):  # push the coordinates about, so that a cell edge reads as a crack
    n = self.new("ShaderNodeTexNoise")
    self.put(n.inputs["Vector"], p)
    n.inputs["Scale"].default_value, n.inputs["Detail"].default_value = scale, 4.0
    c = self.new("ShaderNodeVectorMath", operation="SUBTRACT")
    self.put(c.inputs[0], n.outputs[1])
    c.inputs[1].default_value = (0.5, 0.5, 0.5)
    a = self.new("ShaderNodeVectorMath", operation="ADD")
    self.put(a.inputs[0], p)
    self.put(a.inputs[1], self.tint(c.outputs[0], amount * 2))
    return a.outputs[0]


Tree.new_warp = _warp


# ---------------------------------------------------------------------------------------------- the pavement

def paving(t, size=(0.4, 0.2), tones=((0.150, 0.155, 0.150), (0.215, 0.215, 0.200), (0.185, 0.160, 0.140)), across=False):
    """Concrete pavers under rain: every unit has its own tone, height and lean; the low ones hold water."""
    p = t.pos()
    x, _, z = t.xyz(p)
    near = t.near(3.0, 12.0)
    f = tiles(t, z if across else x, x if across else z, size, p=p)
    k, top = f["k"], f["top"]
    s = wet_concrete(t, p, (1.0, 1.0, 1.0), 0.0, 1.0)
    base = t.mix(t.ramp(k, 0.0, 0.8), tones[0], tones[1])
    base = t.mix(t.m("GREATER_THAN", t.xyz(f["id"])[1], 0.86), base, tones[2])
    c = t.mix(1.0, base, s["color"], "MULTIPLY")
    stain = t.ramp(t.noise(p, 1.3, 6.0, 0.7), 0.50, 0.68)
    c = t.tint(c, t.mul(t.add(0.62, t.mul(t.noise(p, 14.0, 5.0, 0.75), 0.76)), t.sub(1.0, t.mul(stain, 0.5))))
    g = t.cells(p, 2.6)  # chewing gum, trodden black
    gum = t.mul(t.ramp(t.add(g[0], t.mul(t.noise(p, 30.0, 1.0), 0.02)), 0.062, 0.050), t.m("GREATER_THAN", t.xyz(g[1])[0], 0.45))
    c = t.mix(t.mul(gum, 0.75), c, (0.040, 0.040, 0.038))
    moss = t.ramp(t.noise(p, 1.7, 4.0, 0.7), 0.52, 0.64)
    joint = t.mix(moss, t.tint((0.030, 0.028, 0.024), t.add(0.6, t.noise(p, 90.0, 2.0))), t.tint((0.022, 0.034, 0.012), t.add(0.5, t.noise(p, 120.0, 2.0))))
    c = t.mix(top, joint, c)
    h = t.add(f["height"], t.mul(s["height"], top), t.mul(gum, 0.0012), t.mul(t.sub(1.0, top), moss, 0.0022))
    lie = t.add(h, t.mul(t.sub(t.noise(p, 0.55, 3.0, 0.5), 0.5), 0.052))
    water, damp = puddles(t, p, lie, 0.0002, 0.0012)
    film = t.mul(top, t.ramp(t.add(t.noise(p, 3.2, 5.0, 0.68), t.mul(t.sub(k, 0.5), 0.12)), 0.40, 0.56))
    c = t.tint(c, t.mul(t.lerp(damp, 1.1, 0.80), t.lerp(water, 1.0, 0.62), t.lerp(film, 1.0, 0.72)))
    c = t.tint(c, t.lerp(t.graze(), 1.0, 0.55))
    rough = t.lerp(water, t.mul(t.lerp(film, t.lerp(k, 0.40, 0.28), 0.13), t.lerp(t.graze(), 1.0, 0.7)), 0.035)
    return {"color": c, "rough": rough, "height": t.lerp(water, h, t.add(-0.0002, ripples(t, p, 0.5))), "strength": t.lerp(near, 0.55, 1.0), "water": water}


def tactile(t):
    p = t.pos()
    x, _, z = t.xyz(p)
    f = tiles(t, x, t.add(z, -0.06), (0.3, 0.3), 0.004, 0.0, p=p)
    def cell(v):
        w = t.m("DIVIDE", v, 0.06)
        return t.mul(t.sub(t.sub(w, t.m("FLOOR", w)), 0.5), 0.06)
    d = t.m("SQRT", t.add(t.m("POWER", cell(x), 2.0), t.m("POWER", cell(t.add(z, -0.06)), 2.0)))
    dome = t.ramp(d, 0.0145, 0.0085)
    s = wet_concrete(t, p, (0.43, 0.26, 0.055), 0.7)
    worn = t.mul(dome, t.ramp(t.noise(p, 5.0, 3.0), 0.4, 0.6))
    c = t.tint(s["color"], t.mul(t.add(0.75, t.mul(f["k"], 0.4)), t.lerp(f["top"], 0.25, 1.0), t.lerp(dome, 0.82, 1.1)))
    c = t.mix(t.mul(worn, 0.35), c, (0.16, 0.14, 0.10))
    c = t.tint(c, t.lerp(t.graze(), 1.0, 0.4))
    return {"color": c, "rough": s["rough"], "height": t.add(f["height"], s["height"], t.mul(dome, 0.005))}


def kerb(t):
    p = t.pos()
    r = t.new("ShaderNodeObjectInfo").outputs["Random"]
    s = wet_concrete(t, p, (0.235, 0.232, 0.215), 0.75)
    y = t.xyz(p)[1]
    foot = t.ramp(y, 0.11, 0.01)  # splashed and scraped toward the gutter
    c = t.tint(s["color"], t.mul(t.add(0.72, t.mul(r, 0.56)), t.lerp(foot, 1.0, 0.45)))
    speck = t.xyz(t.cells(p, 260.0)[1])[0]  # granite
    c = t.tint(c, t.lerp(t.near(2.5, 8.0), 1.0, t.add(0.62, t.mul(speck, 0.76))))
    ox, _, _ = t.xyz(t.new("ShaderNodeTexCoord").outputs["Object"])  # -0.5 .. 0.5 along the stone
    end = t.add(t.sub(0.5, t.m("ABSOLUTE", ox)), t.mul(t.sub(t.noise(p, 22.0, 3.0, 0.7), 0.5), 0.02))
    joint = t.ramp(end, 0.011, 0.004)
    c = t.mix(t.mul(joint, 0.9), c, (0.012, 0.012, 0.010))
    run = t.ramp(t.noise(t.scale(p, (1.0, 0.15, 1.0)), 7.0, 5.0, 0.7), 0.46, 0.66)  # dirt washed down the face
    c = t.tint(c, t.sub(1.0, t.mul(run, 0.45)))
    rub = t.mul(t.ramp(t.noise(t.scale(p, (0.5, 6.0, 0.5)), 3.0, 4.0, 0.7), 0.60, 0.66), t.ramp(y, 0.03, 0.09), t.ramp(y, 0.165, 0.13))
    c = t.mix(t.mul(rub, 0.7), c, (0.013, 0.013, 0.014))  # tyre rubber
    h = t.sub(t.add(s["height"], t.mul(t.noise(p, 11.0, 3.0), 0.005)), t.mul(joint, 0.006))
    return {**s, "color": c, "height": h}


def iron(t):
    p = t.pos()
    rust = t.ramp(t.noise(p, 14.0, 5.0, 0.7), 0.46, 0.66)
    up = t.xyz(t.new("ShaderNodeNewGeometry").outputs["Normal"])[2]
    c = t.mix(t.mul(rust, 0.7), (0.050, 0.051, 0.053), (0.075, 0.034, 0.015))
    return {"color": c, "rough": t.lerp(rust, t.lerp(t.ramp(t.noise(p, 5.0, 2.0), 0.4, 0.6), 0.32, 0.20), 0.5), "metal": t.lerp(rust, 0.55, 0.1),
            "height": t.mul(t.noise(p, 210.0, 2.0), 0.0009, up)}


def iron_trod(t):
    """A cover that a whole crossing walks over: no rust, grit in the hollows, the raised weave (4.5 mm, ground.js cover) worn pale."""
    p = t.pos()
    top = t.ramp(t.xyz(p)[1], 0.0100, 0.0132)
    grit = t.noise(p, 90.0, 3.0)
    c = t.tint(t.mix(top, (0.020, 0.024, 0.030), (0.080, 0.092, 0.108)), t.add(0.55, t.mul(t.noise(p, 9.0, 4.0, 0.7), 0.5), t.mul(grit, 0.4)))
    return {"color": c, "rough": t.lerp(top, 0.5, 0.34), "metal": 0.1, "height": t.mul(grit, 0.0012)}


def tar(t):
    p = t.pos()
    wet = t.ramp(t.noise(p, 7.0, 3.0), 0.4, 0.6)
    return {"color": t.tint((0.0085, 0.009, 0.0105), t.add(0.6, t.noise(p, 30.0, 3.0))), "rough": t.lerp(wet, 0.30, 0.10),
            "height": t.mul(t.noise(p, 45.0, 3.0), 0.0025)}


def litter(t):
    p = t.pos()
    a = t.new("ShaderNodeAttribute", attribute_name="Color").outputs["Color"]
    return {"color": t.tint(a, t.add(0.35, t.mul(t.noise(p, 60.0, 4.0, 0.7), 0.75))), "rough": 0.24, "height": t.mul(t.noise(p, 90.0, 2.0), 0.001)}


def track_bed(t):
    p = t.pos()
    s = wet_concrete(t, p, (0.13, 0.132, 0.125), 0.9)
    x = t.xyz(p)[0]
    d = t.m("ABSOLUTE", t.sub(t.m("FLOORED_MODULO", x, 3.0), 1.5))
    j = t.ramp(d, 0.008, 0.004)
    return {**s, "color": t.tint(s["color"], t.sub(1.0, t.mul(j, 0.7))), "height": t.sub(s["height"], t.mul(j, 0.006))}


def dress(mat, s):
    """Put a surface dict on a material's Principled BSDF and on the hemisphere light beside it."""
    t = _done.get(mat.name) or Tree(mat.node_tree)
    look.feed(mat, "Base Color", s["color"])
    look.feed(mat, "Metallic", s.get("metal", 0.0))
    look.feed(mat, "Roughness", s["rough"])
    if "alpha" in s:
        look.feed(mat, "Alpha", s["alpha"])
    # a film of water: 2 % straight on, most of the light at a grazing angle
    look.feed(mat, "Specular IOR Level", t.lerp(t.graze(), 0.25, 0.5) if mat.name in GROUND else 0.25)
    look.feed(mat, "Normal", t.bump(s["height"], s.get("strength", 1.0)))
    if "water" in s:  # wet_ground.py lays the mirror image of the lamps and signs there
        t.put(t.new("NodeReroute", name="wet.water").inputs[0], s["water"])


ZEBRA, WHITE, YELLOW = (0.30, 0.205, 0.066), (0.44, 0.45, 0.42), (0.40, 0.23, 0.045)
GROUND = {
    "asphalt": road, "asphalt.patch": lambda t: road(t, patch=True), "asphalt.tar": tar, "gutter": lambda t: road(t, gutter=True),
    "zebra": lambda t: {**road(t, ZEBRA), "alpha": 1.0}, "paint": lambda t: {**road(t, WHITE), "alpha": 1.0},
    "paintYellow": lambda t: {**road(t, YELLOW), "alpha": 1.0},
    "sidewalk": paving, "plaza": lambda t: paving(t, (0.3, 0.3), ((0.17, 0.155, 0.13), (0.24, 0.215, 0.18), (0.20, 0.13, 0.10))),
    "tactile": tactile, "kerb": kerb, "planter": lambda t: wet_concrete(t, t.pos(), (0.22, 0.215, 0.20)), "trackBed": track_bed,
    "castIron": iron, "castIron.trod": iron_trod, "litter": litter,
}


LAID = {"zebra": 0.0006, "paint": 0.0006, "paintYellow": 0.0006}  # metres over the asphalt; ground.js keeps 6 mm for depth buffers


def lay_flat(scene):
    """The page's paint hovers 6 mm over the road and a z-buffer needs that. A ray does not: at eye level it looks in under the
    near edge, and the dark slot there makes a slab of every stripe. So one flat sheet per stripe, on the asphalt itself, that
    knows how far each point is from its sides ("lay": metres along and across from the middle, "lay.half": half the sizes)."""
    n = 0
    for ob in scene.objects:
        mat = ob.type == "MESH" and ob.material_slots and ob.material_slots[0].material
        if not mat or mat.name not in LAID or not ob.name.startswith("district."):
            continue
        mw, of, boxes = ob.matrix_world.copy(), {}, []
        at = [mw @ v.co for v in ob.data.vertices]
        key = [(round(v.x, 3), round(v.y, 3)) for v in at]

        def root(a):
            while of.setdefault(a, a) != a:
                a = of[a]
            return a
        for f in ob.data.polygons:
            first = root(key[f.vertices[0]])
            for v in f.vertices:
                of[root(key[v])] = first
        for a in {root(k) for k in key}:
            mine = [k for k in key if root(k) == a]
            boxes.append((min(k[0] for k in mine), max(k[0] for k in mine), min(k[1] for k in mine), max(k[1] for k in mine)))
        me, z, inv = bpy.data.meshes.new(ob.data.name + ".flat"), LAID[mat.name], mw.inverted()
        me.from_pydata([inv @ Vector((x, y, z)) for x0, x1, y0, y1 in boxes for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))], [],
                       [tuple(range(4 * i, 4 * i + 4)) for i in range(len(boxes))])
        lay, half = (me.attributes.new(k, "FLOAT_VECTOR", "POINT") for k in ("lay", "lay.half"))
        for i, (x0, x1, y0, y1) in enumerate(boxes):
            hx, hy = (x1 - x0) / 2, (y1 - y0) / 2
            for j, (sx, sy) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
                a, b = (sx * hx, sy * hy) if hx > hy else (sy * hy, sx * hx)
                lay.data[4 * i + j].vector = (a, b, 0)
                half.data[4 * i + j].vector = (max(hx, hy), min(hx, hy), min(0.05, 0.6 * min(hx, hy)))
        me.materials.append(mat)
        ob.data = me
        n += len(boxes)
    return n


def apply(cfg, scene):
    done = ["%d stripes" % lay_flat(scene)]
    for name, make in GROUND.items():
        mat = bpy.data.materials.get(name)
        if mat is None or look.principled(mat) is None:
            continue
        t = _done[name] = Tree(mat.node_tree)
        dress(mat, make(t))
        done.append(name)
    _done.clear()
    # the dark noise film of the walking view would only dirty the shader above
    for ob in bpy.data.objects:
        if ob.type == "MESH" and ob.name.startswith("road.breakup"):
            ob.hide_render = True
    return done
