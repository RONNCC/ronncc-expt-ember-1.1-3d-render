# PLAN — Recreate first 10s (render NOT started; awaiting approval)

> Status: planning only. No render, no stills pass by this agent.
> Pre-existing `ref/` (f01–f10, sheet/cut/big/s1/s2, a.wav) = throwaway analysis frames
> from a cancelled prior agent. Reused for measurement only; not deliverables.

## 0. Evidence base

| Item | Value | How verified |
|---|---|---|
| Source | `/Users/rghose/Downloads/output_progressive_c4abb1f2-da83-4339-ad7c-6496d285c10c.mp4` | ffprobe |
| Source dims / fps | **1280×640, 30/1 fps**, h264+aac | ffprobe |
| Source duration | **122.77 s** (not 60 s as briefed) | ffprobe format=duration |
| Target deliverable | first **10.0 s**, 1280×640, 30 fps, 300 frames, silent | this plan |
| Cut in 0–10 s | **hard cut at t≈6.25 s** (frame 187→188; inter-frame diff 43.5 vs ≤8 elsewhere in 5.5–7.5 s window) | numpy frame-diff @30 fps |
| Scene-detect cross-check | no `scene>0.35` hit before 13.5 s — detector misses this cut; frame-diff is authoritative | ffmpeg select scene |
| Sandbox | **0 active** — `railway sandbox list -p 791b245a… -e 66d24e0e…` → "No active sandboxes in this environment (39 destroyed)" | run this session |
| Stack available | Python 3 + numpy 2.5.4 + Pillow 13.0.0; ffmpeg 8.0 (Mac local) | import/which checks |

Correction to brief: 0–10 s is **not** crosswalk-only. It is two shots:
harbour skyline (0–6.25 s) → hard cut → top-down crosswalk (6.25–10 s).

## 1. Shot table

| # | t range | Content | Camera | Hero / key motion |
|---|---|---|---|---|
| 1 | 0.00–6.25 s (f0–187) | Night storm harbour, HK-like skyline across water. Foreground left: dark utility pole + warm lamp, exits frame left as camera pans right. Mid: green/white double-deck ferry crossing L→R. Back: lit tower cluster, tall lattice tower left-of-centre (~x0.24W), triangular_diag tower right (~x0.68W), red-lit Ferris wheel (~x0.40W, y0.52H, small), layered mist mountains, heavy storm cloud top third. | Slow pan right (~2–3 %W over 6 s) + faint push-in. Pole leaves frame by ~t2. Skyline drifts left slightly against pan. | Ferry translates L→R: centre ≈x0.28W (t0) → ≈x0.48W (t5) → ≈x0.52W (t6.2); wake trails left; water reflection shimmer under hull. No rain streaks visible in shot 1 (storm overcast only). |
| — | **t≈6.25 s** | **Hard cut** (1 frame). No dissolve detected. | — | — |
| 2 | 6.25–10.00 s (f188–299) | Top-down wet pedestrian crossing. Diagonal gold/yellow zebra stripes on dark wet asphalt, puddle sheen. Crowd of umbrellas (muted grey/navy/cream/purple/teal) + **one saturated red hero umbrella** near centre. Faint rain specks on canopies. | Starts tight on hero (red ≈0.35–0.50W wide at t6.5), **pulls up / zooms out** continuously: by t9–10 hero ≈0.12W, full crowd (~25–35 umbrellas) visible. Slight drift down-right. Hero stays near centre throughout. | Red centroid (R>140,G<90,B<90, 320px sample): t6.5 cx0.37 cy0.49 · t8 cx0.42 cy0.52 · t9 cx0.45 cy0.54 · t9.9 cx0.46 cy0.53. Hero drifts slowly right+down while zoom-out shrinks it; neighbouring umbrellas enter frame edges as camera rises. |

## 2. Layout (1280×640, normalised)

