"""Build src/living/assets/people.glb: clothed, haired, skinned Hong Kong street people from MakeHuman's CC0 base data.

  ~/.cache/ember-local/py/bin/python tools/assets/people/build_people.py <makehuman clone> <out.glb> [look,look...]

Source: https://github.com/makehumancommunity/makehuman commit a8bc2d54ff0ac92e78ff71431b1023eda42bf482, folder
makehuman/data (CC0 1.0). Bodies, eyes positions, skeleton and skin weights come from it; clothes, hair, shoes, bags and
colours are made here. Every vertex carries: colour (sRGB bytes), uv.x = surface kind / 16 (see KIND), uv.y = tint channel
(0 none, 0.5 trousers or skirt, 1 main garment), a second uv for hair cards
(hair.py) and, per extra face of a look, the shift of the vertex to that face (_F1, _F2: 0.1 mm).
Clothes hang by Blender's cloth simulation on the body (geo.drape), are then thinned out and keep the fine normals.
The film uses a second pack of the same people, src/living/assets/people-film.glb: same script, same simulation, thinned out
four times less (PEOPLE_FINE=4). Only tools/local/export.mjs and src/living/export-gltf.mjs read it; the page never does.
"""
import json
import os
import pickle
import struct
import subprocess
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import geo as G  # noqa: E402
import hair as HR  # noqa: E402
from body import BONES, NAMES, Base, Body, J, between, rot  # noqa: E402

COMMIT = "a8bc2d54ff0ac92e78ff71431b1023eda42bf482"
KIND = dict(skin=0, eye=1, hair=2, cloth=3, knit=4, denim=5, shiny=6, leather=7, sole=8, metal=9, quilt=10, lining=11, tights=12)
ss, unit = G.smoothstep, G.unit
FINE = float(os.environ.get("PEOPLE_FINE", 1))  # triangle targets of the near figures: 1 for the browser, 4 for the film's pack
WHITE = (0.92, 0.92, 0.92)


