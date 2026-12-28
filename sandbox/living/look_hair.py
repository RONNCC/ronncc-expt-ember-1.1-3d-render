"""Real strands for the people nearest the camera, film only.

Closer than SCALP metres the hair grows from the scalp (look_hair_scalp.py) and this file only chooses the people and lights
the strands. What follows describes the older and cheaper way, along the cards, for anybody farther (EMBER_HAIR_SCALP=0: all).

The browser draws hair as layered cards (tools/assets/people/hair.py). Here every card becomes some tens of strands of a
Blender hair-curves object: they run along the card from root to tip, are spread across it and off it, gather into locks
that close towards the tip (more in the rain), and a few fly away. The cards themselves are taken out of the mesh; the
under-cap stays as the scalp. The Principled Hair BSDF gets its melanin from the colour the person already has.

The people walk by skinning, so the strands are kept as weights of the card's corners and are laid out again for every
frame (numpy, some tens of milliseconds a person). apply() is called from look_people; EMBER_HAIR=0 leaves the cards.
"""
import math
import os

import bpy
import numpy as np
from bpy.app.handlers import persistent
from mathutils import Matrix, Vector

NEAR = float(os.environ.get("EMBER_HAIR_NEAR", 7.5))   # metres: people who come closer than this get strands
BUDGET = int(os.environ.get("EMBER_HAIR_STRANDS", 160000))  # strands in the whole picture
SCALP = float(os.environ.get("EMBER_HAIR_SCALP", 7.5))      # metres: closer than this the hair grows from the scalp (look_hair_scalp.py)
AO = float(os.environ.get("EMBER_HAIR_AO", 0.35))
_heads = []


def get(coll, name, n, k, kind="f4"):
    a = np.empty(n * k, kind)
    coll.foreach_get(name, a)
    return a.reshape(n, k) if k > 1 else a


def strips(me):
    """Cards of a mesh: {rings: (cards, rings, 2) vertex numbers}, left and right corner from root to tip."""
    uvl = me.uv_layers.get("UVMap.001")
    if uvl is None or not len(me.polygons):
        return {}, None
    n, nl = len(me.vertices), len(me.loops)
    vi = get(me.loops, "vertex_index", nl, 1, np.int32)
    uv = np.zeros((n, 2), "f4")
    uv[vi] = get(uvl.data, "uv", nl, 2)
    y = 1 - uv[:, 1]
    card = (y > 0.01) & (y < 1.5)
    ls = get(me.polygons, "loop_start", len(me.polygons), 1, np.int32)
    tri = np.stack([vi[ls], vi[ls + 1], vi[ls + 2]], 1)
    on = card[tri].all(1)
    lab = np.arange(n)
    T = tri[on]
    for _ in range(64):  # label the pieces
        m = lab[T].min(1)
        new = lab.copy()
        for c in range(3):
            np.minimum.at(new, T[:, c], m)
        if (new == lab).all():
            break
        lab = new
    ids = np.nonzero(card)[0]
    ids = ids[np.lexsort((uv[ids, 0], np.round(y[ids] * 200), lab[ids]))]
    out, cuts = {}, np.nonzero(np.diff(lab[ids]))[0] + 1
    for g in np.split(ids, cuts):
        r = len(g) // 2
        if len(g) % 2 or r < 3 or np.abs(y[g[0::2]] - y[g[1::2]]).max() > 0.03:
            continue
        out.setdefault(r, []).append(g.reshape(r, 2))
    taken = np.zeros(n, bool)  # brows are cards of two rings: they stay as they are
    for v in out.values():
        taken[np.concatenate(v).ravel()] = True
    return {r: np.array(v) for r, v in out.items()}, taken[tri].all(1)


def catmull(u, r):
    """(index (.., 4), weight (.., 4), weight of the slope) of a curve through r rings at u in 0 .. r - 1."""
    i = np.clip(np.floor(u).astype(int), 0, r - 2)
    f = u - i
    w = np.stack([-0.5 * f + f * f - 0.5 * f ** 3, 1 - 2.5 * f * f + 1.5 * f ** 3, 0.5 * f + 2 * f * f - 1.5 * f ** 3, -0.5 * f * f + 0.5 * f ** 3], -1)
    ix = i[..., None] + np.arange(-1, 3)
    return np.clip(ix, 0, r - 1), w.astype("f4")


