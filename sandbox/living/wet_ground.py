"""The wet road in Blender: the simulated surface of wet_sim.py mirroring the sources of src/living/actors/wet-ground.js by the
same formula, written as shader nodes. Real lamps mirrored by Cycles were tried: at 8 samples a pixel their
noise is stronger than the grain of the stones, and the denoiser wipes both away.

water_mask(nt) gives the 0..1 mask of deep water alone (wet_road() darkens the ground by it); setup(cfg, rings) puts the mirror
image on the ground materials and returns update(frame, eye, forward, pixel, umbrella) to run before every frame.
"""
import math

import bpy
import numpy as np
import rain
import setup_scene
import wet_sim

WET = {"tile": 16, "px": 1024, "octaves": ((8, 1), (16, 0.75), (32, 0.5), (64, 0.3), (128, 0.18), (256, 0.14), (512, 0.3)),
       "level": 0.505, "edge": 0.018, "paint": 0.02, "patch": (0.44, 0.56, 3.1), "drain": (0.38, 0.66, 2.3), "bare": 0.15, "still": 0.5, "ragged": 2.4, "torn": 0.9, "soft": 0.25, "rest": 0.4,
       "pools": ((14.4, 33.7, 2.4, 1.1, 1.1), (17.6, 28.8, 1.9, 0.42, 2.2), (14.81, 32.13, 0.55, 0.7, 2.6), (14.75, 33.45, 1.2, 0.62, 1.4), (16.3, 26.6, 0.4, 0.22, 2.4), (15, 26.9, 0.45, 0.25, 2.4), (16.35, 27.72, 0.6, 0.3, 3.4), (14.95, 27.5, 0.55, 0.3, 3.4), (14.2, 30.4, 1.7, 1.3, 0.7), (16.5, 34, 1, 0.3, 3.4), (14.1, 34.48, 0.62, 0.4, 2), (17.5, 28.8, 1.3, 0.5, 3.4), (15.9, 33.9, 0.75, 0.3, 3), (15.15, 28.3, 0.6, 0.3, 3.2)), "crisp": (0.16, 0.1), "wind": ((0.09, 0.9, 0.3), (0.034, 0.9, 0.75)), "gust": 0.18, "warp": 8.0, "calm": (7.0, 13.0, 0.4, 0.005),
       "steep": 1.0, "grain": 0.9, "sharp": 0.3, "fine": 0.0006, "discs": 8}
LAYER2 = 0.8, 0.6, 0.83
RAISE = {"asphalt": 0.0, "zebra": WET["paint"], "sidewalk": 0.05, "plaza": 0.05, "asphalt.patch": 0.0, "gutter": 0.0, "paint": WET["paint"], "paintYellow": WET["paint"]}
SHEET = {"at": (14.8, 31.0, 5.2, 6.4), "level": 0.51, "edge": 0.02, "calm": 0.32, "film": 0.3, "sky": (0.026, 0.041, 0.054)}  # standing water between the bars: flat, with a hard outline; what it mirrors of the lit cloud
CLOTH = 1  # W-ish radiance of light coming down through the wet cloth of a coloured umbrella under the crossing's lamps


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


def _levels(kind):
    """The tile of wet_sim.py at texel, 4 texels and 16 texels: a mean of slopes and of their squares at every scale (LEAN)."""
    names, m = ["wet.sim%d.%d" % (kind, k) for k in range(3)], None
    if not all(n in bpy.data.images for n in names) or kind == 0 and not hasattr(_levels, "waves"):
        m, depth, dx = wet_sim.tile(kind)
        if kind == 0:
            _levels.waves = wet_sim.waves(depth, dx)
    out = []
    for k, n in enumerate(names):
        out.append(picture(n, m if m is not None else np.zeros((wet_sim.SIM["px"] >> 2 * k, wet_sim.SIM["px"] >> 2 * k, 3), np.float32)))
        if m is not None:
            m = wet_sim.half(wet_sim.half(m))
    return out


