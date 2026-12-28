"""Model the street's vehicles and write src/living/assets/veh-*.glb (one file each: near body, far body, one wheel, plates).

    ~/.cache/ember-local/py/bin/python tools/assets/vehicles/build.py [taxi saloon estate minibus]

Original designs of the general type (no makers' badges, invented plates). Sizes follow VARIANTS in src/living/actors/traffic.js.
Node names the game relies on: near, far, wheel, plate_0 .. plate_3; near's extras hold
axles [x front, x rear, half track, radius] and head [x, half spacing, height] of the headlamps.
"""
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import kit  # noqa: E402
from kit import *  # noqa: E402,F403

OUT = os.path.join(HERE, "..", "..", "..", "src", "living", "assets")
PLATES = ["HL 4826", "JV 7053", "KD 2197", "GR 6380"]


def table(tab):
    xs = [r[0] for r in tab]
    ys = [r[1] for r in tab]
    return lambda x: float(np.interp(x, xs, ys))


def smooth_table(tab, w=0.12):
    g = table(tab)
    return lambda x: sum(g(x + d * w) for d in (-1, -0.5, 0, 0.5, 1)) / 5


def circle(cx, cz, r, n=30):
    return [(cx + r * math.cos(2 * math.pi * i / n), cz + r * math.sin(2 * math.pi * i / n)) for i in range(n)]


def arc_line(cx, cz, r, zmin, n=22):
    a0 = math.asin(max(-1, min(1, (zmin - cz) / r)))
    return [(cx + r * math.cos(a), cz + r * math.sin(a)) for a in np.linspace(a0, math.pi - a0, n)]


def both(p):
    return [p, p.moved(mirror=True)]


# ------------------------------------------------------------------------------------------------ wheels
def wheel(kind, r=0.32, w=0.19, seg=24):
    """Outward is +y. Tyre with sidewall bulge (the tread pattern is a shader); pressed steel with a dished cap, or an alloy."""
    h = w / 2
    rr = r * 0.655
    ty = [(rr, -h * 0.9), (r * 0.80, -h), (r * 0.93, -h * 0.96), (r * 0.985, -h * 0.78), (r, -h * 0.55), (r, h * 0.55),
          (r * 0.985, h * 0.78), (r * 0.93, h * 0.96), (r * 0.80, h), (rr * 1.02, h * 0.9)]
    out = tyre_film(r, h, rr) if kit.FILM else [lathe(ty, seg, "veh.tyre", angle=32)]
    if kit.FILM and kind == "cap":
        # pressed steel: bead seat, dished disc with eight real openings on the dark drum behind, chrome hub cap with a rolled edge
        q = rr / 0.21
        out.append(lathe([(rr * 1.03, h * 0.86), (rr * 1.035, h * 0.95), (rr * 1.0, h * 0.985), (rr * 0.965, h * 0.95), (rr * 0.93, h * 0.80), (rr * 0.905, h * 0.60), (rr * 0.90, h * 0.30)], 48, "veh.steel", angle=60))
        out += disc_with_holes(rr, h)
        out.append(lathe([(rr * 0.92, h * 0.16), (0.002, h * 0.16)], 48, "veh.gap"))
        cap = [(0.128, 0.40), (0.132, 0.47), (0.130, 0.56), (0.122, 0.64), (0.108, 0.70), (0.094, 0.735), (0.089, 0.715), (0.084, 0.735), (0.062, 0.84), (0.050, 0.865), (0.046, 0.85), (0.041, 0.875), (0.020, 0.93), (0.001, 0.94)]
        out.append(lathe([(a * q, b * h) for a, b in cap], 64, "veh.chrome", angle=60))
    elif kind == "cap":
        rim = [(rr * 1.02, h * 0.9), (rr * 1.0, h * 0.97), (rr * 0.93, h * 0.94), (rr * 0.88, h * 0.55), (rr * 0.72, h * 0.42),
               (rr * 0.66, h * 0.50, "veh.chrome"), (rr * 0.62, h * 0.72, "veh.chrome"), (rr * 0.40, h * 0.90, "veh.chrome"),
               (rr * 0.36, h * 0.78, "veh.chrome"), (rr * 0.30, h * 0.78, "veh.chrome"), (rr * 0.24, h * 0.98, "veh.chrome"), (0.002, h * 1.02)]
        out.append(lathe(rim, seg, "veh.steel", angle=40))
        for i in range(8):  # vent holes in the pressed disc
            a = 2 * math.pi * i / 8
            out.append(rbox((rr * 0.17, 0.004, rr * 0.12), (rr * 0.80 * math.cos(a), h * 0.50, rr * 0.80 * math.sin(a)), "veh.gap", 0, rot=roty(-a)))
    else:
        rim = [(rr * 1.02, h * 0.9), (rr * 1.0, h * 0.97), (rr * 0.93, h * 0.92), (rr * 0.90, h * 0.2), (rr * 0.88, -h * 0.3)]
        out.append(lathe(rim, seg, "veh.alloy", angle=40))
        out.append(lathe([(rr * 0.9, -h * 0.25), (0.002, -h * 0.2)], seg, "veh.gap"))
        out.append(lathe([(rr * 0.62, -h * 0.05), (rr * 0.60, h * 0.05), (rr * 0.2, h * 0.05)], seg, "veh.disc"))  # brake disc
        out.append(lathe([(rr * 0.24, h * 0.3), (rr * 0.22, h * 0.86), (rr * 0.15, h * 0.93), (0.002, h * 0.95)], 14, "veh.alloy"))
        n = 5 if kind == "alloy5" else 7
        for i in range(n):
            a = 2 * math.pi * i / n
            for da in ((-0.13, 0.13) if kind == "alloy5" else (0,)):
                sp = rbox((rr * 0.76, h * 0.34, rr * (0.115 if kind == "alloy5" else 0.2)), (rr * 0.55, h * 0.70, 0), "veh.alloy", 0.007, 1)
                out.append(sp.moved(rot=roty(-(a + da))))
    return out


def tyre_film(r, h, rr):
    """The film's tyre: three grooves, shoulder blocks cut by angled sipes, a rim guard, wear bars and raised lettering on the wall."""
    prof = [(rr, -h * 0.9, 0), (r * 0.74, -h * 0.985, 0), (r * 0.80, -h, 0), (r * 0.90, -h * 0.985, 0), (r * 0.945, -h * 0.945, 1), (r * 0.985, -h * 0.80, 1), (r, -h * 0.60, 1)]
    for g in (-0.40, 0.0, 0.40):
        w = 0.055
        prof += [(r, h * (g - w - 0.02), 2), (r - 0.007, h * (g - w), 0), (r - 0.007, h * (g + w), 0), (r, h * (g + w + 0.02), 2)]
    prof += [(r, h * 0.60, 1), (r * 0.985, h * 0.80, 1), (r * 0.945, h * 0.945, 1), (r * 0.90, h * 0.985, 0), (r * 0.895, h * 1.0, 0), (r * 0.885, h * 0.985, 0),
             (r * 0.79, h * 0.99, 0), (r * 0.745, h * 0.985, 0), (r * 0.735, h * 1.02, 0), (r * 0.715, h * 1.03, 0), (r * 0.70, h * 0.985, 0), (rr * 1.0, h * 0.9, 0)]
    N = 60 * 4  # sixty blocks round the tread, each three quarters rubber and one quarter gap
    v, f = [], []
    for a, b, k in prof:
        for i in range(N):
            j = (i + (int(round(b / h * 5)) if k else 0)) % 4  # the gaps run at a slant
            d = 0.0045 if k == 1 and j == 0 else 0.0022 if k == 2 and j == 0 and i % 8 < 4 else 0
            t = 2 * math.pi * i / N
            v.append(((a - d) * math.cos(t), b, (a - d) * math.sin(t)))
    for j in range(len(prof) - 1):
        f += [((j + 1) * N + i, (j + 1) * N + (i + 1) % N, j * N + (i + 1) % N, j * N + i) for i in range(N)]
    out = [Piece(v, f, "veh.tyre", angle=28)]
    y = h * 0.982
    for s, a0, R, size in (("HARBOUR  RADIAL", 90, 0.842, 0.026), ("185/70 R14  88H", 205, 0.842, 0.019), ("STEEL BELTED  TUBELESS", -30, 0.842, 0.014)):
        p = text(s, size, (0, 0, 0), "veh.text", "left", None, 0.01)  # reads from outside (+y): x runs to the left
        q = []
        for x, _, z in p.v:
            t = math.radians(a0) - x / (r * R)
            rad = r * R + z
            q.append((rad * math.cos(t), y, rad * math.sin(t)))
        out.append(pressed(q, p.f, "veh.tyre", (0, 1, 0), 0.0016))
    return out


