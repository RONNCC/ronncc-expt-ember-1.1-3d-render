# CLIP-REPORT — clipping / floating / coplanar audit (read-only)

Scene: /work/world3d harbour3d, street3d, tram3d, props3d, ext60-a/b/c, camera3d (+ scene.html VIS windows read-only).
Method: static coordinate arithmetic on geometry sizes/positions per file:line. No module edited. No render run.
Counts: P0 = 6, P1 = 19, P2 = 28, cross-window = 6. Total 59 items.

Context that changes severity: scene.html VIS windows are exclusive (main <61.5, extA 61.5-84.5, extB 84.5-105, extC >=105), so cross-window duplicates never co-render. Items marked [XW] are safe only while that exclusivity holds; they pop at window cuts.

## P0 — visible breakage / camera inside geometry

1. street3d.js:263-264 shutter embedded in door box. Door box (257) z=1.3+-0.075 (1.225..1.375), y 0..3.1. Shutter slats at group z=1.32+-0.04 (1.28..1.36), same width/y-range: slats fully inside solid door box, invisible at every shutter height. Fix: shutter.position.z to 1.42 (front of 1.375 + half slat 0.04 -> z>=1.415), or cut door box to a frame.
2. camera3d.js:188-190 (S11) camera pos [38,2.8,44] is inside street3d.js:389 canyon north-row building bn at x~37+rnd*2 (spans ~34..44, z 39.5..48.5, h 20-38) and coplanar with harbour3d.js:312-313 alley south faces z=44. Box is FrontSide so view survives by backface culling only. Fix: skip/shift the x=37 canyon building, move canyon row z to >=49, or move S11 camera to z<=39.
3. harbour3d.js:316-317 + 327 litWin/lwR coplanar: lwR plane x=2.4 (22x28, y 2..30) and litWin plane x=2.4 (8x4.5, y 2.75..7.25) overlap same x plane -> z-fight in overlap patch in S11 pan target. Fix: litWin.position.x = 2.32 (8cm proud toward lane) or carve lwR.
4. ext60-b.js:317-319 tin outer walls are single-sided planes (sideMat FrontSide) facing outward. S18 top-down CU looks at wall interiors -> walls culled, tin see-through from above except floor band. Fix: sideMat.side = DoubleSide (or add inner walls full height 0.09, currently only 0.035 band at 324).
5. tram3d.js:112-120 + 93-97 hero tram floats: bogies bottom y=0.30 (box y0.55 h0.5), no wheels, rail tops y=0.08. Gap 0.22m under bogies in S5 exterior/pull-back views. Fix: bogie y to 0.33 with wheel cylinders r0.3 touching rail top 0.08, or lower bogies to y=0.33 (bottom 0.08).
6. tram3d.js:229-231 passing tram floats: body box y2.0 h3.1 bottom=0.45, passing rails top 0.08. 0.37m float during 28.8-31.2 full-frame occlusion. Fix: body/roof/flank y -= 0.37 or add bogie boxes reaching y=0.08.

## P1 — floating / intersecting, likely visible

