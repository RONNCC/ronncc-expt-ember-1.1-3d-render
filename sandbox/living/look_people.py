"""Film materials for the crowd (src/living/actors/people.js, assets/people.glb).

All people share the material 'people'; the surface kind sits in UV.x * 16 (tools/assets/people/build_people.py KIND):
0 skin 1 eye 2 hair 3 cloth 4 knit 5 denim 6 shiny 7 leather 8 sole 9 metal 10 quilt 11 lining 12 tights.
Relief uses Generated coordinates (the undeformed figure), so it stays put on a walking body, and the finest of it fades out
with distance, which keeps the picture clean at 4 samples.
"""
import bpy
import numpy as np
import look
import look_hair
import look_open

# kind: roughness, specular, subsurface | wrinkles, weave, strands | sheen, coat, wetness
KINDS = [
    ((0.54, 0.34, 0.10), (0.00, 0.22, 0.0), (0.14, 0.03, 0.0)),   # skin
    ((0.06, 0.60, 0.00), (0.00, 0.00, 0.0), (0.00, 0.90, 0.0)),   # eye
    ((0.48, 0.16, 0.00), (0.00, 0.00, 1.0), (0.00, 0.00, 0.0)),   # hair
    ((0.90, 0.22, 0.00), (0.26, 0.45, 0.0), (0.15, 0.00, 0.7)),   # cloth
    ((0.95, 0.15, 0.00), (0.16, 1.00, 0.0), (0.45, 0.00, 0.4)),   # knit
    ((0.90, 0.20, 0.00), (0.30, 1.00, 0.0), (0.12, 0.00, 0.8)),   # denim
    ((0.56, 0.32, 0.00), (0.40, 0.25, 0.0), (0.05, 0.06, 0.6)),   # shiny
    ((0.30, 0.55, 0.00), (0.12, 0.25, 0.0), (0.00, 0.45, 0.2)),   # leather
    ((0.55, 0.40, 0.00), (0.00, 0.10, 0.0), (0.00, 0.10, 0.2)),   # sole
    ((0.30, 0.80, 0.00), (0.00, 0.00, 0.0), (0.00, 0.00, 0.0)),   # metal
    ((0.62, 0.30, 0.00), (0.40, 0.30, 0.0), (0.10, 0.04, 0.6)),   # quilt
    ((0.90, 0.10, 0.00), (0.20, 0.20, 0.0), (0.00, 0.00, 0.0)),   # lining
    ((0.50, 0.40, 0.00), (0.00, 0.25, 0.0), (0.35, 0.00, 0.3)),   # tights
]


class Tree:
    def __init__(self, nt):
        self.nt = nt

    def node(self, kind, inputs=None, **props):
        n = self.nt.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        for k, v in (inputs or {}).items():
            self.put(n.inputs[k], v)
        return n

    def put(self, sock, v):
        if hasattr(v, "is_output"):
            self.nt.links.new(v, sock)
        else:
            sock.default_value = v

    def math(self, op, a, b=0.0, c=None, clamp=False):
        n = self.node("ShaderNodeMath", {0: a, 1: b}, operation=op, use_clamp=clamp)
        if c is not None:
            self.put(n.inputs[2], c)
        return n.outputs[0]

    def table(self, x, col):
        """Constant steps over kind: three numbers per kind."""
        r = self.node("ShaderNodeValToRGB", {0: x})
        cr = r.color_ramp
        cr.interpolation = "CONSTANT"
        while len(cr.elements) < len(KINDS):
            cr.elements.new(1.0)
        for i, k in enumerate(KINDS):
            cr.elements[i].position = max(0.0, (i - 0.5) / 16)
        for i, k in enumerate(KINDS):
            cr.elements[i].color = (*k[col], 1)
        s = self.node("ShaderNodeSeparateColor", {0: r.outputs[0]})
        return s.outputs[0], s.outputs[1], s.outputs[2]

    def scaled(self, vec, s):
        return self.node("ShaderNodeVectorMath", {0: vec, 1: s}, operation="MULTIPLY").outputs[0]

    def noise(self, vec, scale, detail=2.0, rough=0.5, dist=0.0):
        return self.node("ShaderNodeTexNoise", {"Vector": vec, "Scale": scale, "Detail": detail, "Roughness": rough, "Distortion": dist}).outputs[0]

    def ramp(self, x, a, b, lo=0.0, hi=1.0):
        return self.node("ShaderNodeMapRange", {0: x, 1: a, 2: b, 3: lo, 4: hi}, interpolation_type="SMOOTHSTEP").outputs[0]

    def tone(self, col, fac, mul):
        """col, or col * mul where fac is 1."""
        return self.node("ShaderNodeMix", {0: fac, 6: col, 7: mul}, data_type="RGBA", blend_type="MULTIPLY").outputs[2]