def disc_with_holes(rr, h, n=8):
    """Dished wheel disc with rolled round openings, thick enough to show an edge."""
    a0, a1, rh, rc = rr * 0.90, rr * 0.55, rr * 0.088, rr * 0.755
    dish = lambda q: h * float(np.interp(q / rr, [0.55, 0.66, 0.74, 0.82, 0.90], [0.52, 0.46, 0.47, 0.42, 0.33]))  # noqa: E731
    out = []
    M = 6
    for i in range(n):
        c, w = 2 * math.pi * i / n, math.pi / n
        ring, edge = [], []
        K = 4 * M
        for j in range(K):
            t = 2 * math.pi * (j + 0.5) / K - math.pi / 4
            ring.append((rc + rh * math.cos(t), c + rh * math.sin(t) / rc))
            u, side = (j % M + 0.5) / M * 2 - 1, j // M  # outer edge, one flank, inner edge, other flank
            edge.append([(a0, c + u * w), (rc + (a0 - rc) * -u if u > 0 else rc + (a0 - rc) * -u, c + w), (a1, c - u * w), (rc + (rc - a1) * u if u < 0 else rc + (a0 - rc) * u, c - w)][side])
        pts = lambda L, lift=0.0: [(q * math.cos(t), dish(q) + lift, q * math.sin(t)) for q, t in L]  # noqa: E731
        lip = [(rc + (q - rc) * 1.22, c + (t - c) * 1.22) for q, t in ring]
        back = [(rc + (q - rc) * 0.97, c + (t - c) * 0.97) for q, t in ring]
        v = pts(edge) + pts(lip) + pts(ring, 0.0022) + pts(back, -0.006)
        f = [(k * K + j, k * K + (j + 1) % K, (k + 1) * K + (j + 1) % K, (k + 1) * K + j) for k in range(3) for j in range(K)]
        f = [q if face_normal(v, q)[1] > -1e-9 or q[0] >= 2 * K else q[::-1] for q in f]
        out.append(Piece(v, f, "veh.steel", angle=70))
    out.append(lathe([(a1 * 1.02, dish(a1) - 0.0005), (rr * 0.40, h * 0.50)], 48, "veh.steel"))
    for i in range(5):  # wheel nuts round the cap
        t = 2 * math.pi * (i + 0.5) / 5
        out.append(lathe([(0.011, 0), (0.0105, 0.012), (0.006, 0.015), (0.001, 0.0155)], 6, "veh.steel", at=(rr * 0.665 * math.cos(t), h * 0.46, rr * 0.665 * math.sin(t)), angle=20))
    return out


# ------------------------------------------------------------------------------------------------ people and seats
def person(at, shirt="veh.shirt", hair="veh.hair", drive=None, lean=0.0, detail=1):
    """Seated figure; `at` is the seat point (top of the cushion, back edge). `drive` = steering wheel centre."""
    x, y, z = at
    s = (11, 7) if detail else (7, 5)
    o = [ellipsoid((0.25, 0.40, 0.62), (x + 0.07 + lean * 0.2, y, z + 0.30), shirt, *s, rot=roty(lean - 0.12)),
         ellipsoid((0.24, 0.46, 0.20), (x + 0.03 + lean * 0.5, y, z + 0.52), shirt, *s),
         tube([(x + 0.03 + lean * 0.6, y, z + 0.56), (x + 0.06 + lean * 0.7, y, z + 0.70)], 0.055, "veh.skin", 7),
         ellipsoid((0.195, 0.155, 0.235), (x + 0.08 + lean * 0.75, y, z + 0.76), "veh.skin", *s),
         ellipsoid((0.205, 0.172, 0.20), (x + 0.055 + lean * 0.75, y, z + 0.80), hair, *s)]
    if detail:
        o.append(ellipsoid((0.045, 0.03, 0.05), (x + 0.18 + lean * 0.75, y, z + 0.75), "veh.skin", 6, 4))
        o += [tube([(x + 0.06, y + k * 0.09, z + 0.07), (x + 0.42, y + k * 0.11, z + 0.09), (x + 0.55, y + k * 0.11, z - 0.22)], (0.085, 0.07, 0.05), "veh.trousers", 6) for k in (-1, 1)]
    if drive:
        a, b, c = drive
        for k in (-1, 1):
            o.append(tube([(x + 0.03, y + k * 0.20, z + 0.50), (x + 0.17, y + k * 0.26, z + 0.27), (a - 0.05, b + k * 0.165, c + 0.07)], (0.062, 0.05, 0.034), shirt, 6))
            o.append(ellipsoid((0.085, 0.06, 0.075), (a - 0.01, b + k * 0.165, c + 0.08), "veh.skin", 6, 4))
    return o


def seat(at, w, mat="veh.seat", back=0.62, rest=True, seg=2):
    """`at` = top of the cushion at its back edge."""
    x, y, z = at
    o = [rbox((0.50, w, 0.16), (x + 0.24, y, z - 0.07), mat, 0.05, seg),
         rbox((0.13, w * 0.96, back), (x - 0.05 - back * 0.10, y, z + back / 2 - 0.04), mat, 0.045, seg, rot=roty(-0.22))]
    if rest:
        o.append(rbox((0.09, min(w * 0.55, 0.27), 0.17), (x - 0.07 - back * 0.22, y, z + back + 0.075), mat, 0.035, seg, rot=roty(-0.15)))
    return o


def steering(at, tilt=0.5, r=0.185):
    prof = [(r + 0.014 * math.cos(a), 0.014 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 6)]
    o = [lathe(prof, 18, "veh.trim", "x", angle=80), rbox((0.03, 2 * r, 0.03), (0.01, 0, 0), "veh.trim", 0.008, 1), rbox((0.04, 0.12, 0.10), (0.01, 0, -0.01), "veh.trim", 0.015, 1),
         tube([(0, 0, 0), (0.35, 0, -0.02)], 0.025, "veh.trim", 6)]
    return [p.moved(at, rot=roty(tilt)) for p in o]


# ------------------------------------------------------------------------------------------------ shared outside parts
def seal(S, view, poly, mat="veh.rubber", w=0.020, h=0.007, step=0.2):
    P, N = on_surface(S, view, poly, True, step)
    return sweep(P, N, strip(w, h), mat, True)


def line(S, view, pts, paint, closed=False, step=0.18, **k):
    P, N = on_surface(S, view, pts, closed, step)
    return shutline(P, N, paint, closed, **k)


def bead(S, view, pts, mat, w=0.03, h=0.012, step=0.12):
    P, N = on_surface(S, view, pts, False, step)
    return sweep(P, N, strip(w, h), mat)


def bumper(spec, x0, z, h, out, mat, end=1, n_level=0.35):
    """Moulding wrapped round the nose (end = 1) or tail (-1), from the wheel arch forward, following the plan of the body."""
    sh = shell(spec, 1)
    ring_n = 2 * (8 + 18) + 4 * 6
    lv = min(range(len(spec["levels"])), key=lambda i: abs(spec["levels"][i][0] - n_level))
    r = [Vector(sh.v[lv * ring_n + i]) for i in range(ring_n)]
    pts = [p for p in r if p.x * end > x0 * end]
    pts.sort(key=lambda p: math.atan2(p.y, (p.x - (x0 - end * 0.3)) * end))
    P = [Vector((p.x, p.y, z)) for p in pts]
    # even out the spacing a little and shape the ends
    N = []
    for i in range(len(P)):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        n = Vector((t.y, -t.x, 0))
        n = n if n.x * end >= -1e-3 or n.dot(P[i] - Vector((x0, 0, z))) > 0 else -n
        if n.dot(P[i] - Vector((x0 - end * 0.3, 0, z))) < 0:
            n = -n
        N.append(n.normalized())
    a = h / 2
    prof = [(-a, -0.05), (-a, out * 0.72), (-a * 0.72, out), (a * 0.62, out), (a, out * 0.66), (a, -0.05)]
    return sweep(P, N, prof, mat, angle=30)


def lamp_unit(S, cx, y0, y1, z0, z1, depth, lit=True, bowls=1):
    """Headlamp seen from the front: chrome bowls with a bulb, sunk in the body behind a clear lens."""
    x, _ = S.hit("front", 0.5 * (y0 + y1), 0.5 * (z0 + z1))
    x = x.x
    o = []
    w = (y1 - y0) / bowls
    for i in range(bowls):
        yc, zc, r = y0 + w * (i + 0.5), 0.5 * (z0 + z1), 0.5 * min(w, z1 - z0) * 0.97
        prof = [(r * t, -depth * 0.72 * (1 - t * t)) for t in (0.12, 0.4, 0.7, 0.9, 1.0)]
        o.append(lathe(prof, 16, "veh.reflector", "x", (x - 0.012, yc, zc), angle=60))
        o.append(ellipsoid((0.030, 0.026, 0.026), (x - depth * 0.55, yc, zc), "veh.bulb", 8, 5))
        o.append(lathe([(r * 0.30, -depth * 0.33), (r * 0.26, -depth * 0.28), (0.001, -depth * 0.27)], 10, "veh.reflector", "x", (x - 0.012, yc, zc)))  # bulb shield
    o.append(rbox((0.004, y1 - y0, z1 - z0), (x - depth * 0.80, 0.5 * (y0 + y1), 0.5 * (z0 + z1)), "veh.reflector", 0))  # bright back plate in the corners
    # chrome surround at the lens
    fr = rounded([(y0, z0), (y1, z0), (y1, z1), (y0, z1)], 0.012, 2)
    o.append(sweep([Vector((x - 0.012, a, b)) for a, b in fr], [Vector((1, 0, 0))] * len(fr), [(-0.006, -0.02), (-0.006, 0.0), (0.006, 0.0), (0.006, -0.02)], "veh.chrome", True))
    return o


