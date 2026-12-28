# RESUME: how to work on this

For whoever works on the code, people and agents. [README.md](README.md) says what the project is, where to see it and what each
folder is. The goal there comes first: one 3D world to walk through, with every shot a camera filming it.
Older notes: [`archive/docs/RESUME-history.md`](archive/docs/RESUME-history.md).

## The four shots

Make the first 20 seconds look like [`reference/original-gold-video.mp4`](reference/original-gold-video.mp4). What was measured in
it is in [`reference/shot-lists/`](reference/shot-lists).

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

Outputs in `out/climb/`: `labelled/generated-left_original-right_sheet.png`, `score.txt` (SSIM, pixel error,
colour offset), `<shot>.log`. `stills/` holds the same pictures without labels, for scoring.

No Docker, or no browser? `tools/local/climb.sh` does the same export, render and score on Linux in about a
minute (`tools/local/setup.sh` installs Blender 4.3 as a Python module). Scores are within 0.015 per shot of the
loop above and nothing is logged, so use it to iterate and compare only with its own baseline.

To judge how real things look, use large clean pictures, not the scoring stills (too small and noisy to show it):
`tools/local/look.sh out/look taxi crowd person shops facade traffic pavement` (cameras: `tools/ci/views/look_*.json`).
Never score those. Film materials live in `sandbox/living/look_*.py`, one file per part (see `look.py`).

Each turn:

1. Look at the sheet. Pick the biggest visible difference.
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

## Render on GitHub instead (several helpers at once)

`.github/workflows/render-views.yml` makes two kinds of picture:

- **To look at:** the four shots at their check frame, plus four free cameras
  (`tools/ci/views/`: street, overhead, harbour front, beside the tram), at 1280x640 and denoised. The free
  cameras catch changes that look right from one side only. Judge these, and show Ronnie only these.
- **Scoring only:** the check frames at 480x240, noisy, exactly as `climb.sh` renders them.

`tools/ci/render-good.sh out/look harbour:90 street:290` makes the good pictures on a plain x86 Linux machine.

The workflow runs on pushes to `climb/**` and `main` that touch the world or the render, on pull
requests, and by hand.

```sh
git switch -c climb/<topic> origin/main     # one branch per helper
git commit -am "<one change>" && git push -u origin HEAD
# ...start on the next change, but commit it only after judging this one...
tools/ci/fetch.sh climb/<topic>             # exit 3 = still going, ask again later
```

`fetch.sh` prints the commit it belongs to and the scores, and saves
`generated-and-original_sheet.jpg` and the single pictures in `out/ci-fetch/<branch>/`. It needs only `gh api`.

- Branches do not wait for each other. On one branch, a run in progress finishes and only the newest push
  behind it runs next.
- A run is 7 jobs and all branches share the account's limit, so with many helpers runs queue. Push changes worth judging, not every edit.
- The scores can be compared with `docs/climb-log.tsv`: `main` at the baseline gives the same four numbers.
  Add your own log line with the CI scores; `climb.sh` adds one by itself.
- If the view of a free camera is blocked by something new, move the camera in `tools/ci/views/`. They are
  not scored.

## See the live WebGL view

Blender is only one of the two views. `.github/workflows/live-views.yml` opens `living.html` in Chrome on GitHub (about
2 minutes, on pushes to `climb/**` that touch `src/living/`): the four shots, the walk button's view and two street
spots, each at two moments 1/3 s apart, with the cost of a frame and any page errors.

```sh
tools/ci/fetch-live.sh climb/<topic>        # exit 3 = still going; exit 1 = page errors, listed
```

It saves `out/ci-fetch/<branch>/live/generated_live_sheet.jpg` and every picture at full size. Rain streaks are about a
pixel wide: judge them in the full-size pictures. The spots are in `PAGES` in `tools/ci/live-views.mjs`.

## Labels

Everything shown to Ronnie carries a corner label, "Original" or "Generated", and says so in its file name.
`climb.sh` and the workflow do it by themselves, after scoring. For anything else, a video too:

```sh
docker run --rm -v "$PWD:/repo" -w /repo --entrypoint python3 ember3d-pil tools/label.py \
  out/film.mp4 out/film_generated.mp4 generated
# side by side, or original on top: --grid 2x1 (or 1x2) original generated, in reading order
```

