"""Water on window glass: the Blender side of src/living/actors/rain-glass.js (read its header first).

Every node with a "wetGlass" extra is a pane. Three meshes are rebuilt per frame in its local axes:
  beads  drops simulated in src/living/actors/glass-sim.js, as the curved face of the water: Cycles refracts the view through it and finds
         the signs and lamps there itself. The flat faces of water and glass cancel, but for the way they turn the ray before it
         meets the curved one, so a drop costs one bounce. Rays through a drop see signs as bright as real ones (SIGN); drops too small on
         the picture for that get the mean of it, summed over the signs (glints)
  film   a grid over the part of the pane in view. The surface bends rays a little where the film is thick, and adds the
         light the film scatters towards the camera: a sum over the bright surfaces of the world (signs, lamps, windows),
         so the fans belong to those lights and move with camera and tram. Sampling that with 4 paths would be noise.
         The hair-fine threads that carry most of it come from a picture (strandMap), the smooth rest from the grid.
  rays   a few fine lines from each street lamp in view
Only camera rays see the water, and what they meet behind it must look as it does without: see_through_water().
"""
import math

import bpy
import numpy as np
from bpy.app.handlers import persistent
from mathutils import Vector

import rain

SEG, BAND = 11, 5
STRAND = 6
RAYS = np.array([[-0.14, 1], [-0.26, 0.9], [math.pi - 0.1, 0.2]])
LAMPS, RAY = 6, (0.27, 0.0075)  # length and half width of the longest ray, radians
WATER = 1.33
TILT = (0.6428, 0.1483, 0.3, 0.6)  # as in rain-glass.js
CARRY = 2.2  # index of the stand-in surface that sends a ray where the water does; it can turn a ray by up to acos(1 / CARRY)
BIG = 9.0  # radius in pixels from which Cycles has samples enough to find the signs in a drop
FAR = 5.0  # m: beads on a pane further off than this are too small to see
SCATTER = 0.6  # share of the light that thick film throws into its fan
SMOOTH, THREAD = 0.8, 0.45  # of that, by the patches as a whole and by their threads
VEIL = (0.15, 0.27, 0.355)  # share of the light on the pane that the condensation passes on
GAIN = 0.85  # of the light through a drop
HIDE = 0.31  # share of the view that the thickest condensation hides
PALE = 0.55  # the bright spot in a drop is burnt towards white, as every small strong light is on film
SIGN = 5.0  # how much brighter than painted the signs are that a drop shows
DIM = (0.25, 0.8)  # what is painted no brighter than this is as dim as it looks .. is as bright as signs are
HEADROOM = 4.0  # the world paints its signs about as bright as the white of the picture; real ones are far brighter
SHEEN = (0.13, 0.185, 0.21)  # the pale crescent low in every drop, where it turns the sky to the eye: without it a drop against a dark street cannot be seen
BLUR = 0.0017  # radians: the lens looks at the street, so the drops on the pane are a little out of focus
SOFT = (0.0009, 0.0016)  # radians: how far the wet film and the mist on it spread the view, where the pane is clearest .. where it is wettest
HALO = (0.072, 0.018)  # share of a sign's light that the mist spreads round it, and how far (radians)
BURN = 0.6  # the brightest that a smear can get: more light makes it wider, not white
NEON = (26.0, 0.14, 160, 0.28, 1.7)  # the same for signs of one pure colour, which are far brighter to the eye than the picture shows: a wide soft mist; how many samples of them; where it ends; the brightest it gets
GREY = 0.4  # how far a smear fades towards grey: the film scatters all colours alike, and a sign is whiter than its own colour
SPREAD, NARROW = 0.55, 0.02  # radians: how far off the pane a light still counts, half width of the fan near it
SOURCES = 400  # brightest surface samples per pane and frame
RAYCASTS = 60  # and how many looks at whether they can be seen
REACH = 90.0  # m


