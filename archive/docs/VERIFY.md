# VERIFY — recreated first 10s (independent, read-only)

Verifier: `SandboxVerifyMuse`. Scope: no sandbox exec, no edits to builder files/mp4.
Spec: `../PLAN.md` §10 (scout wins) + `../SHOTLIST-SCOUT.md`.
Run date: 2026-12-11 (session clock).

## 1. Sandbox state (read-only)

Command:

```sh
railway sandbox list -p 791b245a-ca0c-41dd-9f48-b3962757954c -e 66d24e0e-a7b6-4646-b963-93668da251a3
```

Result: **1 RUNNING** — `34f2a7d0-cfa0-4945-af45-75960731f094`, `us-east4-eqdc4a`, created 2026-12-12 02:01; 39 destroyed hidden.
Note: differs from PLAN §0/§6 (A `4463940d…` / B `1dbd0bc8…` destroyed, 0 active at planning). Size/disk not visible via `list`; do not exec in builder's sandbox to check — builder reports `df -h /` from own session if needed.

## 2. Deliverable present + probe (PASS on format)

`../recreated_first10s.mp4` present (36,054,564 B).

```sh
ffprobe -v error -select_streams v:0 -show_entries stream=width,height,r_frame_rate,avg_frame_rate,nb_frames,codec_name -show_entries format=duration,size -of default=noprint_wrappers=1 ../recreated_first10s.mp4
# codec_name=h264 width=1280 height=640 r_frame_rate=30/1 avg_frame_rate=30/1 nb_frames=300 duration=10.000000
```

Source for comparison: `/Users/rghose/Downloads/output_progressive_c4abb1f2-da83-4339-ad7c-6496d285c10c.mp4` (1280×640, 30/1, 122.77 s).

Cut check (mean abs diff, frames 186→187→188→189): 3.34 / **37.51** / 6.59 → hard cut at frame 188 (t≈6.267 s) PASS.

## 3. Frame comparison run

```sh
for t in 0 5 6.5 9.5; do
  ffmpeg -y -v error -ss $t -i recreated_first10s.mp4 -frames:v 1 /tmp/verify10/out_$t.png
  ffmpeg -y -v error -ss $t -i <source>.mp4 -frames:v 1 /tmp/verify10/src_$t.png
done
```

Metrics (Pillow/numpy, R>140,G<90,B<90 = hero red): mean RGB src→out: t0 (63,77,86)→(43,56,66); t5 (69,85,94)→(43,56,67); t6.5 red% 13.96→20.32, bboxW 0.44→0.44, cx 0.37→0.46; t9.5 red% 1.91→2.40, cx 0.45→0.48 (src bboxW contaminated by reflections; visual Ø≈0.15 src vs ≈0.14 out).

### Top-5 fidelity verdict

| # | Criterion (pass bar) | Verdict | Evidence |
|---|---|---|---|
| 1 | Ferry track L→R, centre ≈33%W@0 → 52%@5 → 57%@6, ~22%w×13%h, green hull `#375043`, wake left | **PARTIAL** | Centre/size at t0/t5 match visually. Form fails: stacked cream bars, solid window band, thin green sliver hull, no funnel/star/deck separation, wake = sparse dashes. |
| 2 | Towers: lattice x≈24%W, triangular-diag x73–78%W as buildings in skyline | **FAIL (right tower)** | Left tower position OK but grey speckle rectangle (no taper/crown). Right tower drawn as white electricity pylon outline over water/sky gap — src is solid X-braced triangular building seated in skyline. |
| 3 | Hero red curve: Ø 46%W@6.3 → 40%@7 → 25%@8 → 16%@9 → 13%@9.9, centre x43–48% y52–57% | **PASS (size), PARTIAL (centre)** |_bboxW@6.5 0.44 = src 0.44; @9.5 visually ≈0.14. cx@6.5 out 0.46 vs src centroid 0.37 (visual centres both ≈0.42–0.44; scoring by centroid method = off). Gore lines = thick black spokes vs src fine seams. |
| 4 | Stripes ~22° from vertical, ~9%W wide/~7%W gap, wet ochre `#6B5E34–#8A7A3F`, manhole x58–78% y3–40%@6.5 | **PARTIAL** | Angle/pitch/position read correct at 6.5+9.5. Flat olive bands on flat blue-grey (src: dark wet asphalt motif is blue-grey in src too, but textured/puddled). Manhole not clearly present @6.5. No warm wet reflections `#F0BA7B`. |
| 5 | Grade: teal-slate storm harbour, mist mountains, dense lit skyline, water ripples+reflections; shot2 dark wet | **FAIL** | Out shot1 mean ≈20–28 pts darker per channel, flat gradients, sparse skyline blocks, no storm-cloud texture, near-empty water. Reads flat-vector vs src photoreal — known PLAN §7 limit, but gap is large. Ferris wheel (bonus): position/Ø ≈ correct at t0/t5. Pole+lamp: position ≈ correct @t0, exits by t5 — form flat/thin vs src blurred foreground pole. |

Overall: **composition/motion/timing pass; texture/grade/tower-form fail.** Not a pixel-fidelity match; acceptable only if stylised-flat is an approved deliverable.

## 4. Final acceptance checklist (exact commands + pass criteria)

```sh
S=791b245a-ca0c-41dd-9f48-b3962757954c; E=66d24e0e-a7b6-4646-b963-93668da251a3
railway sandbox list -p $S -e $E   # expect builder's RUNNING sandbox; record id/region (no exec by verifier)
ffprobe -v error -select_streams v:0 -show_entries stream=width,height,r_frame_rate,nb_frames -show_entries format=duration -of csv recreated_first10s.mp4
# PASS: 1280x640, 30/1, nb_frames=300, duration 10.0±0.05
for t in 0 5 6.5 9.5; do ffmpeg -y -v error -ss $t -i recreated_first10s.mp4 -frames:v 1 /tmp/verify10/out_$t.png; done
# View vs source same-t frames. PASS requires ALL:
#  [ ] ferry centre 33%W@0, 52%W@5 (±3%W), green hull dominant lower band, wake trails left
#  [ ] lattice tower ~24%W tapered+lit; triangular tower 73-78%W solid X-brace building (not pylon)
#  [ ] Ferris wheel ~(44%W,60%H) Ø~5%W red ring
#  [ ] pole+lamp @t0 x10-19%, gone by t2; hard cut frame 187->188 (diff spike >10x neighbours)
#  [ ] hero Ø 44-46%@6.5, ~13-16%@9.5 (±3%W), centre x43-48% y52-57%, sole saturated object
#  [ ] stripes ~22° from vertical, ochre wet, crowd ~19 visible @9.5-10 muted palette
#  [ ] grade: shot1 mean RGB within ~±10 of src per channel; skyline density/cloud/water texture present
#  [ ] ≥2 stills passes documented (PLAN §8) before final mp4 timestamp
```

Fail = any unchecked box on final mp4. Format/cut/hero-size alone ≠ pass.

cleaned: `/tmp/verify10/` (8 frames out_*/src_* t=0,5,6.5,9.5) — deleted after viewing.
