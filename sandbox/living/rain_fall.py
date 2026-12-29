"""Falling drops and the glow of the wet air round lights: src/living/actors/rain-fall.js drawn frame by frame in Blender.
Constants, drops and lights come from cfg["rain"]["fall"] and ["splash"]; the physics is described in rain-fall.js."""
import math

import numpy as np

import rain
from rain_splash import Moving


def mix(h):
    h = h.astype(np.uint32)
    h ^= h >> 15
    h = h * np.uint32(0x2C1B3C6D)
    h ^= h >> 12
    h = h * np.uint32(0x297A2D39)
    return h ^ (h >> 15)


def drop_seeds(seed, n):
    """(n, 4) in 0..1: rain-fall.js dropSeed"""
    m = 0xFFFFFFFF
    i = np.arange(1, n + 1, dtype=np.uint32) * np.uint32(0x85EBCA77)
    a = np.uint32((seed * 0x9E3779B1) & m)
    return np.stack([mix(a ^ i ^ np.uint32((k * 0xC2B2AE3D) & m)) for k in (1, 2, 3, 4)], 1) / 4294967296.0


def wind_drift(gusts, t):
    x, z = 1.2 * t, 0.4 * t
    for g in gusts:
        s = 3 * g["w"] * 0.8862269 * (math.erf((t - g["t"]) / g["w"]) - math.erf(-g["t"] / g["w"]))
        x, z = x + math.cos(g["dir"]) * s, z + math.sin(g["dir"]) * s
    return x, z


