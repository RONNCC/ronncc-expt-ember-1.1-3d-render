"""Real light for the living street: lamps, shop fronts, signs, signals and headlamps become Blender lights with soft shadows.

Runs last (look.py). Every glowing thing the camera's path can see is matched by name in the table below, cut into sources
(one per globe, sign or stretch of shop front), ranked by the light it throws on what the camera sees, and the strongest
`cap` get a light. The page's flat hemisphere light stays as sky light, but darker, bluer and with ambient occlusion.

A shot where nothing matches, or whose picture gets no light from the street (harbour, map), is left exactly as it was.
Per shot: "streetLights": false, or an object that overrides RIG, in sandbox/blender/shots/<shot>.json.

To add a source after a rebuild, give its material a clear name and add a row. First matching row wins.
"""
import fnmatch
import math

import bpy
import numpy as np
from mathutils import Matrix, Vector

import look_surfaces

SODIUM, TUNGSTEN = (1.0, 0.52, 0.19), (1.0, 0.60, 0.28)  # about 2300 K and 2900 K
# pattern (material name, any case)            kind       reach  power  colour      notes
#   globe  hanging lamp: a wide soft spot, power in watts (a bulb under 10 cm gets 8 % of it)
#   panel  lit shop front: area light facing the street
#   sign   box, blade or neon sign: glow all round                   lens   traffic signal: small coloured glow
#   front  lit shop, board (light box) or hanging sign from the street-front kit, which lists them itself ("glows", facades.js)
#   none   glows to the eye only (its light is too weak, or comes from another row)
#   reach = metres of glowing surface joined into one light; colour None = the material's own (texture included)
SOURCES = [
    ("*lamphead*",                              "globe",   0.6,  110.0, SODIUM),
    ("*streetlamp*",                            "globe",   0.6,  110.0, SODIUM),
    ("*lamp.globe*",                            "globe",   0.6,  110.0, SODIUM),
    ("*awning*lamp*",                           "globe",   0.6,   30.0, TUNGSTEN),
    ("shopwarm*",                               "panel",   4.0,    3.0, None),
    ("shopglow*",                               "panel",   4.0,    3.0, None),
    ("shopcool*",                               "panel",   4.0,    5.0, None),
    ("shopdim*",                                "panel",   4.0,    5.0, None),
    ("wkwindow*",                               "panel",   4.0,   12.0, TUNGSTEN),
    ("shop*light*",                             "panel",   4.0,    3.0, None),
    ("shop*interior*",                          "panel",   4.0,    3.0, None),
    ("blade*",                                  "sign",    9.0,    9.0, None),
    ("neonstreet.sign*",                        "sign",    9.0,    9.0, None),
    ("neon*",                                   "sign",    9.0,    9.0, None),
    ("hang.*",                                  "sign",    9.0,    6.0, None),
    ("wksign*",                                 "sign",    9.0,    6.0, None),
    ("wkvert*",                                 "sign",    9.0,    6.0, None),
    ("signal.*",                                "lens",    0.4,    5.0, None),
    ("win*lit*",                                "none",    0.0,    0.0, None),
    ("windim*",                                 "none",    0.0,    0.0, None),
]
# Vehicles: any empty with one of these names; nose along local +x. Lamps are found by material name, else by its size.
VEHICLES = ("traffic.car*", "traffic.taxi*", "traffic.van*", "traffic.bus*", "traffic.minibus*")
TRAMS = ("traffic.tram*",)
HEADLAMPS, TAILLAMPS = ("*headlamp*", "*headlight*", "*headlens*"), ("*taillamp*", "*taillight*", "*brake*")
# Stand-ins for light that the live view paints on the ground; real light and shadow replace them.
FAKES = ("lamp.pool*", "lamp.halo*", "ped_shadow*", "*headlight.pool*", "*headlamp.pool*", "*blobshadow*",
         "puddle_*")  # hard-edged sheets: look_surfaces.py lets water stand in the ground itself
# Cloth, paint and skin that glow a little so that they are not black under the page's lights.
FLOORS = ("ped_*", "colormap*", "veh*paint*", "veh*body*")

RIG = {
    "cap": 40, "cars": 7, "gain": 1.6, "headlamp": 220.0, "tail": 7.0,
    "sky": 0.8, "skyTint": [0.55, 1.0, 1.25], "occlusion": 1.6, "occlusionDistance": 2.2, "occlusionSamples": 3,
    "moon": 0.35, "clamp": 1.5, "share": 0.95, "soft": 0.75, "shine": 0.15, "minimum": 0.004, "needed": 0.3,
    # shop fronts, light boxes and hanging signs: watts each (before gain); how many get a real lamp with shadows (the
    # others only the noise-free share). "high": the sky light left above the street (its tint from 4 m up to 14 m)
    "front": 20.0, "board": 8.0, "blade": 9.0, "spill": 0.6, "hardFronts": 9, "high": [0.20, 0.33, 0.52],
    "globe": 1.5, "halo": 0.45, "haloR": [1.6, 0.07],  # glow of a lamp globe itself; glow of the wet air round it (rain_fall.py)
    # street lamps against the rest: watts and colour of the globes; what the standing water mirrors of the lights near by
    # ("mirror": {"gain", "most" radiance, "pure": > 1 pushes the colour away from grey}); None leaves the page's own
    "globeWatts": 1.0, "globeTint": None, "headTint": [1.0, 0.78, 0.52], "mirror": None,
    # long soft streaks of the signs and shops in the wet ground: {"count", "gain", "rough", "long", "torn", "pure"} and a
    # strength per kind (front, board, blade, sign, lens, head, tail, taxi); "grey" and "tame" take purity and strength off the
    # saturated ones, "blade_w" half width of a neon blade, "across" roughness across the view beside along it, "ripple" and
    # "dry" break the sides and the length, "people"/"cars" how many stand in the way of it, "block" how much they take.
    # None: only what the page mirrors
    "streaks": None,
    # wet air round the signs: how much of their light it sends to the eye; what the lacquer of the cars mirrors of them
    "signMist": 0.0, "carMirror": 0.0,
    "real": True,  # False: only the noise-free share ("soft"), for a shot lit by its own few "warmLamps"
}


def match(name, patterns):
    name = name.lower()
    return any(fnmatch.fnmatchcase(name, p) for p in patterns)


def principled(mat):
    return next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None) if mat and mat.use_nodes else None


def glow(mat):
    """Mean emitted colour (linear, strength included) of a lit material, from its emission texture when it has one."""
    p = principled(mat)
    if p is None:
        return None
    sock, k = p.inputs["Emission Color"], p.inputs["Emission Strength"].default_value
    if not sock.is_linked:
        return np.array(sock.default_value[:3]) * k
    todo, seen = [sock.links[0].from_node], set()
    while todo:
        n = todo.pop()
        if n.name in seen:
            continue
        seen.add(n.name)
        if n.type == "TEX_IMAGE" and n.image and n.image.size[0]:
            im = n.image
            px = np.empty(len(im.pixels), dtype=np.float32)
            im.pixels.foreach_get(px)
            rgb = px.reshape(-1, im.channels)[:, :3]
            if im.colorspace_settings.name == "sRGB":
                rgb = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
            return rgb.mean(axis=0) * k
        todo += [lk.from_node for s in n.inputs for lk in s.links]
    return np.array([k, k, k]) * 0.4


def strength_track(mat, frames):
    """Emission strength per frame when it is animated (signals, brake lamps), relative to the strongest."""
    ad = mat.node_tree.animation_data
    p = principled(mat)
    path = 'nodes["%s"].inputs[%d].default_value' % (p.name, list(p.inputs).index(p.inputs["Emission Strength"]))
    fc = next((c for c in ad.action.fcurves if c.data_path == path), None) if ad and ad.action else None
    return [fc.evaluate(f) for f in frames] if fc else None


def faces(ob, slot):
    """World centres, normals and areas of the faces that use one material slot."""
    me, mw = ob.data, ob.matrix_world
    n = len(me.polygons)
    if not n:
        return None
    c, nn, a, mi = np.empty(n * 3), np.empty(n * 3), np.empty(n), np.empty(n, dtype=np.int32)
    me.polygons.foreach_get("center", c)
    me.polygons.foreach_get("normal", nn)
    me.polygons.foreach_get("area", a)
    me.polygons.foreach_get("material_index", mi)
    keep = mi == slot
    if not keep.any():
        return None
    m, r = np.array(mw), np.array(mw.to_3x3())
    c = c.reshape(-1, 3)[keep] @ m[:3, :3].T + m[:3, 3]
    nn = nn.reshape(-1, 3)[keep] @ r.T
    nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9)
    return c, nn, a[keep] * abs(np.linalg.det(m[:3, :3])) ** (2 / 3)


def groups(points, reach):
    """Greedy clusters: index arrays of points within `reach` of the first one left over."""
    left = np.arange(len(points))
    while len(left):
        near = np.linalg.norm(points[left] - points[left[0]], axis=1) < reach
        near |= np.linalg.norm(points[left] - points[left][near].mean(axis=0), axis=1) < reach * 0.8
        yield left[near]
        left = left[~near]


