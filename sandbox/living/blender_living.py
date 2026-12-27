"""Render a baked living-world .glb (src/living/export-gltf.mjs) in Blender: Cycles 4K stills or an EEVEE clip.

blender -b --factory-startup --python-exit-code 1 -P blender_living.py -- <file.glb> <shot> <still|clip> <frames> <out>

  <shot>    shot name; the camera is Camera_<shot> (the glb's animation clip has the same name)
  <frames>  still: comma list of film frames, or "ends" = first,mid,last frame of the bake
            clip:  "all" or "<a>-<b>" (film frames, 30 fps, frame = round(t*30))
  <out>     still: directory, writes <shot>_f<frame>.png
            clip:  .mp4 path; PNG frames go to <out-without-ext>_frames/, then ffmpeg (libx264, crf 17)

The scene is built by the legacy sandbox/blender/setup_scene.py (imported as a module: world, hemisphere lights,
fog, light energies and tracks, opacity/emissive tracks, ACESFilmic compositor fit) since the living exporter
writes the same extras.ember3d schema. On top of it this script applies the living extras: camera fov per frame
(three vertical fov -> lens on a 24 mm vertical sensor), depth of field (f-stop + focus distance per frame), fog
density per frame (rain thickens the air), material roughness tracks, and the weather wetness on road-like
materials when the page did not already bake their roughness.

Stills are denoised with OpenImageDenoise (oidnDenoise CLI, image l7-blender-oidn; see BLENDER-LIVING.md).
Env: SAMPLES (Cycles, default 64), DENOISE (1; 0 keeps the raw Cycles still), STILL_RES (3840x1920), CLIP_RES (1280x640), EEVEE_SAMPLES (16),
     LEGACY_DIR (default ../blender next to this file). EEVEE needs a GL context: run under Xvfb.
"""
import fnmatch
import json
import math
import os
import shutil
import subprocess
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.environ.get("LEGACY_DIR", os.path.join(HERE, "..", "blender")))
import bpy  # noqa: E402

import setup_scene  # noqa: E402

ROAD_GLOBS = ("*road*", "*asphalt*", "*street*", "*sidewalk*", "*pavement*", "*kerb*", "*curb*", "*zebra*", "*crossing*", "*ground*")


def res(env, default):
    return [int(x) for x in os.environ.get(env, default).lower().split("x")]


def principled(mat):
    if not mat.use_nodes:
        return None
    return next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)


