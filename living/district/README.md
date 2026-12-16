# District: crossing + shop street (`crossing.js`, `navmesh.js`)

`buildDistrict(THREE, {seed})` returns the contract object (`group, walkable, lanes, tramTrack, crosswalks,
signals, spawns, colliders, anchors`). Everything is static and always visible: no shot gating, no
camera-relative props, every building is a closed box with windows on all four faces. No `Light` objects —
the player supplies lighting; windows, lamp heads, neon and shop glow are emissive materials. Signs get
canvas text in the browser and a plain colour in node. ~25k triangles, ~70 draw calls.

Units m, x east, y up, +z south, ground y=0. Left-hand traffic (Hong Kong).

## Layout (bounds x −40..80, z −20..90; street rows extend visually to x −70..110)

| z | x | what |
|---|---|---|
| −10..22 | −70..36, 40..54, 74..110 | north row buildings (12–30 m) |
| −20..22 | 36..40 | north alley (walkable, meets harbour promenade at z −20) |
| −20..22 | 54..58 / 58..70 / 70..74 | side street: sidewalk / road / sidewalk |
| 16..20 | 58..70 | `cw.side` crosswalk |
| 22..26 | | north sidewalk (gap at side street) |
| 26..38 | | main road, 4 lanes: eastbound z 27.5, 30.5; westbound z 33.5, 36.5 |
| 26..38 | 11..17 | `cw.main` hero zebra, centre (14, 32) |
| 26..38 | 35..41 | `cw.east`, in line with the alley gap (38, 32) |
| 38..42 | | south sidewalk |
| 42..52 | 10.9..25.9 | Wing Kee (body z 42..51.65, roof 6.6 m, porch to z 53.45, door (18.4, 53.4)) |
| 42..52 | 26..44 | plaza (tree in NE corner) — the only eye-level gap from the road to the tram street |
| 42..52 | −70..10.9, 44..110 | south block, shopfronts on both faces |
| 52..56 | | shop frontage sidewalk |
| 56..66 | | tram street, track z 60.6, overhead wire y 6, portals x −46..−36 and 76..86 |
| 56..66 | 33..37 | `cw.tram` |
| 66..80 | | day-row sidewalk (walkable z 66..76; fruit stall at (18, 77.5)) |
| 80..96 | | day row buildings (8–14 m), front z 80 |

## Lanes
No two lanes share a stretch (traffic builds conflict zones only at crossings).

- `main.eb.1`: eastbound kerb lane z 27.5 from x −40, turns left up the side street at x 61 to z −20.
- `main.eb.2`: eastbound z 30.5, x −40 → 80.
- `main.wb.2`, `main.wb.1`: westbound z 33.5 / 36.5, x 80 → −40.
- `side.sb`: down the side street at x 67, turns left into the kerb lane z 27.5 to x 80.

## Tram
`tramTrack.points` run east on the surface x −36 → 76 (`surface`), ramp down inside the east portal, return
west at y −8 under the street, and ramp up inside the west portal. The last point sits 2 m before the first
(closing hop inside the west portal). `anchors.tramStop` = (18.4, 0, 60.6), opposite Wing Kee.

## Signals
All cycles are 30 s from t = 0, so they stay in phase. `kind` is `car` or `ped`; car signals also list `lanes`
and `stopLines`; `heads` lists every physical head (`pos` = first). Poles and housings are static meshes here;
lamps are drawn by `actors/signals.js`.

| signal | 0–13 | 13–14 | 14–16 | 16–17 | 17–27 | 27–28 | 28–30 |
|---|---|---|---|---|---|---|---|
| sig.main.car | go | go | stop | stop | stop | stop | stop |
| sig.main.ped | dont | dont | dont | walk | walk | dont | dont |
| sig.side.car | stop | stop | stop | go | go | stop | stop |
| sig.side.ped | walk | dont | dont | dont | dont | dont | dont |
| sig.tram.car | go | go | go | stop | stop | stop | stop |
| sig.tram.ped | dont | dont | dont | dont | walk | walk | dont |

## Walkable and navmesh
`walkable` is one quad per rectangle: sidewalks, alley and plaza at y 0.15, crosswalks at y 0.02. Recast
connects them across the 0.13 m kerb. `buildNavMesh(walkable)` (recast-navigation, cs 0.25, ch 0.05, agent
radius 0.5 m, climb 0.3 m) returns `findPath(a, b)`, `closestPoint(p)` (falls back to a wide search clamped to
the bounds) and `randomPoint(rng)` (area-weighted on the walkable triangles, then snapped; deterministic for a
given rng). `spawns.pedestrians` are the sidewalk/plaza rectangles as `[[x, z], ...]` polygons.

## Anchors
`crossing.zebra`/`zebra`, `shop.wingkee`/`wingkee`, `shop.wingkee.door`/`shopDoor`/`wingkeeDoor`,
`street.tramTrack`/`tramTrack`, `tramStop`/`tram.stop`, `tram.portal.west|east`, `dayrow`, `alley`/`alleyGap`,
`plaza`, `plazaTree`, `street.marketStall`.

## Camera notes
Eye level on the road cannot see the zebra and the tram together except through the plaza. Ray-tested
framings: pos (10, 16, 26) → target (16, 1, 46) shows the zebra and the tram over Wing Kee's roof for tram
x 12..54; pos (6, 12, 24.5) → target (30, 2, 58) for tram x 34..54.

Test: `node --test test/district.test.mjs`.