def sources(scene):
    out = []
    for ob in scene.objects:
        if ob.type != "MESH" or ob.hide_render:
            continue
        for i, slot in enumerate(ob.material_slots):
            mat = slot.material
            row = mat and next((r for r in SOURCES if fnmatch.fnmatchcase(mat.name.lower(), r[0])), None)
            if not row or row[1] == "none":
                continue
            colour = glow(mat)
            got = faces(ob, i) if colour is not None and colour.max() > 0.01 else None
            if got is None:
                continue
            c, n, a = got
            _, kind, reach, power, tint = row
            if tint:
                colour = np.array(tint) * (1.0 if kind == "globe" else colour.max())
            base = {"kind": kind, "colour": colour, "power": power, "mat": mat, "name": mat.name}
            if kind != "panel":
                for g in groups(c, reach):
                    w = a[g] / a[g].sum()
                    out.append({**base, "at": (c[g] * w[:, None]).sum(axis=0), "area": a[g].sum() / 2,
                                "size": np.ptp(c[g], axis=0), "normal": None})
                continue
            for k in range(4):  # shop fronts face along x or y
                d = np.array([(1, 0, 0), (0, 1, 0), (-1, 0, 0), (0, -1, 0)][k], float)
                f = np.nonzero(n @ d > 0.9)[0]
                for g in groups(c[f], reach) if len(f) else ():
                    g = f[g]
                    if a[g].sum() < 0.3:
                        continue
                    w = a[g] / a[g].sum()
                    out.append({**base, "at": (c[g] * w[:, None]).sum(axis=0), "area": a[g].sum(), "size": np.ptp(c[g], axis=0) + 0.5, "normal": d})
    return out


def fronts(scene, rig):
    """What the street-front kit says is lit: x, y, z, normal x, z, width, height, r, g, b, kind (three.js axes)."""
    out, seen = [], set()
    for ob in scene.objects:
        g = ob.get("glows")
        if g is None:
            continue
        for x, y, z, nx, nz, w, h, r, gr, b, kind in np.array(g, float).reshape(-1, 11):
            key = (round(x, 1), round(y, 1), round(z, 1), kind)
            if key in seen:
                continue
            seen.add(key)
            kind = ("front", "board", "blade")[int(kind)]
            # what shines on the street is purer than the lit picture itself: push the colour away from grey
            col = np.array([r, gr, b]) / max(r, gr, b, 1e-6)
            col = np.clip(col ** (1.15 if kind == "front" else 1.4), 0.02, 1)
            n = np.array([nx, -nz, 0.0])
            at = np.array([x, -z, y]) + n * (0.12 if kind == "front" else 0.0)
            out.append({"kind": kind, "tint": tuple(float(v) for v in col), "at": at, "normal": None if kind == "blade" else n,
                        "size": np.array([w * abs(nz) + 0.05, w * abs(nx) + 0.05, h]), "wide": w, "watts": rig["gain"] * rig[kind] * (w / 2.8 if kind != "blade" else 1.0),
                        "mat": None, "name": "fk." + kind, "area": w * h})
    return out


class Eye:
    """What the camera sees over the shot: hit points of a coarse grid of rays."""

    def __init__(self, scene, frames, nx=16, ny=9):
        self.scene, self.points, self.normals, self.at = scene, [], [], []
        self.see = {}  # material name -> can be seen through
        self.own = 0  # hits on things that carry their own light set-up (the map on its table)
        cam = scene.camera
        for f in frames:
            scene.frame_set(f)
            self.dg = bpy.context.evaluated_depsgraph_get()
            mw = cam.matrix_world
            o, fr = mw.translation.copy(), cam.data.view_frame(scene=scene)
            self.at.append(o)
            tr, br, bl, tl = fr
            for i in range(nx):
                for j in range(ny):
                    u, v = (i + 0.5) / nx, (j + 0.5) / ny
                    d = (mw.to_3x3() @ (tl.lerp(tr, u).lerp(bl.lerp(br, u), v))).normalized()
                    hit = self.cast(o, d, 70.0)
                    if hit:
                        self.own += hit[2].startswith("childMap")
                        self.points.append(hit[0])
                        self.normals.append(hit[1] if hit[1].dot(d) < 0 else -hit[1])
        self.n = len(frames) * nx * ny

    def cast(self, o, d, far):
        """First solid hit; rain and the like let light through."""
        for _ in range(6):
            ok, p, n, face, ob, _ = self.scene.ray_cast(self.dg, o, d, distance=far)
            if not ok:
                return None
            if not self.clear(ob, face):
                return p, n, ob.name
            far -= (p - o).length + 0.02
            o = p + d * 0.02
            if far <= 0:
                return None
        return None

    def clear(self, ob, face):
        """Window panes, rain, glows and painted pools: the eye and the light go through."""
        me = ob.data
        i = me.polygons[face].material_index if ob.type == "MESH" and face < len(me.polygons) else 0
        mat = ob.material_slots[i].material if i < len(ob.material_slots) else None
        if mat and mat.name not in self.see:
            p = principled(mat)
            self.see[mat.name] = p is None or (not p.inputs["Alpha"].is_linked and p.inputs["Alpha"].default_value < 0.7)
        return bool(mat) and self.see[mat.name]

    def arriving(self, s):
        P, N = self.P, self.N
        at = s["at"] + (s["normal"] * 0.4 if s["normal"] is not None else np.zeros(3))
        L = at - P
        d2 = np.maximum((L * L).sum(axis=1), 1.0)
        k = np.maximum((L * N).sum(axis=1) / np.sqrt(d2), 0.0)
        if s["normal"] is not None:
            k = k * np.maximum(-(L @ s["normal"]) / np.sqrt(d2), 0.0)
        return at, k / d2 * s["watts"] * float(np.dot(s["tint"], (0.3, 0.6, 0.1)))

    def reach(self, s):
        """Light that a source would give to what is seen if nothing stood between: mean and strongest."""
        e = self.arriving(s)[1]
        return float(e.mean()) * 10, float(e.max())

    def rank(self, s):
        """Light that a source gives to what is seen (mean over the points), 0 when it is walled off from all of it."""
        P, N = self.P, self.N
        at, e = self.arriving(s)
        best = np.argsort(-e)[:5]
        if e[best[0]] <= 0:
            return 0.0
        seen = 0
        for i in best:
            v = Vector(at) - Vector(P[i])
            hit = self.cast(Vector(P[i]) + Vector(N[i]) * 0.05, v.normalized(), v.length - 0.3)
            seen += hit is None
        return float(e.mean()) * seen / len(best) * 10


def add_light(scene, name, kind, watts, tint, matrix, parent=None, **props):
    data = bpy.data.lights.new(name, kind)
    data.energy, data.color = watts, tint
    for k, v in props.items():
        setattr(data, k, v)
    ob = bpy.data.objects.new(name, data)
    scene.collection.objects.link(ob)
    if parent:
        ob.parent = parent
    ob.matrix_local = matrix
    ob.visible_camera = False
    return ob


def facing(at, direction, up=Vector((0, 0, 1))):
    """Matrix of a light at `at` that shines along `direction`."""
    q = Vector(direction).to_track_quat("-Z", "Y" if abs(Vector(direction).normalized().dot(up)) < 0.99 else "X")
    return Matrix.Translation(Vector(at)) @ q.to_matrix().to_4x4()


def split(colour):
    m = max(float(colour.max()), 1e-6)
    return m, tuple(float(v) / m for v in colour)


def lamp_boxes(root, patterns):
    """Centres (in the vehicle's own space) of the child meshes that carry a lamp material."""
    inv, out = root.matrix_world.inverted(), []
    for ob in root.children_recursive:
        if ob.type != "MESH":
            continue
        for i, s in enumerate(ob.material_slots):
            if s.material and match(s.material.name, patterns):
                got = faces(ob, i)
                if got is None:
                    continue
                m = np.array(inv @ Matrix.Identity(4))
                c = got[0] @ m[:3, :3].T + m[:3, 3]
                out += [c[g].mean(axis=0) for g in groups(c, 0.45)]
    return out


def vehicle_box(root):
    inv, pts = root.matrix_world.inverted(), []
    for ob in root.children_recursive:
        if ob.type == "MESH" and not ob.hide_render and max(ob.dimensions) > 1.0:
            m = inv @ ob.matrix_world
            c = [m @ Vector(v) for v in ob.bound_box]
            if max(v.z for v in c) - min(v.z for v in c) > 0.3:  # skip light pools and shadows on the road
                pts += c
    if not pts:
        return None
    a = np.array(pts)
    return a.min(axis=0), a.max(axis=0)


def vehicles(scene, eye, rig):
    """Two headlamp beams and a red tail glow per vehicle, riding on its node, for the ones nearest to the picture."""
    roots = [o for o in scene.objects if match(o.name, VEHICLES) and "/" not in o.name and o.children]
    near = []
    for r in roots:
        d = np.linalg.norm(eye.P - np.array(r.matrix_world.translation), axis=1)
        if d.min() < 14:
            near.append((float(np.sort(d)[:20].mean()), r.name, r))
    made = 0
    for _, _, r in sorted(near)[:rig["cars"]]:
        box = vehicle_box(r)
        if box is None:
            continue
        lo, hi = box
        w = hi[1] - lo[1]
        heads = [p for p in lamp_boxes(r, HEADLAMPS) if p[0] > 0]
        if len(heads) < 2:
            heads = [np.array((hi[0], s * w * 0.34, lo[2] + 0.68)) for s in (-1, 1)]
        heads = sorted(heads, key=lambda p: p[1])
        for p in (heads[0], heads[-1]):
            q = Vector((max(p[0], hi[0]) + 0.06, p[1], p[2]))
            add_light(scene, "light.head", "SPOT", rig["headlamp"] * rig["gain"], rig["headTint"], facing(q, (1, 0, -0.11)), r,
                      spot_size=math.radians(62), spot_blend=0.85, shadow_soft_size=0.07, specular_factor=rig["shine"])
        tails = [p for p in lamp_boxes(r, TAILLAMPS) if p[0] < 0]
        z = float(np.mean([p[2] for p in tails])) if tails else lo[2] + 0.75
        add_light(scene, "light.tail", "AREA", rig["tail"] * rig["gain"], (1.0, 0.05, 0.02), facing((lo[0] - 0.08, 0, z), (-1, 0, -0.25)), r,
                  shape="RECTANGLE", size=float(w * 0.8), size_y=0.12)
        made += 1
    return made


