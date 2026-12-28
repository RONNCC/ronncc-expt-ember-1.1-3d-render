# Browser viewer (GitHub Pages)

**Live: https://sghose.me/ronncc-expt-ember-1.1-3d-render/** (https://ronncc.github.io/ronncc-expt-ember-1.1-3d-render/ redirects there, because the account's Pages site has a custom domain).

The landing page has three parts:

- **Living world**: `living/living.html?free=1`, the `src/living` tape player. Drag to orbit, right-drag to pan and scroll to zoom. It has a time scrubber, play/pause, **Copy shot key**, and a shot dropdown with the 5 shots in `src/living/shots/`. The landing page opens `umbrella_crane` by default. Dragging takes the camera over from the shot.
- **Original film set**: `world3d/scene.html?free=1`, the legacy `archive/src/world3d` set with its S1–S18 shot buttons.
- **Films**: `<video>` tags that stream straight from the GitHub Release download URLs (v2.0.0-rebuild, v1.0.0-full-film, artifacts-2026-12-13 first 10 s). They need no CORS and are not copied to Pages.

## How the living world gets its data: options measured

All numbers are from headless Chromium (SwiftShader, `--cpus 2`) in Docker, loading the live site over this machine's connection.

| Option | Time to first frame | Download | Deterministic | Changes needed |
|---|---|---|---|---|
| **(b) prebaked tape on gh-pages (chosen)** | **0.6–1.9 s** (`__ready`, render included) | tape 11.2 MB, **3.8 MB gzipped** by Pages, fetched in 0.6 s | yes: the same `record.mjs` tape the living-world shot renders use, sha256 `8aa180b9…` | none |
| (a) live sim in the browser | t=0 sim state at 0.4–0.9 s (modules, then the navmesh build, 0.1–0.4 s), before any district/view build or render; all 60 s recorded in 1.2–1.5 s more | no tape; rapier 0.57 MB + recast wasm from jsDelivr | yes: the browser tape hash equals the node tape (`living/sim-bench.html` checks it) | player.js must accept an in-memory tape. A Web Worker also needs a bundle, because module workers don't support import maps |
| (c) hybrid (play while simulating ahead) | about (a) | as (a) | yes | `record()` only returns at the end, so it needs a frame-streaming tape API plus a player hook |

The choice is **(b)**. It reaches the first frame as fast as (a) or faster, it changes nothing in L6's player, and every visitor sees exactly the tape the films were rendered from. (a) runs the whole 60 s sim on the visitor's CPU, which takes about 36× real time here and is several times slower on phones, only to save a 3.8 MB download. (c) gives no speed win over (b) and needs new APIs in `sim/tape.js` and `player.js`. To re-measure (a), open `living/sim-bench.html` on the live site.

The legacy film set builds its whole scene synchronously, so its first render is CPU-bound: 7.5–9.5 s under SwiftShader and much faster with a real GPU. Its CJK fonts are not deployed (`archive/src/world3d/fonts/` is gitignored). The scene asks for local system CJK fonts first (PingFang, Hiragino, Noto) and draws its own fallback when none are installed.

## Build, deploy, check

Everything except `git push` and `gh` runs in Docker (`pagesviewer` image: node 22, chromium, and the `src/living/package.json` deps).

```sh
sh site/build.sh    # -> site/dist: copies src/living + archive/src/world3d, rewrites ./node_modules/ importmaps to
                    #    jsDelivr pinned at the versions installed from package.json, records the tape, writes build.json
sh site/check.sh    # serves site/dist locally; Chromium checks both viewers + landing video + sim bench; screenshots in site/dist-shots/
sh site/deploy.sh   # commits dist to the orphan `gh-pages` branch (temp git worktree; main untouched), enables Pages
                    # (branch gh-pages, path /), waits for the Pages build and for build.json to show the new commit
sh site/check.sh https://sghose.me/ronncc-expt-ember-1.1-3d-render/   # same checks against the live site
```

**Redeploy** after anything in `src/living`, `archive/src/world3d` or `site/` changes on main: pull, then `sh site/build.sh && sh site/deploy.sh`. Each deploy is one fast-forward commit on `gh-pages`, and `build.json` on the site records the source commit, the tape hash and the CDN pins. No GitHub Actions workflow is involved: Pages "deploy from branch" builds the site itself.

Files: `index.html` (landing page), `living-extras.js` (shot dropdown, injected only into the deployed copy of `living.html`), `sim-bench.html` (option (a) benchmark), `build.mjs`/`build.sh`, `deploy.sh`, `check.mjs`/`check.sh`, `Dockerfile`.
