"""Film materials of the street fronts (src/living/district/facades.js: materials fk.*).

Every surface is computed from its place in the world (metres), so nothing stretches and no two houses match. The colour per
vertex from the kit stays the base: paint, dirt near the ground, and for rooms and shops the light inside them.
Glass is a mix of clear and mirror, never refraction, so it stays clean at 4 samples and 2 bounces.
"""
import bpy

import look
import setup_scene

ROOM, LAMP, NEON, SIGN = 0.84, 1.9, 2.1, 0.62  # brightness of rooms, bare lamps and lit boards beside the live view


class N:
    def __init__(self, mat):
        self.t = mat.node_tree
        self.geo = self.t.nodes.new("ShaderNodeNewGeometry")
        self.P = self.geo.outputs["Position"]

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

    def at(self, sx, sy=None, sz=None, vec=None):
        n = self.new("ShaderNodeVectorMath", operation="MULTIPLY")
        self.put(n.inputs[0], vec or self.P)
        n.inputs[1].default_value = (sx, sx if sy is None else sy, sx if sz is None else sz)
        return n.outputs[0]

    def noise(self, scale, detail=3.0, rough=0.55, vec=None):
        n = self.new("ShaderNodeTexNoise")
        self.put(n.inputs["Vector"], vec or self.P)
        n.inputs["Scale"].default_value, n.inputs["Detail"].default_value, n.inputs["Roughness"].default_value = scale, detail, rough
        return n.outputs["Fac"]

    def mix(self, f, a, b, mode="MIX"):
        n = self.new("ShaderNodeMix", data_type="RGBA", blend_type=mode)
        self.put(n.inputs[0], f)
        for s, v in ((n.inputs[6], a), (n.inputs[7], b)):
            self.put(s, v if hasattr(v, "is_output") or len(v) == 4 else (*v, 1))
        return n.outputs[2]

    def gain(self, col, k):
        n = self.new("ShaderNodeVectorMath", operation="SCALE")
        self.put(n.inputs[0], col)
        self.put(n.inputs["Scale"], k)
        return n.outputs[0]

    def bump(self, height, strength, dist, base=None):
        n = self.new("ShaderNodeBump")
        n.inputs["Strength"].default_value, n.inputs["Distance"].default_value = strength, dist
        self.put(n.inputs["Height"], height)
        if base:
            self.put(n.inputs["Normal"], base)
        return n.outputs["Normal"]

    def z(self):
        s = self.new("ShaderNodeSeparateXYZ")
        self.put(s.inputs[0], self.P)
        return s.outputs

    def facade(self):
        """(along the wall, height, 0) in metres, for tiles and bricks on walls that face any of the four sides."""
        n, p = self.new("ShaderNodeSeparateXYZ"), self.z()
        self.put(n.inputs[0], self.geo.outputs["True Normal"])
        side = self.m("GREATER_THAN", self.m("ABSOLUTE", n.outputs["X"]), 0.7)
        along = self.m("ADD", self.m("MULTIPLY", p["X"], self.m("SUBTRACT", 1.0, side)), self.m("MULTIPLY", p["Y"], side))
        c = self.new("ShaderNodeCombineXYZ")
        self.put(c.inputs[0], along)
        self.put(c.inputs[1], p["Z"])
        return c.outputs[0]


def edge(n, radius, wide=0.12):
    """1 along the arrises of a part, broken up like worn paint: where a rounded normal leaves the flat one."""
    b = n.new("ShaderNodeBevel", samples=2)
    b.inputs["Radius"].default_value = radius
    d = n.new("ShaderNodeVectorMath", operation="DOT_PRODUCT")
    n.put(d.inputs[0], b.outputs[0])
    n.put(d.inputs[1], n.geo.outputs["True Normal"])
    e = n.ramp(d.outputs["Value"], 1.0 - wide, 0.999, 1.0, 0.0)
    return n.m("MULTIPLY", e, n.ramp(n.noise(23.0, 4.0, 0.7), 0.36, 0.56)), b.outputs[0]


def paint(n):
    return n.new("ShaderNodeVertexColor").outputs["Color"]  # no layer name: the mesh's own colour


