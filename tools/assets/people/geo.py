"""Small numpy/bpy geometry kit for build_people.py: morphs, voxel cloth volumes, clipping, folds, lofts, decimation."""
import hashlib
import os
import tempfile

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def smoothstep(a, b, x):
    u = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def tris(faces):
    out = []
    for f in faces:
        for i in range(1, len(f) - 1):
            out.append((f[0], f[i], f[i + 1]))
    return np.array(out, int).reshape(-1, 3)


def normals(V, T):
    n = np.zeros_like(V)
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    for k in range(3):
        np.add.at(n, T[:, k], fn)
    return unit(n)


def border(T):
    """Edges that only one triangle has."""
    e, n = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), axis=1), axis=0, return_counts=True)
    return e[n == 1]


def compact(V, T, *attrs):
    used = np.unique(T)
    m = np.full(len(V), -1)
    m[used] = np.arange(len(used))
    return (V[used], m[T]) + tuple(a[used] for a in attrs)


def edges(T):
    e = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), axis=1)
    return np.unique(e, axis=0)


def smooth(V, T, it=5, lam=0.5, mask=None):
    e = edges(T)
    deg = np.maximum(np.bincount(e.ravel(), minlength=len(V)), 1)[:, None]
    for _ in range(it):
        s = np.zeros_like(V)
        np.add.at(s, e[:, 0], V[e[:, 1]])
        np.add.at(s, e[:, 1], V[e[:, 0]])
        d = (s / deg - V) * lam
        V = V + (d if mask is None else d * mask[:, None])
    return V