def plates(at_f, at_r, w=0.46, h=0.115):
    """Hong Kong style: white in front, yellow behind, black letters. Several numbers, so no two neighbours share one."""
    base, texts = [], []
    for at, face, mat in ((at_f, "front", "veh.plateF"), (at_r, "rear", "veh.plateR")):
        d = 1 if face == "front" else -1
        base += [rbox((0.012, w + 0.03, h + 0.03), at, "veh.plastic", 0.004, 1), rbox((0.010, w, h), (at[0] + d * 0.004, at[1], at[2]), mat, 0.003, 1)]
    for s in PLATES:
        texts.append([text(s, h * 0.66, (at[0] + d * 0.0098, at[1], at[2]), "veh.text", face, w * 0.88, 0.012)
                      for at, face, d in ((at_f, "front", 1), (at_r, "rear", -1))])
    return base, texts


def mirror_unit(at, mat, size=(0.10, 0.19, 0.125), stalk=0.10):
    x, y, z = at
    return [rbox(size, (x, y + size[1] / 2 + stalk * 0.45, z + 0.02), mat, 0.035, 3), rbox((0.06, stalk + 0.05, 0.035), (x + 0.01, y + stalk * 0.2, z - 0.02), mat, 0.012, 1),
            rbox((0.008, size[1] * 0.86, size[2] * 0.80), (x - size[0] / 2 - 0.001, y + size[1] / 2 + stalk * 0.45, z + 0.02), "veh.mirror", 0.003, 1)]


# ------------------------------------------------------------------------------------------------ cars
def car(c):
    paint, roof = "veh.paint", c.get("roof", "veh.paint")
    ax, rx, wr = c["axF"], c["axR"], 0.32
    tub = dict(levels=c["tub"], zb=0.20, zt=smooth_table(c["deck"]), rf=c.get("rf", 0.16), rr=c.get("rr", 0.15), cf=c["cf"], cr=c["cr"], taper=c.get("taper", 0.05),
               edge=c.get("edge", 0.05), crown=smooth_table(c["bonnet"]), top=paint, mats=lambda t: "veh.plastic" if t < c["sill"] else paint)
    zr = c["roofZ"]
    cab = dict(levels=c["cab"], zb=0.86, zt=lambda x: zr - 0.035 - 0.012 * abs((x + 0.5) / 0.6) ** 2 * (0.3 if abs(x + 0.5) < 1.6 else 1) * 0.5, rf=c.get("crf", 0.13), rr=c.get("crr", 0.13), cf=0.09, cr=0.06, taper=0.0,
               edge=0.055, crown=lambda x: 0.035, top=roof, mats=lambda t: roof, under="veh.inner")
    S = Surface([shell(tub, 3), shell(cab, 3)])
    SC = Surface([shell(cab, 3)])  # the cabin alone: its lower edge runs down behind the bonnet
    near, far, glass = [], [], []

    # --- body with wheel wells, lamp and grille recesses and the cabin hollowed out
    inner = [(x0 + 0.035, x1 - 0.035) for x0, x1 in [(c["cab"][0][1], c["cab"][0][2])]][0]
    cuts = [prism("side", circle(x, wr + 0.005, wr + c["archGap"]), y0, y1) for x in (ax, rx) for y0, y1 in ((0.52, 1.3), (-1.3, -0.52))]
    cuts += [prism("top", [(-0.93, -0.72), (inner[1] - 0.12, -0.72), (inner[1] - 0.12, 0.72), (-0.93, 0.72)], 0.29, 1.3),
             prism("top", [(inner[0] + 0.1, -0.5), (-0.9, -0.5), (-0.9, 0.5), (inner[0] + 0.1, 0.5)], 0.32, 1.3)]
    nose = c["nose"]
    for (y0, y1, z0, z1) in nose["recess"]:
        x = S.hit("front", (y0 + y1) / 2, (z0 + z1) / 2)[0].x
        cuts.append(prism("end", rounded([(y0, z0), (y1, z0), (y1, z1), (y0, z1)], 0.014, 2), x - nose["depth"], x + 0.4))
    near.append(cut(shell(tub, 2 if kit.FILM else 1), cuts, S))

    ci = dict(cab, levels=[(t, a + 0.045, b - 0.045, h - 0.035) for t, a, b, h in c["cab"]], zb=0.80, zt=lambda x: cab["zt"](x) - 0.03, edge=0.045, crown=lambda x: 0.03,
              rf=0.10, rr=0.10, mats=lambda t: "veh.inner", top="veh.inner")
    cuts = [shell(ci, 0.5)]
    cuts += [prism("side", w, y0, y1) for w in c["side"] for y0, y1 in ((0.2, 1.2), (-1.2, -0.2))]
    cuts += [prism("end", c["front"], 0.0, 2.2), prism("end", c["rear"], -2.6, c.get("rearCut", -0.9))]
    near.append(cut(shell(cab, 1), cuts, SC))

    # --- glass, seals, frames
    for w in c["side"]:
        g = patch(SC, "left", offset2d(w, 0.006), -0.012, "veh.glass", 0.2)
        glass += both(g)
        near += both(seal(SC, "left", w))
        far += both(patch(SC, "left", w, 0.004, "veh.farglass", 0.35))
    for w, view in ((c["front"], "front"), (c["rear"], "rear")):
        glass.append(patch(SC, view, offset2d(w, 0.006), -0.010, "veh.glass", 0.2))
        near.append(seal(SC, view, w, w=0.030, h=0.008, step=0.12))
        if c.get("chromeScreens"):
            near.append(seal(SC, view, offset2d(w, 0.012), "veh.chrome", 0.010, 0.010, 0.12))
        far.append(patch(SC, view, w, 0.004, "veh.farglass", 0.35))
    near += [q for ln in c["frame"] for q in both(line(SC, "left", ln, roof, step=0.14))]

    # --- shut lines, mouldings, handles
    for ln in c["doors"]:
        near += both(line(S, "left", ln, paint))
    for view, ln in c["lids"]:
        near.append(line(S, view, ln, paint, step=0.12))
    for z, x0, x1, w, h, mat in c["mould"]:
        near += both(bead(S, "left", [(x0, z), (x1, z)], mat, w, h))
    for x in (ax, rx):  # rolled arch lips
        P, N = on_surface(S, "left", arc_line(x, wr + 0.005, wr + c["archGap"] + 0.004, 0.25), False, 0.2)
        near += both(sweep(P, N, [(-0.012, -0.012), (-0.010, 0.009), (0.004, 0.011), (0.022, -0.002)], paint, angle=70))
    for x, z in c["handles"]:
        p, n = S.hit("left", x, z)
        near += both(patch(S, "left", rounded([(x - 0.085, z - 0.027), (x + 0.085, z - 0.027), (x + 0.085, z + 0.027), (x - 0.085, z + 0.027)], 0.02, 3), 0.0015, "veh.gap", 0.2))
        near += both(rbox((0.15, 0.018, 0.024), (x, p.y + 0.014, z + 0.006), c["handleMat"], 0.007, 2))
    p, _ = S.hit("left", c["fuel"][0], c["fuel"][1])
    fx, fz = c["fuel"]
    near.append(line(S, "left", rounded([(fx - 0.09, fz - 0.07), (fx + 0.09, fz - 0.07), (fx + 0.09, fz + 0.07), (fx - 0.09, fz + 0.07)], 0.03, 3), paint, True, 0.2))
    near += both_sides(mirror_unit((c["mirror"][0], S.hit("left", c["mirror"][0] - 0.05, c["mirror"][1])[0].y, c["mirror"][1]), c["mirrorMat"]))
    # cowl and wipers
    x = c["cowl"]
    near.append(patch(S, "top", [(x, -0.62), (x + 0.075, -0.64), (x + 0.075, 0.64), (x, 0.62)], 0.002, "veh.plastic", 0.2))
    zb = c["front"][0][1]
    for y0, y1 in ((-0.56, 0.02), (0.02, 0.56)):
        P, N = on_surface(SC, "front", [(y0, zb + 0.010), (y1, zb + 0.055)], False, 0.12)
        near.append(sweep([q + n * 0.012 for q, n in zip(P, N)], N, [(-0.006, -0.012), (-0.004, 0.006), (0.004, 0.006), (0.006, -0.012)], "veh.rubber"))
        P, N = on_surface(SC, "front", [(y0, zb - 0.02), ((y0 + y1) / 2, zb + 0.035)], False, 0.2)
        near.append(sweep([q + n * 0.024 for q, n in zip(P, N)], N, [(-0.008, 0), (-0.005, 0.006), (0.005, 0.006), (0.008, 0)], "veh.plastic"))

    # --- nose
    for y0, y1, z0, z1, bowls in nose["lamps"]:
        for a, b in ((y0, y1), (-y1, -y0)):
            near += lamp_unit(S, 0, a, b, z0, z1, nose["depth"], bowls=bowls)
            q = rounded([(a, z0), (b, z0), (b, z1), (a, z1)], 0.012, 2)
            glass.append(patch(S, "front", q, 0.001, "veh.lens", 0.2))
            far.append(patch(S, "front", q, 0.003, "veh.farlamp", 0.35))
    for y0, y1, z0, z1, mat in nose["patches"]:
        for a, b in ((y0, y1), (-y1, -y0)):
            q = rounded([(a, z0), (b, z0), (b, z1), (a, z1)], 0.012, 2)
            near.append(patch(S, "front", q, 0.004, mat, 0.1))
            near.append(seal(S, "front", q, "veh.rubber", 0.007, 0.007, 0.08))
    for x0, x1, z0, z1, mat in c["corner"]:
        q = rounded([(x0, z0), (x1, z0), (x1, z1), (x0, z1)], 0.012, 2)
        near += both(patch(S, "left", q, 0.016, mat, 0.034))
        near += both(seal(S, "left", q, "veh.rubber", 0.007, 0.007, 0.08))
    y0, y1, z0, z1 = nose["grille"]
    gx = S.hit("front", 0, (z0 + z1) / 2)[0].x
    near.append(rbox((0.01, y1 - y0, z1 - z0), (gx - nose["depth"] * 0.55, 0, (z0 + z1) / 2), "veh.gap", 0))
    nb = nose["bars"]
    for i in range(nb):
        z = z0 + (z1 - z0) * (i + 0.5) / nb
        near.append(rbox((0.03, y1 - y0, (z1 - z0) / nb * 0.42), (gx - 0.030, 0, z), nose["barMat"], 0.004, 1))
    for y in nose["posts"]:
        near.append(rbox((0.02, 0.012, z1 - z0), (gx - 0.036, y, (z0 + z1) / 2), nose["barMat"], 0.003, 1))
    q = rounded([(y0, z0), (y1, z0), (y1, z1), (y0, z1)], 0.014, 2)
    near.append(seal(S, "front", q, nose["frameMat"], 0.016, 0.012, 0.2))
    far.append(patch(S, "front", q, 0.003, "veh.gap", 0.5))
    # --- tail lamps: (y0, y1, z0, z1, material)
    for y0, y1, z0, z1, mat in c["tail"]:
        for a, b in ((y0, y1), (-y1, -y0)):
            q = rounded([(a, z0), (b, z0), (b, z1), (a, z1)], 0.010, 2)
            near.append(patch(S, "rear", q, 0.007, mat, 0.1))
            far.append(patch(S, "rear", q, 0.004, mat, 0.4))
    for y0, y1, z0, z1 in c["tailFrame"]:
        for a, b in ((y0, y1), (-y1, -y0)):
            near.append(seal(S, "rear", rounded([(a, z0), (b, z0), (b, z1), (a, z1)], 0.012, 2), "veh.plastic", 0.016, 0.014, 0.1))
    # --- bumpers, sill, exhaust, plates
    for spec, args in c["bumpers"]:
        b = bumper(tub, *args)
        near.append(b)
        if args[2] > 0.1:
            far.append(b)
    near.append(tube([(rx - 0.4, -0.45, 0.235), (-c["L"] / 2 - 0.015, -0.45, 0.225)], 0.026, "veh.steel", 10))
    near.append(tube([(-c["L"] / 2 - 0.0155, -0.45, 0.225), (-c["L"] / 2 - 0.017, -0.45, 0.225)], 0.021, "veh.gap", 10))
    pf, pr = c["plateF"], c["plateR"]
    fx = c.get("plateFx") or S.hit("front", 0, pf)[0].x
    rxp = c.get("plateRx") or S.hit("rear", 0, pr)[0].x
    base, texts = plates((fx + 0.012, 0, pf), (rxp - 0.012, 0, pr))
    near += base
    # --- cabin
    dz = c.get("seatZ", 0.0)
    sx = c.get("seatX", 0.0)
    wheel_at = (0.32 + sx, -0.36, 0.88 + dz)
    near += seat((-0.36 + sx, -0.36, 0.52 + dz), 0.50) + seat((-0.36 + sx, 0.36, 0.52 + dz), 0.50) + seat((-1.16 + sx * 0.5, 0, 0.55 + dz), 1.0, rest=False)
    near.append(rbox((0.34, 1.36, 0.22), (0.56 + sx, 0, 0.84 + dz), "veh.trim", 0.05, 2))
    near.append(rbox((0.16, 0.36, 0.07), (0.44 + sx, -0.36, 0.955 + dz), "veh.trim", 0.025, 2))
    near.append(rbox((0.004, 0.26, 0.05), (0.359 + sx, -0.36, 0.945 + dz), "veh.dial", 0, 0))
    near += steering(wheel_at)
    near += person((-0.34 + sx, -0.36, 0.52 + dz), drive=wheel_at)
    near.append(rbox((0.03, 0.22, 0.055), (0.13 + c.get("rvm", 0), 0, zr - 0.12), "veh.trim", 0.01, 1))
    for q in c.get("extra", []):
        near += q(S)
    # --- far body: the same shells, coarse and uncut
    far += [shell(dict(tub), 0.5), shell(dict(cab), 0.5)]
    for x in (ax, rx):
        far += both(patch(S, "left", [p for p in arc_line(x, wr, wr + c["archGap"], 0.24, 10)], 0.004, "veh.gap", 0.3))
        far += both(lathe([(0.32, 0.70), (0.32, 0.925), (0.21, 0.93)], 14, "veh.tyre", at=(x, -0.03, wr)))
        far += both(lathe([(0.21, 0.932), (0.002, 0.925)], 10, "veh.steel", at=(x, -0.03, wr)))
    far += c["farExtra"]
    y0, y1, z0, z1, _ = nose["lamps"][0]
    ym, zm = (y0 + y1) / 2, (z0 + z1) / 2
    return near + glass, far, wheel(c["wheel"]), texts, {"axles": [ax, rx, c["track"], wr], "head": [S.hit("front", ym, zm)[0].x, ym, zm]}


