# src/living: the 3D world

One world, two ways in: `walk.html` is the world on foot, running live. The film records it once and then films the recording from
fixed cameras. How to open the walk is under "Walk the world" in [RESUME.md](../../RESUME.md).

| Folder | What is in it |
|---|---|
| [`district/`](district) | The place itself: ground, streets, shops, harbour, sky, the child's map. `place-*.js` are the places between the film's shots, `*-walk.js` is only for the walk. [Street plan](district/README.md) |
| [`actors/`](actors) | What moves in it: people, cars, tram, ferry, signals, and all of the rain (`rain-*.js`, `weather.js`, `wet-ground.js`) |
| [`sim/`](sim) | Time: `core.js` steps the world, `tape.js` records it for the film, `live*.js` runs it for the walk |
| [`camera/`](camera) | Film cameras (`shot.js`), walking (`walk*.js`), flying (`fly-mode.js`), and what blocks a walker (`solids.js`) |
| [`shots/`](shots) | Where each film camera stands. The current film is the four `opening_*.json`; the others are older |
| [`story/`](story), [`edits/`](edits) | What happens when, and which shots make up a film: `opening20.json` is current, `m2*` is the older night-street film |
| [`assets/`](assets) | Models and fonts: people, taxi, saloon, estate, minibus. They are built by [`tools/assets/`](../../tools/assets) |
| [`qa/`](qa), [`test/`](test) | Checks: `test/` runs with `npm test`, `qa/` looks at shots and at the walk in a browser |

| File | What it does |
|---|---|
| `walk.html`, `walk-*.js`, `fly-page.js` | The page to walk and look around in |
| `walk-sound.js`, `walk-sound-loops.js` | What one hears on foot (button Sound or M, off by default); every sound is worked out in the browser, no files |
| `quality.js` | How much the walk draws: Low, Medium or High |
| `living.html`, `player.js` | The page that plays a recording, with a time slider |
| `lighting.js`, `mist.js` | Night light and mist in the browser |
| `systems.js`, `skinned-peds.js` | Which parts make up the world, and the crowd's figures |
| `record.mjs` | Records the world for the film |
| `export-gltf.mjs`, `export-gltf-page.js` | Hands a recording to Blender |
| `render-shot.mjs`, `cut.mjs`, `farm.mjs`, `_stills.sh` | Films made in the browser, before Blender did it. [FARM.md](FARM.md) |