class Person:
    def __init__(self, base, spec):
        self.s, self.B, self.parts = spec, Body(base, spec["body"]), []
        self.H = self.B.H
        self.grp, self.shell, self.worn = None, None, []
        self.faces = [Body(base, {**spec["body"], **v, "face": {**spec["body"].get("face", {}), **v.get("face", {})}}) for v in spec.get("faces", [])]

    # ---- collect parts ------------------------------------------------------------------------------------
    def add(self, V, T, col, kind, tint=0.0, W=None, near=None, N=None, keep=None, far=1.0, uv1=None, eye=None, crease=None):
        """col: rgb or (n,3); W: weights, a bone name, or None (taken from the nearest skin); near: triangle target."""
        V, T = np.asarray(V, float), np.asarray(T, int) if isinstance(T, np.ndarray) else G.tris(T)
        col = np.broadcast_to(np.asarray(col, float), (len(V), 3)).copy()
        kd = np.broadcast_to(np.asarray(kind, float) if not isinstance(kind, str) else float(KIND[kind]), (len(V),)).copy()
        N = G.normals(V, T) if N is None else N
        if isinstance(W, str):
            w = np.zeros((len(V), len(NAMES)))
            w[:, J[W]] = 1
            W = w
        elif W is None:
            W = self.B.near.take(V, self.B.W)
        # fourth number of the colour: how deep in a fold a point of a garment lies (1 open .. 0.25), read off the full simulated mesh; the walk's
        # material takes it for shade (people-cloth.js), everything else ignores it
        crease = np.ones(len(V)) if crease is None else crease
        if near and len(V) > 2500 and 2.5 < np.median(kd) < 11.5:
            crease = np.clip(0.90 + 190 * G.smooth(np.einsum("ij,ij->i", V - G.smooth(V, T, 12), G.normals(V, T))[:, None] * (1, 0, 0), T, 1)[:, 0], 0.25, 1)
        col = np.concatenate([col, crease[:, None]], 1)
        near = near and int(near * FINE)
        if near and len(T) > near:
            t = G.Near(V)
            V2, T2 = G.decimate(V, T, near, keep)
            col, kd, N, W = t.take(V2, col, 3), t.take(V2, kd, 1), unit(t.take(V2, N, 2)), t.take(V2, W, 3)
            N2 = G.normals(V2, T2)
            bad = np.einsum("ij,ij->i", N, N2) < 0.2
            N[bad] = N2[bad]
            V, T = V2, T2
        self.parts.append(dict(V=V, T=T, N=N, col=col, kind=kd, tint=np.full(len(V), float(tint)), W=W, far=far, grp=self.grp,
                               uv1=np.zeros((len(V), 2)) if uv1 is None else uv1, F=self.shift(V, W, eye)))
        return self.parts[-1]

    def shift(self, V, W, eye=None):
        """Per extra face: how far each vertex moves. Only what hangs on the head moves; the neck joint stays."""
        out, h = [], W[:, J["head"]]
        for K in self.faces:
            d = np.zeros_like(V)
            m = h > 0.02
            if eye:
                (c, r), (c2, r2) = self.B.eye(eye), K.eye(eye)
                off = self.B.rest["head"] - K.rest["head"]
                d = c2 + off - c + (V - c) * (r2 / r - 1)
            elif m.any():
                if not hasattr(K, "D"):
                    K.D = (K.V - K.rest["head"]) - (self.B.V - self.B.rest["head"])
                d[m] = self.B.near.take(V[m], K.D, 3) * ss(0.05, 0.95, h[m])[:, None]
            out.append(d)
        return out

    # ---- body slices --------------------------------------------------------------------------------------
    def slice(self, y, arms=False):
        """half width, front z, back z of the trunk or legs at height y."""
        B = self.B
        m = np.abs(B.V[:, 1] - y) < 0.022
        if not arms:
            m &= (B.arm("L") + B.arm("R")) < 0.3
        P = B.V[m]
        if len(P) < 4:
            return 0.1, 0.08, -0.08
        return np.abs(P[:, 0]).max(), P[:, 2].max(), P[:, 2].min()

    def lathe(self, y0, y1, ease, flare=0.0, waist=None, n=48, rows=16, drape=True, slim=1.0):
        """Closed trunk volume that hangs from the widest point above it, y0 (top) down to y1."""
        rings, wm, fm, bm = [], 0, -9, 9
        for y in np.linspace(y0, y1, rows):
            w, f, b = self.slice(max(y, 0.12 * self.H) if y > 0.47 * self.H else 0.47 * self.H)
            if drape:
                wm, fm, bm = max(wm * 0.995, w), max(fm - 0.0015, f), min(bm + 0.001, b)
                w, f, b = wm, fm, bm
            k = flare * (y0 - y)
            if waist:
                pinch = waist[1] * np.exp(-((y - waist[0]) / (0.05 * self.H)) ** 2)
                w, f, b = w - pinch, f - pinch * 0.8, b + pinch * 0.6
            a = np.linspace(0, 2 * np.pi, n, endpoint=False)
            c, s = np.cos(a), np.sin(a)
            e = 2 / 2.35
            x = np.sign(c) * np.abs(c) ** e * ((w + ease) * slim + k)
            z = np.where(s > 0, np.abs(s) ** e * (f + ease + k), -np.abs(s) ** e * (-b + ease + k))
            rings.append(np.stack([x, np.full(n, y), z], 1))
        V, F = G.loft(rings)
        return V, G.outward(V, G.tris(F))

    def limb(self, a, b, r0, r1, m=16, ext=(0.0, 0.0)):
        a, b = np.asarray(a, float), np.asarray(b, float)
        d = unit(b - a)
        P = np.linspace(a - d * ext[0], b + d * ext[1], 9)
        V, F = G.tube(P, np.linspace(r0, r1, 9), m)
        return V, G.outward(V, G.tris(F))

    # ---- cloth --------------------------------------------------------------------------------------------
    def folds(self, V, N, W, amp, seed, trunk=1.0, sleeve=1.0, legs=1.0):
        """Fold relief: rings where a joint bends, long drapes where cloth hangs."""
        B, d = self.B, np.zeros(len(V))
        for s in "LR":
            for (a, b, c, wt, k) in (("uarm", "farm", "hand", B.arm(s, W), sleeve), ("thigh", "shin", "foot", B.leg(s, W), legs)):
                A, E, H = (B.rest[q + s] for q in (a, b, c))
                L1, L2 = np.linalg.norm(E - A), np.linalg.norm(H - E)
                up = np.einsum("ij,j->i", V - A, unit(E - A)) / L1
                lo = np.einsum("ij,j->i", V - E, unit(H - E)) / L2
                t = np.where(lo > 0, 1 + lo, np.minimum(up, 1))
                ax = np.where((t > 1)[:, None], unit(H - E), unit(E - A))
                r = V - np.where((t > 1)[:, None], E, A)
                r = unit(r - ax * np.einsum("ij,ij->i", r, ax)[:, None])
                q = np.stack([t * 9 + r[:, 0] * 0.9 + r[:, 2] * 0.5, r[:, 0] * 1.1, r[:, 2] * 1.1], 1)
                bend = np.exp(-((t - 1) / 0.2) ** 2) + 0.9 * np.exp(-((t - 1.9) / 0.17) ** 2) + 0.55 * np.exp(-((t - 0.06) / 0.16) ** 2)
                long_ = G.ridged(np.stack([t * 1.6, r[:, 0] * 2.6, r[:, 2] * 2.6], 1), seed + 3) * 0.45
                d += wt * k * (G.ridged(q, seed + ord(s)) * (0.25 + bend) + long_)
        t_ = np.clip(1 - B.arm("L", W) - B.arm("R", W) - B.leg("L", W) - B.leg("R", W), 0, 1)
        a = np.arctan2(V[:, 0], V[:, 2])
        y = V[:, 1] / self.H
        drape = G.ridged(np.stack([np.sin(a) * 2.6, np.cos(a) * 2.6, y * 3.5], 1), seed + 11)
        pull = G.ridged(np.stack([V[:, 0] * 7 / self.H, y * 22 + np.abs(V[:, 0]) * 8, V[:, 2] * 4], 1), seed + 13)
        d += t_ * trunk * (0.55 * drape + 0.45 * pull * np.exp(-((y - 0.6) / 0.07) ** 2) + 0.2 * pull)
        return V + N * (np.clip(d, -1.6, 1.6) * amp)[:, None]

    def neck_plane(self, V, up=0.0, slope=0.55):
        n = self.B.rest["neck"]
        return n[1] + up - V[:, 1] - slope * (V[:, 2] - n[2])

    def sleeve_cut(self, V, W, at):
        """Positive on the body side of a cuff; at = 1 wrist, 0.35 short sleeve (from shoulder), None = no sleeves."""
        s = np.full(len(V), 1.0)
        for sd in "LR":
            A, E, H = (self.B.rest[q + sd] for q in ("uarm", "farm", "hand"))
            if at > 0.6:
                p, d = E + (H - E) * (at - 0.6) / 0.4, unit(H - E)
            else:
                p, d = A + (E - A) * at / 0.6, unit(E - A)
            k = p @ d - V @ d
            arm = self.B.arm(sd, W) > 0.4
            s = np.where(arm, np.minimum(s, k), s)
        return s

    def fall_straight(self, V, y0, arm):
        """The last hand's breadth of a coat keeps the fall of the cloth above it: the simulation rolls a free hem in under itself, like a bubble."""
        V, trunk = V.copy(), arm < 0.3
        band = trunk & (V[:, 1] > y0 + 0.075) & (V[:, 1] < y0 + 0.125)
        zc = (V[band, 2].max() + V[band, 2].min()) / 2
        ang, r = np.arctan2(V[:, 0], V[:, 2] - zc), np.hypot(V[:, 0], V[:, 2] - zc)
        nb = 40
        k = np.floor((ang + np.pi) / (2 * np.pi) * nb).astype(int) % nb
        R = np.array([np.median(r[band & (k == i)]) if (band & (k == i)).any() else np.nan for i in range(nb)])
        ok = np.isfinite(R)
        R = np.interp(np.arange(nb), np.nonzero(ok)[0], R[ok], period=nb)
        x = (ang + np.pi) / (2 * np.pi) * nb - 0.5
        want = np.interp(x, np.arange(nb), R, period=nb) + 0.24 * (y0 + 0.10 - V[:, 1])
        up = np.where(trunk & (r < want), want - r, 0) * ss(0.105, 0.055, V[:, 1] - y0)
        f = 1 + np.minimum(up, 0.09) / np.maximum(r, 1e-3)
        V[:, 0] *= f
        V[:, 2] = zc + (V[:, 2] - zc) * f
        return V

    def skirt_weights(self, V, W, top, tail=0.62):
        """Cloth below the hips follows both legs softly through two flap bones. tail: how much of it goes with the flaps."""
        B, W = self.B, W.copy()
        hip = B.rest["thighL"][1]
        k = ss(top, hip - 0.12 * self.H, V[:, 1]) * (B.arm("L", W) + B.arm("R", W) < 0.4)
        front = ss(-0.07, 0.07, V[:, 2])
        side = ss(-0.05, 0.05, V[:, 0])
        S = np.zeros_like(W)
        S[:, J["skirtF"]], S[:, J["skirtB"]] = tail * front, tail * (1 - front)
        S[:, J["thighL"]], S[:, J["thighR"]] = (0.84 - tail) * side, (0.84 - tail) * (1 - side)
        S[:, J["hips"]] = 0.16 if tail < 0.7 else 0.0
        S /= S.sum(1, keepdims=True)
        return W * (1 - k[:, None]) + S * k[:, None]

    def hang(self, V, T, pin, slack, stiff=5.0, bend=0.35, gap=0.004, frames=26, **k):
        """Cloth simulation over the body and whatever is worn already."""
        bodies = [(self.B.V, self.B.T)] + self.worn
        bv, bf = G.merge(bodies)
        return G.drape(V, T, (bv, bf), pin, slack, frames, stiff, bend, gap=gap, **k)

    def pose(self):
        """World turns and joint places of someone caught in mid-step under an umbrella: elbows bent, upper arms down, the trunk turned a
        little against the hips, one knee ahead. The turns are those people.js makes (aim: the shortest way for a bone to its new direction)."""
        if getattr(self, "_pose", None):
            return self._pose
        r, R, at = self.B.rest, {}, {}
        e = lambda x, y, z: rot((1, 0, 0), x) @ rot((0, 1, 0), y) @ rot((0, 0, 1), z)
        turn = dict(hips=e(0, -0.10, 0.04), spine=e(0.04, 0.0, 0.0), chest=e(0.08, 0.12, -0.06), neck=e(0.10, 0.05, 0), head=e(0.05, 0, 0))
        aims = dict(uarmL=("farmL", (0.20, -0.96, 0.10)), farmL=("handL", (-0.12, -0.18, 0.95)), uarmR=("farmR", (-0.17, -0.97, -0.06)), farmR=("handR", (0.02, -0.55, 0.80)),
                    thighL=("shinL", (0.03, -0.93, 0.36)), shinL=("footL", (0.0, -0.96, -0.22)), thighR=("shinR", (-0.03, -0.98, -0.12)), shinR=("footR", (0.0, -0.95, -0.30)))
        for b, p in BONES:
            R[b] = turn[b] if b in turn else between(unit(r[aims[b][0]] - r[b]), unit(np.array(aims[b][1]))) if b in aims else R[p]
            at[b] = r[b] if p is None else at[p] + R[p] @ (r[b] - r[p])
        self._pose = np.stack([R[b] for b in NAMES]), np.stack([at[b] - R[b] @ r[b] for b in NAMES])
        return self._pose

    def crumple(self, V, T, W, pin, slack, stiff, bend, gap, frames=22, most=0.045, gain=1.6, crease=0.0085, seed=1, parts=(0.7, 1.0, 0.7)):
        """The folds of a moving body: the garment is put on the bent, turned figure (skinned as in the game) and the cloth simulation runs
        again there, its cut being the cloth as it hung before; then the result is brought back to the rest pose through the same skinning.
        So elbows, armpits, waist and knees carry the creases that bending makes, and they are right where people.js bends them."""
        R, o = self.pose()
        M = lambda w: (np.einsum("ij,jkl->ikl", w, R), w @ o)
        put = lambda v, w: (lambda m: np.einsum("ikl,il->ik", m[0], v) + m[1])(M(w))
        W = W / W.sum(1, keepdims=True)
        for _ in range(2):  # no torn seams where weights change fast
            W = G.smooth(W, T, 2)
        bodies = [(put(self.B.V, self.B.W), self.B.T)] + [(put(v, self.B.near.take(v, self.B.W)), t) for v, t in self.worn]
        P = G.drape(put(V, W), T, G.merge(bodies), pin, slack, frames, stiff, bend, gap=gap, cut=V)
        A, b = M(W)
        Q = np.linalg.solve(A + 0.02 * np.eye(3), (P - b)[:, :, None])[:, :, 0]
        Q0 = np.linalg.solve(A + 0.02 * np.eye(3), (put(V, W) - b)[:, :, None])[:, :, 0]
        d = (Q - Q0) * (1 - pin)[:, None]
        l = np.linalg.norm(d, axis=1, keepdims=True)
        d *= np.where(l > most, (most + (l - most) * 0.25) / np.maximum(l, 1e-9), 1.0)
        d = G.smooth(d, T, 2)
        V2 = V + d
        S = G.smooth(V2, T, 14)
        V2 = V2 + (V2 - S) * (gain - 1) * (1 - pin)[:, None]
        # the simulation's cells are a centimetre wide, too coarse for the sharp backs of pressed folds: those are laid on top, where joints bend
        calm = 1 - 0.85 * ss(0.05, 0.025, np.abs(V[:, 0])) * (V[:, 2] > 0)  # the button side lies flat, a tie on it
        return V2 + (self.folds(V2, G.normals(V2, T), W, crease, seed, *parts) - V2) * ((1 - pin) * calm)[:, None]

    @staticmethod
    def settle(V, T, rounds=6, keep=None):
        """Where cloth has folded through itself (a triangle faces against the smoothed cloth round it), let it relax until it no longer does."""
        for i in range(rounds):
            S = G.smooth(V, T, 10)
            n = G.normals(S, T)
            t = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
            m = n[T].mean(1)
            bad = (unit(t) * unit(m)).sum(1) < 0.12
            if not bad.any():
                break
            f = np.zeros((len(V), 3))
            f[T[bad].ravel()] = 1
            f = np.clip(G.smooth(f, T, 3) * 2.2, 0, 1)
            V = V + (S - V) * f * (1 if keep is None else (1 - keep)[:, None])
        return V

    def over(self, V, T, gap=0.0035, free=None, rounds=3):
        """Cloth lies on what is worn below it: whatever ended up under those folds is lifted out again. free: 1 where it is tucked in."""
        for t in getattr(self, "layers", []):
            for _ in range(rounds):
                up = np.zeros((len(V), 3))
                for i, v in enumerate(V.tolist()):
                    q, n, _, d = t.find_nearest(v, 0.035)
                    if q is None:
                        continue
                    h = (V[i] - np.array(q)) @ np.array(n)
                    if h < gap:
                        up[i] = np.array(n) * (gap - h)
                if free is not None:
                    up *= (1 - free)[:, None]
                if not up.any():
                    break
                soft = G.smooth(up, T, 2) * 1.5
                bigger = np.linalg.norm(soft, axis=1) > np.linalg.norm(up, axis=1)
                V = V + np.where(bigger[:, None], soft, up)
        return V

    def lay(self, V, T):
        self.layers = getattr(self, "layers", []) + [G.bvh(V, T)]

    def snug(self, V, m, d=0.007):
        """Move some vertices onto the body, d away from it (waistbands, cuffs)."""
        V = V.copy()
        t = getattr(self, "_skin", None) or G.bvh(self.B.V, self.B.T)
        self._skin = t
        for i in np.nonzero(m)[0]:
            q, n, _, _ = t.find_nearest(tuple(V[i]))
            q, n = np.array(q), np.array(n)
            o = V[i] - q
            V[i] = q + unit(o if o @ n > 0 else n) * d
        return V

    def top(self, col, kind="cloth", ease=0.012, arms=(0.060, 0.051, 0.038), cuff=1.0, hem=0.5, flare=0.0, waist=None, vneck=None, slack=0.06, seed=1,
            tint=1.0, near=3400, smooth=8, neck=0.02, hood=False, long_from=0.72, slope=0.55, bare_arms=False, band=None, stiff=5.0, bend=0.35, gap=0.004,
            amp=0.0, shoulder=0.008, cinch=0.012, fall=26, cell=0.010, calm=0.9, wear=0.09, crease=0.0085, seen=None):
        """Upper garment as one skin, then hung on the body. hem: height as a share of stature; vneck: depth (m) of an open front;
        arms: sleeve radius at the upper arm, elbow and cuff for a stature of 1.7 m; band: the hem is held (tucked in or ribbed)."""
        B, H = self.B, self.H
        arm = B.arm("L") + B.arm("R")
        k = H / 1.7
        off = ease * (1 - arm) + shoulder * arm
        off = np.where(B.V[:, 1] > B.rest["uarmL"][1] - 0.03, np.minimum(off, shoulder), off)
        off = off * (1 - B.w("head", *["%s%s" % (q, s) for q in ("curlA", "curlB", "thumb") for s in "LR"]))
        parts = [(B.V + B.N * off[:, None], B.T)]
        parts.append(self.lathe(long_from * H, hem * H - (0.04 if hem > 0.42 else 0.11), ease, flare, waist))  # a coat is cut off well above where the closed form rounds in, or its hem is a bubble
        if cuff > 0.3:
            for s in "LR":
                A, E, W_ = (B.rest[q + s] for q in ("uarm", "farm", "hand"))
                parts.append(self.limb(A + (E - A) * 0.38, E, arms[0] * k, arms[1] * k))
                if cuff > 0.6:
                    parts.append(self.limb(E, W_, arms[1] * k, arms[2] * k, ext=(0.02, 0.02)))
        if hood:
            m = B.V[:, 1] > B.rest["neck"][1] - 0.03
            hv = B.V.copy()
            hv[m] += B.N[m] * 0.024
            parts.append((hv, B.T))
        V, T = G.remesh(parts, (cell if hem > 0.42 else cell + 0.0015) if H > 1.4 else 0.0085)
        T = G.outward(V, T)
        V = G.smooth(V, T, smooth)
        W = B.near.take(V, B.W)
        onarm = B.arm("L", W) + B.arm("R", W) > 0.4
        cuts = [np.ones(len(V)) if bare_arms else self.sleeve_cut(V, W, cuff),  # a waistcoat's armhole is its own cut below: a sleeve's cut tore it open under the arm
                np.where(onarm, 1.0, V[:, 1] - hem * H)]
        if hood:
            ey, _ = B.eye("l")
            face = np.sqrt((V[:, 0] / 0.070) ** 2 + ((V[:, 1] - ey[1] + 0.022) / 0.102) ** 2)
            top_ = np.where((V[:, 2] > ey[2] - 0.075) & (V[:, 1] > B.rest["neck"][1]), (face - 1) * 0.08, 1.0)
        else:
            top_ = self.neck_plane(V, neck, slope)
        cuts.append(top_)
        if vneck:
            n = B.rest["neck"]
            yv = n[1] - vneck
            cuts.append(np.where((V[:, 2] > n[2] - 0.0) & (V[:, 1] > yv - 0.02), np.abs(V[:, 0]) - 0.42 * (V[:, 1] - yv), 1.0))
        if bare_arms:
            side = np.min([np.abs(B.rest["uarm" + sd][0]) - 0.004 - np.abs(V[:, 0]) for sd in "LR"], axis=0)
            pit = B.rest["uarmL"][1] - 0.115  # below the armpit the sides stay closed: only the arm itself is cut off there
            off_arm = []  # how far outside the arm itself (by distance: by bone weight the whole side under the arm went with it)
            for sd in "LR":
                a_, e_ = B.rest["uarm" + sd], B.rest["farm" + sd]
                t = np.clip((V - a_) @ (e_ - a_) / ((e_ - a_) @ (e_ - a_)), 0, 1)
                off_arm.append(np.linalg.norm(V - a_ - t[:, None] * (e_ - a_), axis=1) - 0.066 * H / 1.7)
            cuts.append(side + ss(pit + 0.03, pit - 0.03, V[:, 1]) * (np.maximum(side, np.min(off_arm, axis=0)) - side))
        V, T = G.clip(V, T, np.min(cuts, axis=0))
        T = self.biggest(V, T)
        V, T = G.compact(V, T)
        W = B.near.take(V, B.W)
        arm = B.arm("L", W) + B.arm("R", W)
        pin = ss(0.022, 0.008, self.neck_plane(V, neck, slope)) if not hood else ss(B.rest["neck"][1] - 0.02, B.rest["neck"][1] + 0.02, V[:, 1])
        if vneck:
            n = B.rest["neck"]
            pin = np.maximum(pin, (V[:, 2] > n[2]) * (V[:, 1] > n[1] - vneck - 0.02) * ss(0.018, 0.006, np.abs(V[:, 0]) - 0.42 * (V[:, 1] - n[1] + vneck)))
        if cuff > 0.6:
            pin = np.maximum(pin, ss(0.030, 0.016, self.sleeve_cut(V, W, cuff)) * (arm > 0.6))
        elif cuff > 0.3 and band:  # the turned edge of a short sleeve keeps its round, or it frays into points
            pin = np.maximum(pin, 0.9 * ss(0.034, 0.014, self.sleeve_cut(V, W, cuff)) * (arm > 0.6))
        low = (V[:, 1] < hem * H + 0.018) & (arm < 0.3)
        if band:
            V = self.snug(V, low, cinch)
            pin = np.maximum(pin, low * 1.0)
        if waist:  # the belt
            pin = np.maximum(pin, 0.9 * ss(0.022, 0.012, np.abs(V[:, 1] - waist[0])) * (arm < 0.3))
        V = self.hang(V, T, pin, slack, stiff, bend, gap, fall)
        if band:  # cloth that piled up on the held hem crumples into itself: calm it down to soft pleats
            u = ss(hem * H + 0.13, hem * H + 0.05, V[:, 1]) * (arm < 0.3)
            V = V + (G.smooth(V, T, 16) - V) * (calm * u)[:, None]
            if hem < 0.5:  # worn over the skirt or trousers, not in them
                V = V + G.normals(V, T) * (0.011 * u)[:, None]
        if waist:  # nor may it turn over itself under the belt
            u = ss(0.055, 0.022, np.abs(V[:, 1] - waist[0])) * (arm < 0.3)
            V = V + (G.smooth(V, T, 12) - V) * (0.9 * u)[:, None]
        if wear:
            V0, V = V, self.crumple(V, T, W, pin, wear, stiff * 0.7, bend * 0.6, gap, crease=crease, seed=seed)
            still = np.zeros(len(V))  # a belt or a held hem lies on the cloth as it hung: no fold may break through it
            if waist:
                still = ss(0.055, 0.026, np.abs(V0[:, 1] - waist[0])) * (arm < 0.3)
            if band:
                still = ss(hem * H + 0.040, hem * H + 0.012, V0[:, 1]) * (arm < 0.3)
            if not band and not waist:  # a loose jacket caught on the seat of the trousers and piled up there: below the waist it hangs as before
                still = 0.92 * ss(0.61 * H, 0.54 * H, V0[:, 1]) * (arm < 0.3)
            still = np.maximum(still, 0.8 * ss(0.060, 0.022, self.sleeve_cut(V0, W, cuff)) * (arm > 0.6))  # a cuff holds its shape
            V = V + (V0 - V) * still[:, None]
        V = self.settle(V, T)
        if hem < 0.42:
            V = self.fall_straight(V, hem * H, arm)
        if amp:
            V = self.folds(V, G.normals(V, T), W, amp, seed)
        if band and cinch < 0:  # a shirt tucked into the trousers
            V = self.over(V, T, free=low * 1.0)
        self.lay(V, T)
        if seen:  # under another garment nothing of the trunk below this height is kept, or its tail comes through
            w_ = B.near.take(V, B.W)
            V, T = G.compact(*G.clip(V, T, np.maximum(V[:, 1] - seen * H, np.minimum(np.abs(V[:, 0]) - abs(B.rest["uarmL"][0]) - 0.012, (B.arm("L", w_) + B.arm("R", w_) - 0.4) * 0.1))))  # only the sleeves reach lower, with an even edge: a ragged one fanned out under a lifted arm
        V, T, lin = G.hem(V, T)
        W = B.near.take(V, B.W)
        W = self.skirt_weights(V, W, 0.53 * H, 0.62 if hem < 0.45 else 0.80) if hem < 0.52 else W  # a jacket's short hem lies right on the thighs
        if hem >= 0.47:  # a short hem hangs from the hips, not from the thighs
            legs = B.leg("L", W) + B.leg("R", W)
            held = 0.55 * ss(0.500 * H, 0.550 * H, V[:, 1])  # at the hem the raised thigh pushes the cloth ahead of it, or it would come through
            W[:, J["hips"]] += legs * held
            for q in ("thigh", "shin"):
                for sd in "LR":
                    W[:, J[q + sd]] *= 1 - held
        if bare_arms or seen:  # a waistcoat, and the shirt's side under it, stay on the chest when the arm lifts: alike, so neither comes through the other
            y = B.rest["uarmL"][1]
            sx = abs(B.rest["uarmL"][0])  # the arms hang outward of the shoulders: what is inside is the body's side, not a sleeve
            stay = ss(y - 0.02, y - 0.11, V[:, 1]) * (ss(sx + 0.025, sx - 0.01, np.abs(V[:, 0])) if seen else 1)
            for i, n in enumerate(NAMES):
                if n.startswith(("uarm", "farm", "hand")):
                    W[:, J["chest"]] += W[:, i] * stay
                    W[:, i] *= 1 - stay
        if hood:
            up = ss(B.rest["neck"][1] + 0.01, B.rest["head"][1] + 0.03, V[:, 1])
            W *= (1 - up)[:, None]
            W[:, J["head"]] += up
        c = np.asarray(col, float) * np.ones((len(V), 3))
        c *= (1 - 0.55 * lin)[:, None]
        self.shell = G.bvh(V, T)  # later details sit on this
        self.shellW = (G.Near(V), W)
        self.worn = self.worn + [(V, T)]
        kd = np.where(lin > 0.5, KIND["lining"], KIND[kind]).astype(float)
        return self.add(V, T, c, kd, tint, W, near, keep=self.edges(V, T, lin))

    def seam(self, pts, w=0.004, side=-1, W=None, thick=0.0016, tint=1.0):
        """A sewn seam lying on the shell: pts = [(x, y), ...], a narrow raised strip."""
        P = np.array(pts, float)
        P = np.stack([np.interp(np.linspace(0, 1, 26 if FINE > 1 else 9), np.linspace(0, 1, len(P)), P[:, i]) for i in (0, 1)], 1)
        d = unit(np.gradient(P, axis=0))
        n = np.stack([-d[:, 1], d[:, 0]], 1)
        rows = []
        for o, l in ((-w, 0.0003), (-w * 0.4, thick), (w * 0.4, thick), (w, 0.0003)):
            R = []
            for x, y in P + n * o:
                q, _ = G.cast(self.shell, (x, y, side * 0.6), (0, 0, -side))
                R.append(np.array(q) + (0, 0, side * l) if q is not None else (np.nan,) * 3)
            rows.append(np.array(R))
        A = np.array(rows)
        ok = np.isfinite(A).all((0, 2))
        A = A[:, ok]
        k = A.shape[1]
        if k < 3:
            return
        V = A.reshape(-1, 3)
        F = [(i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j) for i in range(3) for j in range(k - 1)]
        T = G.tris(F)
        T = T if G.normals(V, T)[:, 2].mean() * side > 0 else T[:, ::-1]
        self.add(V, T, np.array((0.80, 0.80, 0.80)), "cloth", tint, self.onshell(V), far=0)

    def sock_tops(self, y, col, h=0.030, out=0.0045):
        """The ribbed top of a knee sock: a band that stands off the calf and bites into it a little."""
        t = G.bvh(self.B.V, self.B.T)
        for s in "LR":
            K, A = self.B.rest["shin" + s], self.B.rest["foot" + s]
            c = K + (A - K) * ((K[1] - y) / (K[1] - A[1]))
            rows = []
            for dy, o in ((0.002, -0.002), (0.003, out * 0.7), (0.0, out), (-h * 0.5, out * 0.75), (-h, out), (-h - 0.003, out * 0.6), (-h - 0.004, -0.002)):
                R = []
                for a in np.linspace(0, 2 * np.pi, 28 if FINE > 1 else 12, endpoint=False):
                    d = np.array([np.sin(a), 0, np.cos(a)])
                    q, _ = G.cast(t, c + (0, dy, 0), d, 0.2)
                    R.append((np.array(q) if q is not None else c + (0, dy, 0) + d * 0.045) + d * o)
                rows.append(np.array(R))
            V, F = G.loft(rows, cap=False)
            self.add(V, G.outward(V, G.tris(F)), np.array(col) * 0.96, "knit", 0, self.B.near.take(V, self.B.W), far=0)

    def edges(self, V, T, lin):
        """Hems keep their points when the cloth is thinned out, or they look chewed. The browser's few triangles are better spent on folds."""
        if FINE <= 1:
            return None
        k = np.where(lin > 0, 0.8, 0.0)
        k[np.unique(T[(lin[T] > 0).any(1)])] = 0.8
        return k

    def onshell(self, V):
        return self.shellW[0].take(np.asarray(V, float), self.shellW[1], 4)

    def trousers(self, col, kind="cloth", ease=0.007, cut=(0.080, 0.066, 0.058), top=0.585, ankle=0.022, slack=0.06, seed=5, tint=0.5, near=1400, under=0.52, stiff=5.0,
                 bend=0.35, amp=0.0, wear=0.07):
        """cut: leg radius at mid thigh, knee and hem for a stature of 1.7 m."""
        B, H = self.B, self.H
        off = ease * (1 - B.w("footL", "footR", "toeL", "toeR"))
        parts = [(B.V + B.N * off[:, None], B.T)]
        k = H / 1.7
        for s in "LR":
            a, kn, f = (B.rest[q + s] for q in ("thigh", "shin", "foot"))
            parts.append(self.limb(a + (kn - a) * 0.40 + (0, 0, 0.004), kn, cut[0] * k, cut[1] * k))
            end = np.array([f[0], 0.0, f[2] + 0.010])
            parts.append(self.limb(kn, end, cut[1] * k, cut[2] * k, ext=(0.04, 0.03)))
        V, T = G.remesh(parts, 0.0100 if H > 1.4 else 0.0085)
        T = G.outward(V, T)
        V = G.smooth(V, T, 8)
        W = B.near.take(V, B.W)
        s = np.minimum(top * H - V[:, 1], V[:, 1] - ankle)
        s = np.where(B.arm("L", W) + B.arm("R", W) > 0.35, -1, s)
        V, T = G.clip(V, T, s)
        T = self.biggest(V, T)
        V, T = G.compact(V, T)
        pin = ss(top * H - 0.030, top * H - 0.012, V[:, 1])
        V = self.hang(V, T, pin, slack, stiff, bend)
        under_ = (self.tuck(V, T, under), T)  # what a jacket slides on: the smooth legs, or it catches on their folds and piles up
        if wear:
            V = self.crumple(V, T, B.near.take(V, B.W), pin, wear, stiff * 0.7, bend * 0.6, 0.004, crease=0.0065, seed=seed, parts=(0.3, 0.0, 1.0))
            V = self.settle(V, T)
        V[:, 1] = np.maximum(V[:, 1], 0.012 + 0.004 * G.noise(V * 20, seed))
        W = B.near.take(V, B.W)
        if amp:
            V = self.folds(V, G.normals(V, T), W, amp, seed, 0.4, 0, 1)
        V = self.tuck(V, T, under)
        self.lay(V, T)
        V, T, lin = G.hem(V, T, 0.004, 0.02)
        self.worn = self.worn + [under_]
        W = B.near.take(V, B.W)
        self.shell, self.shellW = G.bvh(V, T), (G.Near(V), W.copy())
        for s_ in "LR":  # the cuff hangs from the shin and only nudges with the foot
            for q in ("foot", "toe"):
                W[:, J["shin" + s_]] += W[:, J[q + s_]] * 0.85
                W[:, J[q + s_]] *= 0.15
        c = np.asarray(col, float) * np.ones((len(V), 3)) * (1 - 0.5 * lin)[:, None]
        return self.add(V, T, c, kind, tint, W, near)

    def tuck(self, V, T, under, d=0.017):
        """Pull a waist in where the garment above it hangs over."""
        k = ss(under * self.H - 0.012, under * self.H + 0.012, V[:, 1])
        return V - G.normals(V, T) * (d * k)[:, None]

    def biggest(self, V, T):
        lab = np.arange(len(V))
        e = G.edges(T)
        while True:
            m = np.minimum(lab[e[:, 0]], lab[e[:, 1]])
            new = lab.copy()
            np.minimum.at(new, e[:, 0], m)
            np.minimum.at(new, e[:, 1], m)
            new = new[new]
            if (new == lab).all():
                break
            lab = new
        c = np.bincount(lab[T[:, 0]])
        return T[lab[T[:, 0]] == c.argmax()]

    def skirt(self, col, kind="cloth", top=0.6, hem=0.28, ease=0.012, flare=0.10, pleats=0, slack=0.05, seed=9, tint=0.5, near=1500, under=0.52, seen=None):
        """seen: under a long top nothing above this height is kept, or the waistband comes through it."""
        H = self.H
        V, T = self.lathe(top * H, hem * H, ease, flare, n=150, rows=54, drape=True)
        F = T[(np.ptp(V[T][:, :, 1], axis=1) > 1e-4)]  # no caps
        V, T = G.compact(V, F)
        a = np.arctan2(V[:, 0], V[:, 2])
        dn = np.clip((top * H - V[:, 1]) / ((top - hem) * H), 0, 1)
        r = unit(V * (1, 0, 1))
        if pleats:
            u = (a / (2 * np.pi) * pleats) % 1
            wave = np.abs(u * 2 - 1) * 2 - 1
            V = V + r * (wave * (0.004 + 0.012 * dn))[:, None]
        V = self.hang(V, T, ss(0.07, 0.03, dn), slack, 5.0, 0.8 if pleats else 0.35)
        V = self.tuck(V, T, under, 0.022)
        self.lay(V, T)
        if seen:
            V, T = G.compact(*G.clip(V, T, seen * H - V[:, 1]))
        V, T, lin = G.hem(V, T, 0.003, 0.03)
        self.worn = self.worn + [(V, T)]
        W = self.skirt_weights(V, self.B.near.take(V, self.B.W), 0.54 * H)
        c = np.asarray(col, float) * np.ones((len(V), 3)) * (1 - 0.5 * lin)[:, None]
        return self.add(V, T, c, kind, tint, W, near)

    # ---- details that sit on the last top -------------------------------------------------------------------
    def patch(self, outline, col, kind="cloth", tint=1.0, lift=0.004, thick=0.004, side=1, nx=7, ny=9, W=None, far=0.5):
        """Cloth piece given by left(y) and right(y) edges: outline = [(y, x0, x1), ...] top to bottom, laid on the shell from the front."""
        out = np.array(outline, float)
        ys = np.linspace(out[0, 0], out[-1, 0], ny)
        order = np.argsort(out[:, 0])
        x0, x1 = (np.interp(ys, out[order, 0], out[order, k]) for k in (1, 2))
        G_ = np.zeros((ny, nx, 3))
        mid = self.B.rest["neck"][2]
        for i, y in enumerate(ys):
            for j, u in enumerate(np.linspace(0, 1, nx)):
                x = x0[i] + (x1[i] - x0[i]) * u
                p, _ = G.cast(self.shell, (x, y, side * 0.6), (0, 0, -side))
                ok = p is not None and (p[2] - mid) * side > 0  # through an open collar the ray lands on the far side of the garment
                G_[i, j] = (x, y, p[2] + side * lift if ok else np.nan)
        for j in range(nx):  # what found no cloth follows the nearest piece of the same column that did
            z = G_[:, j, 2]
            ok = np.isfinite(z)
            G_[:, j, 2] = np.interp(np.arange(ny), np.nonzero(ok)[0], z[ok]) if ok.any() else 0.1 * side
        V = G_.reshape(-1, 3)
        F = [(i * nx + j, (i + 1) * nx + j, (i + 1) * nx + j + 1, i * nx + j + 1) for i in range(ny - 1) for j in range(nx - 1)]
        T = G.tris(F)
        n = G.normals(V, T)
        if (n[:, 2] * side).mean() < 0:
            T = T[:, ::-1]
        V2, T2, lin = G.hem(V, T, thick, 0.004)
        W = self.onshell(V2) if W is None else W
        return self.add(V2, T2, np.asarray(col, float) * np.ones((len(V2), 3)), kind, tint, W, far=far)

    def buttons(self, pts, col=(0.12, 0.1, 0.09), r=0.007, side=1):
        for x, y in pts:
            p, n = G.cast(self.shell, (x, y, side * 0.6), (0, 0, -side))
            if p is None:
                continue
            n = n if n[2] * side > 0 else -n
            V, F = G.tube([p - n * 0.001, p + n * 0.007, p + n * 0.009], [r, r, r * 0.7], 8)
            self.add(V, G.outward(V, G.tris(F)), col, "leather", 0, self.onshell(V), far=0)

    def ring(self, y, h, col, kind="leather", tint=0.0, lift=0.006, n=40, out=0.006, sag=0.0, W=None, arms=False):
        """Belt or waistband round the shell at height y."""
        rows = []
        for dy, l in ((h / 2, lift - 0.004), (h / 2, lift + out), (-h / 2, lift + out), (-h / 2, lift - 0.004)):
            R = []
            for a in np.linspace(0, 2 * np.pi, n, endpoint=False):
                d = np.array([np.sin(a), 0, np.cos(a)])
                w, f, b = self.slice(y)
                o = np.array([0, y, (f + b) / 2]) + d * 0.5
                yy = y - sag * max(0, np.cos(a))
                p, _ = G.cast(self.shell, (o[0], yy + dy, o[2]), -d)
                if p is None or np.linalg.norm(p - (0, yy + dy, (f + b) / 2)) > max(w, f) + 0.09:
                    p = np.array([d[0] * (w + 0.02), yy + dy, (f + b) / 2 + d[2] * ((f - b) / 2 + 0.02)])
                R.append(p + d * l)
            rows.append(np.array(R))
        for r in rows:  # drop folds from the band
            for _ in range(3):
                r[:, [0, 2]] = (np.roll(r, 1, 0) + np.roll(r, -1, 0) + 2 * r)[:, [0, 2]] / 4
        V, F = G.loft(rows, cap=False)
        return self.add(V, G.outward(V, G.tris(F)), col, kind, tint, self.onshell(V) if W is None else W, far=0.6)

    def neck_ring(self, profile, gap=0.35, col=WHITE, kind="cloth", tint=1.0, base=0.0, slope=0.55, back=0.0, n=30, taper=None, far=0.6, W=None, leaf=()):
        """Collar: profile = [(out, up), ...] swept round the neck with an opening of +-gap rad at the front."""
        B, nk = self.B, self.B.rest["neck"]
        # the neck where the collar goes round it: a slice along the slope, low at the throat. (A level slice also cuts the chin, and
        # a collar cut to that stands a hand's breadth off the throat.)
        m = (np.abs(self.neck_plane(B.V, 0.014, slope * 0.9)) < 0.011) & (np.abs(B.V[:, 0]) < 0.08) & (np.abs(B.V[:, 2] - nk[2]) < 0.09) & (B.w("neck", "head", "chest") > 0.8)
        P = B.V[m]
        rx, zc = np.abs(P[:, 0]).max() + 0.002, (P[:, 2].max() + P[:, 2].min()) / 2
        rz = (P[:, 2].max() - P[:, 2].min()) / 2 + 0.002
        full = gap <= 0
        A = np.linspace(gap, 2 * np.pi - gap, n, endpoint=not full)
        rings = []
        for i, a in enumerate(A):
            u = abs(a - np.pi) / (np.pi - max(gap, 0))  # 0 back .. 1 front ends
            d = np.array([np.sin(a), 0, np.cos(a)])
            z0 = zc + d[2] * (rz + 0.003)
            c = np.array([d[0] * (rx + 0.003), nk[1] + 0.012 + base - slope * (z0 - nk[2]) * 0.9, z0])
            k = taper(u) if taper else (1, 1)
            rings.append(np.array([c + d * o * k[0] + np.array([0, h * (k[2] if len(k) > 2 and h < 0.01 else k[1]), 0]) for o, h in profile]))
        for R in rings:  # the leaf lies on the coat, not in it
            for j, lift in leaf:
                q, nn, _, _ = self.shell.find_nearest(tuple(R[j]))
                if q is not None:
                    q, nn = np.array(q), np.array(nn)
                    nn = -nn if nn @ (q - (0, q[1], zc)) < 0 else nn
                    if (R[j] - q) @ nn < lift:
                        R[j] = q + nn * lift
        V, F = G.loft(rings, close=True, cap=not full)
        if full:
            m_ = len(profile)
            r = (len(rings) - 1) * m_
            F += [(r + j, r + (j + 1) % m_, (j + 1) % m_, j) for j in range(m_)]
        T = G.outward(V, G.tris(F))
        if W is None:
            W = np.zeros((len(V), len(NAMES)))
            k = ss(nk[1] - 0.02, nk[1] + 0.09, V[:, 1]) * 0.6
            W[:, J["neck"]], W[:, J["chest"]] = k, 1 - k
        return self.add(V, T, col, kind, tint, W, far=far)

    # ---- skin -------------------------------------------------------------------------------------------------
    def skin(self, tone, lip=(0.62, 0.33, 0.30), bare=("head", "hands"), open_neck=0.05, inner=None, short=False, legs_to=None, brow=(0.08, 0.06, 0.05),
             brow_w=1.0, stubble=0.0, near=(3300, 560), line=None, under=(0.05, 0.04, 0.035), dense=0.85, age=0.0, socks=None, tights=None):
        B, H, V = self.B, self.H, self.B.V
        W, nk = B.W, B.rest["neck"]
        tone = self.tone = np.array(tone, float)
        col = np.tile(tone, (len(V), 1))
        head = B.w("head", "neck")
        blot = G.noise(V * 38, 3) * 0.5 + G.noise(V * 95, 5) * 0.5
        col *= (1 + 0.045 * blot)[:, None]
        (el, r), (er, _) = B.eye("l"), B.eye("r")
        mid = (el + er) / 2
        hh = B.V[:, 1].max() - mid[1]

        def spot(p, rad, k, c):
            nonlocal col
            w = (np.exp(-(np.linalg.norm(V - p, axis=1) / rad) ** 2) * k)[:, None]
            col = col * (1 - w) + np.asarray(c, float) * w
        red = tone * (1.0, 0.76, 0.72)
        for sx in (1, -1):
            spot((sx * 0.036, mid[1] - 0.036, mid[2] + 0.005), 0.021, 0.26, red)
            spot((sx * 0.072, mid[1] - 0.012, mid[2] - 0.085), 0.02, 0.30, red)  # ears
        nose = V[np.argmax(np.where(head > 0.5, V[:, 2] - np.abs(V[:, 0]) * 3 - np.abs(V[:, 1] - mid[1] + 0.035), -9))]
        spot(nose, 0.016, 0.22, red)
        for c in (el, er):  # lids: darker crease and lash line
            d = np.linalg.norm(V - c, axis=1) / r
            up = V[:, 1] > c[1] - r * 0.28
            k = (np.exp(-((d - 1.0) / 0.10) ** 2) * np.where(up, 0.80, 0.35) * (V[:, 2] > c[2] + r * 0.2))[:, None]
            col = col * (1 - k) + np.array(brow) * 0.8 * k
            k = (np.exp(-((d - 1.45) / 0.5) ** 2) * (0.18 + 0.2 * age) * (V[:, 2] > c[2]))[:, None]
            col = col * (1 - k) + tone * (0.72, 0.56, 0.52) * k
        lips = np.zeros(len(B.all))
        for t in ("upperlip", "lowerlip"):
            D = np.linalg.norm(B.base.target(f"mouth/mouth-{t}-volume-incr"), axis=1)
            lips = np.maximum(lips, D / D.max())
        k = (ss(0.28, 0.75, lips[B.idx]) * 0.72)[:, None]
        col = col * (1 - k) + np.array(lip) * k
        my = np.average(V[:, 1], weights=k[:, 0] ** 2 + 1e-12)
        near_ = (np.abs(V[:, 1] - my) < 0.008) & (np.abs(V[:, 0]) < 0.03) & (V[:, 2] > nose[2] - 0.05)  # close the lips
        dy = V[:, 1] - my
        V = V.copy()
        V[:, 1] -= near_ * dy * 0.86 * (1 - np.abs(dy) / 0.008)
        inside = (k[:, 0] > 0.2) & (np.abs(V[:, 1] - my) < 0.0009)
        col[inside & (np.abs(V[:, 0]) < 0.016)] *= 0.55
        if stubble:
            w = (ss(my + 0.022, my + 0.012, V[:, 1]) * ss(nk[1] + 0.03, my - 0.03, V[:, 1]) * ss(mid[2] - 0.09, mid[2] - 0.05, V[:, 2]) * head * stubble)[:, None] * (1 - k)
            col = col * (1 - w) + tone * (0.62, 0.62, 0.66) * w
        kind = np.zeros(len(V))
        hands = B.w(*[q + s for q in ("hand", "curlA", "curlB", "thumb") for s in "LR"])
        kn = (B.w("curlAL", "curlAR") * B.w("handL", "handR") * 4 * 0.35)[:, None]
        col = col * (1 - kn) + red * kn
        keep = head > 0.4
        keep |= (V[:, 1] > nk[1] - open_neck) & (np.abs(V[:, 0]) < 0.12)
        for s in "LR":
            E, h = B.rest["farm" + s], B.rest["hand" + s]
            d = unit(h - E)
            keep |= ((V - h) @ d > -0.045) & (B.arm(s) > 0.5)
            if short:
                a = B.rest["uarm" + s]
                keep |= ((V - a) @ unit(E - a) > 0.125 * B.H / 1.7) & (B.arm(s) > 0.6)  # no more arm in the sleeve than one sees from below: a raised arm came out through it
        if inner is not None:  # shirt or tee seen in an open neck
            m = (V[:, 1] < nk[1] + 0.012 - 0.62 * (V[:, 2] - nk[2])) & (head < 0.95) & (hands < 0.1) & (B.arm("L") + B.arm("R") < 0.5)
            col[m], kind[m] = inner, KIND["cloth"]
        if legs_to is not None:
            lg = (V[:, 1] < legs_to * H) & (V[:, 1] > 0.05)
            keep |= lg
            if tights is not None:
                col[lg], kind[lg] = tights, KIND["tights"]
            if socks is not None:
                m = V[:, 1] < socks[0] * H
                col[m & lg], kind[m & lg] = socks[1], KIND["knit"]
        T = B.T[keep[B.T].all(1)]
        N = B.N
        self.headtree = G.bvh(V, B.T[(head > 0.5)[B.T].all(1)])
        self.mid, self.eyer, self.nose, self.my = mid, r, nose, my
        ear = np.zeros(len(B.all))
        for q in "lr":
            D = np.linalg.norm(B.base.target(f"ears/{q}-ear-scale-incr"), axis=1)
            ear = np.maximum(ear, D / D.max())
        self.ear = ear = ss(0.12, 0.35, ear[B.idx])
        if line:  # scalp seen between the roots, and the shadow of the hair on the skin
            sc = HR.Scalp(self)
            s_ = sc.line(V, line)
            k_ = (np.where((head > 0.5) & (ear < 0.1) & (V[:, 1] > self.my - 0.03), ss(-0.003, 0.006, s_) * dense, 0))[:, None]
            col = col * (1 - k_) + np.array(under) * k_
            k_ = (np.where(head > 0.5, 0.20 * ss(-0.016, -0.002, s_) * (V[:, 1] > mid[1] - 0.01), 0))[:, None]
            col = col * (1 - k_) + col * (0.62, 0.55, 0.52) * k_
        # the head with neck, the rest apart: each gets its own share of triangles
        hd = (head > 0.4) | (keep & (V[:, 1] > nk[1] - open_neck - 0.01) & (np.abs(V[:, 0]) < 0.13))
        lipz = V[(k[:, 0] > 0.3) & (np.abs(V[:, 0]) < 0.006), 2].max()
        inner_mouth = (V[:, 2] < lipz - 0.0115) & (np.abs(V[:, 1] - my) < 0.03) & (np.abs(V[:, 0]) < 0.034) & (V[:, 2] > nk[2])
        face_ = G.bvh(V, B.T)
        for i in np.nonzero(inner_mouth)[0]:  # the cavity is what another surface hides from the front
            inner_mouth[i] = G.cast(face_, V[i] + (0, 0, 0.0025), (0, 0, 1), 0.2)[0] is not None
        ht = hd[T].all(1)
        TH = T[ht & ~inner_mouth[T].all(1)]
        d_eye = np.minimum(np.linalg.norm(V - el, axis=1), np.linalg.norm(V - er, axis=1))
        front = ss(mid[2] - 0.085, mid[2] - 0.035, V[:, 2]) * head * ss(my - 0.055, my - 0.035, V[:, 1])
        mouth = np.exp(-(np.hypot(V[:, 0] * 0.8, V[:, 1] - my) / 0.028) ** 2) * front
        imp = np.max([0.42 * front, 0.60 * ear, 0.75 * mouth, 0.9 * k[:, 0], 0.95 * np.exp(-(d_eye / 0.024) ** 2), 0.7 * np.exp(-(np.linalg.norm(V - nose, axis=1) / 0.026) ** 2),
                      0.18 * (V[:, 1] < my - 0.03), np.full(len(V), 0.05)], axis=0)
        for TT, n, imp_ in ((TH, near[0], imp), (T[~ht], near[1] * (1 if legs_to is None else 2.1), None)):
            if len(TT):
                top_ = kind[TT].max(1)
                for kv in np.unique(top_):  # one surface kind per piece: a blend of two kinds would pass through others
                    t1 = TT[top_ == kv]
                    c1 = np.where((kind != kv)[:, None], inner if inner is not None and kv == KIND["cloth"] else col, col)
                    v, t, c, nn, w, *im = G.compact(V, t1, c1, N, W, *([imp_] if imp_ is not None else []))
                    self.add(v, t, c, kv, 0, w, max(60, int(n * len(t1) / len(TT))), N=nn, keep=im[0] if im else None)
        for c, q in ((el, "l"), (er, "r")):
            self.eyeball(c, r, q)
        for sx, c in ((1, el), (-1, er)):  # noqa
            self.brow(c, sx, brow, brow_w)

    def eyeball(self, c, r, q):
        rings, cols = [], []
        r = r * 0.985
        look = unit([np.sign(c[0]) * -0.02, -0.03, 1])
        x = unit(np.cross((0, 1, 0), look))
        y = np.cross(look, x)
        for a, k in ((0.03, 0), (0.17, 0), (0.18, 1), (0.36, 2), (0.41, 3), (0.50, 4), (1.0, 4), (1.7, 5)):
            t = np.linspace(0, 2 * np.pi, 14, endpoint=False)
            rings.append(c + r * (np.cos(a) * look + np.sin(a) * (np.outer(np.cos(t), x) + np.outer(np.sin(t), y))))
            cols += [[(0.008, 0.008, 0.01), (0.10, 0.055, 0.035), (0.055, 0.03, 0.02), (0.03, 0.02, 0.018), (0.70, 0.66, 0.63), (0.55, 0.42, 0.40)][k]] * 14
        V, F = G.loft(rings)
        F = F[:-1]
        T = G.tris(F)
        if np.dot(G.normals(V, T)[0], look) < 0:
            T = T[:, ::-1]
        self.add(V, T, np.array(cols), "eye", 0, "head", far=0, eye=q)

    def brow(self, c, sx, col, wide):
        """Short hairs in small cards: upright by the nose, lying down towards the temple, thinning out at the tail."""
        rng = np.random.default_rng(int(abs(c[1]) * 1e5) % 9999)
        V, U, F, C, N = [], [], [], [], []
        for i in range(19):
            u = (i + 0.5) / 19
            x = c[0] + sx * (-0.0175 + 0.043 * u)
            y = c[1] + self.eyer * 1.16 + 0.0024 * np.sin(np.pi * min(1, u * 1.2) * 0.85) - 0.0045 * max(0, u - 0.62) / 0.38 + rng.normal(0, 0.0004)
            h = 0.0054 * wide * (0.70 + 0.55 * u if u < 0.4 else 0.92 * (1 - u) ** 0.6 + 0.24)
            lean = np.interp(u, [0, 0.3, 1], [0.25, 0.95, 1.45]) + rng.normal(0, 0.1)
            d = np.array([sx * np.sin(lean), np.cos(lean)])
            p2 = np.array([d[1], -d[0]]) * 0.0026  # narrow: three cards deep, no gap is left between the hairs
            b = len(V)
            card = rng.integers(0, 8)
            for t in (-0.45, 0.55):
                for s_ in (-1, 1):
                    q = np.array([x, y]) + d * h * t + p2 * s_
                    p, n = G.cast(self.headtree, (q[0], q[1], c[2] + 0.2), (0, 0, -1))
                    if p is None:
                        return
                    n = n * np.sign(n[2])
                    V.append(p + n * (0.0007 + 0.0012 * (t > 0)))
                    N.append(n)
                    U.append(((card + 0.5 + s_ * 0.16) / 8, 0.09 if t < 0 else 1.0))
                    C.append(np.array(col) * rng.uniform(0.8, 1.3))
            F.append((b, b + 1, b + 3, b + 2))
        V = np.array(V)
        T = G.tris(F)
        if G.normals(V, T)[:, 2].mean() < 0:
            T = T[:, ::-1]
        self.add(V, T, np.array(C) * (0.72 if FINE <= 1 else 0.52) + np.array(self.tone) * (0.28 if FINE <= 1 else 0.48), "hair", 0, "head", far=0, uv1=np.array(U), N=np.array(N))

    def hairdo(self, style, col, seed=2, near=430, **k):
        """One haircut (several per look are allowed: groups h0, h1, ...); the first one also makes the far figure's hair."""
        S = HR.Scalp(self)
        i = getattr(self, "cuts", 0)
        self.cuts = i + 1
        old = dict(part="short", fringe="short", thin="crop", crop="crop").get(style, style)
        if i == 0:
            self.grp = "far"
            self.hair(old, col, seed, near=900)
        self.grp = "h%d" % i
        vol = k.get("vol", 1.0)
        if FINE <= 1 and style != "thin":  # the browser: a solid head of hair, on which the cards only draw locks and a broken outline
            g_ = 0.6 * k.get("grey", 0)
            self.hair(old, np.array(col) * (1 - g_) + 0.61 * g_, seed, near=560, full=0.86)
        V, T = HR.undercap(self, S, style, vol, near, seed)
        if FINE > 1 or style in ("thin", "perm"):  # thin hair shows some scalp, but not a bald gap between two locks
            self.add(V, T, np.array(col) * (0.55 if style != "thin" else 0.90), "hair", 0, "head", near)
        elif style in ("part", "fringe", "crop"):  # behind the fringe one looks under the rim of the solid hair: close it with a strip
            V, T = G.compact(*G.clip(V, T, S.uq(V)[0] - 0.42))
            self.add(V, T, np.array(col) * 0.55, "hair", 0, "head", 105)
        V, N, U, T, C = HR.cards(self, S, style, col, seed, **k)
        W = np.zeros((len(V), len(NAMES)))
        w = ss(S.chin - 0.01, S.chin - 0.13, V[:, 1]) * (0.75 if style in ("long", "bob") else 0.15)
        W[:, J["head"]], W[:, J["chest"]] = 1 - w, w
        self.add(V, T, C, "hair", 0, W, N=N, uv1=U)
        self.grp = None

    # ---- hair -------------------------------------------------------------------------------------------------
    def hair(self, style="short", col=(0.035, 0.028, 0.025), seed=2, near=1150, full=1.0):
        """short | crop | bob | long | bun | pony | perm. A shell over the scalp cut along a hairline, plus loose locks."""
        B = self.B
        m = B.w("head") > 0.5
        P = B.V[m]
        top, zf, zb = P[:, 1].max(), P[:, 2].max() - 0.012, P[:, 2].min()
        chin = self.my - 0.045
        hh, zc, hz = top - chin, (zf + zb) / 2 - 0.004, (zf - zb) / 2
        hw = np.abs(P[P[:, 1] > self.mid[1]][:, 0]).max()
        thick = dict(short=0.016, crop=0.008, bob=0.02, long=0.018, bun=0.011, pony=0.011, perm=0.028)[style] * full
        c0 = np.array([0, chin + 0.62 * hh, zc])
        u = (B.V[:, 2] - zc) / hz
        q = (B.V[:, 1] - chin) / hh
        tk = thick * (0.45 + 0.55 * ss(0.45, 0.85, q)) * (1 + 0.5 * ss(0.2, 0.7, u) * ss(0.75, 0.95, q))
        w = ss(0.2, 0.5, self.ear)[:, None]
        sk = B.V * (1 - w) + HR.skull(self)[0] * w  # ears ironed flat, or hair grows on them
        hv = sk + unit(sk - c0) * (tk * m)[:, None]
        parts = [(hv, B.T)]
        low = 0.12
        if style in ("bob", "long"):
            low = -0.02 if style == "bob" else -0.62
            rings = []
            for y in np.linspace(chin + 0.72 * hh, chin + (low - 0.1) * hh, 12):
                k = (1 - 0.25 * ss(chin, chin - 0.6 * hh, y)) * (1 - 0.34 * ss(chin + 0.36 * hh, chin + 0.72 * hh, y) ** 1.6)
                a = np.linspace(0, 2 * np.pi, 36, endpoint=False)
                back = (zb - thick - 0.006) if y > chin + 0.25 * hh else zb + 0.004
                rings.append(np.stack([np.cos(a) * (hw + 0.010) * k, np.full(36, y), (zc - 0.012) + np.where(np.sin(a) > 0, np.sin(a) * hz * 0.62, np.sin(a) * (zc - 0.012 - back))], 1))
            v, f = G.loft(rings)
            parts.append((v, G.outward(v, G.tris(f))))
        if style in ("bun", "pony"):
            cb = np.array([0, chin + 0.66 * hh, zb - 0.022])
            if style == "bun":
                v, f = G.tube([cb + (0, 0, z) for z in (0.03, 0.018, 0.0, -0.018, -0.03)], [0.012, 0.03, 0.037, 0.03, 0.01], 14)
            else:
                pts = [cb + (0, 0.004, 0.03), cb + (0, 0.008, -0.004), cb + (0, -0.02, -0.03), cb + (0, -0.08, -0.034), cb + (0, -0.15, -0.02), cb + (0, -0.2, -0.008)]
                v, f = G.tube(pts, [0.012, 0.02, 0.026, 0.026, 0.018, 0.006], 12, up=(1, 0, 0))
            parts.append((v, G.outward(v, G.tris(f))))
        V, T = G.remesh(parts, 0.0062)
        T = G.outward(V, T)
        V = G.smooth(V, T, 16 if style != "perm" else 10)
        u, q = (V[:, 2] - zc) / hz, (V[:, 1] - chin) / hh
        front = dict(short=0.80, crop=0.83, bob=0.655, long=0.86, bun=0.87, pony=0.80, perm=0.82)[style]
        side = 0.44 if style in ("short", "crop", "perm") else 0.5
        nape = dict(short=0.10, crop=0.14, perm=0.05).get(style, 0.08)
        over = 0.04 if style in ("bun", "pony") else 0.0  # pulled back, the hair lies on the ear's top: higher it read as a shaved square
        line = np.interp(u, [-1.2, -0.52, -0.36, -0.25, -0.16, 0.0, 0.30, 0.38, 0.47, 0.62, 0.85, 1.2], [nape, nape + 0.05, 0.25, 0.44, 0.57 - over / 2, 0.605 - over, 0.61 - over, side + 0.04 - over / 2, side + 0.05, front - 0.10, front, front + 0.01])
        s = (q - line) * hh
        if style in ("bob", "long"):
            wall = np.where((u < 0.34) & (np.abs(V[:, 0]) > hw * 0.72) | (u < -0.1), (q - low) * hh, -0.01)
            s = np.maximum(s, np.minimum(wall, (0.34 - u) * hz))
        if style in ("bun", "pony"):
            s = np.where(u < -0.98, 0.02, s)
        s = np.where((V[:, 1] < B.rest["neck"][1] + 0.005) & (style not in ("long",)), -0.01, s)
        a = np.arctan2(V[:, 0], V[:, 2] - zc)
        s = s + 0.0045 * G.noise(np.stack([a * 9, q * 1.2, u * 0], 1), seed)  # broken hairline
        V, T = G.clip(V, T, s)
        T = self.biggest(V, T)
        V, T = G.compact(V, T)
        N = G.normals(V, T)
        a = np.arctan2(V[:, 0], V[:, 2] - zc)
        q = (V[:, 1] - chin) / hh
        if style == "perm":
            d = 0.006 * G.noise(V * 55, seed) + 0.004 * G.noise(V * 110, seed + 1)
        else:
            d = 0.0026 * G.ridged(np.stack([a * 7, q * 1.6, V[:, 2] * 6], 1), seed)
        V = V + N * d[:, None]
        for i, v in enumerate(V.tolist()):  # smoothing sank it into the skull behind the ears
            p_, n_, _, _ = self.headtree.find_nearest(v)
            n_ = np.array(n_) * (1 if np.array(n_) @ (np.array(p_) - c0) > 0 else -1)
            V[i] += n_ * max(0, 0.003 - (V[i] - np.array(p_)) @ n_)
        ring = V[np.unique(G.border(T))]
        V, T, lin = G.hem(V, T, 0.004, 0.006)
        edge = np.array([np.sqrt(((ring - v) ** 2).sum(1).min()) for v in V])
        q = (V[:, 1] - chin) / hh
        a = np.arctan2(V[:, 0], V[:, 2] - zc)
        c = np.array(col, float) * (1 + 0.28 * G.noise(np.stack([a * 16, q * 1.5, 0 * a], 1), seed + 4))[:, None]
        W = np.zeros((len(V), len(NAMES)))
        k = ss(chin + 0.02, chin - 0.12, V[:, 1])
        W[:, J["head"]], W[:, J["chest"]] = 1 - 0.8 * k, 0.8 * k
        self.add(V, T, c, "hair", 0, W, near, crease=1 - (0.14 + 0.83 * ss(0.45, 0.62, (V[:, 2] - zc) / hz)) * ss(0.015, 0.004, edge))  # the walk lets it end in single locks: a fringe most, round the ear and at the nape hardly

    # ---- shoes, bags ----------------------------------------------------------------------------------------------
    def shoes(self, col=(0.07, 0.055, 0.05), kind="leather", style="oxford", sole=(0.05, 0.045, 0.045)):
        B = self.B
        for s in "LR":
            m = B.w("foot" + s, "toe" + s) > 0.5
            P = B.V[m]
            f, t = B.rest["foot" + s], B.rest["toe" + s]
            d = unit((t - f) * (1, 0, 1))
            x = np.cross((0, 1, 0), d)
            q = (P - f) @ d
            P = P[P[:, 1] < 0.09]
            q = (P - f) @ d
            z0, z1 = q.min() - 0.006, q.max() + 0.012
            L = z1 - z0
            hw = np.ptp(P @ x) / 2 + 0.004
            c0 = np.median(P @ x) - f @ x
            boot = style == "boot"
            st = [0.0, 0.02, 0.08, 0.18, 0.32, 0.45, 0.58, 0.72, 0.84, 0.93, 0.98, 1.0]
            wd = [0.30, 0.48, 0.64, 0.70, 0.68, 0.72, 0.86, 0.97, 0.90, 0.68, 0.42, 0.22]
            hi = dict(oxford=[0.050, 0.064, 0.074, 0.078, 0.082, 0.076, 0.062, 0.050, 0.043, 0.036, 0.028, 0.020],
                      pump=[0.050, 0.060, 0.064, 0.060, 0.046, 0.040, 0.038, 0.040, 0.037, 0.031, 0.025, 0.018],
                      sneaker=[0.055, 0.070, 0.080, 0.084, 0.088, 0.082, 0.068, 0.056, 0.050, 0.044, 0.036, 0.026],
                      boot=[0.055, 0.070, 0.090, 0.100, 0.100, 0.082, 0.066, 0.054, 0.047, 0.040, 0.032, 0.024])[style]
            k = L / 0.27
            sh = dict(sneaker=0.024, boot=0.024).get(style, 0.014)
            up, so = [], []
            for u, w, h in zip(st, wd, hi):
                o = f * (1, 0, 1) + d * (z0 + L * u) + x * (c0 + 0.006 * (1 if s == "L" else -1) * -np.sin(u * 3) * 0.4)
                w_, h_ = w * hw * 1.04, h * k
                a = np.linspace(0, np.pi, 11)
                e = 0.72
                up.append(np.array([o + x * np.cos(t_) * w_ * (abs(np.cos(t_)) ** (e - 1) if abs(np.cos(t_)) > 1e-3 else 0) + np.array([0, sh * 0.7 + (h_ - sh * 0.7) * np.sin(t_) ** 0.8, 0]) for t_ in a]))
                so.append(np.array([o + x * sx * (w_ + 0.0035) + d * (0.003 if u > 0.9 else -0.003 if u < 0.1 else 0) + np.array([0, y, 0]) for sx, y in ((1, 0), (1, sh), (-1, sh), (-1, 0))]))
            for rings, c, kd in ((up, col, kind), (so, sole, "sole")):
                V, F = G.loft(rings, cap=True)
                T = G.outward(V, G.tris(F))
                u = ((V - f) @ d - z0) / L
                tw = ss(0.62, 0.78, u)
                W = np.zeros((len(V), len(NAMES)))
                W[:, J["foot" + s]], W[:, J["toe" + s]] = 1 - tw, tw
                self.add(V, T, c, kd, 0, W, far=0.5)

    def backpack(self, col=(0.10, 0.11, 0.13), strap=(0.06, 0.06, 0.07), size=(0.29, 0.42, 0.15)):
        B, H = self.B, self.H
        k = H / 1.7
        size = np.array(size) * k
        y = 0.71 * H
        p, _ = G.cast(self.shell, (0, y, -0.8), (0, 0, 1))
        z = (p[2] if p is not None else -0.12) - size[2] / 2 + 0.015
        for sz, off, r, c in ((size, (0, 0, 0), 0.05 * k, 1.0), (size * (0.78, 0.45, 0.42), (0, -0.075 * k, -size[2] * 0.52), 0.028 * k, 0.88)):
            V, T = G.rounded_box(sz, r, 4, 0.012)
            V = V + (0, y + off[1], z + off[2])
            self.add(V, T, np.array(col) * c, "shiny", 0, "chest", far=0.5)
        for yy, zz, w in ((y + size[1] * 0.30, z - size[2] * 0.5 - 0.004, size[0] * 0.8), (y + 0.028 * k, z - size[2] * 0.72 - 0.004, size[0] * 0.6)):
            V, T = G.rounded_box((w, 0.007, 0.006), 0.002, 1)
            self.add(V + (0, yy, zz), T, (0.25, 0.25, 0.26), "metal", 0, "chest", far=0)
        for sx in (1, -1):
            x = 0.088 * k
            path = []
            for a in np.linspace(-0.1, 1.0, 14):  # from the pack top over the shoulder and down to the ribs
                if a < 0.32:
                    yy, side = 0.80 * H + a * 0.1, -1
                    p, n = G.cast(self.shell, (sx * x, 1.1 * H, -0.075 + a * 0.3), (0, -1, 0))
                else:
                    yy = 0.815 * H - (a - 0.32) * 0.26 * H
                    p, n = G.cast(self.shell, (sx * (x + 0.03 * (a - 0.32)), yy, 0.8), (0, 0, -1))
                if p is not None:
                    path.append(p + (n if n @ np.array([0, 0.5, 1 if a >= 0.32 else -0.2]) > 0 else -n) * 0.006)
            if len(path) > 5:
                path = np.array(path)
                for _ in range(2):
                    path[1:-1] = (path[:-2] + path[2:] + 2 * path[1:-1]) / 4
                self.strap(path, 0.018 * k, strap)

    def strap(self, path, half, col, W=None, kind="cloth", far=0.4):
        c = np.array([0, 0, -0.02])
        d = unit(np.gradient(path, axis=0))
        rings = []
        for p, t in zip(path, d):
            n = p - c
            n[1] = max(0, p[1] - 0.8 * self.H) * 3
            n = unit(n - t * (n @ t))
            x = np.cross(t, n)
            rings.append(np.array([p - x * half, p - x * half + n * 0.005, p + x * half + n * 0.005, p + x * half]))
        V, F = G.loft(rings)
        self.add(V, G.outward(V, G.tris(F)), col, kind, 0, self.onshell(V) if W is None else W, far=far)

    def shoulder_bag(self, col=(0.16, 0.08, 0.05), side=-1, size=(0.10, 0.20, 0.27)):
        """Bag at the hip with a strap over the same shoulder."""
        H = self.H
        k = H / 1.65
        w, f, b = self.slice(0.5 * H)
        c = np.array([side * (w + 0.075 * k), 0.50 * H, 0.0])
        V, T = G.rounded_box(np.array(size) * k, 0.022 * k, 3, 0.01)
        W = np.zeros((1, len(NAMES)))
        W[0, J["hips"]] = 1
        self.add(V + c, T, col, "leather", 0, np.repeat(W, len(V), 0), far=0.5)
        V, T = G.rounded_box(np.array((size[0] * 1.06, size[1] * 0.55, size[2] * 1.03)) * k, 0.02 * k, 2, 0.008)
        self.add(V + c + (0, size[1] * 0.26 * k, 0), T, np.array(col) * 0.8, "leather", 0, np.repeat(W, len(V), 0), far=0)
        a = self.B.rest["uarm" + ("L" if side > 0 else "R")]
        p, _ = G.cast(self.shell, (a[0] * 0.72, 1.2 * H, a[2]), (0, -1, 0))
        tp = p + (0, 0.004, 0) if p is not None else a + (0, 0.05, 0)
        for dz in (1, -1):
            e = c + (0, size[1] * 0.45 * k, dz * size[2] * 0.42 * k)
            path = np.array([e, e * 0.75 + tp * 0.25 + (side * 0.018, 0, dz * 0.035), (e + tp) / 2 + (side * 0.03, 0, dz * 0.055), e * 0.2 + tp * 0.8 + (side * 0.012, 0, dz * 0.05), tp + (0, 0, dz * 0.012)])
            V, F = G.tube(path, [0.006] * 5, 6)
            u = ss(e[1], tp[1], V[:, 1])[:, None]
            S = np.zeros((1, len(NAMES)))
            S[0, J["clav" + ("L" if side > 0 else "R")]] = 1
            self.add(V, G.outward(V, G.tris(F)), np.array(col) * 0.7, "leather", 0, W * (1 - u) + S * u, far=0.5)

    # ---- output -----------------------------------------------------------------------------------------------------
    def pack(self, target=None, grp=None):
        ps = []
        for p in self.parts:
            q = p
            if p["grp"] != grp and not (target and p["grp"] == "far"):
                continue
            if target:
                if p["far"] == 0:
                    continue
                n = max(8, int(len(p["T"]) * target * p["far"]))
                if len(p["T"]) > n:
                    V, T = G.decimate(p["V"], p["T"], n)
                    t = G.Near(p["V"])
                    q = dict(V=V, T=T, N=unit(t.take(V, p["N"], 3)), col=t.take(V, p["col"], 3), kind=t.take(V, p["kind"], 1), tint=t.take(V, p["tint"], 1), W=t.take(V, p["W"], 2), uv1=np.zeros((len(V), 2)), F=[])
            ps.append(q)
        o, T = 0, []
        for q in ps:
            T.append(q["T"] + o)
            o += len(q["V"])
        A = {k: np.concatenate([q[k] for q in ps]) for k in ("V", "N", "col", "kind", "tint", "W", "uv1")}
        A["T"] = np.concatenate(T)
        A["F"] = [] if target else [np.concatenate([q["F"][i] for q in ps]) for i in range(len(self.faces))]
        return A


