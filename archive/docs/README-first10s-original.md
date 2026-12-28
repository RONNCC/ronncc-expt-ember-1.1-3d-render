# Recreated first 10s — README

Deliverable: `recreated_first10s.mp4` — 1280×640, 30 fps, 300 frames, 10.000 s, h264, silent.

Source: `output_progressive_…mp4` (1280×640, 30 fps, 122.77 s). First 10 s = 2 shots:
harbour skyline ferry (0–6.267 s) → hard cut → top-down crosswalk red-umbrella pull-back (6.267–10 s).
See `SHOTLIST.md` for frame-accurate measurements (from `SHOTLIST-SCOUT.md`, adopted in `PLAN.md` §10).

## Method
Single procedural Python script (`render_first10s.py`), numpy + Pillow only — no stock,
AI-gen, or reference pixels as assets. Deterministic seed 1723.
- Shot 1: layered 2.5D planes (gradient sky + fractal storm clouds, misty ridge polygons,
  seeded skyline+window speckle, two hero towers, red Ferris wheel, animated water
  ripples/reflection flicker, ferry sprite with wake, foreground pole exiting 0–1.5 s), pan+push parallax.
- Shot 2: world-space ground texture (wet asphalt, 22°-from-vertical gold stripes, manhole,
  puddle sheen, warm reflection wash), seeded muted umbrella crowd (8-gore shaded octagons),
  hero red `#D32A21` tracking scout path/Ø curve, camera = growing crop window (pull-up),
  rain streaks + splash rings, vignette+grain both shots.
Frames pipe as rawvideo rgb24 into ffmpeg libx264 crf16 yuv420p (silent).

## Re-render
```
cd recreated-first10s
python3 render_first10s.py --stills 0 2 5 6.5 8 9.5 --outdir stills   # check frames
python3 render_first10s.py --mp4 recreated_first10s.mp4               # full 300f (~15 s + build)
ffprobe -v error -show_entries stream=width,height,avg_frame_rate,nb_frames,duration recreated_first10s.mp4
```
Requires python3 + numpy + Pillow + ffmpeg. No other deps.

## Sandbox deviation (NEEDS YOU)
Railway sandboxes A/B are DESTROYED (0 active, verified:
`railway sandbox list -p 791b245a… -e 66d24e0e…` → "No active sandboxes (39 destroyed)").
Per standing rule agents must not create sandboxes, so this render ran **locally on the Mac**
(2D numpy/Pillow work; no e2e/browser stacks). Deviation approved by orchestrator GO instruction.
**NEEDS YOU: recreate Railway sandbox A (`4463940d-84c1-4545-aa35-33d1b9f0cdd4`) or
B (`1dbd0bc8-fc11-44cc-95d1-f564471cfc09`) manually** in project `791b245a-ca0c-41dd-9f48-b3962757954c`,
env `66d24e0e-a7b6-4646-b963-93668da251a3`, for any future heavy render work.

## Fidelity gaps (honest)
Composition, palette, camera, hero/ferry timing match measured reference; texture is flat
stylised illustration vs source photoreal render (skyline density, water, wet-ground
microtexture, canopy fabric, legs/feet detail are simplified). Red reflection smear under
hero reads as a flat ellipse. See PLAN.md §7.