def smooth(a, b, x):
    u = np.clip((x - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def drops_at(d, t):
    """dropsAt and onPane for all drops: columns x, y, r, run, and how much light it catches"""
    g = d["seg"]
    now = t % d["loop"]
    late, k = now + d["loop"], min(1.0, now / d["fade"])
    t0, ln = g[:, 1] * 0.01, g[:, 2] * 0.01
    early = (now >= t0) & (now < t0 + ln)
    again = (k < 1) & (late >= t0) & (late < t0 + ln)
    on = early | again
    g, early, again = g[on], early[on], again[on]
    s = np.where(early, now, late) - t0[on]
    u = s / ln[on]
    r = np.sqrt(g[:, 7] ** 2 + (g[:, 8] ** 2 - g[:, 7] ** 2) * u) * 1e-5 * np.where(early & again, 1, np.where(early, k, 1 - k))
    x, y, run = (g[:, 3] + g[:, 5] * u) * 1e-4, (g[:, 4] + g[:, 6] * u) * 1e-4, np.maximum(0, g[:, 9] + g[:, 10] * s) * 1e-4
    x = np.mod(d["mirror"] * x + d["off"], d["tile"])
    odd = np.modf(g[:, 0] * 0.6180339887)[0]  # no two lie quite alike: most are dull, a few flash. By the drop's number, so it keeps it
    return np.concatenate([np.stack([x + (c - d["copies"] / 2) * d["tile"], y, r, run, 0.35 + 1.6 * odd ** 2], 1) for c in range(int(d["copies"]))])


def psi_at(lean, x, y):
    return y - math.tan(lean) * x - 0.015 * np.sin(1.7 * x + 5 * y) - 0.006 * np.sin(4.3 * x - 3 * y + 1)


def fan_at(lean, x, y):
    a, b = np.cos(1.7 * x + 5 * y), np.cos(4.3 * x - 3 * y + 1)
    return np.arctan2(math.tan(lean) + 0.0255 * a + 0.0258 * b, 1 - 0.075 * a + 0.018 * b)


def veil_at(h, x, y):
    return (0.42 + 0.58 * (1 - smooth(0.05, 0.8, y / h + 0.5))) * (0.85 + 0.15 * np.sin(2.3 * x + 4 * y) * np.sin(5.1 * x - 7 * y))


def strand_map(strands, w, h):
    """strandMap: (picture, period)"""
    period = 1.25 * h + 0.1
    nx, ny = min(1024, round(w * 40)), min(2048, round(period * 1250))
    out = np.zeros((ny, nx), np.float32)
    x = ((np.arange(nx) + 0.5) / nx - 0.5) * w
    for psi, x0, ln, wid, amt, slope in strands:
        k = np.flatnonzero(np.abs(x - x0) <= 2 * ln)
        dx = x[k] - x0
        mid = psi + slope * dx
        for d in range(-math.ceil(2.5 * wid / period * ny), math.ceil(2.5 * wid / period * ny) + 1):
            j = np.floor(mid / period * ny).astype(int) + d
            out[j % ny, k] += amt * np.exp(-(dx / ln) ** 2 - (((j + 0.5) / ny * period - mid) / wid) ** 2)
    return np.minimum(1, out), period


def film_at(bands, lean, x, y):
    f, c, s = np.full_like(x, 0.02), math.cos(lean), math.sin(lean)
    for bx, by, hl, hh, amt in bands:
        dx, dy = x - bx, y - by
        f += amt * np.exp(-((dx * c + dy * s) / hl) ** 2 - ((dy * c - dx * s) / hh) ** 2)
    return np.minimum(1.0, f)


# ---------------------------------------------------------------------------------- materials

def see_through_water():
    """Unlit materials and the sky show themselves to camera rays only; a ray bent by the water is still the camera's."""
    trees = [m.node_tree for m in bpy.data.materials if m.use_nodes] + [w.node_tree for w in bpy.data.worlds if w.use_nodes]
    for nt in trees + list(bpy.data.node_groups):
        for n in [n for n in nt.nodes if n.bl_idname == "ShaderNodeLightPath"]:
            to = [lk.to_socket for lk in n.outputs["Is Camera Ray"].links]
            if not to:
                continue
            m = nt.nodes.new("ShaderNodeMath")
            m.operation = "MAXIMUM"
            nt.links.new(n.outputs["Is Camera Ray"], m.inputs[0])
            nt.links.new(n.outputs["Is Transmission Ray"], m.inputs[1])
            for s in to:
                nt.links.new(m.outputs[0], s)
    real_signs()
    for ob in bpy.data.objects:  # the falling rain and its glow (rain.light_object)
        if ob.type == "MESH" and ob.visible_camera and not ob.visible_diffuse:
            ob.visible_transmission = True


def real_signs():
    """Painted signs burn out to white in the picture; what a drop gathers is their real light: deeper in colour and SIGN times
    as strong. A ray through a drop is a transmission ray that is not singular (bead_material), one through the film is singular.
    So is a ray through a hair, so it also has to start at the pane or beyond it: "at" and "out" (setup) say where that is."""
    g = bpy.data.node_groups.new("wetGlass.real", "ShaderNodeTree")
    for name, io in (("Color", "INPUT"), ("Strength", "INPUT"), ("Color", "OUTPUT"), ("Strength", "OUTPUT")):
        g.interface.new_socket(name, in_out=io, socket_type="NodeSocketColor" if name == "Color" else "NodeSocketFloat")
    N = Nodes(tree=g)
    a, z = g.nodes.new("NodeGroupInput"), g.nodes.new("NodeGroupOutput")
    path = g.nodes.new("ShaderNodeLightPath")
    drop = N.m("MULTIPLY", path.outputs["Is Transmission Ray"], N.m("SUBTRACT", 1.0, path.outputs["Is Singular Ray"]))
    at, out = (g.nodes.new("ShaderNodeCombineXYZ") for _ in range(2))
    at.name, out.name = "at", "out"
    here = g.nodes.new("ShaderNodeNewGeometry")
    start = N.v("ADD", here.outputs["Position"], N.scale(here.outputs["Incoming"], path.outputs["Ray Length"]))
    drop = N.m("MULTIPLY", drop, N.m("GREATER_THAN", N.v("DOT_PRODUCT", N.v("SUBTRACT", start, at.outputs[0]), out.outputs[0]), -0.012))
    sep = g.nodes.new("ShaderNodeSeparateColor")
    g.links.new(a.outputs["Color"], sep.inputs[0])
    top = N.m("MAXIMUM", N.m("MAXIMUM", sep.outputs[0], sep.outputs[1]), sep.outputs[2])
    low = N.m("MULTIPLY", N.m("MINIMUM", N.m("MINIMUM", sep.outputs[0], sep.outputs[1]), sep.outputs[2]), 0.75)
    k = N.m("DIVIDE", top, N.m("ADD", N.m("SUBTRACT", top, low), 1e-6))
    deep = N.scale(N.v("SUBTRACT", a.outputs["Color"], N.new("CombineXYZ", low, low, low)), k)
    mix = g.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    for s, v in zip([x for x in mix.inputs if x.enabled], (drop, a.outputs["Color"], deep)):
        g.links.new(v, s)
    g.links.new([x for x in mix.outputs if x.enabled][0], z.inputs["Color"])
    # dim things keep their light: only what the painting had to hold back is given back
    more = N.m("MULTIPLY", drop, N.new("MapRange", N.m("MULTIPLY", top, a.outputs["Strength"]), *DIM, 0.0, SIGN - 1))
    g.links.new(N.m("MULTIPLY", a.outputs["Strength"], N.m("ADD", 1.0, more)), z.inputs["Strength"])
    for mat in bpy.data.materials:
        if not emission(mat):
            continue
        nt = mat.node_tree
        for n in list(nt.nodes):
            em = n.bl_idname == "ShaderNodeEmission"
            if not em and (n.bl_idname != "ShaderNodeBsdfPrincipled" or n.inputs["Emission Strength"].default_value <= 0):
                continue
            box = nt.nodes.new("ShaderNodeGroup")
            box.node_tree = g
            for to, name in ((n.inputs["Color" if em else "Emission Color"], "Color"), (n.inputs["Strength" if em else "Emission Strength"], "Strength")):
                if to.links:
                    nt.links.new(to.links[0].from_socket, box.inputs[name])
                else:
                    box.inputs[name].default_value = to.default_value
                nt.links.new(box.outputs[name], to)


class Nodes:
    def __init__(self, name=None, tree=None):
        if tree:
            self.nt = tree
            return
        self.mat = bpy.data.materials.new(name)
        self.mat.use_nodes = True
        self.nt = self.mat.node_tree
        self.nt.nodes.clear()

    def new(self, kind, *ins, op=None, out=0, **props):
        n = self.nt.nodes.new("ShaderNode" + kind)
        if op:
            n.operation = op
        for k, v in props.items():
            setattr(n, k, v)
        for i, v in enumerate(ins):
            if isinstance(v, bpy.types.NodeSocket):
                self.nt.links.new(v, n.inputs[i])
            elif v is not None:
                n.inputs[i].default_value = v
        return n.outputs[out]

    def m(self, op, *ins):
        return self.new("Math", *ins, op=op)

    def v(self, op, *ins):
        return self.new("VectorMath", *ins, op=op, out="Value" if op in ("LENGTH", "DOT_PRODUCT") else "Vector")

    def scale(self, a, k):
        n = self.nt.nodes.new("ShaderNodeVectorMath")
        n.operation = "SCALE"
        self.nt.links.new(a, n.inputs[0])
        if isinstance(k, bpy.types.NodeSocket):
            self.nt.links.new(k, n.inputs["Scale"])
        else:
            n.inputs["Scale"].default_value = k
        return n.outputs[0]

    def uv(self, name="UVMap"):
        return self.new("UVMap", uv_map=name)

    def attr(self, name, out="Fac"):
        return self.new("Attribute", attribute_name=name, out=out)

    def bent(self, bx, by, colour, rough=0.0):
        """Refraction that sends the view ray d to normalize(d + bx * pane x + by * pane y), whatever the angle:
        the normal that does it for water is along d - 1.33 d'."""
        off = self.new("CombineXYZ", bx, 0.0, by)
        off = self.new("VectorTransform", off, vector_type="VECTOR", convert_from="OBJECT", convert_to="WORLD")
        d = self.scale(self.new("NewGeometry", out="Incoming"), -1.0)
        to = self.v("NORMALIZE", self.v("ADD", d, off))
        n = self.v("NORMALIZE", self.v("SUBTRACT", d, self.scale(to, WATER)))
        back = self.new("NewGeometry", out="Backfacing")
        ior = self.m("ADD", self.m("MULTIPLY", back, 1 / WATER - WATER), WATER)
        b = self.nt.nodes.new("ShaderNodeBsdfRefraction")
        for sock, val in (("Color", colour), ("Roughness", rough), ("IOR", ior), ("Normal", n)):
            if isinstance(val, bpy.types.NodeSocket):
                self.nt.links.new(val, b.inputs[sock])
            else:
                b.inputs[sock].default_value = val
        return b.outputs[0]

    def surface(self, shader):
        self.nt.links.new(shader, self.new_out().inputs["Surface"])
        return self.mat

    def new_out(self):
        return self.nt.nodes.new("ShaderNodeOutputMaterial")


def bead_material():
    """tilt: x and y of the unit normal of the water, linear across a facet of a sphere, so it is exact at every point; its third number
    says which way is out. fade: how much of a run is still there."""
    N = Nodes("wetGlass.beads")
    sep = N.nt.nodes.new("ShaderNodeSeparateColor")
    N.nt.links.new(N.attr("tilt", "Color"), sep.inputs[0])
    x, y, out = sep.outputs
    sn2 = N.m("ADD", N.m("MULTIPLY", x, x), N.m("MULTIPLY", y, y))
    nz = N.m("MULTIPLY", out, N.m("SQRT", N.m("MAXIMUM", N.m("SUBTRACT", 1.0, sn2), 0.0)))

    def world(*v):
        return N.v("NORMALIZE", N.new("VectorTransform", N.new("CombineXYZ", *v), vector_type="VECTOR", convert_from="OBJECT", convert_to="WORLD"))

    def refract(d, n, eta):  # n points along the ray
        r = N.nt.nodes.new("ShaderNodeVectorMath")
        r.operation = "REFRACT"
        N.nt.links.new(d, r.inputs[0])
        N.nt.links.new(N.scale(n, -1.0), r.inputs[1])
        r.inputs["Scale"].default_value = eta
        return r.outputs[0]
    pane, n = world(0.0, N.m("MULTIPLY", out, -1.0), 0.0), world(x, N.m("MULTIPLY", nz, -1.0), y)  # three's z is Blender's -y
    d = N.scale(N.new("NewGeometry", out="Incoming"), -1.0)
    wet = refract(d, pane, 1 / WATER)
    to = refract(wet, n, WATER)  # nothing past the critical angle: the dark edge
    ci, co = N.v("DOT_PRODUCT", wet, n), N.v("DOT_PRODUCT", to, n)

    def lost(a, b):  # Fresnel
        q = N.m("DIVIDE", N.m("SUBTRACT", a, b), N.m("ADD", a, b))
        return N.m("MULTIPLY", q, q)
    share = N.m("SUBTRACT", 1.0, N.m("MULTIPLY", 0.5, N.m("ADD", lost(N.m("MULTIPLY", ci, WATER), co), lost(ci, N.m("MULTIPLY", co, WATER)))))
    share = N.m("MULTIPLY", N.m("MULTIPLY", share, N.m("GREATER_THAN", co, 0.0)), GAIN)
    # the stand-in: a normal along d - CARRY to
    back = N.new("NewGeometry", out="Backfacing")
    b = N.nt.nodes.new("ShaderNodeBsdfRefraction")
    N.nt.links.new(N.new("CombineColor", share, share, share), b.inputs["Color"])
    N.nt.links.new(N.m("ADD", N.m("MULTIPLY", back, 1 / CARRY - CARRY), CARRY), b.inputs["IOR"])
    N.nt.links.new(N.v("NORMALIZE", N.v("SUBTRACT", d, N.scale(to, CARRY))), b.inputs["Normal"])
    N.nt.links.new(N.m("MULTIPLY", N.attr("big"), 0.04), b.inputs["Roughness"])  # a tenth of a degree: enough for real_signs() to know the ray
    return N.surface(N.new("MixShader", N.attr("fade"), N.new("BsdfTransparent"), N.new("AddShader", b.outputs[0], N.new("Emission", N.attr("Glint", "Color"), 1.0))))


def film_material(strands):
    N = Nodes("wetGlass.film")
    film = N.attr("film")
    uv = N.uv()  # metres on the pane
    def noise(size, offset):
        mp = N.v("MULTIPLY_ADD", uv, (*size, 1.0), offset)
        n = N.nt.nodes.new("ShaderNodeTexNoise")
        n.noise_dimensions = "2D"
        n.inputs["Scale"].default_value = 1.0
        n.inputs["Detail"].default_value = 1.0
        N.nt.links.new(mp, n.inputs["Vector"])
        return n.outputs["Fac"]

    def ripple(offset):  # rain wets the whole pane a little, so nothing behind it stands quite straight
        return N.m("MULTIPLY", N.m("SUBTRACT", noise((24.0, 60.0), offset), 0.5), N.m("MULTIPLY_ADD", film, 0.0007, 0.0022))
    wetter = N.new("MapRange", noise((3.1, 5.3), (11.0, 4.0, 0.0)), 0.35, 0.65, *SOFT)
    y = N.nt.nodes.new("ShaderNodeSeparateXYZ")
    N.nt.links.new(uv, y.inputs[0])
    # the film's signs read a little sharper than what is above and below them: the street under them is softest
    wetter = N.m("MULTIPLY", wetter, N.m("ADD", N.new("MapRange", y.outputs[1], -0.26, -0.18, 1.9, 1.25), N.new("MapRange", y.outputs[1], -0.08, -0.02, 0.0, 0.1)))
    dust = N.nt.nodes.new("ShaderNodeTexWhiteNoise")  # another number for every ray
    dust.noise_dimensions = "2D"
    N.nt.links.new(uv, dust.inputs["Vector"])
    some = N.nt.nodes.new("ShaderNodeSeparateColor")
    N.nt.links.new(dust.outputs["Color"], some.inputs[0])
    far = N.m("MULTIPLY", N.m("SQRT", N.m("MULTIPLY", N.m("LOGARITHM", N.m("MAXIMUM", some.outputs[0], 1e-4), math.e), -2.0)), wetter)  # Box and Muller: a round soft spot
    turn = N.m("MULTIPLY", some.outputs[1], 2 * math.pi)
    bent = N.bent(N.m("ADD", ripple((0.0, 0.0, 0.0)), N.m("MULTIPLY", far, N.m("COSINE", turn))), N.m("ADD", ripple((7.3, 2.1, 0.0)), N.m("MULTIPLY", far, N.m("SINE", turn))), N.attr("clear", "Color"), N.m("MULTIPLY", film, 0.003))  # low enough to stay singular, see real_signs()
    ny, nx = strands.shape
    img = bpy.data.images.new("wetGlass.strands", nx, ny, float_buffer=True, is_data=True)
    img.pixels.foreach_set(np.repeat(strands[:, :, None], 4, 2).astype(np.float32).ravel())
    tex = N.nt.nodes.new("ShaderNodeTexImage")
    tex.image, tex.extension = img, "REPEAT"
    N.nt.links.new(N.uv("strands"), tex.inputs[0])
    share = N.m("ADD", N.m("MULTIPLY", N.m("MAXIMUM", N.m("SUBTRACT", film, 0.03), 0.0), SMOOTH), N.m("MULTIPLY", N.m("MULTIPLY", tex.outputs[0], N.attr("wet")), THREAD))
    fan, veil = N.new("Emission", N.attr("Col", "Color"), share), N.new("Emission", N.attr("Veil", "Color"), 1.0)
    return N.surface(N.new("AddShader", bent, N.new("AddShader", fan, veil)))


def ray_material():
    """UV: 0..1 along the ray, -1..1 across"""
    def shape(nt, uv):
        sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        nt.links.new(uv, sep.inputs[0])
        def m(op, a, b):
            n = nt.nodes.new("ShaderNodeMath")
            n.operation = op
            for k, v in enumerate((a, b)):
                if isinstance(v, bpy.types.NodeSocket):
                    nt.links.new(v, n.inputs[k])
                else:
                    n.inputs[k].default_value = v
            return n.outputs[0]
        return m("MULTIPLY", m("POWER", m("SUBTRACT", 1.0, sep.outputs[0]), 2.0), m("POWER", math.exp(-6.0), m("MULTIPLY", sep.outputs[1], sep.outputs[1])))
    return rain.light_material("wetGlass.rays", shape)


# ---------------------------------------------------------------------------------- the lights of the world

def upstream_image(sock):
    todo = [lk.from_node for lk in sock.links]
    while todo:
        n = todo.pop()
        if n.bl_idname == "ShaderNodeTexImage" and n.image:
            return n.image
        todo += [lk.from_node for s in n.inputs for lk in s.links]
    return None


_small = {}


def small_image(img):
    """Linear rgb of an image, averaged down to about 64 px"""
    if img.name not in _small:
        w, h = img.size
        px = np.empty(w * h * 4, np.float32)
        img.pixels.foreach_get(px)
        px = px.reshape(h, w, 4)[:, :, :3]
        k = max(1, max(w, h) // 64)
        if img.colorspace_settings.name == "sRGB":
            px = np.where(px <= 0.04045, px / 12.92, ((px + 0.055) / 1.055) ** 2.4)
        hh, ww = max(1, h // k), max(1, w // k)
        _small[img.name] = px[:hh * k, :ww * k].reshape(hh, min(k, h), ww, min(k, w), 3).mean((1, 3)) if min(w, h) >= k else px.mean((0, 1), keepdims=True)
    return _small[img.name]


_shine = {}


def emission(mat):
    """shine() as it was before real_signs() changed the material"""
    if not mat:
        return None
    if mat.name not in _shine:
        _shine[mat.name] = shine(mat)
    return _shine[mat.name]


def shine(mat):
    """(linear colour x strength, image or None) of a material that shines on its own, else None"""
    if not mat.use_nodes or mat.surface_render_method == "BLENDED":  # tints and glow cards are not lamps
        return None
    for n in mat.node_tree.nodes:
        if n.bl_idname == "ShaderNodeBsdfPrincipled":
            col, st = n.inputs["Emission Color"], n.inputs["Emission Strength"].default_value
        elif n.bl_idname == "ShaderNodeEmission" and not n.inputs["Strength"].links and not any(
                lk.from_node.bl_idname == "ShaderNodeGroup" for lk in n.inputs["Color"].links):
            col, st = n.inputs["Color"], n.inputs["Strength"].default_value
        else:
            continue
        img = upstream_image(col)
        c = np.array([1.0, 1.0, 1.0] if col.links else col.default_value[:3]) * st
        if c.max() > 0.25:
            return c, img
    return None


def surface_samples(me, mats):
    """Points spread over the shining faces of a mesh, about one per 0.05 m2: local position, normal, colour, area"""
    P, Nn, C, A = [], [], [], []
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    if not n or n > 200000:
        return None
    vi, li, mi = np.empty(n * 3, np.int32), np.empty(n * 3, np.int32), np.empty(n, np.int32)
    me.loop_triangles.foreach_get("vertices", vi)
    me.loop_triangles.foreach_get("loops", li)
    me.loop_triangles.foreach_get("material_index", mi)
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    uvs = None
    if me.uv_layers:
        uvs = np.empty(len(me.loops) * 2, np.float32)
        me.uv_layers[0].data.foreach_get("uv", uvs)
        uvs = uvs.reshape(-1, 2)
    for k, e in enumerate(mats):
        if not e:
            continue
        sel = mi == k
        tri, loops = co[vi.reshape(-1, 3)[sel]], li.reshape(-1, 3)[sel]
        if not len(tri):
            continue
        nor = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        area = np.linalg.norm(nor, axis=1) / 2
        keep = area > 1e-8
        tri, loops, nor, area = tri[keep], loops[keep], nor[keep], area[keep]
        cnt = np.clip(np.ceil(area / 0.05), 1, 400).astype(int)
        i = np.repeat(np.arange(len(tri)), cnt)
        j = np.arange(len(i)) - np.repeat(np.cumsum(cnt) - cnt, cnt) + 0.5
        u, v = np.mod(j * 0.7548776662, 1), np.mod(j * 0.5698402910, 1)
        u, v = np.where(u + v > 1, 1 - u, u), np.where(u + v > 1, 1 - v, v)
        w = np.stack([1 - u - v, u, v], 1)[:, :, None]
        one = cnt[i] == 1
        w[one] = 1 / 3
        c = np.tile(e[0], (len(i), 1))
        if e[1] is not None and uvs is not None:
            im = small_image(e[1])
            q = np.mod((uvs[loops[i]] * w).sum(1), 1)
            c = c * im[(q[:, 1] * im.shape[0]).astype(int) % im.shape[0], (q[:, 0] * im.shape[1]).astype(int) % im.shape[1]]
        P.append((tri[i] * w).sum(1)); Nn.append(nor[i] / (2 * area[i, None])); C.append(c); A.append(area[i] / cnt[i])
    return [np.concatenate(a) for a in (P, Nn, C, A)] if P else None


class Lights:
    def __init__(self):
        self.mesh, self.mat, self.still = {}, {}, {}

    def samples(self, ob):
        """surface_samples of the object's mesh, or None"""
        key = ob.data.name
        if key not in self.mesh:
            mats = []
            for s in ob.material_slots:
                nm = s.material.name if s.material else ""
                if nm not in self.mat:
                    self.mat[nm] = emission(s.material)
                mats.append(self.mat[nm])
            self.mesh[key] = surface_samples(ob.data, mats) if any(mats) else None
        return self.mesh[key]

    def world(self, ob, mw):
        """An object as it stands: (its shining samples or None: position, normal, colour x area, 1 if it shines both ways;
        its box if it stops light)."""
        smp, m = self.samples(ob), np.array(mw)
        box = np.array(ob.bound_box) @ m[:3, :3].T + m[:3, 3]
        box = np.concatenate([box.min(0), box.max(0)]) if solid(ob) else None
        if smp is None:
            return None, box
        n = smp[1] @ np.linalg.inv(m[:3, :3] + np.eye(3) * 1e-12)
        n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
        two = any(s.material and not s.material.use_backface_culling for s in ob.material_slots)
        area = smp[3] * abs(np.linalg.det(m[:3, :3])) ** (2 / 3)
        top = smp[2].max(1, keepdims=True)
        deep = smp[2] - 0.75 * smp[2].min(1, keepdims=True)  # a sign's own colour: the picture shows it burnt towards white
        deep *= top / (deep.max(1, keepdims=True) + 1e-9)
        return np.concatenate([smp[0] @ m[:3, :3].T + m[:3, 3], n, deep * area[:, None], np.full((len(n), 1), float(two)), np.interp(top, DIM, (0, SIGN - 1))], 1).astype(np.float32), box

    def at(self, dg, eye):
        """Every shining surface sample within reach that faces the eye: position, colour x solid angle, what a drop adds (glints).
        Notes the boxes of all that stops light, for clear()."""
        out, self.boxes, self.what = [], [], []
        for inst in dg.object_instances:
            ob = inst.object
            if ob.type != "MESH" or not ob.visible_diffuse or not len(ob.data.polygons):
                continue
            mw = inst.matrix_world
            key = (ob.name, tuple(inst.persistent_id) if inst.is_instance else 0)
            old = self.still.get(key)
            if not old or old[0] != mw or old[1] != ob.data.name:  # nearly everything stands still
                old = self.still[key] = (mw.copy(), ob.data.name, *self.world(ob, mw))
            if old[2] is not None:
                out.append(old[2])
            if old[3] is not None:
                self.boxes.append(old[3])
                self.what.append((ob.name, old[0]))
        if not out:
            return np.empty((0, 7))
        a = np.concatenate(out)
        to = np.asarray(eye, np.float32) - a[:, :3]
        d2 = (to ** 2).sum(1)
        k = (d2 < REACH ** 2) & (d2 > 0.2)
        a, to, d2 = a[k], to[k], d2[k]
        cos = (a[:, 3:6] * to).sum(1) / np.sqrt(d2)
        cos = np.where(a[:, 9] > 0, np.abs(cos), cos)
        k = cos > 0.02
        return np.concatenate([a[k, :3], a[k, 6:9] * (cos[k] / d2[k])[:, None], a[k, 10:]], 1).astype(float)


    def clear(self, dg, a, b, short=0.04):
        """Which of the segments a -> b meet nothing solid, up to `short` m before b. (scene.ray_cast walks through every
        object of the street for each ray; this one asks only those whose box the ray meets.)"""
        d = b - a
        far = np.linalg.norm(d, axis=1)
        d = d / far[:, None]
        d[np.abs(d) < 1e-9] = 1e-9
        box = np.array(self.boxes)
        t0, t1 = (box[None, :, :3] - a[:, None]) / d[:, None], (box[None, :, 3:] - a[:, None]) / d[:, None]
        t0, t1 = np.minimum(t0, t1).max(2), np.maximum(t0, t1).min(2)
        meet = (t1 >= np.maximum(t0, 0)) & (t0 < (far - short)[:, None])
        ok = np.ones(len(a), bool)
        for i in np.flatnonzero(meet.any(1)):
            for k in np.flatnonzero(meet[i])[np.argsort(t0[i, meet[i]])]:
                name, mw = self.what[k]
                inv = mw.inverted_safe()
                p, q = inv @ Vector(a[i]), inv @ Vector(b[i] - d[i] * short)
                if (q - p).length > 0 and bpy.data.objects[name].evaluated_get(dg).ray_cast(p, q - p, distance=(q - p).length)[0]:
                    ok[i] = False
                    break
        return ok


def solid(ob):
    return not ob.name.startswith("wetGlass") and not any(s.material and s.material.surface_render_method == "BLENDED" for s in ob.material_slots)


# ---------------------------------------------------------------------------------- per frame

def fill(ob, verts, quads, uv, attrs, uv2=None):
    me = ob.data
    me.clear_geometry()
    if not len(quads):
        return
    n = len(quads)
    me.vertices.add(len(verts))
    me.vertices.foreach_set("co", np.asarray(verts, np.float32).ravel())
    me.loops.add(4 * n)
    me.loops.foreach_set("vertex_index", np.asarray(quads, np.int32).ravel())
    me.polygons.add(n)
    me.polygons.foreach_set("loop_start", np.arange(0, 4 * n, 4, dtype=np.int32))
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", np.asarray(uv, np.float32)[np.asarray(quads).ravel()].ravel())
    if uv2 is not None:
        me.uv_layers.new(name="strands").data.foreach_set("uv", np.asarray(uv2, np.float32)[np.asarray(quads).ravel()].ravel())
    for name, a in attrs.items():
        if a.ndim == 1:
            me.attributes.new(name, "FLOAT", "POINT").data.foreach_set("value", a.astype(np.float32))
        else:
            me.color_attributes.new(name, "FLOAT_COLOR", "POINT").data.foreach_set("color", np.c_[a, np.ones(len(a))].astype(np.float32).ravel())
    me.update(calc_edges=True)


def turned(rho):
    """How far (radians) a cap turns a ray that leaves it at rho radii from its middle: Snell"""
    return np.arcsin(np.minimum(1, WATER * TILT[0] * rho)) - np.arcsin(TILT[0] * rho)


RHO = np.linspace(1e-3, 1, 65)


def glints(P, catch, dist, s, c):
    """What the signs add to a drop at P, averaged over the drop: (colour, the place of the brightest in it). This is what Cycles finds with many samples; a
    drop of a pixel or two gets four, which the denoiser takes for noise. s, c: the lights as draw_film() found them (place on the pane, colour x solid angle, times what they are stronger than painted)."""
    col, at = np.zeros((len(P), 3)), np.zeros((len(P), 2))
    if len(s) and len(P):
        a = (s[None] - P[:, None]) / dist
        ang = np.hypot(a[..., 0], a[..., 1])
        bend = turned(RHO)
        rho = np.interp(ang, bend, RHO)
        shrink = np.interp(rho, RHO, bend / RHO * np.gradient(bend, RHO))  # solid angle outside per area of the drop
        k = (ang < bend[-1]) / (math.pi * shrink)
        col = k @ c
        k = (k * c.sum(1)) ** 2 + 1e-12
        at = -((a / (ang[..., None] + 1e-9) * rho[..., None]) * k[..., None]).sum(1) / k.sum(1)[:, None]
    grey = col.mean(1, keepdims=True)
    return np.minimum(0.62 * catch[:, None] * (col + (grey - col) * PALE), 0.8), at  # any brighter and the drops near lamps stand out as white beads, unlike the film's


TURN = np.linspace(0, 2 * math.pi, 11)[:-1]
RINGS = np.array([0.0, 0.4, 0.7, 0.88, 1.0])


def draw_beads(ob, rows, pane, side, dist, focal, lights):
    """The curved face of every drop, and of the run above it, bulging away from the eye. focal: pixels per radian"""
    w, h, lean = pane["w"], pane["h"], pane["lean"]
    rows = rows[(rows[:, 2] > 1e-5) & (np.abs(rows[:, 0]) < w / 2 - 0.004) & (np.abs(rows[:, 1]) < h / 2 - 0.004)]
    V, T, F, G, Q, base = [], [], [], [], [], 0
    big = rows[:, 2] * focal / dist > BIG  # these show their signs through Cycles alone
    col, at = glints(rows[:, :2], rows[:, 4], dist, *lights)
    col, (gx, gy) = col * ~big[:, None], at.T
    x, y, r, run = rows.T[:4, :, None, None]
    hang = np.minimum(1, (r / pane["drops"]["hang"]) ** 2)
    tall = 1 + TILT[2] * hang

    def sheet(px, py, pz, tx, ty, fade, glint, sharp, wrap):
        nonlocal base
        n, a, b = px.shape
        V.append(np.stack([px, side * (pz - 0.0035), py], -1).reshape(-1, 3))
        T.append(np.stack([tx, ty, np.full_like(tx, -side)], -1).reshape(-1, 3))
        F.append(np.stack([fade, np.broadcast_to(sharp[:, None, None], fade.shape)], -1).reshape(-1, 2))
        G.append(glint.reshape(-1, 3))
        i = np.arange(a * b).reshape(a, b)
        j = np.roll(i, -1, 1) if wrap else i[:, 1:]
        i = i if wrap else i[:, :-1]
        q = np.stack([i[:-1], j[:-1], j[1:], i[1:]], -1).reshape(-1, 4)
        Q.append((q[None] + base + np.arange(n)[:, None, None] * a * b).reshape(-1, 4))
        base += n * a * b
    if len(rows):
        qx, qy = RINGS[:, None] * np.cos(TURN), RINGS[:, None] * np.sin(TURN)
        qx, qy = np.broadcast_to(qx, (len(rows), *qx.shape)), np.broadcast_to(qy, (len(rows), *qy.shape))
        lift = r / TILT[0] * (np.sqrt(1 - (TILT[0] * RINGS[:, None]) ** 2) - math.sqrt(1 - TILT[0] ** 2))
        k = TILT[0] - TILT[1] * hang * qy  # capTilt
        spot = 1.5 * np.exp(-((qx - gx[:, None, None]) ** 2 + (qy - gy[:, None, None]) ** 2) / 1.2)  # 1 on average
        ph, th = 40 * rows[:, 4][:, None, None], TURN[None, None]
        ex = (r + BLUR * dist) * (1 + 0.16 * np.sin(2 * th + ph) + 0.1 * np.sin(3 * th + 1.7 * ph)) / 1.1  # dirt holds the edge back in places: no drop is round
        sheet(x + qx * ex / np.sqrt(tall), y + qy * ex * tall, np.broadcast_to(lift, qx.shape), qx * k, qy * k, 0.62 - 0.6 * smooth(0.45, 1.0, np.hypot(qx, qy)),
              col[:, None, None] * spot[..., None] + (smooth(0.1, 0.8, -qy) * smooth(0.25, 0.65, np.hypot(qx, qy)) * (0.25 + 0.75 * rows[:, 4][:, None, None]))[..., None] * np.array(SHEEN), big, True)
    on = run[:, 0, 0] > r[:, 0, 0]
    if on.any():
        x, y, r, run, tall = x[on], y[on], r[on], run[on], tall[on]
        up, across = np.linspace(0, 1, 11)[:, None] ** 1.3, np.array([-1.0, -0.5, 0, 0.5, 1])[None]
        top = 0.8 * r * tall
        dy = top + (run - top + r) * up
        half = (r + 0.5 * BLUR * dist) * (0.35 + 0.65 * np.exp(-dy / r)) * (1 - 0.5 * up)  # the drop is drawn out into its run
        px = x + half * across - 0.45 * lean * dy
        tx = np.broadcast_to(TILT[3] * across, px.shape)
        sheet(px, np.broadcast_to(y + dy, px.shape), 0.3 * half * (1 - across ** 2), tx, np.zeros_like(px), np.broadcast_to(0.55 * (1 - 0.8 * up), px.shape), np.broadcast_to(0.5 * col[on][:, None, None], (*px.shape, 3)), big[on], False)  # a run draws the same lights out to a line
    if V:
        fill(ob, np.concatenate(V), np.concatenate(Q), np.zeros((base, 2)), {"tilt": np.concatenate(T), "fade": np.concatenate(F)[:, 0], "big": np.concatenate(F)[:, 1], "Glint": np.concatenate(G)})
    else:
        ob.data.clear_geometry()


def fade(a):
    """How the fan dies out with the angle from its light: most of it close by, a faint rest far out"""
    return 0.08 * np.exp(-a / 0.1) + 0.42 * np.exp(-a / 0.6)


def glare(P, fan, eye, S, col):
    """Light that film at P (pane x, y) would send to the eye from sources seen at S: a fan along `fan`, thin near the source.
    eye is the distance from the pane, so lengths on the pane over it are angles, near enough."""
    out = np.zeros((len(P), 3), np.float32)
    P, S, col = (np.asarray(v, np.float32) for v in (P, S, col))
    ca, sa = np.cos(fan)[:, None].astype(np.float32), np.sin(fan)[:, None].astype(np.float32)
    for k in range(0, len(S), 64):
        dx, dy = (S[None, k:k + 64, 0] - P[:, :1]) / eye, (S[None, k:k + 64, 1] - P[:, 1:]) / eye
        a, b = np.abs(dx * ca + dy * sa), dy * ca - dx * sa
        w = NARROW + 0.05 * a
        out += (np.exp(-(b / w) ** 2) / (w * 1.77) * fade(a) * 5.0) @ col[k:k + 64]
    out += (out.mean(1, keepdims=True) - out) * GREY
    return SCATTER * HEADROOM * out


def draw_rays(ob, M, pane, dg, eye, wet, lights, lamps):
    """lamps: world position and light of the street lamps"""
    ob.data.clear_geometry()
    if not len(lamps):
        return
    Mi = np.array(M.inverted())
    d2 = ((lamps[:, :3] - np.array(M @ Vector((eye[0], -eye[2], eye[1])))) ** 2).sum(1)
    pick = np.argsort(d2)[:LAMPS]
    L, d2 = lamps[pick], d2[pick]
    q = L[:, :3] @ Mi[:3, :3].T + Mi[:3, 3]
    z = -q[:, 1]
    f = eye[2] / np.where(z == eye[2], 1e9, eye[2] - z)
    c = np.stack([eye[0] + (q[:, 0] - eye[0]) * f, eye[1] + (q[:, 2] - eye[1]) * f], 1)
    on = (z * eye[2] < 0) & (np.abs(c[:, 0]) < pane["w"] / 2) & (np.abs(c[:, 1]) < pane["h"] / 2)
    if on.any():
        side = math.copysign(0.12, eye[2])
        Mw = np.array(M)
        a = np.stack([c[on, 0], np.full(on.sum(), side), c[on, 1]], 1) @ Mw[:3, :3].T + Mw[:3, 3]
        on[on] = lights.clear(dg, a, L[on, :3], 0.6)  # the ray ends short of the lamp's own globe
    if not on.any():
        return
    n, m = int(on.sum()), len(RAYS)
    c, e = np.repeat(c[on], m, 0), np.repeat(L[on, 3:] * (6 / (d2[on] + 60))[:, None], m, 0)
    ang, amt = pane["lean"] + np.tile(RAYS[:, 0], n), np.tile(RAYS[:, 1], n)
    amt = amt * (0.35 + 0.65 * np.sin(11 * c[:, 0] + 7 * c[:, 1] + 2.4 * np.tile(np.arange(m), n)) ** 2)
    u, v = np.stack([np.cos(ang), np.sin(ang)], 1), np.stack([-np.sin(ang), np.cos(ang)], 1)
    dist = abs(eye[2])
    ln, hw = dist * RAY[0] * np.sqrt(amt), dist * RAY[1]
    uv = np.array([[0, -1], [1, -1], [1, 1], [0, 1]], float)
    p = c[:, None] + u[:, None] * (ln[:, None] * uv[:, 0])[:, :, None] + v[:, None] * (hw * uv[:, 1])[None, :, None]
    fill(ob, np.stack([p[:, :, 0], np.full(p.shape[:2], -math.copysign(0.0008, eye[2])), p[:, :, 1]], 2).reshape(-1, 3), np.arange(4 * n * m).reshape(-1, 4),
         np.tile(uv, (n * m, 1)), {"Col": np.repeat(e * (1.0, 0.5, 0.22) * 0.8 * (amt * wet)[:, None], 4, 0)})


def draw_film(ob, M, pane, scene, dg, cam, eye, wet, lights, sky):
    """eye: camera in pane axes (x, y, z) with z the distance. Returns the lights used: where on the pane, colour."""
    w, h, lean = pane["w"], pane["h"], pane["lean"]
    none = np.zeros((0, 2)), np.zeros((0, 3))
    fr = [Vector(c) for c in cam.data.view_frame(scene=scene)]
    rays = [M.inverted().to_3x3() @ (cam.matrix_world.to_3x3() @ c) for c in fr]
    # corners of the view on the pane; a corner ray that runs away from the pane reaches to its end
    dist = abs(eye[2])
    lo, hi, hits = [w / 2, h / 2], [-w / 2, -h / 2], 0
    for r in rays:
        d = (r.x, r.z, -r.y)
        toward = -d[2] * eye[2]
        hits += toward > 1e-6
        if toward <= 1e-6:
            pts = [(math.copysign(w, d[0]), math.copysign(h, d[1]))]
        else:
            s = eye[2] ** 2 / toward
            pts = [(eye[0] + d[0] * s, eye[1] + d[1] * s)]
        for p in pts:
            for i in (0, 1):
                lo[i], hi[i] = min(lo[i], p[i]), max(hi[i], p[i])
    lo = [max(lo[0], -w / 2), max(lo[1], -h / 2)]
    hi = [min(hi[0], w / 2), min(hi[1], h / 2)]
    if not hits or lo[0] >= hi[0] or lo[1] >= hi[1]:
        ob.data.clear_geometry()
        return none
    step = min(0.1, max(0.007, dist * 0.013))
    nx, ny = max(2, math.ceil((hi[0] - lo[0]) / step) + 1), max(2, math.ceil((hi[1] - lo[1]) / step) + 1)
    gx, gy = np.meshgrid(np.linspace(lo[0], hi[0], nx), np.linspace(lo[1], hi[1], ny))
    P = np.stack([gx.ravel(), gy.ravel()], 1)
    film = film_at(pane["bands"], lean, P[:, 0], P[:, 1]) * wet
    e = np.array(cam.matrix_world.translation)
    S = lights.at(dg, e)
    col, air, glow, neon = np.zeros((len(P), 3)), np.tile(sky, (len(P), 1)), 0.0, np.zeros((len(P), 3))
    used = none
    if len(S):
        Mi = np.array(M.inverted())
        q = S[:, :3] @ Mi[:3, :3].T + Mi[:3, 3]  # Blender local (x, -z, y)
        z = -q[:, 1]
        beyond = z * eye[2] < 0
        S, q, z = S[beyond], q[beyond], z[beyond]
        f = eye[2] / (eye[2] - z)
        s = np.stack([eye[0] + (q[:, 0] - eye[0]) * f, eye[1] + (q[:, 2] - eye[1]) * f], 1)
        out = np.maximum(0, np.maximum(np.abs(s[:, 0]) - w / 2, np.abs(s[:, 1]) - h / 2)) / dist  # far outside the pane: weak
        weight = S[:, 3:6].sum(1) / (1 + (out / SPREAD) ** 2) ** 1.5
        hue = np.sort(S[:, 3:6], 1)
        pure = weight * np.clip((1 - hue[:, 1] / np.maximum(hue[:, 2], 1e-9) - 0.78) / 0.1, 0, 1) * (S[:, 6] > 0)  # bright red, green: not the amber of the shops, nor a dark board
        pure = np.argsort(-pure)[:min(NEON[2], np.count_nonzero(pure))]
        a = np.stack([np.clip(s[pure, 0], -w / 2, w / 2), np.full(len(pure), math.copysign(0.12, eye[2])), np.clip(s[pure, 1], -h / 2, h / 2)], 1) @ np.array(M)[:3, :3].T + np.array(M)[:3, 3]
        pure = pure[lights.clear(dg, a, S[pure, :3])]
        side = P[:, None, 0] - s[None, pure, 0]  # the wind of the ride draws the wet film out to one side, as the band
        off = np.hypot(np.where(side < 0, 2 * side, side), 2 * (P[:, None, 1] - s[None, pure, 1])) / dist
        neon = NEON[0] * HEADROOM / (2 * math.pi * NEON[1] ** 2) * (np.exp(-off / NEON[1]) * np.maximum(0, 1 - (off / NEON[3]) ** 2) ** 2) @ (S[pure, 3:6] * (S[pure, 3:6] / hue[pure, 2:]) ** 0.75)
        neon = neon / (1 + neon.max(1, keepdims=True) / NEON[4])
        top = np.argsort(-weight)[:SOURCES]
        S, s = S[top], s[top]
        # one look per half cubic metre of sign: a ray through the whole street costs milliseconds
        _, first, cell = np.unique(np.floor(S[:, :3] * (1, 1, 1 / 1.5) / 0.8).astype(int), axis=0, return_index=True, return_inverse=True)
        cell = cell.ravel()
        share = np.bincount(cell, S[:, 3:6].sum(1))
        ask = np.argsort(-share)[:RAYCASTS]
        start = np.clip(s[first[ask]], (-w / 2, -h / 2), (w / 2, h / 2))
        side = -math.copysign(0.12, eye[2])
        Mw = np.array(M)
        a = np.stack([start[:, 0], np.full(len(ask), -side), start[:, 1]], 1) @ Mw[:3, :3].T + Mw[:3, 3]
        seen = np.zeros(len(share), bool)
        seen[ask] = lights.clear(dg, a, S[first[ask], :3])
        ok = seen[cell]
        if ok.any():
            s, c = s[ok], S[ok, 3:6]
            used = s, c * S[ok, 6:]
            col = glare(P, fan_at(lean, P[:, 0], P[:, 1]), dist, s, c)
            col = col / (1 + col.max(1, keepdims=True) / BURN)
            near = ((P[:, None, 0] - s[None, :, 0]) ** 2 + (P[:, None, 1] - s[None, :, 1]) ** 2) / (0.35 * dist) ** 2
            air = air + 3.0 * HEADROOM * (1 / (1 + near)) @ c
            off = np.hypot(P[:, None, 0] - s[None, :, 0], P[:, None, 1] - s[None, :, 1]) / dist
            glow = HALO[0] * HEADROOM / (2 * math.pi * HALO[1] ** 2) * np.exp(-off / HALO[1]) @ (c + (c.mean(1, keepdims=True) - c) * GREY)
    i = np.arange(nx * ny).reshape(ny, nx)
    quads = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    bloom = smooth(0.53, 0.6, -P[:, 0])[:, None]  # the window past the post (at -0.54 on the pane): the film's signs bloom warm on it
    fill(ob, np.stack([P[:, 0], np.zeros(len(P)), P[:, 1]], 1), quads, P,
         {"film": film, "wet": np.full(len(P), wet), "clear": 1 - HIDE * veil_at(h, P[:, 0], P[:, 1]) * wet, "Col": col, "Veil": (veil_at(h, P[:, 0], P[:, 1]) * (0.34 + 0.86 * smooth(0.18, 0.55, P[:, 1] / h + 0.5)))[:, None] * wet * (VEIL * air + glow * (1 - 0.35 * bloom + 1.15 * bloom * smooth(0.68, 0.74, -P[:, 0])[:, None])) + 0.5 * wet * neon * (1 - 0.45 * bloom) + wet * bloom * smooth(-0.1, -0.22, P[:, 1])[:, None] * np.array((0.008, 0.009, 0.007)) + wet * bloom * (smooth(-0.14, -0.06, P[:, 1]) * smooth(0.6, 0.72, -P[:, 0]))[:, None] * np.array((0.016, 0.009, 0.015)) + wet * bloom * (np.exp(-((P[:, 1] + 0.17) / 0.045) ** 2) * smooth(0.6, 0.7, -P[:, 0]))[:, None] * np.array((0.022, 0.009, 0.005))},
         np.stack([P[:, 0] / w + 0.5, psi_at(lean, P[:, 0], P[:, 1]) / pane["period"]], 1))
    return used


def setup(scene, cfg):
    panes = []
    mats = None
    film = cfg.get("rain") or {}
    lamps = np.array((film.get("glass") or {}).get("lamps") or [], float).reshape(-1, 6)
    lamps = np.concatenate([lamps[:, [0]], -lamps[:, [2]], lamps[:, [1]], lamps[:, 3:]], 1)
    sky = np.array((film.get("splash") or {}).get("ambient") or [0.32, 0.36, 0.37], float)
    for em in [o for o in bpy.data.objects if o.get("wetGlass")]:
        g = em["wetGlass"].to_dict()
        mats = mats or (bead_material(), ray_material())
        strands, g["period"] = strand_map(np.array(g["strands"], float).reshape(-1, STRAND), g["w"], g["h"])
        obs = []
        for m, nm in zip((mats[0], film_material(strands), mats[1]), ("beads", "film", "rays")):
            ob = bpy.data.objects.new("wetGlass." + nm, bpy.data.meshes.new("wetGlass." + nm))
            ob.data.materials.append(m)
            scene.collection.objects.link(ob)
            ob.parent = em
            for ray in ("diffuse", "glossy", "transmission", "volume_scatter", "shadow"):
                setattr(ob, "visible_" + ray, False)
            obs.append(ob)
        g["drops"]["seg"] = np.array(g["drops"]["seg"], float).reshape(-1, SEG)
        g["bands"] = np.array(g["bands"], float).reshape(-1, BAND)
        panes.append((g, *obs))
    if not panes:
        return None
    see_through_water()
    lights, drawn = Lights(), [None]

    @persistent
    def after(sc, dg=None):  # after the frame change: camera and pane are where they belong
        if sc.camera is None:  # a cloth simulation in a scene of its own
            return
        dg = dg or bpy.context.evaluated_depsgraph_get()
        f = sc.frame_current
        wet = rain.weather(cfg, f)[1]
        cam = sc.camera.evaluated_get(dg)
        now = (f, cam.matrix_world.copy(), [p[1].evaluated_get(dg).matrix_world.copy() for p in panes])
        if now == drawn[0]:  # a render sets the same frame again
            return
        drawn[0] = now
        fr = cam.data.view_frame(scene=sc)
        focal = sc.render.resolution_x * sc.render.resolution_percentage / 100 * -fr[0].z / (max(c.x for c in fr) - min(c.x for c in fr))
        nearest = FAR
        for g, beads, film, rays in panes:
            mw = beads.evaluated_get(dg).matrix_world.copy()
            e = mw.inverted() @ cam.matrix_world.translation
            eye = (e.x, e.z, -e.y)
            side = math.copysign(1.0, eye[2])
            seen = draw_film(film, mw, g, sc, dg, cam, eye, wet, lights, sky)
            if len(film.data.vertices) and math.hypot(max(0, abs(eye[0]) - g["w"] / 2), max(0, abs(eye[1]) - g["h"] / 2), eye[2]) < FAR:
                drops = drops_at(g["drops"], f / cfg["fps"])
                drops[:, 2] *= wet
                draw_beads(beads, drops, g, side, abs(eye[2]), focal, seen)
                if abs(eye[2]) < nearest:
                    nearest, away = abs(eye[2]), (mw.to_3x3() @ Vector((0.0, -math.copysign(1.0, e.y), 0.0))).normalized()
                    for node, v in (("at", mw.translation), ("out", away)):
                        for i in range(3):
                            bpy.data.node_groups["wetGlass.real"].nodes[node].inputs[i].default_value = v[i]
            else:
                beads.data.clear_geometry()
            n = len(seen[0])
            if n:
                draw_rays(rays, mw, g, dg, eye, wet, lights, lamps)
            else:
                rays.data.clear_geometry()
            print("WETGLASS f%d eye %.2f %.2f %.2f lights %d verts %d" % (f, *eye, n, len(film.data.vertices)), flush=True)

    bpy.app.handlers.frame_change_post.append(after)
    return None