def wall(mat, kind):
    n = N(mat)
    col = paint(n)
    z = n.z()["Z"]
    blotch, mid, fine = n.noise(0.55, 4.0, 0.6), n.noise(3.1, 5.0, 0.65), n.noise(38.0, 3.0, 0.7)
    runs = n.noise(1.0, 4.0, 0.6, n.at(5.0, 5.0, 0.35))                # rain runs down the wall
    height, rough = n.m("MULTIPLY", fine, 0.25), 0.82
    if kind in ("tile", "brick"):
        b = n.new("ShaderNodeTexBrick")
        n.put(b.inputs["Vector"], n.facade())
        w, h = (0.05, 0.05) if kind == "tile" else (0.23, 0.075)
        for k, v in (("Scale", 1.0), ("Brick Width", w), ("Row Height", h), ("Mortar Size", 0.0028 if kind == "tile" else 0.006), ("Mortar Smooth", 0.3)):
            b.inputs[k].default_value = v
        b.offset = 0.0 if kind == "tile" else 0.5
        b.inputs["Color1"].default_value, b.inputs["Color2"].default_value = (0.72, 0.74, 0.74, 1), (1.2, 1.18, 1.12, 1)
        b.inputs["Mortar"].default_value = (0.3, 0.29, 0.27, 1)
        col = n.mix(1.0, col, b.outputs["Color"], "MULTIPLY")
        height = n.m("ADD", height, n.m("MULTIPLY", b.outputs["Fac"], -1.2))
        rough = 0.3 if kind == "tile" else 0.85
        gone = n.ramp(n.noise(0.9, 5.0, 0.7), 0.63, 0.645)             # tiles that fell off, patched with cement
        col = n.mix(gone, col, n.gain((0.23, 0.225, 0.21), n.ramp(mid, 0.2, 0.8, 0.6, 1.2)))
        rough = n.m("ADD", n.m("MULTIPLY", gone, 0.5), rough)
    else:
        lost = n.ramp(n.noise(1.15, 6.0, 0.68), 0.6, 0.615)            # paint come away from the render below
        col = n.mix(n.m("MULTIPLY", lost, 0.8), col, (0.2, 0.19, 0.17))
        height = n.m("SUBTRACT", height, n.m("MULTIPLY", lost, 0.6))
        warp = n.new("ShaderNodeVectorMath", operation="ADD")
        n.put(warp.inputs[0], n.P)
        wob = n.new("ShaderNodeTexNoise")
        wob.inputs["Scale"].default_value = 1.7
        n.put(wob.inputs["Vector"], n.P)
        n.put(warp.inputs[1], n.gain(wob.outputs["Color"], 0.9))
        v = n.new("ShaderNodeTexVoronoi", feature="DISTANCE_TO_EDGE")
        v.inputs["Scale"].default_value = 0.62
        n.put(v.inputs["Vector"], warp.outputs[0])
        crack = n.m("MULTIPLY", n.ramp(v.outputs["Distance"], 0.0, 0.007, 1.0, 0.0), n.ramp(blotch, 0.48, 0.56))
        col = n.mix(n.m("MULTIPLY", crack, 0.85), col, (0.012, 0.011, 0.01))
        height = n.m("SUBTRACT", height, n.m("MULTIPLY", crack, 1.5))
        # render fallen off down to the brick, most of it low down, with a grey patched-up square here and there
        bare = n.ramp(n.m("ADD", n.noise(0.8, 6.0, 0.66, n.at(1.0, 1.0, 0.8, )), n.ramp(z, 0.5, 3.2, 0.07, -0.015)), 0.635, 0.648)
        b = n.new("ShaderNodeTexBrick")
        n.put(b.inputs["Vector"], n.facade())
        for k, v in (("Scale", 1.0), ("Brick Width", 0.23), ("Row Height", 0.075), ("Mortar Size", 0.007), ("Mortar Smooth", 0.4)):
            b.inputs[k].default_value = v
        b.inputs["Color1"].default_value, b.inputs["Color2"].default_value, b.inputs["Mortar"].default_value = (0.15, 0.05, 0.028, 1), (0.23, 0.095, 0.05, 1), (0.12, 0.11, 0.095, 1)
        col = n.mix(bare, col, n.gain(b.outputs["Color"], n.ramp(mid, 0.25, 0.75, 0.55, 1.15)))
        height = n.m("SUBTRACT", height, n.m("MULTIPLY", bare, n.m("ADD", 1.6, b.outputs["Fac"])))
    col = n.gain(col, n.m("MULTIPLY", n.ramp(mid, 0.25, 0.75, 0.72, 1.22), n.ramp(blotch, 0.3, 0.7, 0.68, 1.2)))
    col = n.mix(n.ramp(runs, 0.47, 0.68, 0.0, 0.8), col, n.gain(col, 0.2))
    thin = n.noise(1.0, 3.0, 0.7, n.at(24.0, 24.0, 0.55))              # fine black lines the rain draws in the soot
    col = n.mix(n.m("MULTIPLY", n.ramp(thin, 0.56, 0.7), n.ramp(blotch, 0.35, 0.6, 0.2, 0.7)), col, (0.016, 0.014, 0.011))
    lime = n.noise(1.0, 3.0, 0.7, n.at(13.0, 13.0, 0.4, ))             # and pale ones of lime and rust
    col = n.mix(n.ramp(lime, 0.66, 0.78, 0.0, 0.35), col, (0.30, 0.25, 0.18))
    damp = n.ramp(n.m("ADD", z, n.m("MULTIPLY", mid, -1.6)), -0.5, 1.5, 1.0, 0.0)
    moss = n.m("MULTIPLY", n.ramp(n.noise(5.0, 5.0, 0.7), 0.5, 0.62), n.ramp(z, 0.2, 1.3, 0.8, 0.0))
    col = n.mix(moss, n.mix(n.m("MULTIPLY", damp, 0.6), col, n.gain(col, 0.3)), (0.018, 0.028, 0.01))
    wet = n.m("MAXIMUM", damp, n.ramp(runs, 0.52, 0.7, 0.0, 0.8))
    look.feed(mat, "Base Color", col)
    look.feed(mat, "Roughness", n.m("ADD", n.m("MULTIPLY", wet, -0.58 if kind != "tile" else -0.14), rough, clamp=True))
    look.feed(mat, "Normal", n.bump(height, 0.55, 0.006, n.bump(mid, 0.35, 0.03)))


