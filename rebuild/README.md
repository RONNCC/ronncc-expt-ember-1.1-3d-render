# Rebuild of the reference film (first 20 s)

> An earlier, flat version from December 27, drawn shot by shot. Don't extend it: the current work is the 3D world in
> [`src/living/`](../src/living). It is still here because the film uses its sound (`sound.py`, `sound_levels.txt`).

`python3 rebuild/render.py --out film.mp4` (needs Python with numpy and Pillow, ffmpeg and a Chinese font such as fonts-noto-cjk).
The sound is synthesised by `sound.py` (no audio from the reference is used).
`--stills 90,300` writes single frames. Compare against `reference/original-gold-video.mp4`.

| Shot | Time (s) | File |
|---|---|---|
| A harbour | 0 - 6.27 | `shot_a_harbour.py` |
| B crossing from above | 6.27 - 13.5 | `shot_b_umbrellas.py` |
| C child's map | 13.5 - 19.5 | `shot_c_map.py` |
| D street behind a grey-haired person | 19.5 - 20 | `shot_d_street.py` |

`PUBLISH`: change this file on `duet/rebuild` to render on GitHub and put `rebuild-first20s.mp4` on the release.

The harbour hills and city are modelled in Blender (`blender/harbour.py`, official `bpy` package) and kept as
`plates/harbour_city.png`, so rendering the film does not need Blender.