- **Shot 1:** horizon/waterline y≈0.62H. Sky+clouds 0–0.30H, mountains 0.18–0.42H, skyline band 0.35–0.62H, water 0.62–1.0H. Lattice tower x≈0.24W (top y≈0.08H), triangular tower x≈0.68W, Ferris wheel x≈0.40W y≈0.52H (Ø≈0.05W). Ferry hull y≈0.68–0.78H, length ≈0.28W. Pole x≈0–0.07W at t0 only.
- **Shot 2:** stripes diagonal ≈30° from horizontal, gold bands ≈0.09W pitch alternating dark asphalt. Hero red Ø: ≈0.45W @6.3s → ≈0.12W @10s, centred (0.37,0.49)→(0.46,0.53). Crowd fills frame by t9; partial umbrellas clipped at all edges.

## 3. Palette (sampled regions, full-res frames t=2.0 / t=8.0)

| Swatch | Hex (sample) | Use |
|---|---|---|
| Storm sky top | `#304356` | cloud base |
| Mist mountain | `#5f7883` | far ridge haze |
| Skyline mid | `#3e5560` | building mass |
| Tower lit facade | `#4e6673` + warm window speckle `#c8a06a`-ish | skyline lights |
| Harbour water | `#4e5750` (region) over `#2c3e46` | water body + reflections |
| Ferry cabin warm | `#737771` region; lit windows warm white/gold | ferry |
| Gold zebra stripe | `#746749` (wet, dimmed) | shot-2 stripes |
| Wet asphalt | `#3f3d3b`–`#303030` | road |
| Hero red peak | `#d22920` (max R−G pixel @t8) | red umbrella |
| Dominant bins shot1 | `#305050 #303050 #507070 #505050` | teal-slate grade |
| Dominant bins shot2 | `#303030 #505030 #101010 #701010` | dark wet grade |

## 4. Second-by-second timeline

| t (s) | Shot | What happens |
|---|---|---|
| 0 | 1 | Pole+lamp far-left foreground; ferry entering left-centre; skyline full width |
| 1 | 1 | Pan right begins; pole sliding out; ferry moving right |
| 2 | 1 | Pole gone; ferry centre-left; reflections shimmer |
| 3 | 1 | Ferry centre; Ferris wheel visible left of ferry top deck |
| 4 | 1 | Ferry centre-right; wake extends left |
| 5 | 1 | Ferry right-of-centre; small boat far right |
| 6.0 | 1 | Ferry ≈x0.52W |
| **6.25** | **CUT** | Hard cut to top-down crosswalk, hero red fills centre |
| 6.5 | 2 | Tightest framing; hero Ø≈0.4W; 2–3 partial umbrellas at edges |
| 7 | 2 | Pull-up underway; hero Ø≈0.3W; more crowd enters |
| 8 | 2 | Hero Ø≈0.18W; ~15 umbrellas; stripes full diagonal |
| 9 | 2 | Hero cx≈0.45; crowd ~25+; edge clipping all sides |
| 10 | 2 | Widest; hero Ø≈0.12W near centre-right; end mid-motion (no fade in source) |

## 5. Per-shot build recipe (procedural only — no stock/AI-gen/reference pixels)

Renderer: single Python script, numpy+Pillow, frames piped to ffmpeg stdin
(rawvideo rgb24 → libx264). No Three.js (2D top-down + layered 2.5D skyline
is cheaper and closer). Deterministic seed.

### Shot 1 (f0–187) — layered parallax planes, back→front
1. Sky: vertical gradient `#1c2836→#4a5f6d`; storm clouds = fractal-noise alpha
   blobs (numpy noise, blurred, darkened) drifting slowly right.
2. Mountains: 3 ridge polygons (seeded 1D noise polylines), teal-grey with
   horizontal mist bands (alpha gradients) between ridges.
3. Skyline: seeded building rects along y0.62H; window speckle via random
   dots (warm/cool), denser near towers. Two hero towers drawn as silhouettes
   with lattice/diag line pattern + edge lighting. Ferris wheel: red ring +
   spokes + hub glow at (0.40W, 0.52H). Small distant boat right.