# ---- glb --------------------------------------------------------------------------------------------------------------
class Glb:
    def __init__(self):
        self.bin, self.views, self.acc = bytearray(), [], []
        self.j = dict(asset=dict(version="2.0", generator="tools/assets/people/build_people.py", copyright="Bodies: MakeHuman (CC0 1.0), commit " + COMMIT),
                      scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], skins=[], materials=[dict(name="people", doubleSided=True)],
                      extensionsUsed=["KHR_mesh_quantization"], extensionsRequired=["KHR_mesh_quantization"])

    def put(self, a, ctype, type_, norm=False, target=34962, stride=None, **kw):
        while len(self.bin) % 4:
            self.bin.append(0)
        b = a.tobytes()
        v = dict(buffer=0, byteOffset=len(self.bin), byteLength=len(b))
        if target:
            v["target"] = target
        if stride:
            v["byteStride"] = stride
        self.bin += b
        self.views.append(v)
        self.acc.append(dict(bufferView=len(self.views) - 1, componentType=ctype, count=len(a), type=type_, **({"normalized": True} if norm else {}), **kw))
        return len(self.acc) - 1

    def mesh(self, name, A):
        SC = 2.2  # positions: signed 16-bit over +-2.2 m
        q = np.round(np.clip(A["V"] / SC, -1, 1) * 32767).astype("<i2")
        pos = np.concatenate([q, np.zeros((len(q), 1), "<i2")], 1).astype("<i2")
        n = np.round(np.concatenate([A["N"], np.zeros((len(q), 1))], 1) * 127).astype("i1")
        col = np.round(np.clip(A["col"] if A["col"].shape[1] == 4 else np.pad(A["col"], ((0, 0), (0, 1)), constant_values=1), 0, 1) * 255).astype("u1")
        uv = np.zeros((len(q), 4), "u1")
        uv[:, 0], uv[:, 1] = np.round(A["kind"] / 16 * 255), np.round(A["tint"] * 255)
        ji = np.argsort(-A["W"], axis=1)[:, :4]
        w = np.take_along_axis(A["W"], ji, 1)
        w = w / w.sum(1, keepdims=True)
        wi = np.floor(w * 255).astype(int)
        wi[:, 0] += 255 - wi.sum(1)
        ji = np.where(wi > 0, ji, 0)
        mn, mx = q.min(0), q.max(0)
        at = dict(POSITION=self.put(pos, 5122, "VEC3", True, stride=8, min=[float(x) / 32767 for x in mn], max=[float(x) / 32767 for x in mx]),
                  NORMAL=self.put(n, 5120, "VEC3", True, stride=4), COLOR_0=self.put(col, 5121, "VEC4", True, stride=4),
                  TEXCOORD_0=self.put(uv, 5121, "VEC2", True, stride=4),
                  JOINTS_0=self.put(ji.astype("u1"), 5121, "VEC4", stride=4), WEIGHTS_0=self.put(wi.astype("u1"), 5121, "VEC4", True, stride=4))
        if A["uv1"].any():
            at["TEXCOORD_1"] = self.put(np.concatenate([np.round(np.clip(A["uv1"], 0, 1) * 255), np.zeros((len(q), 2))], 1).astype("u1"), 5121, "VEC2", True, stride=4)
        for i, d in enumerate(A["F"]):
            d = np.round(d * 1e4).astype("<i2")  # tenths of a millimetre: small numbers pack well
            at["_F%d" % (i + 1)] = self.put(np.concatenate([d, np.zeros((len(q), 1), "<i2")], 1), 5122, "VEC3", True, stride=8)
        ix = self.put(A["T"].astype("<u2").ravel(), 5123, "SCALAR", target=34963)
        self.j["meshes"].append(dict(name=name, primitives=[dict(attributes=at, indices=ix, material=0)]))
        self.j["nodes"].append(dict(name=name, mesh=len(self.j["meshes"]) - 1, scale=[SC] * 3))
        self.j["scenes"][0]["nodes"].append(len(self.j["nodes"]) - 1)

    def write(self, path, extras):
        while len(self.bin) % 4:
            self.bin.append(0)
        self.j.pop("skins")
        self.j.update(buffers=[dict(byteLength=len(self.bin))], bufferViews=self.views, accessors=self.acc, extras=extras)
        js = json.dumps(self.j, separators=(",", ":")).encode()
        js += b" " * (-len(js) % 4)
        with open(path, "wb") as f:
            f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(self.bin)))
            f.write(struct.pack("<II", len(js), 0x4E4F534A) + js + struct.pack("<II", len(self.bin), 0x004E4942) + bytes(self.bin))


