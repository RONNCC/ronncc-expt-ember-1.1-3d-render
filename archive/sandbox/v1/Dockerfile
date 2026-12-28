# syntax=docker/dockerfile:1
# v1 lane: reconstruct-and-compare sandbox for release v1.0.0-full-film.
# Build (repo root):  docker build -t ember3d-v1 -f sandbox/v1/Dockerfile .
# Compare:            docker run --rm --cpus 4 --memory 6g -v ember3d-restore:/restore ember3d-v1 v1-compare
# View restored pick: docker run -d --name ember3d-v1 -p 8953:8953 ember3d-v1
#                     open http://localhost:8953/scene.html?free=1&t=33.6
# See sandbox/v1/REPORT.md for results.
FROM zenika/alpine-chrome:with-puppeteer
USER root
# font-liberation: nearest redistributable serif for the title-card line (Mac capture used Georgia).
RUN apk add --no-cache ffmpeg curl unzip font-liberation
WORKDIR /usr/src/app
# three for the scenes, http-server for the viewer; puppeteer-core already ships with the base image.
# Noto Sans CJK Regular+Bold TTC from the official notofonts release (never committed to the repo).
RUN npm install --no-save --no-audit --no-fund three@0.187 http-server@14 \
 && mkdir fonts \
 && curl -fsSL -o /tmp/otc.zip https://github.com/notofonts/noto-cjk/releases/download/Sans2.004/03_NotoSansCJK-OTC.zip \
 && unzip -j /tmp/otc.zip '*NotoSansCJK-Regular.ttc' '*NotoSansCJK-Bold.ttc' -d fonts \
 && rm /tmp/otc.zip
COPY src/world3d/harness.mjs ./harness.mjs
# Baseline: current src/world3d (the v2 rebuild sources).
COPY src/world3d/*.html src/world3d/*.js scenes/v2-src/
# A: pre-integration nested copy; its ext60-c.js was byte-identical to src (MANIFEST).
COPY tools/archive-intermediates/pre-integration/ scenes/A-pre/
COPY src/world3d/ext60-c.js scenes/A-pre/
# B: w3r2 integration scene (adds worldfill) + w3mods modules + w3r2 street3d.
COPY tools/archive-intermediates/w3mods/ scenes/B-w3r2/
COPY tools/archive-intermediates/w3r2/scene.html tools/archive-intermediates/w3r2/street3d.js src/world3d/ext60-c.js src/world3d/worldfill.js scenes/B-w3r2/
# C: pre-integration scene (no worldfill) + w3mods "integrator v4" modules.
COPY tools/archive-intermediates/w3mods/ scenes/C-w3mods/
COPY tools/archive-intermediates/pre-integration/scene.html src/world3d/ext60-c.js scenes/C-w3mods/
# Picked candidate (B), as committed (viewer default); build fails if it drifts from the B assembly above.
COPY restored/v1-scene/ scenes/v1-scene/
RUN diff -r scenes/B-w3r2 scenes/v1-scene && for d in scenes/*/; do ln -s /usr/src/app/node_modules "$d/node_modules"; ln -s /usr/src/app/fonts "$d/fonts"; done

COPY <<'EOF' /usr/local/bin/v1-compare
#!/bin/sh
# Extract v1/v2 film frames at TIMES, render the same t from every candidate, SSIM/PSNR each still vs film.
set -e
REF=/restore/v1/ref; OUT=/restore/v1
TIMES="${TIMES:-1 10 20 33.6 45 60 75 90 105 120}"
CANDS="${CANDS:-v2-src A-pre B-w3r2 C-w3mods}"
REL=https://github.com/RONNCC/ronncc-expt-ember-1.1-3d-render/releases/download
mkdir -p "$REF" "$OUT/stills"
fetch() { [ -f "$REF/$1" ] || curl -fsSLo "$REF/$1" "$REL/$2/recreated_first60s_sandbox.mp4"; echo "$3  $REF/$1" | sha256sum -c -; }
fetch v1_recreated_first60s_sandbox.mp4 v1.0.0-full-film 018dfb65914221d298499ccd53aa5acb3edc812d6a8df50313bd1d4005127cab
fetch v2_recreated_first60s_sandbox.mp4 v2.0.0-rebuild cd2ac12530852e42d6b34d9d4874633330ec1b112eee824007eb019e4abb6a3b
for v in v1 v2; do for t in $TIMES; do
  [ -f "$REF/${v}_t$t.png" ] || ffmpeg -v error -y -ss "$t" -i "$REF/${v}_recreated_first60s_sandbox.mp4" -frames:v 1 "$REF/${v}_t$t.png"
done; done
CSV=$(echo $TIMES | tr ' ' ',')
for c in $CANDS; do
  node /usr/src/app/harness.mjs --root "/usr/src/app/scenes/$c" --out "$OUT/stills/$c" --times "$CSV" \
    --port 8953 --gpu swiftshader --chrome /usr/bin/chromium-browser > "$OUT/stills/$c.log" 2>&1 || true
  grep '^ERRORS' "$OUT/stills/$c.log" | sed "s/^/$c /"
done
# harness stills include the #hud text (top-left); film frames are canvas-only, so black out that box in both.
BOX="drawbox=x=0:y=0:w=240:h=24:color=black:t=fill"
MASK="[0]$BOX,split[a1][a2];[1]$BOX,split[b1][b2];[a1][b1]ssim;[a2][b2]psnr"
TSV="$OUT/ssim.tsv"; printf 'cand\tref\tt\tssim\tpsnr\n' > "$TSV"
for c in $CANDS; do for v in v1 v2; do for t in $TIMES; do
  s="$OUT/stills/$c/t$t.png"
  if [ -f "$s" ]; then
    r=$(ffmpeg -i "$s" -i "$REF/${v}_t$t.png" -lavfi "$MASK" -f null - 2>&1)
    ss=$(echo "$r" | sed -n 's/.*SSIM.* All:\([0-9.]*\).*/\1/p'); ps=$(echo "$r" | sed -n 's/.*PSNR.* average:\([0-9.inf]*\).*/\1/p')
  else ss=NA; ps=NA; fi
  printf '%s\t%s\t%s\t%s\t%s\n' "$c" "$v" "$t" "$ss" "$ps" >> "$TSV"
done; done; done
for t in $TIMES; do  # film-vs-film: how far v2 itself is from v1
  r=$(ffmpeg -i "$REF/v2_t$t.png" -i "$REF/v1_t$t.png" -lavfi "$MASK" -f null - 2>&1)
  printf 'v2-film\tv1\t%s\t%s\t%s\n' "$t" "$(echo "$r" | sed -n 's/.*SSIM.* All:\([0-9.]*\).*/\1/p')" "$(echo "$r" | sed -n 's/.*PSNR.* average:\([0-9.inf]*\).*/\1/p')" >> "$TSV"
done
cat "$TSV"
EOF
RUN chmod +x /usr/local/bin/v1-compare
EXPOSE 8953
CMD ["/usr/src/app/node_modules/.bin/http-server", "/usr/src/app/scenes/v1-scene", "-p", "8953", "-c-1"]
