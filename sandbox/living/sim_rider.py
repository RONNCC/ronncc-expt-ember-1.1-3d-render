"""The woman at the tram window, made with Blender's own tools instead of hand-placed shapes (actors/traffic.js windowRider is
her stand-in in the browser, and is replaced here at render setup).

jacket  a cloth simulation: a coat with a fold-over collar, cut a little too large, falls onto a body and is frozen
hair    a groom: guide strands combed over the scalp from a parting, five overlapping layers, children clumped round the
        guides with noise and flyaways, drawn as hair curves with the Principled Hair BSDF. Combed, not simulated: she sits still
light   one cool lamp at the window at the right, and a trace of warm shop light from the street below

Frame of all numbers: metres in the rider's own space, Blender axes: x to the right of the shot, y out of the window, z up.
Everything is seeded; the cloth is solved once and cached in ~/.cache/ember-local/sim (never committed).

    python sim_rider.py --export <repo>/src/living/actors/window-rider.data.js     the light version for the browser
"""
import base64
import hashlib
import math
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Matrix, Vector

HEAD = np.array([0.010, 0.0, 0.580])
FACE, BODY = math.radians(50), math.radians(17)  # how far head and shoulders turn to the right of straight out
SKULL = np.array([0.067, 0.084, 0.099])          # half width, half depth, height over the centre
LOW = 0.150                                      # the hair hangs: its shell closes slower below the centre
CACHE = os.path.join(os.path.expanduser("~"), ".cache", "ember-local", "sim")


def turn(a):
    """Rotation about z that takes 'out of the window' (y) toward the right of the shot (x)."""
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]])


# ------------------------------------------------------------------------------------------------ jacket
NTH, N_COAT, N_COLLAR = 112, 20, 17
STEPS = 30
OPEN = math.radians(26)  # half of the gap at the throat


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def torso(th, t):
    """Shoulders as a surface: th = angle round the neck from the front, t = 0 at the neck, 1 at the arms, then down."""
    s, c = np.sin(th), np.cos(th)
    neck = np.stack([0.056 * s, 0.054 * c - 0.004], -1)
    k = 2.6
    r = (np.abs(s / 0.245) ** k + np.abs(c / 0.108) ** k) ** (-1 / k)
    rim = np.stack([r * s, r * c - 0.012], -1)
    u = np.clip(t, 0, 1)[..., None]
    side = np.abs(s) ** 1.5
    top = 0.464 - 0.012 * np.cos(th)                                      # the nape sits higher than the throat
    ramp = (0.062 * side + 0.050 * (1 - side)) * np.clip(t, 0, 1) ** 0.85  # the slope of the shoulder
    edge = 0.036 * smooth(0.62, 1.0, t) ** 1.6
    z = top - ramp - edge - np.maximum(t - 1, 0) * 0.22
    xy = neck + (rim - neck) * (np.sin(u * math.pi / 2) * 0.35 + u * 0.65)
    xy = xy * (1 + 0.05 * np.maximum(t - 1, 0))[..., None]
    return np.concatenate([xy, z[..., None]], -1)


def grid_mesh(name, P, closed):
    nu, nv = P.shape[:2]
    me = bpy.data.meshes.new(name)
    i = np.arange(nu * nv).reshape(nu, nv)
    a = i if closed else i[:-1]
    b = np.roll(i, -1, 0) if closed else i[1:]
    f = np.stack([a[:, :-1], a[:, 1:], b[:, 1:], b[:, :-1]], -1)  # facing out: cloth falls through a body turned inside out
    f = f.reshape(-1, 4)
    me.from_pydata(P.reshape(-1, 3).tolist(), [], f.tolist())
    me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool))
    return me


