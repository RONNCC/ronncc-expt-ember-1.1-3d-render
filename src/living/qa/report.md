# Shot QA report

Tape `out/m1`, mode: geometry + images (320x160, every 6th frame), 2026-12-16. Thresholds: `LIMITS` in `qa/check-shot.mjs` (table in `qa/README.md`).

## Summary

| shot | status | FAIL | WARN | contact sheet |
|---|---|---|---|---|
| umbrella_crane | **PASS** | - | - | `out/qa-img/umbrella_crane/contact.png` |
| taxi_follow | **PASS** | - | - | `out/qa-img/taxi_follow/contact.png` |
| tram_pov | **PASS** | - | - | `out/qa-img/tram_pov/contact.png` |
| drone_overhead | **PASS** | - | - | `out/qa-img/drone_overhead/contact.png` |
| shopfront_dolly | **WARN** | - | image mostly sky/wall (low edge density) | `out/qa-img/shopfront_dolly/contact.png` |

## Per shot

### umbrella_crane — PASS

t 17.5..29.5 s, 360 frames @ 30 fps, 4 keys, follow ped_hero

| check | status | numbers |
|---|---|---|
| timing | PASS | t 17.5..29.5 s, tape 0..59.97 s |
| motion speed | PASS | max 1.7 m/s, median 1.5 |
| motion accel | PASS | max 0.3 m/s² |
| motion jerk | PASS | max 2 m/s³ |
| motion pan rate | PASS | max 11.5 °/s, max pitch 42° |
| fov | PASS | fov 38..40.1°, max step 0.02°/frame, 0.7°/s |
| camera inside collider / below ground | PASS | 0 frames |
| near-plane clipping risk | PASS | min clearance to collider/ground 0.6 m, 0 frames < 0.3 m |
| follow target in frame | PASS | ped_hero (ped) on screen 100% of 360 frames |
| follow target screen size | PASS | median 23.4% of frame height (1.75 m tall), range 18.2..25.9% |
| follow target occluded | PASS | 0% of frames a collider blocks the line camera -> ped_hero |
| image black/blown frames | PASS | 0 black, 0 blown of 60; mean luma 25..43 |
| image flicker | PASS | frame-to-frame mean abs diff max 25.1, median 11.6 (60 sampled frames) |
| image mostly sky/wall (low edge density) | PASS | edge density median 10.5%, min 9%; 0% of frames < 3%, 0% < 1.2% |

### taxi_follow — PASS

t 28..38 s, 300 frames @ 30 fps, 2 keys, follow car3

| check | status | numbers |
|---|---|---|
| timing | PASS | t 28..38 s, tape 0..59.97 s |
| motion speed | PASS | max 4.8 m/s, median 2.3 |
| motion accel | PASS | max 1.6 m/s² |
| motion jerk | PASS | max 1.9 m/s³ |
| motion pan rate | PASS | max 0 °/s, max pitch 14° |
| fov | PASS | fov 42..42°, max step 0°/frame, 0°/s |
| camera inside collider / below ground | PASS | 0 frames |
| near-plane clipping risk | PASS | min clearance to collider/ground 3.18 m, 0 frames < 0.3 m |
| follow target in frame | PASS | car3 (car) on screen 100% of 300 frames |
| follow target screen size | PASS | median 25.7% of frame height (1.5 m tall), range 25.6..25.8% |
| follow target occluded | PASS | 0% of frames a collider blocks the line camera -> car3 |
| image black/blown frames | PASS | 0 black, 0 blown of 50; mean luma 25..40 |
| image flicker | PASS | frame-to-frame mean abs diff max 15.1, median 7 (50 sampled frames) |
| image mostly sky/wall (low edge density) | PASS | edge density median 11.3%, min 9.6%; 0% of frames < 3%, 0% < 1.2% |

### tram_pov — PASS

t 21..31 s, 300 frames @ 30 fps, 2 keys, follow tram0

| check | status | numbers |
|---|---|---|
| timing | PASS | t 21..31 s, tape 0..59.97 s |
| motion speed | PASS | max 8 m/s, median 4.6 |
| motion accel | PASS | max 1 m/s² |
| motion jerk | PASS | max 10 m/s³ |
| motion pan rate | PASS | max 0 °/s, max pitch 4° |
| fov | PASS | fov 58..58°, max step 0°/frame, 0°/s |
| camera inside collider / below ground | PASS | 0 frames |
| near-plane clipping risk | PASS | min clearance to collider/ground 3.23 m, 0 frames < 0.3 m |
| follow target | PASS | tram0 (tram) carries the camera (within 6.5 m all 300 frames): pov shot, frustum checks skipped |
| image black/blown frames | PASS | 0 black, 0 blown of 50; mean luma 15..71 |
| image flicker | PASS | frame-to-frame mean abs diff max 45.3, median 16.4 (50 sampled frames) |
| image mostly sky/wall (low edge density) | PASS | edge density median 5.3%, min 3.5%; 0% of frames < 3%, 0% < 1.2% |

### drone_overhead — PASS

t 24..34 s, 300 frames @ 30 fps, 21 keys

| check | status | numbers |
|---|---|---|
| timing | PASS | t 24..34 s, tape 0..59.97 s |
| motion speed | PASS | max 2.2 m/s, median 2.2 |
| motion accel | PASS | max 0 m/s² |
| motion jerk | PASS | max 0 m/s³ |
| motion pan rate | PASS | max 0.2 °/s, max pitch 80° |
| fov | PASS | fov 48..50°, max step 0.01°/frame, 0.2°/s |
| camera inside collider / below ground | PASS | 0 frames |
| near-plane clipping risk | PASS | min clearance to collider/ground 26.37 m, 0 frames < 0.3 m |
| follow target | PASS | no follow block |
| image black/blown frames | PASS | 0 black, 0 blown of 50; mean luma 16..21 |
| image flicker | PASS | frame-to-frame mean abs diff max 6.5, median 5.5 (50 sampled frames) |
| image mostly sky/wall (low edge density) | PASS | edge density median 10.1%, min 9.7%; 0% of frames < 3%, 0% < 1.2% |

### shopfront_dolly — WARN

t 34..46 s, 360 frames @ 30 fps, 25 keys

| check | status | numbers |
|---|---|---|
| timing | PASS | t 34..46 s, tape 0..59.97 s |
| motion speed | PASS | max 1.5 m/s, median 1.1 |
| motion accel | PASS | max 0.8 m/s² |
| motion jerk | PASS | max 6 m/s³ |
| motion pan rate | PASS | max 0 °/s, max pitch 9° |
| fov | PASS | fov 46..46°, max step 0°/frame, 0°/s |
| camera inside collider / below ground | PASS | 0 frames |
| near-plane clipping risk | PASS | min clearance to collider/ground 1.6 m, 0 frames < 0.3 m |
| follow target | PASS | no follow block |
| image black/blown frames | PASS | 0 black, 0 blown of 60; mean luma 8..52 |
| image flicker | PASS | frame-to-frame mean abs diff max 17.7, median 11.5 (60 sampled frames) |
| image mostly sky/wall (low edge density) | WARN | edge density median 3.1%, min 2.2%; 50% of frames < 3%, 0% < 1.2% |

