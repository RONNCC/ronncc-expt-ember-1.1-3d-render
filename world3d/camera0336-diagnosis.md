# camera 33.6 (S5 day tail) — diagnosis + fix (tram3d.js only)

## Diagnosis (from stillsF/t33.6.png, camera pos=58.2,2.3,60.3 look=87.9,3.1,76.0)
1. PRIMARY: camera trapped INSIDE hero tram. S5 tail speed (29.7->78 over
   31.2-35.267 = ~11.9 m/s) matched old tram tail (32->78 over 31.5-35.267),
   so at 33.6 camera sits inside tram body (centre x~57.7, z 58.25-61.25)
   looking SE through south glass band (y2.0-2.85 + 3.07-3.57), pillars every
   ~1.06 m, rain plane, bench. Signs at y3.9 mostly clipped/darkened by glass;
   only 永興綢緞莊 leaked through at frame right, pale #c9a227 on #e8dcc2.
   dayF was NOT gated off (full at 30.9, hard-off only >=35.267).
2. SECONDARY (found by module-toggle probe): straight-ahead sightlines to
   x>=~95 signs (陳記染號@100, 萬福@114, 蓮香餅家@128 old positions) pass
   behind the `worldfill` module's black annex occupying left ~48% of frame.
   Hiding worldfill in probe reveals all signs receding; hiding any other
   module changes nothing. Proper fix is integrator-side (e.g. hide worldfill
   during S5 tail, as scene.html already does for S7) — outside tram3d scope.

## Fix (tram3d.js only)
- TRAM_X tail races east: [31.5,32] -> [32.8,95] -> [35.267,130]; keys up to
  31.5 unchanged (S4 ride + t30 occlusion untouched).
- tram.visible = 32.5 > tc: after passing-tram flip completes (camera wPass=0
  at 32.5), hero tram hidden so no body/glass/interior sits on sightline.
- Day signs: darker/larger canvas text (#7c4d00 on #f3e9ce, stroke #6e4f00,
  glyph h*0.48); row compressed to x68+i*3.3, plane 3.3x1.2 on z76.8 facades,
  placing all named signs in clear SE window right of worldfill annex.
- Day brightness: dayHemi day intensity 1.15 -> 1.7; facadeMat emissive
  FACADE_DAY at dayF*0.35; FACADE_DAY brightened 0xf2e8ce -> 0xf7eed6.

## Verification (sandbox harness, SwiftShader, stills-fix33/)
- t33.6: tram interior gone; fascia row visible 永泰紙鋪/南華茶莊/永興綢緞莊
  large+readable, 廣生油行 + 陳記染號 legible, 蓮香餅家 present at row end
  (small, perspective). Facades bright cream, sky day-blue.
- t30: unchanged — inside tram, passing flank smear through window, occlusion
  flip intact. Harness errs: one pre-existing 404 (favicon/resource), no pageerrors.

## Risks / follow-up for integrator
- Hide at 32.5 is a pop if watched frame-by-frame in motion (camera crosses
  tram west end wall ~31.6-32.0 during race-ahead). Stills at 33.6 clean.
- Compressed claw spacing 3.3 = touching fascia; signs 3.3m wide (was 4.4).
- worldfill annex still blocks x>~90 sightlines in S5 tail; if integrator
  hides worldfill 32.5-35.267, signs could be re-spread east for larger size.
