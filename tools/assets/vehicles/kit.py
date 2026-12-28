"""Small modelling kit for the vehicles: lofted body shells, conforming patches, sweeps, lathes, all with exact normals.

Frame: +x forward, +y left, +z up, metres, ground at z = 0 (glTF export turns it into the game's x forward, y up, z right).
Everything is a Piece: verts, faces, one material name per face and one normal per face corner. Body panels are cut with
Blender's exact boolean on a mid-resolution shell and then take their normals from a dense, uncut copy of the same surface,
so highlights run clean across window openings and wheel arches without needing many triangles.
"""
import json
import math
import struct

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import delaunay_2d_cdt
from mathutils.interpolate import poly_3d_calc


FILM = False  # True while film.py builds the full version: rounder turned parts, raised panel edges, lettering with thickness


class Piece:
    def __init__(self, v, f, m, n=None, angle=40):
        self.v = [tuple(p) for p in v]
        self.f = [tuple(q) for q in f]
        self.m = [m] * len(self.f) if isinstance(m, str) else list(m)
        self.n = n if n is not None else auto_normals(self.v, self.f, angle)  # [face][corner] -> normal

    def moved(self, d=(0, 0, 0), mirror=False, rot=None):
        """Copy: rotated (3x3 rows), mirrored in y, then moved."""
        R = np.eye(3) if rot is None else np.array(rot)
        if mirror:
            R = np.diag([1, -1, 1]) @ R
        v = np.array(self.v) @ R.T + np.array(d)
        n = [[tuple(R @ np.array(c)) for c in fn] for fn in self.n]
        f = self.f
        if np.linalg.det(R) < 0:
            f, n = [q[::-1] for q in f], [fn[::-1] for fn in n]
        return Piece(v, f, self.m, n)


def rotz(a):
    c, s = math.cos(a), math.sin(a)
    return ((c, -s, 0), (s, c, 0), (0, 0, 1))


def roty(a):  # positive tips +x down
    c, s = math.cos(a), math.sin(a)
    return ((c, 0, s), (0, 1, 0), (-s, 0, c))


def rotx(a):
    c, s = math.cos(a), math.sin(a)
    return ((1, 0, 0), (0, c, -s), (0, s, c))


def face_normal(v, q):  # Newell, length = 2 x area
    n = np.zeros(3)
    for i in range(len(q)):
        a, b = v[q[i]], v[q[(i + 1) % len(q)]]
        n += ((a[1] - b[1]) * (a[2] + b[2]), (a[2] - b[2]) * (a[0] + b[0]), (a[0] - b[0]) * (a[1] + b[1]))
    return n


def auto_normals(v, f, angle=40):
    fn = [face_normal(v, q) for q in f]
    un = [n / (np.linalg.norm(n) or 1) for n in fn]
    at = {}
    for i, q in enumerate(f):
        for k in q:
            at.setdefault(k, []).append(i)
    c = math.cos(math.radians(angle))
    out = []
    for i, q in enumerate(f):
        row = []
        for k in q:
            s = sum((fn[j] for j in at[k] if un[i] @ un[j] >= c), np.zeros(3))
            row.append(tuple(s / (np.linalg.norm(s) or 1)))
        out.append(row)
    return out


# ------------------------------------------------------------------------------------------------ shells
def lerp_table(tab, t):
    ts = [r[0] for r in tab]
    return [float(np.interp(t, ts, [r[i] for r in tab])) for i in range(1, len(tab[0]))]


