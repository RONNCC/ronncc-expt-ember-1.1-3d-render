"""MakeHuman base data (CC0) -> a morphed body with a reduced skeleton. Own parsers for the plain-text data files."""
import json
import os

import numpy as np

import geo as G

# reduced skeleton: name, parent
BONES = [("hips", None), ("spine", "hips"), ("chest", "spine"), ("neck", "chest"), ("head", "neck")]
for _s in "LR":
    BONES += [("clav" + _s, "chest"), ("uarm" + _s, "clav" + _s), ("farm" + _s, "uarm" + _s), ("hand" + _s, "farm" + _s),
              ("curlA" + _s, "hand" + _s), ("curlB" + _s, "curlA" + _s), ("thumb" + _s, "hand" + _s),
              ("thigh" + _s, "hips"), ("shin" + _s, "thigh" + _s), ("foot" + _s, "shin" + _s), ("toe" + _s, "foot" + _s)]
BONES += [("skirtF", "hips"), ("skirtB", "hips")]
NAMES = [b for b, _ in BONES]
J = {b: i for i, b in enumerate(NAMES)}


def reduce_bone(n):
    side = n[-1] if n[-2:] in (".L", ".R") else ""
    b = n.split(".")[0]
    if b == "root" or b in ("pelvis", "spine05"):
        return "hips"
    if b in ("spine04", "spine03"):
        return "spine"
    if b in ("spine02", "spine01", "breast"):
        return "chest"
    if b.startswith("neck"):
        return "neck"
    if b in ("clavicle", "shoulder01"):
        return "clav" + side
    for a, r in (("upperarm", "uarm"), ("lowerarm", "farm"), ("wrist", "hand"), ("metacarpal", "hand"), ("finger1", "thumb"),
                 ("upperleg", "thigh"), ("lowerleg", "shin"), ("foot", "foot"), ("toe", "toe")):
        if b.startswith(a):
            return r + side
    if b.startswith("finger"):
        return ("curlA" if b.endswith("-1") else "curlB") + side
    return "head"


class Base:
    def __init__(self, data):
        self.dir = data
        V, groups, g = [], {}, None
        with open(os.path.join(data, "3dobjs/base.obj")) as f:
            for ln in f:
                if ln.startswith("v "):
                    V.append([float(x) for x in ln.split()[1:4]])
                elif ln.startswith("g "):
                    g = groups.setdefault(ln.split()[1], [])
                elif ln.startswith("f "):
                    g.append(tuple(int(t.split("/")[0]) - 1 for t in ln.split()[1:]))
        self.V, self.groups = np.array(V), groups
        rig = json.load(open(os.path.join(data, "rigs/default.mhskel")))
        wts = json.load(open(os.path.join(data, "rigs/default_weights.mhw")))["weights"]
        W = np.zeros((len(V), len(NAMES)))
        for bone, pairs in wts.items():
            j = J[reduce_bone(bone)]
            for i, w in pairs:
                W[i, j] += w
        self.W = W / np.maximum(W.sum(1, keepdims=True), 1e-9)
        self.joints = {}
        first = {"hips": ["spine05"], "spine": ["spine03"], "chest": ["spine02"], "neck": ["neck01"], "head": ["head"]}
        for s in "LR":
            first.update({"clav" + s: ["clavicle." + s], "uarm" + s: ["upperarm01." + s], "farm" + s: ["lowerarm01." + s], "hand" + s: ["wrist." + s],
                          "curlA" + s: [f"finger{k}-1.{s}" for k in (2, 3, 4, 5)], "curlB" + s: [f"finger{k}-2.{s}" for k in (2, 3, 4, 5)],
                          "thumb" + s: ["finger1-1." + s], "thigh" + s: ["upperleg01." + s], "shin" + s: ["lowerleg01." + s],
                          "foot" + s: ["foot." + s], "toe" + s: ["toe2-1." + s, "toe3-1." + s]})
        for b, src in first.items():
            self.joints[b] = [rig["joints"][rig["bones"][q]["head"]] for q in src]

    def target(self, path):
        D = np.zeros_like(self.V)
        with open(os.path.join(self.dir, "targets", path + ".target")) as f:
            for ln in f:
                if ln[0] != "#" and ln.strip():
                    i, x, y, z = ln.split()
                    D[int(i)] = (float(x), float(y), float(z))
        return D


class Body:
    """Morphed person in metres, y up, facing +z, feet on y = 0."""

    def __init__(self, base, p):
        g, V = p["sex"], base.V.copy()  # "male" | "female"
        ages = {}
        a = p["age"]  # 0 child .. 1 young .. 2 old
        ages = {"child": 1 - a, "young": a} if a <= 1 else {"young": 2 - a, "old": a - 1}
        w, m = p.get("weight", 0), p.get("muscle", 0)  # -1..1
        ws = {"averageweight": 1 - abs(w), "maxweight" if w > 0 else "minweight": abs(w)}
        ms = {"averagemuscle": 1 - abs(m), "maxmuscle" if m > 0 else "minmuscle": abs(m)}
        h = p.get("height", 0)
        for ag, wa in ages.items():
            if wa <= 0:
                continue
            asian = p.get("asian", 1.0)
            V += base.target(f"macrodetails/asian-{g}-{ag}") * wa * asian
            if asian < 1:
                V += base.target(f"macrodetails/caucasian-{g}-{ag}") * wa * (1 - asian)
            for mu, wm in ms.items():
                for we, ww in ws.items():
                    k = wa * wm * ww
                    if k > 1e-3:
                        V += base.target(f"macrodetails/universal-{g}-{ag}-{mu}-{we}") * k
                        if h:
                            V += base.target(f"macrodetails/height/{g}-{ag}-{mu}-{we}-{'max' if h > 0 else 'min'}height") * k * abs(h)
        for path, k in p.get("face", {}).items():
            V += base.target(path) * k
        V *= 0.1
        body = [f for f in base.groups["body"]]
        used = np.unique([i for f in body for i in f])
        V[:, 1] -= V[used, 1].min()
        if p.get("tall"):  # exact stature in metres
            V *= p["tall"] / V[used, 1].max()
        V[:, 2] -= np.mean([V[i, 2] for i in base.joints["hips"][0]])
        self.all, self.base, self.W_all = V, base, base.W
        T = G.tris(body)
        m_ = np.full(len(V), -1)
        m_[used] = np.arange(len(used))
        self.idx, self.V, self.T, self.W = used, V[used], m_[T], base.W[used]
        self.N = G.normals(self.V, self.T)
        self.rest = {}
        for b, src in base.joints.items():
            self.rest[b] = np.mean([V[i].mean(0) for i in src], axis=0)
        for b in ("skirtF", "skirtB"):
            self.rest[b] = (self.rest["thighL"] + self.rest["thighR"]) / 2
        self.H = self.V[:, 1].max()
        self.near = G.Near(self.V)

    def w(self, *names, W=None):
        W = self.W if W is None else W
        return sum(W[:, J[n]] for n in names)

    def arm(self, s, W=None):
        return self.w("uarm" + s, "farm" + s, "hand" + s, "curlA" + s, "curlB" + s, "thumb" + s, W=W)

    def leg(self, s, W=None):
        return self.w("thigh" + s, "shin" + s, "foot" + s, "toe" + s, W=W)

    def eye(self, side):  # centre and radius
        q = np.unique([i for f in self.base.groups[f"helper-{side}-eye"] for i in f])
        P = self.all[q]
        c = (P.max(0) + P.min(0)) / 2
        return c, (P[:, 1].max() - P[:, 1].min()) / 2