def jacket_pattern():
    """The coat before it falls: hem .. shoulder .. neck seam .. collar stand .. fold .. collar leaf."""
    th = np.linspace(OPEN * 0.35, 2 * math.pi - OPEN * 0.35, NTH)
    T = np.linspace(1.75, 0.0, N_COAT)
    A = torso(th[:, None].repeat(N_COAT, 1), T[None].repeat(NTH, 0))
    n = np.stack([np.sin(th), np.cos(th), np.zeros(NTH)], -1)[:, None]
    A = A + n * 0.010 * np.minimum(1, 0.3 + T)[None, :, None] + np.array([0, 0, 0.012])
    seam = A[:, -1]
    front = np.minimum(np.abs(th), np.abs(2 * math.pi - th))
    leaf_len = 0.100 + 0.030 * np.exp(-((front - 0.5) / 0.45) ** 2)       # longer toward the points
    stand = 0.030
    B = np.zeros((NTH, N_COLLAR, 3))
    for j in range(N_COLLAR):
        u = (j + 1) / N_COLLAR
        L = stand + leaf_len + 0.012
        s = u * L
        up = np.minimum(s, stand)
        base = seam + n[:, 0] * (0.10 * up)[:, None] + np.array([0, 0, 1.0]) * up[:, None]
        bend = np.clip((s - stand) / 0.012, 0, 1) * math.pi
        base = base + n[:, 0] * (0.0045 * (1 - np.cos(bend)))[:, None] + np.array([0, 0, 1.0]) * (0.0045 * np.sin(bend))[:, None]
        down = np.maximum(s - stand - 0.012, 0)
        out = n[:, 0] * 0.76 + np.array([0, 0, -0.65])
        B[:, j] = base + out * down[:, None]
    return np.concatenate([A, B], 1), th


def solve_jacket():
    """Blender cloth, 30 steps: returns the resting vertices as a (NTH, rows, 3) array in the coat's own turn."""
    P, th = jacket_pattern()
    src = open(os.path.abspath(__file__), "rb").read().split(b"# ---- end of the cloth")[0]
    key = os.path.join(CACHE, "jacket-%s-%s.npy" % (bpy.app.version_string.split()[0], hashlib.sha1(src).hexdigest()[:12]))
    if os.path.exists(key):
        return np.load(key), th, 0.0
    t0 = time.time()
    keep = bpy.context.window.scene if bpy.context.window else None
    sc = bpy.data.scenes.new("rider.cloth")
    sc.frame_start, sc.frame_end = 1, STEPS
    sc.render.fps = 24
    a = np.linspace(0, 2 * math.pi, 120, endpoint=False)
    body = torso(a[:, None].repeat(40, 1), np.linspace(1.8, 0, 40)[None].repeat(120, 0))
    neck = np.stack([np.stack([0.050 * np.sin(a), 0.050 * np.cos(a) - 0.004, np.full_like(a, z)], -1) for z in np.linspace(0.467, 0.54, 8)], 1)
    ob_b = bpy.data.objects.new("rider.body", grid_mesh("rider.body", np.concatenate([body, neck], 1), True))
    sc.collection.objects.link(ob_b)
    ob_b.modifiers.new("hit", "COLLISION")
    ob_b.collision.thickness_outer, ob_b.collision.cloth_friction = 0.003, 12
    ob = bpy.data.objects.new("rider.coat", grid_mesh("rider.coat", P, False))
    sc.collection.objects.link(ob)
    n = P.shape[1]
    w = np.zeros(P.shape[:2])
    w[:, :3] = 1.0                      # the coat hangs on past the picture
    w[:, N_COAT - 2:N_COAT + 1] = 0.5   # the neck seam sits on the neck
    vg = ob.vertex_groups.new(name="pin")
    for i, x in enumerate(w.reshape(-1)):
        if x:
            vg.add([i], float(x), "REPLACE")
    m = ob.modifiers.new("cloth", "CLOTH")
    s, c = m.settings, m.collision_settings
    s.quality, s.mass, s.air_damping = 4, 0.35, 1.5
    s.tension_stiffness = s.compression_stiffness = 7
    s.shear_stiffness, s.bending_stiffness = 2.5, 0.16
    s.tension_damping = s.compression_damping = s.shear_damping = 8
    s.vertex_group_mass, s.pin_stiffness = "pin", 1.0
    s.shrink_min = -0.008               # cut 1 % too large: worn cloth finds its own folds
    c.collision_quality, c.distance_min = 2, 0.003
    c.use_self_collision, c.self_distance_min, c.self_friction = True, 0.003, 8
    m.point_cache.frame_start, m.point_cache.frame_end = 1, STEPS
    vl = sc.view_layers[0]
    for f in range(1, STEPS + 1):
        sc.frame_set(f)
    ev = ob.evaluated_get(vl.depsgraph)
    co = np.zeros(NTH * n * 3, np.float32)
    ev.data.vertices.foreach_get("co", co)
    for o in (ob, ob_b):
        bpy.data.objects.remove(o)
    bpy.data.scenes.remove(sc)
    if keep and bpy.context.window:
        bpy.context.window.scene = keep
    Q = co.reshape(NTH, n, 3)
    os.makedirs(CACHE, exist_ok=True)
    np.save(key, Q)
    return Q, th, time.time() - t0