class Head:
    def __init__(self, ob, dist, seed, density, wet):
        self.ob, self.arm = ob, next((m.object for m in ob.modifiers if m.type == "ARMATURE"), None)
        me = ob.data
        if me.users > 1:
            me = ob.data = me.copy()
        self.groups, on = strips(me)
        self.n = 0
        if not self.groups:
            return
        n = len(me.vertices)
        V = get(me.vertices, "co", n, 3)
        col = me.color_attributes[0]
        C = get(col.data, "color", len(col.data), 4)[:, :3]
        if col.domain == "CORNER":
            c = np.zeros((n, 3), "f4")
            c[get(me.loops, "vertex_index", len(me.loops), 1, np.int32)] = C
            C = c
        used = np.unique(np.concatenate([g.ravel() for g in self.groups.values()]))
        self.V, back = V[used], np.zeros(n, int)
        back[used] = np.arange(len(used))
        self.groups = {r: back[g] for r, g in self.groups.items()}
        self.skin(ob, me, used)
        self.make(C[used], np.random.default_rng(seed), dist, density, wet)
        self.drop(me, on)
        self.sink(me)
        self.build(ob.name)

    def skin(self, ob, me, used):
        names = [g.name for g in ob.vertex_groups]
        self.W = np.zeros((len(used), len(names)), "f4")
        for k, v in enumerate(used):
            for g in me.vertices[int(v)].groups:
                self.W[k, g.group] = g.weight
        self.names, s = names, self.W.sum(1, keepdims=True)
        self.W /= np.where(s > 0, s, 1)

    def corners(self, get_eval):
        """Card corners in the world at the frame being drawn."""
        P = np.concatenate([self.V, np.ones((len(self.V), 1), "f4")], 1)
        if self.arm is None:
            return P @ np.array(get_eval(self.ob).matrix_world, "f4").T[:, :3]
        a = get_eval(self.arm)
        M = np.zeros((len(self.names), 4, 4), "f4")
        for i, nm in enumerate(self.names):
            b = a.pose.bones.get(nm)
            M[i] = np.array(a.matrix_world @ b.matrix @ b.bone.matrix_local.inverted() @ (self.arm.matrix_world.inverted() @ self.ob.matrix_world if self.ob.parent != self.arm else self.ob.matrix_local), "f4") if b else np.eye(4)
        return np.einsum("vb,bij,vj->vi", self.W, M, P, optimize=True)[:, :3]

    def make(self, C, rng, dist, density, wet):
        px = 0.0012 * dist  # one pixel of the 1280 wide picture, metres
        self.radius = float(np.clip(0.085 * px, 0.00006, 0.00045))
        self.parts, curl = [], None
        V, mid = self.V, self.V.mean(0)
        for r, g in self.groups.items():
            L, R = V[g[:, :, 0]], V[g[:, :, 1]]
            c = (L + R) / 2
            length = np.linalg.norm(np.diff(c, axis=1), axis=2).sum(1)
            width = np.linalg.norm(R - L, axis=2).mean(1)
            m = max(4, int(round(density * np.sqrt(np.median(width) / 0.015))))
            q, k = len(g), min(2 * r - 1, 13)
            t = np.linspace(0, 1, k)[None, None] * np.ones((q, m, 1))
            end = 1 - np.abs(rng.normal(0, 0.16, (q, m, 1)))
            t = t * np.clip(end, 0.35, 1)
            ix, w = catmull(t * (r - 1), r)
            # across the card: even at the root, gathered into locks towards the tip
            a0 = rng.uniform(-1.35, 1.35, (q, m))
            nl = 5
            home = np.sort(rng.uniform(-1.1, 1.1, (q, nl)), 1)
            which = np.abs(a0[..., None] - home[:, None]).argmin(2)
            to = np.take_along_axis(home, which, 1)
            hold = (0.80 if wet else 0.48) * rng.uniform(0.35, 1.15, (q, m))
            s = t ** (0.75 if wet else 1.1)
            a = a0[..., None] + (to - a0)[..., None] * np.clip(hold[..., None] * s, 0, 0.94)
            wave = rng.normal(0, 1, (q, m, 1)) * np.sin(t * rng.uniform(2, 6, (q, m, 1)) + rng.uniform(0, 6.3, (q, m, 1)))
            a = a + wave * 0.10 * t
            # off the card, metres: a lock is round, so its middle stands out; roots go into the scalp
            lift = rng.normal(0, 0.0013, (q, m))[..., None] * (1 - 0.5 * s) + (rng.uniform(0, 0.003, (q, nl))[np.arange(q)[:, None], which])[..., None] * t
            h = lift - 0.0035 * np.clip(1 - t * 5, 0, 1)
            fly = rng.random((q, m)) < (0.012 if wet else 0.035)
            f = (fly * rng.uniform(0.004, 0.016, (q, m)))[..., None] * t ** 1.6
            h = h + f * rng.uniform(0.1, 1.0, (q, m, 1))
            a = a + f / np.maximum(width, 0.004)[:, None, None] * rng.choice([-1, 1], (q, m, 1)) * 1.4
            rad = self.radius * rng.uniform(0.7, 1.2, (q, m, 1)) * (1 - 0.62 * t ** 2.5) * np.where(fly, 0.6, 1.0)[..., None]
            rad[:, :, -1] *= 0.25
            # every lock its own shade, some browner, some near black; a few grey hairs
            base = C[g].mean((1, 2))[:, None] * np.ones((1, m, 1))
            shade = np.take_along_axis(np.exp(rng.normal(0, 0.38, (q, nl))), which, 1) * np.exp(rng.normal(0, 0.22, (q, 1)))
            warm = np.take_along_axis(rng.uniform(0, 1, (q, nl)), which, 1)[..., None]
            base = base * shade[..., None] * (1 + warm * np.array([0.35, 0.08, -0.12]))
            grey = rng.random((q, m)) < 0.010
            base = np.where(grey[..., None], np.array([0.30, 0.30, 0.31]), base)
            out = (c - mid)
            x, d = R - L, np.gradient(c, axis=1)
            nn = np.cross(d, x)
            sign = np.where((nn * (out + np.array([0, 0.0, 0.0]))).sum((1, 2)) >= 0, 1.0, -1.0)
            depth = np.linalg.norm(out, axis=2).mean(1)
            self.parts.append(dict(g=g, r=r, k=k, ix=ix, w=w, a=a.astype("f4"), h=h.astype("f4"), rad=rad.astype("f4").reshape(-1), col=base.reshape(-1, 3), sign=sign.astype("f4"), side=((a0 - to) * 1.6 + to * 0.55).astype("f4"),
                                   t=t.astype("f4").reshape(-1), rnd=rng.random(q * m).astype("f4"), lock=np.repeat(rng.random((q, nl)), 1).reshape(q, nl)[np.arange(q)[:, None], which].reshape(-1)))
            self.n += q * m

    def sink(self, me, by=0.004):
        """The cap that closes the view between the cards goes down to the scalp: it hid the roots and showed black at the crown."""
        n, nl = len(me.vertices), len(me.loops)
        vi = get(me.loops, "vertex_index", nl, 1, np.int32)
        kind, card = np.zeros(n), np.zeros(n)
        kind[vi] = get(me.uv_layers[0].data, "uv", nl, 2)[:, 0] * 16
        card[vi] = 1 - get(me.uv_layers["UVMap.001"].data, "uv", nl, 2)[:, 1]
        cap = (np.abs(kind - 2) < 0.3) & ~((card > 0.01) & (card < 1.5))
        V, N = get(me.vertices, "co", n, 3), get(me.vertices, "normal", n, 3)
        V[cap] -= N[cap] * by
        me.vertices.foreach_set("co", V.ravel())

    def drop(self, me, on):
        """Take the cards out of the mesh, keeping the shading normals of the rest."""
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.faces[int(i)] for i in np.nonzero(on)[0]], context="FACES")
        bm.to_mesh(me)
        bm.free()

    def build(self, name):
        cu = bpy.data.hair_curves.new("hair_" + name)
        cu.add_curves([p["k"] for p in self.parts for _ in range(p["g"].shape[0] * p["ix"].shape[1])])
        at = cu.attributes
        P = self.parts
        cat = lambda k: np.concatenate([p[k] for p in P])
        ra = at.get("radius") or at.new("radius", "FLOAT", "POINT")
        ra.data.foreach_set("value", cat("rad"))
        at.new("along", "FLOAT", "POINT").data.foreach_set("value", cat("t"))
        at.new("odd", "FLOAT", "CURVE").data.foreach_set("value", cat("rnd"))
        at.new("lock", "FLOAT", "CURVE").data.foreach_set("value", cat("lock").astype("f4"))
        c = cat("col")
        lum = c @ np.array([0.2126, 0.7152, 0.0722])
        # melanin of the Principled Hair BSDF: black hair 0.99 and more, grey 0.1; warm colours carry more of the red kind
        mel = np.interp(np.log10(np.maximum(lum, 1e-3)), np.log10([0.004, 0.012, 0.03, 0.08, 0.2, 0.4]), [0.985, 0.955, 0.93, 0.84, 0.48, 0.10])
        red = np.clip((c[:, 0] / np.maximum(c[:, 2], 1e-4) - 1.5) * 0.06, 0, 0.4)
        at.new("melanin", "FLOAT", "CURVE").data.foreach_set("value", mel.astype("f4"))
        at.new("red", "FLOAT", "CURVE").data.foreach_set("value", red.astype("f4"))
        at.new("tone", "FLOAT_VECTOR", "CURVE").data.foreach_set("vector", c.astype("f4").ravel())
        at.new("out", "FLOAT_VECTOR", "POINT")
        at.new("lie", "FLOAT_VECTOR", "POINT")
        self.cu, self.curves = cu, bpy.data.objects.new("hair_" + name, cu)
        bpy.context.scene.collection.objects.link(self.curves)

    def update(self, get_eval):
        V = self.corners(get_eval)
        mid = V.mean(0, dtype="f8").astype("f4")
        pos, outw, lie = [], [], []
        for p in self.parts:
            L, R = V[p["g"][:, :, 0]], V[p["g"][:, :, 1]]
            c, x = (L + R) / 2, (R - L) / 2
            nn = np.cross(np.gradient(c, axis=1), x) * p["sign"][:, None, None]
            nn /= np.maximum(np.linalg.norm(nn, axis=2, keepdims=True), 1e-9)
            q = np.arange(len(L))[:, None, None, None]
            w = p["w"][..., None]
            C, X, N = ((A[q, p["ix"]] * w).sum(3) for A in (c, x, nn))
            S = C + X * p["a"][..., None] + N * p["h"][..., None]
            pos.append(S.reshape(-1, 3))
            o = S - mid
            # a lock is round: the hairs on its flanks look sideways
            o = o / np.maximum(np.linalg.norm(o, axis=-1, keepdims=True), 1e-6) + N * 0.8 + X / np.maximum(np.linalg.norm(X, axis=-1, keepdims=True), 1e-6) * np.clip(p["side"], -1.3, 1.3)[..., None, None]
            d = np.gradient(S, axis=2)
            lie.append((d / np.maximum(np.linalg.norm(d, axis=-1, keepdims=True), 1e-7)).reshape(-1, 3))
            outw.append((o / np.maximum(np.linalg.norm(o, axis=-1, keepdims=True), 1e-6)).reshape(-1, 3))
        pos = np.concatenate(pos)
        self.curves.hide_render = not np.isfinite(pos).all() or np.ptp(pos, 0).max() < 0.05  # not on stage (scaled away)
        self.cu.position_data.foreach_set("vector", pos.astype("f4").ravel())
        self.cu.attributes["out"].data.foreach_set("vector", np.concatenate(outw).astype("f4").ravel())
        self.cu.attributes["lie"].data.foreach_set("vector", np.concatenate(lie).astype("f4").ravel())
        self.cu.update_tag()