def both_sides(ps):
    return [q for p in ps for q in both(p)]


def taxi():
    L = 4.5

    def sign(S):
        z = S.hit("top", -0.42, 0)[0].z
        o = [rbox((0.16, 0.50, 0.028), (-0.42, 0, z + 0.012), "veh.plastic", 0.01, 1), rbox((0.145, 0.60, 0.135), (-0.42, 0, z + 0.093), "veh.sign", 0.028, 3)]
        for face, d in (("front", 1), ("rear", -1)):
            # red letters low enough on the opal box to keep a clear margin all round
            o.append(text("TAXI", 0.062, (-0.42 + d * 0.0738, d * 0.105, z + 0.093), "veh.signText", face, 0.25, 0.012, res=2))
            o.append(hanzi("的士", 0.082, (-0.42 + d * 0.0738, d * -0.150, z + 0.093), "veh.signText", face))
        o.append(tube([(-1.02, 0.45, z - 0.03), (-1.22, 0.45, z + 0.40)], 0.0035, "veh.steel", 5))  # radio aerial
        # for-hire flag behind the windscreen, meter on the dash, LPG and seat-count marks
        o += [rbox((0.02, 0.13, 0.055), (0.47, 0.34, 1.02), "veh.hire", 0.006, 1), rbox((0.09, 0.17, 0.06), (0.50, 0.02, 1.0), "veh.trim", 0.01, 1),
              rbox((0.003, 0.12, 0.03), (0.453, 0.02, 1.003), "veh.dial", 0, 0)]
        o.append(patch(S, "rear", circle(-0.52, 0.86, 0.045, 16), 0.002, "veh.greenmark", 0.2))
        for y in (0.0,):
            p, n = S.hit("left", 0.55, 0.70)
            o.append(text("TAXI", 0.075, (0.40, p.y + 0.007, 0.70), "veh.white", "left", 0.30, 0.01))
            o.append(hanzi("的士", 0.105, (0.40, p.y + 0.007, 0.815), "veh.white", "left", 0.085))
            o.append(hanzi("的士", 0.105, (0.40, -p.y - 0.007, 0.815), "veh.white", "right", 0.085))
            o.append(text("TAXI", 0.075, (0.40, -p.y - 0.007, 0.70), "veh.white", "right", 0.30, 0.01))
        return o

    side1 = rounded([(0.515, 0.965), (0.02, 1.385), (-0.255, 1.395), (-0.255, 0.965)], (0.03, 0.05, 0.03, 0.02), 3)
    side2 = rounded([(-0.36, 0.965), (-0.36, 1.395), (-0.90, 1.385), (-0.90, 0.965)], (0.02, 0.03, 0.03, 0.02), 3)
    side3 = rounded([(-0.945, 0.97), (-0.945, 1.38), (-1.05, 1.36), (-1.20, 0.97)], (0.02, 0.03, 0.03, 0.02), 3)
    c = dict(
        L=L, axF=1.36, axR=-1.31, track=0.745, archGap=0.052, sill=0.10, cf=0.055, cr=0.05, taper=0.045, edge=0.045,
        tub=[(0, -2.13, 2.10, 0.79), (0.06, -2.19, 2.17, 0.838), (0.18, -2.225, 2.215, 0.855), (0.40, -2.24, 2.235, 0.870), (0.58, -2.245, 2.24, 0.875),
             (0.66, -2.245, 2.24, 0.872), (0.70, -2.242, 2.236, 0.864), (0.86, -2.235, 2.222, 0.853), (1.0, -2.22, 2.20, 0.838)],
        deck=[(-2.3, 0.955), (-1.7, 0.965), (0.7, 0.945), (1.5, 0.895), (2.3, 0.80)], bonnet=[(-2.3, 0.012), (-1.6, 0.025), (0.7, 0.035), (1.7, 0.035), (2.3, 0.02)],
        cab=[(0, -1.60, 0.83, 0.815), (0.20, -1.54, 0.70, 0.795), (0.55, -1.36, 0.40, 0.738), (0.85, -1.20, 0.15, 0.688), (1.0, -1.10, 0.02, 0.655)],
        roofZ=1.50, roof="veh.roof", sideNames=0,
        side=[side1, side2, side3],
        front=rounded([(-0.665, 0.960), (0.665, 0.960), (0.555, 1.385), (-0.555, 1.385)], 0.05, 4),
        rear=rounded([(-0.645, 0.985), (0.645, 0.985), (0.545, 1.375), (-0.545, 1.375)], 0.05, 4), chromeScreens=True, rearCut=-0.95,
        frame=[rounded([(0.585, 0.955), (0.010, 1.425), (-1.05, 1.425), (-1.265, 0.955)], (0, 0.06, 0.06, 0), 4), [(-0.307, 0.955), (-0.307, 1.425)]],
        doors=[rounded([(0.80, 0.90), (0.80, 0.30), (-0.307, 0.30)], (0, 0.05, 0), 4), [(-0.307, 0.905), (-0.307, 0.285)],
               rounded([(-0.307, 0.30), (-0.88, 0.30), (-0.965, 0.60), (-1.14, 0.80), (-1.14, 0.905)], (0, 0.05, 0.1, 0.06, 0), 4)],
        lids=[("top", rounded([(0.87, 0.715), (2.10, 0.665), (2.10, -0.665), (0.87, -0.715)], (0, 0.05, 0.05, 0), 4)),
              ("top", [(-1.56, 0.70), (-2.19, 0.665)]), ("top", [(-1.56, -0.70), (-2.19, -0.665)]),
              ("rear", rounded([(0.665, 0.905), (0.665, 0.815), (0.375, 0.815), (0.375, 0.545), (-0.375, 0.545), (-0.375, 0.815), (-0.665, 0.815), (-0.665, 0.905)], 0.02, 2))],
        mould=[(0.560, 0.925, -0.86, 0.042, 0.012, "veh.rubber"), (0.560, 2.03, 1.77, 0.042, 0.012, "veh.rubber"), (0.560, -1.74, -2.06, 0.042, 0.012, "veh.rubber"),
               (0.957, 0.66, -1.40, 0.018, 0.008, "veh.chrome")],
        handles=[(-0.185, 0.795), (-1.00, 0.795)], handleMat="veh.chrome", fuel=(-1.72, 0.80), mirror=(0.60, 0.985), mirrorMat="veh.plastic", cowl=0.80,
        nose=dict(depth=0.075, recess=[(0.375, 0.655, 0.585, 0.735), (-0.655, -0.375, 0.585, 0.735), (-0.350, 0.350, 0.585, 0.735)],
                  lamps=[(0.378, 0.652, 0.588, 0.732, 1)], patches=[], grille=(-0.350, 0.350, 0.585, 0.735), bars=5, barMat="veh.chrome", frameMat="veh.chrome", posts=[]),
        corner=[(2.045, 2.175, 0.592, 0.728, "veh.amber")],
        tail=[(0.395, 0.485, 0.60, 0.795, "veh.clear"), (0.489, 0.600, 0.60, 0.795, "veh.amber"), (0.604, 0.735, 0.70, 0.795, "veh.brake"), (0.604, 0.735, 0.60, 0.696, "veh.tail")],
        tailFrame=[(0.392, 0.738, 0.597, 0.798)],
        bumpers=[(0, (1.78, 0.445, 0.155, 0.050, "veh.plastic", 1)), (0, (-1.74, 0.445, 0.155, 0.050, "veh.plastic", -1)),
                 (0, (1.78, 0.470, 0.030, 0.058, "veh.rubber", 1)), (0, (-1.74, 0.470, 0.030, 0.058, "veh.rubber", -1))],
        plateF=0.440, plateFx=2.293, plateR=0.690, wheel="cap", extra=[sign],
        farExtra=[rbox((0.145, 0.60, 0.135), (-0.42, 0, 1.59), "veh.sign", 0.02, 1)])
    return car(c)


