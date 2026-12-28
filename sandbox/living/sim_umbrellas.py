"""Umbrella canopies from a cloth simulation. Cloth is stitched to eight ribs, hangs under gravity and is frozen.

    sim_umbrellas.swap()              in blender_living.py: simulates VARIANTS umbrellas (different rib lengths, sag and
                                      tilt) and puts one on every exported canopy and frame. Instances keep their colour
                                      and their walking motion, only the mesh changes.
    python sim_umbrellas.py --browser writes src/living/actors/umbrella-shape.js, the light shape of the walk view (and
                                      of the export): the same cloth on straight ribs, few vertices.

Everything is seeded; nothing is cached on disk. Local axes are Blender's (z up, the fist at the origin)."""
import math
import os
import random
import re
import sys
import time

import bpy  # first: under the bpy module it brings bmesh and mathutils with it
import bmesh
from mathutils import Matrix, Vector

# the frame of people.js umbrellaGeometry()
R, APEX, DOME, RIBS = 0.55, 0.80, 0.215, 8
VARIANTS, SEED, FRAMES = 10, 1964, 36
PIVOT = Vector((0.0, 0.0, APEX - 0.02))  # the canopy tilts just under the crown, so the fist stays put
FOOT, TIP = -0.07, APEX + 0.012  # the shaft, from below the fist into the ferrule


def rib_point(v, k, u):
    """Rib k of variant v at u = 0 (crown) .. 1 (tip), before the tilt."""
    a = k / RIBS * 2 * math.pi + v["turn"][k]
    rr, (ox, oy) = R * v["length"][k] * u, v["crown"]
    return Vector((ox * (1 - u) + rr * math.sin(a), oy * (1 - u) - rr * math.cos(a),
                   APEX - DOME * v["drop"][k] * (0.72 * u * u + 0.28 * u ** 4)))


def straight():
    return dict(length=[1.0] * RIBS, drop=[1.0] * RIBS, turn=[0.0] * RIBS, crown=(0.0, 0.0), slack=[0.03] * RIBS, hem=[0.02] * RIBS,
                seam=[0.0] * RIBS, tilt=Matrix.Identity(3))


def variants():
    rng = random.Random(SEED)
    out = []
    for i in range(VARIANTS):
        v = straight()
        v["length"] = [rng.uniform(0.95, 1.04) for _ in range(RIBS)]
        v["drop"] = [rng.uniform(0.82, 1.14) for _ in range(RIBS)]
        for k in rng.sample(range(RIBS), rng.choice((0, 1, 1, 2))):  # a tired rib: shorter and hanging
            v["length"][k] *= 0.97
            v["drop"][k] *= 1.2
        v["turn"] = [math.radians(rng.uniform(-3.5, 3.5)) for _ in range(RIBS)]
        a, d = rng.uniform(0, 2 * math.pi), rng.uniform(0.02, 0.06)
        v["crown"] = (d * math.cos(a), d * math.sin(a))
        v["slack"] = [rng.uniform(0.012, 0.06) for _ in range(RIBS)]
        v["hem"] = [rng.uniform(0.0, 0.014) for _ in range(RIBS)]  # nearly straight from tip to tip
        v["seam"] = [rng.choice((0.75, 0.82, 0.9, 0.95, 1.0)) for _ in range(RIBS)]
        lean = (i * 0.381966 + rng.uniform(-0.05, 0.05)) * 2 * math.pi  # spread round the circle
        to = Vector((math.cos(lean), math.sin(lean), 0.0))  # the side that hangs lower
        deg = rng.uniform(10, 25)
        if to.y > 0.3:  # +y is where the head is
            deg = 10 + (deg - 10) * 0.3
        v["tilt"] = Matrix.Rotation(math.radians(deg), 3, Vector((0, 0, 1)).cross(to))
        out.append(v)
    return out


def tilted(v, p):
    return v["tilt"] @ (p - PIVOT) + PIVOT


def leaning(v, p):
    """A point on or round the shaft, moved with it: the foot stays, the tip goes to the ferrule on the tilted crown."""
    tip = Vector((0.0, 0.0, TIP))
    shift = tilted(v, tip + Vector((*v["crown"], 0.0))) - tip
    return p + shift * min(1.0, max(0.0, (p.z - FOOT) / (TIP - FOOT)))