def stone(mat):
    n = N(mat)
    mid, runs = n.noise(4.0, 6.0, 0.7), n.noise(1.0, 4.0, 0.6, n.at(6.0, 6.0, 0.5))
    thin = n.noise(1.0, 3.0, 0.7, n.at(26.0, 26.0, 0.7))
    worn, soft = edge(n, 0.014)
    col = n.gain(paint(n), n.m("MULTIPLY", n.ramp(mid, 0.25, 0.75, 0.5, 1.35), n.ramp(runs, 0.42, 0.72, 1.0, 0.28)))
    col = n.mix(n.ramp(thin, 0.55, 0.7, 0.0, 0.7), col, (0.018, 0.015, 0.012))
    col = n.mix(n.m("MULTIPLY", worn, 0.55), col, (0.34, 0.32, 0.27))
    z = n.z()["Z"]
    foot = n.m("MULTIPLY", n.ramp(n.noise(6.0, 5.0, 0.7), 0.42, 0.6), n.ramp(z, 0.17, 0.75, 0.85, 0.0))
    col = n.mix(foot, col, (0.015, 0.019, 0.009))
    look.feed(mat, "Base Color", col)
    look.feed(mat, "Roughness", n.m("MULTIPLY", n.ramp(runs, 0.45, 0.7, 0.68, 0.26), n.ramp(z, 0.2, 1.4, 0.5, 1.0)))
    look.feed(mat, "Normal", n.bump(n.noise(26.0, 4.0, 0.7), 0.5, 0.006, soft))


def metal(mat, rust=0.6):
    n = N(mat)
    worn, soft = edge(n, 0.005 if rust > 0.3 else 0.004)
    runs = n.noise(1.0, 3.0, 0.7, n.at(17.0, 17.0, 1.1))
    r = n.m("MULTIPLY", n.m("MAXIMUM", n.ramp(n.noise(7.0, 7.0, 0.72), 0.52, 0.66), n.ramp(runs, 0.62, 0.76, 0.0, 0.7)), rust)
    r = n.m("MAXIMUM", r, n.m("MULTIPLY", worn, 0.25 + rust * 0.5))
    col = n.mix(r, n.gain(paint(n), n.ramp(n.noise(3.0, 4.0), 0.3, 0.7, 0.62, 1.15)), n.mix(n.noise(30.0), (0.05, 0.018, 0.008), (0.21, 0.085, 0.03)))
    col = n.mix(n.ramp(n.noise(1.0, 4.0, 0.7, n.at(9.0, 9.0, 1.6)), 0.5, 0.75, 0.0, 0.55), col, n.gain(col, 0.25))
    look.feed(mat, "Base Color", col)
    look.feed(mat, "Metallic", 0.0)
    look.feed(mat, "Roughness", n.m("ADD", 0.24, n.m("MULTIPLY", r, 0.55)))
    look.feed(mat, "Normal", n.bump(n.noise(45.0, 3.0), 0.25, 0.002, soft))


