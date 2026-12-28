"""Hair grown from the scalp, for the people closest to the camera (film only; look_hair.py decides who and where).

The browser's hair cards say where a haircut goes: which way it is combed, how long it is and how far it stands off the head.
They are read as a flow field here, never as rails. Roots are scattered over the scalp inside the hairline; some 300 guides
start there, each a mix of the cards round it that run the same way; every strand is again a mix of several guides, joins a
round lock towards its tip, and has a slight wave, thickness and shade of its own. At the nape and round the ears the hair is
short and thin, the scalp under it is painted dark with a soft edge, and single long hairs stand off the outline.
The groom happens once, in the undeformed figure; every frame only bends it with the bones. Everything is seeded.
"""
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import look_hair as LH

NP = 13          # points of a strand
GUIDES = 320
U = np.linspace(0, 1, NP, dtype="f4")


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def even(c, m=NP):
    """Curves (n, r, 3) with m points at even distances along each, and their lengths."""
    s = np.concatenate([np.zeros((len(c), 1)), np.cumsum(np.linalg.norm(np.diff(c, axis=1), axis=2), 1)], 1)
    L = np.maximum(s[:, -1], 1e-5)
    out = np.empty((len(c), m, 3), "f4")
    fine = np.linspace(0, c.shape[1] - 1, 4 * c.shape[1])
    ix, w = LH.catmull(fine, c.shape[1])
    f = (c[:, ix] * w[None, ..., None]).sum(2)   # a smooth curve through the rings
    s = np.concatenate([np.zeros((len(c), 1)), np.cumsum(np.linalg.norm(np.diff(f, axis=1), axis=2), 1)], 1)
    for i in range(len(c)):
        at = np.linspace(0, s[i, -1], m)
        for k in range(3):
            out[i, :, k] = np.interp(at, s[i], f[i, :, k])
    return out, L


def nearest(A, B, k):
    """Indices and distances of the k points of B closest to each point of A."""
    I, D = np.empty((len(A), k), int), np.empty((len(A), k), "f4")
    b2 = (B ** 2).sum(1)
    for i in range(0, len(A), 4096):
        a = A[i:i + 4096]
        d = (a ** 2).sum(1)[:, None] + b2[None] - 2 * a @ B.T
        j = np.argpartition(d, k - 1, 1)[:, :k]
        e = np.take_along_axis(d, j, 1)
        o = np.argsort(e, 1)
        I[i:i + 4096], D[i:i + 4096] = np.take_along_axis(j, o, 1), np.sqrt(np.maximum(np.take_along_axis(e, o, 1), 0))
    return I, D


