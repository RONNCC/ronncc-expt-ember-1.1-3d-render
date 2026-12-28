"""Rain landing, in Blender: the impacts of src/living/actors/rain-splash.js (same cells, same hash, same numbers from
cfg["rain"]["splash"]), so a ring or a splash is where the live view has it. Rings bend the normal of the ground itself, so whatever it mirrors
breaks up in them; the glint of the street lamps, which are far dimmer in the scene than in a street, is added on top.
Spray is camera-facing quads lit by the light map of the ground.
"""
import base64
import math
import re

import bpy
import numpy as np
import rain
import setup_scene

GROUND = ("asphalt", "sidewalk", "plaza", "kerb", "zebra", "paint", "trackBed")
G, TEX = 9.81, 2048
U32 = 0xFFFFFFFF


def mix(h):
    h = h.astype(np.uint32)
    h ^= h >> np.uint32(15)
    h *= np.uint32(0x2C1B3C6D)
    h ^= h >> np.uint32(12)
    h *= np.uint32(0x297A2D39)
    return h ^ (h >> np.uint32(15))


def hash_cell(i, j, k, c):
    u = lambda v, m: (np.asarray(v, np.int64) & U32).astype(np.uint32) * np.uint32(m)  # noqa: E731
    return mix(u(i, 0x9E3779B1) ^ u(j, 0x85EBCA77) ^ u(np.asarray(k) + 1, 0xC2B2AE3D) ^ u(c, 0x27D4EB2F))


def impacts(S, i, j, k, t, wet_air):
    """Impact of slot k of the cells (i, j): x, z, age, size, seed, falling (False = the slot rests)."""
    ph = t / S["period"] + hash_cell(i, j, k, 0x7FFF) / 4294967296
    c = np.floor(ph).astype(np.int64)
    h = hash_cell(i, j, k, c)
    g = mix(h + np.uint32(0x6D2B79F5))
    u = (g & 1023) / 1024
    size = 0.6 + 0.6 * u * u if k == 0 else 0.3 + 0.35 * u
    return ((i + (h & 2047) / 2048) * S["cell"], (j + ((h >> 11) & 2047) / 2048) * S["cell"], (ph - c) * S["period"], size,
            (g >> 10) / 4194304, (h >> 22) / 1024 < wet_air)


def ground_map(c):
    """Height the rain lands on at (x, z), -1 where it does not: rain-cover.js groundAt."""
    g = np.frombuffer(base64.b64decode(c["ground"]), np.uint8).reshape(c["nz"], c["nx"])
    h = np.frombuffer(base64.b64decode(c["b64"]), np.uint8).reshape(c["nz"], c["nx"])
    y = np.where((g == 255) | (h > 0), -1.0, g * c["groundStep"])

    def at(x, z):
        i, j = np.floor((x - c["x0"]) / c["cell"]).astype(int), np.floor((z - c["z0"]) / c["cell"]).astype(int)
        inside = (i >= 0) & (j >= 0) & (i < c["nx"]) & (j < c["nz"])
        return np.where(inside, y[np.clip(j, 0, c["nz"] - 1), np.clip(i, 0, c["nx"] - 1)], -1.0)
    return at


def light_map(S):
    m = S["light"]
    L = (np.frombuffer(base64.b64decode(m["b64"]), np.uint8).reshape(m["nz"], m["nx"], 3) / 255.0) ** 2 * m["max"]

    def at(x, z):
        u = np.clip((x - m["x0"]) / m["cell"] - 0.5, 0, m["nx"] - 1.001)
        v = np.clip((z - m["z0"]) / m["cell"] - 0.5, 0, m["nz"] - 1.001)
        i, j = u.astype(int), v.astype(int)
        a, b = (u - i)[:, None], (v - j)[:, None]
        return (L[j, i] * (1 - a) + L[j, i + 1] * a) * (1 - b) + (L[j + 1, i] * (1 - a) + L[j + 1, i + 1] * a) * b
    return at


