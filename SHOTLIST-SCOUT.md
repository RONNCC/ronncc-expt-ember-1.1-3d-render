# SHOTLIST-SCOUT — first 10s (planning input, no render)

Source: `/Users/rghose/Downloads/output_progressive_c4abb1f2-da83-4339-ad7c-6496d285c10c.mp4`
ffprobe: 1280×640 (2.0:1), 30 fps, H.264 Main bt709, 122.77s total, title "Twelve Steps from the Sea (V3, 4K)", AAC stereo.
Scene-cut scan (ffmpeg scene>0.15): first cut at **6.267s**, next 13.5s. ⇒ 0–10s = **2 shots**.
Frames viewed: t=0, 0.5, 1, 2, 3, 4, 5, 6, 6.3, 6.5, 7, 8, 9, 9.9. Positions below = % of frame w×h, origin top-left. Hex = sampled pixels (zones), ±light variation.

## SHOT 1 — 0.00–6.27s: Hong Kong harbour at night, ferry crossing

Camera: wide, eye-level over water, ~2.39:1 content in 2:1 frame. Slow pan/track right following ferry + slight push-in. Foreground pole exits left.
Layout (t=0 → t=6):
- Sky/clouds: y 0–38%. Dark storm band top, misty lighter horizon y ~25–38%.
- Mountain silhouette (mist layers): y ~27–45%, full width, darkest ridge centre x 35–62%.
- Skyline: y ~38–66% full width. Hero towers:
  - Tall lit supertall (ICC-like): x 24–29%, y 11–60% — brightest vertical, crown lights y ~11%. At t0 x~24.5%, t6 x~22% (drift left as camera pans right).
  - Triangular diag-braced tower (Bank of China-like): x 73–78%, y 30–60%, white X-brace outline — 2nd brightest.
  - Red ferris wheel: centre x~44%, y~60%, Ø ~5%w, thin red ring on shoreline — only saturated red in Shot 1.
- Water: y 66–100%. Horizontal ripples, vertical light-trail reflections under towers/ferry.
- **Ferry (Star-Ferry-like, hero motion):** green hull, white/cream 2 decks, warm lit windows, black funnel w/ white star. Bow right, moving **left→right**.
  - t0: x 22–44%, y 69–82%, centre ~33%,76%. t2: centre ~40%. t5: centre ~52%, y~74%. t6: x 43–72%, centre ~57%,76%.
  - Size ~22%w × 13%h throughout (slight growth = push-in). Wake: white foam trail left of stern, lengthens.
  - Small distant ferries: x~85–93% y~67% (right, static-ish) and x~10–17% y~65% (left, dark barge at t≥4).
- Foreground at t0 only: dark pole x 10–19%, y 0–100% + diagonal strut top-left + warm lamp glow at x~16%,y~38% (`#F5E67D` core, amber halo). Exits frame left by ~1.5s (camera pan right). **Must include at t=0, must be gone by t=2.**
- Signage: none legible. Tiny white ferry nameplate (illegible), red logo on far-left tower x~4%,y~42%, white star on funnel.

Palette (Shot 1):
| Zone | Hex |
|---|---|
| Sky top cloud | `#26384B`–`#314457` |
| Sky horizon mist | `#566976` |
| Mountain mist ridge | `#4A6473` |
| Skyline mass | `#31383D` |
| Supertall lit facade | `#647A84` (window spec. highlights near-white) |
| Water | `#273A4C`–`#364A48` |
| Ferry hull green | `#375043` |
| Ferry window light | `#918667` warm, cores `#F2D492` |
| Ferris red | `#C0272D` approx |
Dominant = desaturated blue-slate `#26384B` family (~60% of frame).

Rain/grade: no visible rain streaks; heavy mist/haze between mountain layers, wet sheen. Grade: dark teal-blue cinematic, lifted misty mid-tones, warm amber practicals as only warm accent, strong vignette (corners → near-black blue). Water reflections shimmer/animate; clouds static-ish slow drift.

## SHOT 2 — 6.27–10.00s (continues past 10): top-down rainy crosswalk, red umbrella pull-back