# ---- end of the cloth


# ------------------------------------------------------------------------------------------------ hair
def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


H = turn(FACE)  # head axes in the shot: columns right ear, face, up


def shell(p, lift):
    """Nearest-ish point on the scalp blown up by `lift` metres, and its normal. The lower half is a longer egg: hair hangs."""
    q = p @ H
    r = np.where(q[..., 2:] > 0, 1.0, 0) * np.array([0, 0, SKULL[2]]) + np.where(q[..., 2:] > 0, 0, 1.0) * np.array([0, 0, LOW]) + np.array([SKULL[0], SKULL[1], 0])
    d = unit(q / r)
    n = unit(d / r)
    return (d * r + n * lift[..., None]) @ H.T, n @ H.T


PART = unit(np.array([-0.62, 0.10, 0.80]))  # the side parting, left of the crown as the camera sees it

# name, guides, strands, roots (box of directions in shot axes), pull away from the parting, sweep to the right, where along the
# strand gravity takes over, length, lowest tip, lift at the root / the belly / the tip
LAYERS = [
    dict(name="under", guides=150, kids=57, lo=(-1, -1, -0.25), hi=(1, 0.5, 0.40), away=0.1, sweep=0.10, fall=(0.0, 0.3), length=0.13, tip=-0.086, lift=(0.002, 0.006, 0.004)),
    dict(name="nape", guides=130, kids=63, lo=(-1, -1, 0.0), hi=(0.55, 0.3, 0.55), away=0.35, sweep=0.22, fall=(0.0, 0.5), length=0.16, tip=-0.088, lift=(0.004, 0.009, 0.004)),
    dict(name="side", guides=150, kids=66, lo=(0.15, -1, 0.0), hi=(1, 0.85, 0.65), away=0.15, sweep=0.10, fall=(0.0, 0.35), length=0.23, tip=-0.132, lift=(0.004, 0.017, 0.004)),
    dict(name="back", guides=170, kids=72, lo=(-1, -1, 0.25), hi=(0.6, 0.35, 0.95), away=0.75, sweep=0.55, fall=(0.2, 0.75), length=0.19, tip=-0.084, lift=(0.005, 0.011, 0.005)),
    dict(name="crown", guides=150, kids=78, lo=(-0.75, -0.75, 0.62), hi=(0.55, 0.65, 1.0), away=0.85, sweep=1.05, fall=(0.45, 1.3), length=0.170, tip=0.040, lift=(0.007, 0.018, 0.026)),
]
NP = 14


def guides(rng, L):
    n = L["guides"]
    out = np.zeros((0, 3))
    lo, hi = np.array(L["lo"]), np.array(L["hi"])
    while len(out) < n:
        d = rng.uniform(-1, 1, (4000, 3))
        d = d[(np.linalg.norm(d, axis=1) < 1)]
        d = unit(d)
        f = d @ H
        ok = ((d >= lo) & (d <= hi)).all(1) & ~((f[:, 1] > 0.80) & (f[:, 2] < 0.45)) & ~((f[:, 1] > 0.30) & (f[:, 2] < -0.25)) & (f[:, 2] > -0.62)
        out = np.concatenate([out, d[ok]])
    d = out[:n]
    lift = np.array(L["lift"]) * rng.uniform(0.7, 1.3, (n, 1))
    p, nn = shell(d * SKULL.mean(), lift[:, 0])
    length = L["length"] * rng.uniform(0.75, 1.12, n)
    tip = L["tip"] + rng.uniform(-0.012, 0.022, n)
    swirl = rng.normal(0, 0.16, n)
    wave, amp = rng.uniform(0, 6.28, n), rng.uniform(0.0, 0.15, n)
    pts = [p]
    alive = np.ones(n)
    for i in range(1, NP):
        u = i / (NP - 1)
        away = unit(unit(p) - PART)
        g = smooth(L["fall"][0], L["fall"][1], u + np.maximum(0, -p[:, 2] / 0.10) * 0.8 + np.maximum(0, -p[:, 0] / 0.08 - 0.45) * 0.7)[:, None]
        v = (1 - g) * (L["away"] * away + L["sweep"] * np.array([0.92, -0.30, -0.10])) + g * np.array([0.10, 0.0, -1.0])
        side = np.cross(nn, unit(v))
        v = unit(v) + side * (swirl * (1 - u) + amp * np.sin(5 * u + wave))[:, None]
        v = unit(v - nn * (v * nn).sum(1, keepdims=True))
        alive = alive * np.clip((p[:, 2] - tip + (L["name"] == "crown") * 0.10 * (1 - smooth(0.045, 0.070, p[:, 0]) * smooth(-0.055, -0.025, p[:, 1]))) / 0.012, 0.02, 1)
        q = p + v * (length / (NP - 1) * alive)[:, None]
        p, nn = shell(q, lift[:, 1])
        pts.append(p)
    G, N = np.stack(pts, 1), None
    for i in range(n):  # even spacing: a strand that stopped at its tip has its last points on one spot
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(G[i], axis=0), axis=1))])
        at = np.linspace(0, s[-1], NP)
        G[i] = np.stack([np.interp(at, s, G[i, :, k]) for k in range(3)], -1)
    u = np.linspace(0, 1, NP)[None]
    a, b, c = lift[:, :1], lift[:, 1:2], lift[:, 2:]
    G, N = shell(G, np.where(u < 0.5, a + (b - a) * smooth(0, 0.5, u), b + (c - b) * smooth(0.5, 1, u)))
    full = np.linalg.norm(np.diff(G, axis=1), axis=2).sum(1)
    long = np.flatnonzero(full > 0.055)             # stubble would only show as fuzz: give its place to a longer neighbour
    near = long[np.argmin(np.linalg.norm(G[:, None, 0] - G[None, long, 0], axis=2), 1)]
    return G[near], unit(N)[near]


