"""Standing water on the road in Blender: the same places, ripples, sources and formula as src/living/actors/wet-ground.js,
written as shader nodes, so four samples a pixel show the mirrored signs without noise.

water_mask(nt) gives the 0..1 mask alone (wet_road() darkens the ground by it); setup(cfg, rings) puts the mirror image on
the ground materials and returns update(frame, eye, forward, pixel, umbrella) to run before every frame.
"""
import math

import bpy
import numpy as np
import rain
import setup_scene

WET = {"tile": 16, "px": 1024, "octaves": ((8, 1), (16, 0.75), (32, 0.5), (64, 0.3), (128, 0.18), (256, 0.14), (512, 0.3)),
       "level": 0.505, "edge": 0.018, "paint": 0.02, "rippleTile": 0.4, "ripplePx": 256, "waves": 28, "slope": (0.09, 0.02), "fine": (0.014, 0.002),
       "drift": (0.11, 0.17), "discs": 8, "gloss": (0.45, 0.56, 2.3), "film": 0.6}
C2, S2, K2 = 0.8, 0.6, 0.2
RAISE = {"asphalt": 0.0, "zebra": WET["paint"], "sidewalk": 0.05, "plaza": 0.05, "asphalt.patch": 0.0, "gutter": 0.0, "paint": WET["paint"], "paintYellow": WET["paint"]}
CLOTH = 5.0  # W-ish radiance of light coming down through the wet cloth of a coloured umbrella under the crossing's lamps


def base_name(mat):
    return mat.name.split(".")[0].split("_c")[0]


def low_places():
    from rain_splash import hash_cell
    n_px, h = WET["px"], 0
    for o, (n, w) in enumerate(WET["octaves"]):
        i, j = np.meshgrid(np.arange(n), np.arange(n))
        g = hash_cell(i, j, 40 + o, 0) / 4294967296
        u = (np.arange(n_px) + 0.5) / n_px * n
        k = u.astype(int)
        f = u - k
        f = f * f * (3 - 2 * f)
        m = (k + 1) % n
        a, b = f[None], f[:, None]
        h = h + w * ((g[k][:, k] * (1 - a) + g[k][:, m] * a) * (1 - b) + (g[m][:, k] * (1 - a) + g[m][:, m] * a) * b)
    return h / sum(w for _, w in WET["octaves"])


def ripple_slopes():
    from rain_splash import hash_cell
    n = WET["ripplePx"]
    rnd = lambda i, k: float(hash_cell(i, k, 60, 0)) / 4294967296  # noqa: E731
    x, y = np.meshgrid(np.arange(n) + 0.5, np.arange(n) + 0.5)
    s, e = np.zeros((n, n, 2)), 0
    for i in range(WET["waves"]):
        a, ln = rnd(i, 0) * 2 * math.pi, 5 + 17 * rnd(i, 1) ** 1.5
        kx, kz = math.floor(ln * math.cos(a) + 0.5), math.floor(ln * math.sin(a) + 0.5)
        k = math.hypot(kx, kz) or 1
        w = k ** -0.3
        e += w * w / 2
        c = w * np.cos(2 * np.pi * ((kx * x + kz * y) / n + rnd(i, 2)))
        s += c[..., None] * [kx / k, kz / k]
    return s / math.sqrt(e)


def picture(name, a):
    img = bpy.data.images.get(name)
    if img and img.size[0] == a.shape[1]:
        return img
    img = bpy.data.images.new(name, a.shape[1], a.shape[0], float_buffer=True, is_data=True)
    px = np.ones((a.shape[0] * a.shape[1], 4), np.float32)
    px[:, :a.shape[2]] = a.reshape(-1, a.shape[2])
    img.pixels.foreach_set(px.ravel())
    img.pack()  # so that it outlives a saved .blend
    return img


class S:
    """A number in a node tree: arithmetic on it makes Math nodes."""

    def __init__(self, nt, sock):
        self.nt, self.sock = nt, sock

    def op(self, name, *args, clamp=False):
        n = self.nt.nodes.new("ShaderNodeMath")
        n.operation, n.use_clamp = name, clamp
        for i, v in zip(n.inputs, args):
            if isinstance(v, S):
                self.nt.links.new(v.sock, i)
            else:
                i.default_value = v
        return S(self.nt, n.outputs[0])

    def __add__(self, o): return self.op("ADD", self, o)  # noqa: E704
    def __radd__(self, o): return self.op("ADD", o, self)  # noqa: E704
    def __sub__(self, o): return self.op("SUBTRACT", self, o)  # noqa: E704
    def __rsub__(self, o): return self.op("SUBTRACT", o, self)  # noqa: E704
    def __mul__(self, o): return self.op("MULTIPLY", self, o)  # noqa: E704
    __rmul__ = __mul__
    def __truediv__(self, o): return self.op("DIVIDE", self, o)  # noqa: E704
    def __rtruediv__(self, o): return self.op("DIVIDE", o, self)  # noqa: E704
    def __pow__(self, o): return self.op("POWER", self, o)  # noqa: E704
    def max(self, o): return self.op("MAXIMUM", self, o)  # noqa: E704