def people(mat):
    p = look.principled(mat)
    if not p or mat.get("look_people"):
        return False
    mat["look_people"] = 1
    t = Tree(mat.node_tree)
    base = p.inputs["Base Color"].links[0].from_socket if p.inputs["Base Color"].links else tuple(p.inputs["Base Color"].default_value)
    uv = t.node("ShaderNodeSeparateXYZ", {0: t.node("ShaderNodeUVMap").outputs[0]}).outputs[0]
    rough, spec, sss = t.table(uv, 0)
    wrinkle, weave, strand = t.table(uv, 1)
    sheen, coat, wetc = t.table(uv, 2)
    co = t.node("ShaderNodeTexCoord").outputs["Generated"]
    at = t.scaled(co, (1.55, 0.42, 1.68))  # about metres on the figure
    xyz = t.node("ShaderNodeSeparateXYZ", {0: at})
    geo = t.node("ShaderNodeNewGeometry")
    up = t.node("ShaderNodeSeparateXYZ", {0: geo.outputs["Normal"]}).outputs[2]
    dist = t.node("ShaderNodeCameraData").outputs["View Distance"]
    close = t.ramp(dist, 2.5, 9.0, 1.0, 0.0)

    # ---- hair cards: strands cut out of each card, thin at the hairline and at the tips (second uv, see hair.py)
    su = t.node("ShaderNodeSeparateXYZ", {0: t.node("ShaderNodeUVMap", uv_map="UVMap.001").outputs[0]})
    sx, sy = su.outputs[0], t.math("SUBTRACT", 1.0, su.outputs[1])  # Blender's glTF import turns v upside down
    lay = t.node("ShaderNodeCombineXYZ", {0: t.math("MULTIPLY", sx, 150.0), 1: t.math("ADD", t.math("MULTIPLY", sy, 1.3), t.math("MULTIPLY", t.math("FLOOR", t.math("MULTIPLY", sx, 8.0)), 7.3))})
    st = t.ramp(t.node("ShaderNodeTexNoise", {"Vector": lay.outputs[0], "Scale": 1.0, "Detail": 1.0, "Roughness": 0.6}, noise_dimensions="2D").outputs[0], 0.26, 0.74)
    e = t.math("ABSOLUTE", t.math("SUBTRACT", t.math("MULTIPLY", t.math("FRACT", t.math("MULTIPLY", sx, 8.0)), 2.0), 1.0))
    thr = t.math("ADD", t.math("ADD", 0.10, t.math("MULTIPLY", t.math("POWER", sy, 2.2), 0.78)),
                 t.math("ADD", t.math("MULTIPLY", t.math("POWER", e, 3.0), 0.45), t.ramp(sy, 0.02, 0.14, 0.35, 0.0)))
    is_card = t.math("MULTIPLY", t.math("GREATER_THAN", sy, 0.01), t.math("LESS_THAN", sy, 0.9999))  # a mesh without that uv reads 0, so 1 here
    gap = t.math("MULTIPLY", is_card, t.math("LESS_THAN", st, thr))
    out = next(n for n in mat.node_tree.nodes if n.type == "OUTPUT_MATERIAL" and n.is_active_output)
    if out.inputs[0].links:
        solid = out.inputs[0].links[0].from_socket
        cut = t.node("ShaderNodeMixShader", {0: gap, 1: solid, 2: t.node("ShaderNodeBsdfTransparent").outputs[0]})
        mat.node_tree.links.new(cut.outputs[0], out.inputs[0])

    # ---- relief
    wr = t.noise(t.scaled(at, (1.0, 1.0, 0.45)), 8.5, 1.5, 0.45, 0.5)
    ridge = t.math("SMOOTH_MIN", t.math("ABSOLUTE", t.math("SUBTRACT", wr, 0.5)), 0.10, 0.06)  # creases between soft swells
    small = t.noise(t.scaled(at, (1.0, 1.0, 0.7)), 26.0, 1.0)
    h1 = t.math("MULTIPLY", t.math("ADD", t.math("MULTIPLY", ridge, 0.085), t.math("MULTIPLY", small, 0.0045)), wrinkle)
    # quilting: diamonds of about 6 cm, sewn by hand-guided machine (not quite straight), the wadding puffed between the seams
    qa = t.node("ShaderNodeSeparateXYZ", {0: t.node("ShaderNodeAttribute", attribute_name="quilt").outputs["Vector"]})  # see quilt_ways
    per = 3.14159265 / 58.0  # a whole number of diamonds round the trunk (18) and round a sleeve (8)
    round_ = t.math("MULTIPLY", t.math("ARCTAN2", qa.outputs[0], qa.outputs[1]), t.math("MULTIPLY", t.math("ADD", 8.0, t.math("MULTIPLY", t.math("GREATER_THAN", qa.outputs[2], 0.5), 10.0)), per / 6.2831853))
    off = t.math("MULTIPLY", t.math("SUBTRACT", t.noise(at, 11.0, 2.0), 0.5), 0.016)
    q1 = t.math("ABSOLUTE", t.math("SINE", t.math("MULTIPLY", t.math("ADD", t.math("ADD", round_, t.math("MULTIPLY", xyz.outputs[2], 0.72)), off), 58.0)))
    q2 = t.math("ABSOLUTE", t.math("SINE", t.math("MULTIPLY", t.math("ADD", t.math("SUBTRACT", round_, t.math("MULTIPLY", xyz.outputs[2], 0.72)), off), 58.0)))
    seam = t.math("SMOOTH_MIN", q1, q2, 0.25)
    is_quilt = t.math("COMPARE", uv, 10 / 16, 0.02)
    pucker = t.math("MULTIPLY", t.math("SUBTRACT", t.noise(at, 70.0, 2.0), 0.5), t.ramp(seam, 0.0, 0.6, 0.0032, 0.0008))
    quilt = t.math("MULTIPLY", is_quilt, t.math("ADD", t.math("MULTIPLY", t.math("POWER", t.math("MAXIMUM", seam, 0.0), 0.55), 0.0065), pucker))
    h1 = t.math("ADD", h1, quilt)
    knit = t.math("MULTIPLY", t.math("COMPARE", uv, 4 / 16, 0.02), t.math("SINE", t.math("MULTIPLY", t.math("ADD", xyz.outputs[0], xyz.outputs[1]), 900.0)))
    # knee socks: the rib runs down the leg, the slack gathers above the shoe
    is_sock = t.math("MULTIPLY", t.math("COMPARE", uv, 4 / 16, 0.02), t.math("LESS_THAN", xyz.outputs[2], 0.40))
    rib = t.math("SINE", t.math("MULTIPLY", t.math("ADD", xyz.outputs[0], t.math("MULTIPLY", xyz.outputs[1], 0.8)), 1150.0))
    slouch = t.noise(t.scaled(at, (6.0, 6.0, 30.0)), 1.0, 2.0, 0.5, 0.8)
    sock = t.math("ADD", t.math("MULTIPLY", rib, t.math("MULTIPLY", close, 0.0006)), t.math("MULTIPLY", slouch, t.ramp(xyz.outputs[2], 0.08, 0.30, 0.012, 0.003)))
    h1 = t.math("ADD", h1, t.math("MULTIPLY", is_sock, sock))
    fine = t.math("ADD", t.noise(at, 620.0, 1.0), t.math("MULTIPLY", knit, 0.6))
    h2 = t.math("MULTIPLY", t.math("MULTIPLY", fine, weave), t.math("MULTIPLY", close, 0.0011))
    hair = t.noise(t.scaled(at, (1.0, 1.0, 0.09)), 330.0, 2.0, 0.6)
    h3 = t.math("MULTIPLY", t.math("MULTIPLY", hair, strand), t.math("MULTIPLY", t.ramp(dist, 3.0, 14.0, 1.0, 0.25), 0.0052))
    h3 = t.math("ADD", t.math("MULTIPLY", h3, t.math("SUBTRACT", 1.0, is_card)), t.math("MULTIPLY", t.math("MULTIPLY", st, is_card), 0.0012))
    is_skin = t.math("LESS_THAN", uv, 0.5 / 16)
    rained = t.math("MULTIPLY", is_skin, t.math("SUBTRACT", 1.0, sx))  # a bare face in the rain; sx = 1 under an umbrella
    pores = t.math("ADD", t.math("MULTIPLY", t.noise(at, 340.0, 2.0, 0.6), 0.00055), t.math("MULTIPLY", t.noise(at, 95.0, 2.0), 0.0011))
    beads = t.ramp(t.node("ShaderNodeTexVoronoi", {"Vector": at, "Scale": 170.0}).outputs[0], 0.12, 0.40, 1.0, 0.0)
    h4 = t.math("MULTIPLY", t.math("ADD", t.math("MULTIPLY", pores, is_skin), t.math("MULTIPLY", t.math("MULTIPLY", beads, rained), 0.0007)), t.ramp(dist, 2.0, 6.0, 1.0, 0.0))
    height = t.math("ADD", t.math("ADD", t.math("ADD", h1, h2), h3), h4)
    old = p.inputs["Normal"].links[0].from_socket if p.inputs["Normal"].links else None
    bump = t.node("ShaderNodeBump", {"Height": height, "Strength": 0.85, "Distance": 1.0})
    if old:
        t.put(bump.inputs["Normal"], old)
    for n in mat.node_tree.nodes:  # the same relief for the sky light beside the BSDF
        if (n == p or (n.type == "GROUP" and n.node_tree and n.node_tree.name.startswith("Ember3dHemi"))) and "Normal" in n.inputs:
            t.put(n.inputs["Normal"], bump.outputs[0])

    # ---- colour: rain on shoulders, thighs and hems; blood under the skin; hair broken into strands
    drip = t.noise(t.scaled(at, (1.0, 1.0, 0.30)), 9.0, 3.0, 0.6)
    top = t.ramp(t.math("ADD", up, t.math("MULTIPLY", t.math("SUBTRACT", drip, 0.5), 1.5)), 0.05, 0.75)
    top = t.math("MULTIPLY", top, t.math("SUBTRACT", 1.0, t.math("MULTIPLY", t.math("SUBTRACT", 1.0, is_card), t.math("MULTIPLY", sx, 0.6))))  # drier under an umbrella, whose rim drips on the shoulders all the same
    low = t.ramp(t.math("ADD", xyz.outputs[2], t.math("MULTIPLY", t.math("SUBTRACT", drip, 0.5), 0.45)), 0.12, 0.66, 1.0, 0.0)
    wet = t.math("MULTIPLY", t.math("MULTIPLY", t.math("MAXIMUM", top, t.math("MULTIPLY", low, 0.9)), wetc), 1.25, clamp=True)
    is_cloth = t.math("MULTIPLY", t.math("GREATER_THAN", uv, 2.5 / 16), t.math("SUBTRACT", 1.0, t.math("COMPARE", uv, 9 / 16, 0.02)))
    col = t.tone(base, wet, (0.38, 0.40, 0.44, 1))
    # the lower body gets little sky between other people's legs; creases keep what light they catch to themselves
    col = t.tone(col, t.math("MULTIPLY", is_cloth, t.ramp(xyz.outputs[2], 0.25, 1.15, 0.62, 0.0)), (0.42, 0.44, 0.48, 1))
    fold = geo.outputs["Pointiness"]
    col = t.tone(col, t.math("MULTIPLY", is_cloth, t.ramp(fold, 0.50, 0.44)), (0.40, 0.41, 0.44, 1))
    # skin: less orange than the tone it is painted with, blood in some places, sallow and cool in others
    col = t.tone(col, is_skin, (0.81, 0.96, 1.10, 1))
    col = t.tone(col, t.math("MULTIPLY", is_skin, sx), (0.80, 0.74, 0.70, 1))  # under an umbrella a face is the shaded thing in the picture
    col = t.tone(col, t.math("MULTIPLY", is_skin, t.ramp(xyz.outputs[2], 1.28, 1.16)), (0.74, 0.70, 0.68, 1))  # hands are darker than faces, and wet
    col = t.tone(col, t.math("MULTIPLY", is_skin, t.ramp(t.noise(at, 34.0, 3.0), 0.46, 0.74)), (1.02, 0.91, 0.90, 1))
    col = t.tone(col, t.math("MULTIPLY", is_skin, t.ramp(t.noise(at, 19.0, 2.0), 0.52, 0.30)), (0.80, 0.90, 0.98, 1))
    col = t.tone(col, t.math("MULTIPLY", is_skin, t.ramp(t.noise(at, 120.0, 3.0, 0.65), 0.42, 0.70)), (0.89, 0.85, 0.83, 1))  # freckled, uneven
    col = t.tone(col, t.math("MULTIPLY", is_quilt, t.ramp(seam, 0.22, 0.0)), (0.55, 0.55, 0.58, 1))  # thread and dirt in the seams
    col = t.tone(col, t.math("MULTIPLY", strand, t.ramp(hair, 0.62, 0.35)), (0.45, 0.42, 0.40, 1))
    col = t.tone(col, t.math("MULTIPLY", is_card, t.ramp(st, 0.75, 0.25)), (0.50, 0.48, 0.46, 1))
    col = t.tone(col, t.math("MULTIPLY", is_sock, t.ramp(t.math("ADD", xyz.outputs[2], t.math("MULTIPLY", slouch, 0.12)), 0.26, 0.08)), (0.50, 0.50, 0.50, 1))  # splashed
    fibre = t.math("MULTIPLY", weave, t.math("MULTIPLY", close, t.ramp(t.noise(at, 260.0, 2.0), 0.45, 0.65)))
    col = t.tone(col, t.math("MULTIPLY", fibre, t.math("SUBTRACT", 1.0, is_skin)), (0.80, 0.80, 0.80, 1))
    look.feed(mat, "Base Color", col)
    # the sky does not get into sockets, folds and armpits (look_open.py); lamps find their own way there
    hollow = t.node("ShaderNodeAttribute", attribute_name="hollow").outputs["Fac"]
    shut = t.ramp(hollow, 0.10, 0.85, 0.0, 1.0)
    for n in mat.node_tree.nodes:
        if n.type == "GROUP" and n.node_tree and n.node_tree.name.startswith("Ember3dHemi") and "Base Color" in n.inputs:
            t.put(n.inputs["Base Color"], t.tone(col, shut, (0.10, 0.08, 0.08, 1)))
    r = t.math("SUBTRACT", rough, t.math("MULTIPLY", wet, 0.46))
    r = t.math("ADD", r, t.math("MULTIPLY", t.math("SUBTRACT", t.noise(at, 60.0, 2.0), 0.5), 0.16), clamp=True)
    # oil on brow, nose and cheeks comes and goes; rain makes the whole face shine
    oil = t.math("MULTIPLY", is_skin, t.math("MULTIPLY", t.ramp(t.noise(at, 22.0, 2.0), 0.38, 0.66), t.ramp(xyz.outputs[2], 1.40, 1.50)))
    r = t.math("SUBTRACT", r, t.math("ADD", t.math("MULTIPLY", oil, 0.12), t.math("MULTIPLY", rained, 0.10)), clamp=True)
    shine = t.math("ADD", t.math("MULTIPLY", oil, 0.16), t.math("MULTIPLY", rained, 0.18))
    t.put(p.inputs["Roughness"], r)
    t.put(p.inputs["Specular IOR Level"], spec)
    t.put(p.inputs["Subsurface Weight"], sss)
    p.inputs["Subsurface Radius"].default_value = (1.0, 0.45, 0.28)
    p.inputs["Subsurface Scale"].default_value = 0.012
    t.put(p.inputs["Sheen Weight"], sheen)
    p.inputs["Sheen Roughness"].default_value = 0.45
    p.inputs["Sheen Tint"].default_value = (0.78, 0.92, 1.0, 1)  # what brushes along skin and wool comes from the sky
    t.put(p.inputs["Coat Weight"], t.math("ADD", t.math("ADD", coat, shine), t.math("MULTIPLY", wet, 0.30), clamp=True))
    p.inputs["Coat Roughness"].default_value = 0.28
    for k in ("Emission Strength",):  # the live view's night floor is not wanted in the film
        if not p.inputs[k].links:
            p.inputs[k].default_value = 0.0
    return True


