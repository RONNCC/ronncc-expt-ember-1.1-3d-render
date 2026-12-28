# sandbox: the Blender side

| Folder or file | What it is |
|---|---|
| [`living/`](living) | **Films the 3D world in Blender.** Start with `blender_living.py`. Light and materials are in `look_*.py`, rain in `rain*.py`, the wet road in `wet_ground.py`. Guide: [BLENDER-LIVING.md](living/BLENDER-LIVING.md) |
| [`blender/`](blender) | The scene setup that `living/` builds on (`setup_scene.py`), and the settings of each shot (`shots/opening_*.json`). The reports and the other shots here belong to the older film set |
| [`pil/`](pil) | A small Python image that labels and scores pictures |
| [`checkpoint.sh`](checkpoint.sh), [`restore-checkpoint.sh`](restore-checkpoint.sh), [`checkpoint-schedule/`](checkpoint-schedule) | Daily backup of old renders from Ronnie's Mac to GitHub releases. The Mac runs `checkpoint.sh` at this path, so don't move it. Guide: [CHECKPOINTS.md](CHECKPOINTS.md) |

The folders for older versions are in [`archive/sandbox/`](../archive/sandbox).