def split(nt, sock):
    n = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(sock, n.inputs[0])
    return [S(nt, o) for o in n.outputs]


def join(nt, *v):
    n = nt.nodes.new("ShaderNodeCombineXYZ")
    for i, x in zip(n.inputs, v):
        if isinstance(x, S):
            nt.links.new(x.sock, i)
        else:
            i.default_value = x
    return n.outputs[0]


def sample(nt, img, x, y, repeat=True):
    n = nt.nodes.new("ShaderNodeTexImage")
    n.image, n.extension = img, "REPEAT" if repeat else "CLIP"
    nt.links.new(join(nt, x, y, 0.0), n.inputs["Vector"])
    return n.outputs["Color"]


def value(nt, name, v=0.0):
    n = nt.nodes.new("ShaderNodeValue")
    n.name = name
    n.outputs[0].default_value = v
    return S(nt, n.outputs[0])


def group_node(nt, name, build):
    g = bpy.data.node_groups.get(name)
    if g is None:
        g = bpy.data.node_groups.new(name, "ShaderNodeTree")
        build(g)
    n = nt.nodes.new("ShaderNodeGroup")
    n.node_tree = g
    return n


def _mask(g):
    g.interface.new_socket("Raise", in_out="INPUT", socket_type="NodeSocketFloat")
    g.interface.new_socket("Water", in_out="OUTPUT", socket_type="NodeSocketFloat")
    x, y, _ = split(g, g.nodes.new("ShaderNodeNewGeometry").outputs["Position"])
    T = WET["tile"]
    h = split(g, sample(g, picture("wet.low", low_places()[..., None]), x / T, y / -T))[0]
    a = S(g, g.nodes.new("NodeGroupInput").outputs[0]) + WET["level"] + 0.3 * (1.0 - value(g, "Wetness", 1.0))
    u = (h - a + WET["edge"]).op("DIVIDE", h - a + WET["edge"], 2 * WET["edge"], clamp=True)
    g.links.new((u * u * (3.0 - 2.0 * u)).sock, g.nodes.new("NodeGroupOutput").inputs[0])


def water_mask(nt, mat):
    n = group_node(nt, "wet.mask", _mask)
    n.inputs[0].default_value = RAISE.get(base_name(mat), 0.0)
    return n.outputs[0]


def _gloss(g):
    """wet-ground.js gloss()"""
    g.interface.new_socket("Share", in_out="OUTPUT", socket_type="NodeSocketFloat")
    x, y, _ = split(g, g.nodes.new("ShaderNodeNewGeometry").outputs["Position"])
    lo, hi, T = WET["gloss"]
    h = split(g, sample(g, picture("wet.low", low_places()[..., None]), y / -T + 0.31, x / T + 0.31))[0]
    u = (h - lo).op("DIVIDE", h - lo, hi - lo, clamp=True)
    g.links.new((u * u * (3.0 - 2.0 * u)).sock, g.nodes.new("NodeGroupOutput").inputs[0])


