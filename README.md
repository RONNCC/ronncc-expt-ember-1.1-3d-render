# Twelve Steps from the Sea, in 3D

A rainy harbour city at night, built as a 3D world from the short film *Twelve Steps from the Sea*.

Based on [Peter Gostev's LinkedIn post](https://www.linkedin.com/posts/peter-gostev_gpt-63-astra-made-this-video-with-c-yes-ugcPost-7537295044785963008-Mx7Q/).

## The goal

**One persistent 3D world that can be walked through later, with people doing things in it.** Each shot of the film is a
camera filming that world. Right now the work is on making the **first 20 seconds** look like the original.

## See it

| | |
|---|---|
| **Walk it, or look around from above** | Open the newest green run of [world-files on `main`](https://github.com/RONNCC/ronncc-expt-ember-1.1-3d-render/actions/workflows/world-files.yml?query=branch%3Amain+is%3Asuccess), download `world-html` at the bottom, unzip it and double-click `world.html`. |
| **Watch the latest film, alone or with the original on top** | Open the newest green run of [film](https://github.com/RONNCC/ronncc-expt-ember-1.1-3d-render/actions/workflows/film.yml?query=is%3Asuccess) and download `film`. Some runs are tests of a single shot. |
| **See pictures of the four shots and the streets** | Open the newest green run of [render-views on `main`](https://github.com/RONNCC/ronncc-expt-ember-1.1-3d-render/actions/workflows/render-views.yml?query=branch%3Amain+is%3Asuccess) and download `renders`. |
| **Watch the original** | [`reference/original-gold-video.mp4`](reference/original-gold-video.mp4) |

GitHub only shows those downloads when you are signed in. The [website](https://sghose.me/ronncc-expt-ember-1.1-3d-render/)
still shows the world as it was on December 16, without the walk.

## What is where

| Folder | What it is |
|---|---|
| [`src/living/`](src/living) | **The 3D world**: streets, harbour, people, traffic, rain, and the walk |
| [`sandbox/living/`](sandbox/living) | **How Blender films it**: light, materials, wet ground, rain |
| [`sandbox/blender/`](sandbox/blender) | The Blender scene setup underneath, and the settings of each shot in `shots/` |
| [`tools/`](tools) | Scripts that build models, render, score, and pack the world into files |
| [`reference/`](reference) | The original film and its shot-by-shot measurements. Only for comparing, never used as material |
| [`.github/workflows/`](.github/workflows) | What GitHub runs: tests, pictures, films, world files |
| [`site/`](site) | The website |
| [`docs/`](docs) | The log of scores, and design notes |
| [`archive/`](archive) | Every earlier version, with a page that says what each one was |

`src/living/`, `sandbox/` and `tools/` each have a README that says what is in them.

## Change something

| To change | Go to |
|---|---|
| Streets, harbour, the child's map | `src/living/district/` |
| People, umbrellas, cars, ferry, rain | `src/living/actors/` |
| Where a film camera stands | `src/living/shots/opening_<shot>.json` |
| How bright or foggy a shot is | `sandbox/blender/shots/opening_<shot>.json` |
| How things look in the film | `sandbox/living/look_*.py` |

[RESUME.md](RESUME.md) has the full working instructions: how to render, compare with the original and merge.
[CREDITS.md](CREDITS.md) lists what came from outside.
