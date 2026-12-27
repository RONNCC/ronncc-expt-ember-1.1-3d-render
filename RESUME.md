# RESUME — keep hill-climbing the opening 20 seconds

This file is the whole brief. Older notes: [`docs/RESUME-history.md`](docs/RESUME-history.md).

## Goal

**One persistent 3D world that can be walked through later, with people doing things in it.** Each shot is
a camera filming that world. Make the first 20 seconds look like
[`reference/original-gold-video.mp4`](reference/original-gold-video.mp4).

| Shot file (`opening_…`) | Frames | Content | Check frame |
|---|---|---|---|
| `harbour` | 0-187 | Harbour at night, ferry crossing | 90 |
| `crossing` | 188-404 | Crossing from above, one red umbrella | 290 |
| `map` | 405-584 | Child's treasure map | 480 |
| `tram` | 585-599 | Behind a grey-haired woman at a tram window | 592 |

## The loop

Needs Docker and about 2.5 minutes per run (arm64 Mac). Missing images are built on the first run.

```sh
tools/climb.sh "what I changed"
```

It bakes the tape, exports the four scenes, renders the four check frames in Blender, scores them and
appends one line to [`docs/climb-log.tsv`](docs/climb-log.tsv). The same code gives identical scores.

Outputs in `out/climb/`: `stills/sheet.png` (yours left, original right), `score.txt` (SSIM, pixel error,
colour offset), `<shot>.log`.

No Docker, or no browser? `tools/local/climb.sh` does the same export, render and score on Linux in about a
minute (`tools/local/setup.sh` installs Blender 4.3 as a Python module). Scores are within 0.015 per shot of the
loop above and nothing is logged, so use it to iterate and compare only with its own baseline.

Each turn:

1. Look at `sheet.png`. Pick the biggest visible difference.
2. Make **one** change.
3. Run the loop. Look at the new sheet.
4. Keep or reject:
   - Keep if mean SSIM rose by 0.002 or more, no shot fell by more than 0.005, and the sheet is not worse.
   - SSIM here is **grayscale** and coarse. If the picture is clearly closer (colour, shape) and mean SSIM
     fell by less than 0.005, keep it and say so in the commit. Pixel error and colour offset should improve.
   - Reject if the picture is worse, even when the number rose. Revert with `git checkout -- src sandbox`
     (delete new files yourself). Leave the log line, so nobody retries it.
5. After a keep, commit the change and the log, and push.

Repeat until your budget runs out. After 5 rejects in a row on one item, take the next one. Work on a
branch; open a PR and merge it when `living-tests` (`test`, `determinism`) is green.

## What to change

| To change | Edit | Cost |
|---|---|---|
| Exposure, fog, lights, materials of one shot | `sandbox/blender/shots/opening_<shot>.json` (keys: `BASE` in `sandbox/blender/setup_scene.py`) | cheapest |
| Camera | `src/living/shots/opening_<shot>.json` (`pos`, `target`, `fov`) | cheap |
| Harbour, skyline, streets, map | `src/living/district/` (`harbour.js`, `far.js`, `crossing.js`, `child-map.js`, `streetlights.js`) | |
| People, umbrellas, ferry, traffic, rain | `src/living/actors/` | |
| Night lighting | `src/living/lighting.js` | |
| Blender look of the living world (wet ground, rain) | `sandbox/living/blender_living.py` | |

## Backlog (biggest first, from the baseline sheet)

1. **Harbour:** mountains are pale and washed out; they should be dark and hazy. The fog is a hard white
   band. The sky is flat black; the original is cloudy. The skyline is sparse, with little city glow.
2. **Crossing:** the road needs wet reflections and warm light. Umbrellas are flat discs: add ribs and
   sheen, and more pale ones. The white line and red car at top right are not in the original.
3. **Tram:** too bright. The head is a smooth ball; it needs hair. The street outside needs depth and
   red and green vertical neon signs.
4. **Map:** too bright. The paper fills less of the frame and is flatter than the original; lettering and
   drawings should look hand-drawn.

## Rules

- Change the world or the render. **No grading the video, no per-shot 2D drawings or backdrops, no hacks
  that only work on a check frame.** The free walk view must keep working.
- The original is for measuring only: none of its pixels or audio as assets.
- Do not change the measurement (`tools/climb.sh` settings, `tools/measure/score.py`, the reference) to
  raise the score. If you must change it, rerun the baseline and say so in the log note.
- The renders use 4 samples, so they are noisy. More samples is not progress.
- Run everything in Docker, one climb at a time.
- This repository is public. No binaries in git: put videos and images on a release.
- CI: no runners larger than 2 vCPU. Never delete the Docker volume `ember3d-restore`.

## Walk the world

After one `tools/climb.sh` run (it builds the image):

```sh
docker run --rm --name ember-walk -p 127.0.0.1:8931:8931 -v "$PWD/src/living:/src:ro" ember3d-climb-living \
  sh -c 'cp -r /src/. . && node record.mjs --story story/opening20.json --out out/opening20 && npx -y http-server -p 8931 -c-1'
```

Open `http://localhost:8931/living.html?free=1&tape=./out/opening20` (WASD or arrows, drag to look).
`?shot=opening_harbour` (and so on) shows a shot camera.

## Full film (after real gains)

The loop renders single frames. For the film, run the Blender command in `tools/climb.sh` with a frame
range instead of one frame (`0-187`, `188-404`, `405-584`, `585-599`), join the four mp4s, and add sound
from `rebuild/sound.py` (`sound.write(path)`; ffmpeg `-c:v copy -c:a aac -shortest`). This exact range
command has not been run yet.

The last full draft (before per-shot exposure, brightened in the video) is on the pre-release
[`opening20-2026-12-27`](https://github.com/RONNCC/ronncc-expt-ember-1.1-3d-render/releases/tag/opening20-2026-12-27).