def shell(spec, dense=1):
    """Closed shell from stacked rounded-rectangle rings (sill to shoulder), a rolled shoulder and a crowned top.

    spec: levels [(t, x_rear, x_front, half_width)], zb, zt(x) (shoulder height), rf rr (plan corner radii),
    cf cr (how much the nose and tail bow in plan), taper (narrowing toward both ends), edge (shoulder roll),
    crown(x) (extra height of the top on the centre line), mats(t) -> material name, top (material of the top)."""
    nC, nF, nS, k = max(2, int(6 * dense)), max(2, int(8 * dense)), int(18 * dense), spec
    sub = max(1, int(dense))
    lv = []
    ts = [r[0] for r in k["levels"]]
    for a, b in zip(ts, ts[1:]):
        lv += [a + (b - a) * i / sub for i in range(sub)]
    lv.append(ts[-1])
    xm = 0.5 * (k["levels"][0][1] + k["levels"][0][2])

    def ring(t):
        xr, xf, hw = lerp_table(k["levels"], t)
        rf, rr = k["rf"], k["rr"]
        p = []
        for i in range(nF):
            p.append((xf, -(hw - rf) + 2 * (hw - rf) * i / nF))
        for i in range(nC):
            a = math.pi / 2 * i / nC
            p.append((xf - rf + rf * math.cos(a), hw - rf + rf * math.sin(a)))
        for i in range(nS):
            p.append((xf - rf + (xr + rr - xf + rf) * i / nS, hw))
        for i in range(nC):
            a = math.pi / 2 * i / nC
            p.append((xr + rr - rr * math.sin(a), hw - rr + rr * math.cos(a)))
        for i in range(nF):
            p.append((xr, (hw - rr) - 2 * (hw - rr) * i / nF))
        for i in range(nC):
            a = math.pi / 2 * i / nC
            p.append((xr + rr - rr * math.cos(a), -(hw - rr) - rr * math.sin(a)))
        for i in range(nS):
            p.append((xr + rr + (xf - rf - xr - rr) * i / nS, -hw))
        for i in range(nC):
            a = math.pi / 2 * i / nC
            p.append((xf - rf + rf * math.sin(a), -(hw - rf) - rf * math.cos(a)))
        out = []
        for x, y in p:
            u = (x - xm) / (xf - xm if x > xm else xm - xr)
            bow = (k["cf"] if x > xm else -k["cr"]) * (y / hw) ** 2 * max(0.0, (abs(u) - 0.6) / 0.4) ** 1.5
            out.append((x - bow, y * (1 - k["taper"] * abs(u) ** 2.6)))
        return out

    v, f, m = [], [], []
    rings = []

    def add(pts):
        rings.append(range(len(v), len(v) + len(pts)))
        v.extend(pts)

    for t in lv:
        add([(x, y, k["zb"] + t * (k["zt"](x) - k["edge"] - k["zb"])) for x, y in ring(t)])
    base = ring(1.0)
    xr, xf, hw = lerp_table(k["levels"], 1.0)
    sx0, sx1 = xr + hw * 0.9, xf - hw * 0.9
    if sx0 > sx1:
        sx0 = sx1 = 0.5 * (sx0 + sx1)
    e = k["edge"]
    ne = max(2, int(3 * dense))

    def inset(d, z_add, s=None):
        pts = []
        for x, y in base:
            tx = min(max(x, sx0), sx1)
            L = math.hypot(x - tx, y) or 1
            q = 1 - d / L
            r = q if s is None else q * s
            px, py = tx + (x - tx) * r, y * r
            pts.append((px, py, k["zt"](px) - e + z_add(px, py, r)))
        return pts

    for i in range(1, ne + 1):
        a = math.pi / 2 * i / ne
        add(inset(e * (1 - math.cos(a)), lambda x, y, r, a=a: e * math.sin(a)))
    nk = max(2, int(3 * dense))
    for i in range(1, nk + 1):
        s = 1 - i / nk
        s = max(s, 0.012)
        add(inset(e, lambda x, y, r: e + k["crown"](x) * (1 - (r / (1 - e / hw)) ** 2) if r < 1 else e, s))
    n = len(base)
    tl = lv + [2] * (ne + nk)
    for j in range(len(rings) - 1):
        a, b = rings[j], rings[j + 1]
        name = k["mats"](0.5 * (tl[j] + tl[j + 1])) if tl[j + 1] <= 1 else k["top"]
        for i in range(n):
            i2 = (i + 1) % n
            f.append((a[i], a[i2], b[i2], b[i]))
            m.append(name)
    f.append(tuple(reversed(rings[0])))
    m.append(k.get("under", "veh.under"))
    # the last ring is a sliver around the spine: close it with a strip of quads across y
    last = rings[-1]
    f.append(tuple(last))
    m.append(k["top"])
    return Piece(v, f, m, angle=k.get("angle", 38))