def cloth_grid(v, sub, rings):
    """The cloth as cut: flat from rib to rib. Returns verts, faces, the rib vertices and each vertex's (column, ring)."""
    verts, at, pins, faces = [rib_point(v, 0, 0.0)], [(0, 0)], [0], []
    m = RIBS * sub
    for i in range(1, rings + 1):
        u = i / rings
        for j in range(m):
            k, f = divmod(j, sub)
            if f == 0:
                pins.append(len(verts))
            p = rib_point(v, k, u).lerp(rib_point(v, (k + 1) % RIBS, u), f / sub)
            cut = v["hem"][k] * math.sin(math.pi * f / sub) ** 0.8 * u ** 4  # the hem runs in a curve from tip to tip
            p.x, p.y = p.x * (1 - cut), p.y * (1 - cut)
            verts.append(p)
            at.append((j, i))
    ring = lambda i, j: 1 + (i - 1) * m + j % m  # noqa: E731
    faces += [(0, ring(1, j), ring(1, j + 1)) for j in range(m)]
    for i in range(1, rings):
        for j in range(m):
            a, b, c, d = ring(i, j), ring(i, j + 1), ring(i + 1, j), ring(i + 1, j + 1)
            faces += [(a, c, d), (a, d, b)] if (i + j) % 2 else [(a, c, b), (b, c, d)]
    return verts, faces, pins, at


