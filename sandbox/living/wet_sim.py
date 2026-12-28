"""The wet road as a simulated material: src/living/actors/wet-sim.js in numpy, same steps, same numbers (keep equal).

ground() lays stones in binder as a height field in metres; flood() rains on it and lets the water run (shallow flow through
virtual pipes, thin films held back by their own viscosity), then lets surface tension draw the film up the stones that stand
out (linear Young-Laplace, stones as obstacles); waves() keeps drops falling on it for one seamless loop.
Axes are those of three.js: arrays are [z, x], a slope is the tilt of the normal, n.xz / n.y.
"""
import numpy as np

SIM = {"tile": 1.28, "px": 512, "cells": 128, "radius": (0.0032, 0.0078), "dome": 0.36, "bed": 0.0011, "worn": 0.0028,
       "sway": ((3, 0.0040), (7, 0.0026), (16, 0.0016), (34, 0.0026), (70, 0.0017)), "wear": ((6, 1.0), (15, 0.9), (33, 0.8), (70, 0.6)), "fill": 0.4,  # m; share of the relief that paint takes away
       "rain": 0.0004, "steps": 160, "dt": 0.01, "nu": 1e-6, "cap": 0.0027, "skin": 0.00008, "relax": 40,
       "fine": (0.0035, 0.0006, 0.0009), "loop": 2, "fps": 30, "sub": 4, "wavePx": 256, "drops": 260, "speed": 0.23, "damp": 5.0, "hit": 0.0007}


def _hash(i, j, k, c):
    from rain_splash import hash_cell
    return hash_cell(i, j, k, c) / 4294967296


def _noise(n, px, layer):
    """Smooth lattice noise, n cells to the tile, -0.5..0.5."""
    i, j = np.meshgrid(np.arange(n), np.arange(n))
    g = _hash(i, j, layer, 0) - 0.5
    u = (np.arange(px) + 0.5) / px * n
    k = u.astype(int)
    f = u - k
    f = f * f * (3 - 2 * f)
    m = (k + 1) % n
    a, b = f[None], f[:, None]
    return (g[k][:, k] * (1 - a) + g[k][:, m] * a) * (1 - b) + (g[m][:, k] * (1 - a) + g[m][:, m] * a) * b


def ground(paint=0):
    n, c, T = SIM["px"], SIM["cells"], SIM["tile"]
    dx, s = T / n, T / c
    lie = sum(w * _noise(k, n, 70 + o) for o, (k, w) in enumerate(SIM["sway"]))
    wear = np.clip(0.5 + 1.5 * sum(w * _noise(k, n, 90 + o) for o, (k, w) in enumerate(SIM["wear"])), 0, 1)  # 1: the binder is gone and the stones stand free
    I, J = np.meshgrid(np.arange(c), np.arange(c))
    u = [_hash(I, J, 81, k) for k in range(6)]
    r = SIM["radius"][0] + (SIM["radius"][1] - SIM["radius"][0]) * u[2]
    ax, up = 2 * np.pi * u[3], SIM["bed"] * (u[4] - 0.5) * 2
    p = (np.arange(n) + 0.5) / n * c
    k = p.astype(int)
    stone = np.zeros((n, n))
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1):
            i, j = (k + di) % c, (k + dj) % c
            q = np.ix_(j, i)
            x, z = (p - (k + di))[None] - u[0][q], (p - (k + dj))[:, None] - u[1][q]
            x, z, ca, sa, R = x * s, z * s, np.cos(ax[q]), np.sin(ax[q]), r[q]
            a, b = (x * ca + z * sa) / R, (z * ca - x * sa) / (R * (0.6 + 0.4 * u[5][q]))
            stone = np.maximum(stone, SIM["dome"] * R * (1 - a * a - b * b) + up[q])
    h = np.maximum(stone, 0.0004 * (_noise(160, n, 82) + 0.5))
    h = h * (0.35 + 0.65 * wear) - SIM["worn"] * wear * 0.5
    if paint:
        h = h * (1 - SIM["fill"]) + 0.0015
    return (lie + h).astype(np.float32), dx