def groom():
    """All strands: list of (points (n, NP, 3), radius (n, NP), tone (n,)) per layer, and the guides of each layer."""
    rng = np.random.default_rng(592)
    sets, combs = [], []
    u = np.linspace(0, 1, NP)
    for k, L in enumerate(LAYERS):
        G, N = guides(rng, L)
        combs.append((G, N, L))
        n, m = L["guides"], L["kids"]
        T = unit(np.gradient(G, axis=1))
        S = np.cross(N, T)                                   # across the lock, along the head
        gi = np.repeat(np.arange(n), m)
        c = n * m
        a, r = rng.uniform(0, 6.28, c), np.sqrt(rng.uniform(0, 1, c))
        wide = 0.0125 * rng.uniform(0.7, 1.35, n)[gi]
        x, z = r * np.cos(a) * wide, r * np.sin(a) * 0.0028
        tight = rng.uniform(0.35, 0.8, n)[gi]
        sub = rng.integers(0, 6, c)                          # each lock splits into a few points
        sx = rng.normal(0, 0.0042, (n, 6))[gi, sub]
        cl = tight[:, None] * smooth(0.15, 1.0, u)[None]
        ax = x[:, None] * (1 - cl) + sx[:, None] * cl
        az = z[:, None] * (1 - 0.6 * cl)
        ph, am = rng.uniform(0, 6.28, (2, c)), np.abs(rng.normal(0, 1, c))
        fr = 0.0009 * am[:, None] * u[None]
        ax = ax + fr * np.sin(9 * u[None] + ph[0][:, None])
        az = az + 0.6 * fr * np.sin(7 * u[None] + ph[1][:, None])
        wild = rng.uniform(0, 1, c) < (0.022 if k >= 2 else 0.010)   # flyaways lift off the lock
        az = az + (wild * rng.uniform(0.003, 0.016, c))[:, None] * u[None] ** 1.7
        ax = ax + (wild * rng.normal(0, 0.012, c))[:, None] * u[None] ** 1.5
        short = np.clip(np.linalg.norm(np.diff(G, axis=1), axis=2).sum(1) / 0.10, 0.15, 1)[gi, None]
        ax, az = ax * short, az * short                      # small strands, small waves
        P = G[gi] + S[gi] * ax[..., None] + N[gi] * az[..., None]
        cut = rng.uniform(0.80, 1.0, c)                      # tips do not end on one line
        s = cut[:, None] * u[None] * (NP - 1)
        i0 = np.minimum(s.astype(int), NP - 2)
        f = (s - i0)[..., None]
        P = np.take_along_axis(P, i0[..., None], 1) * (1 - f) + np.take_along_axis(P, i0[..., None] + 1, 1) * f
        R = (0.00014 * rng.uniform(0.75, 1.2, c))[:, None] * (1 - 0.75 * u[None] ** 3)
        R = np.where(wild[:, None], R * 0.6, R)
        tone = np.clip(0.5 + rng.normal(0, 0.18, n)[gi] + rng.normal(0, 0.24, c), 0, 1)
        sets.append((P, R, tone))
    return sets, combs