class Surface:
    """The dense uncut shell(s): ray targets and normal source."""

    def __init__(self, pieces):
        self.v, self.f, self.n = [], [], []
        for p in pieces:
            o = len(self.v)
            self.v += p.v
            self.f += [tuple(i + o for i in q) for q in p.f]
            self.n += p.n
        self.bvh = BVHTree.FromPolygons(self.v, self.f)

    def normal(self, co, idx):
        q = self.f[idx]
        w = poly_3d_calc([Vector(self.v[i]) for i in q], co)
        return sum((Vector(n) * k for n, k in zip(self.n[idx], w)), Vector()).normalized()

    def hit(self, view, a, b):
        o, d = {"left": ((a, 4, b), (0, -1, 0)), "right": ((a, -4, b), (0, 1, 0)), "front": ((6, a, b), (-1, 0, 0)),
                "rear": ((-6, a, b), (1, 0, 0)), "top": ((a, b, 5), (0, 0, -1))}[view]
        co, _, idx, _ = self.bvh.ray_cast(Vector(o), Vector(d))
        if co is None:
            return None, None
        return co, self.normal(co, idx)


# ------------------------------------------------------------------------------------------------ 2D outlines
def rounded(pts, r, n=5):
    """Polygon with rounded corners; r is one radius or one per corner."""
    out = []
    N = len(pts)
    for i in range(N):
        p = np.array(pts[i], float)
        a, b = np.array(pts[i - 1], float) - p, np.array(pts[(i + 1) % N], float) - p
        la, lb = np.linalg.norm(a), np.linalg.norm(b)
        ri = r[i] if hasattr(r, "__len__") else r
        ri = min(ri, la * 0.49, lb * 0.49)
        if ri < 1e-4:
            out.append(tuple(p))
            continue
        a, b = p + a / la * ri, p + b / lb * ri
        for j in range(n + 1):
            t = j / n
            out.append(tuple((1 - t) ** 2 * a + 2 * t * (1 - t) * p + t * t * b))
    return out


def refine(pts, step, closed=True):
    out = []
    for i in range(len(pts) if closed else len(pts) - 1):
        a, b = np.array(pts[i], float), np.array(pts[(i + 1) % len(pts)], float)
        k = max(1, int(math.ceil(np.linalg.norm(b - a) / step)))
        out += [tuple(a + (b - a) * j / k) for j in range(k)]
    if not closed:
        out.append(tuple(pts[-1]))
    return out


def offset2d(pts, d):
    """Grow (d > 0) or shrink a closed polygon."""
    P = np.array(pts, float)
    area = sum(P[i - 1][0] * P[i][1] - P[i][0] * P[i - 1][1] for i in range(len(P)))
    t = np.roll(P, -1, 0) - np.roll(P, 1, 0)
    t /= np.linalg.norm(t, axis=1)[:, None] + 1e-9
    nrm = np.stack([t[:, 1], -t[:, 0]], 1) * (1 if area > 0 else -1)
    return [tuple(p) for p in P + nrm * d]


# ------------------------------------------------------------------------------------------------ parts on a surface
def patch(S, view, poly, off, mat, step=0.12, flat=None):
    """Sheet that follows the body at a distance: glass, lamp lenses, stripes, plates."""
    pts = [Vector(p) for p in refine(poly, step)]
    nb = len(pts)
    xs, ys = [p.x for p in pts], [p.y for p in pts]
    poly_np = [(p.x, p.y) for p in pts]

    def inside(x, y):
        c = False
        for i in range(nb):
            (x1, y1), (x2, y2) = poly_np[i - 1], poly_np[i]
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
                c = not c
        return c

    x = min(xs) + step
    while x < max(xs) - step * 0.4:
        y = min(ys) + step
        while y < max(ys) - step * 0.4:
            if inside(x, y) and min((x - a) ** 2 + (y - b) ** 2 for a, b in poly_np) > (step * 0.45) ** 2:
                pts.append(Vector((x, y)))
            y += step
        x += step
    co, _, faces, *_ = delaunay_2d_cdt(pts, [], [list(range(nb))], 1, 1e-6)
    v, nn = [], []
    for p in co:
        c, n = S.hit(view, p.x, p.y)
        if c is None:
            raise RuntimeError("patch %s misses the body at %.3f %.3f (%s)" % (mat, p.x, p.y, view))
        v.append(tuple(c + n * off))
        nn.append(tuple(n))
    f = []
    for q in faces:
        fnv = Vector(face_normal(v, q))
        f.append(tuple(q) if fnv.dot(Vector(nn[q[0]])) > 0 else tuple(reversed(q)))
    return Piece(v, f, mat, [[nn[i] for i in q] for q in f])