def flood(h, dx):
    """-> surface of the water (m), level it came to rest at."""
    g, dt, nu3 = 9.81, SIM["dt"], 3 * SIM["nu"] * SIM["dt"]
    d, qx, qz = np.zeros_like(h), np.zeros_like(h), np.zeros_like(h)
    L, U = lambda a: np.roll(a, -1, 1), lambda a: np.roll(a, -1, 0)
    hx, hz = np.maximum(h, L(h)), np.maximum(h, U(h))
    wet = SIM["steps"] // 2
    for k in range(SIM["steps"]):
        if k < wet:
            d += SIM["rain"] / wet
        H = d + h
        for q, S, top in ((qx, L, hx), (qz, U, hz)):
            N = S(H)
            f = np.maximum(np.maximum(H, N) - top, 0)
            q += (g * dt / dx) * f * (H - N)
            q *= f * f / (f * f + nu3 + 1e-14)
        out = (np.maximum(qx, 0) + np.maximum(qz, 0) - np.minimum(np.roll(qx, 1, 1), 0) - np.minimum(np.roll(qz, 1, 0), 0)) * (dt / dx)
        keep = np.minimum(1, d / (out + 1e-12))
        for q, S in ((qx, L), (qz, U)):
            q *= np.where(q > 0, keep, S(keep))
        d -= (qx - np.roll(qx, 1, 1) + qz - np.roll(qz, 1, 0)) * (dt / dx)
        np.maximum(d, 0, out=d)
    level, a = h + d, (SIM["cap"] / dx) ** 2
    skin = h + SIM["skin"]
    e = np.maximum(level, skin)
    for _ in range(SIM["relax"]):
        e = np.maximum(skin, (level + a * (np.roll(e, 1, 0) + np.roll(e, -1, 0) + np.roll(e, 1, 1) + np.roll(e, -1, 1))) / (1 + 4 * a))
    return e, level


def moments(e, depth, dx):
    """LEAN: per texel slope x, slope z, mean square of all slopes down to the roughness of the film."""
    sx = (np.roll(e, 1, 1) - np.roll(e, -1, 1)) / (2 * dx)
    sz = (np.roll(e, 1, 0) - np.roll(e, -1, 0)) / (2 * dx)
    thin, deep, reach = SIM["fine"]
    f = deep + (thin - deep) * np.exp(-depth / reach)  # a thin film shows the grain of the stone under it
    return np.stack([sx, sz, sx * sx + sz * sz + f], -1).astype(np.float32)


def half(m):
    return (m[::2, ::2] + m[1::2, ::2] + m[::2, 1::2] + m[1::2, 1::2]) / 4


def waves(depth, dx):
    """Slopes of the waves of falling drops, frames x z x 2, a loop."""
    n, F, sub = SIM["wavePx"], SIM["loop"] * SIM["fps"], SIM["sub"]
    while depth.shape[0] > n:
        depth, dx = half(depth), dx * 2
    dt, steps = 1 / (SIM["fps"] * sub), F * sub
    pool = np.clip(depth / 0.0012, 0, 1)  # waves need water: none on the stones
    c2 = (SIM["speed"] ** 2 * np.minimum(1, 0.25 + 0.75 * pool)).astype(np.float32) * (dt / dx) ** 2
    k = np.arange(SIM["drops"])
    X, Z, W = [(_hash(k, 0, 83, c) * m).astype(int) for c, m in ((0, n), (1, n), (2, steps))]
    A = SIM["hit"] * (0.3 + 0.7 * _hash(k, 0, 83, 3) ** 2)
    a = b = np.zeros((n, n), np.float32)
    out, rub = np.zeros((F, n, n, 2), np.float32), SIM["damp"] * dt
    o = np.arange(-3, 4)
    u = (o[None] ** 2 + o[:, None] ** 2) / 2.5
    crater = (1 - u) * np.exp(-u)  # and the wall round it
    for t in range(2 * steps):  # the first round leaves the waves that the loop starts with
        lap = np.roll(a, 1, 0) + np.roll(a, -1, 0) + np.roll(a, 1, 1) + np.roll(a, -1, 1) - 4 * a
        a, b = ((2 - rub) * a - (1 - rub) * b + c2 * lap) * (0.8 + 0.2 * pool), a
        for q in np.nonzero(W == t % steps)[0]:
            x, z = X[q], Z[q]
            a[np.ix_((z + o) % n, (x + o) % n)] -= A[q] * pool[z, x] * crater
        if t >= steps and t % sub == 0:
            out[(t - steps) // sub] = np.stack([np.roll(a, 1, 1) - np.roll(a, -1, 1), np.roll(a, 1, 0) - np.roll(a, -1, 0)], -1) / (2 * dx)
    return out


def tile(paint=0):
    """-> moments [z, x, 3], depth of the water (m), texel (m)."""
    h, dx = ground(paint)
    e, level = flood(h, dx)
    return moments(e, e - h, dx), e - h, dx