def sky_light(rig):
    """The page's hemisphere light: keep its up/down colours, but cooler, weaker and shut out of corners and undersides."""
    n = 0
    for g in bpy.data.node_groups:
        if not g.name.startswith("Ember3dHemi"):
            continue
        em = next((x for x in g.nodes if x.type == "EMISSION"), None)
        if em is None:
            continue
        ao = g.nodes.new("ShaderNodeAmbientOcclusion")
        ao.samples = rig["occlusionSamples"]
        ao.inputs["Distance"].default_value = rig["occlusionDistance"]
        pw, mul = g.nodes.new("ShaderNodeMath"), g.nodes.new("ShaderNodeMath")
        pw.operation, mul.operation = "POWER", "MULTIPLY"
        pw.inputs[1].default_value = rig["occlusion"]
        g.links.new(ao.outputs["AO"], pw.inputs[0])
        g.links.new(em.inputs["Strength"].links[0].from_socket, mul.inputs[0])
        g.links.new(pw.outputs[0], mul.inputs[1])
        g.links.new(mul.outputs[0], em.inputs["Strength"])
        tint = g.nodes.new("ShaderNodeVectorMath")
        tint.operation = "MULTIPLY"
        g.links.new(em.inputs["Color"].links[0].from_socket, tint.inputs[0])
        # the street's own lamps no longer reach the upper floors: up there only the dark blue of the cloud is left
        pos, z, up, mix = (g.nodes.new(k) for k in ("ShaderNodeNewGeometry", "ShaderNodeSeparateXYZ", "ShaderNodeMapRange", "ShaderNodeMix"))
        g.links.new(pos.outputs["Position"], z.inputs[0])
        up.interpolation_type = "SMOOTHSTEP"
        up.inputs["From Min"].default_value, up.inputs["From Max"].default_value = 3.0, 13.0
        g.links.new(z.outputs["Z"], up.inputs["Value"])
        mix.data_type = "VECTOR"
        g.links.new(up.outputs["Result"], mix.inputs[0])
        mix.inputs[4].default_value = [c * rig["sky"] for c in rig["skyTint"]]
        mix.inputs[5].default_value = [c * rig["sky"] * h for c, h in zip(rig["skyTint"], rig["high"])]
        g.links.new(mix.outputs[1], tint.inputs[1])
        g.links.new(tint.outputs[0], em.inputs["Color"])
        n += 1
    return n


def light_grid(eye, lights, share, cell=0.55, floor=0.75, top=14.0, most=170):
    """The noise-free share of every standing light, summed once on a grid of points over the street: how bright a surface
    there is that faces east, west, north, south, up or down. As one picture (a tile per height, six rows for the six
    facings) it costs a material the same few lookups for ten lamps or for a hundred."""
    lo, hi = np.percentile(eye.P, 1, axis=0) - 3, np.percentile(eye.P, 99, axis=0) + 3
    n = [int(min(max((hi[i] - lo[i]) / cell, 4), most)) for i in (0, 1)] + [int(top / floor) + 1]
    size = np.array([(hi[0] - lo[0]) / (n[0] - 1), (hi[1] - lo[1]) / (n[1] - 1), floor])
    org = np.array([lo[0], lo[1], 0.05])
    ax = [(org[i] + size[i] * np.arange(n[i])).astype(np.float32) for i in range(3)]
    Z, Y, X = np.meshgrid(ax[2], ax[1], ax[0], indexing="ij")
    face = np.zeros((6, 3) + X.shape, np.float32)
    for s in lights:
        at = [float(v) for v in s["at"]]
        L = [at[0] - X, at[1] - Y, at[2] - Z]
        d2 = L[0] ** 2 + L[1] ** 2 + L[2] ** 2 + 1e-4
        d = np.sqrt(d2)
        soft = max(0.6, 0.35 * float(max(s["size"])))
        k = s.get("share", share) * s["watts"] / (4 * math.pi ** 2) / (d2 + soft * soft) / d
        if s["normal"] is not None:  # a flat panel shines forward: four times the light of a bare bulb, times the cosine
            nn = s["normal"]
            k = k * 4 * np.maximum(-(L[0] * nn[0] + L[1] * nn[1] + L[2] * nn[2]) / d, 0)
        if s["kind"] in ("front", "board"):  # the lintel and the awning keep it off the floors above
            k = k * np.clip(1.0 + 3.0 * L[2] / d + 3.5 * np.exp(-d2 / 1.7), 0, 1)
        elif s["kind"] == "globe":  # the shade does the same for a lamp
            k = k * np.clip(0.1 + 2.0 * L[2] / d, 0, 1)
        for i in range(3):
            up = np.maximum(L[i], 0) * k
            down = np.maximum(-L[i], 0) * k
            for c in range(3):
                face[2 * i, c] += up * s["tint"][c]
                face[2 * i + 1, c] += down * s["tint"][c]
    px = np.ones((6 * n[1], n[2] * n[0], 4), np.float32)
    for f in range(6):
        px[f * n[1]:(f + 1) * n[1], :, :3] = face[f].transpose(2, 1, 3, 0).reshape(n[1], n[2] * n[0], 3)
    im = bpy.data.images.new("light.grid", n[2] * n[0], 6 * n[1], float_buffer=True, is_data=True)
    im.pixels.foreach_set(px.ravel())
    im.update()
    im.pack()
    return im, org, size, n


def soft_part(eye, lights, share):
    """`share` of each standing light, worked out in the materials without shadows (as setup_scene does for three's point
    lights) and shut out of corners by the same occlusion: it stands for the light that wet walls and road pass on, and
    has no sampling noise, so a 4-sample frame stays readable. The lamps themselves keep the rest, with real shadows."""
    if not lights:
        return None
    im, org, size, n = light_grid(eye, lights, share)
    for g in bpy.data.node_groups:
        em = next((x for x in g.nodes if x.type == "EMISSION"), None) if g.name.startswith("Ember3dHemi") else None
        gin = next((x for x in g.nodes if x.type == "GROUP_INPUT"), None)
        if em is None or gin is None:
            continue

        def put(sock, v):
            g.links.new(v, sock) if hasattr(v, "is_output") else setattr(sock, "default_value", v)

        def vm(op, *args):
            x = g.nodes.new("ShaderNodeVectorMath")
            x.operation = op
            for i, v in enumerate(args):
                put(x.inputs["Scale"] if op == "SCALE" and i else x.inputs[i], v)
            return x.outputs[0]

        def m(op, *args):
            x = g.nodes.new("ShaderNodeMath")
            x.operation = op
            for i, v in enumerate(args):
                put(x.inputs[i], v)
            return x.outputs[0]

        def xyz(v):
            x = g.nodes.new("ShaderNodeSeparateXYZ")
            g.links.new(v, x.inputs[0])
            return x.outputs

        geo = g.nodes.new("ShaderNodeNewGeometry")
        P = xyz(vm("DIVIDE", vm("SUBTRACT", geo.outputs["Position"], tuple(map(float, org))), tuple(map(float, size))))
        N, N2 = xyz(geo.outputs["Normal"]), xyz(vm("MULTIPLY", geo.outputs["Normal"], geo.outputs["Normal"]))
        x, y, z = (m("MINIMUM", m("MAXIMUM", P[i], 0.0), n[i] - 1.001) for i in range(3))
        tile = m("FLOOR", z)
        part = m("SUBTRACT", z, tile)
        u0 = m("DIVIDE", m("ADD", m("MULTIPLY", tile, float(n[0])), m("ADD", x, 0.5)), float(n[0] * n[2]))
        u1 = m("ADD", u0, 1.0 / n[2])
        total = None
        for i in range(3):
            row = m("ADD", m("LESS_THAN", N[i], 0.0), 2.0 * i)
            v = m("DIVIDE", m("ADD", m("MULTIPLY", row, float(n[1])), m("ADD", y, 0.5)), float(6 * n[1]))
            for u, w in ((u0, m("SUBTRACT", 1.0, part)), (u1, part)):
                at = g.nodes.new("ShaderNodeCombineXYZ")
                g.links.new(u, at.inputs[0])
                g.links.new(v, at.inputs[1])
                t = g.nodes.new("ShaderNodeTexImage")
                t.image, t.interpolation, t.extension = im, "Linear", "EXTEND"
                g.links.new(at.outputs[0], t.inputs[0])
                one = vm("SCALE", t.outputs[0], m("MULTIPLY", w, N2[i]))
                total = one if total is None else vm("ADD", total, one)
        lit = vm("MULTIPLY", total, gin.outputs["Base Color"])
        g.links.new(vm("ADD", em.inputs["Color"].links[0].from_socket, lit), em.inputs["Color"])
    return [len(lights), *n]


def quiet_emitters():
    """The things that glow now have real lights: keep them bright to the eye and in the wet road, but out of the light
    sampling, where hundreds of small bright faces give speckle."""
    small = 0
    for mat in bpy.data.materials:
        mat.cycles.emission_sampling = "NONE"
    for ob in bpy.data.objects:
        if ob.type != "MESH":
            continue
        kinds = [next((r[1] for r in SOURCES if fnmatch.fnmatchcase(s.material.name.lower(), r[0])), None) for s in ob.material_slots if s.material]
        if any(kinds) or any(s.material and match(s.material.name, HEADLAMPS + TAILLAMPS) for s in ob.material_slots):
            ob.visible_diffuse = False
            if "globe" in kinds:  # a tiny bright ball: its lamp is mirrored instead, which is sampled properly
                ob.visible_shadow = ob.visible_glossy = False
            small += 1
    return small