def on_surface(S, view, pts2, closed=True, step=0.06, off=0.0):
    """Points and normals where a drawn line lands on the body; rays that slip past an edge to the far side are dropped."""
    axis = {"left": Vector((0, 1, 0)), "right": Vector((0, -1, 0)), "front": Vector((1, 0, 0)), "rear": Vector((-1, 0, 0)), "top": Vector((0, 0, 1))}[view]
    P, N = [], []
    for a, b in refine(pts2, step, closed):
        c, n = S.hit(view, a, b)
        if c is None or n.dot(axis) < (0.5 if view in ("left", "right") else 0.05) or (view in ("left", "right") and c.dot(axis) < 0.3):
            continue
        P.append(c + n * off)
        N.append(n)
    return P, N


def sweep(P, N, prof, mat, closed=False, angle=75, cap=True, under=False):
    """Profile (side, out) swept along a line on the body; side = tangent x normal."""
    v, f = [], []
    n, k = len(P), len(prof)
    for i in range(n):
        a, b = P[i - 1] if i or closed else P[i], P[(i + 1) % n] if i < n - 1 or closed else P[i]
        t = (Vector(b) - Vector(a)).normalized()
        nn = Vector(N[i])
        s = t.cross(nn).normalized()
        nn = s.cross(t).normalized()
        v += [tuple(Vector(P[i]) + s * u + nn * w) for u, w in prof]
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        for q in range(k if under else k - 1):
            r = (q + 1) % k
            f.append((i * k + q, i * k + r, j * k + r, j * k + q))
    if not closed and cap:
        f += [tuple(reversed(range(k))), tuple(range((n - 1) * k, n * k))]
    p = Piece(v, f, mat, angle=angle)
    # orientation: outward from the swept centre line
    fn = face_normal(p.v, p.f[0])
    mid = np.mean([v[i] for i in p.f[0]], axis=0)
    c = np.mean([v[i] for i in range(2 * k)], axis=0)
    if fn @ (mid - c) < 0:
        p = Piece(v, [q[::-1] for q in f], mat, angle=angle)
    return p


def strip(w, h, r=0.35):
    """Half-round bead: width w, height h, sitting a little into the surface (its underside is left out by sweep)."""
    a = w / 2
    return [(-a, -0.004), (-a * 0.6, h), (a * 0.6, h), (a, -0.004)]


def shutline(P, N, paint, closed=False, gap=0.0055, lip=0.007, off=0.0008):
    """Panel gap: a dark line between two rolled panel edges. It lies on the surface; the roll is in the normals."""
    if FILM:  # the browser fakes the rolled edge with normals; the film gets one, and a slot 4 mm deep that rain and light really fall into
        h, a, b = 0.0032, gap * 0.5, gap * 0.5 + 0.0022
        out = []
        for prof, mat in (([(-b - 0.016, -0.0006), (-b - 0.007, h * 0.62), (-b, h), (-a - 0.0006, h * 0.86), (-a, h * 0.45), (-a, -0.002)], paint),
                          ([(a, -0.002), (a, h * 0.45), (a + 0.0006, h * 0.86), (b, h), (b + 0.007, h * 0.62), (b + 0.016, -0.0006)], paint),
                          ([(-a, 0.0004), (0, 0.0002), (a, 0.0004)], "veh.gap")):
            out.append(sweep(P, N, prof, mat, closed, 80, False))
        v, f, m, nn = [], [], [], []
        for p in out:
            o = len(v)
            v, f, m, nn = v + p.v, f + [tuple(i + o for i in q) for q in p.f], m + p.m, nn + p.n
        return Piece(v, f, m, nn)
    v, f, m, nn = [], [], [], []
    n = len(P)
    rows = [(-gap / 2 - lip, 0), (-gap / 2, 0.9), (gap / 2, -0.9), (gap / 2 + lip, 0)]
    nrm = []
    for i in range(n):
        a, b = P[i - 1] if i or closed else P[i], P[(i + 1) % n] if i < n - 1 or closed else P[i]
        t = (Vector(b) - Vector(a)).normalized()
        no = Vector(N[i])
        s = t.cross(no).normalized()
        for j, (u, tilt) in enumerate(rows):
            v.append(tuple(Vector(P[i]) + s * u + no * (off if j in (1, 2) else off * 0.3)))
            nrm.append(tuple((no + s * tilt).normalized()))
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        for q in range(3):
            face = (i * 4 + q, i * 4 + q + 1, j * 4 + q + 1, j * 4 + q)
            if Vector(face_normal(v, face)).dot(Vector(N[i])) < 0:
                face = face[::-1]
            f.append(face)
            m.append(paint if q != 1 else "veh.gap")
            nn.append([nrm[x] if q != 1 else tuple(N[i]) for x in face])
    return Piece(v, f, m, nn)