def cloth(mat):
    """Canvas and washing: mildew, rain streaks down the slope, and light that comes through the weave."""
    n = N(mat)
    mildew = n.ramp(n.noise(11.0, 6.0, 0.75), 0.52, 0.68, 0.0, 0.7)
    runs = n.ramp(n.noise(1.0, 4.0, 0.7, n.at(15.0, 1.1, 1.1)), 0.45, 0.7, 0.0, 0.72)
    col = n.gain(paint(n), n.ramp(n.noise(3.0, 6.0, 0.7), 0.25, 0.75, 0.5, 1.15))
    col = n.mix(runs, col, n.gain(col, 0.24))
    col = n.mix(mildew, col, (0.022, 0.021, 0.014))
    look.feed(mat, "Base Color", col)
    look.feed(mat, "Roughness", n.ramp(runs, 0.0, 0.7, 0.7, 0.38))
    h = n.m("ADD", n.noise(9.0, 4.0), n.m("MULTIPLY", n.noise(2.2, 2.0), 1.5))
    look.feed(mat, "Normal", n.bump(h, 0.6, 0.016))
    out, lk = setup_scene.surface_link(mat)
    if lk is None:
        return
    front = lk.from_socket
    thin = n.new("ShaderNodeBsdfTranslucent")
    n.put(thin.inputs["Color"], n.gain(col, 1.5))
    mix = n.new("ShaderNodeMixShader")
    mix.inputs[0].default_value = 0.35
    n.put(mix.inputs[1], front)
    n.put(mix.inputs[2], thin.outputs[0])
    n.put(out.inputs["Surface"], mix.outputs[0])


def printed(mat):
    """Paper, card and enamel outside in the rain, straight from the shared picture."""
    n = N(mat)
    p = look.principled(mat)
    src = p.inputs["Base Color"]
    col = src.links[0].from_socket if src.links else tuple(src.default_value)[:3]
    col = n.gain(col, n.m("MULTIPLY", n.ramp(n.noise(5.0, 6.0, 0.7), 0.25, 0.75, 0.42, 1.05), n.ramp(n.noise(1.0, 3.0, 0.7, n.at(18.0, 18.0, 1.0)), 0.5, 0.72, 1.0, 0.4)))
    look.feed(mat, "Base Color", col)
    look.feed(mat, "Roughness", 0.42)
    look.feed(mat, "Normal", n.bump(n.noise(14.0, 4.0), 0.4, 0.006))


def wet(mat):
    n = N(mat)
    look.feed(mat, "Base Color", paint(n))
    look.feed(mat, "Roughness", 0.2)
    look.feed(mat, "Normal", n.bump(n.noise(24.0, 3.0, 0.6), 0.55, 0.02))