4. Water: dark base + horizontal streak noise; vertical reflection smears
   under skyline lights and ferry (column-blurred light blobs, animated phase).
5. Ferry: polygon hull (dark green), two white deck bands, warm lit window
   row (rounded rects), small mast; white wake ellipse trail behind (left).
   Position x(t): ease-in-out 0.28W→0.52W over 0–6.25s. Bob ±1px sine.
6. Pole foreground (t<2 only): dark vertical rect + crossarm + amber lamp
   glow radial gradient at left edge, translated out by pan.
7. Camera: pan x +2.5%W linear over shot; scale 1.00→1.03 push. Apply as
   offset to back layers at 0.3×, ferry layer 0.6×, pole 1.5× (parallax).
8. Grade: teal-slate lift, vignette 12%, slight grain (seeded noise ±3).

### Shot 2 (f188–299) — top-down procedural scene
1. Ground: asphalt base `#2e2c2a` + noise speckle + puddle blobs (lighter,
   low-alpha, slight blue); gold stripes: rotated rectangles `#8a744a` wet
   gradient masks at 30°, worn edges via noise erosion alpha.
2. Umbrellas: octagon canopy polygons with 8 gore shading wedges (alternate
   lightness), centre hub dot, scalloped edge. Crowd = ~40 seeded instances
   on jittered grid over an area larger than frame; palette muted
   greys/navy/cream/purple/teal; each with slight rotation + slow bob/walk
   drift (few px, direction mostly down-right along crossing). Feet/shadow:
   soft dark ellipse offset under canopy.
3. Hero red: same canopy builder, fill `#d22920` peak with gore shading to
   `#8b1b18`; path (0.37,0.49)@6.5s → (0.46,0.53)@10s, smoothstep.
4. Rain: sparse short streaks + speckle dots on canopies, alpha 0.15,
   advancing downward; subtle (source rain is faint top-down).
5. Reflections: warm smear blobs bottom-left on wet ground (city glow),
   low alpha, static-ish.
6. Camera: scale 2.6×→1.0× (zoom-out) with centre tracking hero offset;
   implement by rendering ground+crowd in world coords and cropping a
   shrinking window. Ease: near-linear with slight ease-out at end.
7. Grade: darker/warmer than shot1, vignette 18%, grain ±4.

### Common
- Output: 1280×640, 30 fps, frames 0–299, silent (source audio not copied;
  add only if orchestrator asks).
- Encode: `ffmpeg -f rawvideo -pix_fmt rgb24 -s 1280x640 -r 30 -i - -c:v libx264 -pix_fmt yuv420p -crf 16 -preset medium recreated_first10s.mp4`

## 6. Render method + where

**Prerequisite (blocking): Railway sandbox A/B are DESTROYED — 0 active**
(verified this session, quoted in §0). Standing rule: agents must NOT
create/resize/destroy sandboxes; recreation is manual by user.
**NEEDS YOU: recreate Railway sandbox A (`4463940d…`) or B (`1dbd0bc8…`)
manually** in project `791b245a…` / env `66d24e0e…`, then render phase runs:
`railway sandbox exec --id <id> -p <project> -e <env> --detach --session recreate10 -- <cmd>`
in `/work/recreate10/`, `df -h /` first, one stack only.

Fallback note (only if user/orchestrator approves deviation): local Mac
render is technically sufficient (numpy/Pillow/ffmpeg present, 300 frames
2D — minutes of CPU, no GPU/browser/e2e). Default per instructions is
sandbox; do not silently default to Mac. No Blacksmith, no push.

## 7. Risks / fidelity limits (honest)

- Photoreal skyline/water/ferry from numpy noise+polygons will read as
  stylised/flat vs source's detailed render — composition, palette, motion
  match; texture fidelity will not. Mitigation: dense window speckle,
  reflection streaks, cloud fractal noise.
- Ferris wheel is tiny in source; easy to misplace — place by measured
  (0.40W, 0.52H), verify in still.