Never label the file in `reference/` or a still that is still to be scored.

## What to change

| To change | Edit | Cost |
|---|---|---|
| Exposure, fog, lights, materials of one shot | `sandbox/blender/shots/opening_<shot>.json` (keys: `BASE` in `sandbox/blender/setup_scene.py`) | cheapest |
| Camera | `src/living/shots/opening_<shot>.json` (`pos`, `target`, `fov`) | cheap |
| Harbour, skyline, streets, map | `src/living/district/` (`harbour.js`, `far.js`, `crossing.js`, `child-map.js`, `streetlights.js`) | |
| The harbour on foot | `src/living/district/` (`sea.js` waves for shader and boats, `harbour-water-walk.js` the water's look, `city-night-walk.js` the far shore's lights and mist) | `test/sea.test.mjs` |
| People, umbrellas, ferry, traffic, rain | `src/living/actors/` | |
| The woman at the tram window | `sandbox/living/sim_rider.py` (cloth simulation, hair groom, her light; `--export` rewrites the browser copy `actors/window-rider.data.js`) | |
| Water on window glass (tram, windscreens) | `src/living/actors/rain-glass.js`, `sandbox/living/rain_glass.py` | |
| Night lighting | `src/living/lighting.js` | |
| Rain: falling drops, glow round lights | `src/living/actors/rain-fall.js` (constants and live view), `sandbox/living/rain_fall.py` (the same drops in Blender) | |
| Rain landing, dry places under roofs | `rain-splash.js`, `rain-cover.js`, `sandbox/living/rain_splash.py` | |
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

- **A branch is a one-off** (Ronnie, 2026-12-27), for parallel work or for a render, and it is cleaned up when its work is in
  `main` or its run is done. Cloud sessions can't delete branches (GitHub answers 403; don't look for another way). So keep to one
  branch per thread and one per kind of render, and use them again instead of making new ones. When one is finished, add it to
  `tram-film/finished-branches.txt` in the shared project folder, where Ronnie finds them all.
- Change the world or the render. **No grading the video, no per-shot 2D drawings or backdrops, no hacks
  that only work on a check frame.** The free walk view must keep working.
- The original is for measuring only: none of its pixels or audio as assets.
- Do not change the measurement (`tools/climb.sh` settings, `tools/measure/score.py`, the reference) to
  raise the score. If you must change it, rerun the baseline and say so in the log note.