def sky_group(tree):
    """The people's Ember3dHemi group for hair. Its name keeps the prefix, so that look_lights treats it like the others."""
    g = bpy.data.node_groups.get("Ember3dHemi_hair")
    if g is None:
        g = tree.copy()
        g.name = "Ember3dHemi_hair"
    return g


def round_normals():
    """A strand has no side to speak of: light it from the sky by where it sits on the head. look_lights adds its nodes to
    the group after look_people has run, so this looks again at every frame and changes only what is new."""
    g = bpy.data.node_groups.get("Ember3dHemi_hair")
    if g is None:
        return
    todo = [l for n in g.nodes if n.type == "NEW_GEOMETRY" for l in n.outputs["Normal"].links]
    if todo:
        a = g.nodes.get("strand_out") or g.nodes.new("ShaderNodeAttribute")
        a.name = a.attribute_name = "strand_out"
        a.attribute_name = "out"
        for sock in [l.to_socket for l in todo]:
            g.links.new(a.outputs["Vector"], sock)
    # look_lights shuts the sky out of corners by ambient occlusion. Among strands every point is a corner: that made the
    # hair a black cap. Keep only what the umbrella and the shoulders take away.
    for n in [n for n in g.nodes if n.type == "AMBIENT_OCCLUSION"]:
        for l in n.outputs["AO"].links:
            p = l.to_node
            if p.type == "MATH" and p.operation == "POWER" and not p.get("soft"):
                p["soft"] = 1
                p.inputs[1].default_value *= AO