def saloon():
    side1 = rounded([(0.56, 0.935), (-0.03, 1.325), (-0.285, 1.345), (-0.285, 0.935)], (0.03, 0.08, 0.03, 0.02), 4)
    side2 = rounded([(-0.385, 0.935), (-0.385, 1.345), (-0.86, 1.325), (-1.20, 1.12), (-1.20, 0.95)], (0.02, 0.03, 0.10, 0.10, 0.03), 4)
    c = dict(
        L=4.7, axF=1.40, axR=-1.34, track=0.77, archGap=0.040, sill=0.09, cf=0.13, cr=0.10, taper=0.075, edge=0.06, rf=0.24, rr=0.22,
        tub=[(0, -2.18, 2.14, 0.80), (0.07, -2.28, 2.25, 0.862), (0.20, -2.325, 2.31, 0.880), (0.42, -2.345, 2.345, 0.895), (0.60, -2.35, 2.35, 0.900),
             (0.76, -2.34, 2.325, 0.889), (0.90, -2.325, 2.28, 0.868), (1.0, -2.31, 2.23, 0.848)],
        deck=[(-2.4, 0.935), (-1.8, 0.955), (0.6, 0.915), (1.4, 0.855), (1.9, 0.795), (2.4, 0.69)], bonnet=[(-2.4, 0.015), (-1.6, 0.03), (0.7, 0.045), (1.7, 0.05), (2.3, 0.03)],
        cab=[(0, -1.82, 1.02, 0.825), (0.20, -1.72, 0.84, 0.800), (0.55, -1.42, 0.46, 0.732), (0.85, -1.14, 0.12, 0.672), (1.0, -0.98, -0.06, 0.632)],
        roofZ=1.45, crf=0.17, crr=0.17,
        side=[side1, side2],
        front=rounded([(-0.655, 0.945), (0.655, 0.945), (0.525, 1.330), (-0.525, 1.330)], 0.06, 4),
        rear=rounded([(-0.630, 0.985), (0.630, 0.985), (0.505, 1.320), (-0.505, 1.320)], 0.06, 4), rearCut=-0.85,
        frame=[rounded([(0.72, 0.925), (0.02, 1.372), (-0.90, 1.372), (-1.29, 1.13), (-1.29, 0.925)], (0, 0.10, 0.12, 0.08, 0), 4), [(-0.335, 0.925), (-0.335, 1.372)]],
        doors=[rounded([(0.86, 0.86), (0.86, 0.30), (-0.335, 0.30)], (0, 0.08, 0), 4), [(-0.335, 0.875), (-0.335, 0.285)],
               rounded([(-0.335, 0.30), (-0.92, 0.30), (-1.0, 0.60), (-1.17, 0.78), (-1.17, 0.875)], (0, 0.06, 0.1, 0.06, 0), 4)],
        lids=[("top", rounded([(1.02, 0.72), (2.06, 0.60), (2.06, -0.60), (1.02, -0.72)], (0, 0.10, 0.10, 0), 5)),
              ("top", [(-1.80, 0.70), (-2.24, 0.62)]), ("top", [(-1.80, -0.70), (-2.24, -0.62)]),
              ("rear", rounded([(0.62, 0.87), (0.62, 0.845), (0.385, 0.845), (0.385, 0.565), (-0.385, 0.565), (-0.385, 0.845), (-0.62, 0.845), (-0.62, 0.87)], 0.02, 2))],
        mould=[(0.545, 0.93, -0.92, 0.050, 0.011, "veh.paint"), (0.925, 0.74, -1.30, 0.014, 0.007, "veh.chrome")],
        handles=[(-0.215, 0.765), (-1.045, 0.765)], handleMat="veh.paint", fuel=(-1.76, 0.78), mirror=(0.70, 0.945), mirrorMat="veh.paint", cowl=0.98,
        nose=dict(depth=0.085, recess=[(0.315, 0.625, 0.570, 0.685), (-0.625, -0.315, 0.570, 0.685), (-0.275, 0.275, 0.575, 0.690)],
                  lamps=[(0.318, 0.622, 0.573, 0.682, 2)], patches=[(0.42, 0.56, 0.335, 0.395, "veh.clear")], grille=(-0.275, 0.275, 0.575, 0.690), bars=4, barMat="veh.gapbar", frameMat="veh.chrome", posts=[]),
        corner=[(2.00, 2.16, 0.578, 0.676, "veh.amber")],
        tail=[(0.400, 0.500, 0.650, 0.815, "veh.clear"), (0.504, 0.700, 0.735, 0.815, "veh.brake"), (0.504, 0.700, 0.650, 0.731, "veh.tail")],
        tailFrame=[(0.397, 0.703, 0.647, 0.818)],
        bumpers=[(0, (1.80, 0.420, 0.230, 0.028, "veh.paint", 1)), (0, (-1.74, 0.430, 0.230, 0.030, "veh.paint", -1)),
                 (0, (1.80, 0.485, 0.028, 0.036, "veh.rubber", 1)), (0, (-1.74, 0.495, 0.028, 0.038, "veh.rubber", -1))],
        plateF=0.420, plateFx=2.385, plateR=0.705, wheel="alloy7", farExtra=[], seatX=0.02, seatZ=-0.035)
    return car(c)


