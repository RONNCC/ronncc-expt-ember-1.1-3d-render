"""Hair as layered cards: roots on the scalp behind a hairline, each card combed along a flow field, held off the skull by its
own volume and pulled down once it hangs free. The strands inside a card are cut out by the material (uv1: x = (card + across) / 8,
y = root 0.02 .. tip 1; y = 0 marks everything that is not a card)."""
import os

import numpy as np
from mathutils import Vector

import geo as G

unit, ss = G.unit, G.smoothstep
FRONT = dict(part=0.835, fringe=0.83, thin=0.875, bob=0.84, long=0.845, pony=0.825, bun=0.815, perm=0.835, crop=0.85)


class Scalp:
    def __init__(self, P):
        B = self.B = P.B
        m = B.w("head") > 0.5
        Q = B.V[m]
        self.P, self.tree = P, P.headtree
        self.top, zf, self.zb = Q[:, 1].max(), Q[:, 2].max() - 0.012, Q[:, 2].min()
        self.chin = P.my - 0.045
        self.hh, self.zc, self.hz = self.top - self.chin, (zf + self.zb) / 2 - 0.004, (zf - self.zb) / 2
        self.hw = np.abs(Q[Q[:, 1] > P.mid[1] + 0.02][:, 0]).max()
        self.c = np.array([0, self.chin + 0.60 * self.hh, self.zc - 0.005])

    def uq(self, V):
        V = np.asarray(V, float)
        return (V[..., 2] - self.zc) / self.hz, (V[..., 1] - self.chin) / self.hh

    def line(self, V, style, seed=1):
        """metres above the hairline: temples step back, a sideburn before the ear, the nape low."""
        V = np.atleast_2d(V)
        u, q = self.uq(V)
        f = FRONT[style]
        nape = 0.10 if style in ("part", "fringe", "thin", "crop") else 0.03
        side = 0.47 if style in ("part", "fringe", "thin", "crop") else 0.52
        # measured on the bodies: the ear stands between u -0.17 and 0.5, its top at q 0.56; the hair runs a finger's breadth round it
        ln = np.interp(u, [-1.2, -0.52, -0.36, -0.25, -0.16, 0.0, 0.30, 0.38, 0.47, 0.58, 0.69, 0.85, 1.2],
                       [nape, nape + 0.03, 0.22, 0.42, 0.555, 0.590, 0.595, side + 0.01, side + 0.02, f - 0.13, f - 0.035, f, f + 0.005])
        a = np.arctan2(V[:, 0], V[:, 2] - self.zc)
        return (q - ln) * self.hh + 0.0035 * G.noise(np.stack([a * 14, q * 9, u * 5], 1), seed) + 0.002 * G.noise(np.stack([a * 40, q * 25, u * 9], 1), seed + 1)

    def near(self, p, garment=True):
        q, n, _, d = self.tree.find_nearest(Vector(p))
        q, n = np.array(q), np.array(n)
        if n @ (q - self.c) < 0:
            n = -n
        return q, n, (np.asarray(p) - q) @ n


def skull(P):
    """The head with its ears ironed flat: points and normals."""
    if getattr(P, "_skull", None) is None:
        B, m = P.B, P.B.w("head") > 0.5
        V = G.smooth(B.V, B.T, 120, mask=((P.ear > 0.05) & m) * 1.0)
        P._skull = V, np.where((P.ear > 0.02)[:, None], G.normals(V, B.T), B.N)
    return P._skull