def one(clone, name, dst):
    """Build one look and keep its arrays, so looks can be built side by side and rebuilt one at a time."""
    from looks import LOOKS
    spec = next(l for l in LOOKS if l["name"] == name)
    P = Person(Base(os.path.join(clone, "makehuman/data")), spec)
    spec["dress"](P)
    n = getattr(P, "cuts", 0)
    ms = [(name + "_near", P.pack()), (name + "_far", P.pack(spec.get("far", 0.14)))] + [(f"{name}_h{i}", P.pack(grp="h%d" % i)) for i in range(n)]
    tr = [len(m["T"]) for _, m in ms]
    meta = dict(name=name, height=round(P.H, 4), rest=[[round(float(x), 5) for x in P.B.rest[b]] for b in NAMES], tris=tr[:2], hairs=n, faces=1 + len(P.faces), **spec.get("meta", {}))
    with open(dst, "wb") as f:
        pickle.dump((ms, meta), f)
    if os.environ.get("PARTS"):
        print([(p["grp"] or "", int(p["kind"][0]), len(p["T"])) for p in P.parts if len(p["T"]) > 60], flush=True)
    print(name, "H %.2f" % P.H, "near", tr[0], "hair", tr[2:], "far", tr[1], flush=True)


def main():
    """build_people.py <clone> <out.glb> [looks to build, default all] [jobs]; looks not named are taken from <out>.parts/."""
    clone, out = sys.argv[1:3]
    if out.endswith(".pkl"):
        return one(clone, sys.argv[3], out)
    from looks import LOOKS
    names = [l["name"] for l in LOOKS]
    todo = [] if sys.argv[3:4] == ["none"] else sys.argv[3].split(",") if len(sys.argv) > 3 and sys.argv[3] != "all" else list(names)
    jobs = int(sys.argv[4]) if len(sys.argv) > 4 else 2
    os.makedirs(out + ".parts", exist_ok=True)
    pk = lambda n: os.path.join(out + ".parts", n + ".pkl")
    run = []
    while todo or run:
        while todo and len(run) < jobs:
            n = todo.pop(0)
            if os.path.exists(pk(n)):
                os.remove(pk(n))
            run.append((n, subprocess.Popen([sys.executable, os.path.abspath(__file__), clone, pk(n), n])))
        run = [(n, p) for n, p in run if p.poll() is None]
        time.sleep(0.2)
    g, meta = Glb(), []
    for n in names:
        if os.path.exists(pk(n)):
            ms, m = pickle.load(open(pk(n), "rb"))
            for nm, A in ms:
                g.mesh(nm, A)
            meta.append(m)
    g.write(out, dict(bones=[[n, p] for n, p in BONES], looks=meta, kinds=KIND, faceScale=3.2767, source="makehumancommunity/makehuman@" + COMMIT))
    print(out, os.path.getsize(out))


if __name__ == "__main__":
    main()