7. street3d.js:198,209 signboards are BoxGeometry with map: texture repeats on all 6 faces; from oblique S6/S8 angles side/top faces show squeezed/mirrored text. Same pattern: vert sign 217, housePlate 222, nb 230, smallSign 244, props3d.js:417-418 priceTag box. Fix: use PlaneGeometry for text face + plain backing box (cf. tram3d.js:274 pattern), or multi-material box with blank sides.
8. street3d.js:217 vert sign floats 0.36m off facade: box z 0.01..0.19 vs facade front z=-0.35, no bracket. Fix: z=-0.26 (back at -0.35) or add bracket arms.
9. street3d.js:222-224 house plates 63/65 float 0.12/0.14m off facade (back -0.23/-0.21 vs facade -0.35). Fix: z=-0.32.
10. street3d.js:244-249 small signs float: ATM plates back -0.19 (gap 0.16), poster428 back -0.22 (gap 0.13). Fix: pack z so back = -0.35.
11. street3d.js:249 fiveG sign floats in air: x=11.5 is past facade edge (7.5); behind it bankTower front z=-1.0, plate back -0.34 -> 0.66m gap. Fix: move to tower face z=-0.94 or add backing panel to facade.
12. street3d.js:227-230 + 247 convMat (fade-in) sits 0.115m in front of nb sign, same centre y=4.1, narrower (3.4 vs 5.6): nbMat never fades, so during/after S8 morph the 德昌茶莊 edges peek around 社會便利店 plate. Fix: fade nbMat out with morph (make it transparent + opacity=1-morph in update 514-519 block).
13. street3d.js:287 bicycle lean rotation.z=0.1 about ground origin: east wheel bottom +0.024 floats, west wheel bottom -0.087 sinks below pavement. Fix: rotation.z=0.06 and group y+0.03, or set wheel y per side.
14. street3d.js:346-348 stall canopy poles poke through canopy: poles x=+-9.5 z=1.2 top y=3.1; canopy rotated x=0.12 -> at z=1.2 canopy y=2.92. Pole tips protrude 0.18 above canopy. Fix: pole h to 2.9 (top 2.9) or move poles z to canopy edge.
15. street3d.js:356-357 fruitSign floats: plane at y2.6 z=-1.35, top edge 3.25 touches canopy underside (~3.23) only at centre line; sides unsupported, no hangers. Fix: add 2 thin hanger cylinders sign-top to canopy.
16. tram3d.js:150 pantograph slab (y4.25 h0.1) floats 0.24m above roof top 3.96+, no arms. Fix: add 2 arm cylinders or lower slab to y=4.01.
17. tram3d.js:163-164 hanging straps float: strap cyl tops y=2.9, ceiling bottom 3.51 -> 0.61m gap; strap x positions also mismatch pole x positions. Fix: lengthen straps to ceiling or delete.
18. tram3d.js:175-177 seated figures have thigh boxes ending mid-air (no shins/feet): thigh front ends at bench edge x+0.47, y~1.6 floating stump visible from low interior cam. Fix: add shin boxes down to floor or shorten thighs to bench depth.
19. tram3d.js:245 day-row awnings: reversed pitch + gap. Rotated x=0.42: street edge (z74.5) is HIGHER (y3.15) than facade edge (z76.7, y2.25), and facade edge stops 0.3m short of face z77. Fix: rotation.x=-0.42 and centre z=75.9 so back edge y~3.15 meets facade.
20. tram3d.js:273-275 night neon sign plane z=76.85 vs backing box front z=76.86: 1cm separation, z-fight risk at tram distance/grazing angle. Fix: plane z=76.78.
21. ext60-a.js:490-499 walker shoes float 0.08m: sole bottom = hip0.98-0.90+0.0 = 0.08 at neutral leg (S14 hero feet CU). Fix: shoe.position.y -0.90 -> -0.98.
22. ext60-b.js:437-445 planted umbrella floats beside wall: umbA z=110.85 is 0.05 south of seawall south face (110.8), tilted shaft bottom y~0.53 in air, never reaches wall top or ground. Fix: umbA z to 110.6 (over wall top 109.9..110.8) so tilted shaft embeds in wall.
23. ext60-a.js:353-361 plaque stack: plaqueBase bottom y=0.035 floats above ground 0; plaqueFace plane 0.007 above base top; screw bottoms 0.0025 above base top. At S13 CU these gaps show as shadow lines / floating face. Fix: plaqueAnchor y 0.09->0.055 (base bottom 0.0, face on base top), screws y -=0.005.
24. ext60-b.js:412-415 seated woman coat bottom floats 0.03 above her seawall top (coat bottom group+0.03, wall top group+0.0) and thighs (428) have no shins: thigh ends mid-air over wall top. Fix: coat y 0.33->0.30, add shin cylinders down wall south face or tuck thighs under coat hem.
25. ext60-b.js:321+330-334 shells intersect sand floor plane: floor y=0.025, shell centres y=0.021 with dome height ~0.025*r above centre line -> domes clip through floor plane. Fix: shells y to TH/2-0.012 or floor y to 0.012.

## P2 — minor gaps, coplanar stacks, sorting hazards

