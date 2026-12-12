# WORLD-CONTRACT — Twelve Steps from the Sea, full film 0–122.77 s

> **MANDATORY READ for every builder (8 parallel builders).** If your module
> disagrees with this file, this file wins. Do not invent alternate
> coordinates, camera windows, FOV, export names, or visibility rules.
>
> Sources: `SHOTLIST-60.md` (S1–S11, measured frame-diff + scene-detect),
> `SHOTLIST-EXT.md` (S12–S18, same method), `PLAN.md` (S1–S2 detail,
> scout-wins §10). World coordinates in §3 are the **prior proven layout**
> from the lost sandbox build (sandbox `34f2a7d0` destroyed; survivors on
> Mac are only `sandbox_src/{camera_post,shot1_harbour,shot2_crossing}.js`
> + docs) — adopted verbatim so all rebuild modules agree. Where a §3
> coordinate was not recorded, this contract says so and gives the
> screen-space target instead of a fabricated world number.

## 0. Global frame

| Item | Value |
|---|---|
| Source film | `output_progressive_c4abb1f2-da83-4339-ad7c-6496d285c10c.mp4`, title "Twelve Steps from the Sea (V3, 4K)" |
| Canvas | 1280×640 (2.0:1), 30 fps, 3683 frames, 122.77 s |
| Time base | absolute `t` seconds from 0; frame `f = floor(t*30)`; first frame of a new shot = cut frame |
| Seed | 1723 (prior builds) — keep for continuity |
| Axes (main world) | three.js: `x` east/right, `y` up, `+z` south (toward viewer/shop street), `−z` north (toward harbour/sea). Ground `y=0`. |
| Screen % | shotlists use `%w × %h`, origin top-left. Screen targets in §2 are acceptance targets, not world coords. |

## 1. Cut table S1–S18 (frame-accurate)

All cuts hard, 1 frame, no dissolve at the cut. Exceptions are **in-shot**
transitions (not cuts): S5 night→day tram wipe, S8 shop→bank morph,
S13 water→pavement tilt, S18 night→sunset morph + fade + title.

| # | Start s / frame | Frames incl. | End (next cut) | Dur. | Content |
|---|---|---|---|---|---|
| S1 | 0.000 / f0 | 0–187 | 6.267 / f188 | 6.27 | Harbour night, ferry L→R |
| S2 | **6.267 / f188** | 188–404 | 13.500 / f405 | 7.23 | Top-down rainy crossing, red-umbrella pull-up |
| S3 | **13.500 / f405** | 405–584 | 19.500 / f585 | 6.00 | Child's treasure map, pull-back |
| S4 | **19.500 / f585** | 585–719 | 24.000 / f720 | 4.50 | Tram interior OTS elderly woman, neon street night |
| S5 | **24.000 / f720** | 720–1057 | 35.267 / f1058 | 11.27 | Tram window: neon night → passing-tram wipe → daytime old town (one shot) |
| S6 | **35.267 / f1058** | 1058–1229 | 41.000 / f1230 | 5.73 | Wing Kee watch shop, man opening shutter |
| S7 | **41.000 / f1230** | 1230–1327 | 44.267 / f1328 | 3.27 | Pocket-watch CU, rack focus |
| S8 | **44.267 / f1328** | 1328–1544 | 51.500 / f1545 | 7.23 | Wing Kee wide locked-off; morphs to rainy Victoria Bank; rack focus to woman + red umbrella |
| S9 | **51.500 / f1545** | 1545–1619 | 54.000 / f1620 | 2.50 | Fruit-market stall, woman + red umbrella exits right |
| S10 | **54.000 / f1620** | 1620–1739 | 58.000 / f1740 | 4.00 | Aerial neon street canyon |
| S11 | **58.000 / f1740** | 1740–1844 | 61.500 / f1845 | 3.50 | Ferry through alley gap; pan right to lit window |
| S12 | **61.500 / f1845** | 1845–1949 | 65.000 / f1950 | 3.50 | Treasure map returns (same sheet as S3), held close |
| S13 | **65.000 / f1950** | 1950–2174 | 72.500 / f2175 | 7.50 | Glittering water tilt-down to wet-pavement `舊海岸線 FORMER SHORELINE` plaque |
| S14 | **72.500 / f2175** | 2175–2317 | 77.267 / f2318 | 4.77 | Low CU feet/shoes on wet pavement, steps onto gold shoreline line |
| S15 | **77.267 / f2318** | 2318–2534 | 84.500 / f2535 | 7.23 | Wide night tree reveal (pan right past dark pillar); woman + red umbrella by big tree, bends to roots |
| S16 | **84.500 / f2535** | 2535–2684 | 89.500 / f2685 | 5.00 | CU hand brushes leaves/soil at tree roots, teal tin revealed |
| S17 | **89.500 / f2685** | 2685–2842 | 94.767 / f2843 | 5.27 | Tin-lid ECU push-in (junk icon); lid begins to open at tail |
| S18 | **94.767 / f2843** | 2843–3682 | end 122.767 | 28.00 | Held open tin (shells `Daddy`/`Me`) → pull-back to woman on seawall, taxi + red umbrella → in-shot morph ~106.5–107.5 to sunset memory → fade to black ~116.5–118 → title card (in-shot) to end |