# ------------------------------------------------------------------------------------------------ free parts
def rbox(size, at, mat, r=0.02, seg=2, rot=None):
    """Box with rounded edges."""
    if FILM:  # no real edge is a knife edge: at least 1.2 mm of radius
        r, seg = max(r, min(0.0012, min(size) * 0.3)), max(3, seg + 2)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for w in bm.verts:
        w.co = Vector((w.co.x * size[0], w.co.y * size[1], w.co.z * size[2]))
    if r > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:] + bm.verts[:], offset=min(r, min(size) * 0.49), segments=seg, profile=0.5, affect="EDGES")
    bm.normal_update()
    bm.verts.index_update()
    p = Piece([w.co[:] for w in bm.verts], [[w.index for w in q.verts] for q in bm.faces], mat, angle=60 if r > 0 else 30)
    bm.free()
    return p.moved(at, rot=rot)


def lathe(prof, seg, mat, axis="y", at=(0, 0, 0), angle=35, arc=None):
    """Profile [(r, a[, material])] turned about an axis; a runs along the axis."""
    v, f, m = [], [], []
    n = seg = max(seg, min(72, seg * 3)) if FILM else seg
    for r, a, *_ in prof:
        for i in range(n):
            t = 2 * math.pi * i / n
            c, s = r * math.cos(t), r * math.sin(t)
            v.append({"y": (c, a, s), "x": (a, c, s), "z": (c, s, a)}[axis])
    for j in range(len(prof) - 1):
        name = prof[j][2] if len(prof[j]) > 2 else mat
        for i in range(n):
            i2 = (i + 1) % n
            q = (j * n + i, j * n + i2, (j + 1) * n + i2, (j + 1) * n + i)
            f.append(q[::-1] if axis == "y" else q)  # outward for a profile that runs up the axis
            m.append(name)
    p = Piece(v, f, m, angle=angle)
    return p.moved(at)