def material(people, wet, scalp=False):
    """Principled Hair BSDF, plus the scene's own sky light (Ember3dHemi), which is an emission and would miss it otherwise."""
    name = "hair_strands" + ("_scalp" if scalp else "") + ("_wet" if wet else "")
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N, link = nt.nodes.new, nt.links.new

    def attr(n):
        a = N("ShaderNodeAttribute")
        a.attribute_name = n
        return a

    def math_(op, a, b, c=None):
        x = N("ShaderNodeMath")
        x.operation = op
        for i, v in enumerate((a, b, c)):
            if v is None:
                continue
            if hasattr(v, "is_output"):
                link(v, x.inputs[i])
            else:
                x.inputs[i].default_value = v
        return x.outputs[0]
    hair = N("ShaderNodeBsdfHairPrincipled")
    hair.model, hair.parametrization = "CHIANG", "MELANIN"
    link(attr("melanin").outputs["Fac"], hair.inputs["Melanin"])
    link(attr("red").outputs["Fac"], hair.inputs["Melanin Redness"])
    if scalp:  # by colour: grey hair is not blond hair. Darker towards the root, where the light does not get in
        hair.parametrization = "COLOR"
        deep = N("ShaderNodeVectorMath")
        deep.operation = "SCALE"
        link(attr("tone").outputs["Vector"], deep.inputs[0])
        link(math_("MULTIPLY_ADD", math_("POWER", attr("along").outputs["Fac"], 0.6), 0.75, 0.30), deep.inputs["Scale"])
        link(deep.outputs[0], hair.inputs["Color"])
    odd, lock, along = attr("odd").outputs["Fac"], attr("lock").outputs["Fac"], attr("along").outputs["Fac"]
    link(odd, hair.inputs["Random"])
    rough = 0.20 if wet else 0.34
    for k, v in (("Roughness", rough), ("Radial Roughness", 0.32 if wet else 0.45), ("Random Color", 0.12), ("Random Roughness", 0.25), ("Coat", 0.35 if wet else 0.05), ("IOR", 1.55), ("Offset", math.radians(2.5))):
        if k in hair.inputs:
            hair.inputs[k].default_value = v
    out = N("ShaderNodeOutputMaterial")
    src = next((n for n in people.node_tree.nodes if n.type == "GROUP" and n.node_tree and n.node_tree.name.startswith("Ember3dHemi")), None) if people else None
    if src is None:
        link(hair.outputs[0], out.inputs[0])
        return m
    g = N("ShaderNodeGroup")
    g.node_tree = sky_group(src.node_tree)
    for i in src.inputs:
        if i.name in g.inputs and not i.is_linked and hasattr(i, "default_value"):
            g.inputs[i.name].default_value = i.default_value
    # locks and single hairs take the sky differently; it does not get down to the roots
    def vec(op, *args, out=0):
        x = N("ShaderNodeVectorMath")
        x.operation = op
        for i, v in enumerate(args):
            sock = x.inputs["Scale"] if op == "SCALE" and i else x.inputs[i]
            if hasattr(v, "is_output"):
                link(v, sock)
            else:
                sock.default_value = v
        return x.outputs[out]
    k = math_("MULTIPLY", math_("MULTIPLY_ADD", odd, 0.8, 0.6), math_("MULTIPLY_ADD", lock, 1.0, 0.5))
    k = math_("MULTIPLY", k, math_("MULTIPLY_ADD", math_("POWER", along, 0.7), 0.60, 0.45))
    crown = None
    if scalp:  # the sky reaches the crown and leaves the nape and the underside in shade
        up = N("ShaderNodeSeparateXYZ")
        link(attr("out").outputs["Vector"], up.inputs[0])
        crown = N("ShaderNodeMapRange")
        crown.interpolation_type = "SMOOTHSTEP"
        link(up.outputs[2], crown.inputs[0])
        for i, v in enumerate((-0.45, 0.75, 0.30, 1.55)):
            crown.inputs[i + 1].default_value = v
        crown = crown.outputs[0]
        k = math_("MULTIPLY", k, crown)
    tone = attr("tone").outputs["Vector"]
    if scalp:  # the sky is blue-green, wet hair under street lamps is not
        tone = vec("MULTIPLY", tone, (1.16, 0.95, 0.86))
    body = vec("SCALE", tone, math_("MULTIPLY", k, 3.2 if scalp else 2.6))
    # the glancing half of the same sky light (Kajiya and Kay): a cool band where the strand lies across the half vector
    geo = N("ShaderNodeNewGeometry")
    sheen = None
    for sky, power, amount in (((0.0, 0.0, 1.0), 26.0 if wet else 14.0, 0.32 if wet else 0.24), ((0.0, 0.0, 1.0), 3.0, 0.036)):
        half = vec("NORMALIZE", vec("ADD", geo.outputs["Incoming"], vec("ADD", sky, vec("SCALE", attr("out").outputs["Vector"], 0.9))))
        th = vec("DOT_PRODUCT", half, attr("lie").outputs["Vector"], out=1)
        th = math_("ADD", th, math_("MULTIPLY_ADD", lock, 0.30, -0.15))  # scales tilt a little differently from lock to lock
        one = math_("POWER", math_("MAXIMUM", math_("SUBTRACT", 1.0, math_("MULTIPLY", th, th)), 0.0), power)
        one = math_("MULTIPLY", math_("MULTIPLY", one, amount), math_("MULTIPLY_ADD", odd, 1.2, 0.4))
        sheen = one if sheen is None else math_("ADD", sheen, one)
    sheen = math_("MULTIPLY", sheen, math_("MULTIPLY_ADD", lock, 1.3, 0.35))
    if crown:
        sheen = math_("MULTIPLY", sheen, crown)
    link(vec("ADD", body, vec("SCALE", (0.92, 0.88, 0.84) if scalp else (0.66, 0.92, 1.12), sheen)), g.inputs["Base Color"])
    if "Metallic" in g.inputs:
        g.inputs["Metallic"].default_value = 0
    add = N("ShaderNodeAddShader")
    link(hair.outputs[0], add.inputs[0])
    link(g.outputs[0], add.inputs[1])
    link(add.outputs[0], out.inputs[0])
    return m