Red motif chain (keep saturated red scarce — it is the only saturated
object in most shots): S1 ferris → S2 hero umbrella → S4/S5 neon →
S6 FG umbrella blur → S8/S9 umbrella → S10 tiny umbrella (Ø~2%w) →
S11 ferris → S12 map junk/X → S13 umbrella reflection → (S14 none,
bokeh only) → S15 hero umbrella → S17 tin-junk sails → S18 ribbon,
taxi, FG planted umbrella → orange sails only → absent on title.

## 2. Per-shot camera / palette / signage

Positions `%w×%h` top-left origin. Hex = sampled pixels (± light variation).

### S1 Harbour night 0–6.267 — zone: harbour
- **Camera:** wide eye-level over water, slow pan right (~2–3%W/6 s) + faint
  push-in (~35 mm feel). Pole+lamp FG left x10–19% exits by ~1.5 s, gone t2.
  Parallax prior: back/mountains/skyline 0.3×, ferry 0.6×, pole 1.5×.
- **Motion:** ferry centre 33%W@0 → 40%@2 → 52%@5 → 57%@6, y~75%,
  ~22%w×13%h, wake lengthens left; hull bob. Horizon/waterline y~0.62H.
- **Palette:** sky `#26384B`, mist `#566976`, ridge `#4A6473`, skyline
  `#31383D`, supertall `#647A84`, water `#273A4C`–`#364A48`, hull `#375043`,
  ferry windows `#F2D492`. Dominant teal-slate.
- **Signage:** none legible (white star on ferry funnel only).
- **Landmarks (screen):** ICC-like supertall x24–29% y11–60; diagonal-X
  tower x73–78%; red ferris centre ~(44,60) Ø~5%w `#C0272D`; lamp x~16% y~38% `#F5E67D`.

### S2 Crossing 6.267–13.500 — zone: crossing
- **Camera:** near top-down (~80° down), continuous pull-up/rise + slight
  yaw, tracking hero. Stripes rotate ~22° off vertical → ~45° diagonal.
- **Motion:** hero red canopy centre (44,57) Ø46%w @6.3 → (48,55) Ø13%w @9.9
  → ~(51,53) Ø~8%w @13.4. Manhole x58–78 y3–40 exits top ~7.5 s. Crowd
  ~19 muted umbrellas @9.9 s, 25+ by 13.4 s, legs/feet under edges.
- **Palette:** hero `#D32A21` / shadow `#9E120E`; asphalt `#18222C`–`#2E3B47`;
  stripes wet ochre `#6B5E34`–`#8A7A3F`, width ~9%w gap ~7%w; warm wash `#F0BA7B` left.
- **Signage:** none.
- **FX:** diagonal rain streaks 65–75°, splash rings t≥8, red reflection smear under hero. Keep rain subtle.

### S3 Map 13.500–19.500 — zone: shop interior (`mapProp`)
- **Camera:** CU ~50 mm on crumpled map on dark teal fabric. Tight-left
  crop @13.5 (junk x11–30 y28–56) → slow pull-back+tilt to ~16.5 s revealing
  full sheet x3–98% y12–98% → near-static hold, very slow push/drift right.
- **Palette:** paper lit `#CFC7B4`–`#A2A797` shadowed, ink `#2E2A24`,
  junk sails `#9E4A38`, tree `#5A6E4A`, fabric `#1E3438`. Warm light upper-left, fold creases at thirds.
- **Signage (handwritten ink, verbatim):** `Twelve steps from the sea` (top),
  `Daddy's shop` (arrow to centre clock building), `Under the big tree`,
  `Mei, age 7` (bottom-right). Big tree right x68–87 y33–65, red X at roots,
  stick figures, footprint trail L→R across middle.

### S4 Tram OTS woman, neon night 19.500–24.000 — zone: tram/street
- **Camera:** tram interior looking out right windows (~35 mm), forward
  with tram, street parallax R→L, window mullion vertical x~82%.
  Elderly woman back-of-head FG left x0–28% y8–100% (head y8–75, grey hair,
  dark teal coat; face profile barely ~22 s).
- **Palette:** glass `#26383F`–`#3E5A63`, neon red `#EE321B`, sign white
  `#DDE3DC`, lamp amber `#C6825F`, teal shadow `#14262B`. Rain on glass, doubled reflections.
- **Signage (slide past):** `星輝戲院 CINEMA` red vertical (early, x82–90%),
  `廣發辦館 KWONG FAT` white/green vertical, `和記五金 WO KEE`,
  `明珠冰室 PEARL` white horizontal entering right by 24 s.