def cards(P, S, style, col, seed, count=1.0, vol=1.0, length=1.0, fringe=None, part=None, end=None, grey=0.0, tie=None):
    rng = np.random.default_rng(seed)
    B = P.B
    hh, hw, zc, hz, chin, top = S.hh, S.hw, S.zc, S.hz, S.chin, S.top
    k = hh / 0.225
    ear = P.ear
    m = (B.w("head") > 0.5) & (B.V[:, 1] > chin)
    T = B.T[m[B.T].all(1)]
    SV = skull(P)[0]
    A = np.linalg.norm(np.cross(SV[T[:, 1]] - SV[T[:, 0]], SV[T[:, 2]] - SV[T[:, 0]]), axis=1)

    def roots(n, lo, hi, cond=None, spacing=0.75):
        t = T[rng.choice(len(T), 14000, p=A / A.sum())]
        r = rng.random((len(t), 2))
        r[r.sum(1) > 1] = 1 - r[r.sum(1) > 1]
        X = SV[t[:, 0]] + (SV[t[:, 1]] - SV[t[:, 0]]) * r[:, :1] + (SV[t[:, 2]] - SV[t[:, 0]]) * r[:, 1:]
        s = S.line(X, style, seed)
        ok = (s > lo) & (s < hi) & (ear[t].max(1) < 0.3)  # nothing grows out of the ear itself
        if cond is not None:
            u, q = S.uq(X)
            ok &= cond(X, u, q)
        X = X[ok]
        out, d = [], np.full(len(X), 9.0)
        i = 0
        for _ in range(min(n, len(X))):  # spread out: farthest point first, with a little chance
            out.append(X[i])
            d = np.minimum(d, np.linalg.norm(X - X[i], axis=1))
            i = int(np.argmax(d * (spacing + (1 - spacing) * rng.random(len(d)))))
        return np.array(out).reshape(-1, 3)
    lug = B.V[(ear > 0.45) & (B.w("head") > 0.5)] if style in ("part", "crop", "fringe", "thin", "perm") else None
    crown = np.array([0.18 * hw, top, zc - 0.32 * hz])
    px = (0.36 if part is None else part) * hw
    tie = np.array([0, chin + (0.58 if tie is None else tie) * hh, S.zb - 0.012]) if style in ("pony", "bun") else None
    down = np.array([0, -1.0, 0])
    VV, NN, UV, FF, CC = [], [], [], [], []

    def flow(p, n, u, q):
        if style in ("pony", "bun"):
            return unit(tie - p + (0, 0.05 * max(0, u), 0))
        if style in ("part", "bob", "long", "crop"):
            s = 1 if p[0] > px else -1
            up = ss(0.72, 0.92, q)
            if style in ("part", "crop"):
                d = np.array([s * 1.0, 0.0, 0.10 - 0.35 * ss(0.0, 0.9, u)]) * up + np.array([0, -1.0, -0.40]) * (1 - up)
                return d if u > -0.45 else d * 0.3 + np.array([0, -1.0, -0.3]) * 0.7
            return np.array([s * 1.0, -0.2, -0.25 * ss(0.2, 1, u) + 0.0]) * up + np.array([0, -1.0, -0.12]) * (1 - up)
        d = p - crown
        d = unit(d * (1, 0.2, 1)) * ss(0.70, 0.97, q) + down * (1 - ss(0.70, 0.97, q))
        return d

    def strand(p0, L, w, h0, rise, n=5, fall=0.0, jit=0.10, stop=None, shade=1.0, curl=None, d0=None, taper=0.7, vary=0.20):
        p = np.array(p0, float)
        ju = rng.normal(0, jit)
        pts, nrm, dirs = [], [], []
        st = L / (n - 1)
        h0, rise = h0 * k, rise * k
        # what grows at the temples of a bob is swept behind the cheek, or the face is lost from the side
        fallen = unit(np.array([0, -1.0, -0.62 * ss(0.20, 0.55, S.uq(p)[0])])) if style in ("bob", "long") and d0 is None else down
        for i in range(n):
            t = i / (n - 1)
            s, nn, dist = S.near(p)
            tgt = h0 + rise * (1 - (1 - t) ** 2)
            if dist < tgt or (fall == 0 and p[1] > chin + 0.2 * hh):
                p = s + nn * tgt
            if P.shell is not None and fall and p[1] < chin + 0.1 * hh:
                q, gn, _, gd = P.shell.find_nearest(Vector(p))
                q, gn = np.array(q), np.array(gn)
                if gn @ (q - (0, q[1], -0.02)) < 0:
                    gn = -gn
                if (p - q) @ gn < 0.010:
                    p = q + gn * (0.010 + 0.004 * rng.random())
            if lug is not None and i > 1 and ((lug - p) ** 2).sum(1).min() < 0.0045 ** 2:
                break  # short hair is cut round the ear, never through it
            u, q_ = S.uq(p)
            if lug is not None and i > 1 and q_ < 0.44 and u > -0.32:
                break  # nor does it hang below a sideburn
            d = flow(p, nn, u, q_) if d0 is None else np.asarray(d0, float)
            free = fall * ss(0.0, 0.3, t) * ss(0.95, 0.70, q_)
            d = unit(d) * (1 - free) + fallen * free
            side = np.cross(nn, unit(d))
            d = unit(d) + side * ju
            if free < 0.5:
                d = d - nn * (d @ nn)
            d = unit(d)
            pts.append(p.copy()), nrm.append(nn), dirs.append(d)
            if stop is not None and p[1] < stop:
                break
            p = p + d * st
        if len(pts) < 3:
            return
        pts = np.array(pts)
        if curl:
            a = rng.uniform(0, 6.28) + np.linspace(0, curl[1], len(pts))
            for i in range(len(pts)):
                x = unit(np.cross(nrm[i], dirs[i]))
                pts[i] += (x * np.cos(a[i]) + nrm[i] * (0.6 + 0.6 * np.sin(a[i]))) * curl[0] * min(1, 0.15 + i / 2.5)  # out of the hair below, not beside it
        D = unit(np.gradient(pts, axis=0))
        b, card = len(VV), rng.integers(0, 8)
        flip = rng.random() < 0.5
        tone = shade * rng.uniform(1 - vary, 1 + vary)
        g_ = grey * rng.uniform(0.35, 0.85)  # grey comes hair by hair, so no lock is white beside a black one
        base = np.array(col) * (1 - g_) + np.array((0.62, 0.61, 0.60)) * g_
        was = None
        for i, (p, n_, d) in enumerate(zip(pts, nrm, D)):
            t = i / (len(pts) - 1)
            soft = unit(unit(p - S.c) * 0.5 + n_ * 0.5)
            soft = unit(soft - d * (soft @ d) * 0.85)
            x = unit(np.cross(d, soft))
            if curl:  # a curl turns with its hair: a card that flips over from one step to the next is pinched into arrowheads
                x = x if was is None else unit(was - d * (was @ d) + 0.35 * x * np.sign(x @ was))
                was = x
            ww = 0.5 * w * k * (1 - (1 - taper) * t) * ((0.7 if not curl else 0.15) + (0.3 if not curl else 0.85) * min(1, t * 4)) * (1 - 0.8 * ss(0.62, 1.0, t))  # a lock ends in a point
            for sx in (-1, 1):
                VV.append(p + x * sx * ww - soft * 0.0012 * abs(sx))
                NN.append(unit(soft + x * sx * 0.45))
                UV.append(((card + (0.02 + 0.96 * ((sx > 0) ^ flip))) / 8, 0.02 + 0.98 * t))
                CC.append(base * tone * (0.62 + 0.38 * min(1, t * 3) if not curl else 1.0 - 0.3 * t) * (1 + 0.12 * t))
        for i in range(len(pts) - 1):
            FF.append((b + 2 * i, b + 2 * i + 1, b + 2 * i + 3, b + 2 * i + 2))

    def edge(n, L=0.030, w=0.013):  # short fine hair breaking up the hairline
        for p in roots(n, -0.001, 0.007):
            u, q = S.uq(p)
            strand(p, (L if q > 0.7 else L * 0.6) * rng.uniform(0.6, 1.1), w * rng.uniform(0.6, 1.1), 0.0006, 0.0035, 3, jit=0.25, taper=0.5)
    N = lambda n: int(n * count * 0.86)
    trim = lambda u, q: 1 - 0.5 * ss(-0.30, -0.15, u) * ss(0.52, 0.42, u) * ss(0.80, 0.66, q)  # cut clear of the ear
    if style in ("part", "crop"):
        lenf = lambda u, q, x: (0.030 + 0.075 * ss(0.74, 0.90, q)) * length
        for lay, (h, r) in enumerate(((0.002, 0.004), (0.004, 0.009))):
            for p in roots(N(70 if lay else 80), 0.002, 1, lambda X, u, q: q < 0.80):
                u, q = S.uq(p)
                strand(p, lenf(u, q, p[0]) * trim(u, q) * rng.uniform(0.8, 1.15), 0.015, h, r * (0.5 + ss(0.45, 0.8, q)), 4)
        for lay in range(2):
            for p in roots(N(60), 0.001, 1, lambda X, u, q: (q > 0.76)):
                u, q = S.uq(p)
                f = ss(0.35, 0.9, u)
                strand(p, 0.092 * length * rng.uniform(0.75, 1.15), 0.016, 0.004 + 0.003 * lay, (0.008 + 0.013 * f + 0.004 * lay) * vol, 6, jit=0.09)
        edge(N(56))
    elif style in ("fringe", "thin"):
        thin = style == "thin"
        for lay in range(2):
            for p in roots(N(78), 0.002, 1, lambda X, u, q: q < 0.80):
                u, q = S.uq(p)
                strand(p, (0.034 + 0.02 * ss(0.5, 0.8, q)) * length * trim(u, q) * rng.uniform(0.8, 1.2), 0.015, 0.002 + 0.002 * lay, (0.005 + 0.004 * lay) * vol, 4)
        for lay in range(1 if thin else 2):
            for p in roots(N(58 if thin else 64), 0.001, 1, lambda X, u, q: q > 0.76):
                u, q = S.uq(p)
                L = 0.085 if not thin else 0.06
                front = not thin and u > 0.30  # beside it, over the temples, thin locks too: wide ones end in thick points
                # what falls forward is cut above the brows too, and combed thinner
                strand(p, L * length * rng.uniform(0.75, 1.15), 0.011 if front or thin else 0.0105 if u > -0.05 else 0.017, 0.003 + 0.003 * lay, (0.010 + 0.004 * lay) * vol, 6, jit=0.14, fall=0.25,
                       stop=P.mid[1] + ((0.021 if fringe is None else fringe) + rng.uniform(0.002, 0.016)) * k if front else None, vary=0.10 if thin else 0.20, taper=0.45 if u > -0.05 and not thin else 0.7)
        if not thin:
            lo = P.mid[1] + (0.021 if fringe is None else fringe) * k
            for p in roots(N(52), 0.0, 0.022, lambda X, u, q: (u > 0.45)):  # many thin locks that stand a little off the forehead: a few wide ones look wet and stuck on
                strand(p, 0.072, rng.uniform(0.006, 0.010), 0.004, 0.014 * vol, 5, fall=0.35, jit=0.10, stop=lo + rng.uniform(0.0, 0.012) * k, taper=0.5)
        edge(N(50), 0.028)
    elif style in ("bob", "long"):
        yend = chin + (0.02 if style == "bob" else -0.42) * hh if end is None else chin + end * hh
        n = 8 if style == "bob" else 10
        for lay in range(3):
            for p in roots(N((66, 58, 48)[lay]), 0.001, 1, (lambda X, u, q: (q < 0.80)) if lay == 0 else (lambda X, u, q: (q > 0.62))):
                u, q = S.uq(p)
                L = max(0.05, p[1] - yend + 0.05 + 0.03 * ss(0.8, 1, q))
                strand(p, L, 0.024 if lay == 0 else 0.020, 0.003 + 0.003 * lay, (0.006 + 0.007 * lay) * vol, n, fall=0.92, jit=0.05, stop=yend + rng.normal(0, 0.010) + 0.012 * lay, shade=0.8 + 0.12 * lay)
        if fringe is not None:
            for p in roots(N(34), 0.0, 0.03, lambda X, u, q: (u > 0.45) & (np.abs(X[:, 0]) < 0.75 * hw)):
                strand(p, 0.09, rng.uniform(0.012, 0.018), 0.005, 0.013, 6, fall=0.6, jit=0.08, d0=(p[0] * 3, -0.35, 1.0), stop=P.mid[1] + (fringe + rng.uniform(-0.004, 0.008)) * k)
            for p in roots(N(30), 0.0, 0.03, lambda X, u, q: (u > 0.45) & (np.abs(X[:, 0]) < 0.75 * hw)):  # darker locks under them, cut a little higher: between the points one saw bright forehead
                strand(p, 0.09, rng.uniform(0.012, 0.018), 0.002, 0.008, 6, fall=0.6, jit=0.05, d0=(p[0] * 3, -0.35, 1.0), stop=P.mid[1] + (fringe + rng.uniform(0.002, 0.009)) * k, shade=0.65)
        for sx in (1, -1):  # locks before the ears
            for p in roots(N(7), 0.0, 0.03, lambda X, u, q: (u > 0.10) & (u < 0.40) & (q > 0.55) & (X[:, 0] * sx > 0)):
                strand(p, p[1] - yend + 0.03, rng.uniform(0.008, 0.016), 0.004, 0.010, n, fall=0.95, jit=0.05, stop=yend + 0.02 + rng.uniform(-0.01, 0.04))
        edge(N(40), 0.045)
    elif style in ("pony", "bun"):
        for lay in range(2):
            for p in roots(N(86 if lay == 0 else 62), 0.001, 1):
                L = np.linalg.norm(tie - p) * 1.18
                strand(p, L, 0.017, 0.0022 + 0.002 * lay, (0.004 + 0.005 * lay) * vol, 7, jit=0.03, shade=0.85 + 0.15 * lay, taper=0.6)
        edge(N(54), 0.040)
        if fringe is not None:
            for p in roots(N(26), 0.0, 0.022, lambda X, u, q: (u > 0.5) & (np.abs(X[:, 0]) < 0.72 * hw)):
                strand(p, 0.085, rng.uniform(0.010, 0.016), 0.004, 0.011, 6, fall=0.6, jit=0.10, d0=(p[0] * 3, -0.3, 1.0), stop=P.mid[1] + (fringe + rng.uniform(-0.004, 0.008)) * k)
        for sx in (1, -1):  # what slipped out of the band
            for p in roots(3, 0.0, 0.012, lambda X, u, q: (u > 0.42) & (u < 0.60) & (q > 0.55) & (X[:, 0] * sx > 0)):
                strand(p, rng.uniform(0.05, 0.10), 0.007, 0.002, 0.006, 6, fall=0.95, jit=0.08)
        if style == "pony":
            for i in range(N(34)):
                a = rng.uniform(0, 6.28)
                r = 0.012 * np.sqrt(rng.random())
                q = tie + (np.cos(a) * r, np.sin(a) * r + 0.004, -0.006)
                n = 7
                L = rng.uniform(0.15, 0.22) * length * k
                out = np.array([np.cos(a) * 0.35, 0.25 + 0.2 * np.sin(a), -1.0])
                pts = [q + unit(out) * min(t * L, 0.028) * (1 - 0.35 * t) + down * L * max(0, t - 0.08) * 1.0 + np.array([np.cos(a) * 0.012, 0, -0.012 * np.sin(np.pi * t)]) * ss(0, 0.5, t) for t in np.linspace(0, 1, n)]
                raw(pts, unit(np.array([np.cos(a) * 0.7, 0, -1.0])), 0.016, rng, VV, NN, UV, FF, CC, col, k)
        else:
            c = tie + (0, 0.004, -0.017 * k)
            R = 0.031 * k
            for i in range(N(58)):
                ax = unit(np.array([rng.normal(0, 0.45), rng.normal(0, 0.45), 1.0]))
                x = unit(np.cross(ax, (0, 1, 0)))
                y = np.cross(ax, x)
                a0, span, tilt = rng.uniform(0, 6.28), rng.uniform(1.4, 2.4), rng.uniform(-0.6, 0.75)
                pts, r = [], R * rng.uniform(0.93, 1.05)
                for t in np.linspace(0, 1, 6):
                    a = a0 + span * t
                    pts.append(c + (ax * -np.sin(tilt) + (x * np.cos(a) + y * np.sin(a)) * np.cos(tilt)) * r * (1, 1, 0.82))
                raw(pts, None, 0.015, rng, VV, NN, UV, FF, CC, col, k, centre=c)
    elif style == "perm":
        light = 0.64 if float(os.environ.get("PEOPLE_FINE", 1)) <= 1 else 1  # the browser's triangles
        for lay in range(3):
            for p in roots(N((100, 118, 118)[lay] * light), 0.0, 1):
                u, q = S.uq(p)
                brow = ss(0.42, 0.62, u) * ss(0.60, 0.74, q)
                L = rng.uniform(0.045, 0.075) * (1 - 0.42 * brow)  # curls stand over the forehead, they are not plastered on it
                strand(p, L, 0.0105, 0.003 + 0.005 * lay * ss(0.35, 0.7, q), (0.007 + 0.006 * lay) * vol * (0.5 + 0.5 * ss(0.3, 0.6, q)), 8, jit=0.5, curl=(0.0065, rng.choice([-1, 1]) * rng.uniform(5, 8)), shade=0.88 + 0.07 * lay, taper=0.45, vary=0.08, stop=P.mid[1] + 0.034 * k if brow > 0.3 else None)
        edge(N(40), 0.025)
    return np.array(VV), np.array(NN), np.array(UV), G.tris(FF), np.array(CC)


