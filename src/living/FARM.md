# 4K render farm (`farm.mjs`)

Renders an EDL (e.g. `edits/m2.json`) at any resolution across N docker
containers, one per worker, then concatenates per segment and into the final
mp4. Node builtins only.

```sh
node farm.mjs --edl edits/m2.json --res 3840x1920 --workers 4 --out out/farm [--only 0,2] [--resume]
```

Flags: `--chunk-frames 30` (frames per chunk), `--tape /restore/living/tape/m1`
(default), `--image ember3d-living:m2cov`, `--cpus 6` (host has 16 cores),
`--node-modules PATH` (bind-mounted into the container).

## How it works

1. `cut.mjs` `validateEDL` checks the EDL (same validation as `cut.mjs`).
2. `planChunks` splits each segment into frame-aligned chunks. A chunk of
   frames `[a,b)` renders tape `t0+a/fps .. t0+b/fps` via
   `render-shot.mjs --t0/--t1 --res`. Chunks never overlap and their frames
   sum to the segment (EDL) frames.
3. Each chunk runs in container `farm-w<k>` and writes
   `<out>/chunks/<chunk>/<shot>/<shot>.mp4`, plus `<out>/status/<chunk>.json`.
   `<out>/manifest.json` records the plan and every chunk's status.
4. A chunk that fails is retried once; a second failure stops all workers
   and exits non-zero.
5. Per segment, chunk mp4s concat (`-c copy`) into `seg<NN>.mp4`; the segments
   concat into `<name>.mp4`.

`--resume` skips chunks whose mp4 exists, is non-empty and has exactly the
expected frame count (`ffprobe -count_frames`). Invalid partial chunks are
deleted and rerendered.

## Measured (2026-12-16, 6 CPUs per container)

`--only 0 --res 3840x1920 --workers 2`: 90 frames in 37.9 s wall (3 x 30-frame
chunks, ~0.6 s/frame each), 3840x1920 h264, 90 frames out. Full EDL (480
frames) projects to ~5 min at 2 workers, less with more.

## Tests

`node --test test/farm.test.mjs` covers the pure logic: exact partition, odd
frame counts, `--only`, resume skip. No renderer imports.