### S5 Tram-window morph 24.000–35.267 (longest S1–S11) — zone: tram/day-row
- **Camera:** same tram, no occupant, continues forward, slight tilt-up.
  24–27.3: signs slide left/exit. **Transition ~27.3–31.5:** old-town facade
  ghosts in lower-right (~27.8), oncoming passing tram occludes whole
  frame R-ward blur 28.8–31.2, grade flips night→day during occlusion;
  full sunny old town ~31.5. 31.5–35.267: daytime shopfronts parallax L,
  foreground pole streaks past at start of day section.
- **Palette night:** as S4. **Day:** sky `#BFD9E8`, wall cream `#E8DCC2`,
  roof tile `#4A4A42`, awning green `#3FA17A`, boards dark green/brown, gold `#C9A227`. No rain in day half; glass reflections persist.
- **Signage:** `明珠冰室 PEARL` red vertical x51–59% → exits; `德安大藥房 TAK ON`
  white/green vertical hero x~67% → centre; then day row:
  `永泰紙鋪`, `南華茶莊`, `永興綢緞莊`, `廣生油行`, `陳記染號`, `van福茶號` (as measured), `蓮香餅家`.
  Green/cream awnings, trees x~30% & x~75%, laundry on balcony, man on green balcony x~23% y~50 @~33 s.

### S6 Wing Kee shopfront 35.267–41.000 — zone: WingKee shopfront
- **Camera:** street-level, static-ish, near-imperceptible slow push-in (~40 mm).
  Shop centre x27–70% full height: tiled roof y0–22, signboard y18–33,
  display window x30–48% y52–71, doorway x49–63%. FG road bottom y87–100, yellow zebra.
- **Motion:** man (white shirt, dark trousers, back to camera) centre x53%
  y44–79: pulls roller shutter up 35.3–38 (arms raised ~37.5), hangs round
  clock, lowers arms, steps back ~40.5. FG right blurred whole shot: red
  umbrella x72–100% y3–48 + grey head x86–100% y48–100 (woman across street).
  Left: red pedestrian signal x18–23% y31–46 lit throughout, bicycle.
- **Palette:** roof `#2C332E`, sign gold-on-near-black-green `#1E2B24`/`#D9B45C`,
  window light `#E8C88A`, street shadow teal `#26343A`. Dry late-afternoon sun from left; no rain.
- **Signage:** `永記鐘錶 WING KEE / WATCH CO.`, `WATCH & CLOCK REPAIRS`, house `63`,
  vertical red `專修各國鐘錶`; left `德昌茶莊` + green/white awning x0–25%.

### S7 Pocket watches CU 41.000–44.267 — zone: shop interior
- **Camera:** extreme CU locked-off, rack focus left→right ~42–43.5 s.
  Dark watch left-centre (38,52) Ø~21%w sharp at start; gold watch right
  (64,52) Ø~32%w blurred → sharp at end (cream dial, hands ~10:09, static, no ticking).
- **Palette:** gold case `#D5BB96`, cream dial `#EFE3C8`, dark dial `#22392F`
  gold numerals `#C9A848`, BG deep brown `#3A2418` bokeh. Warm tungsten.
- **Signage:** dials `WING KEE / HONG KONG`; price tag bottom-right `No. 631` (partial).

### S8 Wing Kee wide → Victoria Bank morph 44.267–51.500 — zone: WingKee + street
- **Camera:** same shop, wider locked-off (roof + sky + power lines visible,
  shop smaller, FG umbrella/head right blurred same position). **Morph
  46.3–50.8** (midpoint ~47.3): neighbours ghost-replace with modern glass
  towers, Wing Kee → `維港銀行 VICTORIA BANK` (tiled roof retained, house `65`),
  man + bicycle fade out, red ped signal → green walking figure, sun →
  overcast rain, dry → wet reflective road. 49.8–51.5 rack focus bank →
  FG woman+red umbrella right (sharp at end): umbrella x60–100% y12–52, head x70–88% y60–92.
- **Palette modern:** glass `#26383F`, bank sign white/teal glow `#8CB2BB`,
  5G red `#C0271B`, wet street `#202F2A`, rain streaks.
- **Signage:** `維港銀行 VICTORIA BANK`, `ATM` ×2, `4.28%` poster,
  left `社會便利店`, right red `5G 無限數據 $128 每月`.

### S9 Fruit market 51.500–54.000 (fastest) — zone: market stall (street)
- **Camera:** street-level tracking/push-in along stall (~35 mm, shallow DOF).
  Fruit FG left/centre x0–72% y38–100 (oranges front, red apples left,
  yellow-green behind). Red cone lamps y6–30 receding centre-right (bokeh).
  Woman+red umbrella right @51.5 (umbrella centre ~86,28 Ø~26%w, figure
  x82–100% y30–100) exits right by ~53; by 54.0 fruit fills frame, umbrella sliver only.
- **Palette:** oranges `#E8862A`/`#63270C`, apples `#A81E1E`, lampshade `#B13521`,
  bulb core `#FAF6F3`, BG `#1B2E33`. Light rain in lamp light, wet reflections right.
