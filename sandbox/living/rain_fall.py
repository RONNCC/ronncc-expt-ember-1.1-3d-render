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


def streak(nt, uv):  # soft sides, softer ends
    def f(x, y, op):
        a, b = (op("MAXIMUM", op("SUBTRACT", 1.0, op("MULTIPLY", v, v)), 0.0) for v in (x, y))
        return op("MULTIPLY", op("MULTIPLY", a, a), b)
    return bell(nt, uv, f)


def halo(core):  # light scattered once by the air on the way past: 1 / distance, let down to 0 at the rim
    def f(x, y, op):
        q = op("ADD", op("MULTIPLY", x, x), op("MULTIPLY", y, y))
        w = op("MAXIMUM", op("SUBTRACT", 1.0, q), 0.0)
        return op("DIVIDE", op("MULTIPLY", w, w), op("ADD", op("SQRT", q), core))
    return lambda nt, uv: bell(nt, uv, f)


def setup(scene, cfg):
    film = cfg.get("rain") or {}
    F, S = film.get("fall"), film.get("splash")
    if not F or not S:
        return None
    drops = rain.light_object(scene, "rain.drops", rain.light_material("rain.drops", streak, over=True))
    # one core size for all halos: they differ in radius by less than the eye sees
    glow = rain.light_object(scene, "rain.halo", rain.light_material("rain.halo", halo(F["haloCore"] / 3)))
    lamps, amb = np.array(S["lamps"], float).reshape(-1, 6), np.array(S["ambient"], float) / math.pi
    power = lamps[:, 3:].sum(1)
    posts = lamps[(lamps[:, 1] > 3) & (power > 8)]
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
        sets = [(seeds[:n], P, np.array(F["box"], float), False)]
        sets += [(seeds[n + j * F["lampDrops"]:n + (j + 1) * F["lampDrops"]], l[:3] - [0, 1.9, 0], np.array(F["lampBox"], float), True) for j, l in enumerate(by)]
        quads, light = [], []
        for u, c, box, post in sets:
            u = u[(u[:, 3] * 97.31) % 1 <= air]
            D = 0.0015 + 0.0025 * u[:, 3] ** 2
            fall = 9.65 - 10.3 * np.exp(-600 * D)
            q = u[:, :3] * box + np.stack([np.full(len(u), drift[0]), -fall * t, np.full(len(u), drift[1])], 1)
            p = c + (((q - c) / box + 0.5) % 1 - 0.5) * box
            to = P - p
            d = np.linalg.norm(to, axis=1)
            f = -(to @ Fw)
            ok = (d > F["near"]) & (p[:, 1] > 0.05) & (f > 0.1) & (np.abs(to @ Rt) < f * tx + 0.5) & (np.abs(to @ Up) < f * ty + 0.5) & (post | (d < F["fade"][1]))
            p, D, fall, to, d = p[ok], D[ok], fall[ok], to[ok], d[ok]
            ok = (cover(p[:, 0], p[:, 2]) <= p[:, 1]) & moving.above(p)
            p, D, fall, e, d = p[ok], D[ok], fall[ok], to[ok] / d[ok][:, None], d[ok]
            if not len(p):
                continue
            run = (np.stack([np.full(len(p), wx), -fall, np.full(len(p), wz)], 1) - ride) * F["shutter"]
            side = np.cross(run, e)
            side /= np.maximum(np.linalg.norm(side, axis=1), 1e-5)[:, None]
            w = np.maximum(D + F["aperture"] * np.abs(1 - d / F["focus"]), F["minPx"] * px * H / 640 * d)
            edge = smooth(*F["fade"], d)
            k = F["gain"] * D / w * D / np.linalg.norm(run, axis=1) * (edge if post else 1 - edge) * smooth(F["near"], F["near"] * 3, d)
            r = p[:, None, :] - near[None, :, :3]
            r2 = (r ** 2).sum(2)
            g = np.maximum(0, 0.5 + 0.5 * (r * e[:, None, :]).sum(2) / np.sqrt(r2 + 1e-4)) ** 6
            col = amb * F["sky"] + ((F["back"] + F["forward"] * g) / (r2 + 0.3)) @ near[:, 3:]
            ax = np.cross(e, side)
            along = run * 0.5 + ax * (w * 0.5 * np.sign((ax * run).sum(1) + 1e-6))[:, None]
            s = side * w[:, None]
            quads.append(np.stack([p - s - along, p + s - along, p + s + along, p - s + along], 1))
            light.append(np.column_stack([col, np.minimum(k, 1)]))
        rain.set_quads(drops, flip(np.concatenate(quads)) if quads else [], np.concatenate(light) if light else [])

        d = np.linalg.norm(lamps[:, :3] - P, axis=1)
        pick = np.argsort(-power / (d ** 2 + 20) * (d < F["haloFar"]))[:F["haloCount"]]
        pick = pick[d[pick] < F["haloFar"]]
        to, d = lamps[pick, :3] - P, d[pick]
        R = F["haloR"][0] + F["haloR"][1] * d
        c, r, u = P + to * F["haloPull"], Rt * (R * F["haloPull"])[:, None], Up * (R * F["haloPull"])[:, None]
        e = lamps[pick, 3:] * (F["halo"] * air * (1 - smooth(F["haloFar"] * 0.6, F["haloFar"], d)) / R)[:, None]
        rain.set_quads(glow, flip(np.stack([c - r - u, c + r - u, c + r + u, c - r + u], 1)), e)
    return update
