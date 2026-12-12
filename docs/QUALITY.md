# QUALITY — recreation grain/detail audit (read-only)

Scope: `../recreated_first10s_sandbox.mp4` (1280×640, 30 fps, 300 f, 10.0 s) vs
source `/Users/rghose/Downloads/output_progressive_c4abb1f2-da83-4339-ad7c-6496d285c10c.mp4`
at t=0, 2, 5, 6.5, 8, 9.5 s (matched stills viewed side-by-side, left=src, right=out).
Plus source-only outlook t=20/40/59 (§7) for the now-60 s target.

## 0. Measured summary (implement to these numbers, do not re-measure)

Mean RGB src→out and highlights:

| t | src mean RGB | out mean RGB | p95 (75th pct luma proxy) src→out | mean saturation src→out |
|---|---|---|---|---|
| 0 | 63,77,86 | 55,64,67 | 136→147 | 26.9→15.3 |
| 2 | 67,84,94 | 54,63,67 | 138→139 | 28.9→14.8 |
| 5 | 69,85,94 | 53,61,65 | 139→133 | 27.8→14.3 |
| 6.5 | 90,56,47 | 58,35,32 | 108→82 | 52.0→32.3 |
| 8 | 79,65,54 | 48,39,33 | 129→68 | 31.8→21.5 |
| 9.5 | 70,64,57 | 42,38,33 | 132→67 | 24.8→16.4 |

Reading: shot 1 out is ~12–27 pts/channel too dark and ~45% desaturated;
shot 2 is ~27–32 pts too dark with p95 highlights HALVED (no wet specular
highlights at all). Hard speckle in out raises Laplacian (shot2 lap 8.8–9.3
vs src 2.2–4.1) — i.e. noise is wrong-scale: harsh 1px grit over flat fields,
where src has soft, large-scale texture + bright local speculars.

## 1. Ranked gaps (top 8 first) — concrete fixes

### GAP 1 — Grade/exposure (affects every frame, cheapest win)
- Problem: flat dark vector look; sky nearly black at top, mountains uniform
  grey slabs, water near-black in shot 1. Skyline windows are the only bright
  thing → contrast inverted vs src (src brightest areas = sky/clouds, water
  highlight, warm windows all together).
- Fix (three.js): renderer.toneMapping = ACESFilmic, exposure 1.25–1.4;
  HemisphereLight sky `#5d7889` / ground `#2c3a3a` intensity 0.9; add faint
  DirectionalLight `#b8c8d0` 0.5 from upper-left. Target means above ±6 per
  channel. Lift fog colour to `#566976` (not black). Post: saturation ×1.35,
  slight teal-split (shadows → `#26384B`, highlights → warm `#F5E67D` tint at
  6–10% only near lamps/windows).
- Blender equiv: exposure +0.7 EV, lights as above, compositor saturation 1.3.

### GAP 2 — Water = one white specular band (shot 1, biggest single artifact)
- Problem: out water is a flat dark field with a single smooth white vertical
  specular column (moon-path fake). Src: dark rippled water, hundreds of
  short horizontal highlight facets, and a separate broken reflection streak
  under EACH lit building/ferry/light (warm + white, jittered).
- Fix: water plane MeshStandardMaterial color `#273A4C`–`#364A48`,
  roughness 0.22, metalness 0.1, canvas normal map 1024×1024 tiled 24×12,
  normalScale 0.6, animated offset (x +0.004/s, y alternating ±). Replace
  specular band with ~140 per-light streak planes: width 6–20px, height
  30–90px at 1280w, additive, alpha 0.10–0.30, colours sampled per source
  (warm `#F2D492`/`#F0BA7B` under lamps & ferry, white-blue `#cfe6ef` under
  towers/skyline), each broken into 4–8 horizontal dash segments with gaps.
  Delete any full-height smooth gradient band. Add ~400 tiny 1–3px sparkle
  quads alpha 0.15–0.5 random-scattered, twinkle by time hash.

### GAP 3 — Facades: uniform dot grid on flat boxes (shot 1 skyline)
- Problem: every building = same dark rectangle + evenly-sized evenly-lit
  dot grid. Src: varied building heights/setbacks, window cells with
  lit/unlit/blind variation (warm, cool-white, dark teal glass), edge-lit
  towers, rooftop clutter, AC units/antenna silhouettes, signs.