# ------------------------------------------------------------------------------------------------ materials
def material(name):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")

    def node(kind, inputs=None, **props):
        n = nt.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        for k, v in (inputs or {}).items():
            if hasattr(v, "is_output"):
                nt.links.new(v, n.inputs[k])
            else:
                n.inputs[k].default_value = v
        return n
    return mat, node, lambda s: nt.links.new(s, out.inputs["Surface"])


def hair_material():
    mat, node, surface = material("rider.hair.strand")
    tone = node("ShaderNodeAttribute", attribute_name="tone").outputs["Fac"]
    ramp = node("ShaderNodeValToRGB", {0: tone})
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (0.16, 0.19, 0.26, 1), (0.80, 0.84, 0.92, 1)
    b = node("ShaderNodeBsdfHairPrincipled", model="CHIANG", parametrization="COLOR")
    b.inputs["Roughness"].default_value = 0.34
    b.inputs["Radial Roughness"].default_value = 0.55
    b.inputs["Coat"].default_value = 0.0
    b.inputs["Random Roughness"].default_value = 0.2
    nt = mat.node_tree
    nt.links.new(ramp.outputs[0], b.inputs["Color"])
    surface(b.outputs[0])
    return mat


def cloth_material():
    mat, node, surface = material("rider.jacket.cloth")
    math_ = lambda op, a, b=0.0: node("ShaderNodeMath", {0: a, 1: b}, operation=op).outputs[0]  # noqa: E731
    ramp = lambda x, a, b, lo, hi: node("ShaderNodeMapRange", {0: x, 1: a, 2: b, 3: lo, 4: hi}, interpolation_type="SMOOTHSTEP").outputs[0]  # noqa: E731
    uv = node("ShaderNodeUVMap").outputs[0]                   # metres along the cloth
    co = node("ShaderNodeTexCoord").outputs["Object"]
    xyz = node("ShaderNodeSeparateXYZ", {0: uv})
    wear = node("ShaderNodeTexNoise", {"Vector": co, "Scale": 26.0, "Detail": 5.0, "Roughness": 0.62}).outputs[0]
    blot = node("ShaderNodeTexNoise", {"Vector": co, "Scale": 9.0, "Detail": 2.0}).outputs[0]
    twill = math_("SINE", math_("MULTIPLY", math_("ADD", xyz.outputs[0], xyz.outputs[1]), 5200.0))
    fibre = node("ShaderNodeTexNoise", {"Vector": co, "Scale": 900.0, "Detail": 1.0}).outputs[0]
    edge = node("ShaderNodeAttribute", attribute_name="edge").outputs["Fac"]   # metres from the free edge of the collar
    hem = math_("MULTIPLY", ramp(edge, 0.0045, 0.0058, 0.0, 1.0), ramp(edge, 0.0066, 0.0080, 1.0, 0.0))
    shade = math_("MULTIPLY", ramp(wear, 0.30, 0.72, 0.62, 1.28), ramp(blot, 0.3, 0.7, 0.78, 1.15))
    shade = math_("MULTIPLY", shade, math_("SUBTRACT", 1.0, math_("MULTIPLY", hem, 0.45)))
    shade = math_("MULTIPLY", shade, ramp(edge, 0.0, 0.0022, 1.5, 1.0))        # rubbed pale at the edge
    col = node("ShaderNodeVectorMath", {0: (0.056, 0.138, 0.140)}, operation="SCALE")
    mat.node_tree.links.new(shade, col.inputs["Scale"])
    h = math_("ADD", math_("MULTIPLY", twill, 0.00006), math_("ADD", math_("MULTIPLY", fibre, 0.00022), math_("MULTIPLY", wear, 0.0022)))
    h = math_("SUBTRACT", h, math_("MULTIPLY", hem, 0.0007))
    bump = node("ShaderNodeBump", {"Height": h, "Strength": 0.8, "Distance": 1.0})
    p = node("ShaderNodeBsdfPrincipled", {"Base Color": col.outputs[0], "Roughness": 0.86, "Specular IOR Level": 0.25, "Sheen Weight": 0.22, "Sheen Roughness": 0.5, "Normal": bump.outputs[0]})
    p.inputs["Sheen Tint"].default_value = (0.55, 0.85, 0.88, 1)
    surface(p.outputs[0])
    return mat