- **Signage:** handwritten centre (47,45→42) `砂糖桔 $18/斤`, sharp throughout.

### S10 Aerial street canyon 54.000–58.000 — zone: street (overhead)
- **Camera:** high-angle ~60° down along neon street between rooftops,
  slow dolly-forward + slight descent (~28 mm, deep focus). Street centre
  x~48% top-centre → bottom-centre; cars toward camera, red taxi bottom-centre growing.
  Hero tiny umbrella ~(50,88)@54 → ~(49,82)@58, Ø~2%w — only saturated point.
- **Palette:** rooftops `#252B28`, neon green `#2EE6A8`, neon red `#E8321B`,
  window amber `#E8B46A`, wet street `#3A4A4E`. Light rain/haze.
- **Signage:** left green `萬興茶樓`, gold `新華理髮`; right red `海景旅館`
  (largest x64–72% y58–92), white `永安藥房`, gold `明興電器`, green shield `押`
  pawn top-centre. Lit windows left block x0–42% (silhouettes, laundry, AC).

### S11 Ferry alley 58.000–61.467 — zone: harbour via alley gap
- **Camera:** static then slow pan right 58.5+ (~35 mm). Gap between dark
  buildings (left x0–31%, right x57–100% @start), harbour strip x31–57%.
  Ferry (43,63) Ø~22%w×12%h moving L→R in gap, bow right, wake, red flag
  dot above stern; exits left behind building by ~59.5. Pan reveals open
  water + lit far-shore tower; right lit apartment window/balcony (warm
  lamp, teapot shelf, red cloth) grows to x62–100% y18–80 by 60, fills by 61.0.
  AC unit right building x~52% y25 → centre.
- **Palette:** buildings `#0E1A1B`/`#122021`, water `#647373` (lit `#3E5A68`),
  skyline `#3C424A`, window warm `#E8C88A`. Darkest shot since S1; rain over water/buildings.
- **Signage:** none legible. Red ferris far shore centre (43,38) Ø~7%w.

### S12 Map returns 61.500–65.000 — zone: shop interior (`mapProp`)
- **Camera:** same sheet/framing family as S3, held closer, no pull-back.
  Map fills x0–100% y~10–95%; very slow push-in/drift only; hard cut on map to water.
- **Palette:** paper `#CFC7B4`–`#A2A797` (shadow median `#787565`), ink `#2E2A24`,
  junk muted red, tree `#5A6E4A`-family, fabric `#1E3438`. Warm upper-left, folds at vertical thirds.
- **Signage:** `Twelve steps from the sea` (top hand-lettered), `Daddy's shop`
  + clock-building centre-left. Junk left edge x0–6%, big tree right x68–85%
  y30–62, red X at roots, stick figures + footprint trail.

### S13 Water → plaque 65.000–72.500 — zones: water texture → shoreline
- **Camera:** full-frame glittering water 65–66.5 (no horizon, ~50 mm) →
  **tilt-down 66.5–67.5** water becomes wet-pavement reflection →
  67.5–72.5 high-angle ~60° down locked-off, plaque centre x28–82% y48–82,
  gold line off both edges ~15° diagonal.
- **Palette:** glitter `#C6B384`–`#BDB08F`, dark water `#445550`–`#596861`,
  plaque brass `#987747` (weathered median `#676249`), pavement `#212829`–`#364B4B`,
  red reflection `#512525` (lit core brighter), teal reflection `#1E393D`.
- **Signage:** plaque verbatim `舊海岸線` over `FORMER SHORELINE` (engraved serif, 4 screw heads).
- **FX:** red-umbrella reflection grows top-right (faint ~68 → canopy x62–95% y8–38 by 71–72);
  teal/cyan neon reflection left x8–22%; rain specks/ripples, increasing streaks on pavement from ~68.5.

### S14 Feet on gold line 72.500–77.267 — zone: shoreline
- **Camera:** low ground-level CU (~25 mm, shallow DOF), near-locked-off.
  Dark trousers + worn dark shoes (gold buckle) centre x35–85% y0–80: feet
  enter/step, pause straddling gold line (x~38% y30° → bottom x~75%), one
  foot lifts/resettles on line ~74–76. **No umbrella in this shot.**
- **Palette:** pavement `#131718`–`#263336`, shoes `#171D1F`, trousers dark
  teal-grey, gold line muted brass, BG `#1B2021`–`#27313B`, warm bokeh `#F2D492`-family left + red right.
- **Signage:** none.

### S15 Big tree wide 77.267–84.500 — zone: banyan + shops
- **Camera:** reveal — starts occluded by dark pillar/building left x0–52%,
  pan right + slight push 77.3–80.5, then near-hold slow drift right to 84.5.
  Banyan centre-left (trunk x32–48%, canopy x5–100% y0–48), low stone seawall
  y68–82, wet pavement FG y82–100 with sign reflections. Woman small right
  of trunk x55–60% y50–80 (teal coat, grey hair, red umbrella x50–62% y48–58,
  lit `#AA3228` shadow `#7A4A3F`); stands looking down, bends/crouches to
  roots by ~83–84.5 (umbrella tips). Red taxi behind x72–100% y58–68 ~79–84.
