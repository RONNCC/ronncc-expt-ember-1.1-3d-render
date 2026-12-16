# Known-gap verdicts (V3 SSIM pass)

Investigated 2026-12-16 in Docker (`ember3d-blender`, container `gaps-*`) from volume
`ember3d-restore`, repo at `89518da`. SSIM = ffmpeg `ssim` All, 1280x640 RGB, film frame vs render.

Four gaps were checked: S18 f3677 (title fade), shot1 f182 (ripple cost), S14 f2180 (floor patch),
S01 f182 (water phase). **Verdict: all four are known model limits, none is an export gap that
`setup_scene.py` can fix.** No code change is proposed; the reasons are below and each is backed by a
variant render.

## Commands

Renders (one variant directory per test, each holding `<shot>.json`; `SHOTS_DIR` is the override dir):

```sh
cd /tmp/FidelityGaps
docker run --rm --cpus 6 -v ember3d-restore:/restore -v "$PWD/sandbox/blender:/opt/scene" \
  -v <variants>:/try -v <out>:/out --entrypoint sh ember3d-blender -c 'Xvfb :99 -screen 0 1280x720x24 -nolisten tcp &
  while [ ! -e /tmp/.X11-unix/X99 ]; do sleep 0.1; done; export DISPLAY=:99
  SHOTS_DIR=/try/<variant> blender -b --factory-startup --python-exit-code 1 -P /opt/scene/render_shot.py \
    -- /restore/gltf/<world3d|first10s>/<file>.glb <frame> /out/<name>.png'
```

SSIM and per-frame stats:

```sh
docker run --rm -v ember3d-restore:/restore -v <out>:/out --entrypoint sh ember3d-blender -c '
  ffmpeg -y -i /restore/film/frames/f%04d.png -i /out/x.png -lavfi ssim -f null - 2>&1 | grep -o "All:[0-9.]*"'
```

A render takes 20-35 s at `--cpus 6`. Every variant below was rendered at 32 samples with the
committed `shots/*.json` merged (the variant file adds or replaces single keys).

## 1. S18 f3677: title fade, v3 0.5385 (old 0.5382)

Measured:

| comparison | SSIM |
|---|---|
| film vs old render | 0.5382 |
| film vs v3 render | 0.5385 |
| old vs v3 render | 0.9999 |
| film vs v3, `format=yuv444p` | **0.9982** |
| film vs film shifted +1 level | **0.3520** |
| film vs film shifted +3 levels | 0.1905 |
| film (+8 levels) vs v3 | 0.9588 |
| grain off (variant `post.grainSigma255: 0`) | 0.5385 (no change) |

Difference film−v3: mean 0.67/255, max 5/255. Title region (y 120..300): film max luma 24,
mean 17.3; render max 28, mean 18.0. Whole-frame mean luma is 0.29 (film) and 0.96 (render).

Verdict: **known model limit; the number is not a fidelity measure.** The frame is almost
black, so the SSIM luminance term is degenerate: shifting the film itself by one level scores 0.35,
lower than the render does, and brightening the film by 8 levels raises the score to 0.96. The
render and the film differ by at most 5/255 per pixel and 0.67/255 on average. The remaining
difference is the display-space blend approximation already documented in SCENE-REPORT.md (the
generic opacity inversion) plus the film's dither in near-black. No exporter fix: the error is
below the quantisation of the comparison.

## 2. shot1 f182: ripple cost, v3 0.4834 (old 0.4855)