def _surface(kind):
    """wet-ground.js wetSurface(): slope of the water along x and three's z, and the variance of what is finer than the pixel."""
    def build(g):
        g.interface.new_socket("Water", in_out="INPUT", socket_type="NodeSocketFloat")
        for n in ("X", "Z", "Var", "Film", "Sheet"):
            g.interface.new_socket(n, in_out="OUTPUT", socket_type="NodeSocketFloat")
        geo = g.nodes.new("ShaderNodeNewGeometry")
        x, y, _ = split(g, geo.outputs["Position"])
        z, vz = y * -1.0, split(g, geo.outputs["Incoming"])[2].max(0.05)
        water = S(g, g.nodes.new("NodeGroupInput").outputs[0])
        T, imgs = wet_sim.SIM["tile"], _levels(kind)
        foot = S(g, g.nodes.new("ShaderNodeCameraData").outputs["View Distance"]) * value(g, "Pixel", 0.001) / vz * WET["sharp"] / (T / wet_sim.SIM["px"])
        lod = foot.max(1.0).op("LOGARITHM", foot.max(1.0), 2.0) * 0.5
        f1, f2 = lod.op("MINIMUM", lod, 1.0), (lod - 1.0).op("SUBTRACT", lod, 1.0, clamp=True)
        lo, hi, L = WET["patch"]
        n = split(g, sample(g, picture("wet.low", low_places()[..., None]), y / -L + 0.31, x / L + 0.31))[0]
        w = (n - lo).op("DIVIDE", n - lo, hi - lo, clamp=True)
        drop = picture("wet.waves", np.zeros((wet_sim.SIM["wavePx"],) * 2 + (3,), np.float32))

        def layer(px, pz):
            c = None
            for img, f in zip(imgs, (None, f1, f2)):
                a = sample(g, img, px / T, pz / T)
                v = split(g, a)
                c = v if c is None else [p + (q - p) * f for p, q in zip(c, v)]
            r = split(g, sample(g, drop, px / T, pz / T))
            return c + r[:2]
        a = layer(x, z)
        k = LAYER2
        b = layer((k[0] * x + k[1] * z) * k[2] + 0.37, (k[0] * z - k[1] * x) * k[2])
        turn = lambda u, v: [k[0] * u - k[1] * v, k[1] * u + k[0] * v]  # noqa: E731
        b = turn(*b[:2]) + b[2:3] + turn(*b[3:])
        m = [p + (q - p) * w for p, q in zip(a, b)]
        still = 1.0 - (1.0 - WET["still"]) * water  # deep water covers the stones: only the waves are left
        out = g.nodes.new("NodeGroupOutput")
        stones = (m[2] - (m[0] * m[0] + m[1] * m[1])).max(0.0) * still
        lo, hi, L = WET["drain"]  # high places have shed their film, and there the stones stand bare first
        n = split(g, sample(g, picture("wet.low", low_places()[..., None]), y / -L + 0.31, x / L + 0.31))[0] + 0.02 - m[2]
        u = (n - lo).op("DIVIDE", n - lo, hi - lo, clamp=True)
        film = WET["bare"] + (1.0 - WET["bare"]) * (u * u * (3.0 - 2.0 * u)).max(water)
        rag = WET["ragged"] * (split(g, sample(g, picture("wet.low", low_places()[..., None]), x / 1.7, z / 1.7))[0] - 0.5) + WET["torn"] * (split(g, sample(g, picture("wet.low", low_places()[..., None]), x / 0.47 + 0.3, z / 0.47 + 0.7))[0] - 0.5)
        pool = None
        for px, pz, a, b, k in WET["pools"]:
            u, v = (x - px) / a, (z - pz) / b
            q = (1.0 - (u * u + v * v) ** 0.5 + rag) / WET["soft"]
            q = q.max(0.0).op("MINIMUM", q.max(0.0), 1.0)
            q = q * q * (3.0 - 2.0 * q) * k
            pool = q if pool is None else pool.max(q)
        film = (film * WET["rest"]).max(pool)
        wp = pool.op("MINIMUM", pool, 1.0)
        var = stones * (WET["grain"] + (WET["crisp"][1] - WET["grain"]) * wp) + WET["fine"]
        steep = still * (WET["steep"] + (WET["crisp"][0] - WET["steep"]) * wp)
        wx = wz = blur = 0.0
        if WET["gust"]:  # ripples that the wind draws on the pools
            n1, n2 = (split(g, sample(g, picture("wet.low", low_places()[..., None]), x / L + a, z / L + b))[0] - 0.5 for L, a, b in ((1.3, 0.21, 0.4), (1.9, 0.63, 0.7)))
            now, px = value(g, "Now"), foot * (T / wet_sim.SIM["px"] / WET["sharp"])
            for (L, kx, kz), n in zip(WET["wind"], (n1, n2)):
                q = math.hypot(kx, kz)
                u = 2 * math.pi * ((x * (kx / q) + z * (kz / q)) / L + WET["warp"] * n) - 2 * math.pi / L * 0.25 * now
                high, near = WET["gust"] * wp * (n * 5.0 + 0.5).max(0.0), (2.0 - 3.0 / L * px).op("MINIMUM", (2.0 - 3.0 / L * px).max(0.0), 1.0)
                v, blur = u.op("SINE", u) * high * near, high * high * (1.0 - near * near) + blur  # finer than the pixel: only a wider image
                wx, wz = v * (kx / q) + wx, v * (kz / q) + wz
        d, (near, far, calm, dull) = S(g, g.nodes.new("ShaderNodeCameraData").outputs["View Distance"]), WET["calm"]  # close by, the waves would stand out like a relief: a dull sheen instead
        t = (d - near).op("DIVIDE", d - near, far - near, clamp=True)
        c, rest = t * (1.0 - calm) + calm, (1.0 - t) * (1.0 - t)
        sheet = S(g, value(g, "NoSheet", 0.0).sock) if kind else None
        if not kind:
            low = lambda L, a, b: split(g, sample(g, picture("wet.low", low_places()[..., None]), x / L + a, z / L + b))[0] - 0.5  # noqa: E731
            px, pz, a, b = SHEET["at"]
            h = low(2.3, 0.11, 0.57) + 0.35 * low(0.7, 0.4, 0.2) + 0.12 * low(0.21, 0.7, 0.9) + 0.5 - 0.5 * (((x - px) / a) ** 2.0 + ((z - pz) / b) ** 2.0) ** 3.0
            q = (h - SHEET["level"]).op("DIVIDE", h - SHEET["level"], SHEET["edge"], clamp=True)
            sheet = q * q * (3.0 - 2.0 * q)
            c = c * (1.0 - (1.0 - SHEET["calm"]) * sheet)
            film = (film + (SHEET["film"] / c - film) * sheet)
            rest = rest * (1.0 - sheet)
        for s, i in zip(((m[0] * steep + m[3] + wx) * c, (m[1] * steep + m[4] + wz) * c, (var + blur) * c + rest * rest * dull, film * c, sheet), out.inputs):
            g.links.new(s.sock, i)
    return build