- **Palette:** leaves `#3B4C39`–`#314329`, trunk dark brown-black, amber shop
  `#97663F`–`#A56A3E`, coat `#40524E`, pavement near-black teal. Light rain, lamps through canopy.
- **Signage (BG blurred, fragments only):** left amber `成記茶…` (partial, x13–28% y42–48);
  centre `…停車場入口` (`入口` clear, full `停車場入口` readable in S18);
  right teal-white sign (blurred, x63–82% y42–52 — do not invent verbatim).

### S16 Hand at roots 84.500–89.500 — zone: banyan roots
- **Camera:** ECU ground level among roots (~50 mm, shallow DOF), slow push-in.
  Gnarled root bark left/right edges, dry leaves + soil centre-bottom.
  Hand (teal sleeve left x8–35% y30–85, skin `#B38972`) brushes leaves aside
  ~85–88, revealing teal tin sliver x35–75% y62–85 by 88–89.5. Hand-only motion.
- **Palette:** sleeve `#1A4547`, skin `#A57D67`, leaves `#221C13`–`#3A2418`,
  root bark grey-brown, tin glimpse `#2E6B66`-family. **Signage:** none.

### S17 Tin lid 89.500–94.767 — zone: banyan roots (tin prop)
- **Camera:** ECU push-in 85–94.7 locked axis on lid art. Teal-green rusted
  tin fills frame; oval medallion x18–72% y12–62: red junk (two sails + red
  sun disc) on cream, gold pinstripe border, harbour-line motif points.
  Droplets + rust speckle. Tail ~92–94.767 thumb bottom-right, lid starts
  to lift; last frames lid raised, shells blurred inside (rack focus).
- **Palette:** lid median `#436156` (lit `#5E8A7A`), sails `#B04A38`-family,
  medallion cream `#EFE3C8`-family darkened, rust `#6E3B26`-family.
- **Signage:** none beyond pictogram.

### S18 Shells → pull-back → sunset → title 94.767–122.767 — zones: banyan → ext-C
One continuous shot, five beats:
1. **94.767–~100 held open tin, top-down CU:** hands hold tin centre; two
   white scallop shells smiley faces (large left x12–38%, small right
   x42–62%), labels beneath `Daddy` (left) / `Me` (right) on paper scraps,
   red string/ribbon bow right of small shell x72–85%. Rack/slight rise 94.8–96.
   Shells off-white `#E8E2D2`-family (shadow median `#43463D`), aged cream paper, tin walls dark teal.
2. **~98–106.5 pull-back/tilt-up:** hands+tin shrink left-of-centre; woman
   (grey hair, teal hooded coat, back to camera) seated on stone seawall at
   tree base; red umbrella planted in seawall right FG (canopy x66–88%
   y38–85 by 106, shadow `#822019`, lit `#D32A21`-family). Red taxi passes
   full width behind ~105.5–107 (median `#532927`/lit red), traffic light red, wet road.
   Signage BG soft: centre-left `停車場入口` (dark sign white chars, x22–44% y8–22 @106),
   right teal `大安藥房`-family (partial only — do not treat as verbatim beyond `停車場入口`).
3. **~106.5–107.5 in-shot morph to sunset memory** (not a cut; peak
   luma-diff d=16.5 @f3181/106.033, elevated 105.7–107.3): taxi/signs/umbrella
   ghost out; golden sunset, sea, mountains, junks ghost in, during pull-back.
