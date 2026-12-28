#!/bin/sh
# Restore the full film into /restore/film and compare it with the v2.0.0-rebuild release asset.
# 1. render all frames with src/world3d/render.mjs (resumable: existing PNGs are skipped)
# 2. encode like the release (x264 core options in the release SEI: preset medium, crf 17; yuv420p, 30 fps)
# 3. fetch the release mp4 (sha256-checked) into /restore/film/ref/
# 4. ffmpeg ssim + psnr per frame, per-second averages, worst seconds/frames,
#    side-by-side PNGs (left = restored, right = release) for every second with SSIM < 0.85
set -eu
W=/opt/ember/repo/src/world3d
OUT=${OUT:-/restore/film}
FRAMES=${FRAMES:-3683}
REF_URL=https://github.com/RONNCC/ronncc-expt-ember-1.1-3d-render/releases/download/v2.0.0-rebuild/recreated_first60s_sandbox.mp4
REF_SHA=cd2ac12530852e42d6b34d9d4874633330ec1b112eee824007eb019e4abb6a3b
REF=$OUT/ref/recreated_first60s_sandbox.mp4
MP4=$OUT/recreated_full122s_3d.restored.mp4
CMP=$OUT/cmp
mkdir -p "$OUT/frames" "$OUT/ref" "$OUT/diff" "$CMP"
cp /opt/ember/REPO_SHA "$OUT/REPO_SHA"
echo "repo sha: $(cat "$OUT/REPO_SHA")"

node "$W/render.mjs" --out "$OUT/frames" --frames "$FRAMES" --port 8951 --gpu swiftshader --chrome /usr/bin/chromium-browser

ffmpeg -hide_banner -loglevel error -y -framerate 30 -i "$OUT/frames/f%04d.png" \
  -c:v libx264 -preset medium -crf 17 -pix_fmt yuv420p "$MP4"
ffprobe -v error -count_frames -select_streams v:0 \
  -show_entries stream=width,height,pix_fmt,r_frame_rate,nb_read_frames:format=duration -of default=nw=1 "$MP4" | tee "$CMP/restored.probe"

[ -f "$REF" ] && [ "$(sha256sum "$REF" | cut -d' ' -f1)" = "$REF_SHA" ] || curl -fsSL --retry 3 -o "$REF" "$REF_URL"
[ "$(sha256sum "$REF" | cut -d' ' -f1)" = "$REF_SHA" ] || { echo "release sha256 mismatch" >&2; exit 1; }

ffmpeg -hide_banner -nostats -i "$MP4" -i "$REF" \
  -lavfi "[0:v]split[a0][a1];[1:v]split[b0][b1];[a0][b0]ssim=stats_file=$CMP/ssim.log;[a1][b1]psnr=stats_file=$CMP/psnr.log" \
  -f null - 2>&1 | grep -E 'SSIM|PSNR' | tee "$CMP/overall.txt"

# per-frame table: frame(0-based) ssim_all psnr_avg
awk 'NR==FNR { for (i = 1; i <= NF; i++) if ($i ~ /^psnr_avg:/) p[NR] = substr($i, 10); next }
     { for (i = 1; i <= NF; i++) if ($i ~ /^All:/) s = substr($i, 5); print FNR - 1, s, p[FNR] }' \
  "$CMP/psnr.log" "$CMP/ssim.log" > "$CMP/per_frame.tsv"
# per-second averages (inf PSNR on identical frames counted as 100 dB)
awk '{ sec = int($1 / 30); s[sec] += $2; p[sec] += ($3 == "inf" ? 100 : $3); n[sec]++ }
     END { for (k in n) printf "%d %.4f %.2f\n", k, s[k] / n[k], p[k] / n[k] }' "$CMP/per_frame.tsv" | sort -n > "$CMP/per_second.tsv"
echo "worst 5 seconds (sec ssim psnr):"; sort -k2,2g "$CMP/per_second.tsv" | head -5 | tee "$CMP/worst_seconds.txt"
echo "worst 5 frames (frame ssim psnr):"; sort -k2,2g "$CMP/per_frame.tsv" | head -5 | tee "$CMP/worst_frames.txt"

# side-by-side pairs: worst frame of every second whose mean SSIM < 0.85
rm -f "$OUT"/diff/*.png
sel=$(awk '$2 < 0.85 { print $1 }' "$CMP/per_second.tsv" | while read -r sec; do
  awk -v s="$sec" 'int($1 / 30) == s' "$CMP/per_frame.tsv" | sort -k2,2g | head -1 | cut -d' ' -f1
done | sort -n)
if [ -n "$sel" ]; then
  expr=$(echo "$sel" | sed 's/.*/eq(n\\,&)/' | paste -sd+ -)
  ffmpeg -hide_banner -loglevel error -i "$MP4" -i "$REF" \
    -lavfi "[0:v]select='$expr'[a];[1:v]select='$expr'[b];[a][b]hstack" -fps_mode passthrough "$OUT/diff/tmp_%03d.png"
  i=1; for f in $sel; do mv "$OUT/diff/tmp_$(printf %03d $i).png" "$OUT/diff/f$(printf %04d "$f")_s$((f / 30)).png"; i=$((i + 1)); done
fi
echo "diff pairs: $(ls "$OUT/diff" | wc -l)"