def ellipsoid(size, at, mat, seg=14, rings=8, rot=None):
    rings = rings * 2 if FILM else rings
    prof = [(max(1e-4, math.sin(math.pi * i / rings)) * 0.5, -0.5 * math.cos(math.pi * i / rings)) for i in range(rings + 1)]
    p = lathe(prof, seg, mat, "z", angle=80)
    p = Piece([(x * size[0], y * size[1], z * size[2]) for x, y, z in p.v], p.f, mat, angle=80)
    c = p.f[len(p.f) // 2]
    if face_normal(p.v, c) @ np.mean([p.v[i] for i in c], axis=0) < 0:
        p = Piece(p.v, [q[::-1] for q in p.f], mat, angle=80)
    return p.moved(at, rot=rot)


def tube(pts, r, mat, seg=6):
    seg = seg * 2 if FILM else seg
    P = [Vector(p) for p in pts]
    t = (P[-1] - P[0]).normalized()
    up = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
    rs = r if hasattr(r, "__len__") else [r] * len(P)
    prof = [(math.cos(2 * math.pi * i / seg), math.sin(2 * math.pi * i / seg)) for i in range(seg)]
    v, f = [], []
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        s = t.cross(up).normalized()
        n = s.cross(t)
        v += [tuple(p + (s * a + n * b) * rs[i]) for a, b in prof]
    for i in range(len(P) - 1):
        for q in range(seg):
            w = (q + 1) % seg
            f.append((i * seg + q, i * seg + w, (i + 1) * seg + w, (i + 1) * seg + q))
    f += [tuple(reversed(range(seg))), tuple(range((len(P) - 1) * seg, len(P) * seg))]
    out = Piece(v, f, mat, angle=60)
    c = np.mean(v[:2 * seg], axis=0)
    if face_normal(v, f[0]) @ (np.mean([v[i] for i in f[0]], axis=0) - c) < 0:
        out = Piece(v, [q[::-1] for q in f], mat, angle=60)
    return out


def text(s, height, at, mat, facing, width=None, bold=0.0, font=None, res=1):
    """Flat lettering, centred at `at`, reading correctly from the side it faces ('front' = +x, 'rear', 'left', 'right')."""
    res = 5 if FILM else res
    cu = bpy.data.curves.new("t", "FONT")
    cu.body, cu.align_x, cu.align_y, cu.resolution_u, cu.offset = s, "CENTER", "CENTER", res, bold
    if font:
        cu.font = font
    ob = bpy.data.objects.new("t", cu)
    bpy.context.scene.collection.objects.link(ob)
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(ob)
    c = np.array([w.co[:] for w in me.vertices])
    lo, hi = c.min(0), c.max(0)
    k = height / (hi[1] - lo[1])
    kx = k if width is None else min(k * 1.25, width / (hi[0] - lo[0]))
    c = (c - (lo + hi) / 2) * (kx, k, 1)
    X, n = {"front": ((0, 1, 0), (1, 0, 0)), "rear": ((0, -1, 0), (-1, 0, 0)), "left": ((-1, 0, 0), (0, 1, 0)),
            "right": ((1, 0, 0), (0, -1, 0))}[facing]
    v = [tuple(np.array(at) + np.array(X) * p[0] + np.array((0, 0, 1)) * p[1]) for p in c]
    f = []
    for q in me.polygons:
        q = tuple(q.vertices)
        f.append(q if face_normal(v, q) @ np.array(n) > 0 else q[::-1])
    if FILM and height > 0.05 and mat != "veh.signText":
        return pressed(v, f, mat, n, 0.0022)
    return Piece(v, f, mat, [[n] * len(q) for q in f])


def pressed(v, f, mat, n, depth):
    """Flat outline faces raised by `depth`: pressed plate figures, badges."""
    count = {}
    for q in f:
        for i in range(len(q)):
            count.setdefault(frozenset((q[i - 1], q[i])), []).append((q[i - 1], q[i]))
    o, up = len(v), np.array(n) * depth
    out = [tuple(np.array(p) + up) for p in v] + list(v)
    g = list(f) + [(e[0][1], e[0][0], e[0][0] + o, e[0][1] + o) for e in count.values() if len(e) == 1]
    return Piece(out, g, mat, angle=30)


# Stroke centre lines of the signs' Chinese characters in a unit square (x right, y up), drawn by hand for these signs
STROKES = {
    "的": [[(0.25, 0.99), (0.17, 0.83)], [(0.08, 0.82), (0.08, 0.07)], [(0.08, 0.82), (0.43, 0.82), (0.43, 0.07)], [(0.08, 0.47), (0.43, 0.47)], [(0.08, 0.12), (0.43, 0.12)],
          [(0.66, 0.99), (0.61, 0.80), (0.51, 0.60)], [(0.60, 0.80), (0.95, 0.80), (0.94, 0.40), (0.88, 0.07), (0.74, 0.11)], [(0.62, 0.55), (0.74, 0.36)]],
    "士": [[(0.03, 0.62), (0.97, 0.62)], [(0.50, 0.98), (0.50, 0.07)], [(0.17, 0.07), (0.83, 0.07)]],
    "旺": [[(0.07, 0.86), (0.07, 0.14)], [(0.07, 0.86), (0.34, 0.86), (0.34, 0.14)], [(0.07, 0.51), (0.34, 0.51)], [(0.07, 0.19), (0.34, 0.19)],
          [(0.45, 0.88), (0.96, 0.88)], [(0.48, 0.50), (0.93, 0.50)], [(0.42, 0.08), (0.99, 0.08)], [(0.705, 0.88), (0.705, 0.08)]],
    "角": [[(0.36, 0.99), (0.10, 0.70)], [(0.30, 0.87), (0.67, 0.87), (0.54, 0.72)], [(0.22, 0.71), (0.21, 0.32), (0.06, 0.03)], [(0.22, 0.71), (0.87, 0.71), (0.87, 0.06), (0.73, 0.08)],
          [(0.22, 0.51), (0.87, 0.51)], [(0.22, 0.30), (0.87, 0.30)], [(0.54, 0.71), (0.54, 0.05)]],
    "巴": [[(0.14, 0.86), (0.82, 0.86), (0.82, 0.46)], [(0.14, 0.88), (0.14, 0.10), (0.90, 0.10), (0.92, 0.27)], [(0.47, 0.86), (0.47, 0.48)], [(0.14, 0.48), (0.84, 0.48)]],
    "小": [[(0.50, 0.98), (0.50, 0.08), (0.37, 0.14)], [(0.27, 0.66), (0.07, 0.24)], [(0.72, 0.66), (0.94, 0.24)]],
}


def hanzi(s, size, at, mat, facing, bold=0.105, gap=0.12):
    """A row of characters from STROKES as flat strips, centred at `at`; the packaged fonts of the vehicles hold no Chinese."""
    X, n = {"front": ((0, 1, 0), (1, 0, 0)), "rear": ((0, -1, 0), (-1, 0, 0)), "left": ((-1, 0, 0), (0, 1, 0)), "right": ((1, 0, 0), (0, -1, 0))}[facing]
    v, f, w = [], [], bold / 2
    total = len(s) * (1 + gap) - gap
    for i, ch in enumerate(s):
        for k, line in enumerate(STROKES[ch]):
            o, L = len(v), [np.array(p, float) for p in line]
            for j, p in enumerate(L):
                a = L[j] - L[j - 1] if j else L[1] - L[0]
                b = L[j + 1] - L[j] if j < len(L) - 1 else a
                a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
                t = (a + b) / np.linalg.norm(a + b)
                side = np.array((-t[1], t[0])) * w / max(0.45, t @ a)
                e = p + (a * -w * 0.6 if j == 0 else a * w * 0.6 if j == len(L) - 1 else 0)
                for q in (e + side, e - side):
                    u, z = (q[0] + i * (1 + gap) - total / 2) * size, (q[1] - 0.52) * size
                    v.append(tuple(np.array(at) + np.array(X) * u + np.array((0, 0, z)) + np.array(n) * k * 0.00012))
            for j in range(len(L) - 1):
                q = (o + 2 * j, o + 2 * j + 1, o + 2 * j + 3, o + 2 * j + 2)
                f.append(q if face_normal(v, q) @ np.array(n) > 0 else q[::-1])
    return Piece(v, f, mat, [[n] * len(q) for q in f])


# ------------------------------------------------------------------------------------------------ Blender bridge
def to_object(name, pieces, mats=None):
    mats = mats or {}
    v, f, m, nn = [], [], [], []
    for p in pieces:
        o = len(v)
        v += p.v
        f += [tuple(i + o for i in q) for q in p.f]
        m += p.m
        nn += p.n
    me = bpy.data.meshes.new(name)
    me.from_pydata(v, [], f)
    names = sorted(set(m))
    for x in names:
        me.materials.append(bpy.data.materials.get(x) or bpy.data.materials.new(x))
    me.polygons.foreach_set("material_index", [names.index(x) for x in m])
    me.polygons.foreach_set("use_smooth", [True] * len(f))
    me.normals_split_custom_set([tuple(Vector(c).normalized()) for row in nn for c in row])
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def prism(view, poly, a, b, mat="veh.inner"):
    """Closed cutter: a 2D outline pushed along the view axis from a to b."""
    n = len(poly)
    put = {"side": lambda p, d: (p[0], d, p[1]), "end": lambda p, d: (d, p[0], p[1]), "top": lambda p, d: (p[0], p[1], d)}[view]
    v = [put(p, a) for p in poly] + [put(p, b) for p in poly]
    f = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    c = np.mean(v, axis=0)
    if face_normal(v, f[0]) @ (np.mean(v[:n], axis=0) - c) < 0:
        f = [q[::-1] for q in f]
    return Piece(v, f, mat)


def cut(body, cutters, S, max_gap=0.02, flat=4.0):
    """body minus every cutter (exact boolean); faces that still lie on the uncut surface take its smooth normals."""
    ob = to_object("cut", [body])
    tools = [to_object("tool", [c]) for c in cutters]
    for t in tools:
        md = ob.modifiers.new("b", "BOOLEAN")
        md.operation, md.solver, md.object = "DIFFERENCE", "EXACT", t
        md.material_mode = "TRANSFER"
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-4)
    # nearly flat areas need no inner edges: the dense shell supplies the normals
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(flat), verts=bm.verts, edges=bm.edges, delimit={"MATERIAL"})
    bmesh.ops.triangulate(bm, faces=[q for q in bm.faces if len(q.verts) > 3], quad_method="BEAUTY", ngon_method="BEAUTY")
    bm.verts.index_update()
    names = [s.name for s in me.materials]
    v = [w.co[:] for w in bm.verts]
    f = [tuple(w.index for w in q.verts) for q in bm.faces]
    m = [names[q.material_index] for q in bm.faces]
    bm.free()
    n = auto_normals(v, f, 30)
    for i, q in enumerate(f):
        fn = Vector(face_normal(v, q)).normalized()
        row = []
        for k in q:
            co, _, idx, d = S.bvh.find_nearest(Vector(v[k]))
            sn = S.normal(co, idx)
            if d > max_gap or sn.dot(fn) < 0.8:
                break
            row.append(tuple(sn))
        if len(row) == len(q):
            n[i] = row
    for o in (ob, *tools):
        bpy.data.objects.remove(o)
    return Piece(v, f, m, n)