- The renders use 4 samples, so they are noisy. More samples is not progress.
- Run everything in Docker, one climb at a time.
- This repository is public. No binaries in git: put videos and images on a release.
- CI: only GitHub's standard free runners, with all 4 of their CPUs, and as many at once as the account allows (20) while helpers
  still get some (Ronnie, 2026-12-27: more machines are fine within GitHub's terms). Nothing larger or paid, no way round the
  limits, no duplicate runs, and cancel runs that newer ones have overtaken. Never delete the Docker volume `ember3d-restore`.

## Walk the world

`src/living/walk.html` is the world on foot: WASD or arrows, mouse to look, Shift to hurry, 1 to 8 to jump to a place. It
runs the simulation live (`sim/live.js`), so it needs no tape and never loops; people go round the visitor and cars stop.

- **To open it:** `cd src/living && npm install && npx -y http-server -p 8931 -c-1`, then `http://localhost:8931/walk.html`
  (`?at=harbour`, `pier`, `alley`, `plaza`, `tram`, `market`, `teahouse` starts there).
- **As one file to double-click:** `tools/walk/bundle.mjs` (needs esbuild) writes a single HTML file of about 5 MB.
- **Pictures:** every push to `walk/**` or `climb/walk*` photographs the spots in `src/living/qa/spots/` in Chrome;
  `tools/walk/look.sh <branch>` fetches them, with the checks of keys, mouse and frame time.
- **Picture quality:** `src/living/quality.js` has one table with three presets (low, medium, high = the full picture). It is chosen before
  anything is built: `?quality=`, else what the visitor chose last (G key, or the start screen), else a guess at the graphics card. `Q` is what
  was settled at the start (textures, number of people, rain), `LIVE` / `LIVE_U` what can change while walking. The governor in `lighting.js`
  goes down the ladder of the preset, and at most one preset, without compiling anything in one go. The tools that take pictures get `high`.
  Only high measures four samples a point (half the cost of a crowded view; two samples cost the same in software drawing and blur small signs);
  medium and low draw one and smooth the edges in one pass (`walk-lens.js`). In the first three seconds the governor steps down after a dozen slow
  frames, and the page says so in one line; G puts it back up.
  **Never let the number of visible lights change on foot:** three.js then compiles every material again. Small lamps of places and vehicles
  are ordinary `PointLight`s in the scene, but `lighting.js` (`smallLamps`) hides them and lends a fixed few to the nearest.
  `qa/walk-frame.mjs` (job `frame`) prints one table of what a drawn frame costs; `qa/walk-cost.mjs --quality low` counts it in node.
  `qa/walk-gl.mjs --walk 60` runs the real page in node against a stand-in graphics card: programs compiled, which only after the start,
  frames above 12 ms and why (`--programs`, `--garbage`, `--cpu`).
- **Places between the shots:** `district/places.js` lists them (`place-harbourfront.js`, `place-lanes.js`,
  `place-tramstreet.js`, `place-mainroad.js`, `place-interiors.js`), and `district/locals.js` draws the people who have something to do there. The recorder does not load
  them, so the shots' walkers stay the same.
- **What blocks a walker** is read from the visible geometry (`camera/solids.js`): no boxes to write by hand. Transparent
  things and `userData.passThrough` do not block. `node qa/solid-audit.mjs` lists traps and open edges.

The recorded world with a time slider is still at `living.html?free=1&tape=./out/opening20` (`node record.mjs --story
story/opening20.json --out out/opening20` first). `?shot=opening_harbour` (and so on) shows a shot camera.

## The world as files for Ronnie

`tools/world/build.sh <out dir>` writes three files (about 10 minutes, no Docker, no browser):

- `harbour-world.html`: double-click. "Look around" (`fly-page.js`, `camera/fly-mode.js`) turns, zooms and flies anywhere, jumps to the places and
  runs the four film cameras; "Walk" is the walk above. New assets loaded by `fetch` must sit in `assets/`.
- `harbour-world.blend`: the whole district with 20 s of traffic and crowd. Film cameras sit on the timeline markers. `tools/world/blend.py`
  takes its materials from `sandbox/living/look*.py`; rain is left out, and the 170 people with a job stand still.
- `harbour-district.glb`: the models for any other 3D program, without the lights of the night.

Both files have the walkers' town (`WALKING`). What only a shader can show belongs behind `SHADED` (`district/walking.js`) instead, with
the film's plain material as the other way: in a file it comes out white. The film's tram, with its window passenger, stays beside the
walkers' one and is switched on for the tram camera (`tram-walk.js`, `userData.filmTram`).

`.github/workflows/world-files.yml` builds the page after each merge and tries it in Chrome from disk with real clicks;
`tools/ci/fetch-world.sh <branch>` fetches its pictures. Build and send the files again after a merge that changes the look.

## Full film (after real gains)

`.github/workflows/film.yml` renders the film through the four opening cameras at 1920x960, or only one shot, joins the
frames and adds the sound of `tools/sound/sound.py`. It needs no branch of its own:

```sh
id=$(tools/ci/film.sh film)             # all of it, frames 0-599, from main; or one shot: harbour, crossing, map or tram
tools/ci/film.sh tram@590-592 climb/x   # a few frames, from another branch
tools/ci/film.sh harbour main 640x320  # small and quick, to look at movement
tools/ci/fetch.sh --film $id            # exit 3 = still going
```

It writes `opening20_<shot>_generated.mp4` and `opening20_<shot>_original-top_generated-bottom.mp4`, both labelled. Size and
samples are at the top of the workflow. One run at a time, on at most 14 jobs, so the helpers' renders keep room.
Watch it move: flicker, popping and jumps at the cuts do not show in the check frames.

The last full draft (before per-shot exposure, brightened in the video) is on the pre-release
[`opening20-2026-12-27`](https://github.com/RONNCC/ronncc-expt-ember-1.1-3d-render/releases/tag/opening20-2026-12-27).