def quilt_ways():
    """Quilted coats: the direction of every vertex round the trunk or its own sleeve, so that the stitching runs round the body.
    Taken from the undeformed figure; the third number is 1 on the trunk and 0 on a sleeve."""
    n = 0
    for me in {o.data for o in bpy.data.objects if o.type == "MESH" and any(m and m.name.split(".")[0] == "people" for m in o.data.materials)}:
        if "quilt" in me.attributes or not me.uv_layers:
            continue
        ob = next(o for o in bpy.data.objects if o.data == me)
        vi, uv, V = np.empty(len(me.loops), np.int32), np.empty(len(me.loops) * 2, "f4"), np.empty(len(me.vertices) * 3, "f4")
        me.loops.foreach_get("vertex_index", vi)
        me.uv_layers[0].data.foreach_get("uv", uv)
        me.vertices.foreach_get("co", V)
        V, on = V.reshape(-1, 3), np.zeros(len(me.vertices), bool)
        on[vi] = np.abs(uv[0::2] * 16 - 10) < 0.3
        if on.sum() < 50:
            continue
        names = [g.name for g in ob.vertex_groups]
        arm = np.zeros((len(V), 2))
        for i in np.nonzero(on)[0]:
            for g in me.vertices[int(i)].groups:
                q = names[g.group]
                for k, side in enumerate("LR"):
                    arm[i, k] += g.weight * any(("%s%s" % (b, side)) in q for b in ("uarm", "farm", "hand"))
        out, trunk = np.zeros_like(V), on & (arm.sum(1) < 0.5)
        up = int(np.argmax(np.ptp(V, 0)))  # the long way of the figure
        for m, one in ((trunk, 1.0), (on & (arm[:, 0] >= 0.5), 0.0), (on & (arm[:, 1] >= 0.5), 0.0)):
            if m.sum() < 8:
                continue
            c = V[m].mean(0)
            ax = np.eye(3)[up] if one else np.linalg.svd(V[m] - c, full_matrices=False)[2][0]
            x = np.cross(ax, np.eye(3)[(up + 1) % 3])
            x /= np.linalg.norm(x)
            d = V[m] - c
            d = np.stack([d @ x, d @ np.cross(ax, x)], 1)
            out[m, :2], out[m, 2] = d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-6), one
        me.attributes.new("quilt", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", out.astype("f4").ravel())
        n += 1
    return n


def umbrella(mat):
    """Wet nylon: thin, tight, and lit through from the other side."""
    p = look.principled(mat)
    if not p or mat.get("look_people"):
        return False
    mat["look_people"] = 1
    t = Tree(mat.node_tree)
    base = p.inputs["Base Color"].links[0].from_socket if p.inputs["Base Color"].links else tuple(p.inputs["Base Color"].default_value)
    at = t.node("ShaderNodeTexCoord").outputs["Object"]
    dist = t.node("ShaderNodeCameraData").outputs["View Distance"]
    ripple = t.noise(t.scaled(at, (1.0, 1.0, 2.0)), 9.0, 2.0, 0.5, 0.6)
    drops = t.ramp(t.node("ShaderNodeTexVoronoi", {"Vector": at, "Scale": 75.0}).outputs[0], 0.10, 0.34, 1.0, 0.0)
    h = t.math("ADD", t.math("MULTIPLY", ripple, 0.010), t.math("MULTIPLY", t.math("MULTIPLY", drops, t.ramp(dist, 2.0, 7.0, 1.0, 0.0)), 0.0012))
    b = t.node("ShaderNodeBump", {"Height": h, "Strength": 0.8, "Distance": 1.0})
    t.put(p.inputs["Normal"], b.outputs[0])
    t.put(p.inputs["Roughness"], t.math("SUBTRACT", 0.56, t.math("MULTIPLY", drops, 0.25)))
    p.inputs["Sheen Weight"].default_value = 0.1
    p.inputs["Coat Weight"].default_value = 0.08
    p.inputs["Coat Roughness"].default_value = 0.25
    # street and shop light soaked up by the thin cloth: it glows a little in its own colour, a saturated one more
    r, g, b_ = p.inputs["Base Color"].default_value[:3]
    red = r > 4 * max(g, b_)
    t.put(p.inputs["Emission Color"], base)
    p.inputs["Emission Strength"].default_value = 0.36 if red else 0.05
    out = p.outputs[0]
    users = [l.to_socket for l in out.links]
    thin = t.node("ShaderNodeBsdfTranslucent", {"Color": base})
    mix = t.node("ShaderNodeMixShader", {0: 0.28, 1: out, 2: thin.outputs[0]})
    for s in users:
        mat.node_tree.links.new(mix.outputs[0], s)
    return True


def apply(cfg, scene):
    rep = dict(people=0, umbrellas=0)
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        if mat.name == "people" or mat.name.startswith("people."):
            rep["people"] += people(mat)
        elif mat.name.startswith("ped_umbrella") and "frame" not in mat.name:
            rep["umbrellas"] += umbrella(mat)
    if rep["people"]:
        rep["quilts"] = quilt_ways()
        # strands instead of cards for whoever comes near (look_hair.py)
        a, b = cfg.get("frame0", scene.frame_current), cfg.get("frame1", scene.frame_current)
        rep["hollows"] = look_open.bake(scene, round((a + b) / 2))
        rep["hair"] = look_hair.apply(scene, sorted({round(a + (b - a) * i / 8) for i in range(9)}), next(m for m in bpy.data.materials if m.name.split(".")[0] == "people"))
    return rep if any(rep.values()) else None