4. **107.5–116.5 sunset memory hold:** wide, very slow drift/pull-back.
   Father+child silhouettes seated centre on seawall x44–56% y44–68 (back to
   camera, father's arm around child; appears ~108, formed by ~109); 2–3
   junks right/centre (hero x62–78% y36–56, sails orange `#E8862A`/`#F0E5B5`);
   same big tree left (trunk x18–30%), stone seawall, sea + misty mountains.
   Palette: sky `#EEDFB0`–`#DDD1B3`, sea `#C8A988`–`#CEB292`, wall `#1E1C1A`–`#262423`, sunlit green leaves.
5. **~116.5–122.767 fade + title (in-shot, no cut):** fade to black
   ~116.5–118; centred white serif title fades in: `離海十二步` (large) over
   `Twelve Steps from the Sea` (small caps), centred ~x50–72% y38–52;
   holds, begins fading down by ~121–122.767. BG near-black `#030608`. End f3682; no credits.

## 3. Shared world coordinate contract (main world, metres)

**All builders place geometry in this one frame.** Local offsets inside a
prop are yours; zone positions below are not. `z` increases southward:
harbour (far north, −z) → crossing → WingKee/tram → day row → shoreline
line/plaque → banyan → south shops (+z).

| Zone / anchor | Contract coordinate | Meaning / notes |
|---|---|---|
| `harbour.water` | water plane, z under -100 (quay edge z approx -100) | North of the city. Nothing city-side south of the water except ferry/pole FG props. |
| `harbour.ferryTrack` | ferry centre travels `x -130 → 70`, fixed `z = -255` | S1 + S11 ferry. Screen check: centre 33%W@0s → 57%@6.267s (S1 camera), (43,63)% in S11 alley gap. Wake trails −x (behind, west). |
| `harbour.skyline` | building row at `z = -438`, waterline foreground of it at `z ≈ -100` | Far shore. Supertall screen x24-29% (S1), diagonal-X tower screen x73-78% — place by screen match at this z, verify in still. Mountains/sky behind (more negative z than) -438. |
| `harbour.ferris` | far shore at skyline, z approx -438 | Screen target only (no recorded world x): centre (44,60)% dia ~5%w in S1, (43,38)% dia ~7%w in S11. Red #C0272D ring + spokes. Place x to hit screen target, keep z at skyline. |
| `harbour.pole` | foreground left, S1 only (t under ~2 s) | Screen x10-19% at t0, lamp (16,38)%. Camera pan exits it; do not reuse in other shots. |
| `crossing.zebra` | zebra crossing band, z approx 20 to 45 | S2 top-down + S6 FG road + S10 street. Screen-verify stripe angle (S2: ~22 deg off vertical). |
| `crossing.hero` | hero red umbrella path over crossing.zebra | S2 screen keys in section 2 are contract; world path derived from S2 camera keys. |
| `crossing.manhole` | on crossing, screen x58-78% y3-40% at 6.3-7 s | Exits top on pull-up ~7.5 s. |
| `shop.wingkee` | shopfront plane z approx 52, centred screen x27-70% in S6 | Tiled roof, signboard, display window left, doorway right per section 2 S6/S8. |
| `shop.wingkee.door` | door centre x=18.4, z=53.4 | Exact prior-proven anchor. Man/shutter/clock action keys off this x/z. |
| `shop.mapProp` | [11.8, 1.05, 47.4] (x,y,z) | Exact inside-shop position for treasure-map sheet (S3, S12). Inside (north of) z~52 frontage, surface at y~1.05. Map CU cameras frame this prop; do not move it. |
| `street.tramTrack` | tracks at z=60.6, running along x (east-west) | Tram travels along x. S4/S5 camera rides this track. South of shop.wingkee frontage. |
| `dayrow.buildings` | daytime old-town row at z=80 | S5 day half (31.5-35.267) shopfronts. |
| `dayrow.signs` | sign boards at z=75.8, facing north (-z, toward tram/street) | Vertical boards proud of z=80 facades, toward the track. Text in section 2 S5. |
| `shoreline.brassLine` | brass/gold line at z=98, running along x | S13/S14 line. Screen ~15 deg diagonal in S13 (camera yaw), straddled by feet in S14. |
| `shoreline.plaque` | [19.5, 0.09, 98] (x,y,z) | Exact plaque centre, lying in pavement at brass line. Text: former shoreline plaque (section 2 S13). |
| `banyan.planter` | (20, 0.45, 108) (x,y,z) | Exact planter centre; y=0.45 planter top / trunk base. S15-S18 tree. |
| `banyan.trunk` | trunk rising from banyan.planter | Canopy over street in S15 (screen x5-100% y0-48). Roots and tin at planter base. |
| `banyan.roots` | at planter base, around trunk | S16 hand/tin reveal; S17 tin sits here. Tin is carried by hands in S18 beat 1 (refs.tin, refs.tinLid). |
| `shops.nightRow` | night street shops at z=128 | South row behind banyan. S15/S18 blurred BG fragments (section 2). |
| `extc.seawall` | ext-C local frame: seawall group at world origin, looking -Z | See 3.1. Independent of main-world z. |

### 3.1 Ext-C frame (S18 sunset memory, t from 105)

`extC` is a **separate local world**, not main-world geometry: its root
group sits at the world origin and its camera looks toward **-Z** at
sea + sunset sky. Inside ext-C: stone seawall across the foreground,
big tree left (trunk screen x18-30% in memory hold), sea beyond the wall
(-Z), distant misty mountains on the horizon, 2-3 junks with orange
sails on the water. Father+child silhouettes seated on the seawall
centre (screen x44-56% y44-68, from ~108).

Why a separate frame: at the morph (~106.5-107.5) the night street
(main world, seawall at banyan/shops) cross-dissolves to memory sea.
If ext-C reused main-world coords it would collide with harbour water
(z under -100) and the south shops (z=128). Collector rule in section 6
hides every main-world root from t=105 so only ext-C renders.

### 3.2 Anchor name registry (must use these names)

Every module returns `anchors` keyed by these names (section 4).
Anchor = named `Object3D` (usually empty) placed at the contract
coordinate; parent meshes to it so the collector/camera builders can
find it without knowing your internals.

- Harbour: `harbour.water`, `harbour.ferryTrack`, `harbour.skyline`, `harbour.ferris`, `harbour.pole`, `harbour.alleyGap` (S11 gap)
- Crossing: `crossing.zebra`, `crossing.hero`, `crossing.manhole`, `crossing.crowd`
- Shop: `shop.wingkee`, `shop.wingkee.door`, `shop.wingkee.signboard`, `shop.mapProp`, `shop.displayWindow`, `shop.pedSignal`
- Tram/street: `street.tramTrack`, `street.tram` (moving), `street.dayrow`, `street.dayrow.signs`, `street.marketStall`, `street.taxi`
- Shoreline/banyan: `shoreline.brassLine`, `shoreline.plaque`, `banyan.planter`, `banyan.trunk`, `banyan.roots`, `banyan.canopy`, `shops.nightRow`
- People/props: `woman.redUmbrella`, `man.shutter`, `tin`, `tinLid`, `hands`
- Ext-C: `extc.seawall`, `extc.tree`, `extc.sea`, `extc.junks`, `extc.fatherChild`

## 4. Module API (every builder module, no exceptions)

```js
export function build(THREE, scene, R) {
  // create ONE root Group, add it to scene exactly once here,
  // build this module's zone only, in main-world (or ext-C local) coords.
  return { group, update, anchors, refs };
}
```

| Member | Contract |
|---|---|
| `build(THREE, scene, R)` | `THREE` = three.js namespace passed in (do not import your own copy). `scene` = collector scene; builder adds its root `group` to `scene` **exactly once** inside `build` (collector never re-adds). `R` = shared registry passed by collector: resolved contract values (anchors from already-built zones, palette, seed 1723, helpers). Read coords/anchors from `R` or section 3 — never hardcode a second copy of another zone's position. |
| `group` | The single root `Group` for this module/zone. Collector toggles visibility on this root (section 6); builders must not nest module roots inside each other. |
| `update(t)` | Pure function of absolute `t` (seconds, 0-122.767). Deterministic, seekable/idempotent (scrubbing backwards must restore state — no accumulated deltas, no wall-clock, no `Date.now`/`requestAnimationFrame` state). Sets all animated refs (ferry x, hero umbrella, shutter, morph fades, tin lid…). Out-of-range `t`: park/hide only via your own refs; collector root-hide (section 6) still wins. |
| `anchors` | Plain object, names from section 3.2 registry only: `name -> Object3D` at the contract coordinate, parented under `group`. Every anchor your zone owns must be present even if currently invisible. |
| `refs` | Plain object of animated/named meshes the collector or camera may need (e.g. `refs.ferry`, `refs.heroUmbrella`, `refs.shutter`, `refs.tinLid`, `refs.taxi`, `refs.bankSign`). Document each key in your module header comment. |

Rules:

- One module per zone/segment (section 5 map). Do not build another
  builder's zone "while you are there" — that is how duplicate ferry/
  shopfront geometry happened in the lost build.
- No per-module camera, renderer, FOV, or resize handling (section 6).
- No global mutable state shared between modules except through `R`.
- Materials/textures: procedural only (no stock/AI-gen/reference pixels,
  per PLAN section 5). Canvas textures for signage/map/tin art are fine.
- Return value is the only interface. Collector must not reach into
  `group.children` by index or name-guess your internals.

### 4.1 Export dedupe lesson (single export names, alias caution)

The lost build had builders exporting the same builder under several
names (e.g. `buildShot1`, `buildHarbour`, default alias) and collectors
importing aliases — merges then ran the same zone twice or picked the
wrong copy. Therefore:

- **Exactly one canonical export per module: `export function build(...)`.**
  File name = zone name (e.g. `harbour.js`, `extc.js`).
- **No aliases**: no `export default build`, no `as buildHarbour`
  re-exports, no second named builder in the same file.
- Helper functions stay module-private (unexported) unless the collector
  contract names them in `R`. Never export a helper with a zone-level name.
- If you need another zone's builder, stop — that is a collector/`R`
  decision, not an import between builder modules.

## 5. Camera contract (`camera3d.cameraAt(t)` merge windows)

One camera author owns `camera3d`; zone builders supply **anchors and
screen targets, never their own camera keys**. `cameraAt(t)` returns
camera position/lookAt (and any per-shot fov-distance keys) as a pure
function of absolute `t`. Merge windows are fixed:

| Window | t range | Shots | Zones in frame | Notes |
|---|---|---|---|---|
| main | 0 – 61.5 | S1–S11 | harbour, crossing, shop, tram/street, market, alley | Includes S11 tail to 61.467; cut at 61.500. |
| extA | 61.5 – 84.5 | S12–S15 | mapProp, shoreline, banyan (wide reveal ends at window edge) | S15 ends 84.500. |
| extB | 84.5 – 105 | S16–S18 beats 1–2 | banyan roots, tin, hands, woman on seawall (night street BG) | Ends at 105, **before** the 106.5 morph — collector-hide starts at 105 (section 6). |
| extC | 105 – 122.767 | S18 beats 3–5 | ext-C only: seawall at origin, sea/-Z, junks, father+child, title | Morph ~106.5–107.5, fade ~116.5–118, title to end. |

Rules:

- Windows are **merge** boundaries, not shot boundaries: S11 tail and
  S18 beats straddle windows by design (see table). Camera keys must be
  continuous across a window edge within a shot (S11 pan, S18 pull-back)
  except at hard cuts listed in section 1.
- Per-shot camera moves (pan/push/pull-up/ride/tram-tracking/rack-focus
  stand-ins) are specified in section 2 screen terms. Translate to world
  keys against section 3 anchors (door, mapProp, plaque, planter…), then
  verify at the §2 still times.
- DOF/rack focus (S7, S8, S17 tail, S18 beat 1): camera3d/collector owns
  focus distance per `t`; zone builders expose `refs` only, no post FX.

### 5.1 FOV lesson (`fov=40` forced — design keys AT fov 40)

Hard lesson from the lost build: the collector **forces camera fov = 40**
at merge. Builders who designed/tuned camera keys at a wider local fov
(the failed case was fov 58 and up) got silently tighter/cropped framing
at merge — shots designed wide arrived cropped. Therefore:

- Design and still-test **every camera key at fov 40** (three.js vertical
  fov, canvas 1280x640). Section 2 "~35 mm / ~50 mm feel" notes are
  subject feel only — they are NOT a licence to set fov per shot.
- Do not set `camera.fov` in any zone module. If a wider feel is needed,
  move the camera back / lengthen the dolly at fov 40; never raise fov.
- Survivor note: `sandbox_src/camera_post.js` used VFOV 30 for the
  10 s cut — superseded for the full-film merge by forced fov 40. When
  porting its keys (S1 truck/pan, S2 pull-up), re-derive distances at 40
  and re-verify screen targets in section 2 before merging.

## 6. Collector-hide lesson (visibility by root, t from 105)

Collector owns root visibility per window (section 5). Builders must
assume their root will be toggled externally and must never fight it.

- **At t from 105: hide ALL main-world roots** — harbour, crossing,
  shop, street/tram, shoreline, banyan, south shops — every root group
  returned by main/extA/extB builders (`group.visible = false` on the
  root, not per-mesh). Only the ext-C root is visible. This is what
  prevents harbour water (z under -100) and night shops (z=128) from
  bleeding into the sunset-memory frame.
- Same rule per window generally: a root is visible only in its window
  (plus in-shot morph overlaps explicitly in section 2: S5 tram wipe,
  S8 morph, S18 beats 1-2 before 105). Hidden roots still receive
  `update(t)` calls if collector chooses — `update` must tolerate any `t`.
- Ext-C builder: your root is the sole visible root from 105; before
  105 the collector hides it. Do not self-show.
- Morph beats (S5, S8, S18 ~106.5–107.5) are driven by `update(t)` fades
  on `refs` **inside the visible window's roots** — never by un-hiding a
  neighbouring window's root early. S18 night→sunset is extB→extC at the
  105 boundary with the visible morph completing inside ext-C frames.

## 7. Builder checklist (before handing back)

1. Read this file; zone, anchors, coords, and window match sections 2–6.
2. Single export `build(THREE, scene, R)` per section 4.1; no aliases.
3. `anchors` uses only section 3.2 names, at section 3 coordinates.
4. `update(t)` pure/seekable; stills checked at your shots' section 2 times.
5. Camera keys (if camera author) designed and verified **at fov 40**.
6. Signage verbatim per section 2 — blurred/partial signs stay partial;
   do not invent text where the shotlist says fragment-only.
7. Red discipline: hero red only where section 1 chain allows.
8. No host installs, no per-module renderer/camera/FOV. Scratch cleaned.

## 8. Provenance / open screen-matched items

- Exact prior-proven coords adopted verbatim: harbour water/ferry/
  skyline (§3), `shop.wingkee.door (18.4, 53.4)`, `shop.mapProp
  [11.8, 1.05, 47.4]`, `street.tramTrack z=60.6`, `dayrow z=80 / signs
  z=75.8 facing north`, `shoreline.plaque [19.5, 0.09, 98]` on line
  `z=98`, `banyan.planter (20, 0.45, 108)`, `shops.nightRow z=128`,
  ext-C seawall-at-origin looking -Z.
- Screen-matched (no recorded world number; hit the §2 screen target at
  the §3 z): `harbour.ferris` x, supertall/diagonal-X tower x at z=-438,
  `crossing.hero/manhole` world path, market-stall and alley-gap world
  placement. Mark these clearly in your module header so the next builder
  does not treat your screen-fit as a proven coord.
- Shots S3/S12 map texture, S13 plaque, S16/S17 tin, S18 shells/title are
  canvas-texture props on the anchors above — art is yours, placement is not.