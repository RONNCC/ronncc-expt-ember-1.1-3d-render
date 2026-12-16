"""Render one film frame of an ember3d .glb through setup_scene.py.

blender -b --factory-startup --python-exit-code 1 -P render_shot.py -- <file.glb> <frame> <out.png> [<out.blend>]

<frame> is the film frame number (30 fps, round(t*30)); setup_scene puts Blender frames on the
same numbering. EEVEE Next needs a GL context: run under Xvfb (see SCENE-REPORT.md).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402

import setup_scene  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if len(argv) not in (3, 4):
    sys.exit("usage: render_shot.py -- <file.glb> <frame> <out.png> [<out.blend>]")
glb, frame, out = argv[0], int(argv[1]), os.path.abspath(argv[2])
scene, cfg = setup_scene.setup(glb)
if not cfg["frame0"] <= frame <= cfg["frame1"]:
    sys.exit("frame %d outside shot %s range %d..%d" % (frame, cfg["shot"], cfg["frame0"], cfg["frame1"]))
scene.frame_set(frame)
os.makedirs(os.path.dirname(out), exist_ok=True)
scene.render.filepath = out
bpy.ops.render.render(write_still=True)
print("WROTE " + out, flush=True)
if len(argv) == 4:
    scene.frame_set(cfg["frame0"])
    setup_scene.save_blend(argv[3])