def _mirror(rings):
    def build(g):
        g.interface.new_socket("Light", in_out="OUTPUT", socket_type="NodeSocketColor")
        g.interface.new_socket("Normal", in_out="OUTPUT", socket_type="NodeSocketVector")
        geo = g.nodes.new("ShaderNodeNewGeometry")
        x, y, z = split(g, geo.outputs["Position"])
        vx, vy, vz = split(g, geo.outputs["Incoming"])
        vz = vz.max(0.05)
        t, zz = value(g, "Time"), y * -1.0
        tile, img, T = WET["drift"], picture("wet.ripples", ripple_slopes()), WET["rippleTile"]
        a = split(g, sample(g, img, (x - t * tile[0]) / T, (zz - t * tile[1]) / T))
        qx, qz = C2 * x + S2 * zz, C2 * zz - S2 * x
        b = split(g, sample(g, img, (qx * K2 - t * tile[1]) / T, (qz * K2 - t * tile[0]) / T))
        cam, (ka, kb) = g.nodes.new("ShaderNodeCameraData"), WET["slope"]
        foot = S(g, cam.outputs["View Distance"]) * value(g, "Pixel", 0.001) / vz / 0.022
        am, bm = 1.0 / (1.0 + foot * foot), 1.0 / (1.0 + K2 * K2 * foot * foot)
        sx, sz = ka * am * a[0] + kb * bm * (C2 * b[0] - S2 * b[1]), ka * am * a[1] + kb * bm * (S2 * b[0] + C2 * b[1])
        gloss = S(g, group_node(g, "wet.gloss", _gloss).outputs[0])
        s2 = WET["fine"][0] + (WET["fine"][1] - WET["fine"][0]) * gloss + ka * ka * (1.0 - am * am) + kb * kb * (1.0 - bm * bm)
        rx, ry, size = value(g, "RingX"), value(g, "RingY"), value(g, "RingSize", 1.0)
        ring = split(g, sample(g, rings, (x - rx) / size, (y - ry) / size, False))
        sx, sy = sx + ring[0], ring[1] - sz
        total = None
        for i in range(WET["discs"] + 1):  # the last is the light that falls through the leading umbrella
            def vec(name):
                n = g.nodes.new("ShaderNodeCombineXYZ")
                n.name = name + str(i)
                return n.outputs[0]

            def vm(op, *args):
                n = g.nodes.new("ShaderNodeVectorMath")
                n.operation = op
                for s, v in zip((n.inputs[0], n.inputs["Scale"] if op == "SCALE" else n.inputs[1]), args):
                    g.links.new(v.sock if isinstance(v, S) else v, s)
                return n.outputs["Value"] if op == "DOT_PRODUCT" else n.outputs[0]
            to = vm("SUBTRACT", vec("Disc"), geo.outputs["Position"])
            d2 = S(g, vm("DOT_PRODUCT", to, to)).max(0.01)
            d = d2 ** 0.5
            L = vm("SCALE", to, 1.0 / d)
            H = vm("ADD", L, geo.outputs["Incoming"])
            hx, hy, hz = split(g, H)
            hz = hz.max(0.02)
            hl = S(g, vm("DOT_PRODUCT", H, H)) ** 0.5
            r = value(g, "Size%d" % i, 1.0) / (d * hz)
            w = s2 + 0.5 * r * r
            ex, ey = hx / hz - sx, hy / hz - sy
            bar, (lx, ly, _) = [value(g, "Bar%s%d" % (c, i)) for c in "XY"], split(g, L)
            along, dh = lx * bar[0] + ly * bar[1], d * hz
            tx, ty = (bar[0] - lx * along) / dh, (bar[1] - ly * along) / dh
            t2 = tx * tx + ty * ty + 1e-9
            u = ((ex * tx + ey * ty) / t2).max(-1.0).op("MINIMUM", ((ex * tx + ey * ty) / t2).max(-1.0), 1.0)
            ex, ey = ex - tx * u, ey - ty * u  # nearest point of the bar
            F = 0.02 + 0.98 * (1.0 - S(g, vm("DOT_PRODUCT", geo.outputs["Incoming"], H)) / hl).max(0.0) ** 5.0
            c = hz / hl
            c = c * c
            lobe = w.op("EXPONENT", (ex * ex + ey * ey) / w * -1.0)
            face = (0.0 - S(g, vm("DOT_PRODUCT", vec("Face"), L))).max(0.0)
            out = vm("SCALE", vec("Glow"), face / d2 * F * lobe / ((4 * math.pi * w + 8 * math.sqrt(math.pi) * (w * t2) ** 0.5) * c * c * vz))
            total = out if total is None else vm("ADD", total, out)
        o = g.nodes.new("NodeGroupOutput")
        cap = g.nodes.new("ShaderNodeVectorMath")
        cap.operation = "MINIMUM"
        cap.inputs[1].default_value = (4, 4, 4)
        g.links.new(total, cap.inputs[0])
        shown = g.nodes.new("ShaderNodeVectorMath")
        shown.operation = "SCALE"
        g.links.new(cap.outputs[0], shown.inputs[0])
        g.links.new((0.25 + 0.75 * gloss).sock, shown.inputs["Scale"])
        g.links.new(shown.outputs[0], o.inputs[0])
        nrm = g.nodes.new("ShaderNodeVectorMath")
        nrm.operation = "NORMALIZE"
        g.links.new(join(g, sx, sy, 1.0), nrm.inputs[0])
        g.links.new(nrm.outputs[0], o.inputs[1])
    return build