def smooth(a, b, x):
    u = np.clip((x - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def bell(nt, uv, fn):
    """Socket fn(x, y, op) of the quad's own -1..1 coordinates."""
    s = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(uv, s.inputs[0])

    def op(kind, a, b=None, c=None):
        n = nt.nodes.new("ShaderNodeMath")
        n.operation = kind
        for k, v in enumerate((a, b, c)):
            if v is not None:
                nt.links.new(v, n.inputs[k]) if hasattr(v, "is_output") else setattr(n.inputs[k], "default_value", v)
        return n.outputs[0]
    return fn(op("MULTIPLY_ADD", s.outputs[0], 2.0, -1.0), op("MULTIPLY_ADD", s.outputs[1], 2.0, -1.0), op)


def streak(nt, uv):  # soft sides and ends
    def f(x, y, op):
        a, b = (op("MAXIMUM", op("SUBTRACT", 1.0, op("MULTIPLY", v, v)), 0.0) for v in (x, y))
        return op("MULTIPLY", op("MULTIPLY", a, a), op("MULTIPLY", b, b))
    return bell(nt, uv, f)


def gust(x, z, t):  # rain-fall.js gustAt
    return 0.5 + 0.5 * np.sin(0.37 * x + 1.7 * np.sin(0.23 * z + 0.31 * t)) * np.sin(0.29 * z - 0.17 * t + 1.3 * np.sin(0.19 * x))


def halo(core):  # HALO_FS; the quad's alpha is half the length of the rod
    def shape(nt, uv):
        n = nt.nodes.new("ShaderNodeAttribute")
        n.attribute_name = "Col"
        H = n.outputs["Alpha"]

        def f(x, y, op):
            y = op("MULTIPLY", y, op("ADD", H, 1.0))
            o, x2 = op("MAXIMUM", op("SUBTRACT", op("ABSOLUTE", y), H), 0.0), op("MULTIPLY", x, x)
            w = op("MAXIMUM", op("SUBTRACT", op("SUBTRACT", 1.0, x2), op("MULTIPLY", o, o)), 0.0)
            r = op("SQRT", op("ADD", x2, core ** 2))
            arc = op("SUBTRACT", op("ARCTANGENT", op("DIVIDE", op("ADD", y, H), r)), op("ARCTANGENT", op("DIVIDE", op("SUBTRACT", y, H), r)))
            return op("DIVIDE", op("MULTIPLY", op("MULTIPLY", w, w), arc), op("MULTIPLY", op("MULTIPLY", H, 2.0), r))
        return bell(nt, uv, f)
    return shape


def cone(nt, uv):  # CONE_FS
    def f(x, y, op):
        v = op("MULTIPLY_ADD", y, -0.5, 0.5)
        s = op("DIVIDE", x, op("MULTIPLY_ADD", v, 0.9, 0.1))
        w = op("MAXIMUM", op("SUBTRACT", 1.0, op("MULTIPLY", s, s)), 0.0)
        return op("DIVIDE", op("MULTIPLY", op("MULTIPLY", w, w), op("SUBTRACT", 1.0, v)), op("ADD", v, 0.08))
    return bell(nt, uv, f)


def sheet(nt, uv):  # SHEET_FS
    def f(x, y, op):
        a = op("MULTIPLY", *(op("MAXIMUM", op("SUBTRACT", 1.0, op("MULTIPLY", v, v)), 0.0) for v in (x, y)))
        return op("MULTIPLY", a, a)
    return bell(nt, uv, f)


def setup(scene, cfg):
    film = cfg.get("rain") or {}
    F, S = film.get("fall"), film.get("splash")
    if not F or not S:
        return None
    drops = rain.light_object(scene, "rain.drops", rain.light_material("rain.drops", streak, over=F["hides"]))
    glow, cones, curtains = (rain.light_object(scene, "rain." + k, rain.light_material("rain." + k, f))
                             for k, f in (("halo", halo(F["haloCore"])), ("cone", cone), ("sheet", sheet)))
    lamps, amb = np.array(S["lamps"], float).reshape(-1, 6), np.array(S["ambient"], float) / math.pi
    power = lamps[:, 3:].sum(1)
    posts, rods = np.array(F["posts"], float).reshape(-1, 6), np.array(F["rods"], float).reshape(-1, 9)
    pale = lamps[:, 3:] * 0.4 + lamps[:, 3:].mean(1, keepdims=True) * 0.6  # many lamps at once: a drop shows them nearly white
    n = F["drops"]
    seeds = drop_seeds(F["seed"], n + F["lampDrops"] * F["lampCount"])
    cover, cam, moving = rain.cover_map(cfg), scene.camera, Moving()
    flip = lambda a: np.stack([a[..., 0], -a[..., 2], a[..., 1]], -1)  # noqa: E731

    def eye_at(frame):
        c = [fc for fc in cam.animation_data.action.fcurves if fc.data_path == "location"] if cam.animation_data and cam.animation_data.action else []
        p = list(cam.location)
        for fc in c:
            p[fc.array_index] = fc.evaluate(frame)
        return np.array(p)

    def light_at(p, e, near, soft):  # rain-fall.js dropLight
        r = p[:, None, :] - near[None, :, :3]
        r2 = (r ** 2).sum(2)
        g = np.maximum(0, 0.5 + 0.5 * (r * e[:, None, :]).sum(2) / np.sqrt(r2 + 1e-4)) ** 6
        return amb * (F["sky"][0] + (F["sky"][1] - F["sky"][0]) * np.maximum(e[:, 1:2], 0)) + ((F["back"] + F["forward"] * g) / (r2 + soft)) @ near[:, 3:]

    def update(frame):
        t = frame / cfg["fps"]
        air, _, wx, wz = rain.weather(cfg, frame)
        moving.update(S)
        M = np.array(rain.world(cam))
        three = lambda v: np.array([v[0], v[2], -v[1]]) / np.linalg.norm(v)  # noqa: E731
        P, Rt, Up, Fw = np.array([M[0, 3], M[2, 3], -M[1, 3]]), three(M[:3, 0]), three(M[:3, 1]), -three(M[:3, 2])
        W, H = scene.render.resolution_x, scene.render.resolution_y
        ty = cam.data.sensor_height / 2 / cam.data.lens if cam.data.sensor_fit == "VERTICAL" else math.tan(cam.data.angle_y / 2)
        tx, px = ty * W / H, 2 * ty / H
        drift = wind_drift(F["gusts"], t)
        a = P + Fw * [5, 0, 5]  # the lamps that matter most to the ground ahead, as in rain-splash.js
        near = np.column_stack([lamps[:, :3], pale])[np.argsort(-power / ((lamps[:, 0] - a[0]) ** 2 + lamps[:, 1] ** 2 + (lamps[:, 2] - a[2]) ** 2 + 1))[:12]]
        # a moving camera drags every streak: the drops smear past a tram window
        v = (eye_at(frame + 0.5) - eye_at(frame - 0.5)) * cfg["fps"]
        ride = np.array([v[0], v[2], -v[1]])

        by = posts[np.argsort(((posts[:, :3] - P) ** 2).sum(1))[:F["lampCount"]]]
        zoom = max(1, F["lens"] / ty)
        lens = max(1, min(zoom, (P[1] - 2) / max(-Fw[1], 0.01) / F["ahead"]))
        hole = max(0, F["ahead"] * (lens - 2) + 1)
        sets = [(seeds[:n], P + Fw * F["ahead"] * (lens - 1), np.array(F["box"], float), False)]
        sets += [(seeds[n + j * F["lampDrops"]:n + (j + 1) * F["lampDrops"]], l[:3] - [0, 1.9, 0], np.array(F["lampBox"], float), True) for j, l in enumerate(by)]
        quads, light = [], []
        for u, c, box, post in sets:
            D = 0.0015 + 0.0025 * u[:, 3] ** 2
            fall = 9.65 - 10.3 * np.exp(-600 * D)
            q = u[:, :3] * box + np.stack([np.full(len(u), drift[0] * F["lee"]), -fall * t, np.full(len(u), drift[1] * F["lee"])], 1)
            p = c + (((q - c) / box + 0.5) % 1 - 0.5) * box
            g = gust(p[:, 0] - drift[0], p[:, 2] - drift[1], t)
            to = P - p
            d = np.linalg.norm(to, axis=1)
            f = -(to @ Fw)
            ok = ((u[:, 3] * 97.31) % 1 <= air * (F["thin"] + (1 - F["thin"]) * g)) & (d > F["near"][0] * lens) & (p[:, 1] > 0.05) & (f > 0.1) & (np.abs(to @ Rt) < f * tx + 0.5) & (np.abs(to @ Up) < f * ty + 0.5) & (post | (d < F["fade"][1] * lens))
            p, D, fall, to, d, h = p[ok], D[ok], fall[ok], to[ok], d[ok], (u[ok, 3:] * [431.7, 773.1, 1291.3]) % 1
            ok = (cover(p[:, 0], p[:, 2]) <= p[:, 1]) & moving.above(p)
            p, D, fall, e, d, h = p[ok], D[ok], fall[ok], to[ok] / d[ok][:, None], d[ok], h[ok]
            if not len(p):
                continue
            wind = F["lee"] + (1 - F["lee"]) * smooth(*F["aloft"], p[:, 1])
            run = (np.stack([wx * wind, -fall, wz * wind], 1) - ride) * F["shutter"] * (0.6 + 0.7 * h[:, 1:2])
            side = np.cross(run, e)
            ln = np.maximum(np.linalg.norm(side, axis=1), 1e-5)
            side /= ln[:, None]
            w = np.maximum(D + (0 if cam.data.dof.use_dof else F["aperture"]) * np.abs(1 - d / F["focus"]), F["minPx"] * px * H / 640 * d) * (1 + 0.4 * h[:, 2])
            edge = smooth(*F["fade"], d / lens)
            k = F["gain"] * D / w * D / np.maximum(ln, 2 * w) * (edge if post else (1 - edge) * (smooth(hole, hole + 1, d) if hole else 1)) * smooth(*F["near"], d / lens) * (1 - smooth(*F["dash"], ln / d * zoom)) * (F["faint"] + F["bright"] * h[:, 0] ** 4)
            col = light_at(p, e, near, 1.0)
            col *= np.minimum(1, F["glare"] / col.max(1, keepdims=True))
            ax = np.cross(e, side)
            along = run * 0.5 + ax * (w * 0.5 * np.sign((ax * run).sum(1) + 1e-6))[:, None]
            s = side * w[:, None]
            quads.append(np.stack([p - s - along, p + s - along, p + s + along, p - s + along], 1))
            light.append(np.column_stack([col, np.minimum(k, F["most"])]))
        rain.set_quads(drops, flip(np.concatenate(quads)) if quads else [], np.concatenate(light) if light else [])

        mid, half = (rods[:, :3] + rods[:, 3:6]) / 2, (rods[:, 3:6] - rods[:, :3]) / 2
        d = np.linalg.norm(mid - P, axis=1)
        pick = np.argsort(-rods[:, 6:].sum(1) / (d ** 2 + 20) * (d < F["haloFar"]))[:F["haloCount"]]
        pick = pick[d[pick] < F["haloFar"]]
        to, d, ax, E = mid[pick] - P, d[pick], half[pick], rods[pick, 6:]
        e = to / d[:, None]
        ax = ax - e * (ax * e).sum(1)[:, None]
        h, R = np.linalg.norm(ax, axis=1), F["haloR"][0] + F["haloR"][1] * d
        ax = np.where(h[:, None] > 0.05, ax, np.cross(e, [0.3, 0.1, 0.9]))
        ax /= np.linalg.norm(ax, axis=1)[:, None]
        h = np.maximum(h / R, 0.02)
        k = R * F["haloPull"]
        c, r, u = P + to * F["haloPull"], np.cross(ax, e) * k[:, None], ax * (k * (1 + h))[:, None]
        E = E * (F["halo"] / R ** 2 * air * (1 - smooth(F["haloFar"] * 0.6, F["haloFar"], d)) * smooth(*F["haloNear"], d))[:, None]
        rain.set_quads(glow, flip(np.stack([c - r - u, c + r - u, c + r + u, c - r + u], 1)), np.column_stack([E, h]))

        p = posts[np.argsort(((posts[:, :3] - P) ** 2).sum(1))[:F["coneCount"]]]
        e = p[:, :3] - P
        d, flat = np.linalg.norm(e, axis=1), np.linalg.norm(e[:, [0, 2]], axis=1)
        r = np.stack([e[:, 2], 0 * d, -e[:, 0]], 1) / flat[:, None] * F["coneW"]
        top, foot = p[:, :3], p[:, :3] * [1, 0, 1]
        rain.set_quads(cones, flip(np.stack([foot - r, foot + r, top + r, top - r], 1)), p[:, 3:] * (F["cone"] * air * (flat / d) ** 2 * smooth(1.5, 6, d))[:, None])

        u, B, a = seeds[:F["sheets"]], F["sheetBox"], F["sheetFade"]
        q = P[[0, 2]] + ((u[:, [0, 2]] * B + drift - P[[0, 2]]) / B + 0.5) % 1 * B - B / 2
        p = np.stack([q[:, 0], 1 + 11 * u[:, 1], q[:, 1]], 1)
        d = np.linalg.norm(P - p, axis=1)
        k = smooth(a[0], a[1], d) * (1 - smooth(a[2], a[3], d))
        ok = (k > 0) & (cover(q[:, 0], q[:, 1]) <= p[:, 1])
        p, q, u, e, k = p[ok], q[ok], u[ok], (P - p[ok]) / d[ok][:, None], k[ok]
        flat = np.linalg.norm(e[:, [0, 2]], axis=1)
        w = F["sheetW"][0] + (F["sheetW"][1] - F["sheetW"][0]) * u[:, 3] ** 2
        tall = F["sheetH"][0] + (F["sheetH"][1] - F["sheetH"][0]) * ((u[:, 3] * 97.31) % 1)
        r = np.stack([e[:, 2], 0 * w, -e[:, 0]], 1) * (w / flat)[:, None]
        up = np.array([-wx, 7, -wz]) / math.hypot(wx, 7, wz) * tall[:, None]
        k = k * F["sheet"] * air * (gust(q[:, 0] - drift[0], q[:, 1] - drift[1], t) * flat) ** 2
        rain.set_quads(curtains, flip(np.stack([p - r - up, p + r - up, p + r + up, p - r + up], 1)), light_at(p, e, near, 6.0) * k[:, None])
    return update