def seen(cam, scene, p):
    """Distance to a point if it is in the picture or close to its edge, else None."""
    q = cam.matrix_world.inverted() @ Vector(p)
    if q.z > -0.2:
        return None
    a = math.tan(cam.data.angle_x / 2) if cam.data.sensor_fit != "VERTICAL" else math.tan(cam.data.angle_y / 2) * scene.render.resolution_x / scene.render.resolution_y
    return -q.z if abs(q.x) < -q.z * a + 0.4 and abs(q.y) < -q.z * a + 0.4 else None


def choose(scene, frames):
    """{object: nearest distance} of the people whose head comes close to the camera in this shot."""
    dg = bpy.context.evaluated_depsgraph_get()
    obs = [o for o in bpy.data.objects if o.type == "MESH" and any(m and m.name.split(".")[0] == "people" for m in o.data.materials) and len(o.data.uv_layers) > 1]
    best, now = {}, scene.frame_current
    for f in frames:
        scene.frame_set(f)
        dg = bpy.context.evaluated_depsgraph_get()
        cam = scene.camera.evaluated_get(dg)
        for o in obs:
            e = o.evaluated_get(dg)
            arm = next((m.object for m in o.modifiers if m.type == "ARMATURE"), None)
            if abs(e.matrix_world.determinant()) < 1e-6 or arm and abs(arm.evaluated_get(dg).matrix_world.determinant()) < 1e-6:
                continue
            b = arm and next((b for b in arm.evaluated_get(dg).pose.bones if b.name.endswith("_head") or b.name.endswith("_head_mesh")), None)
            d = seen(cam, scene, arm.evaluated_get(dg).matrix_world @ b.head if b else e.matrix_world.translation + Vector((0, 0, 1.6)))
            if d is not None and d < best.get(o, NEAR):
                best[o] = d
    scene.frame_set(now)
    return best


