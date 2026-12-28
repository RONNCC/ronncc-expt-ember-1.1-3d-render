# sandbox/living: how Blender films the 3D world

`blender_living.py` is the start: it opens a world exported from [`src/living/`](../../src/living), lights it and renders.
The full guide is [BLENDER-LIVING.md](BLENDER-LIVING.md).

| File | What it is |
|---|---|
| `blender_living.py` | Opens the world, sets the camera, mist and exposure, renders |
| `look.py` | Calls the `look_*.py` files below, one for each part |
| `look_surfaces.py` | The road, paving, and surfaces that the other files share |
| `look_buildings.py` | Walls, glass, signs |
| `look_people.py` | Skin, cloth, hair, umbrellas |
| `look_hair.py` | Real strands of hair for the people nearest the camera |
| `look_hair_scalp.py` | Hair grown from the scalp, for the closest heads |
| `look_open.py` | Shade under chins, in eye sockets and in folds |
| `sim_rider.py` | The woman at the tram window: jacket and hair |
| `sim_umbrellas.py` | Umbrella cloth, from a cloth simulation |
| `look_vehicles.py` | Cars: paint, glass, lamps, tyres |
| `look_lights.py` | Street lamps, shop fronts, signs and headlamps as real lights |
| `rain.py` | Calls the rain files below |
| `rain_fall.py`, `rain_splash.py`, `rain_glass.py` | Falling drops, splashes, and water on windows |
| `sea.py` | The harbour water and the ferry's wake |
| `wet_sim.py` | How water runs and settles on the road, simulated |
| `wet_ground.py` | Standing water on the road |
| `Dockerfile` | The machine that exports the world for Blender |

The rain and wet-road files have a twin with the same numbers in `src/living/actors/`: change both.
The settings of each shot are in [`sandbox/blender/shots/`](../blender/shots).