def estate():
    side1 = rounded([(0.53, 0.945), (-0.03, 1.330), (-0.285, 1.350), (-0.285, 0.945)], (0.03, 0.08, 0.03, 0.02), 4)
    side2 = rounded([(-0.385, 0.945), (-0.385, 1.350), (-1.10, 1.345), (-1.16, 0.955)], (0.02, 0.03, 0.04, 0.03), 4)
    side3 = rounded([(-1.25, 0.96), (-1.20, 1.34), (-1.76, 1.31), (-1.93, 0.98)], (0.03, 0.04, 0.06, 0.03), 4)

    def rails(S):
        o = []
        for y in (0.54, -0.54):
            z = S.hit("top", -0.8, y)[0].z
            o.append(tube([(0.0, y, z - 0.02), (-0.10, y, z + 0.035), (-0.75, y, z + 0.042), (-1.50, y, z + 0.035), (-1.62, y, z - 0.03)], 0.011, "veh.plastic", 6))
        return o

    c = dict(
        L=4.6, axF=1.38, axR=-1.30, track=0.76, archGap=0.040, sill=0.13, cf=0.12, cr=0.06, taper=0.06, edge=0.055, rf=0.22, rr=0.16,
        tub=[(0, -2.16, 2.10, 0.79), (0.07, -2.25, 2.21, 0.852), (0.20, -2.285, 2.265, 0.870), (0.42, -2.30, 2.295, 0.885), (0.60, -2.30, 2.30, 0.890),
             (0.76, -2.29, 2.28, 0.880), (0.90, -2.275, 2.24, 0.862), (1.0, -2.26, 2.20, 0.845)],
        deck=[(-2.4, 0.945), (0.6, 0.925), (1.4, 0.870), (1.9, 0.815), (2.4, 0.715)], bonnet=[(-2.4, 0.015), (-1.6, 0.03), (0.7, 0.045), (1.7, 0.05), (2.3, 0.03)],
        cab=[(0, -2.235, 0.99, 0.825), (0.20, -2.20, 0.81, 0.802), (0.55, -2.09, 0.44, 0.738), (0.85, -1.97, 0.12, 0.684), (1.0, -1.88, -0.05, 0.650)],
        roofZ=1.45, crf=0.17, crr=0.14,
        side=[side1, side2, side3],
        front=rounded([(-0.655, 0.955), (0.655, 0.955), (0.535, 1.335), (-0.535, 1.335)], 0.06, 4),
        rear=rounded([(-0.640, 0.985), (0.640, 0.985), (0.565, 1.315), (-0.565, 1.315)], 0.05, 4), rearCut=-1.75,
        frame=[rounded([(0.69, 0.935), (0.02, 1.377), (-1.155, 1.377), (-1.215, 0.935)], (0, 0.10, 0.05, 0), 4), [(-0.335, 0.935), (-0.335, 1.377)]],
        doors=[rounded([(0.85, 0.87), (0.85, 0.30), (-0.335, 0.30)], (0, 0.08, 0), 4), [(-0.335, 0.885), (-0.335, 0.285)],
               rounded([(-0.335, 0.30), (-0.88, 0.30), (-0.965, 0.60), (-1.17, 0.78), (-1.17, 0.885)], (0, 0.06, 0.1, 0.06, 0), 4)],
        lids=[("top", rounded([(1.00, 0.72), (2.03, 0.61), (2.03, -0.61), (1.00, -0.72)], (0, 0.10, 0.10, 0), 5)),
              ("rear", rounded([(0.66, 0.90), (0.60, 0.85), (0.60, 0.575), (-0.60, 0.575), (-0.60, 0.85), (-0.66, 0.90)], 0.03, 2)),
              ("rear", rounded([(0.70, 0.965), (0.610, 1.365), (-0.610, 1.365), (-0.70, 0.965)], (0, 0.05, 0.05, 0), 4))],
        mould=[(0.560, 0.92, -0.88, 0.060, 0.012, "veh.rubber"), (0.935, 0.70, -1.98, 0.014, 0.007, "veh.rubber")],
        handles=[(-0.215, 0.775), (-1.045, 0.775)], handleMat="veh.plastic", fuel=(-1.76, 0.78), mirror=(0.68, 0.955), mirrorMat="veh.plastic", cowl=0.95,
        nose=dict(depth=0.085, recess=[(0.325, 0.625, 0.585, 0.715), (-0.625, -0.325, 0.585, 0.715), (-0.285, 0.285, 0.600, 0.705)],
                  lamps=[(0.328, 0.622, 0.588, 0.712, 1)], patches=[], grille=(-0.285, 0.285, 0.600, 0.705), bars=3, barMat="veh.plastic", frameMat="veh.plastic", posts=[0.0]),
        corner=[(1.96, 2.12, 0.592, 0.706, "veh.amber")],
        tail=[(0.625, 0.745, 0.800, 0.895, "veh.brake"), (0.625, 0.745, 0.715, 0.796, "veh.amber"), (0.625, 0.745, 0.600, 0.711, "veh.tail")],
        tailFrame=[(0.622, 0.748, 0.597, 0.898)],
        bumpers=[(0, (1.78, 0.420, 0.230, 0.030, "veh.plastic", 1)), (0, (-1.70, 0.440, 0.230, 0.040, "veh.plastic", -1))],
        plateF=0.420, plateFx=2.337, plateR=0.690, wheel="alloy5", farExtra=[], seatX=0.02, seatZ=-0.03, extra=[rails])
    return car(c)