26. street3d.js:79-89 ground y=0 plane vs zebra stripe boxes bottom y=0.0 (group 0.02 - h/2 0.02): box bottom faces exactly coplanar with ground (hidden, but edge-on S2 top-down the stripe sides start at ground with no reveal). Acceptable; raise group to 0.03 if flicker seen.
27. street3d.js:100 puddles y=0.025 intersect zebra stripe boxes (top 0.04) where they overlap: puddle plane slices through stripe sides. Fix: puddle y to 0.045 near zebra or move puddles off band.
28. street3d.js:389-393 canyon neon/pawn planes float 0.2m off facades (48.7 vs face 48.5; 71.3 vs 71.5), no backing. Aerial S10 oblique reveals floating cards. Fix: z to 48.56 / 71.44 + thin backing boxes.
29. street3d.js:175-180 WingKee roof tile rows y=5.95 vs roofSlab top: tiles rotated x=0.42 same as slab, half-embedded 0.03 — intended shingle overlap, no fix.
30. street3d.js:266-270 hanging clock stem top y=3.52 passes through porch roof front edge (roof z spans ..1.45, bottom 3.19; clock at z=1.45 exactly roof edge). Stem clips roof edge corner. Fix: clockG z 1.45->1.38.
31. street3d.js:537,548-550 fg/tiny walkers bob y=|sin|*0.04: both feet float up to 4cm mid-stride (phase-correct for one foot, wrong for planted foot). Low risk at their screen size.
32. tram3d.js:135-144 glass planes bisect pillar/rail boxes (plane z=+-1.5 through boxes spanning 1.44..1.56). Visible window band is correct; upper glass g2 (140) is almost fully inside waist+upper band boxes: only y3.20..3.225 sliver visible — clerestory effectively solid cream. Fix if clerestory needed: move g2 z to +-1.57.
33. tram3d.js:249 day windows float 0.1m off facade (76.9 vs face 77.0), frameless planes. Fix: z=76.96.
34. tram3d.js:95 track bed top 0.04 vs rail bottom 0.02: rails embedded 0.02 into bed — fine. Rails at z60.6+-0.75 vs hero bogies see P0-5.
35. props3d.js:246-256 fabric edge droop verts sink to y=-0.089 rel mapProp, below table top (-0.055), inside table slab footprint: fabric edges clip into table top near perimeter. Fix: droop factor 0.55->0.25 or fabric y -0.045->-0.03.
36. props3d.js:259-278 map sheet troughs min y~-0.04 rel mapProp vs fabric peaks -0.041: ~1mm clearance patches, possible touch/z-fight at sheet low spots. Fix: mapSheet.position.y -0.02->-0.012.
37. props3d.js:326-328 shelf wall bottom y=1.0 world hangs behind counter with air below to ground (wall z=47.6 not over counter z50.3..51.3). Hidden by counter from S7 cam; visible if camera widens. Fix: wall h 2.2->3.2 centre y 0.9->0.4 (bottom at counter base level) or add side returns.
38. props3d.js:354-357 watch glass: rim plane 0.005*radius (~1-2mm) above dial, dome pole 0.326*radius proud of case front (0.11) — deep dome; MeshPhysicalMaterial transparent with depthWrite default true. Sorting vs dial OK (drawn after opaque) but glass-vs-priceTag/chain transparents none. Low risk; set depthWrite:false for safety.
39. props3d.js:361 crown cylinder rotated z=pi/2: axis horizontal X at watch top — side-knob look instead of top crown wheel. Cosmetic; rotate to axis Z (flat wheel facing viewer) if CU reads wrong.
40. props3d.js:417 priceTag corners: rotation (-0.9,0.12,0.06) at y=0.07 — lower corners sink ~1cm into pad, opposite corner floats ~1cm. Fix: y 0.07->0.085.
41. harbour3d.js:210-211 diagonal braces float 0.2m off diag tower front (back 10.2 vs face 10.0). Fix: z 10.5->10.3.
42. harbour3d.js:274-275 ferry flag at x=-24 floats: 6m west of upper-deck west edge (-18), no stern mast/pole reaches it (funnel x=-14 r2, mast x=18). Fix: add stern staff cylinder at x=-24 from deck y8.3 to flag, or move flag to funnel top.
43. harbour3d.js:329-333 heroGlow sprite at x=1.9 (scale x 11 wide sprite, billboarded) vs litWin plane x=2.4: sprite depth-tests against plane correctly; no coplanar issue once P0-3 fixed. Note only.
44. harbour3d.js:148,216,234 mist planes depthWrite:false no renderOrder: harbour sky/mist/sea-streak transparents are depth-separated (z -720..-428 vs water y0) — sorting OK. Water streaks y0.07..0.11 over water 0: 7cm at 300m distance, depth precision OK at near=0.1? If camera near/far ratio poor, streaks may flicker. Optional: streak y to 0.15.
45. ext60-a.js:326-342 reflection stack over ground: wash y0.02, teal y0.03, red y0.035, brass line box centre y0.02 (top 0.0325), plaque base bottom 0.035: wash plane slices brass line mid-height; all within 15mm at S13 grazing angle (~60deg down, camera 100m+ away in pullback start) — z-fight/sort flicker risk. Fix: wash 0.02->0.012, teal/red to 0.05/0.06, plaque per P1-23. All depthWrite:false already, so mainly depth-precision vs ground.
46. ext60-a.js:381-385 limbs: bottom ends embed in trunk (checked) OK. Aerial roots 440-444: drop tops reach y~7.5 at canopyAnchor 7.4 among leaf shell — attached plausibly. No fix.
47. ext60-b.js:236-242 road plane y0.005 over ground y0 (5mm), lane boxes y0.012 (7mm over road): grazing S15/S18 risk. Fix: road y to 0.02, lines y to 0.03 (boxes h0.012 centres).
48. ext60-b.js:290-297 shop win/sign planes float 0.02/0.06 off building faces (win z0.18 vs face 0.2; signs 0.14). Fix: win z=0.19, signs z=0.17. Minor at BG blur distance.
49. ext60-b.js:446-458 taxi plate floats 0.015 off body rear face (1.815 vs 1.8). Fix: x=1.805.
50. ext60-c.js:253-259 figure thighs sink into wallTop slab (thigh capsule bottoms ~0.07 below wallTop top 1.39) and shins at z3.05 are INSIDE wall box (wall z2.35..4.05, y0..1.25; shin y0.94..1.37) — legs buried in wall, thighs appear cut at wall top from north views. Sunset cam is south (backs), shins on far side hidden anyway. Fix if north angle ever used: seat figures at wallTop north edge z=2.6, shins z=2.25 (clear of face 2.35).
51. ext60-c.js:116-118 glitter plane y0.6 world vs sea y0.5 (seaAnchor y0.5 + local 0): 0.1m floating sheet; edge-on invisible (plane), from high pull-back may show parallax offset vs junks. Fix: glit y 0.6->0.54.
52. ext60-c.js:193-195 grass blade cones y0.1 h0.2-0.36 rotated z+-0.35: some blade bottoms float up to ~0.02 / sink 0.03 — negligible at FG bottom edge framing.
53. ext60-c.js:221-224 vines: tops at canopy y~4.35-4.7 vs blob centres y5.0+-0.7 scaled 0.85: some vine tops may hang 0.2-0.3 below nearest blob (floating vine tips). Fix: vine length +0.4 or centre y -1.1->-0.9.

