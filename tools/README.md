# tools

| Folder | What it does |
|---|---|
| [`assets/`](assets) | Builds the models in `src/living/assets/`: people and vehicles |
| [`ci/`](ci) | What GitHub runs to make pictures and films, and `fetch*.sh` to download them. `views/` has the extra cameras |
| [`sound/`](sound) | Makes the sound of the film from scratch: a noise bed and struck notes |
| [`local/`](local) | The same renders on a Linux machine, without Docker. `look.sh` makes large, clean pictures to judge |
| [`walk/`](walk) | Packs the walk into one HTML file, and fetches pictures of it |
| [`world/`](world) | Makes the files to open yourself: the HTML page, the Blender file and the `.glb` models |
| [`measure/`](measure) | Compares pictures with the original. `score.py` gives the scores; most of the others were written for the flat version in [`archive/rebuild/`](../archive/rebuild) |

| File | What it does |
|---|---|
| `climb.sh` | Renders the four check frames, scores them and adds a line to `docs/climb-log.tsv` |
| `label.py` | Puts "Original" or "Generated" in the corner of a picture or video |
| `images.sh`, `render-settings.env` | The Docker images and render settings that `climb.sh` uses |
