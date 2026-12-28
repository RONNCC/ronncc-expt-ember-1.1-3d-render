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
- `film/frames/` is left out (1.2 GB, regenerable with `archive/sandbox/restore-all.sh film`).
  `film/ref/` is included only below 300 MB; otherwise the manifest notes it and the reference
  film comes from the `v1.0.0-full-film` release.
- A zip over 1.9 GB is split into `restore-<dir>.zip.part00`, `.part01`, ... (GitHub's limit is 2 GiB).
- `CHECKPOINT-MANIFEST.json` lists each asset with bytes, sha256, source dir, file count, the whole
  zip's sha256, plus the repo sha and creation time. `SHA256SUMS` holds the same hashes.
- Without `--publish` it only builds the assets in `$TMPDIR/ember3d-checkpoint/<tag>`.
- Rerunning with the same tag replaces the assets (`--clobber`), refreshes the notes and deletes
  assets the new run did not make. Run it again later the same day as often as you like.

- `--changed-only` re-zips and uploads only dirs whose fingerprint changed since the release's manifest
  (new dirs count as changed). The fingerprint is the sha256 of the dir's sorted `path size mtime`
  listing (frames excluded), stored per asset in `CHECKPOINT-MANIFEST.json`. Unchanged assets stay on
  the release; the manifest and `SHA256SUMS` always describe the full asset set. With nothing changed
  it prints `nothing changed` and uploads nothing. A tag with no release yet gets a full upload,
  unless the newest checkpoint already holds exactly the same files: then no new release is made.

Run it at the end of every working session, and before closing the laptop or losing a sandbox,
whenever the volume holds something new (new blends, glbs, renders).

## Automatic checkpoints (macOS launchd)

A launchd agent `com.rghose.ember3d-checkpoint` runs `~/.ember3d/run.sh` at load and every 45 minutes
(`StartInterval 2700`; launchd catches up after sleep). Each run keeps a clone at `~/.ember3d/repo`
(`git pull --ff-only main`), skips quietly if Docker or the volume is missing, and runs
`checkpoint.sh --tag checkpoint-$(date +%F) --publish --changed-only`. The first run of a day on which something changed makes a
new tag and uploads the full set (about 1.6 GB); later runs upload only changed dirs. A lockdir stops
overlapping runs.

```sh
sandbox/checkpoint-schedule/install.sh               # install or update (copies run.sh, loads the agent, runs once now)
sandbox/checkpoint-schedule/install.sh --uninstall   # remove the agent (keeps ~/.ember3d)
launchctl print gui/$(id -u)/com.rghose.ember3d-checkpoint   # state, last exit code
launchctl bootout gui/$(id -u)/com.rghose.ember3d-checkpoint # pause until next install.sh (or reboot/login)
launchctl kickstart gui/$(id -u)/com.rghose.ember3d-checkpoint   # run now
tail -f ~/.ember3d/checkpoint.log                    # run log (rotated to checkpoint.log.1 above 5 MB)
```

`~/.ember3d/launchd.log` holds launchd's own stdout/stderr. `checkpoint.sh` changes reach the job on its
next run through the pull; `run.sh` or plist changes need `install.sh` again. The Mac must be awake and
logged in, with Docker (OrbStack) running; otherwise a run is skipped and the next one catches up.

Retention: at most two `checkpoint-YYYY-MM-DD` prereleases, about 1.6 GB each. Every run ends with
`prune-checkpoints.sh`, which keeps the newest complete one, whatever its age, and the oldest complete one
from the last 3 days, and deletes the rest. It checks the newest against its manifest first and deletes
nothing when that fails. To see what it would do: `sandbox/prune-checkpoints.sh --dry-run`.

## Restore one

```sh
sandbox/restore-checkpoint.sh checkpoint-YYYY-MM-DD               # into volume ember3d-restore
sandbox/restore-checkpoint.sh checkpoint-YYYY-MM-DD --downloads   # also copy glbs and blends to ~/Downloads/ember3d-gltf
sandbox/restore-checkpoint.sh checkpoint-YYYY-MM-DD --verify-only --asset restore-tools.zip   # check sha256 only
```

It downloads the assets, checks every sha256 against `SHA256SUMS`, joins split zips and unzips into
the volume (creating it if missing, overwriting existing files). Then regenerate `film/frames` with
`archive/sandbox/restore-all.sh film` if you need them.

## Checkpoints

| tag | repo sha | contents |
|---|---|---|
| [checkpoint-2026-12-15](https://github.com/RONNCC/ronncc-expt-ember-1.1-3d-render/releases/tag/checkpoint-2026-12-15) | 4d7fed2 | blender, blender-next, film (no frames), first10s, gltf, gltf-next, living, pil, tools, v1: 10 zips, about 1.0 GB |