def minibus():
    """16-19 seat public light bus: cream, red roof and band (the red kind sets its own route), roof sign, sliding door on the kerb side."""
    L, z0, zt = 6.2, 0.30, 2.50
    T = lambda z: (z - z0) / (zt - 0.11 - z0)  # noqa: E731
    rows = [(0.30, -3.00, 3.00, 0.955), (0.42, -3.06, 3.07, 1.000), (0.62, -3.085, 3.095, 1.014), (0.98, -3.095, 3.085, 1.022), (1.10, -3.095, 3.055, 1.022),
            (1.30, -3.09, 2.985, 1.018), (1.70, -3.07, 2.83, 1.000), (2.02, -3.05, 2.70, 0.975), (2.14, -3.04, 2.65, 0.962), (2.39, -3.01, 2.52, 0.925)]
    lev = [(T(z), a, b, h) for z, a, b, h in rows]
    band = lambda t: "veh.plastic" if t < T(0.42) else "veh.roof" if T(0.98) < t < T(1.10) or t > T(2.14) else "veh.paint"  # noqa: E731
    spec = dict(levels=lev, zb=z0, zt=lambda x: zt, rf=0.24, rr=0.17, cf=0.10, cr=0.05, taper=0.02, edge=0.11, crown=lambda x: 0.07, top="veh.roof", mats=band)
    S = Surface([shell(spec, 3)])
    ax, rx, wr = 2.02, -1.52, 0.35
    near, far, glass = [], [], []
    zb, zh = 1.225, 1.985
    right = [rounded([(2.52, zb), (2.27, zh), (1.62, zh), (1.62, zb)], (0.05, 0.08, 0.04, 0.03), 4)]
    left = [rounded([(2.52, zb), (2.27, zh), (1.78, zh), (1.78, zb)], (0.05, 0.08, 0.04, 0.03), 4), rounded([(1.60, 1.12), (1.60, zh), (0.86, zh), (0.86, 1.12)], 0.05, 4)]
    n = 4
    for lst, x1 in ((right, 1.53), (left, 0.73)):
        k = n if lst is right else 3
        w = (x1 + 2.86) / k
        for i in range(k):
            a = x1 - i * w
            lst.append(rounded([(a, zb), (a, zh), (a - w + 0.075, zh), (a - w + 0.075, zb)], 0.045, 4))
    front = rounded([(-0.88, 1.175), (0.88, 1.175), (0.80, 2.085), (-0.80, 2.085)], 0.08, 5)
    rear = rounded([(-0.76, 1.32), (0.76, 1.32), (0.72, 1.975), (-0.72, 1.975)], 0.07, 5)
    ci = dict(spec, levels=[(t, a + 0.05, b - 0.06, h - 0.045) for t, a, b, h in lev if t > T(0.95)], zb=0.74, zt=lambda x: zt - 0.03, edge=0.10, crown=lambda x: 0.06,
              rf=0.19, rr=0.13, mats=lambda t: "veh.liner", top="veh.liner", under="veh.floor")
    l0 = ci["levels"][0]
    ci["levels"] = [(0.0, *l0[1:])] + [((z0 + t * (zt - 0.11 - z0) - 0.74) / (zt - 0.03 - 0.10 - 0.74), a, b, h) for t, a, b, h in ci["levels"]]
    lampy = [(0.545, 0.845, 0.640, 0.800)]
    cuts = [shell(ci, 0.5)]
    cuts += [prism("side", circle(x, wr, wr + 0.055, 34), y0, y1) for x in (ax, rx) for y0, y1 in ((0.62, 1.4), (-1.4, -0.62))]
    cuts += [prism("side", w, 0.5, 1.4) for w in left] + [prism("side", w, -1.4, -0.5) for w in right]
    cuts += [prism("end", front, 1.9, 3.6), prism("end", rear, -3.6, -2.4)]
    for y0, y1, a, b in [(p[0], p[1], p[2], p[3]) for p in lampy] + [(-p[1], -p[0], p[2], p[3]) for p in lampy] + [(-0.50, 0.50, 0.66, 0.78)]:
        x = S.hit("front", (y0 + y1) / 2, (a + b) / 2)[0].x
        cuts.append(prism("end", rounded([(y0, a), (y1, a), (y1, b), (y0, b)], 0.02, 2), x - 0.08, x + 0.4))
    near.append(cut(shell(spec, 1), cuts, S))
    for view, wins in (("left", left), ("right", right)):
        for w in wins:
            glass.append(patch(S, view, offset2d(w, 0.006), -0.012, "veh.glass", 0.35))
            near.append(seal(S, view, w, w=0.026, h=0.007, step=0.3))
            far.append(patch(S, view, w, 0.004, "veh.farlit", 0.5))
        for w in wins[1 if view == "right" else 2:]:  # slider: every saloon window has a divided top light
            xs = [p[0] for p in w]
            near.append(bead(S, view, [(min(xs) + 0.01, 1.72), (max(xs) - 0.01, 1.72)], "veh.rubber", 0.022, 0.006, 0.6))
    for w, view in ((front, "front"), (rear, "rear")):
        glass.append(patch(S, view, offset2d(w, 0.006), -0.010, "veh.glass", 0.3))
        near.append(seal(S, view, w, w=0.040, h=0.010, step=0.2))
        far.append(patch(S, view, w, 0.004, "veh.farglass" if view == "front" else "veh.farlit", 0.5))
    # doors: driver's on the right, sliding door with its rail on the left
    for paint, z_a, z_b in (("veh.paint", 0.42, 2.10),):
        near.append(line(S, "left", rounded([(1.70, z_a), (1.70, 2.075), (0.76, 2.075), (0.76, z_a)], 0.05, 3), paint, True, 0.3))
        near.append(line(S, "right", rounded([(1.56, 0.80), (1.56, 2.075), (2.34, 2.075), (2.66, 1.18), (2.62, 0.80)], (0.02, 0.06, 0.08, 0.10, 0.05), 4), paint, True, 0.25))
    near.append(bead(S, "left", [(0.70, 1.135), (-0.75, 1.135)], "veh.steel", 0.030, 0.012, 0.5))
    near.append(bead(S, "left", [(0.62, 0.44), (-1.05, 0.44)], "veh.plastic", 0.045, 0.012, 0.5))
    near.append(bead(S, "right", [(1.55, 0.44), (-1.05, 0.44)], "veh.plastic", 0.045, 0.012, 0.5))
    p, _ = S.hit("left", 0.86, 0.93)
    near += [rbox((0.05, 0.03, 0.19), (0.845, p.y + 0.018, 0.86), "veh.chrome", 0.012, 2)]
    p, _ = S.hit("right", 1.66, 1.05)
    near.append(rbox((0.15, 0.024, 0.03), (1.68, p.y - 0.014, 0.93), "veh.plastic", 0.008, 2))
    near.append(line(S, "rear", rounded([(0.82, 0.62), (0.82, 2.06), (-0.82, 2.06), (-0.82, 0.62)], 0.06, 3), "veh.paint", True, 0.3))
    near.append(line(S, "front", rounded([(-0.78, 0.84), (-0.74, 1.09), (0.74, 1.09), (0.78, 0.84)], 0.05, 3), "veh.paint", True, 0.3))  # service flap under the screen
    for x in (ax, rx):
        P, N = on_surface(S, "left", arc_line(x, wr, wr + 0.06, 0.34, 20), False, 0.3)
        near += both(sweep(P, N, [(-0.014, -0.012), (-0.012, 0.012), (0.006, 0.014), (0.030, -0.002)], "veh.paint", angle=70))
    for y0, y1 in ((-0.70, 0.04), (0.04, 0.70)):
        P, N = on_surface(S, "front", [(y0, 1.20), (y1, 1.27)], False, 0.2)
        near.append(sweep([q + n * 0.014 for q, n in zip(P, N)], N, [(-0.008, -0.013), (-0.005, 0.008), (0.005, 0.008), (0.008, -0.013)], "veh.rubber"))
        P, N = on_surface(S, "front", [(y0, 1.14), ((y0 + y1) / 2, 1.235)], False, 0.3)
        near.append(sweep([q + n * 0.028 for q, n in zip(P, N)], N, [(-0.010, 0), (-0.006, 0.008), (0.006, 0.008), (0.010, 0)], "veh.plastic"))
    # nose
    for y0, y1, a, b in lampy:
        for u, w in ((y0, y1), (-y1, -y0)):
            q = rounded([(u, a), (w, a), (w, b), (u, b)], 0.02, 2)
            near += lamp_unit(S, 0, u, w, a, b, 0.08)
            glass.append(patch(S, "front", q, 0.001, "veh.lens", 0.2))
            far.append(patch(S, "front", q, 0.004, "veh.farlamp", 0.5))
            q = rounded([(u, 0.575), (w, 0.575), (w, 0.628), (u, 0.628)], 0.01, 2)
            near.append(patch(S, "front", q, 0.004, "veh.amber", 0.15))
    gx = S.hit("front", 0, 0.72)[0].x
    near.append(rbox((0.01, 0.99, 0.12), (gx - 0.05, 0, 0.72), "veh.gap", 0))
    for i in range(3):
        near.append(rbox((0.03, 0.99, 0.018), (gx - 0.028, 0, 0.68 + i * 0.04), "veh.plastic", 0.004, 1))
    near.append(seal(S, "front", rounded([(-0.5, 0.66), (0.5, 0.66), (0.5, 0.78), (-0.5, 0.78)], 0.02, 2), "veh.chrome", 0.016, 0.012, 0.4))
    # tail
    for y0, y1, a, b, mat in [(0.845, 0.945, 0.98, 1.12, "veh.brake"), (0.845, 0.945, 0.84, 0.975, "veh.amber"), (0.845, 0.945, 0.70, 0.835, "veh.tail"), (0.845, 0.945, 0.62, 0.695, "veh.clear")]:
        for u, w in ((y0, y1), (-y1, -y0)):
            q = rounded([(u, a), (w, a), (w, b), (u, b)], 0.012, 2)
            near.append(patch(S, "rear", q, 0.008, mat, 0.12))
            far.append(patch(S, "rear", q, 0.005, mat, 0.5))
    near += both(seal(S, "rear", rounded([(0.84, 0.615), (0.95, 0.615), (0.95, 1.125), (0.84, 1.125)], 0.015, 2), "veh.plastic", 0.02, 0.016, 0.2))
    for args in ((2.50, 0.455, 0.21, 0.050, "veh.plastic", 1, 0.06), (-2.05, 0.455, 0.19, 0.050, "veh.plastic", -1, 0.06)):
        b = bumper(spec, *args)
        near.append(b)
        far.append(b)
    base, texts = plates((3.143, 0, 0.47), (S.hit("rear", 0, 0.78)[0].x - 0.012, 0, 0.78))
    near += base
    for y, d in ((1.02, 1), (-1.02, -1)):  # big mirrors on arms
        near += [tube([(2.68, y * 0.955, 1.42), (2.82, y * 1.09, 1.52), (2.82, y * 1.12, 1.80)], 0.011, "veh.plastic", 6), rbox((0.055, 0.17, 0.30), (2.81, y * 1.13, 1.66), "veh.plastic", 0.025, 2),
                 rbox((0.006, 0.145, 0.27), (2.780, y * 1.13, 1.66), "veh.mirror", 0.002, 1)]
    # roof sign: a lit box facing forward with the destination; the seat count on the flanks
    zs = S.hit("top", 2.05, 0)[0].z
    near += [rbox((0.22, 1.24, 0.045), (2.05, 0, zs + 0.005), "veh.plastic", 0.012, 1), rbox((0.18, 1.18, 0.25), (2.05, 0, zs + 0.145), "veh.sign", 0.03, 2)]
    far.append(rbox((0.18, 1.18, 0.25), (2.05, 0, zs + 0.145), "veh.sign", 0.02, 1))
    near.append(hanzi("旺角", 0.135, (2.1412, -0.36, zs + 0.172), "veh.signText", "front"))
    near.append(text("MONG KOK", 0.088, (2.1412, 0.17, zs + 0.170), "veh.signText", "front", 0.60, 0.0, res=3))
    near.append(text("16 SEATS   JORDAN ROAD", 0.036, (2.1412, 0, zs + 0.068), "veh.signText", "front", 0.80, 0.01))
    p = S.hit("left", -1.6, 0.86)[0]
    for face, k in (("left", 1), ("right", -1)):
        near.append(text("PUBLIC LIGHT BUS", 0.075, (0.0 if k > 0 else -0.1, k * (p.y + 0.008), 0.80), "veh.text", face, 0.95, 0.0))
    q = S.hit("rear", 0, 1.16)[0]
    near.append(text("16", 0.13, (S.hit("rear", 0.55, 1.20)[0].x - 0.004, 0.55, 1.205), "veh.signText", "rear", None, 0.02, res=3))
    # saloon
    zf = 0.78
    for i in range(6):
        x = 0.62 - i * 0.62
        for y, w in ((-0.70, 0.44), (0.22, 0.42), (0.69, 0.42)):
            if i == 0 and y > 0:
                continue
            near += seat((x - 0.25, y, zf + 0.42), w, "veh.busseat", 0.60, False, 1)
    dz = 1.10
    near += seat((1.74, -0.50, dz), 0.48) + person((1.76, -0.50, dz), "veh.shirt", drive=(2.26, -0.50, 1.40), lean=0.06)
    near += steering((2.26, -0.50, 1.38), 0.95, 0.21)
    near.append(rbox((0.42, 1.84, 0.24), (2.55, 0, 1.06), "veh.trim", 0.06, 2))
    near.append(rbox((0.14, 0.42, 0.10), (2.42, -0.50, 1.20), "veh.trim", 0.03, 2))
    near.append(rbox((0.004, 0.30, 0.06), (2.349, -0.50, 1.20), "veh.dial", 0, 0))
    for i, (x, y, sh, hr) in enumerate([(-0.25, 0.69, "veh.coatA", "veh.hair"), (-0.25, -0.70, "veh.coatB", "veh.hair"), (-0.87, 0.22, "veh.coatB", "veh.hair"), (-1.49, -0.70, "veh.coatA", "veh.hairG"), (-0.87, -0.70, "veh.shirt", "veh.hair"), (-2.11, 0.69, "veh.coatB", "veh.hairG")]):
        near += person((x + 0.03, y, zf + 0.42), sh, hr, detail=0)
    for y in (-0.38, 0.38):
        near.append(rbox((3.9, 0.10, 0.025), (-0.75, y, 2.455), "veh.cabinlight", 0.008, 1))
    near.append(tube([(0.80, 0.60, 0.80), (0.80, 0.60, 2.40)], 0.016, "veh.chrome", 7))
    far += [shell(spec, 0.5)]
    for x in (ax, rx):
        far += both(patch(S, "left", arc_line(x, wr, wr + 0.055, 0.33, 10), 0.004, "veh.gap", 0.4))
        far += both(lathe([(0.35, 0.8), (0.35, 1.04), (0.23, 1.045)], 14, "veh.tyre", at=(x, -0.02, wr)))
        far += both(lathe([(0.23, 1.047), (0.002, 1.035)], 10, "veh.steel", at=(x, -0.02, wr)))
    return near + glass, far, wheel("cap", 0.35, 0.21), texts, {"axles": [ax, rx, 0.885, wr], "head": [3.09, 0.695, 0.72]}


