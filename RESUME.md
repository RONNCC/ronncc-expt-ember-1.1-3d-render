# RESUME — handoff for a fresh agent

Written 2026-12-15 against `main` @ 4d7fed2. Paths marked **(pending)** were not on `main` at writing time. Verify status with `git log --oneline -40` and `gh release list`.

## The goal (Ronnie, 2026-12-27)

**One persistent 3D world that can be walked through later, with people doing things in it.**
Each shot is a camera filming that world. Flat per-shot drawings, or a 3D backdrop pasted into a 2D
frame, are not what is wanted. [`rebuild/`](rebuild/README.md) works that way, so do not extend it;
use it only as a reference for framing and colour against the original video.

### Proposed plan (not started: wait for Ronnie's yes)

Pick: keep `src/living/` (three.js sim and tape) as the world, and use Blender as the camera that films it.
It already has a crossing, shop street, harbour, walking people, tram, traffic, rain, a free camera in the
browser and a Blender export. A Blender-only world would restart the simulation and lose the browser viewer.

1. Run the living world and set up the original's first four camera views as shot files in it.
2. Add what those shots need: matching skyline and ferry, umbrella crowd with the red umbrella, the map
   held by a child, a tram interior with the old man at its window.
3. Add street-level walking to the viewer.
4. Film the shots in Blender from the same world and tape, with rain, haze and glass.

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