def setup(cfg, rings):
    discs = np.array(((cfg.get("rain") or {}).get("wet") or {}).get("discs") or []).reshape(-1, 12)
    done, films = 0, []
    for mat in bpy.data.materials:
        if (base_name(mat) not in RAISE and mat.name not in RAISE) or not mat.use_nodes:
            continue
        nt = mat.node_tree
        p = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
        out, lk = setup_scene.surface_link(mat)
        if not p or not lk:
            continue
        geo = nt.nodes.new("ShaderNodeNewGeometry")
        flat = split(nt, geo.outputs["Normal"])[2]
        own = nt.nodes.get("wet.water")  # the surface has its own puddles (look_surfaces.py): only their mirror image is missing
        top = flat.op("GREATER_THAN", flat, 0.9) * (1.0 - S(nt, geo.outputs["Backfacing"]))
        water = S(nt, own.outputs[0] if own else water_mask(nt, mat)) * top
        m = group_node(nt, "wet.mirror", _mirror(rings))
        if not own:
            dry = p.inputs["Normal"].links[0].from_socket if p.inputs["Normal"].links else geo.outputs["Normal"]
            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "VECTOR"
            nt.links.new(water.sock, mix.inputs["Factor"])
            nt.links.new(dry, mix.inputs[4])
            nt.links.new(m.outputs["Normal"], mix.inputs[5])
            nt.links.new(mix.outputs[1], p.inputs["Normal"])
            nt.links.new((0.85 - 0.65 * water).sock, p.inputs["Roughness"])
        em, add = nt.nodes.new("ShaderNodeEmission"), nt.nodes.new("ShaderNodeAddShader")
        only = nt.nodes.new("ShaderNodeMixShader")  # not an emission strength: where the factor is 0 Cycles skips the branch
        nt.links.new(m.outputs["Light"], em.inputs["Color"])
        film = value(nt, "wet.film")
        films.append(film.sock)
        nt.links.new(water.max(film * top).sock, only.inputs[0])
        nt.links.new(em.outputs[0], only.inputs[2])
        nt.links.new(lk.from_socket, add.inputs[0])
        nt.links.new(only.outputs[0], add.inputs[1])
        nt.links.new(add.outputs[0], out.inputs["Surface"])
        done += 1
    act = bpy.context.scene.camera.animation_data
    top = max((k.co[1] for c in (act.action.fcurves if act and act.action else ()) if c.data_path == "location" and c.array_index == 2
               for k in c.keyframe_points), default=bpy.context.scene.camera.location.z)
    for o in bpy.data.objects:  # these are mirrored in closed form: a glossy ray that hits one by chance is confetti
        if o.type == "MESH" and any(s.material and s.material.name.startswith("overhead.") for s in o.material_slots):
            o.visible_glossy = o.visible_diffuse = False
            # a camera that rises over it (the crossing ends 28 m up) would look down on the black back of the mast arm
            o.visible_camera = o.matrix_world.translation.z > top
    g, mask = bpy.data.node_groups.get("wet.mirror"), bpy.data.node_groups.get("wet.mask")

    def pick(P, F):
        """pickDiscs() of wet-ground.js."""
        if P[1] < 0.1:
            return []
        q = discs[:, :3] - P
        g = q * (P[1] / (P[1] + discs[:, 1]))[:, None]
        g[:, 1] = -P[1]
        a = np.linalg.norm(g, axis=1)
        u = g / a[:, None]
        face, ahead = -(discs[:, 3:6] * u * (1, -1, 1)).sum(1), np.clip(2 * (u * F).sum(1), 0, 1)
        w = ahead * np.maximum(0, face) * discs[:, 7:10].sum(1) / ((a * (1 + discs[:, 1] / P[1])) ** 2 + 1) * (0.02 + 0.98 * (1 + u[:, 1]) ** 5)
        n = WET["discs"]
        o = np.argsort(-w, kind="stable")[:n + 1]
        last = w[o[n]] if len(o) > n else 0
        return [(discs[i], min(1, 3 * (1 - last / w[i]))) for i in o[:n] if w[i] > 0]

    def update(t, wet, P, F, pix, umbrella=None, ring=None):
        if not g or not len(discs):
            return done
        N = g.nodes

        def put(name, v):
            if isinstance(v, (int, float)):
                N[name].outputs[0].default_value = v
            else:
                for s, x in zip(N[name].inputs, v):
                    s.default_value = x
        put("Time", t)
        put("Pixel", pix)
        mask.nodes["Wetness"].outputs[0].default_value = wet
        for f in films:
            f.default_value = WET["film"] * wet
        for name, v in zip(("RingX", "RingY", "RingSize"), ring or (0.0, 0.0, -1e6)):
            put(name, float(v))
        top = pick(P, F)
        for i in range(WET["discs"] + 1):
            d, k = top[i] if i < len(top) else (np.array([0, 1e3, 0, 0, -1, 0, 1, 0, 0, 0, 0, 0.0]), 0)
            if i == WET["discs"] and umbrella:
                d, k = np.array([*umbrella[0], 0, -1, 0, 0.5, *umbrella[1], 0, 0]), CLOTH * 0.8
            put("Disc%d" % i, rain.blender_xyz(d[:3]))
            put("Face%d" % i, rain.blender_xyz(d[3:6]))
            put("Size%d" % i, float(d[6]))
            put("Glow%d" % i, d[7:10] * k)
            put("BarX%d" % i, float(d[10]))
            put("BarY%d" % i, float(-d[11]))
        return done
    return update
