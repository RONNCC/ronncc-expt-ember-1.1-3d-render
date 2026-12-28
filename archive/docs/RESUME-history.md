> Archived handoff notes. Partly out of date, with the paths of that time. The current worklist is [RESUME.md](../../RESUME.md).

# RESUME — handoff for a fresh agent

Written 2026-12-15 against `main` @ 4d7fed2. Paths marked **(pending)** were not on `main` at writing time. Verify status with `git log --oneline -40` and `gh release list`.

## Handoff, 2026-12-27 (read this first)

### The goal (Ronnie, 2026-12-27)

**One persistent 3D world that can be walked through later, with people doing things in it.**
Each shot is a camera filming that world. Flat per-shot drawings, or a 3D backdrop pasted into a 2D
frame, are not what is wanted.

The film to match: [`reference/original-gold-video.mp4`](../../reference/original-gold-video.mp4) (1280x640, 30 fps,
122.8 s, with sound). Current scope: its first 20 seconds, which are:

| Frames | Shot |
|---|---|
| 0-187 | Harbour at night, ferry crossing |
| 188-404 | Crossing from above, one red umbrella |
| 405-584 | Child's treasure map |
| 585-599 | From behind a grey-haired person at a tram window (SHOTLIST.md: an elderly woman; the shot runs on to 719) |

Camera and content measurements per shot: `SHOTLIST.md`, `SHOTLIST-SCOUT.md`, `SHOTLIST-60.md`.

### What exists

| Path | What it is | Checked? |
|---|---|---|
| `src/living/` | Persistent three.js world with crossing, shop street, harbour, walking people, tram, traffic, weather, props physics, deterministic tape, free camera, shot files, glTF export; the opening pass adds the child-held map and tram-window figure | Earlier CI passed at `32690eb`; cut, director and walk tests passed on the opening pass (2026-12-27), full suite not rerun |
| `sandbox/living/blender_living.py`, `BLENDER-LIVING.md` | Films that world in Blender from a glTF (EEVEE clip, Cycles stills) | Filmed all 600 frames of the opening on 2026-12-27 (Cycles, 2 samples, 480×240) |
| `src/world3d/` | Older 3D sets for the whole original: harbour and ferry, crossing, map table (`props3d.js`), tram interior with a person (`tram3d.js`). One coordinate frame with a zone per shot and visibility rules (`WORLD-CONTRACT.md`), staged for cameras, not for walking | Not run or reviewed on 2026-12-27 |
| `rebuild/` | Flat 2D drawing of each of the four shots. **Wrong approach for the goal** | Renders; reference only |
| `rebuild/blender/`, `rebuild/plates/` | Blender harbour backdrop and person, rendered as flat plates. Not world geometry, though the facade, fog and strand-hair code may be reusable | Renders with `bpy==5.3.1` |
| `tools/measure/` | Scripts that compare a video with the original (score, alignment, stripes, tone, sharpness, sound) | Score and grade fit run; the others were used earlier in their temporary form |
| `docs/ci/render-4k.yml` | The GitHub Actions job that rendered the 4K film. Copy into `.github/workflows/` on a branch to use it | Ran on 2026-12-27; inactive here |

### Current handoff — opening 20 seconds (2026-12-27)

The active opening cut uses four shot files in `src/living/shots/`: `opening_harbour`
([0,188)), `opening_crossing` ([188,405)), `opening_map` ([405,585)),
and `opening_tram` ([585,600)). Bake its deterministic tape from the repo root:

```sh
cd src/living
node record.mjs --story story/opening20.json --out out/opening20
```

Walk the world at `living.html?free=1` (WASD or arrows; drag to look). Shot URLs use
`?shot=opening_harbour`, `?shot=opening_crossing`, `?shot=opening_map`, or
`?shot=opening_tram`; `?shot=opening_…` selects the opening tape by default.
An explicit `?tape=<base>` overrides that default.

Validate the edit list before rendering:

```sh
node cut.mjs --edl edits/opening20.json --validate
```

It describes a 600-frame, 20-second, 30 fps cut: harbour [0,188), crossing [188,405),
map [405,585), tram [585,600). Bake one glTF per shot with `export-gltf.mjs` and
render through Blender; the reproducible Cycles preview path is in
`sandbox/living/BLENDER-LIVING.md`.

