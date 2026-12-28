"""Seam for the film look of the living world: each part lives in its own file beside this one and is optional.

look_surfaces.py   ground and shared surface shaders        look_people.py    skin, cloth, hair, umbrellas
look_buildings.py  walls, glass, signs, shop interiors      look_lights.py    lamps, shop light, headlights, sky light, shadows
look_vehicles.py   paint, glass, lamps, tyres

A part has apply(cfg, scene) -> report (JSON-safe) or None. They run in ORDER, after setup_scene and blender_living have
built their materials, for stills, clips and the film alike. Match materials and objects by name, and do nothing when
there are none: every shot runs every part. The live view (three.js) never sees this file.
"""
import importlib
import os

ORDER = ("look_surfaces", "look_buildings", "look_vehicles", "look_people", "look_lights")
HERE = os.path.dirname(os.path.abspath(__file__))


def principled(mat):
    return next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None) if mat.use_nodes else None


def feed(mat, name, value):
    """Set an input of the material's Principled BSDF to a socket or a plain value, and the same input of the hemisphere
    light group beside it (setup_scene.add_hemi reads Base Color, Metallic and Alpha by itself)."""
    p = principled(mat)
    nt = mat.node_tree
    targets = [p.inputs[name]] + [n.inputs[name] for n in nt.nodes if n.type == "GROUP" and n.node_tree
                                  and n.node_tree.name.startswith("Ember3dHemi") and name in n.inputs]
    for sock in targets:
        if hasattr(value, "is_output"):
            nt.links.new(value, sock)
            continue
        for link in list(sock.links):
            nt.links.remove(link)
        sock.default_value = value


def apply(cfg, scene):
    rep = {}
    skip = os.environ.get("EMBER_LOOK_SKIP", "").split(",")  # to compare: EMBER_LOOK_SKIP=look_lights
    for name in ORDER:
        if name in skip or not os.path.exists(os.path.join(HERE, name + ".py")):
            continue
        rep[name] = importlib.import_module(name).apply(cfg, scene)
    return rep