class Moving:
    """Cars and umbrellas: they keep rain off, and cars light the road ahead. three axes."""

    def __init__(self):
        obs = bpy.data.objects
        self.cars = [o for o in obs if o.name.startswith("traffic.") and o.parent and o.parent.name.startswith("living.traffic")]
        self.tops = [o for o in obs if re.match(r"ped_umbrella_i\d+$", o.name)]
        self.shape = canopy_shape(self.tops[0].data) if self.tops else None

    def update(self, S):
        self.beam = np.array(S["beam"])
        self.car, self.top = [], []
        for o in self.cars:
            m = rain.world(o)
            d = m.to_3x3().col[0]
            tram = "tram" in o.name
            if d.length > 1e-3:
                self.car.append((m.translation.x, -m.translation.y, d.x / d.length, -d.y / d.length, 11 if tram else 4.7, 2.4 if tram else 1.8))
        for o in self.tops:
            m = rain.world(o)
            if abs(m.determinant()) > 1e-6:
                self.top.append((m.translation.x, -m.translation.y))

    def open(self, x, z):
        ok = np.ones(len(x), bool)
        for cx, cz, dx, dz, ln, wd in self.car:
            X, Z = x - cx, z - cz
            ok &= ~((np.abs(X * dx + Z * dz) < ln / 2) & (np.abs(X * dz - Z * dx) < wd / 2))
        for cx, cz in self.top:
            ok &= (x - cx) ** 2 + (z - cz) ** 2 > 0.28
        return ok

    def above(self, p):
        """False inside a car or tram: its roof goes with it."""
        ok = np.ones(len(p), bool)
        for cx, cz, dx, dz, ln, wd in self.car:
            X, Z = p[:, 0] - cx, p[:, 2] - cz
            tram = ln > 8
            ok &= ~((np.abs(X * dx + Z * dz) < ln / 2) & (np.abs(X * dz - Z * dx) < (1.5 if tram else wd / 2)) & (p[:, 1] < (4.4 if tram else 1.5)))
        return ok

    def beams(self, x, z, e):
        for cx, cz, dx, dz, ln, _ in self.car:
            X, Z = x - cx, z - cz
            a, b = X * dx + Z * dz - ln / 2, np.abs(X * dz - Z * dx)
            w = 1 + 0.45 * np.clip(a, 0, 25)
            k = np.where((a > 0) & (a < 25) & (b < w), np.minimum(1, a / 1.2) / (1 + (a / 3.5) ** 2) * np.clip(1 - b / w, 0, 1) ** 1.5 * (1 - a / 25), 0.0)
            e += k[:, None] * self.beam
        return e


# ---------- rings: a slope map of the water film, laid over the ground materials ----------