def add_map_lamp(cfg, scene):
    """The desk lamp over the child's map (the district carries no Light objects). Its light is computed in the materials
    of the table things, the way setup_scene treats unshadowed point lights: a sampled lamp beside hundreds of emissive
    meshes arrives as speckle at low sample counts, and this way the folds of the paper shade cleanly."""
    from mathutils import Vector
    bulb = next((o for o in bpy.data.objects if o.name.startswith("childMap.lampBulb")), None)
    paper = next((o for o in bpy.data.objects if o.name.startswith("childMap.paper")), None)
    if bulb is None or paper is None:
        return None
    scene.frame_set(cfg["frame0"])
    bpy.context.view_layer.update()  # matrix_world of freshly imported children is stale until then
    opts = cfg.get("mapLamp") or {}
    at = bulb.matrix_world.translation.copy()
    aim = paper.matrix_world @ (sum((Vector(c) for c in paper.bound_box), Vector()) / 8) + Vector(opts.get("aimOffset", (0, 0, 0)))
    axis = (aim - at).normalized()
    tint = tuple(opts.get("color", (1.0, 0.78, 0.52)))
    n_mats = 0
    for mat in bpy.data.materials:
        if not mat.use_nodes or not mat.name.startswith("childMap.") or mat.name.startswith("childMap.glow"):
            continue
        p = principled(mat)
        nt = mat.node_tree
        out = next((n for n in nt.nodes if n.type == "OUTPUT_MATERIAL" and n.inputs["Surface"].links), None)
        if p is None or out is None:
            continue

        def node(kind, op, *args):
            n = nt.nodes.new(kind)
            n.operation = op
            for i, v in enumerate(args):
                if isinstance(v, bpy.types.NodeSocket):
                    nt.links.new(v, n.inputs[i])
                else:
                    n.inputs[i].default_value = v
            return n

        def vm(op, *args):
            return node("ShaderNodeVectorMath", op, *args).outputs["Value" if op in ("DOT_PRODUCT", "LENGTH") else "Vector"]

        def m(op, *args):
            return node("ShaderNodeMath", op, *args).outputs[0]

        geo = nt.nodes.new("ShaderNodeNewGeometry")
        to = vm("SUBTRACT", tuple(at), geo.outputs["Position"])
        dist = vm("LENGTH", to)
        unit = vm("NORMALIZE", to)
        bent = p.inputs["Normal"].links  # the folds are a normal map
        normal = bent[0].from_socket if bent else geo.outputs["Normal"]
        facing = m("MAXIMUM", vm("DOT_PRODUCT", normal, unit), 0.0)
        off_axis = m("SUBTRACT", 1.0, m("MULTIPLY", vm("DOT_PRODUCT", unit, tuple(axis)), -1.0))
        cone = m("POWER", math.e, m("MULTIPLY", off_axis, -1.0 / opts.get("spread", 0.12)))
        power = m("MULTIPLY", m("DIVIDE", m("MULTIPLY", facing, cone), m("MULTIPLY", dist, dist)), opts.get("power", 0.4))
        em = nt.nodes.new("ShaderNodeEmission")
        base = p.inputs["Base Color"]
        src = base.links[0].from_socket if base.links else tuple(base.default_value)[:3]
        nt.links.new(vm("MULTIPLY", src, tint), em.inputs["Color"])
        nt.links.new(power, em.inputs["Strength"])
        add = nt.nodes.new("ShaderNodeAddShader")
        nt.links.new(out.inputs["Surface"].links[0].from_socket, add.inputs[0])
        nt.links.new(em.outputs[0], add.inputs[1])
        nt.links.new(add.outputs[0], out.inputs["Surface"])
        mat.cycles.emission_sampling = "NONE"
        n_mats += 1
    return {"materials": n_mats, "bulb": [round(v, 2) for v in at], "distance": round((aim - at).length, 3)}