# name: (sRGB hex, metallic, roughness, emission strength, alpha). The game and the film both start from these.
MATS = {
    "veh.paint": ("8c1014", 0.0, 0.22), "veh.roof": ("b9bcbb", 0.1, 0.25), "veh.under": ("0b0b0c", 0.0, 0.9), "veh.inner": ("141516", 0.0, 0.8),
    "veh.gap": ("040404", 0.0, 0.9), "veh.gapbar": ("17181a", 0.2, 0.4), "veh.plastic": ("16171a", 0.0, 0.5), "veh.rubber": ("0c0c0d", 0.0, 0.6),
    "veh.chrome": ("c9cdd0", 1.0, 0.10), "veh.steel": ("8d9194", 0.9, 0.36), "veh.alloy": ("a9adb0", 0.85, 0.28), "veh.disc": ("5c5e60", 0.9, 0.4), "veh.tyre": ("101011", 0.0, 0.78),
    "veh.reflector": ("d8dadb", 1.0, 0.14), "veh.mirror": ("aab4ba", 1.0, 0.03), "veh.glass": ("0d1214", 0.0, 0.04, 0, 0.30), "veh.lens": ("ccd6da", 0.0, 0.05, 0, 0.16),
    "veh.farglass": ("0c1013", 0.0, 0.08), "veh.farlit": ("4a3a22", 0.0, 0.2, 0.25), "veh.farlamp": ("fff0c8", 0.0, 0.3, 2.5), "veh.bulb": ("fff0c8", 0.0, 0.3, 14.0),
    "veh.amber": ("a84a08", 0.0, 0.16), "veh.clear": ("b9b6ae", 0.0, 0.16), "veh.brake": ("5a0606", 0.0, 0.16, 0.4), "veh.tail": ("6a0806", 0.0, 0.16, 1.0),
    "veh.plateF": ("d9d8d0", 0.0, 0.35), "veh.plateR": ("d9a713", 0.0, 0.35), "veh.text": ("0a0a0a", 0.0, 0.5), "veh.white": ("dedcd4", 0.0, 0.4), "veh.greenmark": ("1d7a3a", 0.0, 0.4),
    "veh.sign": ("f3efe2", 0.0, 0.35, 0.9), "veh.signText": ("a8121a", 0.0, 0.4), "veh.hire": ("c81a14", 0.0, 0.4, 1.2), "veh.dial": ("9fd8c8", 0.0, 0.4, 0.5), "veh.cabinlight": ("fff1d2", 0.0, 0.4, 2.2),
    "veh.trim": ("1b1c1e", 0.0, 0.7), "veh.seat": ("3a3532", 0.0, 0.85), "veh.busseat": ("2c4a63", 0.0, 0.8), "veh.liner": ("a39d8c", 0.0, 0.8), "veh.floor": ("2a2a2b", 0.0, 0.8),
    "veh.skin": ("9a6f55", 0.0, 0.55), "veh.hair": ("0f0d0c", 0.0, 0.6), "veh.hairG": ("77746f", 0.0, 0.7), "veh.shirt": ("7d8994", 0.0, 0.85), "veh.trousers": ("20222a", 0.0, 0.9),
    "veh.coatA": ("6b2f2c", 0.0, 0.85), "veh.coatB": ("2e4650", 0.0, 0.85),
}


def lin(h):
    return [((c / 255 + 0.055) / 1.055) ** 2.4 if c > 10 else c / 255 / 12.92 for c in bytes.fromhex(h)]


def gltf_material(name):
    hexa, metal, rough, *rest = MATS[name]
    m = {"name": name, "doubleSided": len(rest) > 1, "pbrMetallicRoughness": {"baseColorFactor": [round(c, 5) for c in lin(hexa)] + [rest[1] if len(rest) > 1 else 1], "metallicFactor": metal, "roughnessFactor": rough}}
    if len(rest) > 1:
        m["alphaMode"] = "BLEND"
    if rest and rest[0]:
        m["emissiveFactor"] = [round(c, 5) for c in (lin("ff1a10") if name in ("veh.brake", "veh.tail") else lin(hexa))]
        m["extensions"] = {"KHR_materials_emissive_strength": {"emissiveStrength": rest[0]}}
    return m


CARS = {"taxi": taxi, "saloon": saloon, "estate": estate, "minibus": minibus}


def export(name, near, far, whl, texts, extras):
    path = os.path.abspath(os.path.join(OUT, "veh-%s.glb" % name))
    write_glb(path, {"near": (near, extras), "far": (far, None), "wheel": (whl, None), **{"plate_%d" % i: (t, None) for i, t in enumerate(texts)}}, gltf_material)
    print("%-8s near %d (body+glass) + 4 x wheel %d = %d tris, far %d, plates %d, %d kB" % (
        name, tris(near), tris(whl), tris(near) + 4 * tris(whl), tris(far), tris(texts[0]), os.path.getsize(path) // 1024))


if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for name in sys.argv[1:] or CARS:
        export(name, *CARS[name]())