- Fix: per-building canvas emissive map 256×512 (512×1024 for the 2 hero
  towers), cell 8×12px at texture res: lit probability 0.18–0.28 varying per
  building, lit colour mix 55% warm `#F2D492`±10%, 30% cool `#d8e8ee`,
  15% dim amber; unlit = glass `#1c2c34` with 8% lighter `#33505c` blind
  variation. emissiveIntensity 1.6–2.2 (hero towers 2.4, edge strip lighter).
  Add per-roof: 2–6 small boxes (AC units 0.3–0.6%W), antenna line, parapet;
  1 sign plane per ~6 buildings (emissive, blurred 2px). Vary building
  albedo `#31383D`–`#4A5A60` by depth layer, fog blends far layer.
  Hero towers keep positions (lattice x≈24%W tapered; triangular x73–78%W
  SOLID X-braced — never wireframe pylon).

### GAP 4 — Shot-2 ground: flat olive stripes on flat dark asphalt
- Problem: stripes are clean flat bands, asphalt uniform dark. Src: wet
  coarse asphalt grain, worn/chipped stripe paint, puddle mirror patches
  (dark blue-grey + warm left reflection `#F0BA7B`), bright specular
  sparkle along the wet left edge, manhole with rim detail.
- Fix: ground canvas texture 1024×1024, repeat 6×3 over crossing: base
  `#34322f` + per-pixel noise ±14, 3000 speckle dots 1–2px (light `#5a5548`,
  dark `#191817`), 40 faint cracks/stains. roughnessMap same canvas
  (roughness 0.55 base, puddle areas 0.08). Stripes as separate worn
  material: ochre `#8A7A3F`→`#6B5E34` gradient along stripe, alpha-eroded
  edges (noise threshold, chips 2–8px), roughness 0.35. Puddles: 25–40
  irregular blobs (Ø 3–10%W) MeshStandardMaterial color `#2e3d47`,
  roughness 0.05, metalness 0.35, envMapIntensity 1.4; warm glow blob
  bottom-left (radial gradient sprite `#F0BA7B` alpha 0.18–0.28, large,
  blurred). Manhole: cylinder texture 512² with rim ring + inner pattern,
  roughness 0.4 — not a flat disc with spokes.
- Density target: at t=9.5, ≥200 visible specular sparkles (1–3px, alpha>0.3)
  clustered near puddles/left edge; p95 luma ≥120 (src 132).

### GAP 5 — Umbrellas: flat faceted octagons, one salmon gore (shot 2)
- Problem: out canopies = 8 flat colour wedges, perfect octagons, hard
  edges, hero has one big salmon gore; no ribs, no sheen, no scallop.
  Src: ~10–12 soft gores with fine rib seams, radial creases, wet specular
  streaks (bright near hub-to-edge on light side), scalloped drip edge,
  slight tilt/asymmetry per umbrella; hero is saturated red `#D32A21`
  shading to `#9E120E` with highlight `#ff5a3c`-ish core, NEVER salmon wedge.
- Fix: canopy geometry — 10 gores × 4 radial segments cone (open), vertex
  radius modulated ±2.5% scallop at rim, gore shading via canvas texture
  512²: base colour, per-gore value ±8%, rib seam lines 1–2px rgba(0,0,0,.35)
  at gore borders + radial crease streaks alpha 0.10–0.18, hub-to-rim
  specular streak (white, alpha 0.12–0.22, width ~6% of gore) on light side
  only. Material roughness 0.38, clearcoat/sheen-ish: MeshPhysicalMaterial
  sheen 0.5 or envMapIntensity 0.7. Tilt each umbrella 1–4° random axis.
  Crowd colours at t9.5 match scout set (cream `#AC9F84`×3, slate ×6,
  charcoal ×4, purple `#6B4A57`, teal ×2, brown ×2); add soft AO blob
  (radial dark sprite, alpha 0.35, offset down-light 4–8px) under each —
  currently out has hard drop shadows. Hero stays sole saturated object.

### GAP 6 — Ferry: boxy icon, no hull/deck/wake detail (shot 1)
- Problem: out ferry = stacked cream rectangles + thin green base, solid
  uniform window row, black flag-box with star, wake invisible/hard smudge.
  Src: riveted/plated green hull `#375043` curving at bow/stern, two open
  decks with passenger silhouettes, varied lit windows, white funnel with
  star, mast, foam wake trailing left + bow ripple, hull reflection.