def obj_from(V, F, name="tmp"):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, v)) for v in V], [], [tuple(int(i) for i in f) for f in F])
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def baked(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    me = ev.to_mesh()
    me.calc_loop_triangles()
    V = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("co", V)
    T = np.empty(len(me.loop_triangles) * 3, int)
    me.loop_triangles.foreach_get("vertices", T)
    ev.to_mesh_clear()
    data = ob.data
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(data)
    return V.reshape(-1, 3), T.reshape(-1, 3)


def merge(parts):
    V, F, o = [], [], 0
    for v, f in parts:
        V.append(np.asarray(v, float))
        F += [tuple(int(i) + o for i in q) for q in f]
        o += len(v)
    return np.concatenate(V), F


def remesh(parts, voxel=0.011):
    """Union of closed volumes as one skin (Blender's voxel remesh)."""
    ob = obj_from(*merge(parts))
    m = ob.modifiers.new("r", "REMESH")
    m.mode, m.voxel_size, m.adaptivity = "VOXEL", voxel, 0
    return baked(ob)


def decimate(V, T, target, weight=None):
    if len(T) <= target:
        return V, T
    ob = obj_from(V, T)
    m = ob.modifiers.new("d", "DECIMATE")
    m.ratio = target / len(T)
    if weight is not None:  # weight 1 keeps detail
        g = ob.vertex_groups.new(name="w")
        for lv in np.unique(np.round(weight, 1)):
            idx = np.nonzero(np.round(weight, 1) == lv)[0]
            g.add([int(i) for i in idx], float(1 - lv), "REPLACE")
        m.vertex_group, m.vertex_group_factor = "w", 3.0
    return baked(ob)


def clip(V, T, s):
    """Keep the part of a triangle mesh where the per-vertex field s is positive; the cut follows s = 0."""
    s = np.where(np.abs(s) < 1e-6, 1e-6, s)
    pos = s[T] > 0
    n = pos.sum(1)
    out = [T[n == 3]]
    Vn, cache, new = list(V), {}, []

    def cut(a, b):
        k = (min(a, b), max(a, b))
        if k not in cache:
            u = s[a] / (s[a] - s[b])
            cache[k] = len(Vn)
            Vn.append(V[a] + (V[b] - V[a]) * u)
        return cache[k]
    for t in T[(n == 1) | (n == 2)]:
        p = [s[i] > 0 for i in t]
        if sum(p) == 1:
            i = p.index(True)
            a, b, c = t[i], t[(i + 1) % 3], t[(i + 2) % 3]
            new.append((a, cut(a, b), cut(a, c)))
        else:
            i = p.index(False)
            a, b, c = t[i], t[(i + 1) % 3], t[(i + 2) % 3]
            ab, ac = cut(a, b), cut(a, c)
            new += [(ab, b, c), (ab, c, ac)]
    T2 = np.concatenate(out + ([np.array(new, int)] if new else []))
    return compact(np.array(Vn), T2)


def hem(V, T, thick=0.005, depth=0.018):
    """Turn every open edge inwards: a rim of the given thickness and a strip of lining, so cloth has an edge."""
    he = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
    key = {}
    for a, b in he:
        key[(int(a), int(b))] = 1
    border = [(a, b) for (a, b) in key if (b, a) not in key]
    if not border:
        return V, T, np.zeros(len(V))
    V = V.copy()
    link = {}
    for a, b in border:
        link.setdefault(a, []).append(b)
        link.setdefault(b, []).append(a)
    for k in range(24):  # an even edge; every second step pushes back out, so that a cuff does not shrink into the arm
        f = 0.6 if k % 2 == 0 else -0.62
        new = {i: V[i] * (1 - f) + np.mean([V[j] for j in q], axis=0) * f for i, q in link.items() if len(q) == 2}
        for i, p in new.items():
            V[i] = p
    N = normals(V, T)
    inward = {}  # direction into the sheet at each border vertex: away from the border, along the surface
    nb = {}
    for a, b, c in T:
        for i, j, k in ((a, b, c), (b, c, a), (c, a, b)):
            nb.setdefault(int(i), []).append(int(j))
    ids = sorted({i for e in border for i in e})
    bset = set(ids)
    for i in ids:
        q = [V[j] - V[i] for j in nb.get(i, []) if j not in bset] or [V[j] - V[i] for j in nb.get(i, [])]
        d = np.mean(q, axis=0) if q else np.zeros(3)
        inward[i] = unit(d - N[i] * np.dot(d, N[i]))
    for _ in range(8):
        inward = {i: unit(inward[i] + sum(inward[j] for j in link[i])) for i in ids}
    o = len(V)
    r1 = {i: o + k for k, i in enumerate(ids)}
    r2 = {i: o + len(ids) + k for k, i in enumerate(ids)}
    A = np.array([V[i] - N[i] * thick for i in ids])
    B = np.array([V[i] - N[i] * (thick * 1.6) + inward[i] * depth for i in ids])
    add = []
    for a, b in border:
        add += [(b, a, r1[a]), (b, r1[a], r1[b]), (r1[b], r1[a], r2[a]), (r1[b], r2[a], r2[b])]
    lining = np.concatenate([np.zeros(o), np.full(len(ids), 0.35), np.full(len(ids), 1.0)])
    return np.concatenate([V, A, B]), np.concatenate([T, np.array(add, int)]), lining


# ---- noise ------------------------------------------------------------------------------------------------
def _h(i, j, k, seed):
    n = (i * 374761393 + j * 668265263 + k * 2147483647 + seed * 1274126177) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0


def noise(P, seed=0):
    P = np.asarray(P, float) + 1000.0
    I = np.floor(P).astype(np.int64)
    f = P - I
    f = f * f * (3 - 2 * f)
    r = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                r = r + w * _h(I[:, 0] + dx, I[:, 1] + dy, I[:, 2] + dz, seed)
    return r * 2 - 1


def ridged(P, seed=0):
    return 1 - 2 * np.abs(noise(P, seed)) + 0.45 * (1 - 2 * np.abs(noise(P * 2.03, seed + 7)))


# ---- lookups ----------------------------------------------------------------------------------------------
class Near:
    def __init__(self, V):
        self.t = KDTree(len(V))
        for i, v in enumerate(V):
            self.t.insert(Vector(v), i)
        self.t.balance()

    def take(self, P, attr, k=6):
        out = np.zeros((len(P),) + attr.shape[1:])
        for i, p in enumerate(P):
            r = self.t.find_n(Vector(p), k)
            w = np.array([1 / (d * d + 1e-8) for _, _, d in r])
            out[i] = np.tensordot(w / w.sum(), attr[[j for _, j, _ in r]], axes=1)
        return out


def bvh(V, T):
    return BVHTree.FromPolygons([tuple(v) for v in V], [tuple(int(i) for i in t) for t in T])


def cast(tree, o, d, far=2.0):
    p, n, i, dist = tree.ray_cast(Vector(o), Vector(d), far)
    return (np.array(p), np.array(n)) if p is not None else (None, None)


# ---- lofts ------------------------------------------------------------------------------------------------
def loft(rings, close=True, cap=True):
    """Quads between successive rings (each m x 3)."""
    m = len(rings[0])
    V = np.concatenate(rings)
    F = []
    for i in range(len(rings) - 1):
        for j in range(m if close else m - 1):
            k = (j + 1) % m
            F.append((i * m + j, i * m + k, (i + 1) * m + k, (i + 1) * m + j))
    if cap:
        F.append(tuple(range(m))[::-1])
        F.append(tuple((len(rings) - 1) * m + j for j in range(m)))
    return V, F


def tube(path, radii, m=8, cap=True, up=(0, 0, 1)):
    path = np.asarray(path, float)
    radii = np.broadcast_to(np.asarray(radii, float).reshape(-1, 1) if np.ndim(radii) == 1 else np.asarray(radii, float), (len(path), 2)) \
        if np.ndim(radii) else np.full((len(path), 2), float(radii))
    d = unit(np.gradient(path, axis=0))
    rings = []
    a = np.linspace(0, 2 * np.pi, m, endpoint=False)
    for p, t, r in zip(path, d, radii):
        x = unit(np.cross(t, up)) if abs(np.dot(t, up)) < 0.98 else unit(np.cross(t, (1, 0, 0)))
        y = np.cross(x, t)
        rings.append(p + np.outer(np.cos(a) * r[0], x) + np.outer(np.sin(a) * r[1], y))
    return loft(rings, cap=cap)


def outward(V, T):
    """Flip a closed or nearly closed shell so its normals point away from its inside."""
    c = V[T].mean(1)
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    return T if np.sum(np.einsum("ij,ij->i", fn, c - V.mean(0))) > 0 else T[:, ::-1]


def rounded_box(size, r=0.03, seg=3, puff=0.0):
    ob = obj_from([(x * size[0] / 2, y * size[1] / 2, z * size[2] / 2) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)],
                  [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
    b = ob.modifiers.new("b", "BEVEL")
    b.width, b.segments, b.limit_method = r, seg, "NONE"
    V, T = baked(ob)
    if puff:
        q = V / (np.array(size) / 2)
        V = V + unit(V) * (puff * np.clip(1 - np.abs(q), 0, 1).max(1))[:, None]
    return V, outward(V, T)


def drape(V, T, body, pin=None, slack=0.04, frames=28, stiff=6.0, bend=0.4, mass=0.25, quality=5, gap=0.004, damping=2.0, cut=None):
    """Let cloth hang: Blender's cloth simulation of a garment on a still body. slack: how much wider the cloth is than its
    cut (that is what makes folds); pin: 0..1 per vertex, 1 stays where it is. cut: the same mesh at rest, when V is already bent."""
    key = hashlib.sha1(repr((V.tobytes(), T.tobytes(), np.asarray(body[0]).tobytes(), None if pin is None else np.round(pin, 1).tobytes(), slack, frames, stiff, bend, mass, quality, gap, damping) + (() if cut is None else (np.asarray(cut).tobytes(),))).encode()).hexdigest()
    keep = os.path.join(tempfile.gettempdir(), "people-drape", key + ".npy")  # a simulation is the slow part: never run one twice
    if os.path.exists(keep):
        return np.load(keep)
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 1, frames
    sc.gravity = (0, -9.81, 0)
    bo = obj_from(*body)
    bo.modifiers.new("c", "COLLISION")
    bo.collision.thickness_outer, bo.collision.thickness_inner, bo.collision.cloth_friction = 0.002, 0.03, 12
    ob = obj_from(V, T)
    m = ob.modifiers.new("cloth", "CLOTH")
    s, c = m.settings, m.collision_settings
    s.quality, s.mass, s.air_damping = quality, mass, damping
    s.tension_stiffness = s.compression_stiffness = s.shear_stiffness = stiff
    s.tension_damping = s.compression_damping = 8
    s.bending_model, s.bending_stiffness, s.bending_damping = "ANGULAR", bend, 0.6
    s.shrink_min, s.shrink_max = -slack, 0.0  # none where it is held
    if pin is not None:
        g = ob.vertex_groups.new(name="pin")
        for lv in np.unique(np.round(pin, 1)):
            if lv > 0:
                g.add([int(i) for i in np.nonzero(np.round(pin, 1) == lv)[0]], float(lv), "REPLACE")
        s.vertex_group_mass, s.pin_stiffness = "pin", 1.0
        s.vertex_group_shrink = "pin"
    if cut is not None:
        ob.shape_key_add(name="worn", from_mix=False)
        rk = ob.shape_key_add(name="cut", from_mix=False)
        rk.data.foreach_set("co", np.asarray(cut, float).ravel())
        s.rest_shape_key = rk
    c.use_collision, c.distance_min, c.collision_quality, c.use_self_collision = True, gap, 3, False
    m.point_cache.frame_start, m.point_cache.frame_end = 1, frames
    for f in range(1, frames + 1):
        sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get()
    me = ob.evaluated_get(dg).to_mesh()
    out = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("co", out)
    ob.evaluated_get(dg).to_mesh_clear()
    for o in (ob, bo):
        d = o.data
        bpy.data.objects.remove(o)
        bpy.data.meshes.remove(d)
    out = out.reshape(-1, 3)
    out = out if np.isfinite(out).all() and np.abs(out - V).max() < 0.4 else V
    os.makedirs(os.path.dirname(keep), exist_ok=True)
    np.save(keep, out)
    return out