def lived_in(n, k):
    """No two rooms are lit alike: another lamp every metre or two along the wall (many almost dark, some cool tubes, some
    weak bulbs), folds of curtain, light that falls off towards the sill, dark shapes of furniture, plants and people."""
    f = n.new("ShaderNodeSeparateXYZ")
    n.put(f.inputs[0], n.facade())
    along, z = f.outputs[0], f.outputs[1]
    cell = n.new("ShaderNodeTexWhiteNoise", noise_dimensions="2D")
    c = n.new("ShaderNodeCombineXYZ")
    n.put(c.inputs[0], n.m("FLOOR", n.m("DIVIDE", along, 1.9))), n.put(c.inputs[1], n.m("FLOOR", n.m("DIVIDE", n.m("ADD", z, -0.3), 3.1)))
    n.put(cell.inputs["Vector"], c.outputs[0])
    r = n.new("ShaderNodeSeparateColor")
    n.put(r.inputs[0], cell.outputs["Color"])
    up = n.ramp(z, 3.0, 4.2)  # flats; below them the shops keep more of their light
    on = n.ramp(r.outputs[0], 0.25, 0.9, 0.10, 0.85)
    folds = n.noise(1.0, 2.0, 0.5, n.at(9.0, 9.0, 0.25))
    lumps = n.noise(1.0, 3.0, 0.55, n.at(2.1, 2.1, 1.3))
    part = n.m("FRACT", n.m("DIVIDE", n.m("ADD", z, -0.3), 3.1))  # height within the storey
    fall = n.ramp(part, 0.25, 0.85, 0.30, 1.0)
    shapes = n.ramp(n.m("ADD", lumps, n.m("MULTIPLY", part, 0.25)), 0.52, 0.60, 0.22, 1.0)
    flat = n.m("MULTIPLY", n.m("MULTIPLY", on, fall), n.m("MULTIPLY", n.ramp(folds, 0.3, 0.7, 0.55, 1.15), shapes))
    shop = n.m("MULTIPLY", n.ramp(z, 0.3, 2.3, 0.35, 0.95), n.ramp(lumps, 0.36, 0.58, 0.45, 1.05))
    much = n.m("MULTIPLY", n.m("ADD", n.m("MULTIPLY", up, flat), n.m("MULTIPLY", n.m("SUBTRACT", 1.0, up), shop)), k)
    hue = n.mix(n.ramp(r.outputs[1], 0.45, 0.75), (1.0, 0.70, 0.40), (0.55, 0.95, 0.95))
    return much, n.mix(up, (0.86, 1.0, 0.98), hue)


def glow(mat, gain, dirt, shade=False, lived=0.0):
    """Unlit surfaces that carry their own light. shade: rooms also darken in every gap, corner and under-shelf, as soft light does."""
    n = N(mat)
    for e in [x for x in mat.node_tree.nodes if x.type == "EMISSION"]:
        src = e.inputs["Color"].links[0].from_socket if e.inputs["Color"].links else tuple(e.inputs["Color"].default_value)[:3]
        k = n.m("MULTIPLY", n.ramp(n.noise(4.0, 6.0, 0.7), 0.25, 0.75, 1 - dirt, 1 + dirt), n.ramp(n.noise(40.0, 3.0, 0.7), 0.2, 0.8, 1 - dirt * 0.6, 1 + dirt * 0.6)) if dirt else 1.0
        if shade:
            ao = n.new("ShaderNodeAmbientOcclusion", samples=3)
            ao.inputs["Distance"].default_value = 0.42
            runs = n.noise(1.0, 4.0, 0.7, n.at(9.0, 9.0, 1.2))
            k = n.m("MULTIPLY", k, n.ramp(runs, 0.5, 0.75, 1.0, 0.55))
            k = n.m("MULTIPLY", k, n.m("ADD", 0.12, n.m("MULTIPLY", n.m("POWER", ao.outputs["AO"], 1.5), 1.05)))
        if lived:
            much, hue = lived_in(n, lived)
            k = n.m("MULTIPLY", k, much)
            src = n.mix(0.85, src, hue, "MULTIPLY")
        n.put(e.inputs["Color"], n.gain(src, k))
        e.inputs["Strength"].default_value *= gain
    mat.cycles.emission_sampling = "NONE"


def neon(mat):
    """Bent glass tube seen close: the lit gas is brightest through the middle, the coloured wall deepens at the edges and mirrors the street."""
    glow(mat, NEON, 0.0)
    n = N(mat)
    out, lk = setup_scene.surface_link(mat)
    if lk is None:
        return
    f = n.new("ShaderNodeLayerWeight")
    f.inputs["Blend"].default_value = 0.5
    k = n.m("ADD", 0.30, n.m("MULTIPLY", n.m("POWER", n.m("SUBTRACT", 1.0, f.outputs["Facing"]), 1.6), 1.5))
    for e in [x for x in mat.node_tree.nodes if x.type == "EMISSION"]:
        if e.inputs["Color"].links:
            n.put(e.inputs["Color"], n.gain(e.inputs["Color"].links[0].from_socket, k))
    gl, mix = n.new("ShaderNodeBsdfGlossy"), n.new("ShaderNodeMixShader")
    gl.inputs["Roughness"].default_value = 0.06
    n.put(mix.inputs[0], n.m("MULTIPLY", f.outputs["Fresnel"], 0.5))
    n.put(mix.inputs[1], lk.from_socket)
    n.put(mix.inputs[2], gl.outputs[0])
    n.put(out.inputs["Surface"], mix.outputs[0])