def lamp_glow(cfg, rig):
    """A lamp globe is a small warm core, not a white disc, and the wet air round it glows faintly and in its colour."""
    n = 0
    for mat in bpy.data.materials:
        if not any(r[1] == "globe" and fnmatch.fnmatchcase(mat.name.lower(), r[0]) for r in SOURCES) or principled(mat) is None:
            continue
        p = principled(mat)
        for lk in list(p.inputs["Emission Color"].links):
            mat.node_tree.links.remove(lk)
        p.inputs["Emission Color"].default_value = (*(rig["globeTint"] or SODIUM), 1)
        p.inputs["Emission Strength"].default_value = rig["globe"]
        n += 1
    fall = (cfg.get("rain") or {}).get("fall")
    if fall:  # read again by rain_fall.py for every frame
        fall["halo"], fall["haloR"] = fall["halo"] * rig["halo"], rig["haloR"]
    mat = bpy.data.materials.get("rain.halo")
    for em in [x for x in mat.node_tree.nodes if x.type == "EMISSION"] if mat and mat.use_nodes else ():
        src = em.inputs["Color"].links[0].from_socket if em.inputs["Color"].is_linked else None
        if src:
            t = mat.node_tree.nodes.new("ShaderNodeVectorMath")
            t.operation, t.inputs[1].default_value = "MULTIPLY", (1.0, 0.74, 0.46)
            mat.node_tree.links.new(src, t.inputs[0])
            mat.node_tree.links.new(t.outputs[0], em.inputs["Color"])
    return n


def mirror_discs(cfg, rig):
    """The lamps and signs that wet_ground.py mirrors in standing water, kept inside what a night exposure holds: each one is
    drawn as a clean disc of its mean colour, and a pale one burns a white hole in the road. Read again when the water is made."""
    k, wet = rig["mirror"], (cfg.get("rain") or {}).get("wet") or {}
    if not k or not wet.get("discs"):
        return None
    d = np.array(wet["discs"], float).reshape(-1, 12)  # place, facing, size, light, half length along the ground
    c = d[:, 7:10]
    top = np.maximum(c.max(axis=1, keepdims=True), 1e-6)
    lamp = (np.abs(d[:, 1:2] - 5.05) < 0.3) & (c[:, :1] > c[:, 2:3] * 1.15) & (np.abs(d[:, :1]) < 200)
    hue = np.where(lamp, np.array(rig["globeTint"] or SODIUM), (c / top) ** k.get("pure", 1.0))
    d[:, 7:10] = hue * np.minimum(top * k.get("gain", 1.0), k.get("most", 1e9))
    wet["discs"] = [float(v) for v in d.ravel()]
    return int(lamp.sum())


STREAK_ON = {"asphalt": 1.0, "asphalt.patch": 1.1, "asphalt.tar": 1.1, "gutter": 0.8, "zebra": 0.8, "paint": 0.8, "paintYellow": 0.8,
             "sidewalk": 0.7, "plaza": 0.7, "tactile": 0.5, "castIron": 1.0}


def film_frames(cfg):
    """The frames this render will ask for; everything that moves is keyed on each of them."""
    return list(cfg.get("renderFrames") or range(cfg["frame0"], cfg["frame1"] + 1))


def lenses(scene, frames):
    """Signal lenses with their strength per frame, also those that are dark in the shot's middle frame."""
    out = []
    for ob in scene.objects:
        if ob.type != "MESH" or ob.hide_render:
            continue
        for i, slot in enumerate(ob.material_slots):
            mat = slot.material
            if not mat or not match(mat.name, ("signal.*",)) or principled(mat) is None:
                continue
            track = strength_track(mat, frames)
            c = principled(mat).inputs["Emission Color"]
            if track is None:  # it does not change in this shot
                track = [principled(mat).inputs["Emission Strength"].default_value] * len(frames)
            if max(track) <= 0 or c.is_linked:
                continue
            got = faces(ob, i)
            for g in groups(got[0], 0.4) if got else ():
                out.append({"kind": "lens", "at": got[0][g].mean(axis=0), "size": np.ptp(got[0][g], axis=0),
                            "colour": np.array(c.default_value[:3]), "track": [v / max(track) for v in track]})
    return out


def follow(scene, eye, frames):
    """Where the eye, the car lamps, the taxi signs, and the people and cars that stand in the way are, frame by frame."""
    lamps = [o for o in scene.objects if o.type == "LIGHT" and o.name.startswith(("light.tail", "light.head"))]
    cars = sorted({o.parent.name for o in lamps if o.parent})
    signs = []  # the lit box on a cab's roof, or the route board of a bus
    for c in cars:
        up = [p for p in lamp_boxes(bpy.data.objects[c], ("veh.sign*",)) if p[2] > 1.3]
        if up:
            signs.append((bpy.data.objects[c], np.mean(up, axis=0)))
    folk = [o for o in scene.objects if o.type == "MESH" and any(m and m.name.split(".")[0] == "people" for m in o.data.materials)]
    arm = {o: next((m.object for m in o.modifiers if m.type == "ARMATURE"), None) for o in folk}
    out = {"eye": [], "look": [], "lamps": [], "people": {}, "cars": {}}
    for n, f in enumerate(frames):
        scene.frame_set(f)
        dg = bpy.context.evaluated_depsgraph_get()
        mw = scene.camera.matrix_world
        O, L = np.array(mw.translation), np.array(mw.to_3x3() @ Vector((0, 0, -1)))
        out["eye"].append(O)
        out["look"].append(L)
        now = []
        for o in lamps:
            m = o.matrix_world
            now.append(("tail" if o.name.startswith("light.tail") else "head", np.array(m.translation), np.array(m.to_3x3() @ Vector((0, 0, -1)))))
        for r, at in signs:
            now.append(("taxi", np.array(r.matrix_world @ Vector(at)), None))
        out["lamps"].append(now)
        for o in folk:
            a = arm[o]
            e = (a or o).evaluated_get(dg)
            if abs(e.matrix_world.determinant()) < 1e-6 or abs(o.evaluated_get(dg).matrix_world.determinant()) < 1e-6:
                continue
            b = a and next((b for b in e.pose.bones if b.name.endswith(("_head", "_head_mesh"))), None)
            q = np.array(e.matrix_world @ b.head if b else e.matrix_world.translation + Vector((0, 0, 1.5)))
            out["people"].setdefault(o.name, {})[n] = q
        for c in cars:
            m = bpy.data.objects[c].matrix_world
            out["cars"].setdefault(c, {})[n] = (np.array(m.translation), np.array(m.to_3x3() @ Vector((1, 0, 0))))
    return out


def streak_sources(eye, rig, found, lit, lens_, moving):
    """What a wet street draws towards the eye: neon blades, light boxes, open shop fronts, signals, car lamps and taxi signs as
    upright luminous strips, the ones that show most in the ground this shot sees. Each has one entry per frame for its place
    and strength: {"kind", "at": [..], "z0", "z1", "w", "c", "n": [..] or None, "k": [..]}."""
    k, out, frames = rig["streaks"], [], len(moving["eye"])

    def put(kind, at, half, w, c, n=None, on=None):
        at = at if isinstance(at, list) else [at] * frames
        n = n if n is None or isinstance(n, list) else [n] * frames
        c = np.clip(np.array(c, float) / max(float(np.max(c)), 1e-6), 0, 1) ** k.get("pure", 1.5)
        grey = float(np.dot(c, (0.3, 0.6, 0.1)))
        pure = float(c.max() - c.min())  # a tube's red or green is never a pure primary by the time it has crossed wet air
        c = (c + (grey - c) * k.get("grey", 0.0) * pure) * (1 - k.get("tame", 0.0) * pure) * k.get(kind, 1.0)
        out.append({"kind": kind, "at": at, "half": half, "w": w, "c": c, "n": n, "k": on or [1.0] * frames})

    for s in lit:
        put(s["kind"], s["at"], float(s["size"][2]) / 2, float(s["wide"]) / 2 if s["kind"] != "blade" else k.get("blade_w", 0.35), s["tint"], s["normal"])
    for s in found:
        if s["kind"] == "sign":
            put("sign", s["at"], max(float(s["size"][2]) / 2, 0.1), min(max(float(np.hypot(*s["size"][:2])) / 2, 0.12), 0.8), s["colour"])
    for s in lens_:
        put("lens", s["at"], 0.1, 0.12, s["colour"], None, s["track"])
    for i, (kind, _, nose) in enumerate(moving["lamps"][0]):
        at = [f[i][1] for f in moving["lamps"]]
        way = None if nose is None else [f[i][2] for f in moving["lamps"]]
        put(kind, at, 0.12, {"tail": 0.7, "head": 0.16, "taxi": 0.22}[kind], {"tail": (1.0, 0.05, 0.02), "head": rig["headTint"], "taxi": (1.0, 0.62, 0.22)}[kind], way)
    ground = eye.P[(eye.N[:, 2] > 0.9) & (eye.P[:, 2] < 0.3)]
    if not len(ground):
        return []
    look_at = sorted({0, frames // 4, frames // 2, 3 * frames // 4, frames - 1})
    for s in out:
        s["score"] = 0.0
        for f in look_at:
            O, at, c = moving["eye"][f], s["at"][f], s["c"]
            z0, z1 = max(at[2] - s["half"], 0.1), at[2] + s["half"]
            a, b = (O - ground)[:, :2], (at - ground)[:, :2]
            da, db = np.linalg.norm(a, axis=1), np.linalg.norm(b, axis=1) + 0.3
            side = np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]) / (da * db)
            el = (O[2] - ground[:, 2]) / da
            seen = np.exp(-(np.maximum(side - s["w"] / db, 0) / (4 * k["rough"] * np.maximum(el, 0.08))) ** 2) * ((a * b).sum(axis=1) < 0)
            up = np.exp(-(np.maximum(np.maximum(z0 / db - el, el - z1 / db), 0) / (2 * k["rough"] * k["long"])) ** 2)
            facing_ = np.clip(-(b @ np.array(s["n"][f])[:2]) / db + 0.25, 0, 1) if s["n"] is not None else 1.0
            chroma = 0.25 + 1.5 * (c.max() - c.min()) / max(c.max(), 1e-6)
            s["score"] = max(s["score"], float((seen * up * facing_ * np.minimum(s["w"] / db * 6, 1)).mean()) * float(c.max()) * chroma * s["k"][f])
    out.sort(key=lambda x: -x["score"])
    return [s for s in out[:k["count"]] if s["score"] > 0]