def raw(pts, face, w, rng, VV, NN, UV, FF, CC, col, k, centre=None):
    pts = np.array(pts)
    D = unit(np.gradient(pts, axis=0))
    b, card, tone = len(VV), rng.integers(0, 8), rng.uniform(0.75, 1.3)
    for i, (p, d) in enumerate(zip(pts, D)):
        t = i / (len(pts) - 1)
        n = unit(p - centre) if centre is not None else face
        n = unit(n - d * (n @ d))
        x = unit(np.cross(d, n))
        for sx in (-1, 1):
            VV.append(p + x * sx * 0.5 * w * k * (1 - 0.35 * t))
            NN.append(unit(n + x * sx * 0.45))
            UV.append(((card + 0.5 + 0.48 * sx) / 8, 0.02 + (0.98 if centre is None else 0.55) * t))
            CC.append(np.array(col) * tone)
    for i in range(len(pts) - 1):
        FF.append((b + 2 * i, b + 2 * i + 1, b + 2 * i + 3, b + 2 * i + 2))


def undercap(P, S, style, vol=1.0, near=420, seed=1):
    """The dense hair next to the scalp: closes the view between the cards."""
    B = S.B
    m = B.w("head") > 0.5
    # the skull right up to the ear: what counts as ear is wider than the ear itself, and leaving it out shaves the head round it.
    # So the ear is ironed flat into the skull first; the hairline then cuts off what lies below
    T = B.T[m[B.T].all(1)]
    V, T, N = G.compact(*(lambda q: (q[0], T, q[1]))(skull(P)))
    s = S.line(V, style, seed)
    u, q = S.uq(V)
    lift = dict(part=0.006, fringe=0.006, thin=0.0095, bob=0.008, long=0.008, pony=0.004, bun=0.004, perm=0.013, crop=0.004)[style] * vol
    h = 0.0012 + lift * ss(0.004, 0.035, s) * (0.4 + 0.6 * ss(0.5, 0.85, q))
    e = np.zeros(len(B.V), bool)
    e[np.unique(B.T[m[B.T].all(1)])] = True
    out = ((B.V[e] - V) * N).sum(1)  # how far the real ear stands off the ironed one: the cap stays under it, in its hollow too
    ear = P.ear[e] > 0.3
    if style in ("bun", "pony"):  # "ear" reaches well above the ear: pulled back, nothing hangs there, and a buried cap showed a bare square
        ear &= s < 0.004
    h = np.where(ear, np.minimum(h, out - 0.002), np.maximum(h, out + 0.0015))  # and outside the skin beside it
    V = V + N * h[:, None]
    V, T = G.clip(V, T, s - 0.005 + (0.016 if style == "thin" else 0.0) * ss(0.40, 0.60, u))  # smoothing and thinning out draw the rim back; nothing else covers it on thin hair
    lab = P.biggest(V, T)
    V, T = G.compact(V, lab)
    V = G.smooth(V, T, 3)
    for i, v in enumerate(V):  # smoothing sinks the rim on a round forehead: skin came through as a bald band behind the fringe
        _, n, d = S.near(v)
        if d < 0.0016 and (style == "thin" or S.uq(v)[0] > 0.5):
            V[i] = v + n * (0.0016 - d)
    return V, T