def apply_living(cfg, scene):
    """Living extras the legacy setup does not know. Returns a report dict."""
    f0 = cfg["frame0"]
    rep = {}
    cam = scene.camera
    cc = cfg.get("camera") or {}
    if cc.get("fovTrack"):
        cam.data.sensor_fit = "VERTICAL"
        cam.data.sensor_height = cc.get("sensorHeight", 0.024) * 1000
        for i, fov in enumerate(cc["fovTrack"]):
            cam.data.lens = cam.data.sensor_height / 2 / math.tan(math.radians(fov) / 2)
            cam.data.keyframe_insert("lens", frame=f0 + i)
        rep["fov"] = [cc["fovTrack"][0], cc["fovTrack"][-1]]
    dof = cc.get("dof")
    if dof:
        cam.data.dof.use_dof = True
        cam.data.dof.aperture_fstop = dof["fstop"]
        for i, d in enumerate(dof["focusTrack"]):
            cam.data.dof.focus_distance = d
            cam.data.dof.keyframe_insert("focus_distance", frame=f0 + i)
        rep["dof"] = [dof["fstop"], dof["focusTrack"][0], dof["focusTrack"][-1]]

    fg = bpy.data.node_groups.get("Ember3dFog")
    node = fg.nodes.get("FogDensity") if fg else None
    if node and cfg.get("fogDensityTrack"):
        for i, d in enumerate(cfg["fogDensityTrack"]):
            node.inputs[1].default_value = d
            node.inputs[1].keyframe_insert("default_value", frame=f0 + i)
        rep["fogDensity"] = [cfg["fogDensityTrack"][0], cfg["fogDensityTrack"][-1]]

    rough = cfg.get("roughnessTracks") or {}
    for name, track in rough.items():
        p = principled(bpy.data.materials.get(name)) if bpy.data.materials.get(name) else None
        if p is None:
            continue
        for i, v in enumerate(track):
            p.inputs["Roughness"].default_value = v
            p.inputs["Roughness"].keyframe_insert("default_value", frame=f0 + i)
    rep["roughnessTracks"] = len(rough)

    w = cfg.get("weather")
    if w and not rough:  # the page did not wet any material: apply weather.js wetRoad to road-like materials
        wet = []
        for mat in bpy.data.materials:
            if not any(fnmatch.fnmatchcase(mat.name.lower(), g) for g in ROAD_GLOBS):
                continue
            p = principled(mat)
            if p is None:
                continue
            r0 = p.inputs["Roughness"].default_value
            bc = p.inputs["Base Color"]
            c0 = list(bc.default_value) if not bc.is_linked else None
            for i, (rm, cm) in enumerate(zip(w["roughnessMul"], w["colorMul"])):
                p.inputs["Roughness"].default_value = r0 * rm
                p.inputs["Roughness"].keyframe_insert("default_value", frame=f0 + i)
                if c0:
                    bc.default_value = (c0[0] * cm, c0[1] * cm, c0[2] * cm, c0[3])
                    bc.keyframe_insert("default_value", frame=f0 + i)
            wet.append(mat.name)
        rep["wetMaterials"] = wet
    if w:
        mid = w["a"][len(w["a"]) // 2]
        rep["weatherMid"] = {"rain": mid[0], "wetness": mid[1], "wind": mid[2:]}
    rep["staticSnapshots"] = {k: v["kept"] for k, v in (cfg.get("staticSnapshots") or {}).items()}
    rep["mapLamp"] = add_map_lamp(cfg, scene)
    return rep


def cull_backfaces():
    """three draws single-sided materials front faces only (EEVEE honours use_backface_culling); Cycles ignores
    the flag, so a camera inside or behind a one-sided mesh (building block, sign) would see its back faces.
    Backfacing -> transparent gives Cycles three's look. Returns the number of materials changed."""
    n = 0
    for mat in bpy.data.materials:
        if not (mat.use_nodes and mat.use_backface_culling):
            continue
        out, lk = setup_scene.surface_link(mat)
        if lk is None:
            continue
        nt = mat.node_tree
        geo, tr, mix = nt.nodes.new("ShaderNodeNewGeometry"), nt.nodes.new("ShaderNodeBsdfTransparent"), nt.nodes.new("ShaderNodeMixShader")
        nt.links.new(geo.outputs["Backfacing"], mix.inputs["Fac"])
        nt.links.new(lk.from_socket, mix.inputs[1])
        nt.links.new(tr.outputs[0], mix.inputs[2])
        nt.links.new(mix.outputs[0], out.inputs["Surface"])
        n += 1
    return n


def denoise_aux(scene, aux):
    """Cycles denoising albedo/normal passes -> EXR per frame via a compositor File Output node."""
    scene.view_layers[0].cycles.denoising_store_passes = True
    tree = scene.node_tree
    rl = next(n for n in tree.nodes if n.type == "R_LAYERS")
    fo = tree.nodes.new("CompositorNodeOutputFile")
    fo.base_path = aux
    fo.format.file_format = "OPEN_EXR"
    fo.format.color_depth = "32"
    fo.file_slots.clear()
    for slot, sock in (("alb_", "Denoising Albedo"), ("nrm_", "Denoising Normal")):
        fo.file_slots.new(slot)
        tree.links.new(rl.outputs[sock], fo.inputs[slot])


def oidn(png, aux, f):
    """Denoise the final (tone-mapped sRGB) PNG in place with OpenImageDenoise, albedo + normal as auxiliaries.
    Debian's arm64 Blender has no built-in OIDN, so this runs the oidnDenoise CLI (see BLENDER-LIVING.md)."""
    pfm = lambda name: os.path.join(aux, name + ".pfm")  # noqa: E731
    ff = ["ffmpeg", "-y", "-loglevel", "error", "-i"]
    subprocess.run(ff + [png, "-pix_fmt", "gbrpf32le", pfm("color")], check=True)
    for k in ("alb", "nrm"):
        subprocess.run(ff + [os.path.join(aux, "%s_%04d.exr" % (k, f)), "-pix_fmt", "gbrpf32le", pfm(k)], check=True)
    subprocess.run(["oidnDenoise", "--ldr", pfm("color"), "--srgb", "--alb", pfm("alb"), "--nrm", pfm("nrm"),
                    "-q", "high", "-o", pfm("out")], check=True, stdout=subprocess.DEVNULL)
    subprocess.run(ff + [pfm("out"), "-pix_fmt", "rgb24", png], check=True)


def frames_arg(spec, cfg, mode):
    f0, f1 = cfg["frame0"], cfg["frame1"]
    if spec in ("ends", "all"):
        return [f0, (f0 + f1) // 2, f1] if mode == "still" else list(range(f0, f1 + 1))
    if "-" in spec:
        a, b = (int(x) for x in spec.split("-"))
        return list(range(a, b + 1))
    return [int(x) for x in spec.split(",")]


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if len(argv) != 5 or argv[2] not in ("still", "clip"):
        sys.exit("usage: blender_living.py -- <file.glb> <shot> <still|clip> <frames> <out>")
    glb, shot, mode, spec, out = argv[0], argv[1], argv[2], argv[3], os.path.abspath(argv[4])
    setup_scene.shot_key = lambda path: shot  # legacy derives the shot from the file name ('umbrella_crane' -> 'umbrella')
    t = time.time()
    scene, cfg = setup_scene.setup(glb)
    rep = apply_living(cfg, scene)
    frames = frames_arg(spec, cfg, mode)
    bad = [f for f in frames if not cfg["frame0"] <= f <= cfg["frame1"]]
    if bad:
        sys.exit("frames %s outside bake %d..%d" % (bad, cfg["frame0"], cfg["frame1"]))
    r = scene.render
    r.resolution_percentage = 100
    if mode == "still":
        r.engine = "CYCLES"
        scene.cycles.device = "CPU"
        scene.cycles.samples = int(os.environ.get("SAMPLES", 64))
        scene.cycles.use_adaptive_sampling = True
        scene.cycles.use_denoising = False  # built without OIDN: denoised after the render by oidn()
        scene.cycles.max_bounces = 6
        r.use_persistent_data = True
        rep["backfaceCulled"] = cull_backfaces()
        r.resolution_x, r.resolution_y = res("STILL_RES", "3840x1920")
    else:
        r.engine = "BLENDER_EEVEE_NEXT"
        scene.eevee.taa_render_samples = int(os.environ.get("EEVEE_SAMPLES", 16))
        r.resolution_x, r.resolution_y = res("CLIP_RES", "1280x640")
    setup_scene.apply_render_profile(scene)  # EMBER_* overrides win over the counts set above; defaults untouched
    rep.update(engine=r.engine, resolution=[r.resolution_x, r.resolution_y], setupSeconds=round(time.time() - t, 1))
    print("LIVING " + json.dumps(rep), flush=True)

    if mode == "still":
        os.makedirs(out, exist_ok=True)
        aux = tempfile.mkdtemp(prefix="oidn_")
        denoise_aux(scene, aux)
        for f in frames:
            t = time.time()
            scene.frame_set(f)
            r.filepath = os.path.join(out, "%s_f%04d.png" % (shot, f))
            bpy.ops.render.render(write_still=True)
            tr = time.time() - t
            if os.environ.get("DENOISE", "1") != "0":
                oidn(r.filepath, aux, f)
            print("WROTE %s render %.1fs denoise %.1fs samples=%d" % (r.filepath, tr, time.time() - t - tr, scene.cycles.samples), flush=True)
        shutil.rmtree(aux)
        return
    fdir = os.path.splitext(out)[0] + "_frames"
    os.makedirs(fdir, exist_ok=True)
    scene.frame_start, scene.frame_end = frames[0], frames[-1]
    r.filepath = os.path.join(fdir, "f")  # Blender appends the 4-digit frame number
    t = time.time()
    bpy.ops.render.render(animation=True)
    n = len(frames)
    print("RENDERED %d frames %.1fs (%.2fs/frame)" % (n, time.time() - t, (time.time() - t) / n), flush=True)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(cfg["fps"]), "-start_number", str(frames[0]),
                    "-i", os.path.join(fdir, "f%04d.png"), "-frames:v", str(n), "-c:v", "libx264", "-crf", "17",
                    "-pix_fmt", "yuv420p", out], check=True)
    print("WROTE " + out, flush=True)


main()