def simulate(shapes, sub, rings):
    """Hang the cloth of every shape at once in a scene of its own; returns (verts, faces, at) per shape, tilted."""
    was = bpy.context.scene
    scene = bpy.data.scenes.new("umbrella_sim")
    scene.render.fps, scene.frame_start, scene.frame_end = 24, 1, FRAMES
    jobs = []
    for n, v in enumerate(shapes):
        verts, faces, pins, at = cloth_grid(v, sub, rings)
        me = bpy.data.meshes.new("umbrella_sim%d" % n)
        me.from_pydata([tuple(p) for p in verts], [], faces)
        ob = bpy.data.objects.new(me.name, me)
        ob.location.x = 3.0 * n
        scene.collection.objects.link(ob)
        pin = ob.vertex_groups.new(name="pin")
        pin.add(pins, 1.0, "REPLACE")
        slack = ob.vertex_groups.new(name="slack")  # how much longer the cloth is than the gap, panel by panel
        top = max(v["slack"])
        for i, (j, ring) in enumerate(at):
            slack.add([i], v["slack"][(j // sub) % RIBS] / top, "REPLACE")
        mod = ob.modifiers.new("cloth", "CLOTH")
        s = mod.settings
        s.quality, s.mass, s.air_damping = 6, 0.25, 3.0
        s.tension_stiffness = s.compression_stiffness = 8.0
        s.shear_stiffness, s.bending_stiffness = 2.0, 0.03
        s.vertex_group_mass, s.pin_stiffness = "pin", 1.0
        s.vertex_group_shrink, s.shrink_min, s.shrink_max = "slack", 0.0, -top  # negative: the cloth grows
        mod.collision_settings.use_collision = False
        mod.collision_settings.use_self_collision = False
        mod.point_cache.frame_start, mod.point_cache.frame_end = 1, FRAMES
        jobs.append((v, ob, faces, at))
    for f in range(1, FRAMES + 1):
        scene.frame_set(f)
    out = []
    with bpy.context.temp_override(scene=scene, view_layer=scene.view_layers[0]):
        graph = bpy.context.evaluated_depsgraph_get()
        for v, ob, faces, at in jobs:
            out.append(([tilted(v, p.co.copy()) for p in ob.evaluated_get(graph).data.vertices], faces, at))
    for _, ob, _, _ in jobs:
        me = ob.data
        bpy.data.objects.remove(ob)
        bpy.data.meshes.remove(me)
    bpy.data.scenes.remove(scene)
    if bpy.context.scene != was:
        bpy.context.window.scene = was
    return out


def canopy_mesh(name, v, shape, sub):
    """A frozen canopy: smooth inside a panel, creased on the ribs, with the seam strength as an attribute."""
    verts, faces, at = shape
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in verts], [], faces)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    rib = [j % sub == 0 for j, _ in at]
    for e in me.edges:
        a, b = e.vertices
        if rib[a] and rib[b] and at[a][0] == at[b][0]:
            e.use_edge_sharp = True
    seam = me.attributes.new("seam", "FLOAT", "POINT")
    rings = max(i for _, i in at)
    for n, (j, i) in enumerate(at):
        k, u = j // sub, i / rings
        if rib[n] and i:
            seam.data[n].value = v["seam"][k % RIBS] * min(1.0, 2.2 * u * (1.35 - u))
    me.update()
    return me


def bent_frame(source, v):
    """The exported frame (straight ribs) bent to variant v: ribs, stretchers and ferrule follow, and the shaft leans
    from the fist to the crown (upright, it would come out through the cloth beside a crown that is off centre).
    The strips sewn on top of the cloth are dropped."""
    me = source.copy()
    bm = bmesh.new()
    bm.from_mesh(me)
    zero = straight()
    seen, drop = set(), []
    for start in bm.verts:
        if start in seen:
            continue
        part, todo = [], [start]
        seen.add(start)
        while todo:
            x = todo.pop()
            part.append(x)
            for e in x.link_edges:
                y = e.other_vert(x)
                if y not in seen:
                    seen.add(y)
                    todo.append(y)
        rad = [math.hypot(x.co.x, x.co.y) for x in part]
        far, low = max(rad), min(x.co.z for x in part)
        mid = sum((x.co for x in part), Vector()) / len(part)
        k = int(round(math.atan2(mid.x, -mid.y) / (2 * math.pi) * RIBS)) % RIBS
        if far > 0.45:  # a rib, or a seam strip lying over one
            if max(x.co.z - rib_point(zero, k, min(r / R, 1.0)).z for x, r in zip(part, rad)) > 0.0012:
                drop += part
                continue
            for x, r in zip(part, rad):
                u = min(r / R, 0.985)  # the tips end inside the hem, no spikes
                x.co = tilted(v, rib_point(v, k, u) + (x.co - rib_point(zero, k, u)))
        elif far > 0.15 and low > 0.3:  # a stretcher, from the runner to the middle of a rib
            move = tilted(v, rib_point(v, k, 0.47)) - rib_point(zero, k, 0.47)
            for x, r in zip(part, rad):
                x.co = leaning(v, x.co).lerp(x.co + move, min(1.0, max(0.0, (r - 0.009) / (R * 0.47 - 0.009))))
        elif low > APEX - 0.01:  # the ferrule
            for x in part:
                x.co = tilted(v, x.co + Vector((*v["crown"], 0.0)))
        else:  # the shaft, its runner and the handle
            for x in part:
                x.co = leaning(v, x.co)
    bmesh.ops.delete(bm, geom=drop, context="VERTS")
    bm.to_mesh(me)
    bm.free()
    return me


def swap(sub=8, rings=12):
    """Put simulated canopies (and matching frames) on the exported umbrellas. Person i takes the same one in every shot."""
    t = time.time()
    tops, sticks = {}, {}
    for ob in bpy.data.objects:
        m = re.match(r"ped_umbrella(_frame)?_i(\d+)$", ob.name)
        if m and ob.type == "MESH":
            (sticks if m.group(1) else tops)[int(m.group(2))] = ob
    if not tops:
        return None
    vs = variants()
    shapes = simulate(vs, sub, rings)
    canopies, frames = {}, {}
    for i, ob in sorted(tops.items()):
        n = (i * 7 + 3) % VARIANTS  # neighbours differ
        mat = ob.material_slots[0].material
        me = canopies.get((n, mat.name))
        if me is None:
            me = canopies[n, mat.name] = canopy_mesh("umbrella%d.%s" % (n, mat.name), vs[n], shapes[n], sub)
            me.materials.append(mat)
        ob.data = me
        ob.material_slots[0].link = "DATA"
        stick = sticks.get(i)
        if stick:
            if n not in frames:
                frames[n] = bent_frame(stick.data, vs[n])
            stick.data = frames[n]
    return dict(variants=VARIANTS, umbrellas=len(tops), verts=len(shapes[0][0]), seconds=round(time.time() - t, 1))


def browser_shape(path, sub=6, rings=8):
    """The light shape for the walk view, in three.js axes (y up)."""
    v = straight()
    verts, faces, _ = simulate([v], sub, rings)[0]
    pos = [round(c, 4) + 0.0 for p in verts for c in (p.x, p.z, -p.y)]
    idx = [i for f in faces for i in f]
    with open(path, "w") as out:
        out.write("// Written by sandbox/living/sim_umbrellas.py --browser: cloth simulated on eight straight ribs. Do not edit.\n")
        out.write("export default {\n  r: %s,\n  position: [%s],\n  index: [%s],\n};\n"
                  % (R, ",".join("%g" % x for x in pos), ",".join(map(str, idx))))
    return len(verts)


if __name__ == "__main__" and "--browser" in sys.argv:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    here = os.path.dirname(os.path.abspath(__file__))
    target = os.path.join(here, "..", "..", "src", "living", "actors", "umbrella-shape.js")
    print("wrote %d vertices to %s" % (browser_shape(target), os.path.normpath(target)))
