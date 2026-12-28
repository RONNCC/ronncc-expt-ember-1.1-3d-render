# Rebuild of the reference film (first 20 s)

> Archived. An earlier, flat version from December 27, drawn shot by shot. The current work is the 3D world in
> [`src/living/`](../../src/living), and the film's sound now lives in [`tools/sound/`](../../tools/sound). Run the commands below
> from `archive/`.

`python3 rebuild/render.py --out film.mp4` (needs Python with numpy and Pillow, ffmpeg and a Chinese font such as fonts-noto-cjk).
The sound is synthesised by `sound.py` (no audio from the reference is used).
`--stills 90,300` writes single frames. Compare against `../reference/original-gold-video.mp4`.

| Shot | Time (s) | File |
|---|---|---|
| A harbour | 0 - 6.27 | `shot_a_harbour.py` |
| B crossing from above | 6.27 - 13.5 | `shot_b_umbrellas.py` |
| C child's map | 13.5 - 19.5 | `shot_c_map.py` |
| D street behind a grey-haired person | 19.5 - 20 | `shot_d_street.py` |

`PUBLISH`: changing this file on the branch `duet/rebuild` rendered it on GitHub (`docs/ci/publish-rebuild.yml`) and put `rebuild-first20s.mp4` on the release.

The harbour hills and city are modelled in Blender (`blender/harbour.py`, official `bpy` package) and kept as
`plates/harbour_city.png`, so rendering the film does not need Blender.