def blend(rng, R, N, src, up, k, soft, first, sharp=2.0, fade=None):
    """Curves from roots R (normals N) as mixes of the source curves near them. One source near the root is picked as the
    leader (so short and long layers stay layers); its neighbours count by how close they are and how much they run its way."""
    S, L = src
    I, D = nearest(R, S[:, 0], min(k, len(S)))
    q = np.arange(len(R))[:, None]
    lead = np.argmax(-D[:, :first] / soft + rng.gumbel(0, 1, (len(R), min(first, I.shape[1]))), 1)
    way = S[I] - S[I][:, :, :1]                       # (n, k, NP, 3) shape of each source from its root
    e = unit(way[:, :, NP // 2]) + unit(way[:, :, -1])
    el = e[q[:, 0], lead][:, None]
    like = np.clip((unit(e) * unit(el)).sum(-1), 0, 1) ** 4
    ratio = np.log(L[I] / L[I[q[:, 0], lead]][:, None])
    w = np.exp(-(D / (soft * 1.5)) ** 2 / 2) * like * np.exp(-(ratio / 0.35) ** 2 / 2) + 1e-6
    w[q[:, 0], lead] = np.maximum(w[q[:, 0], lead], w.max(1)) * 1.2
    w = (w / w.sum(1, keepdims=True))[..., None, None].astype("f4")
    A = S[I]
    m = (A * w).sum(1, keepdims=True)
    spread = np.sqrt((((A - m) ** 2).sum(-1, keepdims=True) * w).sum(1))      # hair drawn into a band closes up
    close = np.clip(spread / np.maximum(spread[:, :1], 1e-4), 0.12, 1.0)
    off = (R - m[:, 0, 0])[:, None]
    high = (off * N[:, None]).sum(-1, keepdims=True)                            # the sources start above the scalp
    flat = off - N[:, None] * high
    P = m[:, 0] + flat * close + N[:, None] * high * (1 - ss(0.0, 0.16, U))[None, :, None]
    return P.astype("f4"), (w[..., 0, 0] * L[I]).sum(1), I[q[:, 0], lead]


class Scalp:
    """Skin of the head, the part of it that carries hair, and how far inside the hairline a point lies."""

    def __init__(self, me, W, head, roots):
        n, nl = len(me.vertices), len(me.loops)
        vi = LH.get(me.loops, "vertex_index", nl, 1, np.int32)
        self.V, self.N = LH.get(me.vertices, "co", n, 3), LH.get(me.vertices, "normal", n, 3)
        kind, y = np.zeros(n), np.zeros(n)
        kind[vi] = LH.get(me.uv_layers[0].data, "uv", nl, 2)[:, 0] * 16
        y[vi] = 1 - LH.get(me.uv_layers["UVMap.001"].data, "uv", nl, 2)[:, 1]
        card = (y > 0.01) & (y < 1.5)
        ls = LH.get(me.polygons, "loop_start", len(me.polygons), 1, np.int32)
        T = np.stack([vi[ls], vi[ls + 1], vi[ls + 2]], 1)
        cap, skin = (np.abs(kind - 2) < 0.3) & ~card, (np.abs(kind) < 0.3) & (head > 0.5)
        near = np.linalg.norm(self.V - roots.mean(0), axis=1) < 0.30
        self.cap_faces, self.skin = cap[T].all(1), (np.abs(kind) < 0.3) & near & (self.V[:, 2] > roots[:, 2].max() - 0.32)  # head and neck
        Ts, Tc = T[(skin & near)[T].all(1)], T[self.cap_faces]
        self.tree = BVHTree.FromPolygons(self.V.tolist(), Ts.tolist())
        self.Ts, self.roots, self.edge = Ts, roots, None
        if len(Tc) > 50:
            key = {}
            weld = np.array([key.setdefault(tuple(p), i) for i, p in enumerate(np.round(self.V[np.unique(Tc)], 4).tolist())])
            back = np.zeros(n, int)
            back[np.unique(Tc)] = weld
            E = np.sort(np.concatenate([back[Tc[:, [0, 1]]], back[Tc[:, [1, 2]]], back[Tc[:, [2, 0]]]]), 1)
            e, c = np.unique(E, axis=0, return_counts=True)
            self.edge = self.V[np.unique(Tc)][np.unique(e[c == 1])]
            self.Tc = Tc
            self.capv = self.V[np.unique(Tc)]
        self.mid = self.V[np.unique(Ts)].mean(0)

    def down(self, P):
        """Closest points on the skin and its normals there."""
        Q, N = np.empty((len(P), 3), "f4"), np.empty((len(P), 3), "f4")
        for i, p in enumerate(P.tolist()):
            a, b, _, _ = self.tree.find_nearest(Vector(p))
            Q[i], N[i] = a, b
        N *= np.where((N * (Q - self.mid)).sum(1) < 0, -1, 1)[:, None]
        return Q, N

    def inside(self, P):
        """Metres inside the hairline (about)."""
        if self.edge is not None:
            d = nearest(P, self.edge, 1)[1][:, 0]
            c = nearest(P, self.capv, 1)[1][:, 0]
            return np.where(c > 0.016, 0, d)
        return np.maximum(0.025 - nearest(P, self.roots, 1)[1][:, 0], 0)

    def sample(self, rng, n):
        """Roots spread over the haired skin, thinning out towards the hairline: points, normals, metres inside."""
        T = self.Tc if self.edge is not None else self.Ts
        a, b, c = (self.V[T[:, i]] for i in range(3))
        area = np.linalg.norm(np.cross(b - a, c - a), axis=1)
        m = int(n * (1.45 if self.edge is not None else 6))
        t = rng.choice(len(T), m, p=area / area.sum())
        r = rng.random((m, 2))
        r[r.sum(1) > 1] = 1 - r[r.sum(1) > 1]
        P = (a[t] + (b - a)[t] * r[:, :1] + (c - a)[t] * r[:, 1:]).astype("f4")
        d = self.inside(P)
        ok = rng.random(m) < 0.25 + 0.75 * ss(0.0, 0.006, d) if self.edge is not None else rng.random(m) < ss(0.0, 0.014, d)
        P, d = P[ok][:n], d[ok][:n]
        if self.edge is not None:                    # a few short ones grow past the line, down the neck and before the ears
            a, b, c = (self.V[self.Ts[:, i]] for i in range(3))
            area = np.linalg.norm(np.cross(b - a, c - a), axis=1)
            t = rng.choice(len(self.Ts), n, p=area / area.sum())
            r = rng.dirichlet((1, 1, 1), n)
            Q = (a[t] * r[:, :1] + b[t] * r[:, 1:2] + c[t] * r[:, 2:]).astype("f4")
            o = nearest(Q, self.capv, 1)[1][:, 0]
            ok = (self.inside(Q) <= 0.002) & (o > 0.006) & (rng.random(n) < 0.7 * np.exp(-(o - 0.006) / 0.007)) & (Q[:, 2] < self.capv[:, 2].max() - 0.10)
            P, d = np.concatenate([P[:n - ok.sum()], Q[ok]]), np.concatenate([d[:n - ok.sum()], np.zeros(ok.sum(), "f4")])
        Q, N = self.down(P)
        return Q, N, d


def paint(me, sc, col):
    """Skin inside the hairline goes dark, with a soft edge: what shows between the roots is shaded scalp, not bare skin."""
    att = me.color_attributes[0]
    C = LH.get(att.data, "color", len(att.data), 4)
    corner = LH.get(me.loops, "vertex_index", len(me.loops), 1, np.int32) if att.domain == "CORNER" else np.arange(len(C))
    ids = np.nonzero(sc.skin)[0]
    d = sc.inside(sc.V[ids])
    f = np.zeros(len(me.vertices), "f4")
    nape = ss(0.55, 0.30, (sc.V[ids, 2] - sc.V[ids, 2].max() + 0.23) / 0.23)
    f[ids] = (0.90 - 0.04 * nape) * ss(-0.004 * nape, 0.012, d) if sc.edge is not None else 0.80 * ss(0.002, 0.016, d)
    # the asset paints the nape almost black well below the hair: back to skin there, shaded off within two centimetres
    lum = C[:, :3].mean(1)
    on = sc.skin[corner]
    flesh = np.median(C[on & (lum > 0.08), :3], 0) if (on & (lum > 0.08)).sum() > 20 else None
    if flesh is not None:
        if sc.edge is not None:
            out = np.maximum(nearest(sc.V[ids], sc.capv, 1)[1][:, 0] - 0.006, 0)
            f[ids] = np.maximum(f[ids], 0.74 * np.exp(-out / 0.012))
            f[ids] = np.where(sc.V[ids, 2] > sc.capv[:, 2].max() - 0.10, 0.90 * ss(0.0, 0.007, d), f[ids])
        C[on & (lum < 0.35 * flesh.mean()), :3] = flesh
    f = f[corner][:, None]
    C[:, :3] = C[:, :3] * (1 - f) + np.asarray(col) * f
    att.data.foreach_set("color", C.ravel())


class Head(LH.Head):
    """Same life as look_hair.Head: made once, bent by the bones in update()."""

    def __init__(self, ob, dist, seed, count, wet):
        self.ob, self.arm = ob, next((m.object for m in ob.modifiers if m.type == "ARMATURE"), None)
        me = ob.data
        if me.users > 1:
            me = ob.data = me.copy()
        self.n = 0
        groups, on = LH.strips(me)
        if not groups:
            return
        rng = np.random.default_rng(seed)
        V = LH.get(me.vertices, "co", len(me.vertices), 3)
        col = me.color_attributes[0]
        C = LH.get(col.data, "color", len(col.data), 4)[:, :3]
        if col.domain == "CORNER":
            c = np.zeros((len(V), 3), "f4")
            c[LH.get(me.loops, "vertex_index", len(me.loops), 1, np.int32)] = C
            C = c
        used = np.unique(np.concatenate([g.ravel() for g in groups.values()]))
        self.V = V[used]
        self.skin(ob, me, used)
        head = np.zeros(len(V), "f4")
        hi = {g.index for g in ob.vertex_groups if g.name.endswith("_head")}
        for v in np.nonzero(V[:, 2] > self.V[:, 2].max() - 0.40)[0]:
            head[v] = sum(g.weight for g in me.vertices[int(v)].groups if g.group in hi)
        cards = [even((V[g[:, :, 0]] + V[g[:, :, 1]]) / 2) for g in groups.values()]
        S, L = np.concatenate([c[0] for c in cards]), np.concatenate([c[1] for c in cards])
        X = np.concatenate([V[g[:, 0, 1]] - V[g[:, 0, 0]] for g in groups.values()])
        sc = Scalp(me, self.W, head, S[:, 0])
        base = np.median(np.concatenate([C[g].mean((1, 2)) for g in groups.values()]), 0)
        self.groom(rng, sc, S, L, X, base, dist, count, wet)
        self.weights()
        paint(me, sc, base * 0.55)
        self.drop(me, on | sc.cap_faces if len(sc.Ts) > 300 else on)
        self.build(ob.name)

    def groom(self, rng, sc, S, L, X, base, dist, count, wet):
        q, _ = sc.down(S[:, 0])
        d = np.linalg.norm(S[:, 0] - q, axis=1)
        turns = np.median(L / np.maximum(np.linalg.norm(S[:, -1] - S[:, 0], axis=1), 1e-4))
        curly = turns > 1.35
        tail = d > np.median(d) + 0.009 if not curly else np.zeros(len(d), bool)   # a tail or a bun: tied hair, no roots here
        S0, L0 = S[~tail], L[~tail]
        n_tail = int(count * 0.28) if tail.sum() > 8 else 0
        n = count - n_tail
        # guides
        R, N, ins = sc.sample(rng, GUIDES * 6)
        pick, far = [0], np.full(len(R), 9.0)
        for _ in range(min(GUIDES, len(R)) - 1):
            far = np.minimum(far, np.linalg.norm(R - R[pick[-1]], axis=1))
            pick.append(int(np.argmax(far * (0.7 + 0.3 * rng.random(len(R))))))
        R, N, ins = R[pick], N[pick], ins[pick]
        G, GL, _ = blend(rng, R, N, (S0, L0), None, 9, 0.013, 5)
        # combed over the skull, not through it; and nothing on the head stands far above its neighbours like a horn
        q, b = sc.down(G.reshape(-1, 3))
        h = ((G.reshape(-1, 3) - q) * b).sum(1)
        way = np.linalg.norm(G.reshape(-1, 3) - q, axis=1)
        head = G[..., 2].ravel() > sc.V[:, 2].max() - 0.17
        most = np.percentile(way[head], 80) * 1.08 if head.any() else 9.0
        least = np.tile(0.0022 + 0.004 * np.minimum(1.0, np.arange(NP) / 5), len(G))
        to = np.where(head, np.clip(h, least, most), np.maximum(h, np.where(way < 0.03, least, -9)))
        G += (b * (to - h)[:, None]).reshape(G.shape).astype("f4") * (U > 0)[None, :, None]
        far = head & (way > most) & (to >= most - 1e-6)
        G.reshape(-1, 3)[far] = (q + (G.reshape(-1, 3) - q) * (most / np.maximum(way, 1e-6))[:, None])[far]
        # strands
        R, N, ins = sc.sample(rng, n)
        n = len(R)
        P, PL, lead = blend(rng, R, N, (G, GL), None, 5, 0.010, 3)
        # short and thin at the nape and before the ears; the hair of the forehead is as long as the rest
        low = ss(0.45, 0.25, (R[:, 2] - self.V[:, 2].max() + 0.23) / 0.23) if not n_tail else np.ones(n) * 0.3
        fine = (1 - ss(0.0005, 0.008, ins * rng.uniform(0.6, 1.5, n))) * (0.20 + 0.80 * low) * (0.4 if n_tail else 1)  # tied hair is as thick at the temple as anywhere
        cut = np.clip(1 - np.abs(rng.normal(0, 0.13, n)), 0.5, 1) * (1 - 0.38 * fine)
        cut = np.where((ins <= 0) & (low > 0.2), np.minimum(cut, 0.016 * rng.uniform(0.5, 1.4, n) / np.maximum(PL, 1e-3)), cut)
        cut = np.maximum(cut, np.minimum(0.007 / np.maximum(PL, 1e-3), 1))
        P = self.trim(P, cut)
        lock = self.locks(rng, P, R, dist, wet, curly)
        # wisps of some twenty hairs: what the eye takes for a strand from a few steps away. Each has its own shade and shine
        nw = int(np.clip(n / 22, 300, 1700))
        c = rng.choice(n, nw, replace=False)
        feat = np.concatenate([P[:, 3], P[:, NP // 2], P[:, -1] * 0.4], 1)
        I, D = nearest(feat, feat[c], 1)
        wisp = I[:, 0]
        P += (P[c][wisp] - P) * ((rng.uniform(0.35, 0.80, nw)[wisp] * ss(0.030, 0.010, D[:, 0]))[:, None] * ss(0.05, 0.55, U)[None])[..., None]
        if n_tail:
            T, tl = S[tail], L[tail]
            k = rng.integers(0, len(T), n_tail)
            j = nearest(T[:, 0], T[:, 0], min(4, len(T)))[0][k, rng.integers(0, min(4, len(T)), n_tail)]
            m = rng.uniform(0, 0.45, (n_tail, 1, 1))
            t = np.where(np.linalg.norm(T[k][:, -1] - T[j][:, -1], axis=1)[:, None, None] < 0.03, m, 0)
            B = T[k] * (1 - t) + T[j] * t
            x = unit(X[tail][k])[:, None]
            y = unit(np.cross(unit(np.gradient(B, axis=1)), x))
            B = B + x * (rng.normal(0, 0.0045, (n_tail, 1)) * (1 + 0.3 * U))[..., None] + y * rng.normal(0, 0.0022, (n_tail, 1))[..., None]
            B = self.trim(B, np.clip(1 - np.abs(rng.normal(0, 0.10, n_tail)), 0.5, 1))
            P = np.concatenate([P, B])
            lock = np.concatenate([lock, lock.max() + 1 + k])
            fine = np.concatenate([fine, np.zeros(n_tail)])
            wisp = np.concatenate([wisp, nw + rng.integers(0, 60, n_tail)])
            nw += 60
        n = len(P)
        P, wild = self.waves(rng, P, lock, sc.mid, wet, curly)
        px = 0.0012 * dist
        r = np.clip(0.042 * px, 0.000045, 0.00024) * rng.uniform(0.7, 1.25, n)
        r = r * np.where(wild, 0.65, 1) * (1 - 0.45 * fine)
        rad = r[:, None] * (1 - 0.70 * U[None] ** 2.5) * np.where(U[None] > 0.99, 0.3, 1)
        nl = lock.max() + 1
        fair = ss(0.06, 0.25, float(base.mean()))        # grey and fair heads: every hair its own, a good part still dark
        cool = base * (1 - 0.7 * fair) + base.mean() * np.array([0.86, 0.98, 1.10]) * 0.7 * fair
        tone = cool * (np.exp(rng.normal(0, 0.24, nl))[lock] * np.exp(rng.normal(0, 0.42, nw))[wisp] * np.exp(rng.normal(0, 0.30 + 0.20 * fair, n)))[:, None]
        tone = np.where(rng.random(n)[:, None] < 0.30 * fair, tone * 0.22, tone)
        tone = np.minimum(tone * (1 + (1 - fair) * rng.uniform(0, 1, n)[:, None] * np.array([0.14, 0.04, -0.05])), 0.80)
        tone = np.where(rng.random(n)[:, None] < 0.012, np.array([0.30, 0.30, 0.31]), tone)
        self.P = P.astype("f4")
        o = unit(P - sc.mid) + 0.0
        self.O = o.astype("f4")
        self.n = n
        self.parts = [dict(k=NP, g=np.empty((n, 1)), ix=np.empty((1, 1)), rad=rad.astype("f4").ravel(), t=np.tile(U, n).astype("f4"), rnd=rng.random(n).astype("f4"),
                           lock=np.clip(rng.beta(1.1, 1.9, nw)[wisp] + 0.1 * rng.random(nl)[lock], 0, 1).astype("f4"), col=tone)]

    @staticmethod
    def trim(P, cut):
        s = cut[:, None] * U[None] * (NP - 1)
        i = np.minimum(s.astype(int), NP - 2)
        f = (s - i)[..., None]
        return np.take_along_axis(P, i[..., None], 1) * (1 - f) + np.take_along_axis(P, i[..., None] + 1, 1) * f

    def locks(self, rng, P, R, dist, wet, curly):
        """Strands of one lock close up towards the tip, onto a few points round its middle, so that it is round and frayed."""
        n = len(P)
        m = 480 if curly else 170
        c = rng.choice(n, min(m, n), replace=False)
        feat = lambda A, B: np.concatenate([A, B[:, NP // 2] * 0.8, B[:, -1] * 0.35], 1)  # noqa: E731
        I, D = nearest(feat(R, P), feat(R[c], P[c]), 1)
        lock = I[:, 0]
        tight = (rng.uniform(0.45, 0.80, len(c)) if curly else rng.uniform(0.40, 0.85, len(c)) if wet else rng.uniform(0.25, 0.80, len(c)))[lock]
        tight = tight * ss(0.035, 0.012, D[:, 0])
        if not curly:                                                                  # short hair does not hang in locks
            tight = tight * np.clip(np.linalg.norm(np.diff(P, axis=1), axis=2).sum(1) / 0.13, 0.40, 1)
        sub = rng.integers(0, 7, n)
        side = rng.normal(0, 0.0030 if curly else 0.0036, (len(c), 7, 3))[lock, sub]
        g = (tight[:, None] * ss(0.12, 1.0, U)[None])[..., None]
        P[:] = self.trim(P, rng.uniform(0.80, 1.0, len(c))[lock])                     # cut, but not to one line
        P += (P[c][lock] + side[:, None] - P) * g
        return lock

    @staticmethod
    def waves(rng, P, lock, mid, wet, curly):
        n, nl = len(P), lock.max() + 1
        D = unit(np.gradient(P, axis=1))
        O = unit(P - mid)
        X = unit(np.cross(D, O))
        Y = np.cross(X, D)
        size = np.clip(np.linalg.norm(np.diff(P, axis=1), axis=2).sum(1) / 0.09, 0.12, 1.3)[:, None]
        a, f, p = np.abs(rng.normal(0.0030, 0.0022, (nl, 1)))[lock], rng.uniform(3, 8.5, (nl, 1))[lock], rng.uniform(0, 6.3, (nl, 1))[lock]
        if curly:
            a, f = rng.uniform(0.002, 0.0045, (nl, 1))[lock], rng.uniform(6, 10, (nl, 1))[lock]
        x = a * np.sin(f * U + p) * ss(0, 0.4, U)
        y = (a * np.cos(f * U + p) if curly else 0.5 * a * np.sin(f * 0.8 * U + p * 2)) * ss(0, 0.4, U)
        y = y + rng.normal(0, 0.0028, (nl, 1))[lock] * ss(0.15, 0.8, U)      # locks lie over and under each other
        x = x + rng.normal(0, 0.0045, (nl, 1))[lock] * U ** 1.5
        b, h, r = np.abs(rng.normal(0, 0.0014, (n, 1))), rng.uniform(4, 13, (n, 1)), rng.uniform(0, 6.3, (n, 1))
        x = x + b * np.sin(h * U + r) * U ** 0.7
        y = y + 0.7 * b * np.sin(h * 0.8 * U + r * 3) * U ** 0.7
        # single hairs that left their lock: a few of them long and far out
        w = rng.random(n)
        wild = w < (0.03 if wet else 0.06)
        out = wild * np.where(rng.random(n) < 0.25, rng.uniform(0.008, 0.024, n), rng.uniform(0.002, 0.009, n))
        y = y + out[:, None] * U ** 1.6
        x = x + (wild * rng.normal(0, 0.010, n))[:, None] * U ** 1.5
        return P + X * (x * size)[..., None] + Y * (y * size)[..., None], wild

    def weights(self):
        """The cards' bone weights change with height only: read them off along z."""
        z, o = self.V[:, 2], np.argsort(self.V[:, 2])
        self.used = np.nonzero(self.W.max(0) > 0.002)[0]
        cuts = np.array_split(o, 24)
        zb = np.array([z[c].mean() for c in cuts])
        pz = self.P[..., 2].ravel()
        W = np.stack([np.interp(pz, zb, [self.W[c, b].mean() for c in cuts]) for b in self.used], 1)
        self.PW = (W / W.sum(1, keepdims=True)).astype("f4")

    def bones(self, get_eval):
        if self.arm is None:
            return np.tile(np.array(get_eval(self.ob).matrix_world, "f4"), (len(self.used), 1, 1))
        a = get_eval(self.arm)
        own = self.arm.matrix_world.inverted() @ self.ob.matrix_world if self.ob.parent != self.arm else self.ob.matrix_local
        out = []
        for i in self.used:
            b = a.pose.bones.get(self.names[i])
            out.append(np.array(a.matrix_world @ b.matrix @ b.bone.matrix_local.inverted() @ own, "f4") if b else np.eye(4, dtype="f4"))
        return np.array(out)

    def update(self, get_eval):
        M = (self.PW @ self.bones(get_eval)[:, :3].reshape(len(self.used), 12)).reshape(-1, 3, 4)
        P, O = self.P.reshape(-1, 3), self.O.reshape(-1, 3)
        pos = (np.einsum("nij,nj->ni", M[:, :, :3], P) + M[:, :, 3]).astype("f4")
        out = unit(np.einsum("nij,nj->ni", M[:, :, :3], O))
        lie = unit(np.gradient(pos.reshape(-1, NP, 3), axis=1)).reshape(-1, 3)
        self.curves.hide_render = not np.isfinite(pos).all() or np.ptp(pos, 0).max() < 0.05  # not on stage (scaled away)
        self.cu.position_data.foreach_set("vector", pos.ravel())
        self.cu.attributes["out"].data.foreach_set("vector", out.astype("f4").ravel())
        self.cu.attributes["lie"].data.foreach_set("vector", lie.astype("f4").ravel())
        self.cu.update_tag()