def write_glb(path, nodes, colours):
    """nodes: {name: (pieces, extras)}. Positions are 16-bit in steps of 1/7000 m, normals 8-bit (readers rescale to length 1); one primitive per material.
    A plain glTF 2.0 file with KHR_mesh_quantization, no compression needed (three's GLTFLoader and Blender read it)."""
    STEP = 1 / 7000
    blob, views, acc, meshes, gn, mats = bytearray(), [], [], [], [], []

    def put(arr, comp, typ, target, stride=None, **k):
        while len(blob) % 4:
            blob.append(0)
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": arr.nbytes, "target": target, **({"byteStride": stride} if stride else {})})
        blob.extend(arr.tobytes())
        acc.append({"bufferView": len(views) - 1, "componentType": comp, "count": len(arr), "type": typ, **k})
        return len(acc) - 1

    for name, (pieces, extras) in nodes.items():
        by = {}
        for p in pieces:
            q = np.round(np.array(p.v) / STEP).astype(np.int16)
            for f, m, n in zip(p.f, p.m, p.n):
                idx, vs = by.setdefault(m, ([], {}))
                nn = np.array(n, float)
                nn = np.round(nn / (np.abs(nn).max(axis=1)[:, None] + 1e-12) * 127)  # longest side at full scale: finest direction 8 bits hold
                key = [vs.setdefault((*(int(c) for c in q[i]), *(int(c) for c in nn[j])), len(vs)) for j, i in enumerate(f)]
                for j in range(1, len(f) - 1):
                    if len({key[0], key[j], key[j + 1]}) == 3:
                        idx += (key[0], key[j], key[j + 1])
        prims = []
        for m, (idx, vs) in by.items():
            if not idx:
                continue
            a = np.array(list(vs), np.int32)[:, [0, 2, 1, 3, 5, 4]] * (1, 1, -1, 1, 1, -1)  # z up -> y up
            pos = np.concatenate([a[:, :3], a[:, :1] * 0], 1).astype(np.int16)
            nor = np.concatenate([a[:, 3:], a[:, :1] * 0], 1).astype(np.int8)
            small = len(vs) < 65536
            if m not in mats:
                mats.append(m)
            prims.append({"attributes": {"POSITION": put(pos, 5122, "VEC3", 34962, 8, min=pos[:, :3].min(0).tolist(), max=pos[:, :3].max(0).tolist()),
                                         "NORMAL": put(nor, 5120, "VEC3", 34962, 4, normalized=True)},
                          "indices": put(np.array(idx, np.uint16 if small else np.uint32), 5123 if small else 5125, "SCALAR", 34963), "material": mats.index(m)})
        meshes.append({"name": name, "primitives": prims})
        gn.append({"name": name, "mesh": len(meshes) - 1, "scale": [STEP] * 3, **({"extras": extras} if extras else {})})
    while len(blob) % 4:
        blob.append(0)
    doc = {"asset": {"version": "2.0", "generator": "ember3d tools/assets/vehicles"}, "extensionsUsed": ["KHR_mesh_quantization", "KHR_materials_emissive_strength"],
           "extensionsRequired": ["KHR_mesh_quantization"], "scene": 0, "scenes": [{"nodes": list(range(len(gn)))}], "nodes": gn, "meshes": meshes,
           "materials": [colours(m) for m in mats], "accessors": acc, "bufferViews": views, "buffers": [{"byteLength": len(blob)}]}
    js = json.dumps(doc, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    with open(path, "wb") as fh:
        fh.write(struct.pack("<III", 0x46546C67, 2, 28 + len(js) + len(blob)) + struct.pack("<II", len(js), 0x4E4F534A) + js + struct.pack("<II", len(blob), 0x004E4942) + bytes(blob))


def tris(pieces):
    return sum(len(q) - 2 for p in pieces for q in p.f)