def _mirror(rings, kind):
    def build(g):
        g.interface.new_socket("Water", in_out="INPUT", socket_type="NodeSocketFloat")
        g.interface.new_socket("Light", in_out="OUTPUT", socket_type="NodeSocketColor")
        g.interface.new_socket("Normal", in_out="OUTPUT", socket_type="NodeSocketVector")
        geo = g.nodes.new("ShaderNodeNewGeometry")
        x, y, z = split(g, geo.outputs["Position"])
        vx, vy, vz = split(g, geo.outputs["Incoming"])
        vz = vz.max(0.05)
        sim = group_node(g, "wet.surface%d" % kind, _surface(kind))
        g.links.new(g.nodes.new("NodeGroupInput").outputs[0], sim.inputs[0])
        sx, sz, s2, film, sheet = [S(g, o) for o in sim.outputs]
        rx, ry, size = value(g, "RingX"), value(g, "RingY"), value(g, "RingSize", 1.0)
        ring = split(g, sample(g, rings, (x - rx) / size, (y - ry) / size, False))
        sx, sy = sx + ring[0], ring[1] - sz
        nrm = g.nodes.new("ShaderNodeVectorMath")
        nrm.operation = "NORMALIZE"
        g.links.new(join(g, sx, sy, 1.0), nrm.inputs[0])
        o = g.nodes.new("NodeGroupOutput")
        g.links.new(nrm.outputs[0], o.inputs[1])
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
        sky = g.nodes.new("ShaderNodeVectorMath")
        sky.operation, sky.inputs[0].default_value = "SCALE", SHEET["sky"]
        g.links.new(sheet.sock, sky.inputs["Scale"])
        total = vm("ADD", total, sky.outputs[0])
        cap = g.nodes.new("ShaderNodeVectorMath")
        cap.operation = "MINIMUM"
        cap.inputs[1].default_value = (4, 4, 4)
        g.links.new(total, cap.inputs[0])
        shown = g.nodes.new("ShaderNodeVectorMath")
        shown.operation = "SCALE"
        g.links.new(cap.outputs[0], shown.inputs[0])
        g.links.new(film.sock, shown.inputs["Scale"])
        g.links.new(shown.outputs[0], o.inputs[0])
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
        kind = int(RAISE.get(mat.name, RAISE.get(base_name(mat), 0)) == WET["paint"])
        m = group_node(nt, "wet.mirror%d" % kind, _mirror(rings, kind))
        nt.links.new(water.sock, m.inputs[0])
        if not own:
            dry = p.inputs["Normal"].links[0].from_socket if p.inputs["Normal"].links else geo.outputs["Normal"]
            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "VECTOR"
            nt.links.new(water.sock, mix.inputs["Factor"])
            nt.links.new(dry, mix.inputs[4])
            nt.links.new(m.outputs["Normal"], mix.inputs[5])
            nt.links.new(mix.outputs[1], p.inputs["Normal"])
            nt.links.new((0.85 - 0.65 * water).sock, p.inputs["Roughness"])
        film = value(nt, "wet.film")
        films.append(film.sock)
        shown = (film * top).sock
        em, add = nt.nodes.new("ShaderNodeEmission"), nt.nodes.new("ShaderNodeAddShader")
        only = nt.nodes.new("ShaderNodeMixShader")  # not an emission strength: where the factor is 0 Cycles skips the branch
        nt.links.new(m.outputs["Light"], em.inputs["Color"])
        nt.links.new(shown, only.inputs[0])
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
    groups, mask = [g for g in bpy.data.node_groups if g.name.startswith(("wet.mirror", "wet.surface"))], bpy.data.node_groups.get("wet.mask")
    drop, drops = bpy.data.images.get("wet.waves"), getattr(_levels, "waves", None)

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
        if not groups or not len(discs):
            return done

        def put(name, v):
            for n in [g.nodes[name] for g in groups if name in g.nodes]:
                if isinstance(v, (int, float)):
                    n.outputs[0].default_value = v
                else:
                    for s, x in zip(n.inputs, v):
                        s.default_value = x
        w = drops[int(t * wet_sim.SIM["fps"] + 1e-3) % len(drops)]
        drop.pixels.foreach_set(np.concatenate([w, np.ones_like(w)], -1).ravel())
        drop.update()
        put("Pixel", pix)
        put("Now", float(t))
        if mask:
            mask.nodes["Wetness"].outputs[0].default_value = wet
        for f in films:
            f.default_value = wet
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