- Fix: hull canvas texture 1024×256 (plate seams every ~64px vertical,
  rivet dots, waterline stripe, grime gradient bottom 25%); bow/stern
  curves via extruded shape, not box. Windows: 2 decks × 16–20 windows,
  lit 70%, emissive `#F2D492` intensity 1.8±0.4 varied, 15% cool white,
  silhouettes = dark inset planes in 30% of lit windows. Funnel: tapered
  cylinder, star decal canvas. Wake: 250–400 foam quads (1–4px) trailing
  left 0.8× hull length, alpha 0.15–0.45, size growing+ fading with age;
  bow V-wake 2 lines of dashes. Reflection: mirrored hull sprite alpha 0.12
  stretched vertically 1.6× + dash-break (reuse GAP-2 streaks warm).

### GAP 7 — Atmosphere: polygon mountains + empty sky (shot 1)
- Problem: mountains = 2 flat grey zigzag slabs with hard polygon edges;
  sky = black-to-grey gradient, no storm clouds. Src: 3 layered ridges with
  soft fractal edges, horizontal mist bands between layers, volumetric
  storm-cloud masses (dark tops, lit edges) filling top third.
- Fix: ridge geometry from 1D fractal noise (octaves 4, amplitude 8–20px),
  edge softened: render ridge at 2× then blur alpha 2px, 3 layers colours
  `#5f7883` (far) / `#4A6473` (mid) / `#3e5560` (near), mist sprites between:
  horizontal gradient bands alpha 0.25–0.5 height 3–6%H drifting +x 0.2%/s.
  Sky: cloud canvas 1024×512 fractal blobs (40–80 ellipses, dark `#26384B`
  cores, edge `#6d8798` rim light alpha .2), slow drift; scene.fog =
  FogExp2 `#566976` density 0.0016 (background only, foreground pole clear).

### GAP 8 — Foreground pole/lamp + Ferris wheel form (shot 1)
- Problem: pole = flat black slab + hard white disc lamp (out t0). Src:
  blurred dark foreground pole with crossarm, cables, warm amber lamp with
  halo bloom, slight DOF blur. Ferris wheel too big/prominent in out.
- Fix: pole radius ~1.2%W at x10–19% t0 exit by t1.5–2s; material dark
  `#14181a` roughness 0.7 + 2 crossarms + 3 catenary cable lines (TubeGeometry
  or Line2, 2px); lamp = emissive sphere `#F5E67D` intensity 3 + sprite halo
  radial gradient alpha .35 Ø 6%W warm + point light low. Apply fake DOF:
  pole texture blurred (canvas blur 3px) — it's foreground, sharper than
  background reads wrong. Ferris: Ø 5%W at (44%W, 60%H), rim tube 2px
  `#C0272D` emissive 1.2, spokes 8 lines 1px alpha .8, hub dot, 12 gondola
  dots — size-check against t5 still (out wheel reads ~1.5–2× too large).

### GAP 9 — Rain/splash wrong-scale (shot 2)
- Problem: out shows perfect thin circles (bubble rings) floating — reads as
  UI graphic. Src: faint diagonal streaks 65–75°, tiny splash rings only
  t≥8, mostly on/near puddles, low alpha.
- Fix: streaks: 120–200 line segments length 8–20px, 1px, alpha 0.10–0.22,
  angle 70° from horizontal, speed matched to wind; splash rings: max ~25
  on-screen, Ø 3–9px, stroke alpha ≤0.18, lifetime 0.3s, spawn only on
  puddle/stripe areas. Remove any ring alpha >0.25. Canopy droplets: speckle
  alpha .12 on canopy texture (in GAP-5 canvas), not geometry.

### GAP 10 — Render resolution / aliasing (both shots)
- Problem: 1× render, hard pixel edges on diagonal stripes, umbrella rims,
  tower outlines; speckle aliasing.
- Fix: internal render 2560×1280 (2×) minimum 1920×960 (1.5×), downscale
  Lanczos to 1280×640 before encode; renderer antialias:true, anisotropy 8
  on ground/water/facade textures, generateMipmaps default on. Encode
  crf 15–17 (not higher — current grain+edges crush). This single change
  softens GAP-5/9 edges measurably; add light post DOF/bloom fakes:
  bloom pass threshold 0.85 strength 0.35 radius 0.6 (UnrealBloom) OR sprite
  halos (cheaper on CPU sandbox: prefer sprites, bloom only if GPU/headless
  WebGL proven fast at 2×).