def blockers(rig, moving):
    """People (and cars, as three posts each) that stand between the wet ground and the lights behind them:
    [name, height, thickness, [place per frame]], the ones nearest to the eye first. Out of the picture = far away."""
    k, frames = rig["streaks"], len(moving["eye"])
    away = np.array((0.0, 0.0, -500.0))

    def path(where, reach):
        out, best = [], 1e9
        for f in range(frames):
            q = where(f)
            if q is None:
                out.append(away)
                continue
            d = (q - moving["eye"][f])[:2]
            ahead = float(d @ moving["look"][f][:2]) / max(float(np.linalg.norm(moving["look"][f][:2])), 1e-6)
            side = abs(float(d[0] * moving["look"][f][1] - d[1] * moving["look"][f][0]))
            if 0.5 < ahead < reach and side < ahead * 0.75 + 1.0:
                best = min(best, ahead)
            out.append(np.array(q))
        return best, out

    folk, cars = [], []
    for name, at in moving["people"].items():
        best, p = path(lambda f, at=at: at.get(f), 18.0)
        if best < 1e8:
            folk.append((best, name, float(np.median([q[2] for q in at.values()])) + 0.12, 0.21, p))
    for name, at in moving["cars"].items():
        for off in (-1.35, 0.0, 1.35):
            best, p = path(lambda f, at=at, off=off: at[f][0] + at[f][1] * off, 30.0)
            if best < 1e8:
                cars.append((best, name, 1.3, 0.75, p))
    folk.sort(key=lambda x: x[0]), cars.sort(key=lambda x: x[0])
    return [x[1:] for x in folk[:k.get("people", 10)]], [x[1:] for x in cars[:k.get("cars", 6)]]


def streaks(rig, them, frames, block=((), ())):
    """The long soft coloured streaks on a wet road at night. The film of water on the stones is a mirror broken into small
    facets; seen along the ground, the facets that catch a sign lie in a narrow strip from its foot to the eye. Worked out in
    closed form per point (as wet_ground.py does for lamps), so four samples draw it without noise: for each source the nearest
    height of its strip that a level mirror would show, the slope a facet needs to show it, and the share of facets that have
    that slope. "rough": spread of the slopes; "long": how much more they spread along the view, where one facet hides the next.
    What moves (car lamps, taxi signs, signals, the people in the way) sits in value nodes with a key on every frame, which also
    works in a background render; the camera's own movement comes in through the view direction."""
    k = rig["streaks"]
    g = bpy.data.node_groups.new("wet.streaks", "ShaderNodeTree")
    g.interface.new_socket("Water", in_out="INPUT", socket_type="NodeSocketFloat")
    g.interface.new_socket("Light", in_out="OUTPUT", socket_type="NodeSocketColor")
    t = look_surfaces.Tree(g)

    def track(values):
        v = [float(x) for x in values]
        if max(v) - min(v) < 1e-5:
            return v[0]
        node = t.new("ShaderNodeValue")
        for f, x in zip(frames, v):
            node.outputs[0].default_value = x
            node.outputs[0].keyframe_insert("default_value", frame=f)
        return node.outputs[0]

    geo = t.new("ShaderNodeNewGeometry")
    P, V = geo.outputs["Position"], geo.outputs["Incoming"]
    px, py, pz = t.xyz(P)
    vx, vy, vz = t.xyz(V)
    vz = t.m("MAXIMUM", vz, 0.03)
    flat = t.m("SQRT", t.add(t.mul(vx, vx), t.mul(vy, vy), 1e-6))
    ex, ey = t.m("DIVIDE", vx, flat), t.m("DIVIDE", vy, flat)  # level, from the ground towards the eye
    tall = t.m("DIVIDE", vz, flat)
    water = t.new("NodeGroupInput").outputs[0]
    # the skin of the film: pushed about by stones and drops, so that a streak has torn sides and gaps
    far = t.new("ShaderNodeLightPath").outputs["Ray Length"]
    torn = t.m("DIVIDE", 1.0, t.add(1.0, t.mul(0.10, far)))
    n0, n1, n2 = (t.xyz(t.new_colour(P, a, b)) for a, b in ((2.3, 2.0), (7.0, 3.0), (38.0, 2.0)))
    still = t.lerp(water, 1.0, 0.45)
    ripple = k.get("ripple", 0.0)
    sx, sy = (t.mul(t.add(t.mul(t.sub(n0[i], 0.5), ripple), t.mul(t.sub(n1[i], 0.5), k["torn"]), t.mul(t.sub(n2[i], 0.5), 1.6 * k["torn"], torn)), still) for i in (0, 1))
    r = t.mul(k["rough"], t.lerp(water, 1.0, 0.4), t.add(0.7, t.mul(t.noise(P, 0.9, 3.0), 0.6)))
    r2 = t.mul(r, r)
    rb = t.mul(r2, k.get("across", 1.0) ** 2)
    fres = t.add(0.02, t.mul(0.98, t.m("POWER", t.m("MAXIMUM", t.sub(1.0, t.m("MINIMUM", t.add(vz, 0.06), 1.0)), 0.0), 4.0)))  # a rough film turns facets to the eye
    push = t.sub(t.mul(sy, ex), t.mul(sx, ey))  # what the ripples shift sideways

    def shade(posts):
        """What is left of the light from behind these posts: the mirrored line of sight climbs as it runs away from the eye."""
        left = None
        for _, h, thick, at in posts:
            qx, qy = t.sub(track([q[0] for q in at]), px), t.sub(track([q[1] for q in at]), py)
            along = t.mul(-1.0, t.add(t.mul(qx, ex), t.mul(qy, ey)))
            side = t.m("ABSOLUTE", t.add(t.sub(t.mul(qy, ex), t.mul(qx, ey)), t.mul(push, along, tall)))
            soft = t.add(0.05, t.mul(0.05, t.m("MAXIMUM", along, 0.0), tall))
            z = t.mul(tall, along)
            wide = t.add(thick * 0.75, t.mul(thick * 0.25, t.ramp(z, h * 0.35, h * 0.6)))
            e = t.mul(t.ramp(t.m("DIVIDE", t.sub(side, wide), soft), -1.0, 1.0, 1.0, 0.0), t.ramp(z, h * 0.75, h * 1.2, 1.0, 0.0), t.ramp(along, 0.0, 0.25))
            one = t.sub(1.0, t.mul(k.get("block", 0.85), e))
            left = one if left is None else t.mul(left, one)
        return left

    total, own = None, None
    for s in them:
        at, n, c, w = s["at"], s["n"], s["c"], s["w"]
        dx, dy = t.sub(track([q[0] for q in at]), px), t.sub(track([q[1] for q in at]), py)
        z0, z1 = track([max(q[2] - s["half"], 0.1) for q in at]), track([q[2] + s["half"] for q in at])
        d2 = t.add(t.mul(dx, dx), t.mul(dy, dy), 0.04)
        d = t.m("SQRT", d2)
        lx, ly = t.m("DIVIDE", dx, d), t.m("DIVIDE", dy, d)
        zs = t.m("MINIMUM", t.m("MAXIMUM", t.mul(tall, d), t.sub(z0, pz)), t.sub(z1, pz))  # the height a level mirror shows
        up = t.m("DIVIDE", zs, d)
        # half way between eye and source, both with level length 1
        hx, hy, hz = t.add(lx, ex), t.add(ly, ey), t.add(up, tall)
        qx, qy = t.sub(t.m("DIVIDE", hx, hz), sx), t.sub(t.m("DIVIDE", hy, hz), sy)
        a = t.add(t.mul(qx, ex), t.mul(qy, ey))  # along the view, and across it
        b = t.sub(t.mul(qy, ex), t.mul(qx, ey))
        ww = t.m("DIVIDE", t.m("DIVIDE", w, d), hz)
        sb = t.add(rb, t.mul(0.35, ww, ww))
        sa = t.mul(r2, k["long"] ** 2)
        lobe = t.m("EXPONENT", t.mul(-0.5, t.add(t.m("DIVIDE", t.mul(a, a), sa), t.m("DIVIDE", t.mul(b, b), sb))))
        tight = t.mul(t.m("SQRT", t.m("DIVIDE", t.mul(0.35, ww, ww), sb)),  # share of the lobe that the source fills, across and along
                      t.m("MINIMUM", t.m("DIVIDE", t.m("DIVIDE", s["half"], d), t.mul(hz, r, k["long"] * 0.6)), 1.0))
        e = t.mul(lobe, t.m("POWER", tight, 0.7), t.m("LESS_THAN", t.add(t.mul(lx, ex), t.mul(ly, ey)), 0.0))
        if n is not None:
            e = t.mul(e, t.m("MINIMUM", t.m("MAXIMUM", t.sub(0.25, t.add(t.mul(lx, track([q[0] for q in n])), t.mul(ly, track([q[1] for q in n])))), 0.0), 1.0))
        if min(s["k"]) < 1.0:
            e = t.mul(e, track(s["k"]))
        one = t.tint(tuple(float(v) for v in c), e)
        if s["kind"] in ("head", "tail", "taxi"):  # a car does not stand in its own light
            own = one if own is None else t.vadd(own, one)
        else:
            total = one if total is None else t.vadd(total, one)
    folk, cars = shade(block[0]), shade(block[1])
    if cars is not None and total is not None:
        total = t.tint(total, cars)
    total = own if total is None else total if own is None else t.vadd(total, own)
    dry = k.get("dry", 0.0)  # patches where the water has run off, and ripples that show the dark sky between the lights
    much = t.add(0.45, t.mul(t.ramp(t.noise(P, 1.7, 4.0, 0.6), 0.36, 0.62), 0.75))
    if dry:
        much = t.mul(much, t.lerp(dry, 1.0, t.ramp(t.noise(P, 0.85, 5.0, 0.65), 0.40, 0.56)), t.lerp(dry * 0.7, 1.0, t.ramp(t.noise(P, 5.5, 3.0, 0.6), 0.36, 0.60)))
    if folk is not None:
        much = t.mul(much, folk)
    t.put(t.new("NodeGroupOutput").inputs[0], t.tint(total, t.mul(fres, k["gain"], much)))
    n = 0
    for name, much in STREAK_ON.items():
        mat = bpy.data.materials.get(name)
        if principled(mat) is None:
            continue
        nt = mat.node_tree
        out = next(x for x in nt.nodes if x.type == "OUTPUT_MATERIAL" and x.is_active_output)
        node, em, add = nt.nodes.new("ShaderNodeGroup"), nt.nodes.new("ShaderNodeEmission"), nt.nodes.new("ShaderNodeAddShader")
        node.node_tree = g
        own = nt.nodes.get("wet.water")
        if own:
            nt.links.new(own.outputs[0], node.inputs[0])
        em.inputs["Strength"].default_value = much
        nt.links.new(node.outputs[0], em.inputs["Color"])
        nt.links.new(out.inputs["Surface"].links[0].from_socket, add.inputs[0])
        nt.links.new(em.outputs[0], add.inputs[1])
        nt.links.new(add.outputs[0], out.inputs["Surface"])
        n += 1
    return n