Hard cut at 6.267s. No transition/dissolve.
Camera: near top-down (~75–85° down, slight tilt showing legs/feet at edges). **Continuous pull-up/back (dolly-out + rise) 6.27→10s**, tracking hero so hero stays near centre while shrinking; crowd revealed around edges. Hero appears to drift slightly right/down in frame as camera rises over crossing direction.
**Hero red umbrella path** (canopy centre, Ø as % frame width — visual bbox, canopy only):
| t | Centre x,y % | Ø %w | Notes |
|---|---|---|---|
| 6.3 | 44, 57 | ~46 | fills frame height; x 21–67, y 14–99 |
| 7.0 | 43, 52 | ~40 | manhole top-right visible |
| 8.0 | 46, 55 | ~25 | neighbouring umbrellas enter edges |
| 9.0 | 47, 55 | ~16 | crowd all around |
| 9.9 | 48, 55 | ~13 | x 42–55, y 42–68; reflection smear below |
Path: near-static in frame (camera tracks it); real-world motion = walking forward across stripes (down-left→up-right in world, legs/shadow visible under south edge). Keep centre within x 43–48%, y 52–57% for entire shot.
Canopy: 8-panel octagon, black centre nub, thin dark ribs, wet speckle highlights, brighter/lit panel NW, deep shadow SE.

Layout: zebra crossing fills frame edge-to-edge. Yellow-ochre stripes ~5 visible, long axis **~68° from horizontal (~22° from vertical), top-right → bottom-left** (tops shifted right of bottoms). Stripe width ~9%w, asphalt gaps ~7%w. Round manhole x 58–78%, y 3–40% at t6.3–7 (exits top as camera pulls back). Warm amber/pink puddle reflection wash on left third (x 0–25%), cool blue-grey wet asphalt right.
Crowd at 9.9s: **~19 umbrellas** (incl. partials at edges). Colours: cream/off-white `#AC9F84` ×3 (NW large, W, SE), slate/grey-blue `#444A4B`–`#5A6A72` ×6, black/charcoal ×4, muted purple `#6B4A57` ×1 (top-centre), teal-grey ×2, brown `#3D3523` ×2. All muted/desaturated — **only hero saturated**. Legs/feet peek under several (black trousers, shoes). By 9.9 hero still sole red object.

Palette (Shot 2):
| Zone | Hex |
|---|---|
| Hero red lit / shadow | `#D32A21` / `#9E120E` (sample centre `#D02E2A`) |
| Wet asphalt (cool) | `#18222C`–`#2E3B47`, lit patches `#303F4A` |
| Zebra stripe (wet ochre) | `#6B5E34`–`#8A7A3F` (warm lit `#F0BA7B` reflections on wet left stripes) |
| Manhole | `#3F4F59` |
| Cream umbrella | `#AC9F84` |
| Grey umbrella | `#444A4B` |

Rain/grade: thin diagonal rain streaks (~65–75°, white, motion-blurred), splash rings on stripes/asphalt (visible t≥8), glossy puddle reflections (warm left, red smear under hero), wet speculars on canopy. Same teal grade + vignette as Shot 1; far less sky — frame is all ground.

Signage: none in either shot.

## Top-5 must-match fidelity checklist
1. **Cut at 6.27s exactly** — harbour (0–6.27) → top-down crosswalk (6.27–10). Wrong split = wrong shot order.
2. **Shot 1 landmarks + ferry track:** ICC-like tower left-of-centre, diag-X tower right, red ferris centre-shoreline, green/white ferry crossing L→R (33%→57% centre) with wake; pole+lamp foreground only at t≈0.
3. **Shot 2 pull-back:** hero red canopy Ø ~46%w→13%w while staying x43–48%, y52–57%; stripes diagonal ~22° from vertical (top-right→bottom-left), manhole top-right early.
4. **Palette/grade:** dominant slate-teal `#26384B`, warm amber practicals only accent, hero red `#D32A21` sole saturated colour in both shots; mist (S1) + glossy wet reflections & rain streaks (S2); vignette throughout.
5. **Crowd discipline (9.9s):** ~19 muted umbrellas (cream/grey/charcoal/purple/teal), no other saturated colour, legs under edges.

## Risks / gaps for PLAN
- Shot 1 skyline density is high — procedural boxes+window speckle must read at 1280×640; ferris + 2 hero towers are the minimum recognisable set.
- Hero Ø estimates are visual-bbox (saturated-core tracking under-reads pink reflections on left). Re-measure against PLAN contact sheet.
- No audio spec taken (source has AAC track; silent recreation acceptable unless PLAN says otherwise).
