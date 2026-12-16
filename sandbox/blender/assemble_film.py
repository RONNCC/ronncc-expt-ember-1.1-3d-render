"""Build one master .blend for the whole world3d film: one Blender scene per shot plus a 'Film' scene.

blender -b --factory-startup --python-exit-code 1 -P assemble_film.py -- <gltf dir> <out.blend>

<gltf dir> holds index.json and S01.glb..S18.glb (world3d lane). Each shot goes through
setup_scene.setup() exactly as render_shot.py does, is saved to a temporary .blend, and is then
appended as its own scene named after the shot (S01..S18), so each keeps its own world, lights,
materials and compositor. The 'Film' scene holds one VSE scene strip per shot at the shot's
frame0; rendering 'Film' renders the whole film. Blender frame = film frame everywhere.
"""
import hashlib
import json
import os
import shutil
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402

import setup_scene  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if len(argv) != 2:
    sys.exit("usage: assemble_film.py -- <gltf dir> <out.blend>")
gltf_dir, out = os.path.abspath(argv[0]), os.path.abspath(argv[1])
if not os.path.exists(os.path.join(gltf_dir, "index.json")):
    gltf_dir = os.path.join(gltf_dir, "world3d")  # accept the lane root too
with open(os.path.join(gltf_dir, "index.json")) as f:
    shots = json.load(f)

# setup() starts with read_factory_settings, so every shot is built in an empty session and parked.
tmp = tempfile.mkdtemp(prefix="ember3d_film_")
try:
    for e in shots:
        scene, cfg = setup_scene.setup(os.path.join(gltf_dir, e["file"]))
        if (cfg["frame0"], cfg["frame1"]) != (e["frame0"], e["frame1"]):
            sys.exit("%s: glb frames %d..%d, index.json %d..%d" % (
                e["shot"], cfg["frame0"], cfg["frame1"], e["frame0"], e["frame1"]))
        scene.name = e["shot"]
        setup_scene.save_blend(os.path.join(tmp, e["shot"] + ".blend"))

    bpy.ops.wm.read_factory_settings(use_empty=True)
    film = bpy.context.scene
    film.name = "Film"
    seq = film.sequence_editor_create()
    for e in shots:
        with bpy.data.libraries.load(os.path.join(tmp, e["shot"] + ".blend"), link=False) as (src, dst):
            dst.scenes = [e["shot"]]
        sc = dst.scenes[0]
        st = seq.sequences.new_scene(e["shot"], sc, 1, e["frame0"])
        if (st.frame_final_start, st.frame_final_end - 1) != (e["frame0"], e["frame1"]):
            sys.exit("%s: strip %d..%d" % (e["shot"], st.frame_final_start, st.frame_final_end - 1))
finally:
    shutil.rmtree(tmp, ignore_errors=True)

# Shots share textures (the same city): keep one packed copy of each identical image.
first, dupes = {}, 0
for img in list(bpy.data.images):
    if img.packed_file is None:
        continue
    h = hashlib.sha1(img.packed_file.data).hexdigest()
    if h in first:
        img.user_remap(first[h])
        bpy.data.images.remove(img)
        dupes += 1
    else:
        first[h] = img

r = film.render
r.fps, r.fps_base = 30, 1.0
film.frame_start, film.frame_end = 0, max(e["frame1"] for e in shots)
r.resolution_x, r.resolution_y, r.resolution_percentage = 1280, 640, 100
r.use_sequencer, r.use_compositing = True, False
r.image_settings.file_format, r.image_settings.color_mode = "PNG", "RGB"
# VSE applies only the Film scene's view transform to every strip: copy the shots' (all Standard
# with the default 'fit' tone map) and flag any shot that differs.
ref = bpy.data.scenes[shots[0]["shot"]]
for e in shots:
    vs = bpy.data.scenes[e["shot"]].view_settings
    if (vs.view_transform, vs.look, vs.exposure, vs.gamma) != (
            ref.view_settings.view_transform, ref.view_settings.look, ref.view_settings.exposure, ref.view_settings.gamma):
        print("WARN %s view settings differ from %s; Film uses %s's" % (e["shot"], ref.name, ref.name), flush=True)
film.display_settings.display_device = ref.display_settings.display_device
film.view_settings.view_transform = ref.view_settings.view_transform
film.view_settings.look = ref.view_settings.look
film.view_settings.exposure, film.view_settings.gamma = ref.view_settings.exposure, ref.view_settings.gamma
film.sequencer_colorspace_settings.name = ref.sequencer_colorspace_settings.name

os.makedirs(os.path.dirname(out), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=out, compress=True)
if os.path.exists(out + "1"):  # Blender's overwrite backup; keep only the master
    os.remove(out + "1")
print("FILM " + json.dumps({"scenes": [s.name for s in bpy.data.scenes], "strips": len(seq.sequences),
                            "frames": [film.frame_start, film.frame_end], "images": len(bpy.data.images),
                            "dedupedImages": dupes}), flush=True)
print("WROTE " + out, flush=True)