def fakes(scene):
    n = 0
    for ob in scene.objects:
        if ob.type != "MESH" or ob.hide_render:
            continue
        names = [ob.name] + [s.material.name for s in ob.material_slots if s.material]
        hide = any(match(x, FAKES) for x in names)
        root = ob.parent
        while root and not match(root.name, VEHICLES + TRAMS):
            root = root.parent
        if not hide and root and match(root.name, VEHICLES) and len(ob.data.polygons) <= 4:
            d = sorted(ob.dimensions)
            hide = d[0] < 0.02 and d[1] > 1.5 and d[2] > 2.5 and all(principled(s.material) is None for s in ob.material_slots if s.material)
        if hide:
            ob.hide_render = True
            n += 1
    return n


def floors():
    for mat in bpy.data.materials:
        p = principled(mat)
        if p and match(mat.name, FLOORS) and not match(mat.name, HEADLAMPS + TAILLAMPS):
            for lk in list(p.inputs["Emission Color"].links):
                mat.node_tree.links.remove(lk)
            p.inputs["Emission Color"].default_value = (0, 0, 0, 1)
            p.inputs["Emission Strength"].default_value = 0.0


def standouts(eye, lit, found, n):
    """The n signs and shop fronts that glow most in what this shot sees: place, half height, radiance colour, facing."""
    out = []
    for s in lit + [s for s in found if s["kind"] == "sign"]:
        c = np.array(s["tint"], float)
        near = float(np.sort(np.linalg.norm(eye.P - np.array(s["at"]), axis=1))[:20].mean())
        k = {"blade": 1.0, "sign": 0.7, "board": 0.45, "front": 0.4}.get(s["kind"], 0.0)
        out.append((k * (0.3 + float(c.max() - c.min())) / (3.0 + near), s["kind"], np.array(s["at"], float), float(s["size"][2]) / 2,
                    c ** 1.5 * k * (0.2 + 0.8 * float(c.max() - c.min())), s["normal"]))  # a pale sign would only grey the air
    out.sort(key=lambda x: -x[0])
    return [x[1:] for x in out[:n] if x[0] > 0]


def sign_mist(rig, them):
    """Wet air close to a sign takes its colour. Light scattered once along the line of sight, in closed form (no volume), added
    to the mist that every surface carries (blender_living.py, mist_group)."""
    g = next((g for g in bpy.data.node_groups if g.name.startswith("Ember3dMist")), None)
    if g is None or not them or not rig["signMist"]:
        return 0
    t = look_surfaces.Tree(g)
    out = next(x for x in g.nodes if x.type == "GROUP_OUTPUT")
    geo, L = t.new("ShaderNodeNewGeometry"), t.new("ShaderNodeLightPath").outputs["Ray Length"]
    px, py, pz = t.xyz(geo.outputs["Position"])
    vx, vy, vz = t.xyz(geo.outputs["Incoming"])
    total = None
    for _, at, half, c, _ in them:
        dx, dy, dz = t.sub(float(at[0]), px), t.sub(float(at[1]), py), t.mul(t.sub(float(at[2]), pz), 0.75)
        s = t.add(t.mul(dx, vx), t.mul(dy, vy), t.mul(dz, vz))  # from the surface back along the ray to the point nearest the sign
        h = t.m("SQRT", t.m("MAXIMUM", t.sub(t.add(t.mul(dx, dx), t.mul(dy, dy), t.mul(dz, dz)), t.mul(s, s)), 0.10 + 0.12 * half * half))
        e = t.m("DIVIDE", t.sub(t.m("ARCTANGENT", t.m("DIVIDE", t.sub(L, s), h)), t.m("ARCTANGENT", t.m("DIVIDE", t.mul(s, -1.0), h))), h)
        one = t.tint(tuple(float(v) for v in c), t.mul(e, e, rig["signMist"]))
        total = one if total is None else t.vadd(total, one)
    fac, col = (out.inputs[i].links[0].from_socket for i in (0, 1))
    f = t.m("MAXIMUM", fac, 0.02)
    t.put(out.inputs[0], f)
    t.put(out.inputs[1], t.vadd(col, t.tint(total, t.m("DIVIDE", 1.0, f))))
    return len(them)


def car_mirror(rig, them):
    """Signs mirrored in wet lacquer, drawn out along the flank: found per point from the direction in which the bumped coat
    mirrors the eye, so that four samples show them without noise."""
    if not them or not rig["carMirror"]:
        return 0
    n = 0
    for mat in bpy.data.materials:
        p = principled(mat)
        if p is None or not match(mat.name, ("veh.paint*", "veh.roof*")):
            continue
        t = look_surfaces.Tree(mat.node_tree)
        geo = t.new("ShaderNodeNewGeometry")
        N = p.inputs["Coat Normal"].links[0].from_socket if p.inputs["Coat Normal"].links else geo.outputs["Normal"]
        v = t.new("ShaderNodeVectorMath", operation="SCALE")
        t.put(v.inputs[0], geo.outputs["Incoming"])
        v.inputs["Scale"].default_value = -1.0
        r = t.new("ShaderNodeVectorMath", operation="REFLECT")
        t.put(r.inputs[0], v.outputs[0]), t.put(r.inputs[1], N)
        rx, ry, rz = t.xyz(r.outputs[0])
        px, py, pz = t.xyz(geo.outputs["Position"])
        flat = t.m("SQRT", t.add(t.mul(rx, rx), t.mul(ry, ry), 1e-4))
        total = None
        for _, at, half, c, face in them:
            dx, dy, dz = t.sub(float(at[0]), px), t.sub(float(at[1]), py), t.sub(float(at[2]), pz)
            d = t.m("SQRT", t.add(t.mul(dx, dx), t.mul(dy, dy), 0.1))
            ahead = t.m("DIVIDE", t.add(t.mul(dx, rx), t.mul(dy, ry)), t.mul(d, flat))
            side = t.m("DIVIDE", t.sub(t.mul(dx, ry), t.mul(dy, rx)), t.mul(d, flat))
            climb = t.sub(t.m("DIVIDE", rz, flat), t.m("DIVIDE", dz, d))
            tall = t.add(t.m("DIVIDE", half, d), 0.16)  # a door is a barrel: it squeezes the height and smears it
            e = t.m("EXPONENT", t.mul(-0.5, t.add(t.mul(side, side, 1 / 0.10 ** 2), t.m("DIVIDE", t.mul(climb, climb), t.mul(tall, tall)))))
            e = t.mul(e, t.ramp(ahead, 0.0, 0.3), t.m("DIVIDE", 6.0, t.add(6.0, d)))
            if face is not None:
                e = t.mul(e, t.ramp(t.mul(-1.0, t.add(t.mul(rx, float(face[0])), t.mul(ry, float(face[1])))), -0.2, 0.4))
            one = t.tint(tuple(float(x) for x in c), e)
            total = one if total is None else t.vadd(total, one)
        fr = t.new("ShaderNodeFresnel")
        fr.inputs["IOR"].default_value = 1.6
        t.put(fr.inputs["Normal"], N)
        k = t.mul(t.add(fr.outputs[0], 0.03), rig["carMirror"], p.inputs["Coat Weight"].links[0].from_socket if p.inputs["Coat Weight"].links else 1.0)
        out = next(x for x in mat.node_tree.nodes if x.type == "OUTPUT_MATERIAL" and x.is_active_output)
        em, add = t.new("ShaderNodeEmission"), t.new("ShaderNodeAddShader")
        t.put(em.inputs["Color"], t.tint(total, k))
        t.put(add.inputs[0], out.inputs["Surface"].links[0].from_socket)
        t.put(add.inputs[1], em.outputs[0])
        t.put(out.inputs["Surface"], add.outputs[0])
        n += 1
    return n


VINYL = (0.238, 0.270, 0.254)  # as CLEAR_VINYL in blender_living.py


