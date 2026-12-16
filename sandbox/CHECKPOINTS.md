# Checkpoints of the ember3d-restore volume

Code is in git. Everything the pipelines produced lives in the Docker volume `ember3d-restore`
(mounted at `/restore`): restored film, pil, first10s, v1, tools, exported glTF, the per-shot and
master `.blend` files, comparison PNGs and living-world output. A checkpoint copies that volume
into a GitHub prerelease so the project can be resumed from GitHub alone.

## Make one

```sh
sandbox/checkpoint.sh --tag checkpoint-YYYY-MM-DD --publish   # tag defaults to today's local date
```

- Needs Docker, `gh` (logged in) and `jq` on the host. The volume is mounted read-only.
- One asset per top-level dir: `restore-<dir>.zip`. Empty dirs are skipped.
- `film/frames/` is left out (1.2 GB, regenerable with `sandbox/restore-all.sh film`).
  `film/ref/` is included only below 300 MB; otherwise the manifest notes it and the reference
  film comes from the `v1.0.0-full-film` release.
- A zip over 1.9 GB is split into `restore-<dir>.zip.part00`, `.part01`, ... (GitHub's limit is 2 GiB).
- `CHECKPOINT-MANIFEST.json` lists each asset with bytes, sha256, source dir, file count, the whole
  zip's sha256, plus the repo sha and creation time. `SHA256SUMS` holds the same hashes.
- Without `--publish` it only builds the assets in `$TMPDIR/ember3d-checkpoint/<tag>`.
- Rerunning with the same tag replaces the assets (`--clobber`), refreshes the notes and deletes
  assets the new run did not make. Run it again later the same day as often as you like.

Run it at the end of every working session, and before closing the laptop or losing a sandbox,
whenever the volume holds something new (new blends, glbs, renders).

## Restore one

```sh
sandbox/restore-checkpoint.sh checkpoint-YYYY-MM-DD               # into volume ember3d-restore
sandbox/restore-checkpoint.sh checkpoint-YYYY-MM-DD --downloads   # also copy glbs and blends to ~/Downloads/ember3d-gltf
sandbox/restore-checkpoint.sh checkpoint-YYYY-MM-DD --verify-only --asset restore-tools.zip   # check sha256 only
```

It downloads the assets, checks every sha256 against `SHA256SUMS`, joins split zips and unzips into
the volume (creating it if missing, overwriting existing files). Then regenerate `film/frames` with
`sandbox/restore-all.sh film` if you need them.

## Checkpoints

| tag | repo sha | contents |
|---|---|---|
| [checkpoint-2026-12-15](https://github.com/RONNCC/ronncc-expt-ember-1.1-3d-render/releases/tag/checkpoint-2026-12-15) | 4d7fed2 | blender, blender-next, film (no frames), first10s, gltf, gltf-next, living, pil, tools, v1: 10 zips, about 1.0 GB |