def glass(mat):
    n = N(mat)
    out, lk = setup_scene.surface_link(mat)
    if lk is None:
        return
    clear, mirror, mix = n.new("ShaderNodeBsdfTransparent"), n.new("ShaderNodeBsdfGlossy"), n.new("ShaderNodeMixShader")
    grime = n.ramp(n.noise(1.0, 5.0, 0.7, n.at(7.0, 7.0, 1.6)), 0.45, 0.8)
    n.put(clear.inputs[0], n.mix(grime, (0.86, 0.92, 0.9), (0.55, 0.56, 0.5)))
    mirror.inputs["Color"].default_value = (0.8, 0.88, 0.92, 1)
    n.put(mirror.inputs["Roughness"], n.ramp(grime, 0.0, 1.0, 0.03, 0.22))
    f = n.new("ShaderNodeFresnel")
    f.inputs["IOR"].default_value = 1.5
    n.put(f.inputs["Normal"], n.bump(n.noise(1.6, 2.0), 0.12, 0.05))  # old panes are never flat
    n.put(mix.inputs[0], n.m("ADD", n.m("MULTIPLY", f.outputs[0], 1.3), 0.03, clamp=True))
    n.put(mix.inputs[1], clear.outputs[0])
    n.put(mix.inputs[2], mirror.outputs[0])
    n.put(out.inputs["Surface"], mix.outputs[0])


def sign(mat, lit):
    p = look.principled(mat)
    if p is None:
        return
    n = N(mat)
    p.inputs["Roughness"].default_value = 0.35
    if lit:
        p.inputs["Emission Strength"].default_value *= SIGN
        mat.cycles.emission_sampling = "NONE"
    elif p.inputs["Base Color"].links:
        src = p.inputs["Base Color"].links[0].from_socket  # rained on: brown at the edges of old damp, runs of dirt, cockled paper
        runs, spots = n.noise(1.0, 4.0, 0.7, n.at(16.0, 16.0, 1.3)), n.noise(5.0, 6.0, 0.75)
        col = n.gain(src, n.m("MULTIPLY", n.ramp(spots, 0.25, 0.75, 0.38, 1.05), n.ramp(runs, 0.46, 0.7, 1.0, 0.35)))
        col = n.mix(n.ramp(n.noise(2.7, 6.0, 0.7), 0.5, 0.66, 0.0, 0.6), col, n.mix(1.0, col, (0.55, 0.42, 0.26), "MULTIPLY"))
        look.feed(mat, "Base Color", col)
        look.feed(mat, "Normal", n.bump(n.noise(17.0, 4.0, 0.6), 0.5, 0.008))


def apply(cfg, scene):
    done = []
    for mat in list(bpy.data.materials):
        if not mat.use_nodes or not mat.name.startswith("fk."):
            continue
        name = mat.name[3:]
        if name.startswith("wall."):
            wall(mat, name.split(".")[1])
        elif name.startswith("stone"):
            stone(mat)
        elif name.startswith(("metal", "prop")):
            metal(mat, 0.6 if name.startswith("metal") else 0.15)
        elif name.startswith(("cloth", "leaf")):
            cloth(mat)
        elif name.startswith("print"):
            printed(mat)
        elif name.startswith("wet"):
            wet(mat)
        elif name.startswith("glass"):
            glass(mat)
        elif name.startswith("room"):
            glow(mat, ROOM, 0.22, True, cfg.get("livedIn", 0.0))
        elif name.startswith("lamp"):
            glow(mat, LAMP, 0.0)
        elif name.startswith("neon"):
            neon(mat)
        elif name.startswith(("sign", "paintsign")):
            sign(mat, name.startswith("sign"))
        done.append(mat.name)
    if done:  # panes, sashes and rooms lie behind one another
        scene.cycles.transparent_max_bounces = max(scene.cycles.transparent_max_bounces, 12)
    return {"materials": len(done)} if done else None