def canopies(cfg):
    """Umbrellas close to the lens, only in shots that ask for it ("canopies": true). Runs after umbrella_cloth of
    blender_living.py. Clear vinyl there is mixed with milk by a cloudy noise: here it is clear, with drops, a bright rim and
    welded seams. Opaque cloth there is one even colour from below: here each panel hangs between its ribs, dark along them,
    with street light coming through the middle, soaked darker towards the hem."""
    n = 0
    for mat in bpy.data.materials if cfg.get("canopies") else ():
        p = principled(mat)
        if p is None or not mat.name.startswith("ped_umbrella") or "frame" in mat.name:
            continue
        nt = mat.node_tree
        t = look_surfaces.Tree(nt)
        out = next(x for x in nt.nodes if x.type == "OUTPUT_MATERIAL" and x.is_active_output)
        own = tuple(p.inputs["Base Color"].default_value)[:3]
        obj = t.new("ShaderNodeTexCoord").outputs["Object"]
        x, y, _ = t.xyz(obj)
        rad = t.m("DIVIDE", t.m("SQRT", t.add(t.mul(x, x), t.mul(y, y))), 0.55)
        turn = t.mul(t.m("ARCTAN2", x, t.mul(y, -1.0)), 8 / (2 * math.pi))
        rib = t.m("ABSOLUTE", t.mul(2.0, t.sub(t.m("FRACT", t.add(turn, 8.0)), 0.5)))  # 1 on a rib, 0 in the middle of a panel
        if max(abs(a - b) for a, b in zip(own, VINYL)) < 0.02:
            def beads(scale, share):
                v = t.new("ShaderNodeTexVoronoi")
                t.put(v.inputs["Vector"], obj)
                v.inputs["Scale"].default_value = scale
                size = t.mul(t.ramp(t.xyz(v.outputs["Color"])[0], 1 - share, 1.0), 0.40)
                q = t.m("DIVIDE", v.outputs["Distance"], t.m("MAXIMUM", size, 0.02))
                return t.m("MAXIMUM", t.sub(1.0, t.mul(q, q)), 0.0)
            drops = t.m("MAXIMUM", beads(34.0, 0.45), t.mul(beads(70.0, 0.6), 0.6))
            hem = t.ramp(rad, 0.90, 0.99)
            b = t.new("ShaderNodeBump")
            b.inputs["Strength"].default_value, b.inputs["Distance"].default_value = 0.9, 0.006
            t.put(b.inputs["Height"], t.add(drops, t.mul(t.noise(obj, 6.0, 2.0), 0.8)))
            lw = t.new("ShaderNodeLayerWeight")
            lw.inputs["Blend"].default_value = 0.35
            edge = lw.outputs["Facing"]
            clear, gloss, mix = t.new("ShaderNodeBsdfTransparent"), t.new("ShaderNodeBsdfGlossy"), t.new("ShaderNodeMixShader")
            seam = t.ramp(rib, 0.955, 0.985)
            dim = t.sub(1.0, t.add(t.mul(seam, 0.35), t.mul(hem, 0.25), t.mul(t.ramp(drops, 0.05, 0.5), 0.30)))
            t.put(clear.inputs["Color"], t.tint((0.90, 0.95, 0.94), dim))
            gloss.inputs["Roughness"].default_value = 0.05
            t.put(gloss.inputs["Color"], (0.9, 0.95, 0.95))
            t.put(gloss.inputs["Normal"], b.outputs[0])
            t.put(mix.inputs[0], t.m("MINIMUM", t.add(0.08, t.mul(edge, edge, 0.36), t.mul(t.ramp(drops, 0.05, 0.4), 0.34), t.mul(hem, 0.3)), 0.7))
            t.put(mix.inputs[1], clear.outputs[0])
            t.put(mix.inputs[2], gloss.outputs[0])
            em, add = t.new("ShaderNodeEmission"), t.new("ShaderNodeAddShader")  # each drop is a lens full of street light
            t.put(em.inputs["Color"], t.tint((0.75, 0.95, 1.0), t.add(t.mul(t.ramp(drops, 0.55, 0.95), 0.045), t.mul(hem, 0.045), t.mul(seam, 0.022))))
            t.put(add.inputs[0], mix.outputs[0])
            t.put(add.inputs[1], em.outputs[0])
            t.put(out.inputs["Surface"], add.outputs[0])
        else:
            src = p.inputs["Base Color"].links[0].from_socket if p.inputs["Base Color"].links else own
            under = t.m("SUBTRACT", 1.0, t.ramp(t.xyz(t.new("ShaderNodeNewGeometry").outputs["Normal"])[2], -0.15, 0.15))
            belly = t.sub(1.0, t.m("POWER", rib, 2.5))
            soak = t.ramp(t.add(rad, t.mul(t.noise(obj, 7.0, 4.0), 0.35)), 0.85, 1.15, 1.0, 0.55)
            shape = t.mul(t.lerp(belly, 0.42, 1.08), t.ramp(rad, 0.0, 0.7, 0.45, 1.0), soak)
            k = t.lerp(under, t.lerp(belly, 0.80, 1.04), shape)
            col = t.tint(src, k)
            t.put(p.inputs["Base Color"], col)
            b = t.new("ShaderNodeBump")  # the sag between the ribs, drawn deeper than the simulated cloth hangs
            b.inputs["Strength"].default_value, b.inputs["Distance"].default_value = 0.6, 0.05
            t.put(b.inputs["Height"], t.mul(t.m("POWER", rib, 2.0), rad))
            old = p.inputs["Normal"].links
            if old:
                t.put(b.inputs["Normal"], old[0].from_socket)
            t.put(p.inputs["Normal"], b.outputs[0])
            red = own[0] > 6 * own[1]
            mat["glow"] = mat.get("glow", 0.0) if red else 0.035 if max(own) < 0.1 else 0.05  # light through the cloth (umbrella_glow)
            for h in [q for q in nt.nodes if q.type == "GROUP" and q.node_tree and q.node_tree.name.startswith("Ember3dHemi")]:
                t.put(h.inputs["Base Color"], col)
        n += 1
    return n


GLINT = {"asphalt": 1.0, "asphalt.patch": 1.0, "asphalt.tar": 1.0, "gutter": 1.0, "zebra": 0.3, "paint": 0.25, "sidewalk": 0.2}


def glints(cfg):
    """Sparkle of a lamp in rain-beaten water seen from above ("glint": strength on a "warmLamps" entry). Each patch of water
    has its own slope; it flashes where that is the slope that throws the lamp into the eye. Worked out per point, so a
    few-sample render draws it crisp and still (as glitter_paths does on the harbour)."""
    lamps = [w for w in cfg.get("warmLamps") or [] if w.get("glint")]
    n = 0
    for name, much in GLINT.items() if lamps else ():
        mat = bpy.data.materials.get(name)
        if principled(mat) is None:
            continue
        nt = mat.node_tree
        out = next(x for x in nt.nodes if x.type == "OUTPUT_MATERIAL" and x.is_active_output)

        def put(sock, v):
            nt.links.new(v, sock) if hasattr(v, "is_output") else setattr(sock, "default_value", v)

        def node(kind, op, *args):
            x = nt.nodes.new(kind)
            x.operation = op
            for i, v in enumerate(args):
                put(x.inputs["Scale"] if op == "SCALE" and i else x.inputs[i], v)
            return x.outputs["Value" if op in ("DOT_PRODUCT", "LENGTH") else 0]

        vm = lambda op, *a: node("ShaderNodeVectorMath", op, *a)  # noqa: E731
        m = lambda op, *a: node("ShaderNodeMath", op, *a)  # noqa: E731

        def noise(scale, detail, warp=0.0):
            x = nt.nodes.new("ShaderNodeTexNoise")
            nt.links.new(geo.outputs["Position"], x.inputs["Vector"])
            for k, v in (("Scale", scale), ("Detail", detail), ("Distortion", warp)):
                x.inputs[k].default_value = v
            return x.outputs

        geo = nt.nodes.new("ShaderNodeNewGeometry")
        slope = vm("MULTIPLY", vm("SUBTRACT", noise(24.0, 5.0, 0.0)["Color"], (0.5, 0.5, 0.5)), (2.0, 2.0, 0.0))
        pools = nt.nodes.new("ShaderNodeMapRange")
        pools.interpolation_type = "SMOOTHSTEP"
        nt.links.new(noise(1.1, 4.0, 0.4)[0], pools.inputs[0])
        pools.inputs[1].default_value, pools.inputs[2].default_value, pools.inputs[3].default_value = 0.40, 0.60, 0.06
        total = None
        for w in lamps:
            to = vm("SUBTRACT", tuple(w["pos"]), geo.outputs["Position"])
            half = vm("ADD", vm("NORMALIZE", to), geo.outputs["Incoming"])
            z = nt.nodes.new("ShaderNodeSeparateXYZ")
            nt.links.new(half, z.inputs[0])
            want = vm("MULTIPLY", vm("SCALE", half, m("DIVIDE", 1.0, z.outputs[2])), (1.0, 1.0, 0.0))
            off = vm("LENGTH", vm("SUBTRACT", want, slope))
            core = m("EXPONENT", m("MULTIPLY", m("MULTIPLY", off, off), -80.0))
            wide = m("MULTIPLY", m("EXPONENT", m("MULTIPLY", m("MULTIPLY", off, off), -11.0)), 0.17)
            k = m("MULTIPLY", m("ADD", core, wide), m("DIVIDE", 20.0 * w["glint"] * much, m("ADD", vm("DOT_PRODUCT", to, to), 8.0)))
            one = vm("SCALE", tuple(w["color"]), k)
            total = one if total is None else vm("ADD", total, one)
        em, add = nt.nodes.new("ShaderNodeEmission"), nt.nodes.new("ShaderNodeAddShader")
        nt.links.new(vm("SCALE", total, pools.outputs[0]), em.inputs["Color"])
        nt.links.new(out.inputs["Surface"].links[0].from_socket, add.inputs[0])
        nt.links.new(em.outputs[0], add.inputs[1])
        nt.links.new(add.outputs[0], out.inputs["Surface"])
        n += 1
    return n