def plain(name, color, rough=0.5, metal=0.0, sss=0.0):
    mat, node, surface = material(name)
    co = node("ShaderNodeTexCoord").outputs["Object"]
    pore = node("ShaderNodeTexNoise", {"Vector": co, "Scale": 420.0, "Detail": 2.0}).outputs[0]
    bump = node("ShaderNodeBump", {"Height": pore, "Strength": 0.25 if sss else 0.0, "Distance": 0.0006})
    p = node("ShaderNodeBsdfPrincipled", {"Base Color": (*color, 1), "Roughness": rough, "Metallic": metal, "Subsurface Weight": sss, "Subsurface Scale": 0.006, "Normal": bump.outputs[0]})
    p.inputs["Subsurface Radius"].default_value = (1.0, 0.36, 0.18)
    surface(p.outputs[0])
    return mat


# ------------------------------------------------------------------------------------------------ building it
def mesh_object(name, me, mat, col, parent):
    ob = bpy.data.objects.new(name, me)
    if mat:
        me.materials.append(mat)
    col.objects.link(ob)
    ob.parent = parent
    return ob


def lathe(name, rings, n, mat, col, parent):
    """Stacked ellipses: (x, y, z, half width, half depth, turn)."""
    a = np.linspace(0, 2 * math.pi, n, endpoint=False)
    P = np.stack([np.stack([rx * np.sin(a), ry * np.cos(a), np.zeros(n)], -1) @ turn(t).T + [x, y, z] for x, y, z, rx, ry, t in rings], 1)
    return mesh_object(name, grid_mesh(name, P, True), mat, col, parent)


def head(col, parent):
    skin = plain("rider.skin.sim", (0.40, 0.215, 0.145), 0.5, 0.0, 0.25)
    wire = plain("rider.wire", (0.05, 0.04, 0.035), 0.3, 0.9)
    dark = plain("rider.scalp", (0.035, 0.040, 0.050), 0.9)
    f = H @ np.array([0, 1.0, 0])
    r = H @ np.array([1.0, 0, 0])
    rings = []
    for t in np.linspace(-1, 1, 40):  # skull and face down to the chin
        z = math.sin(t * math.pi / 2)
        w = math.cos(t * math.pi / 2)
        jaw = max(0.0, -z)
        c = f * (0.026 * jaw)
        rings.append((HEAD[0] + c[0], HEAD[1] + c[1], HEAD[2] + z * (0.100 if z > 0 else 0.118), SKULL[0] * w ** (1 - 0.3 * jaw) + 1e-4, SKULL[1] * (1 - 0.18 * jaw) * w ** (1 - 0.2 * jaw) + 1e-4, FACE))
    lathe("rider.head", rings, 64, skin, col, parent)
    nb, nt = np.array([0.0, -0.004, 0.45]), HEAD - f * 0.018 + [0, 0, -0.03]
    rings = []
    for u in np.linspace(0, 1, 18):
        c = nb * (1 - u) + nt * u
        k = 1 + 0.25 * (1 - u) ** 2
        rings.append((c[0], c[1], c[2], 0.050 * k, 0.052 * k, FACE * u))
    lathe("rider.neck", rings, 48, skin, col, parent)
    a = np.linspace(0, 2 * math.pi, 64, endpoint=False)
    cap = np.stack([np.stack([SKULL[0] * 1.012 * math.cos(e) * np.sin(a), SKULL[1] * 1.012 * math.cos(e) * np.cos(a) - 0.004, np.full(64, SKULL[2] * 1.012 * math.sin(e) if e > 0 else 0.118 * math.sin(e))], -1) for e in np.linspace(-0.50, 1.57, 26)], 1)
    keep = cap @ H.T + HEAD
    me = grid_mesh("rider.scalp", keep, True)
    mesh_object("rider.scalp", me, dark, col, parent)
    for s in (1, -1):  # ears: a rolled rim, a bowl and a lobe
        rows = []
        for v in np.linspace(0, 1, 9):
            ring = []
            for b in a[::2]:
                rad = 0.35 + 0.65 * v
                h = 0.0055 * math.sin(v * math.pi * 0.95) + 0.004 * v
                y, z = math.cos(b), math.sin(b)
                ring.append(H @ np.array([s * (SKULL[0] * 0.965 + h + 0.009 * v * max(0, -y)), -0.004 + 0.0165 * rad * y - 0.004 * z, -0.026 + rad * (0.031 if z > 0 else 0.029) * z]) + HEAD)
            rows.append(ring)
        mesh_object("rider.ear", grid_mesh("rider.ear", np.array(rows).transpose(1, 0, 2), True), skin, col, parent)
    cu = bpy.data.curves.new("rider.glasses", "CURVE")
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution = "3D", 0.0009, 2
    for s in (1, -1):
        rim = [H @ np.array([s * (0.034 + 0.026 * math.cos(b)) , 0.098 - 0.006 * abs(math.cos(b) + 1), -0.022 + 0.023 * math.sin(b)]) for b in np.linspace(0, 2 * math.pi, 33)]
        arm = [H @ np.array([s * x, y, z]) for x, y, z in ((0.058, 0.086, -0.016), (0.066, 0.050, -0.014), (0.068, 0.005, -0.010), (0.067, -0.010, -0.022))]
        for line in (rim, arm):
            sp = cu.splines.new("POLY")
            sp.points.add(len(line) - 1)
            for q, p in zip(sp.points, line):
                q.co = (*(p + HEAD), 1)
    mesh_object("rider.glasses", cu, wire, col, parent)


