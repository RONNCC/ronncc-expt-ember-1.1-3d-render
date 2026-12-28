"""How open each point of a figure is to the sky: under the chin, in the eye sockets, in folds and between arm and trunk there is
less of it. The sky light of these scenes (the Ember3dHemi group) knows only which way a surface faces, so without this a face is
lit evenly and looks painted. Rays are cast once per body, in its undeformed pose, and kept as the mesh attribute "hollow"
(0 open .. 1 closed; a mesh without it reads 0). Results are cached beside the cloth simulations.
"""
import hashlib
import os

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

FAR = 13.0      # metres from the camera: beyond that it cannot be seen
REACH = 0.30    # metres: what is further off than this does not count as part of the same hollow
RAYS = 20
CACHE = os.path.join(os.path.expanduser("~"), ".cache", "ember-local", "open")


def get(coll, name, n, k, kind="f4"):
    a = np.empty(n * k, kind)
    coll.foreach_get(name, a)
    return a.reshape(n, k) if k > 1 else a


def dome(n):
    """Directions over the half sphere round z, more of them along z (cosine)."""
    i = np.arange(n) + 0.5
    r, a = np.sqrt(i / n), i * np.pi * (3 - np.sqrt(5))
    return np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - i / n)], 1)


def g(d, w):
    return np.exp(-(d / w) ** 2)


def face(V, kind, H):
    """The small shadows a mesh this coarse has no shape for: sockets, the wings of the nose, the line between the lips."""
    eye = np.abs(kind - 1) < 0.3
    if eye.sum() < 20:
        return np.ones(len(V))
    E = V[eye]
    ex, mid = np.abs(E[:, 0]).mean(), E.mean(0)
    k = H / 1.66
    ax, z = np.abs(V[:, 0]) / k, (V[:, 2] - mid[2]) / k
    toward = np.sign(mid[1]) or -1.0                                     # which way the face looks along y
    front = np.clip(((V[:, 1] - mid[1]) * toward / k + 0.035) / 0.03, 0, 1) * (np.abs(kind) < 0.3)
    ex /= k
    s = 1 - 0.42 * g(np.hypot((ax - ex) / 1.5, z - 0.004), 0.0145)       # the socket
    s *= 1 - 0.22 * g(np.hypot((ax - ex + 0.016) / 1.0, z + 0.006), 0.009)  # its inner corner
    s *= 1 - 0.40 * g(z + 0.049, 0.0045) * g(ax - 0.004, 0.010)          # under the nose
    s *= 1 - 0.22 * g(ax - 0.017, 0.0045) * g(z + 0.036, 0.011)          # beside its wings
    s *= 1 - 0.14 * g(ax - 0.030 - 0.35 * (-0.045 - z), 0.004) * (z < -0.036) * (z > -0.078)
    s *= 1 - 0.20 * g(z + 0.084, 0.006) * g(ax, 0.017)                   # under the lower lip
    return 1 - (1 - s) * front


def openness(V, N, T, kind):
    tree = BVHTree.FromPolygons(V.tolist(), T.tolist())
    D = dome(RAYS)
    h = np.where(np.abs(N[:, 2:3]) < 0.9, 1.0, 0.0) * np.array([[0, 0, 1.0]]) + np.where(np.abs(N[:, 2:3]) < 0.9, 0.0, 1.0) * np.array([[1.0, 0, 0]])
    X = np.cross(h, N)
    X /= np.maximum(np.linalg.norm(X, axis=1, keepdims=True), 1e-9)
    Y = np.cross(N, X)
    O = V + N * 0.0025
    lost, all_ = np.zeros(len(V)), np.zeros(len(V))
    for d in D:
        R = X * d[0] + Y * d[1] + N * d[2]
        w = 0.45 + 0.55 * np.clip(R[:, 2] + 0.35, 0, 1)                   # most of the light comes from above
        all_ += w
        ray = tree.ray_cast
        for i, (o, r) in enumerate(zip(O.tolist(), R.tolist())):
            q = ray(o, r, REACH)[3]
            if q is not None:
                lost[i] += w[i] * (1 - q / REACH) ** 0.5
    return 1 - lost / np.maximum(all_, 1e-6)


def bake(scene, frame):
    """Attribute "hollow" on the bodies of whoever is near the camera in the middle of the shot. Returns how many."""
    now = scene.frame_current
    scene.frame_set(frame)
    dg = bpy.context.evaluated_depsgraph_get()
    cam = scene.camera.evaluated_get(dg).matrix_world.translation
    todo = {}
    for o in bpy.data.objects:
        if o.type != "MESH" or len(o.data.vertices) < 6000 or not o.data.uv_layers or not any(m and m.name.split(".")[0] == "people" for m in o.data.materials):
            continue
        a = next((m.object for m in o.modifiers if m.type == "ARMATURE"), None)
        e = (a or o).evaluated_get(dg)
        p = e.matrix_world @ (e.pose.bones[0].head if a and e.pose.bones else Vector())
        if (p - cam).length < FAR and "hollow" not in o.data.attributes:
            todo[o.data.name] = o.data
    scene.frame_set(now)
    os.makedirs(CACHE, exist_ok=True)
    done = {}
    for me in todo.values():
        n, nl = len(me.vertices), len(me.loops)
        V, N = get(me.vertices, "co", n, 3), get(me.vertices, "normal", n, 3)
        key = hashlib.sha1(np.round(V, 4).tobytes() + open(__file__, "rb").read()).hexdigest()[:20]
        if key not in done:
            f = os.path.join(CACHE, key + ".npy")
            if os.path.exists(f):
                done[key] = np.load(f)
            else:
                vi = get(me.loops, "vertex_index", nl, 1, np.int32)
                kind = np.zeros(n)
                kind[vi] = get(me.uv_layers[0].data, "uv", nl, 2)[:, 0] * 16
                me.calc_loop_triangles()
                T = get(me.loop_triangles, "vertices", len(me.loop_triangles), 3, np.int32)
                solid = ~(np.abs(kind - 2) < 0.3)[T].all(1)               # hair is drawn as strands and shades by itself
                a = openness(V, N, T[solid], kind) * face(V, kind, V[:, 2].max() - V[:, 2].min())
                np.save(f, a.astype("f4"))
                done[key] = a
        me.attributes.new("hollow", "FLOAT", "POINT").data.foreach_set("value", (1 - done[key]).astype("f4"))
    return len(todo)
