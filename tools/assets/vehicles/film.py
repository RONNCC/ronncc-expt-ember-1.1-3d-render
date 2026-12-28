"""The full version of the vehicles for the film: the same models as build.py writes for the browser, built again in memory with
kit.FILM on (rounder turned parts, raised panel edges with a slot between them, tyres with cut tread and lettering, wheel covers
with openings, pressed number plates), and swapped in for the cars that come close to the camera. Nothing is written to disk.

refine(scene, reach) is called by sandbox/living/look_vehicles.py; studio.py asks for model(...) itself.
"""
import os
import re
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build  # noqa: E402
import kit  # noqa: E402

MODEL = {"taxiRed": "taxi", "minibus": "minibus", "sedanGrey": "saloon", "sedanSilver": "estate", "sedanNavy": "saloon"}  # CAR_GLB in traffic.js
_made, _plates = {}, {}


def model(name):
    """{(node, part): mesh} with node near | wheel | plate_0 .. plate_3."""
    if name not in _made:
        kit.FILM = True
        try:
            near, _, wheel, texts, _ = build.CARS[name]()
        finally:
            kit.FILM = False
        out = {}
        for node, pieces in {"near": near, "wheel": wheel, **{"plate_%d" % i: t for i, t in enumerate(texts)}}.items():
            by = {}
            for p in pieces:  # one mesh per material, as in the browser's file
                for m in set(p.m):
                    k = [i for i, x in enumerate(p.m) if x == m]
                    F = [p.f[i] for i in k]
                    at = {i: n for n, i in enumerate(sorted({i for q in F for i in q}))}
                    by.setdefault(m, []).append(kit.Piece([p.v[i] for i in at], [tuple(at[i] for i in q) for q in F], m, [p.n[i] for i in k]))
            for m, ps in by.items():
                ob = kit.to_object("film.%s.%s.%s" % (name, node, m), ps)
                me = ob.data
                bpy.data.objects.remove(ob)
                me.materials.clear()
                out[(node, m[4:])] = me
        _made[name] = out
    return _made[name]


def give(ob, me):
    """Swap the mesh, keep the object's own material."""
    mats = [s.material for s in ob.material_slots]
    key = "%s|%s" % (me.name, mats[0].name if mats else "")
    new = bpy.data.meshes.get(key[:60])
    if new is None:
        new = me.copy()
        new.name = key[:60]
        new.materials.append(mats[0] if mats else None)
    ob.data = new


def node_of(ob):
    """(near | far | wheel, the car's own group), from the names the game gave the parents (car.near, car.near/Group_33/...)."""
    up = ob.parent
    if up is None or not up.name.startswith(("car.near", "car.far")):
        return None, None
    kind = "far" if up.name.startswith("car.far") else "wheel" if "/" in up.name else "near"
    while up and "/" in up.name:
        up = up.parent
    return kind, up


def plate_of(ob):
    """Which of the four numbers a car wears, told by the corner count of its light lettering."""
    if not _plates:
        for i, t in enumerate(build.plates((0, 0, 0), (0, 0, 0))[1]):
            _plates[len({(k, *(round(c * 7000) for c in v)) for k, p in enumerate(t) for v in p.v})] = "plate_%d" % i
    return _plates.get(len(ob.data.vertices), "near")


def refine(scene, reach=11.0):
    cam = scene.camera
    cars = {}
    for ob in scene.objects:
        hit = ob.type == "MESH" and re.match(r"car\.(\w+)\.([A-Za-z]+)", ob.name)
        if hit and hit.group(1) in MODEL:
            node, root = node_of(ob)
            if node in ("near", "wheel"):
                cars.setdefault(root.name, (root, hit.group(1), []))[2].append((ob, node, hit.group(2)))
    if not cars or cam is None:
        return 0
    now, close = scene.frame_current, set()
    a, b = scene.frame_start, scene.frame_end
    for f in sorted({a, b, now, *(a + (b - a) * i // 6 for i in range(1, 6))}):
        scene.frame_set(f)
        dg = bpy.context.evaluated_depsgraph_get()
        eye = cam.evaluated_get(dg).matrix_world
        for k, (root, _, _) in cars.items():
            m = root.evaluated_get(dg).matrix_world
            d = m.translation - eye.translation
            if m.to_scale().length > 0.1 and d.length < reach and d.dot(eye.to_quaternion() @ Vector((0, 0, -1))) > -3:
                close.add(k)
    scene.frame_set(now)
    for k in close:
        _, vname, parts = cars[k]
        full = model(MODEL[vname])
        for ob, node, part in parts:
            if part == "text":
                node = plate_of(ob)
            me = full.get((node, part))
            if me is not None:
                give(ob, me)
    return len(close)