def jacket(col, parent):
    Q, th, secs = solve_jacket()
    Q = Q @ turn(BODY).T
    me = grid_mesh("rider.jacket", Q, False)
    nu, nv = Q.shape[:2]
    across = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q[NTH // 2], axis=0), axis=1))])
    U, V = np.meshgrid(th * 0.13, across, indexing="ij")
    uv = me.uv_layers.new(name="UVMap")
    li = np.zeros(len(me.loops), int)
    me.loops.foreach_get("vertex_index", li)
    uv.data.foreach_set("uv", np.stack([U.ravel()[li], V.ravel()[li]], -1).ravel())
    # distance to the collar's free edge and points
    tail = np.concatenate([np.cumsum(np.linalg.norm(np.diff(Q[:, ::-1], axis=1), axis=2), axis=1), np.full((nu, 1), 1.0)], 1)[:, ::-1]
    tail = np.concatenate([tail[:, 1:], np.zeros((nu, 1))], 1)
    ends = np.minimum(np.arange(nu), np.arange(nu)[::-1])[:, None] * np.linalg.norm(np.diff(Q, axis=0), axis=2).mean(0)[None]
    e = np.where(np.arange(nv)[None] >= N_COAT + 7, np.minimum(tail, ends), 1.0)
    me.attributes.new("edge", "FLOAT", "POINT").data.foreach_set("value", e.astype(np.float32).ravel())
    ob = mesh_object("rider.jacket", me, cloth_material(), col, parent)
    s = ob.modifiers.new("smooth", "SUBSURF")
    s.levels = s.render_levels = 1
    t = ob.modifiers.new("thick", "SOLIDIFY")
    t.thickness, t.offset = 0.0026, 0
    return secs


def hair(col, parent):
    sets, _ = groom()
    mat = hair_material()
    total = 0
    for (P, R, tone), L in zip(sets, LAYERS):
        n = len(P)
        hc = bpy.data.hair_curves.new("rider.hair." + L["name"])
        hc.add_curves([NP] * n)
        hc.points.foreach_set("position", (P + HEAD).astype(np.float32).ravel())
        rad = hc.attributes.get("radius") or hc.attributes.new("radius", "FLOAT", "POINT")
        rad.data.foreach_set("value", R.astype(np.float32).ravel())
        hc.attributes.new("tone", "FLOAT", "CURVE").data.foreach_set("value", tone.astype(np.float32))
        mesh_object(hc.name, hc, mat, col, parent)
        total += n
    return total


LAMPS = [  # place, aim, size, watts, colour
    ("rider.window", (0.92, 0.30, 0.90), (0.02, 0.0, 0.62), (0.4, 0.4), 6.5, (0.66, 0.80, 1.0)),
    ("rider.sky", (-0.10, -0.25, 1.08), (-0.02, 0.0, 0.62), (0.9, 0.5), 0.45, (0.55, 0.74, 1.0)),  # what little of it the ceiling gives back
    ("rider.shops", (0.55, 0.40, 0.42), (0.03, -0.02, 0.48), (0.3, 0.1), 0.12, (1.0, 0.55, 0.26)),
]


def light(col, parent):
    """What comes in through the window, for her alone. The lamps stand just inside the glass, whose rain would only turn
    them into noise. (No blocker collection: shadow linking makes hair ten times slower.)"""
    for name, at, aim, size, watts, color in LAMPS:
        d = bpy.data.lights.new(name, "AREA")
        d.shape, d.size, d.size_y, d.energy, d.color = "RECTANGLE", size[0], size[1], watts, color
        ob = bpy.data.objects.new(name, d)
        bpy.context.scene.collection.objects.link(ob)
        ob.parent = parent
        ob.location = at
        ob.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
        ob.visible_camera = False           # not the glossy or transmission rays: hair counts as both, and would go dark
        ob.light_linking.receiver_collection = col


def no_fill(col, tram):
    """The saloon's lamp and warm ceiling and the street's own lamps stay as they are but leave her alone: in the film she is
    dark but for the cool light of the window, which light() gives her."""
    dark = bpy.data.collections.new("rider.unlit")
    dark.children.link(col)
    dark.collection_children[0].light_linking.link_state = "EXCLUDE"
    done = 0
    for o in [*tram.children_recursive, *(o for o in bpy.context.scene.objects if o.type == "LIGHT")]:
        glows = o.type == "MESH" and any(m.material and m.material.use_nodes and any(
            n.type == "BSDF_PRINCIPLED" and n.inputs["Emission Strength"].default_value * max(n.inputs["Emission Color"].default_value[:3]) > 0.01
            for n in m.material.node_tree.nodes) for m in o.material_slots)
        if o.type == "LIGHT" or glows:
            o.light_linking.receiver_collection = dark
            done += 1
    return done


def apply(cfg, scene):
    old = bpy.data.objects.get("tram.windowRider")
    cam = scene.camera
    if old is None or cam is None:
        return None
    scene.frame_set((cfg.get("renderFrames") or [cfg["frame0"]])[0])
    if (cam.matrix_world.translation - old.matrix_world.translation).length > 3:
        return None  # nobody looks closer than across the street: the stand-in will do
    t0 = time.time()
    for o in list(old.children_recursive):
        bpy.data.objects.remove(o)
    col = bpy.data.collections.new("rider")
    scene.collection.children.link(col)
    unlit = no_fill(col, old.parent)
    root = bpy.data.objects.new("rider.sim", None)
    scene.collection.objects.link(root)
    root.parent = old
    head(col, root)
    cloth = jacket(col, root)
    strands = hair(col, root)
    light(col, root)
    return {"clothSeconds": round(cloth, 1), "strands": strands, "lampsOff": unlit, "seconds": round(time.time() - t0, 1)}


def export(path):
    """A light copy for the browser: a third of the vertices of the frozen jacket, and the guide strands as flat locks."""
    Q, _, _ = solve_jacket()
    Q = Q @ turn(BODY).T
    iu = np.unique(np.round(np.linspace(0, NTH - 1, 56)).astype(int))
    iv = np.unique(np.concatenate([np.arange(0, N_COAT, 2), np.arange(N_COAT - 1, Q.shape[1], 2), [Q.shape[1] - 1]]))
    J = Q[iu][:, iv]
    _, combs = groom()
    locks = np.concatenate([G[:, [0, 2, 4, 6, 8, 10, 12, 13]] for G, _, _ in combs]) + HEAD
    layer = np.concatenate([np.full(len(G), k) for k, (G, _, _) in enumerate(combs)])
    three = lambda P: np.round(np.stack([P[..., 0], P[..., 2], -P[..., 1]], -1) * 20000).astype("<i2")  # noqa: E731
    b64 = lambda a: base64.b64encode(a.tobytes()).decode()  # noqa: E731
    with open(path, "w") as f:
        f.write("// Written by sandbox/living/sim_rider.py --export: her jacket after the cloth simulation and the combed guide strands,\n"
                "// thinned out for the browser. Int16 triples in units of 0.05 mm, x right, y up, z toward the shot's camera.\n")
        f.write("export const JACKET = { nu: %d, nv: %d, xyz: '%s' };\n" % (*J.shape[:2], b64(three(J))))
        f.write("export const LOCKS = { n: %d, points: 8, layers: '%s', xyz: '%s' };\n" % (len(locks), "".join(map(str, layer)), b64(three(locks))))


if __name__ == "__main__":
    export(sys.argv[sys.argv.index("--export") + 1])