@persistent
def _on_frame(scene, depsgraph=None):
    round_normals()
    ev = (lambda o: o.evaluated_get(depsgraph)) if depsgraph else (lambda o: o)
    for h in _heads:
        h.update(ev)


def dry(ob):
    """Under an umbrella: people.js marks it with uv1.x = 1 on everything that is not a card."""
    me = ob.data
    L = me.uv_layers.get("UVMap.001")
    uv = get(L.data, "uv", len(me.loops), 2)
    body = uv[:, 1] > 0.99
    return bool(body.any() and np.median(uv[body, 0]) > 0.5)


def apply(scene, frames, people=None):
    if os.environ.get("EMBER_HAIR") == "0":
        return None
    _heads.clear()
    near = choose(scene, frames)
    if not near:
        return None
    mats, rep = {}, {}
    share = min(1.0, 5.0 / len(near))
    many = {o: float(np.clip(58000 / max(d, 1.0), 9000, 46000)) for o, d in near.items() if d < SCALP}
    fit = min(1.0, 0.95 * BUDGET / max(sum(many.values()), 1))  # everybody near gets hair of the same kind: thinner, not nobody
    for i, (ob, d) in enumerate(sorted(near.items(), key=lambda x: x[1])):
        wet = not dry(ob)
        if d < SCALP:
            import look_hair_scalp
            h = look_hair_scalp.Head(ob, d, 11 + i, int(many[ob] * fit), wet)
        else:
            dens = float(np.clip(190 / max(d, 1.0) ** 0.75, 30, 130)) * max(share, 0.4)
            h = Head(ob, d, 11 + i, dens, wet)
        if not h.n:
            continue
        key = (wet, d < SCALP)
        if key not in mats:
            mats[key] = material(people, *key)
        h.cu.materials.append(mats[key])
        _heads.append(h)
        rep[ob.name] = [round(d, 1), h.n, "wet" if wet else "dry"]
        if sum(x.n for x in _heads) > BUDGET:
            break
    if _heads:
        scene.cycles_curves.shape = "RIBBONS"
        scene.cycles_curves.subdivisions = 2
        bpy.app.handlers.frame_change_post.append(_on_frame)
        _on_frame(scene, bpy.context.evaluated_depsgraph_get())
    return rep