- Shot-2 crowd density/positions are seeded approximations; exact umbrella
  count/placement in source is not frame-tracked (only hero centroid measured).
- Zoom curve in shot 2 inferred from hero Ø at 6.5/8/9/9.9s samples; ±10% scale error possible.
- Cut time ±1 frame (6.23–6.27s window).
- Rain in shot 2 barely visible in source; overdoing streaks is a failure mode — keep faint.

## 8. Verification steps (render phase, after approval)

1. Stills pass 1 at t = 0, 2, 5, 6.0, 6.5, 8, 9.5 s → view vs `ref/f01,f05,f06,f07,f09,f10`
   + fresh source frames at same t. Fix: ferry x, tower positions, hero Ø/centroid, stripe angle.
2. Stills pass 2 (≥2 passes total per brief) after fixes; compare palette bins.
3. Full render 300 frames → `recreated-first10s/recreated_first10s.mp4`.
4. ffprobe final: 1280×640, 30/1 fps, duration 10.0±0.2 s, 300 frames.
5. Extract 5 frames from FINAL (0, 2, 5, 8, 9.5 s), view vs reference; report gaps.
6. Cleanup: delete temp frames/scratch + `/tmp/r10probe`; keep script, SHOTLIST.md,
   README.md, final mp4. List removals under `cleaned:`.

## 9. Deliverables (render phase)

- `/Users/rghose/src/priv/recreated-first10s/recreated_first10s.mp4`
- source script (e.g. `render_first10s.py`), `SHOTLIST.md`, `README.md` (incl. sandbox deviation)
- This `PLAN.md` retained as record.

Stopped per instruction: no render/stills iteration performed this session.

## 10. Alignment with scout (`SHOTLIST-SCOUT.md`, arrived parallel — adopted)

Scout (16 frames viewed, ffmpeg scene>0.15) agrees: 2 shots, hard cut,
no transition. Where scout differs from §1–4 above, **scout wins** (direct
visual bbox measurements vs my centroid estimates):

| Item | Adopted value (scout) |
|---|---|
| Cut | **6.267 s** exactly |
| Ferry centre | 33%W @0s → 40% @2s → 52% @5s → 57% @6s; size ~22%w×13%h; green hull `#375043`, window cores `#F2D492`, funnel+white star, wake left |
| Triangular tower | x 73–78% (not ~68%) |
| Ferris wheel | centre x~44%, y~60%, Ø~5%w, `#C0272D` |
| Pole+lamp | x10–19% @t0, lamp x~16% y~38% `#F5E67D`; exits by ~1.5s, gone by t2 |
| Hero red path | centre x43–48%, y52–57% whole shot; Ø **46%w @6.3s → 40% @7 → 25% @8 → 16% @9 → 13% @9.9s**; colours `#D32A21`/`#9E120E` |
| Stripes | ~22° from vertical (top-right→bottom-left), width ~9%w, gap ~7%w, wet ochre `#6B5E34`–`#8A7A3F`, warm wet reflections `#F0BA7B` left |
| Manhole | x58–78%, y3–40% @6.3–7s, exits top on pull-back |
| Crowd @9.9s | **~19 visible** muted umbrellas (cream `#AC9F84`×3, slate `#444A4B`–`#5A6A72`×6, charcoal×4, purple `#6B4A57`×1, teal×2, brown `#3D3523`×2); legs/feet under several; hero sole saturated object |
| Shot-2 rain | thin diagonal streaks 65–75° + splash rings (t≥8) — slightly stronger than §5.2.4; keep subtle |
| Palette shot1 | sky `#26384B`, mist `#566976`, ridge `#4A6473`, skyline `#31383D`, supertall `#647A84`, water `#273A4C`–`#364A48` |

Recipe adjustments: stripe rotation 22°-from-vertical (not 30°-from-horizontal);
world crowd sized for ~19 in-frame at t10 (not 25–35); hero scale curve keyed
to scout Ø table above; add manhole + funnel-star details; pole exit timed 0–1.5s.