## Cross-window [XW] — safe only under scene.html VIS exclusivity

54. extA ground (ext60-a.js:320, y0, 76x58 @20,110) vs street ground (street3d.js:80, y0, 240x260 @10,30): overlap x -18..58, z 81..139 coplanar y=0. Never co-visible (main vs extA windows). If VIS ever overlaps windows: instant z-fight. Keep exclusivity.
55. extA vs extB banyan at same anchor (20,0.45,108): A box planter 5.2^2 top y0.45 + trunk r1.5 (ext60-a.js:368-375) vs B cylinder planter r1.55 top y0.45 (coplanar tops!) + trunk r0.52 (ext60-b.js:250-256). Windows extA/extB switch at t=84.5 (a shot cut S15->S16) so pop is hidden by cut, but S16 ECU roots framing will see trunk radius change if any A element lingered. No fix needed while cut remains.
56. extA seawall (ext60-a.js:453, z112.5 top0.8) vs extB seawall (ext60-b.js:245, z110.35 top0.62): parallel walls 1.35m apart, never co-visible. extB woman/umbrella sit on B wall; in extA window the A wall is 2m south of B woman spot — window switch at 84.5 is a cut, OK.
57. extA duplicate map fabric (ext60-a.js:294-296, plane y0.97 7x4.6 @11.8,48.1) vs props3d table slab (world y0.905..0.995 @11.8,47.4): extA fabric plane slices through props table slab in extA window (S12, props visible). scene.html:73,150 hides extA mapSheet but NOT extA fabric. Visible: teal plane emerging from table sides 3.5cm below props fabric. Fix: hide extA fabric too, or delete extA fabric+sheet (props owns both).
58. street3d.js:328-348 stall (z79) intersects tram3d.js:243 dayrow buildings (z77..83) in main window: canopy back edge z77.0..80.5 inside building boxes x15.8..26.2. S9 camera looks at stall from street; S5 day camera looks at row — stall front (canopy edge z77 coplanar with facade face 77) may show as green sliver line on facades in S5 day tail. Fix: move stallAnchor z 79->74 (clear of face 77) — check S9 framing keys vs stall anchor refs.
59. street3d.js:389-393 canyon south row (z71.5..80.5) intersects tram dayrow (z77..83) in main window; dayrow roofs (bh 8.5-12.5) buried inside canyon buildings (hs 18-34). S10 aerial: canyon roofs occlude dayrow; S5: canyon buildings behind tram camera? S5 looks south-east, canyon south row at x -18..92 z71.5+ is in front of dayrow facades (77) — from tram (z60) looking south, canyon buildings (front face 71.5, h18-34) would BLOCK dayrow signs at z76.85 for x where they overlap! Signs y3.9-5 vs canyon front 71.5: line of sight from tram y~2.5 to sign y4 passes through canyon boxes. This may already be handled by sign x placements vs building gaps (9.5w on 11 pitch = 1.5 gaps only). Verify in S5 stills; fix: shift canyon south row x-block to end before x~90 day-sign range, or drop south-row buildings in x 20..90 segment during S5 (integrator visibility per shot, not module).