- Film grain post: animated noise ±2.5/255 alpha overlay, frame-seeded,
  monochrome — subtle texture over flat areas (src has it; out flat fields
  need it most). Vignette 10–14% shot1, 16–20% shot2.

## 2. Category index (all required categories)

| Category | Gap § | Headline fix |
|---|---|---|
| Texture resolution | 10, 4 | 1024–2048 canvas textures, 2× supersample |
| Facade detail | 3 | emissive maps, varied lit ratio, roof clutter |
| Water | 2 | normal-map ripples + per-light streak dashes |
| Asphalt/puddles | 4 | noise tile, worn stripes, mirror puddles, warm left glow |
| Umbrellas | 5, 9 | 10-gore ribbed scalloped canopies, wet sheen |
| Ferry | 6 | plated hull texture, varied windows, foam wake |
| Lighting/shadow | 1, 5, 8 | exposure/hemi lift, AO blobs not hard shadows, lamp halo |
| Atmosphere | 7 | fractal ridges, mist bands, storm-cloud canvas, fog |
| Grade | 1, 10 | ACES 1.3, saturation ×1.35, grain, vignette, crf≤17 |

## 3. What already passes (do not regress)

- Format: 1280×640, 30/1, 300f, 10.0s, h264 silent. Cut f187→188 hard (t6.267s).
- Shot1 anchors: ferry track L→R (centre ≈33%W@0 → 52%@5), size ~22%×13%;
  lattice tower x≈24%W; triangular tower x73–78%W position (form per GAP-3);
  ferris position (fix size GAP-8); pole exits by t2.
- Shot2 anchors: hero Ø curve (46%W@6.3 → 13%@9.9), centre x43–48% y52–57%,
  stripes ~22° from vertical, pitch 9%W/7%W gap, crowd ~19 @9.5 muted palette,
  hero sole saturated object, manhole region x58–78% y3–40% early.
- Palette anchors (keep): sky `#26384B`, mist `#566976`, water `#273A4C`,
  hull `#375043`, window `#F2D492`, hero `#D32A21`/`#9E120E`, stripes
  `#6B5E34`–`#8A7A3F`, warm reflection `#F0BA7B`.

## 4. Acceptance targets for the 50/60 s build (checkable on stills)

- Means within ±8/channel of src at matched t (shot1/shot2 tables §0).
- p95 luma shot2 ≥115; saturation ratio out/src ≥0.80 (now 0.55–0.68).
- Zero full-height smooth specular band on water; ≥80 dash-streaks visible.
- No umbrella with a single flat contrasting gore; ribs visible at t6.5.
- Splash rings alpha ≤0.18, none >9px Ø at 1280w.

## 5. Sandbox CPU note

All fixes are canvas textures + sprites + one ground/water material swap —
no extra geometry passes. 2× supersample of mostly-flat scene is the main
cost (~4× pixels); if headless render >10 min/shot-segment, drop to 1.5×
(1920×960) before cutting texture sizes — texture density is the visible win.

## 6. (reserved)

## 7. Source-only outlook t=20/40/59 (for 60 s target; no recreation exists yet)

- t20 (mean 65,63,57): interior tram/bus close-up — grey-haired passenger
  back-of-head left foreground (DOBlur), rain-streaked window with neon
  street reflections: red/white vertical signs with Chinese-type glyphs,
  "KWONG FAT", street crowd + umbrellas below. Needs: text/sign emissive
  planes (canvas glyphs — abstract strokes acceptable at distance, hero
  signs must have letterforms), glass reflection layer alpha .15, rain
  droplet texture on glass, hair = noisy grey mass w/ rim light. Hardest
  shot yet: portrait + typography + double-exposure.
- t40 (mean 69,53,38): sunlit (non-rain) street-level shopfront "WING KEE
  WATCH CO." — tiled roof, clock displays, standing man, red traffic light,
  bicycle, plants, blurred red umbrella foreground right (strong DOF),
  warm low sun. Needs: shopfront geometry+canvas signage, shallow-DOF
  foreground blur sprite, warm grade (opposite of shot1/2 darkness).
- t59 (mean 37,49,52): alley-gap framing of same harbour/ferry/ferris seen
  through dark building slot, AC units on foreground walls, cables top.
  Needs: foreground frame planes w/ window+AC texture (canvas 1024²),
  deep-focus background reuse from shot1 at smaller scale — cheapest of
  the three (reuses shot-1 assets) but foreground texture must hold at
  large screen area.