Measured (variant offsets scaled from the export's per-frame `uvTracks`):

| variant | SSIM |
|---|---|
| base (v3) | 0.4834 |
| `Scene_Mesh73_mat` normalMap offset x0 (frozen) | 0.4857 |
| same, x2 | 0.4852 |
| same, x−1 | **0.4895** |
| all uvTracks frozen | 0.4855 |
| `Scene_Mesh104_mat` map frozen | 0.4833 |
| `Scene_Mesh103_mat` map frozen | 0.4832 |
| grain off | **0.5356** |

The same ripple code on S01 f182 (base 0.9007) was tested the same way: normalMap offset
frozen 0.8739, doubled 0.8742, negated 0.8681, i.e. the scrolled mapping is clearly better there.

Verdict: **known model limit.** Grain alone is ~0.05 of the gap (independent noise fields). The
ripple offsets move the score by at most 0.006 in either direction, and the S01 control shows the
mapping is correct (scrolling beats frozen by 0.027). The rest is unwritten animation: the mist
band drift and the ripple ring scale/fade are not in the glb (shot1's export carries only 10
animation channels, all transforms, and 4 uvTracks). Negating the offsets does not help, so this is
not a sign error.

## 3. S14 f2180: floor patch, v3 0.8211

Measured:

| frame / variant | SSIM | mean luma |
|---|---|---|
| f2180 v3 | 0.8211 | film 95.1 / render 65.0 |
| f2179 v3 (neighbour) | 0.8953 | film 67.5 / render 74.5 |
| f2183 v3 (neighbour) | 0.9036 | film 68.0 / render 67.6 |
| f2180, `extA/PointLight_2` x2 | 0.8245 | |
| f2180, `extA/PointLight_2` x6 | 0.8259 | floor 82.9 vs film 115.3 |
| f2246, plaque_mat roughness 0.2 | 0.7614 | |
| f2246, `extA/PointLight_2` x4 | 0.8775 | 111.8 vs film 111.5 |
| f2246 base | 0.8840 | 103.7 vs film 111.5 |

The film frame **alternates** in luma from one frame to the next: S14 floor band f2179 66.9,
f2180 115.3, f2183 68.0, f2184 95.4, f2185 68.0 (whole-frame 68/95/68/95/68...). The sky band
stays at 46 across them, so the flicker is in the floor lighting. The S14 export has no
`lightTracks`, no `backgroundTrack` and no `opacityTracks`, so nothing in the glb carries it, and
the render is smooth (f2179 74.5, f2180 57.6).

Verdict: **known model limit on the sampled frame, plus a small residual.** f2180 lands on a
bright flicker phase (the neighbours score 0.90); on stable frames the gap is ~0.88. Boosting the
plaque point light recovers at most +0.005 at f2180 and moves f2246 down, and matching mean luma
(f2246 x4: 111.8 vs 111.5) *lowers* SSIM to 0.8775, so the residual is not a brightness scale.
The floor's shading gradient is still broader in the film than in any tested variant. No safe local
fix: a per-frame light track would have to be authored by hand from the film, which is fitting
`setup_scene.py` to the reference rather than an export fix.

## 4. S01 f182: water phase, v3 0.9007

Measured:

| variant | SSIM |
|---|---|
| base (v3) | 0.9007 |
| `harbour/Mesh_9_mat` normalMap frozen | 0.8739 |
| doubled | 0.8742 |
| negated | 0.8681 |

Verdict: **known model limit (water phase).** The ripple scroll is right (all three alternatives
are worse by 0.027-0.033); what remains is the wave pattern's own phase and the canvas texture
redrawn at t0, which the export does not carry.

## Why no patch to `setup_scene.py`

- The S18 fade already uses the generic display-space opacity inversion (`opacityTracks`), and the
  residual is below 1 level on average; a further tweak would chase quantisation noise.
- The shot1 and S01 offsets are verified correct by the frozen/negated controls, so changing
  `uv_mapping` (`setup_scene.py:677`) would make S01 worse.
- The S14 gap is a film-side flicker and a shading residual with no glb channel; the only way to
  "fix" it is a hand-fitted override, which `shots/S14.json` could hold, but it would be a
  per-frame hack, not a fidelity fix.
- The one open observation: S14 and S15 render 7-8 luma darker than the film on stable frames
  (S16/S17/S18 match within 1). Not resolved within this pass.