## Backface / mirrored-text check (planes)

- Correct (rotation.y=pi flips upright when viewed from -z side, text not mirrored): tram3d neon/day signs 274/296, street canyon south-row signs 408, ext60-a shop fronts 468, ext60-b shops 291/297, harbour ferry north strips 257-268, alley litWin 329.
- Correct facing +z (camera south): street ped signals 314-316, pawn 424, ext60-c sky 51 / ridges 85 (ShapeGeometry +z), titlePlane 329-330 (depthTest:false renderOrder 999 intentional overlay).
- Box-mapped text (all-face texture, side faces mirrored/squeezed): P1-7 list. Front faces themselves are NOT mirrored (+z face of BoxGeometry reads correctly from south; -z face reads mirrored from north — S6/S8 cameras are south, OK).
- DoubleSide text planes that mirror from behind: street3d fruitSign 356 (camera south only in S9, OK), props3d/ext60-a map sheets opaque from above; ext60-a sheet hidden by integrator (XW-57).
- Torus splash rings street3d.js:107 rotation.x=pi/2 is correct (torus axis -> Y, lies flat). Not a bug.
- ext60-b tin walls P0-4 is the one true backface-loss.

## Transparent sorting hazards

- tram3d glass/rain renderOrder 3/4 + depthWrite:false: correct layering. Cab glass 145 same order. OK.
- street3d morph transparents (wkMat/bankMat/bankTowers/smallSigns 197-249, update 514-519): all transparent:true with default depthWrite:true. Cross-fading co-located boxes (bankSign 0.105 in front of wkSign) sort per-object by distance; during morph both render, wk behind bank — correct order from south camera. From oblique east/west the two boxes side faces may interleave incorrectly. Low risk; set wkMat.depthWrite=false when opacity<1 if artifacts seen.
- harbour3d mist/streaks depthWrite:false, additive halo sprites: OK (P2-44 note only).
- ext60-c M() mats (18-19) flip depthWrite by opacity>0.6 in update (347): during crossfades depthWrite toggles — intended, watch sail/sea sorting at fades. Title backdrop/plane depthTest:false + renderOrder 998/999: intentional overlay, correct.
- ext60-a wash/reflections depthWrite:false all — order by distance to camera (all ground planes, near-parallel): sorting between wash/teal/red may swap by view angle. They are additive-ish flat tints; acceptable. Z-fight is the bigger risk (P2-45).

## Intentional intersections verified OK (no fix)

- Ferry hull/deck/upper embeds 0.1 (harbour3d 248-252), funnel into upper (263), bow into hull.
- WingKee porch pillars meet porch roof underside 3.19 vs 3.2 (street3d 258-259); roof tiles/ridge embed slab.
- Tram bench figures sink 0.12 into bench (soft sit, tram3d 173); fgWoman pedestal reaches floor.
- Watch stand posts/prongs meet bases (props3d 374-382); chain tube ends near pad y0.02-0.03.
- ext60-c couple thighs into wallTop: see P2-50 (borderline).
- Canyon roof caps embed building tops 0.05 (street3d 392-393).
- ext60-b taxi wheel/body/cab/roof contacts exact or embedded (446-455).

## Suggested fix order for integrator phase
P0-1 shutter, P0-2 S11 camera/canyon, P0-3 litWin, P0-4 tin DoubleSide, P0-5/6 tram floats; then P1 floating signs (one helper pass: move all sign planes to face-0.02 with backing), walker shoes, umbrella plant, plaque stack, bicycle lean, canopy poles.