def ripple_nodes(img, glint):
    """Tilt the normal of the ground materials by the slope map. Returns the nodes that say where it lies."""
    place = []
    for mat in bpy.data.materials:
        if mat.name.split(".")[0].split("_c")[0] not in GROUND or not mat.use_nodes:
            continue
        nt = mat.node_tree
        p = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if not p:
            continue

        def vec(op, a, b=None):
            n = nt.nodes.new("ShaderNodeVectorMath")
            n.operation = op
            for sock, v in zip(n.inputs, (a, b)):
                if v is not None and hasattr(v, "is_output"):
                    nt.links.new(v, sock)
                elif v is not None:
                    sock.default_value = v
            return n
        geo = nt.nodes.new("ShaderNodeNewGeometry")
        off = vec("SUBTRACT", geo.outputs["Position"], (0, 0, 0))
        scl = vec("MULTIPLY", off.outputs[0], (1, 1, 0))
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image, tex.extension, tex.interpolation = img, "CLIP", "Linear"
        nt.links.new(scl.outputs[0], tex.inputs["Vector"])
        up = nt.nodes.new("ShaderNodeSeparateXYZ")
        nt.links.new(geo.outputs["Normal"], up.inputs[0])
        flat = nt.nodes.new("ShaderNodeMath")
        flat.operation = "GREATER_THAN"
        flat.inputs[1].default_value = 0.9
        nt.links.new(up.outputs[2], flat.inputs[0])
        sl = nt.nodes.new("ShaderNodeVectorMath")
        sl.operation = "SCALE"
        nt.links.new(tex.outputs["Color"], sl.inputs[0])
        nt.links.new(flat.outputs[0], sl.inputs["Scale"])
        n0 = p.inputs["Normal"].links[0].from_socket if p.inputs["Normal"].links else geo.outputs["Normal"]
        tilt = vec("MULTIPLY", sl.outputs[0], (1, 1, 0))
        nrm = vec("NORMALIZE", vec("ADD", n0, tilt.outputs[0]).outputs[0])
        nt.links.new(nrm.outputs[0], p.inputs["Normal"])
        if not p.inputs["Coat Weight"].links:  # the ring itself is clear water, whatever the road under it is like
            blue = nt.nodes.new("ShaderNodeSeparateXYZ")
            nt.links.new(sl.outputs[0], blue.inputs[0])
            nt.links.new(blue.outputs[2], p.inputs["Coat Weight"])
            p.inputs["Coat Roughness"].default_value, p.inputs["Coat IOR"].default_value = 0.04, 1.33
            nt.links.new(nrm.outputs[0], p.inputs["Coat Normal"])
        out, lk = setup_scene.surface_link(mat)
        if lk:
            g, em, add = nt.nodes.new("ShaderNodeTexImage"), nt.nodes.new("ShaderNodeEmission"), nt.nodes.new("ShaderNodeAddShader")
            g.image, g.extension = glint, "CLIP"
            nt.links.new(scl.outputs[0], g.inputs["Vector"])
            nt.links.new(g.outputs["Color"], em.inputs["Color"])
            nt.links.new(flat.outputs[0], em.inputs["Strength"])
            nt.links.new(lk.from_socket, add.inputs[0])
            nt.links.new(em.outputs[0], add.inputs[1])
            nt.links.new(add.outputs[0], out.inputs["Surface"])
        place.append((off, scl))
    return place