The opening reuses five scene elements: street/crossing, crowd and hero,
tram/track, harbour/ferry, and night weather/lighting. The child-held map and
figure at the tram window are additions for this opening pass, not reused elements.
The earlier production todo below is historical and is not the current task list.

### Where the draft differs from the original

SSIM per shot of the rendered draft, after a video-level `gamma=1.45` on frames 0–584 only:
harbour 0.239, crossing 0.230, map 0.151, tram 0.145.

The draft videos and comparison images are on the pre-release
[`opening20-2026-12-27`](https://github.com/RONNCC/ronncc-expt-ember-1.1-3d-render/releases/tag/opening20-2026-12-27).
`opening20-final-sound.mp4` has the sound from `rebuild/sound.py` muxed in (synthesised,
no original audio; `sound.write(path)`, then ffmpeg `-c:v copy -c:a aac -shortest`).

**Exposure, changed after the draft was rendered:** `sandbox/blender/shots/opening_{harbour,crossing,map}.json`
set it per shot (2.96, 4.725, 2.47; was 1.25). Checked on one frame each (90, 290, 480;
4 samples), mean RGB render vs original: harbour 68,85,95 vs 68,84,94; crossing
58,58,53 vs 69,64,56; map 153,146,123 vs 132,130,113. The 600 frames have **not** been
re-rendered with it; drop the video gamma when you do. The file name must be the full
shot name (`blender_living.py` sets the shot key), and tram has no override.

Open gaps, biggest first:

- Harbour at the new exposure: mountains are washed pale and the fog reads as a hard white
  band. Fix in scene lighting and fog, not with exposure. Also haze, city glow, ferry detail
  and wet-street reflections.
- Noise: the preview used 2 samples with no denoiser (`still` mode denoises; `clip` does not).
- Draft is 480×240; the shot files ask for 1280×640.
- Figures and umbrellas are simple shapes.

### Historical todo (2026-12-15)

This list records proposed work from the earlier pause; it is historical, not the current worklist.
1. Run `src/living` and open its viewer. Compare it with the original's four shots and list what is missing.
2. Decide how much of `src/world3d` (models, measured cameras) to move into `src/living` rather than rebuild.
3. Add the four shot cameras as `src/living/shots/*.json`.
4. Add what they need: matching skyline and ferry, umbrella crowd with the red one, the map held by a child, a tram
   interior with the person at the window.
5. Add street-level walking to the viewer (today it only orbits).
6. Film the shots in Blender from the same world and tape, with rain, haze and glass; compare with `tools/measure/`.

- Do not keep improving `rebuild/`: a better score there is not progress on the goal.
- Do not use the original's pixels or audio as assets. It is for measuring only.
- `rebuild/PUBLISH`, changed on branch `duet/rebuild`, overwrites the rebuild clips on release `living-world-2026-12-18`.
- Unmerged: branch `duet/round5-original` (cars and two shot framings put back to the first release's, 3 files).
  `fix/m2-splash-rings` was not looked at.
- Everything below this handoff was written 2026-12-15 and 16 and is partly out of date.
- This repository is public.

## 1. Vision

Films are camera shots / pan-throughs through a **persistent simulated 3D world** (people moving, physics, weather), re-renderable later at higher resolution — instead of one-off video generation.

Approved approach **A**: evolve the three.js world into a living world in `src/living/`. Blender is the hi-res offline renderer. The legacy 18-shot film is inspiration only.

**M1 milestone:** crossing + shop street alive (crowd, rain, tram, cars, props physics) plus a NEW shot `umbrella_crane`, rendered as a browser preview and as 4K Cycles.

## 2. Where everything is

| What | Path |
|---|---|
| Legacy film set | `src/world3d/` (viewer: `src/world3d/Dockerfile`) |
| Restore lanes | `sandbox/film`, `sandbox/pil`, `sandbox/first10s`, `sandbox/v1`, `sandbox/tools` |
| glTF exporters | `src/world3d/export-gltf.mjs`, `src/world3d/export-gltf-page.js`, `src-3d-first10s-sandbox/export-gltf.mjs` |
| Blender pipeline | `sandbox/blender/` — `setup_scene.py`, `render_shot.py`, `assemble_film.py`, `shots/*.json` overrides, `shards/*.md` reports, `BLENDER-GUIDE.md` |
| Living world | `src/living/` — design doc `docs/superpowers/specs/2026-12-15-living-world-design.md`; `sim/` (core, tape), `actors/` (pedestrians, weather, props), `camera/shot.js`, `shots/umbrella_crane.json`, `player.js`, `record.mjs`, `render-shot.mjs`, `test/` |
| Living district | `src/living/district/` incl. `crossing.js` + navmesh **(pending)** |
| Harbour merge note | `src/living/MERGE.md` **(pending)** |
| Living CI | `.github/workflows/` **(pending)** |
| Checkpoints | `sandbox/CHECKPOINTS.md`, `sandbox/restore-checkpoint.sh`, `sandbox/checkpoint.sh` **(pending)**; release `checkpoint-2026-12-15` **(pending)** |
| 3D release packaging | `sandbox/package-3d-release.sh` (dry-run default; `--publish`) |
| Restore/build docs | `sandbox/README.md` |

Releases: `v1.0.0-full-film`, `v2.0.0-rebuild`, `artifacts-2026-12-13`; `v2.1.0-3d-assets` **(pending)**.

Non-git state: Docker volume `ember3d-restore` (mount `/restore`): `film/`, `pil/`, `first10s/`, `v1/`, `tools/`, `gltf/world3d`, `gltf/first10s`, `gltf-next/` (v3 staged glbs), `blender/blend/*.blend` (20), `blender/compare/*.png`, `blender-next/film/film_master.blend` + `glint/`, `living/`. Host copy of glbs: `~/Downloads/ember3d-gltf/`.

## 3. Status (as of writing)

| Item | State |
|---|---|
| Restore lanes | DONE |
| Per-shot glTF export + v2 extras | DONE |
| Blender per-shot blends S01–S18 + shot1/2 | DONE (SSIM tables in `sandbox/blender/shards/*.md`; S05 night sky after f877 awaits v3) |
| `film_master.blend` (blender-next, from v2) | DONE |
| L1 sim core/tape, L3 pedestrians, L5 weather, L8 props | DONE |
| L6 player + umbrella_crane + render-shot | Landed (fc8e523, 037017d, 93ac9e9); confirm no follow-ups |
| GlintOverride S16 | Landed 4d7fed2; S17 in flight |
| BlenderSetupV3 (uvTracks, lightProps/falloff, billboard sprites, display-space opacity, hemi colour tracks; staged glbs `/restore/gltf-next` @4aec726 incl. leaves split + bg/hemi tracks) | IN FLIGHT |
| L2 district crossing.js + navmesh (blocks integration) | IN FLIGHT |
| L4 traffic/signals | IN FLIGHT |
| L7 tape → glTF → Blender 4K | IN FLIGHT |
| ShotLibrary (rigs + 4 shots) | IN FLIGHT |
| HarbourDistrict (+ferry, MERGE.md) | IN FLIGHT |
| LivingCI workflow | IN FLIGHT |

## 4. Next steps, in order

1. After L2 + L4 + L6 land: **M1 integration agent** — record a 60 s tape twice (identical `tapeHash`), run all `src/living` tests, render the `umbrella_crane` preview mp4, fix cross-lane mismatches.
2. L7: 4K Cycles stills + EEVEE clip.
3. **GO-OVERWRITE:** swap `/restore/gltf-next` → `gltf`, rebuild the `ember3d-blender` image, regenerate all 20 blends with the v3 setup in ~4 shard agents, rebuild `film_master`, re-measure SSIM vs the shard tables.
4. Publish `v2.1.0-3d-assets` (`sandbox/package-3d-release.sh --publish`).
5. Merge harbour district (decision in `src/living/MERGE.md`), add more shots.
6. Rerun `sandbox/checkpoint.sh`.

## 5. Rules for agents

- Docker for all installs and runs; containers named `<agent>-<n>`; `--cpus 2 --memory 4g` (limited compute).
- CI: only `blacksmith-2vcpu-ubuntu-2404` runners.
- Standard libraries; no binaries in git (release assets only).
- Clean up containers/files you create. Never delete volume `ember3d-restore`.
- The Railway sandbox project no longer exists.
- Others push to `main` concurrently: `pull --rebase`, never force-push.

## 6. Resume from a blank machine

```sh
git clone https://github.com/RONNCC/ronncc-expt-ember-1.1-3d-render
cd ronncc-expt-ember-1.1-3d-render
sandbox/restore-checkpoint.sh checkpoint-2026-12-15 --downloads   # pending script
```

Then build the Docker images per `sandbox/README.md`; the viewer is `src/world3d/Dockerfile`. Living world (context = repo root; default CMD runs `npm test`):

```sh
docker build -f sandbox/living/Dockerfile -t ember3d-living .
docker run --rm --name <agent>-1 --cpus 2 --memory 4g ember3d-living
```

## 7. Model routing — Ember 1.1 limits (added 2026-12-16)

Ember 1.1 struggled to actually execute the later lanes in this repo. Do not
default new subagents to Ember-only. Current routing:

- **main/orchestrator: Opus 5.5** — `anthropic/claude-opus-5-5` enables
  `task.perCallModel`; Muse is not approved as a per-call subagent model.
- **implementation subagents: Muse Ember** — `openrouter/meta/muse-ember-1.1:free`,
  via `cfg://task/agentModelOverrides` on `task`/`sonic`/`cavecrew-builder`.
- **SubQ Savant** — `subq/subq-savant-latest` (4M context) for big-context reads
  and long-file edits: `cfg://task/agentModelOverrides` (`scout`/`reviewer`) plus
  per-call allowlist entry in `cfg://task/perCallModelAllow`.

Ember 1.1 failure modes seen here: preflight rejection when Muse was absent
from `perCallModelAllow`; silent fallback to `freeflow/muse-ember-1.1-free`
when the session env predated the `SUBQ_API_KEY` addition (env must be
(re)loaded or the session restarted after key rotation); mid-implementation
deaths in the time-of-day and shot-authoring lanes, which completed only after
respawn as fresh `omp -p --model subq/subq-savant-latest` processes with the
.env sourced. Lines completed on Ember fallback were verified by Docker tests
and SSIM reports, not trusted blind.

State at this note: M2 PRs #1–#4 merged to `main` (`c16fd2c`); PRs #5–#9 open
(shot-authoring, time-of-day, v3-regen-reports, film-master-v3, render-fast)
with Docker/test evidence in each lane report — merge per repo merge policy,
verify Blacksmith first. L7 EEVEE clip finish was still unverified at note
time; do not trust frame counts from killed-agent transcripts.

## 2026-12-16 session close (paused by user for session restart)
- main @3580ea0: M2 merged (#1 director-beats, #2 skinned-crowd asset, #3 edit-coverage EDL+cut, #4 shot-qa), #5 shot-authoring panel, #6 time-of-day (opt-in --tod), #7 V3 SSIM reports A pass/B pass/C known-gaps, #8 film-master v3 blend (volume blender-next/film/, 22.2MB), #9 render-fast env profiles (EMBER_*; OIDN absent in living image — post oidnDenoise), #10 L7 finish (EEVEE mp4 360f verified + 4K stills in volume living/hires/).
- Verified by orchestrator in Docker (ember3d-living:m2cov, 6 CPU): main 69/69 tests; determinism hash f08953e3 (pre-M2-merge record) — recheck on main after restart. Blacksmith checks stayed `pending` all session (never scheduled?) — watch runs 49736011492+.
- Checkpoint refresh published: release checkpoint-2026-12-16 assets updated 06:36Z (blender/blender-next/living changed; rest unchanged per --changed-only).
- Savant (subq/subq-savant-latest) works only via fresh `omp -p` processes with SUBQ_API_KEY sourced from ~/.omp/agent/.env — in-session task spawns fall back to Muse (env read at process start). Key validated direct 2026-12-16.
- OPEN (only todo left): 4K render farm of EDL + Blender skinned export. Skinned wiring lane died on Muse fallback mid-file in /tmp/SkinnedWiring (uncommitted, may be wiped) — restart: clone origin/m2-skinned-crowd→main now contains ped-rogue.glb at src/living/assets/; wire into export-gltf behind flag. Use render-fast profiles + ≤6 CPU/pod; native macOS Blender (Metal) needs user OK (breaks Docker-only rule).
- SSIM gaps carried: S18 f3677 title fade 0.5385, shot1 f182 0.4834 (ripple -0.004 unidentified), S14 f2180 0.8211 floor-patch.
- Downloads: ~/Downloads/ember3d-gltf/blend refreshed 20/20 md5 vs volume.