def lens(cfg, scene):
    """What any real camera does, per shot: "lens": {"filter": px, "shutter": part of a frame}. Its depth of field comes with the camera
    (shot file, "dof"), its bloom with "atmosphere": {"glow": ...}."""
    k = cfg.get("lens") or {}
    if "filter" in k:
        scene.cycles.pixel_filter_type, scene.cycles.filter_width = "BLACKMAN_HARRIS", k["filter"]
    if k.get("shutter"):
        scene.render.use_motion_blur, scene.render.motion_blur_shutter = True, k["shutter"]
        scene.cycles.motion_blur_position = "CENTER"
    return k or None


def apply(cfg, scene):
    seen = lens(cfg, scene)
    rep = rig_up(cfg, scene)
    spark, tops = glints(cfg), canopies(cfg)
    return {**(rep or {}), "lens": seen, "glints": spark, "canopies": tops} if rep or seen or spark else None


def rig_up(cfg, scene):
    """The street views visit many frames here: without the rain and hair of each, which they do not look at."""
    opts, calls = cfg.get("streetLights"), bpy.app.handlers.frame_change_post
    if not (opts and opts.get("streaks")):
        return light_up(cfg, scene)
    keep = list(calls)
    calls.clear()
    try:
        rep = light_up(cfg, scene)
    finally:
        calls.extend(keep)
    scene.frame_set(scene.frame_current)
    return rep


def light_up(cfg, scene):
    opts = cfg.get("streetLights")
    if opts is False:
        return None
    rig = {**RIG, **(opts or {})}
    f0, f1 = cfg["frame0"], cfg["frame1"]
    here = scene.frame_current
    frames = sorted({f0 + 1, (f0 + f1) // 2, f1 - 1}) if f1 - f0 > 3 else [f0]
    mid = frames[len(frames) // 2]
    scene.frame_set(mid)
    bpy.context.view_layer.update()
    found = sources(scene)
    lit = fronts(scene, rig)
    if not found and not lit:
        return None
    eye = Eye(scene, frames)
    if not eye.points or eye.own > 0.3 * eye.n:
        scene.frame_set(here)
        return None
    eye.P, eye.N = np.array(eye.points), np.array(eye.normals)
    scene.frame_set(mid)
    ranked = []
    for s in found:
        k, s["tint"] = split(s["colour"])
        # panels and signs: watts that give the light the radiance of the glowing surface, times the table's power
        s["watts"] = rig["gain"] * s["power"] * (1.0 if s["kind"] == "globe" and s["area"] > 0.12 else 0.08 if s["kind"] == "globe" else k if s["kind"] == "lens" else math.pi * k * max(s["area"], 0.05))
        if s["kind"] == "globe":
            s["watts"] *= rig["globeWatts"]
            s["tint"] = tuple(rig["globeTint"] or s["tint"])
        score = eye.rank(s)
        if score > rig["minimum"]:
            ranked.append((score, len(ranked), s))
    ranked.sort(key=lambda x: (-x[0], x[1]))
    total, sofar, keep = sum(x[0] for x in ranked), 0.0, []
    for x in ranked[:rig["cap"]]:  # the long tail of weak lights costs samples and is not seen
        keep.append(x)
        sofar += x[0]
        if sofar > rig["share"] * total and len(keep) >= 8:
            break
    ranked = [x for x in keep if x[2]["kind"] != "lens" or x[0] > 0.02 * total]
    if not ranked or ranked[0][0] < rig["needed"]:  # e.g. the harbour: the street is there, but far behind the picture
        scene.frame_set(here)
        return None
    # Shop fronts and signs: the ones that do most for the picture get a real lamp, the next ones the noise-free share only.
    for s in lit:
        s["score"], s["peak"] = eye.reach(s)
        s["share"] = rig["spill"]
    all_lit = lit
    lit = sorted((s for s in lit if s["peak"] > 0.02), key=lambda s: -s["score"] - 0.2 * s["peak"])
    hardest = rig["hardFronts"]
    for i, s in enumerate(lit[:2 * hardest]):
        if hardest and eye.rank(s) > rig["minimum"]:
            del s["share"]
            ranked.append((s["score"], 1000 + i, s))
            hardest -= 1
    kinds = {}
    span = range(f0, f1 + 1)
    hard = 1 - rig["soft"] * 0.8
    for score, _, s in ranked:
        kinds[s["kind"]] = kinds.get(s["kind"], 0) + 1
        at, name = Vector(s["at"]), "light." + s["kind"]
        if s["kind"] == "globe":
            ob = add_light(scene, name, "SPOT", s["watts"] * hard, s["tint"], facing(at, (0, 0, -1)), spot_size=math.radians(168), spot_blend=0.9,
                           shadow_soft_size=0.16, specular_factor=rig["shine"])
        elif s["kind"] in ("front", "board"):  # leaves the shop outward and down: pavement, kerb, legs, the underside of the awning
            n = Vector(s["normal"])
            ob = add_light(scene, name, "AREA", s["watts"] * hard, s["tint"], facing(at + n * 0.1, n + Vector((0, 0, -0.45))), shape="RECTANGLE",
                           size=float(s["wide"]) * 0.9, size_y=1.8 if s["kind"] == "front" else 0.5)
        elif s["kind"] == "panel":
            n = Vector(s["normal"])
            wide = float(max(s["size"][0], s["size"][1]))
            ob = add_light(scene, name, "AREA", s["watts"] * hard, s["tint"], facing(at + n * 0.35, n + Vector((0, 0, -0.35))), shape="RECTANGLE",
                           size=max(wide, 0.6), size_y=max(float(s["size"][2]) * 0.8, 0.4))
        else:
            ob = add_light(scene, name, "POINT", s["watts"] * (1.0 if s["kind"] == "lens" else hard), s["tint"], Matrix.Translation(at),
                           shadow_soft_size=0.1 if s["kind"] == "lens" else min(max(float(max(s["size"])) * 0.3, 0.2), 0.9))
        if s["kind"] != "globe":
            ob.visible_glossy = False  # the glowing mesh itself is what the wet road mirrors
        track = strength_track(s["mat"], span) if s["mat"] else None
        if track and max(track) > 0:
            for f, v in zip(span, track):
                ob.data.energy = s["watts"] * v / max(track)
                ob.data.keyframe_insert("energy", frame=f)
    rep = {"found": len(found), "lights": len(ranked), "kinds": kinds, "best": round(ranked[0][0], 3), "last": round(ranked[-1][0], 4)}
    rep["fakes"] = fakes(scene)
    rep["vehicles"] = vehicles(scene, eye, rig)
    for ob in bpy.data.objects:  # signs do not stand in their own light; rain, halos and overlays on the road shut out no sky
        if ob.type == "MESH" and ob.material_slots and all(s.material and principled(s.material) is None for s in ob.material_slots):
            ob.visible_shadow = False
        if ob.type == "MESH" and any(s.material and any(r[1] in ("sign", "lens") and fnmatch.fnmatchcase(s.material.name.lower(), r[0]) for r in SOURCES)
                                     for s in ob.material_slots):
            ob.visible_shadow = False
        if ob.type == "MESH" and ob.name.startswith("puddle_"):  # lies 1 cm over the road, and would shade its whole square
            ob.visible_shadow = False
    rep["sky"] = sky_light(rig)
    if rig["soft"]:
        rep["grid"] = soft_part(eye, [s for _, _, s in ranked if s["kind"] != "lens"] + [s for s in lit if "share" in s], rig["soft"])
    for ob in scene.objects:
        if ob.type == "LIGHT" and ob.data.type == "SUN":
            ob.data.energy *= rig["moon"]
            ob.data.use_shadow = True
            ob.data.angle = math.radians(12)
    # Lamps of places far from this picture (the alley, the pier) light nothing here, but every one of them takes samples.
    rep["far"] = 0
    for ob in scene.objects:
        if ob.type == "LIGHT" and ob.data.type != "SUN" and not ob.name.startswith(("light.", "warm.")):
            d2 = ((eye.P - np.array(ob.matrix_world.translation)) ** 2).sum(axis=1).min()
            if ob.data.energy / (4 * math.pi ** 2 * max(d2, 0.04)) < 0.004:
                ob.hide_render = True
                rep["far"] += 1
    if not rig["real"]:
        for ob in scene.objects:
            if ob.type == "LIGHT" and ob.name.startswith("light."):
                ob.hide_render = True
    if rig["streaks"]:
        bpy.context.view_layer.update()
        every = film_frames(cfg)
        moving = follow(scene, eye, every)
        them, block = streak_sources(eye, rig, found, all_lit, lenses(scene, every), moving), blockers(rig, moving)
        rep["streaks"] = [streaks(rig, them, every, block) if them else 0, [len(b) for b in block],
                          [[x["kind"], [round(float(v), 1) for v in x["at"][0]], [round(float(v), 1) for v in x["at"][-1]], round(x["w"], 2)] for x in them]]
    best = standouts(eye, all_lit, found, 9)
    rep["signMist"], rep["carMirror"] = sign_mist(rig, best), car_mirror(rig, best[:7])
    rep["fronts"] = [len(lit), {k: sum(s["kind"] == k for s in lit) for k in ("front", "board", "blade")}]
    rep["globes"], rep["mirror"] = lamp_glow(cfg, rig), mirror_discs(cfg, rig)
    rep["emitters"] = quiet_emitters()
    floors()
    scene.cycles.use_light_tree = True
    if rig["clamp"]:
        old = scene.cycles.sample_clamp_indirect
        scene.cycles.sample_clamp_indirect = min(rig["clamp"], old) if old else rig["clamp"]
    scene.frame_set(here)
    return rep