def slope_map(x, z, R, amp):
    """Double rings at (x, z), radius R -> per texel slope x, slope y (Blender axes) and water 0..1; then x0, y0, size (m)."""
    y = -z
    m = 0.1
    x0, y0 = x.min() - m, y.min() - m
    size = max(x.max() - x0, y.max() - y0) + m
    px = size / TEX
    w = max(0.0032, 1.1 * px)
    out = np.zeros((TEX * TEX, 3), np.float32)
    reach = R + 2.5 * w
    for lo, hi in ((0, 0.03), (0.03, 0.06), (0.06, 1)):  # patches of one size at a time
        s = (reach > lo) & (reach <= hi)
        if not s.any():
            continue
        n = int(math.ceil(reach[s].max() / px)) + 1
        for part in np.array_split(np.nonzero(s)[0], max(1, s.sum() * (2 * n + 1) ** 2 // 4000000)):
            ci, cj = np.floor((x[part] - x0) / px).astype(int), np.floor((y[part] - y0) / px).astype(int)
            o = np.arange(-n, n + 1)
            I, J = ci[:, None, None] + o[None, None, :], cj[:, None, None] + o[None, :, None]
            dx, dy = (I + 0.5) * px + x0 - x[part][:, None, None], (J + 0.5) * px + y0 - y[part][:, None, None]
            r = np.sqrt(dx * dx + dy * dy) + 1e-6
            a = film = 0
            for f, k in ((1.0, 1.0), (0.62, 0.6)):
                q = (r - R[part][:, None, None] * f) / w
                b = k * np.exp(-q * q)
                a, film = a - q * b, film + b
            a = -1.4 * a * amp[part][:, None, None] / r
            ok = ((I >= 0) & (J >= 0) & (I < TEX) & (J < TEX)).ravel()
            at = np.broadcast_to(J * TEX + I, a.shape).ravel()[ok]
            for c, d in ((0, a * dx), (1, a * dy), (2, film * amp[part][:, None, None])):
                out[:, c] += np.bincount(at, d.ravel()[ok], TEX * TEX).astype(np.float32)
    np.minimum(out[:, 2], 1, out=out[:, 2])
    return out, x0, y0, size


def glints(sl, x0, y0, size, P, lamps, sky, lit):
    """rain-splash.js RING_FS: the mirror image of lamps and sky in the ring minus that in calm water, plus
    the even light its crest gathers; rgb per texel."""
    out = np.zeros((TEX * TEX, 3), np.float32)
    at = np.nonzero(sl[:, 2] > 0.02)[0]
    W = np.stack([(at % TEX + 0.5) * size / TEX + x0, np.full(len(at), 0.08), -((at // TEX + 0.5) * size / TEX + y0)], 1)
    V = P - W
    V /= np.linalg.norm(V, axis=1)[:, None]

    def water(N):
        c = np.einsum("ij,ij->i", N, V)
        R = 2 * c[:, None] * N - V
        rgb = sky * (0.5 + 1.5 * np.exp(-6 * np.maximum(R[:, 1], 0)))[:, None]
        for lamp in lamps:
            L = lamp[:3] - W
            d = np.einsum("ij,ij->i", L, L)
            rgb = rgb + (10 / d * np.maximum(0, np.einsum("ij,ij->i", R, L) / np.sqrt(d)) ** 60)[:, None] * lamp[3:]
        return rgb * (0.02 + 0.98 * (1 - np.maximum(c, 0)) ** 5)[:, None]
    N = np.stack([sl[at, 0], np.ones(len(at)), -sl[at, 1]], 1)
    N /= np.linalg.norm(N, axis=1)[:, None]
    out[at] = np.maximum(0, water(N) - water(np.array([[0.0, 1.0, 0.0]]).repeat(len(at), 0))) + lit(W[:, 0], W[:, 2]) * sl[at, 2:] * 0.06
    return out


# ---------- spray ----------

def crown_strength(nt, uv):
    """The crown as a picture; update() mixes its side and top view to suit the camera."""
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image, t.extension = image("rain.crown", crown()[0]), "CLIP"
    nt.links.new(uv, t.inputs["Vector"])
    return t.outputs["Color"]


def blob_strength(nt, uv):
    t = nt.nodes.new("ShaderNodeTexImage")
    v = (np.arange(64) + 0.5) / 32 - 1
    t.image, t.extension = image("rain.blob", np.maximum(0, np.exp(-3 * (v[None] ** 2 + v[:, None] ** 2)) - 0.05)), "CLIP"
    nt.links.new(uv, t.inputs["Vector"])
    return t.outputs["Color"]


def crown():
    """The crown of rain-splash.js QUAD_FS from the side and from above."""
    v = (np.arange(64) + 0.5) / 32 - 1
    x, y = np.meshgrid(v, v)
    h = y / 2 + 0.5
    q = np.abs(x) / (0.45 + 0.5 * h)
    e = np.clip((1 - h - 0.18 * np.cos(x * 9)) / 0.4, 0, 1)
    side = (np.exp(-((q - 0.8) / 0.2) ** 2) * (0.35 + 0.65 * h) + 0.12 * np.exp(-q * q)) * e * e * (3 - 2 * e) + 0.5 * np.exp(-(h / 0.25) ** 2 - 3 * x * x)
    r = np.hypot(x, y)
    return side, np.exp(-((r - 0.65) / 0.2) ** 2) + 0.4 * np.exp(-8 * r * r)


def image(name, a):
    img = bpy.data.images.get(name) or bpy.data.images.new(name, a.shape[1], a.shape[0], float_buffer=True, is_data=True)
    px = np.ones((a.shape[0] * a.shape[1], 4), np.float32)
    px[:, :3] = a.reshape(-1, 1) if a.ndim == 2 else a.reshape(-1, 3)
    img.pixels.foreach_set(px.ravel())
    img.update()
    return img


class Quads:
    def __init__(self, scene, name, falloff):
        self.ob = rain.light_object(scene, name, rain.light_material(name, falloff))
        self.v, self.c = [], []

    def add(self, p, u, v, col):
        """p, u, v (n, 3) in three axes: centre and half sides."""
        if len(p):
            q = np.stack([p - u - v, p + u - v, p + u + v, p - u + v], 1)
            self.v.append(np.stack([q[..., 0], -q[..., 2], q[..., 1]], -1))
            self.c.append(col * self.gain)

    def flush(self):
        n = sum(len(v) for v in self.v)
        rain.set_quads(self.ob, np.concatenate(self.v) if n else np.zeros((0, 4, 3)), np.concatenate(self.c) if n else np.zeros((0, 3)))
        self.v, self.c = [], []
        return n


# ---------- umbrellas ----------

TURN, RINGS = 32, 8


def canopy_shape(me):
    """rain-splash.js canopyShape() for a mesh in Blender axes: heights (TURN, RINGS + 1) and rim radii."""
    me.calc_loop_triangles()
    co = np.array([v.co for v in me.vertices])
    T = co[np.array([t.vertices for t in me.loop_triangles])]
    a, b, c = T[:, 0], T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]
    D = b[:, 0] * c[:, 1] - c[:, 0] * b[:, 1]
    keep = np.abs(D) > 1e-9
    a, b, c, D = a[keep], b[keep], c[keep], D[keep]

    def at(x, y):
        dx, dy = x - a[:, 0], y - a[:, 1]
        v, w = (dx * c[:, 1] - c[:, 0] * dy) / D, (b[:, 0] * dy - dx * b[:, 1]) / D
        h = np.where((v > -1e-3) & (w > -1e-3) & (v + w < 1.001), a[:, 2] + v * b[:, 2] + w * c[:, 2], -np.inf)
        return h.max()
    y, rim = np.zeros((TURN, RINGS + 1)), np.zeros(TURN)
    for k in range(TURN):
        s, c0 = math.sin(k / TURN * 2 * math.pi), -math.cos(k / TURN * 2 * math.pi)
        rim[k] = max([r for r in np.arange(0.3, 0.8, 0.01) if at(r * s, r * c0) > -np.inf] or [0.3])
        y[k] = [at(max(0.002, rim[k] * q / RINGS) * s, max(0.002, rim[k] * q / RINGS) * c0) for q in range(RINGS + 1)]
    return y, rim


def on_canopy(shape, a, f):
    """Points of the cloth at angle a (turns) and radius f, local, Blender axes."""
    y, rim = shape
    u = (a % 1) * TURN
    k, v = u.astype(int) % TURN, np.minimum(f, 0.9999) * RINGS
    m, b, q = (k + 1) % TURN, u - np.floor(u), v.astype(int)
    w, r = v - q, f * (rim[k] * (1 - b) + rim[m] * b)
    h = (y[k, q] * (1 - w) + y[k, q + 1] * w) * (1 - b) + (y[m, q] * (1 - w) + y[m, q + 1] * w) * b
    return np.stack([r * np.sin(a * 2 * np.pi), -r * np.cos(a * 2 * np.pi), h], 1)


def setup(scene, cfg):
    film = cfg.get("rain") or {}
    S, cover = film.get("splash"), film.get("cover")
    if not S or not cover:
        return None
    ground, lights, moving = ground_map(cover), light_map(S), Moving()
    blobs = Quads(scene, "rain.spray", blob_strength)
    side, top = crown()
    crowns = Quads(scene, "rain.crown", crown_strength)
    slopes = bpy.data.images.new("rain.ripples", TEX, TEX, float_buffer=True, is_data=True)
    glint = bpy.data.images.new("rain.glints", TEX, TEX, float_buffer=True, is_data=True)
    lamps = np.array(S["lamps"]).reshape(-1, 6)
    place = []
    cam = scene.camera

    def update(frame):
        if not place:  # not in setup: whatever else shapes the ground's normal is in place by now
            place.extend(ripple_nodes(slopes, glint) or [None])
        t = frame / cfg["fps"]
        fall, wet = rain.weather(cfg, frame)[:2]
        moving.update(S)
        M = np.array(rain.world(cam))
        three = lambda v: np.array([v[0], v[2], -v[1]]) / np.linalg.norm(v)  # noqa: E731
        P, Rt, Up, F = np.array([M[0, 3], M[2, 3], -M[1, 3]]), three(M[:3, 0]), three(M[:3, 1]), -three(M[:3, 2])
        W, H = scene.render.resolution_x, scene.render.resolution_y
        ty = cam.data.sensor_height / 2 / cam.data.lens if cam.data.sensor_fit == "VERTICAL" else math.tan(cam.data.angle_y / 2)
        tx, pix = ty * W / H, 2 * ty / H
        down = min(1.0, abs(F[1]))
        flat, blobs.gain = math.sqrt(1 - down * down), 1 - 0.93 * down * down
        crowns.gain = blobs.gain
        image("rain.crown", side * (1 - down) + top * down)

        def cells(s, r0, r1):
            R = math.sqrt(max(0.0, r1 * r1 - (P[1] - 0.15) ** 2))
            i, j = np.meshgrid(np.arange(math.floor((P[0] - R) / s), math.ceil((P[0] + R) / s)), np.arange(math.floor((P[2] - R) / s), math.ceil((P[2] + R) / s)))
            i, j = i.ravel(), j.ravel()
            d = np.stack([(i + 0.5) * s - P[0], np.full(len(i), 0.1 - P[1]), (j + 0.5) * s - P[2]], 1)
            D, f, m = np.linalg.norm(d, axis=1), d @ F, s * 0.8 + 0.15
            g = ground((i + 0.5) * s, (j + 0.5) * s)
            ok = (D >= r0) & (D < r1) & (f > -m) & (np.abs(d @ Rt) < f * tx + m * (1 + tx)) & (np.abs(d @ Up) < f * ty + m * (1 + ty)) & (g >= 0)
            return i[ok], j[ok], g[ok], D[ok]

        def lit(x, z):
            return (moving.beams(x, z, lights(x, z)) + S["ambient"]) * 0.13

        def blob(to, x, y, z, w, h, d, k, e):
            Wd, Hd = np.maximum(w, 0.6 * d * pix), np.maximum(h, 0.6 * d * pix)
            to.add(np.stack([x, y, z], 1), Rt * Wd[:, None], Up * Hd[:, None], e * (k * w * h / (Wd * Hd))[:, None])

        def canopy(i, m):
            """rain-splash.js wetCanopies() for umbrella i."""
            v = np.array([m[0, 3], m[2, 3], -m[1, 3]]) - P
            d = np.linalg.norm(v)
            if m[2, 2] < 0.1 or d > S["beadFar"] or v @ F < -0.7:
                return
            e = lit(np.array([m[0, 3]]), np.array([-m[1, 3]]))
            unit = lambda k, c: hash_cell(i, n, k, c) / 4294967296  # noqa: E731

            def put(a, f, lift, w, h, k, up=0):
                p = on_canopy(moving.shape, a, f) + [0, 0, lift]
                p = p @ m[:3, :3].T + m[:3, 3]
                one = np.ones(len(p))
                blob(blobs, p[:, 0], p[:, 2] + up, -p[:, 1], w * one, h * one, d * one, k * one, e)
            if v[1] < 0.1:
                n = np.arange(int(math.ceil(S["beads"] * min(1, max(0, (S["beadFar"] - d) / (S["beadFar"] - 4))) ** 2)))
                ph = t / S["beadLife"] + unit(20, 0)
                g = np.floor(ph).astype(int)
                h, life = hash_cell(i, n, 21, g), ph - g
                run, f = np.maximum(0, life - 0.85) / 0.15, np.sqrt((h & 1023) / 1024)
                s = 0.0008 + 0.0014 * np.minimum(1, life * 2) * ((h >> 20) / 4096)
                put(((h >> 10) & 1023) / 1024, f + (1 - f) * run * run, 0.002, s, s * (1 + 5 * run), 1.5 + 16 * unit(22, g) ** 6)
                n = np.arange(45)
                ph = t / S["period"] + unit(23, 0)
                g = np.floor(ph).astype(int)
                h, k = hash_cell(i, n, 24, g), 1 - (ph - g) * S["period"] / 0.12
                b = (k > 0) & ((h >> 22) / 1024 < fall)
                h, k = h[b], k[b]
                a, f = (h & 2047) / 2048, np.sqrt(((h >> 11) & 2047) / 2048)
                put(a, f, 0.012, 0.02 * (1.5 - k), 0.018 * (1.5 - k), 0.2 * k)
                put(a, f, 0.012, 0.002, 0.004, 9 * k, 0.012)
            n = np.arange(8)
            T = 0.35 + 0.5 * unit(25, 0)
            ph = t / T + unit(26, 0)
            age, on = (ph - np.floor(ph)) * T, unit(27, np.floor(ph).astype(int)) <= 0.4 + 0.6 * fall
            p = on_canopy(moving.shape, n / 8, np.ones(8)) @ m[:3, :3].T + m[:3, 3]
            y, L, w = p[:, 2] - G / 2 * age * age, G * age * S["shutter"] / 2 + 0.002, max(0.0016, 0.45 * d * pix)
            on &= y > 0.1
            blobs.add(np.stack([p[:, 0], y, -p[:, 1]], 1)[on], np.repeat([[Rt[0] * w, 0, Rt[2] * w]], on.sum(), 0), L[on][:, None] * [0, 1, 0],
                      e * (9 * 0.0016 / w * np.minimum(1, 0.006 / L[on]))[:, None])

        rings = []
        ci, cj, cg, cd = cells(S["cell"], 0, S["far"])
        for k in range(S["slots"]):
            x, z, age, s, seed, on = impacts(S, ci, cj, k, t, fall)
            on &= (age < S["ringLife"]) & moving.open(x, z)
            x, z, age, s, seed, g, d = (a[on] for a in (x, z, age, s, seed, cg, cd))
            if k == 0:
                R = s * S["ringR"] * np.sqrt(age / S["ringLife"])
                ok = R * (P[1] - g) > 0.5 * d * d * pix
                rings = [a[ok] for a in (x, z, R, (1 - age / S["ringLife"]) ** 1.5 * np.minimum(1, s) * wet)]
            e, h, w = lit(x, z), 0.03 * s, 0.022 * s
            f = 1 - age / (1.6 * S["crownLife"])
            b = (d > S["near"]) & (f > 0)
            blob(blobs, x[b], (g + h * 0.7)[b], z[b], (w * (3.2 - 1.6 * f))[b], (1.4 * h * flat + 1.6 * w * down)[b], d[b], 0.6 * f[b], e[b])
            m, b = 1 - age / 0.25, (d <= S["near"]) & (age < 0.25)
            r = (s * (1.4 - m))[b]
            blob(blobs, x[b], (g + h * 0.8)[b], z[b], 0.05 * r, 0.045 * r * flat + 0.05 * r * down, d[b], 0.22 * m[b], e[b])
            f = 1 - age / S["crownLife"]
            b = (d <= S["near"]) & (f > 0)
            ch, cw = (h * np.sin(np.pi * np.minimum(1, 0.25 + 0.75 * (1 - f))))[b], (w * (0.45 + 0.75 * np.sqrt(1 - np.clip(f, 0, 1))))[b]
            blob(crowns, x[b], g[b] + ch / 2, z[b], cw, ch / 2 * flat + cw * down, d[b], (1.2 - 0.7 * down) * f[b], e[b])
            num = 5 if k == 0 else 3
            for n in range(num):
                a, rnd = 6.2832 * (seed * 7 + n / num), (seed * (131 + 71 * n)) % 1
                vr, vy0 = s * (0.2 + 0.4 * rnd), S["dropV"] * np.sqrt(s) * (0.75 + 0.45 * ((rnd * 7) % 1))
                y = vy0 * age - G / 2 * age * age
                b = (d <= S["near"]) & (age < 0.25) & (y >= 0)
                v = np.stack([np.cos(a) * vr, vy0 - G * age, np.sin(a) * vr], 1)[b]
                p = np.stack([x, g + y, z], 1)[b] + v * [1, 0, 1] * age[b][:, None]
                sp = np.linalg.norm(v, axis=1) + 1e-6
                L, wd = sp * S["shutter"] / 2 + 0.0012, 0.0013 * (0.6 + 0.6 * s[b])
                Wd = np.maximum(wd, 0.45 * d[b] * pix)
                c = np.cross(v, p - P)
                c *= (Wd / (np.linalg.norm(c, axis=1) + 1e-9))[:, None]
                blobs.add(p, v * (L / sp)[:, None], c, e[b] * (11 * wd / Wd * np.minimum(1, 0.004 / L))[:, None])
        i, j, g, d = cells(1, S["far"], S["end"])
        x, z = i + 0.5, j + 0.5
        ok = moving.open(x, z)
        i, j, g, d, x, z = (a[ok] for a in (i, j, g, d, x, z))
        h = hash_cell(i, j, 9, math.floor(t / 0.1)) / 4294967296
        layer = 0.02 * flat + 0.6 * down
        blob(blobs, x + h - 0.5, g + 0.02, z + (h * 61) % 1 - 0.5, np.full(len(x), 0.7), np.full(len(x), layer), d,
             0.005 / layer * fall * np.minimum(1, (S["end"] - d) / 15) * (0.5 + h), lit(x, z))
        for o in moving.tops:
            canopy(int(o.name[14:]), np.array(rain.world(o)))
        nr = len(rings[0]) if rings else 0
        if nr:
            sl, x0, y0, size = slope_map(*rings)
            px = np.zeros((TEX * TEX, 4), np.float32)
            px[:, :3] = sl
            slopes.pixels.foreach_set(px.ravel())
            slopes.update()
            a = P + F * [5, 0, 5]  # the lamps that matter most to the ground ahead
            near = np.argsort(-lamps[:, 3:].sum(1) / ((lamps[:, 0] - a[0]) ** 2 + lamps[:, 1] ** 2 + (lamps[:, 2] - a[2]) ** 2 + 1))[:12]
            image("rain.glints", glints(sl, x0, y0, size, P, lamps[near], np.array(S["ambient"]) / math.pi, lit).reshape(TEX, TEX, 3) * wet)
            for n in place:
                if n:
                    n[0].inputs[1].default_value = (x0, y0, 0)
                    n[1].inputs[1].default_value = (1 / size, 1 / size, 0)
        print("SPLASH frame %d: %d rings (%d ground materials), %d + %d quads, %d cars, %d umbrellas" % (
            frame, nr, len(place), blobs.flush(), crowns.flush(), len(moving.car), len(moving.top)), flush=True)

    return update
